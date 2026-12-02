/* Admin finance (maker–checker wallet adjustments, ledger, payments) and support
   (tickets, broadcasts, direct messages). Ported from verdant-admin/src/services. */
import { Router } from 'express';
import db from '../../db/index.js';
import { parse, v, z, page } from '../../lib/validate.js';
import { rule, notFound } from '../../lib/errors.js';
import { newId, round2, inr, shortId } from '../../lib/util.js';
import { moveMoney, notify, audit, getAdminConfig } from '../../domain/common.js';
import { TICKET_STATUSES } from '../../domain/constants.js';
import { txnDTO, ticketDTO } from '../../domain/dto.js';
import { requirePerm as perm, ctx } from '../../middleware/index.js';
import { can } from '../../domain/constants.js';

const r = Router();
export default r;
const text = (min, label) => z.string().trim().min(min, `${label} (at least ${min} characters)`).max(2000);
const roleOf = u => (u.isSeller && !u.isBuyer ? 'seller' : 'buyer');

/* ================= WALLET ADJUSTMENTS (maker–checker) =================
   1. Someone with wallet.request raises {userId, wallet, direction, amount, reason}.
   2. A DIFFERENT admin with wallet.approve approves (balance + ledger + notification) or rejects.
   Dual approval can be switched off in policies for one-person teams (still audited). */
async function applyAdjustment(trx, req, a, note) {
  const u = await trx('users').where({ id: a.userId }).first('id', 'name');
  if (!u) throw rule('User no longer exists.');
  await moveMoney(trx, { userId: a.userId, wallet: a.wallet, amount: a.amount, title: `Admin adjustment · ${a.reason}`, refType: 'adjustment', refId: a.id, floor: 0, floorMessage: `Debit would make the ${a.wallet} wallet negative.` });
  await notify(trx, a.userId, a.wallet, a.amount > 0 ? '💰' : '➖', a.amount > 0 ? 'Wallet credited' : 'Wallet debited',
    `${inr(Math.abs(a.amount))} ${a.amount > 0 ? 'added to' : 'deducted from'} your ${a.wallet} wallet: ${a.reason}`);
  const [row] = await trx('adjustments').where({ id: a.id }).update({ status: 'approved', decidedBy: req.admin.email, decidedAt: trx.fn.now(), note: note || '' }).returning('*');
  await audit(trx, ctx(req), 'Wallet adjustment approved', `${u.name} ${a.wallet} ${a.amount > 0 ? '+' : ''}${inr(a.amount)} — ${a.reason} (requested by ${a.requestedBy})`, { type: 'user', id: u.id });
  return row;
}

r.get('/adjustments', perm('finance.view'), async (req, res) => {
  const q = parse(page.extend({ status: z.enum(['pending', 'approved', 'rejected', 'withdrawn']).optional() }), req.query);
  res.json({ data: await db('adjustments').modify(x => q.status && x.where({ status: q.status })).orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset) });
});

r.post('/adjustments', perm('wallet.request'), async (req, res) => {
  const b = parse(z.object({ userId: v.id, wallet: v.wallet, direction: z.enum(['credit', 'debit']), amount: z.coerce.number().positive('Enter an amount above ₹0'), reason: text(5, 'Add a reason the user will see') }), req.body);
  const cfg = await getAdminConfig(db);
  const amt = round2(b.amount);
  if (amt > cfg.adjustmentLimit) throw rule(`Enter an amount between ₹1 and ${inr(cfg.adjustmentLimit)}.`);
  const delta = b.direction === 'debit' ? -amt : amt;
  const out = await db.transaction(async trx => {
    const u = await trx('users').where({ id: b.userId }).first();
    if (!u) throw notFound('User');
    if (!u[b.wallet === 'seller' ? 'isSeller' : 'isBuyer']) throw rule(`This user has no ${b.wallet} account.`);
    if (await trx('adjustments').where({ status: 'pending', userId: u.id, wallet: b.wallet, amount: delta }).first('id')) throw rule('An identical request is already waiting for approval.');
    const [a] = await trx('adjustments').insert({ id: newId('adj'), userId: u.id, wallet: b.wallet, amount: delta, reason: b.reason, requestedBy: req.admin.email }).returning('*');
    await audit(trx, ctx(req), 'Wallet adjustment requested', `${u.name} ${b.wallet} ${delta > 0 ? '+' : ''}${inr(delta)} — ${b.reason}`, { type: 'user', id: u.id });
    // Self-approval only when dual approval is off.
    if (!cfg.dualApproval && can(req.admin, 'wallet.approve')) return applyAdjustment(trx, req, a, 'Auto-approved (dual approval off)');
    return a;
  });
  res.status(201).json({ data: out });
});

r.post('/adjustments/:id/approve', perm('wallet.approve'), async (req, res) => {
  const { note } = parse(z.object({ note: z.string().trim().max(500).default('') }), req.body);
  const cfg = await getAdminConfig(db);
  const out = await db.transaction(async trx => {
    const a = await trx('adjustments').where({ id: req.params.id }).forUpdate().first();
    if (!a) throw notFound('Request');
    if (a.status !== 'pending') throw rule('This request was already decided.');
    if (cfg.dualApproval && a.requestedBy === req.admin.email) throw rule('Another admin must review a request you raised (dual approval is on).', 'DUAL_APPROVAL');
    return applyAdjustment(trx, req, a, note);
  });
  res.json({ data: out });
});

r.post('/adjustments/:id/reject', perm('wallet.approve'), async (req, res) => {
  const { note } = parse(z.object({ note: text(3, 'Give a reason for rejecting') }), req.body);
  const out = await db.transaction(async trx => {
    const a = await trx('adjustments').where({ id: req.params.id }).forUpdate().first();
    if (!a) throw notFound('Request');
    if (a.status !== 'pending') throw rule('This request was already decided.');
    const [row] = await trx('adjustments').where({ id: a.id }).update({ status: 'rejected', decidedBy: req.admin.email, decidedAt: trx.fn.now(), note }).returning('*');
    await audit(trx, ctx(req), 'Wallet adjustment rejected', `${inr(a.amount)} — ${note}`, { type: 'user', id: a.userId });
    return row;
  });
  res.json({ data: out });
});

r.post('/adjustments/:id/withdraw', perm('wallet.request'), async (req, res) => {
  const out = await db.transaction(async trx => {
    const a = await trx('adjustments').where({ id: req.params.id }).forUpdate().first();
    if (!a || a.status !== 'pending') throw rule('Only pending requests can be withdrawn.');
    if (a.requestedBy !== req.admin.email && req.admin.role !== 'super_admin') throw rule('Only the requester can withdraw this.');
    const [row] = await trx('adjustments').where({ id: a.id }).update({ status: 'withdrawn', decidedBy: req.admin.email, decidedAt: trx.fn.now() }).returning('*');
    await audit(trx, ctx(req), 'Wallet adjustment withdrawn', inr(a.amount), { type: 'user', id: a.userId });
    return row;
  });
  res.json({ data: out });
});

r.get('/txns', perm('finance.view'), async (req, res) => {
  const q = parse(page.extend({ userId: v.id.optional(), wallet: v.wallet.optional(), from: z.coerce.date().optional(), to: z.coerce.date().optional() }), req.query);
  const rows = await db('txns').modify(x => {
    if (q.userId) x.where({ userId: q.userId });
    if (q.wallet) x.where({ wallet: q.wallet });
    if (q.from) x.where('createdAt', '>=', q.from);
    if (q.to) x.where('createdAt', '<', q.to);
  }).orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset);
  res.json({ data: rows.map(txnDTO) });
});

/** Reconciliation: platform revenue and liabilities straight from the ledger. */
r.get('/finance/summary', perm('finance.view'), async (req, res) => {
  const [[w], [rev], [pay]] = await Promise.all([
    db('users').sum({ buyer: 'buyerWallet', seller: 'sellerWallet' }),
    db('deals').select(db.raw('coalesce(sum(fee - refund), 0) as fees, coalesce(sum(commission), 0) as commission, coalesce(sum(case when status = \'received\' then amount else 0 end), 0) as gmv')),
    db('payments').where({ status: 'paid' }).sum({ topups: 'amount' })
  ]);
  res.json({ data: { walletLiability: { buyer: w.buyer || 0, seller: w.seller || 0 }, revenue: { fees: rev.fees, commission: rev.commission }, gmv: rev.gmv, topups: pay.topups || 0 } });
});

r.get('/payments', perm('finance.view'), async (req, res) => {
  const q = parse(page.extend({ status: z.enum(['created', 'paid', 'failed']).optional() }), req.query);
  res.json({ data: await db('payments').modify(x => q.status && x.where({ status: q.status })).orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset).select('id', 'userId', 'wallet', 'amount', 'provider', 'providerOrderId', 'providerPaymentId', 'status', 'createdAt', 'paidAt') });
});

/* ================= SUPPORT TICKETS ================= */
const lockTicket = async (trx, id) => { const t = await trx('tickets').where({ id }).forUpdate().first(); if (!t) throw notFound('Ticket'); return t; };

r.get('/tickets', perm('support.manage'), async (req, res) => {
  const q = parse(page.extend({ status: z.enum(TICKET_STATUSES).optional(), assignee: z.string().optional() }), req.query);
  const rows = await db('tickets').modify(x => { if (q.status) x.where({ status: q.status }); if (q.assignee) x.where({ assignee: q.assignee }); })
    .orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset);
  res.json({ data: rows.map(t => ticketDTO(t, { admin: true })) });
});

r.post('/tickets/:id/assign', perm('support.manage'), async (req, res) => {
  const { email } = parse(z.object({ email: v.email.nullable().default(null) }), req.body);
  if (email && !(await db('admins').whereRaw('lower(email) = ?', [email]).where({ active: true }).first('id'))) throw rule('That admin is not active.');
  await db.transaction(async trx => {
    const t = await lockTicket(trx, req.params.id);
    await trx('tickets').where({ id: t.id }).update({ assignee: email, ...(email && t.status === 'open' ? { status: 'in_progress' } : {}), updatedAt: trx.fn.now() });
    await audit(trx, ctx(req), 'Ticket assigned', `${shortId(t.id)} → ${email || 'unassigned'}`, { type: 'ticket', id: t.id, userId: t.userId });
  });
  res.status(204).end();
});

r.post('/tickets/:id/status', perm('support.manage'), async (req, res) => {
  const { status } = parse(z.object({ status: z.enum(TICKET_STATUSES).refine(s => s !== 'resolved', 'Use "Resolve" to resolve a ticket') }), req.body);
  await db.transaction(async trx => {
    const t = await lockTicket(trx, req.params.id);
    if (status === 'closed' && t.status !== 'resolved') throw rule('Resolve the ticket before closing it.');
    await trx('tickets').where({ id: t.id }).update({ status, ...(status === 'open' && t.status === 'resolved' ? { reopenedAt: trx.fn.now() } : {}), updatedAt: trx.fn.now() });
    await audit(trx, ctx(req), 'Ticket status changed', `${shortId(t.id)} ${t.status} → ${status}`, { type: 'ticket', id: t.id, userId: t.userId });
  });
  res.status(204).end();
});

r.post('/tickets/:id/reply', perm('support.manage'), async (req, res) => {
  const b = parse(z.object({ text: text(5, 'Write a reply'), waitForUser: z.boolean().default(false) }), req.body);
  await db.transaction(async trx => {
    const t = await lockTicket(trx, req.params.id);
    const notes = [{ id: newId('msg'), kind: 'reply', by: req.admin.email, at: Date.now(), text: b.text }, ...(t.notes || [])];
    await trx('tickets').where({ id: t.id }).update({ notes: JSON.stringify(notes), firstResponseAt: t.firstResponseAt ? new Date(t.firstResponseAt) : trx.fn.now(),
      status: b.waitForUser ? 'waiting' : t.status === 'open' ? 'in_progress' : t.status, updatedAt: trx.fn.now() });
    await notify(trx, t.userId, t.role || 'buyer', '💬', `Support · ticket ${shortId(t.id)}`, b.text);
    await audit(trx, ctx(req), 'Ticket reply sent', shortId(t.id), { type: 'ticket', id: t.id, userId: t.userId });
  });
  res.status(204).end();
});

r.post('/tickets/:id/notes', perm('support.manage'), async (req, res) => {
  const b = parse(z.object({ text: text(3, 'Write a note') }), req.body);
  await db.transaction(async trx => {
    const t = await lockTicket(trx, req.params.id);
    await trx('tickets').where({ id: t.id }).update({ notes: JSON.stringify([{ id: newId('note'), kind: 'internal', by: req.admin.email, at: Date.now(), text: b.text }, ...(t.notes || [])]), updatedAt: trx.fn.now() });
  });
  res.status(204).end();
});

r.post('/tickets/:id/resolve', perm('support.manage'), async (req, res) => {
  const b = parse(z.object({ note: text(5, 'Add a resolution note for the user'), refund: z.coerce.number().min(0).default(0) }), req.body);
  const cfg = await getAdminConfig(db);
  const amt = round2(b.refund);
  if (amt > cfg.goodwillCap) throw rule(`Goodwill refund must be between ₹0 and ${inr(cfg.goodwillCap)}.`);
  await db.transaction(async trx => {
    const t = await lockTicket(trx, req.params.id);
    if (!['open', 'in_progress', 'waiting'].includes(t.status)) throw rule('This ticket is already resolved.');
    if (amt > 0) {
      const u = await trx('users').where({ id: t.userId }).first('isBuyer');
      if (!u?.isBuyer) throw rule('Goodwill refunds go to the buyer wallet, and this user has no buyer account. Raise a wallet adjustment instead.');
      await moveMoney(trx, { userId: t.userId, wallet: 'buyer', amount: amt, title: `Support refund · ${t.reason}`, refType: 'ticket', refId: t.id });
    }
    await trx('tickets').where({ id: t.id }).update({ status: 'resolved', resolution: b.note, resolvedAt: trx.fn.now(), resolvedBy: req.admin.email, refund: amt,
      firstResponseAt: t.firstResponseAt ? new Date(t.firstResponseAt) : trx.fn.now(), updatedAt: trx.fn.now() });
    await notify(trx, t.userId, t.role || 'buyer', '🕊️', 'Your report was resolved', b.note + (amt ? ` ${inr(amt)} credited to your wallet.` : ''));
    await audit(trx, ctx(req), 'Ticket resolved', `${shortId(t.id)} ${t.reason}${amt ? ' · goodwill refund ' + inr(amt) : ''}`, { type: 'ticket', id: t.id, userId: t.userId });
  });
  res.status(204).end();
});

/* ================= BROADCASTS & MESSAGES ================= */
r.get('/broadcasts', perm('broadcasts.manage'), async (req, res) => res.json({ data: await db('broadcasts').orderBy('createdAt', 'desc').limit(200) }));

r.post('/broadcasts', perm('broadcasts.manage'), async (req, res) => {
  const b = parse(z.object({ title: text(3, 'Add a title'), msg: text(10, 'Add a message'), audience: z.enum(['all', 'buyer', 'seller']), type: z.enum(['info', 'promo', 'alert']).default('info') }), req.body);
  const out = await db.transaction(async trx => {
    if (await trx('broadcasts').where({ title: b.title, active: true }).where('createdAt', '>', new Date(Date.now() - 60e3)).first('id')) throw rule('This broadcast was just sent.');
    const targets = await trx('users').where({ demo: false, status: 'active' }).modify(x => b.audience !== 'all' && x.where(b.audience === 'seller' ? 'isSeller' : 'isBuyer', true)).select('id', 'isBuyer');
    const icon = b.type === 'alert' ? '⚠️' : b.type === 'promo' ? '🎁' : '📣';
    // One multi-row insert per 500 recipients instead of a query per user.
    const rows = targets.map(u => ({ id: newId('n'), userId: u.id, role: b.audience === 'all' ? (u.isBuyer ? 'buyer' : 'seller') : b.audience, icon, title: b.title, body: b.msg, fromAdmin: true }));
    for (let i = 0; i < rows.length; i += 500) await trx('notifications').insert(rows.slice(i, i + 500));
    const [bc] = await trx('broadcasts').insert({ id: newId('bc'), title: b.title, msg: b.msg, audience: b.audience, type: b.type, reach: targets.length, by: req.admin.email }).returning('*');
    await audit(trx, ctx(req), 'Broadcast sent', `"${b.title}" to ${b.audience} (${targets.length})`);
    return bc;
  });
  res.status(201).json({ data: out });
});

r.post('/broadcasts/:id/end', perm('broadcasts.manage'), async (req, res) => {
  await db.transaction(async trx => {
    const bc = await trx('broadcasts').where({ id: req.params.id, active: true }).forUpdate().first();
    if (!bc) throw rule('Broadcast is not active.');
    await trx('broadcasts').where({ id: bc.id }).update({ active: false, endedAt: trx.fn.now() });
    await audit(trx, ctx(req), 'Broadcast ended', bc.title);
  });
  res.status(204).end();
});

// Same placeholders as the admin portal templates: {name} = first name, {area} = area.
const fill = (s, u) => String(s || '').replace(/\{(name|first)\}/g, (u.name || 'there').split(/\s+/)[0]).replace(/\{area\}/g, u.area || 'your area');
export const MAX_RECIPIENTS = 1000;

r.get('/messages', perm('customers.message'), async (req, res) => res.json({ data: await db('adminMessages').orderBy('createdAt', 'desc').limit(200) }));

/** Personalised in-app message ({first}, {name}, {area} placeholders) to selected customers. */
r.post('/messages', perm('customers.message'), async (req, res) => {
  const b = parse(z.object({
    userIds: z.array(v.id).min(1, 'Pick at least one recipient').max(MAX_RECIPIENTS, `At most ${MAX_RECIPIENTS} recipients per message`),
    title: text(3, 'Add a title'), body: text(10, 'Write a message'), icon: z.string().max(8).default('📣'),
    audience: z.string().max(120).default('Selected users'), template: z.string().max(40).default('custom')
  }), req.body);
  const ids = [...new Set(b.userIds)];
  const out = await db.transaction(async trx => {
    const users = await trx('users').whereIn('id', ids).where({ status: 'active' }).select('id', 'name', 'area', 'isBuyer', 'isSeller');
    if (!users.length) throw rule('None of the recipients can receive messages (suspended or removed).');
    const rows = users.map(u => ({ id: newId('n'), userId: u.id, role: roleOf(u), icon: b.icon, title: fill(b.title, u), body: fill(b.body, u), fromAdmin: true }));
    for (let i = 0; i < rows.length; i += 500) await trx('notifications').insert(rows.slice(i, i + 500));
    const [m] = await trx('adminMessages').insert({ id: newId('m'), by: req.admin.email, title: b.title, body: b.body, icon: b.icon, audience: b.audience, template: b.template, userIds: JSON.stringify(ids), delivered: users.length }).returning('*');
    await audit(trx, ctx(req), 'Message sent', `“${b.title}” to ${users.length} user(s) · ${b.audience}`, ids.length === 1 ? { type: 'user', id: ids[0] } : null);
    return m;
  });
  res.status(201).json({ data: out });
});
