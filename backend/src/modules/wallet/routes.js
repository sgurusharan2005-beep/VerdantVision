/* Wallets & top-ups.
     GET  /v1/wallet                         balances + last 20 ledger entries
     GET  /v1/wallet/txns?wallet=&limit=     ledger
     POST /v1/wallet/topups {wallet, amount} → payment order for the provider checkout
     POST /v1/wallet/topups/:id/confirm {paymentId?, signature?} → verify & credit (idempotent)
     POST /v1/payments/webhooks/:provider    provider → us (raw body, signature checked) */
import { Router } from 'express';
import express from 'express';
import db from '../../db/index.js';
import config from '../../config/index.js';
import logger from '../../lib/logger.js';
import { parse, v, z, page } from '../../lib/validate.js';
import { rule, notFound, badRequest } from '../../lib/errors.js';
import { newId, inr } from '../../lib/util.js';
import { moveMoney, notify } from '../../domain/common.js';
import { txnDTO } from '../../domain/dto.js';
import { requireUser } from '../../middleware/index.js';
import { payments, paymentDriver } from '../../adapters/payments.js';

export const walletRouter = Router();
export const webhookRouter = Router();

/** Credit a paid top-up exactly once, whoever reports it first (client confirm or provider webhook). */
export async function creditPayment(paymentRowId, providerPaymentId, raw = null) {
  return db.transaction(async trx => {
    const p = await trx('payments').where({ id: paymentRowId }).forUpdate().first();
    if (!p) throw notFound('Payment');
    if (p.status === 'paid') return { payment: p, alreadyCredited: true };
    const [paid] = await trx('payments').where({ id: p.id }).update({ status: 'paid', providerPaymentId, paidAt: trx.fn.now(), raw: raw ? JSON.stringify(raw) : null, updatedAt: trx.fn.now() }).returning('*');
    const balance = await moveMoney(trx, { userId: p.userId, wallet: p.wallet, amount: p.amount, title: `Wallet top-up · ${p.provider}`, refType: 'payment', refId: p.id });
    await notify(trx, p.userId, p.wallet, '💰', 'Money added', `${inr(p.amount)} added to your ${p.wallet} wallet. New balance ${inr(balance)}.`);
    return { payment: paid, balance };
  });
}

walletRouter.use(requireUser());

walletRouter.get('/', async (req, res) => {
  const txns = await db('txns').where({ userId: req.user.id }).orderBy('createdAt', 'desc').limit(20);
  res.json({ data: { buyerWallet: req.user.buyerWallet, sellerWallet: req.user.sellerWallet, txns: txns.map(txnDTO) } });
});

walletRouter.get('/txns', async (req, res) => {
  const q = parse(page.extend({ wallet: v.wallet.optional() }), req.query);
  const rows = await db('txns').where({ userId: req.user.id }).modify(x => q.wallet && x.where({ wallet: q.wallet }))
    .orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset);
  res.json({ data: rows.map(txnDTO), meta: { limit: q.limit, offset: q.offset } });
});

walletRouter.post('/topups', async (req, res) => {
  const b = parse(z.object({ wallet: v.wallet, amount: z.coerce.number().min(config.TOPUP_MIN, `Minimum top-up is ₹${config.TOPUP_MIN}`).max(config.TOPUP_MAX, `Maximum top-up is ₹${config.TOPUP_MAX}`) }), req.body);
  if (!req.user[b.wallet === 'seller' ? 'isSeller' : 'isBuyer']) throw rule(`You don't have a ${b.wallet} account yet.`);
  const amount = Math.round(b.amount * 100) / 100;
  const id = newId('pay');
  const provider = payments();
  const order = await provider.createOrder({ amount, receipt: id });
  await db('payments').insert({ id, userId: req.user.id, wallet: b.wallet, amount, provider: provider.name, providerOrderId: order.orderId });
  res.status(201).json({ data: { id, provider: provider.name, publicKey: provider.publicKey, orderId: order.orderId, amount, currency: 'INR', status: 'created' } });
});

walletRouter.post('/topups/:id/confirm', async (req, res) => {
  const b = parse(z.object({ paymentId: z.string().trim().max(100).optional(), signature: z.string().trim().max(200).optional() }), req.body);
  const p = await db('payments').where({ id: req.params.id, userId: req.user.id }).first();
  if (!p) throw notFound('Payment');
  if (p.status === 'paid') return res.json({ data: { status: 'paid', alreadyCredited: true } });
  if (p.status === 'failed') throw rule('This payment failed. Start a new top-up.');
  const check = paymentDriver(p.provider).verifyCheckout({ orderId: p.providerOrderId, paymentId: b.paymentId, signature: b.signature });
  if (!check.ok) throw badRequest('We could not verify this payment. If money was deducted it will be credited automatically once confirmed.');
  const out = await creditPayment(p.id, check.paymentId);
  const u = await db('users').where({ id: req.user.id }).first('buyerWallet', 'sellerWallet');
  res.json({ data: { status: 'paid', alreadyCredited: !!out.alreadyCredited, buyerWallet: u.buyerWallet, sellerWallet: u.sellerWallet } });
});

/* Webhooks need the exact raw bytes to check the signature, so they get their own body parser. */
webhookRouter.post('/:provider', express.raw({ type: '*/*', limit: '1mb' }), async (req, res) => {
  const driver = paymentDriver(req.params.provider);
  if (!driver || driver.name === 'demo') throw notFound('Webhook');
  const ev = driver.verifyWebhook(req.body, req.get('x-razorpay-signature'));
  if (!ev) throw badRequest('Invalid signature.');
  if (ev.ignored || !ev.orderId) return res.json({ ok: true });
  const p = await db('payments').where({ provider: driver.name, providerOrderId: ev.orderId }).first();
  if (!p) { logger.warn({ orderId: ev.orderId }, 'Webhook for unknown order'); return res.json({ ok: true }); }
  if (ev.paid) await creditPayment(p.id, ev.paymentId, { event: 'webhook' });
  else if (ev.failed && p.status === 'created') await db('payments').where({ id: p.id, status: 'created' }).update({ status: 'failed', updatedAt: db.fn.now() });
  res.json({ ok: true });
});
