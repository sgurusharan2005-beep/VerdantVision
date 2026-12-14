/* Deals.
     POST /v1/deals {productId, qty}          GET /v1/deals?as=buyer|seller&status=
     GET  /v1/deals/:id                        POST /v1/deals/:id/accept | reject | cancel | receive
     POST /v1/deals/:id/rate {stars, review}   POST /v1/deals/:id/messages {text} */
import { Router } from 'express';
import db from '../../db/index.js';
import { parse, v, z, page } from '../../lib/validate.js';
import { newId, round2, inr } from '../../lib/util.js';
import { notFound, rule } from '../../lib/errors.js';
import { DEAL_STATUSES } from '../../domain/constants.js';
import { dealDTO } from '../../domain/dto.js';
import { getRules } from '../../domain/common.js';
import { requireUser, handoverLimiter } from '../../middleware/index.js';
import * as svc from './service.js';

const r = Router();
r.use(requireUser());

const withMessages = async (d, viewerId) => dealDTO(d, await db('deal_messages as m').leftJoin('users as u', 'u.id', 'm.fromId').where('m.dealId', d.id).orderBy('m.createdAt', 'asc').select('m.*', 'u.name as senderName'), { viewerId });

/* One request ({productId, qty}) or a cart checkout ({items: [...]}) — each item is its own deal with its
   own fee, processed in order; the response lists what succeeded and why any item failed. */
r.post('/', async (req, res) => {
  const b = parse(z.union([
    z.object({ items: z.array(z.object({ productId: v.id, qty: v.qty })).min(1).max(20) }),
    z.object({ productId: v.id, qty: v.qty })
  ]), req.body);
  if (!b.items) return res.status(201).json({ data: await withMessages(await svc.createDeal(req.user, b), req.user.id) });
  // Assign one shared orderGroupId per (checkout, seller) so multiple items from one buyer order arrive as one request
  const prodIds = [...new Set(b.items.map(it => it.productId))];
  const prodRows = await db('products').whereIn('id', prodIds).select('id', 'sellerId');
  const sellerByProd = Object.fromEntries(prodRows.map(p => [p.id, p.sellerId]));
  const groupBySeller = {};
  const created = [], failed = [];
  for (const it of b.items) {
    const sid = sellerByProd[it.productId];
    if (sid && !groupBySeller[sid]) groupBySeller[sid] = newId('og');
    const orderGroupId = sid ? groupBySeller[sid] : null;
    try { created.push(await withMessages(await svc.createDeal(req.user, { ...it, orderGroupId }), req.user.id)); }
    catch (e) { if (!e.status || e.status >= 500) throw e; failed.push({ productId: it.productId, code: e.code, message: e.message }); }
  }
  if (!created.length) { const e = failed[0]; return res.status(409).json({ error: { code: e.code, message: e.message, details: { failed }, requestId: req.id } }); }
  res.status(201).json({ data: created, meta: { failed } });
});

r.get('/', async (req, res) => {
  const q = parse(page.extend({ as: z.enum(['buyer', 'seller', 'any']).default('any'), status: z.enum(DEAL_STATUSES).optional() }), req.query);
  const rows = await db('deals')
    .where(x => {
      if (q.as === 'buyer') x.where({ buyerId: req.user.id });
      else if (q.as === 'seller') x.where({ sellerId: req.user.id });
      else x.where({ buyerId: req.user.id }).orWhere({ sellerId: req.user.id });
    })
    .modify(x => q.status && x.where({ status: q.status }))
    .orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset);
  // Counterparty names so lists render without extra calls.
  const ids = [...new Set(rows.flatMap(d => [d.buyerId, d.sellerId]))];
  const names = Object.fromEntries((await db('users').whereIn('id', ids).select('id', 'name', 'area')).map(u => [u.id, { name: u.name, area: u.area }]));
  res.json({ data: rows.map(d => ({ ...dealDTO(d, null, { viewerId: req.user.id }), buyer: names[d.buyerId], seller: names[d.sellerId] })), meta: { limit: q.limit, offset: q.offset } });
});

r.get('/:id', async (req, res) => {
  const d = await db('deals').where({ id: req.params.id }).first();
  if (!d || ![d.buyerId, d.sellerId].includes(req.user.id)) throw notFound('Deal');
  const [buyer, seller] = await Promise.all([
    db('users').where({ id: d.buyerId }).first('id', 'name', 'area'),
    // Contact details are shared once the grower accepts (needed for pickup).
    db('users').where({ id: d.sellerId }).first('id', 'name', 'area', 'lat', 'lng', ...(d.status === 'accepted' ? ['mobile'] : []))
  ]);
  res.json({ data: { ...(await withMessages(d, req.user.id)), buyer, seller } });
});

for (const [action, fn] of Object.entries({ accept: svc.acceptDeal, reject: svc.rejectDeal, cancel: svc.cancelDeal, receive: svc.markReceived })) {
  r.post(`/:id/${action}`, async (req, res) => res.json({ data: await withMessages(await fn(req.user, req.params.id), req.user.id) }));
}

r.post('/group/:orderGroupId/:action', async (req, res) => {
  const action = req.params.action;
  if (!['accept', 'reject'].includes(action)) throw notFound('Action');
  const fn = action === 'accept' ? svc.acceptDeal : svc.rejectDeal;
  const rows = await db('deals')
    .where({ orderGroupId: req.params.orderGroupId, sellerId: req.user.id, status: 'pending' })
    .orderBy('createdAt', 'asc');
  if (!rows.length) throw notFound('Order request');
  if (action === 'accept') {
    const rules = await getRules(db);
    const groupCommission = round2(rows.reduce((sum, d) => sum + round2(Number(d.amount) * rules.COMMISSION), 0));
    const openAccepted = await db('deals').where({ sellerId: req.user.id, status: 'accepted' }).select('amount');
    const committed = round2(openAccepted.reduce((sum, d) => sum + round2(Number(d.amount) * rules.COMMISSION), 0));
    const needed = Math.max(rules.SELLER_MIN, round2(committed + groupCommission));
    if (Number(req.user.sellerWallet) < needed) {
      throw rule(
        `Seller wallet needs at least ${inr(needed)} to cover ${Math.round(rules.COMMISSION * 100)}% commission for this order (balance: ${inr(req.user.sellerWallet)}). Please top up.`,
        'SELLER_WALLET_LOW'
      );
    }
  }
  const updated = [];
  for (const d of rows) {
    updated.push(await withMessages(await fn(req.user, d.id), req.user.id));
  }
  res.json({ data: updated });
});

/* The grower completes the sale with the code the buyer gives them at handover. */
r.post('/:id/handover', handoverLimiter, async (req, res) => {
  const { code } = parse(z.object({ code: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit pickup code') }), req.body);
  res.json({ data: await withMessages(await svc.completeWithCode(req.user, req.params.id, code), req.user.id) });
});

r.post('/:id/rate', async (req, res) => {
  const b = parse(z.object({ stars: z.coerce.number().int().min(1).max(5), review: z.string().trim().max(500).optional() }), req.body);
  res.json({ data: await withMessages(await svc.rateDeal(req.user, req.params.id, b), req.user.id) });
});

r.post('/:id/messages', async (req, res) => {
  const { text } = parse(z.object({ text: z.string().trim().min(1, 'Write a message').max(1000) }), req.body);
  const m = await svc.addMessage(req.user, req.params.id, text);
  res.status(201).json({ data: { from: m.fromId, senderId: m.fromId, senderName: req.user.name, text: m.text, at: m.createdAt } });
});

export default r;
