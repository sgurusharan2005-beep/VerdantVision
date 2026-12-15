/* Signed-in customer: profile, roles, notifications, support tickets.
     GET  /v1/me                      PATCH /v1/me                POST /v1/me/roles
     GET  /v1/notifications           POST  /v1/notifications/read
     GET  /v1/tickets                 POST  /v1/tickets           POST /v1/tickets/:id/messages
*/
import { Router } from 'express';
import db from '../../db/index.js';
import { parse, v, z, page } from '../../lib/validate.js';
import { rule, notFound } from '../../lib/errors.js';
import { newId, shortId } from '../../lib/util.js';
import { locationFields, locate } from '../../domain/location.js';
import { notify } from '../../domain/common.js';
import { meDTO, notifDTO, ticketDTO } from '../../domain/dto.js';
import { requireUser } from '../../middleware/index.js';
import { supplySchema } from '../auth/routes.js';

const r = Router();
r.use(requireUser({ allowBlocked: true })); // suspended users may still read their account and contact support
const active = req => { if (req.user.status === 'blocked') throw rule('Your account is suspended. Contact support to appeal.', 'ACCOUNT_SUSPENDED'); };

r.get('/me', (req, res) => res.json({ data: meDTO(req.user) }));

r.patch('/me', async (req, res) => {
  active(req);
  const b = parse(z.object({
    name: v.name.optional(), email: v.email.optional(),
    area: locationFields.area.optional(), lat: locationFields.lat, lng: locationFields.lng,
    supply: supplySchema.optional()
  }).strict(), req.body);
  const patch = { ...b };
  delete patch.lat; delete patch.lng;
  if (b.area) Object.assign(patch, locate(b));
  if (b.supply) patch.supply = JSON.stringify(b.supply);
  const [u] = await db('users').where({ id: req.user.id }).update({ ...patch, updatedAt: db.fn.now() }).returning('*');
  res.json({ data: meDTO(u) });
});

/** Turn on the buyer or seller side of an existing account (the marketplace's "switch role / become a seller"). */
r.post('/me/roles', async (req, res) => {
  active(req);
  const b = parse(z.object({
    role: v.role, supply: supplySchema.default([]),
    // The sign-up form may send updated profile fields along with the new role.
    name: v.name.optional(), email: v.email.optional(), area: locationFields.area.optional(), lat: locationFields.lat, lng: locationFields.lng
  }).refine(x => x.role !== 'seller' || x.supply.length > 0, { path: ['supply'], message: 'Pick at least one product you can supply' }), req.body);
  const col = b.role === 'seller' ? 'isSeller' : 'isBuyer';
  const profile = { ...(b.name ? { name: b.name } : {}), ...(b.email ? { email: b.email } : {}), ...(b.area ? locate(b) : {}) };
  if (req.user[col]) {
    if (!Object.keys(profile).length) return res.json({ data: meDTO(req.user) });
    const [row] = await db('users').where({ id: req.user.id }).update({ ...profile, updatedAt: db.fn.now() }).returning('*');
    return res.json({ data: meDTO(row) });
  }
  const u = await db.transaction(async trx => {
    const [row] = await trx('users').where({ id: req.user.id }).update({ [col]: true, ...profile, ...(b.role === 'seller' ? { supply: JSON.stringify(b.supply) } : {}), updatedAt: trx.fn.now() }).returning('*');
    await notify(trx, row.id, b.role, b.role === 'seller' ? '🌱' : '🛒', b.role === 'seller' ? 'Seller account enabled' : 'Buyer account enabled',
      b.role === 'seller' ? 'Upload photos of your first harvest to get verified.' : 'Browse produce near you and send deal requests.');
    return row;
  });
  res.json({ data: meDTO(u) });
});

r.get('/notifications', async (req, res) => {
  const q = parse(page.extend({ unread: v.bool.optional() }), req.query);
  const base = db('notifications').where({ userId: req.user.id }).modify(x => q.unread && x.where({ read: false }));
  const [rows, [{ unread }]] = await Promise.all([
    base.clone().orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset),
    db('notifications').where({ userId: req.user.id, read: false }).count({ unread: '*' })
  ]);
  res.json({ data: rows.map(notifDTO), meta: { unread, limit: q.limit, offset: q.offset } });
});

r.post('/notifications/read', async (req, res) => {
  // {ids:[…]} marks those; {all:true} or an empty body marks everything.
  const b = parse(z.object({ ids: z.array(v.id).max(500).optional(), all: z.boolean().optional() }), req.body);
  const n = await db('notifications').where({ userId: req.user.id, read: false }).modify(x => b.ids?.length && !b.all && x.whereIn('id', b.ids)).update({ read: true });
  res.json({ data: { updated: n } });
});

r.delete('/notifications/:id', async (req, res) => {
  const n = await db('notifications').where({ id: req.params.id, userId: req.user.id }).del();
  if (!n) throw notFound('Notification');
  res.status(204).end();
});

r.delete('/notifications', async (req, res) => {
  const q = parse(z.object({ readOnly: v.bool.default(false) }), req.query);
  const n = await db('notifications').where({ userId: req.user.id }).modify(x => q.readOnly && x.where({ read: true })).del();
  res.json({ data: { deleted: n } });
});

r.get('/tickets', async (req, res) => {
  const rows = await db('tickets').where({ userId: req.user.id }).orderBy('createdAt', 'desc').limit(100);
  res.json({ data: rows.map(t => ticketDTO(t)) });
});

r.post('/tickets', async (req, res) => {
  const b = parse(z.object({
    type: z.enum(['deal', 'product', 'account', 'payment', 'other']).default('other'),
    reason: z.string().trim().min(3).max(120),
    details: z.string().trim().max(2000).default(''),
    role: v.role.optional(),
    dealId: v.id.optional(), productId: v.id.optional()
  }).refine(x => x.reason !== 'Other' || x.details.length >= 5, { path: ['details'], message: 'Please describe the issue' }), req.body);
  if (b.dealId) {
    const d = await db('deals').where({ id: b.dealId }).first('buyerId', 'sellerId');
    if (!d || ![d.buyerId, d.sellerId].includes(req.user.id)) throw notFound('Deal');
  }
  if (b.productId && !(await db('products').where({ id: b.productId }).first('id'))) throw notFound('Listing');
  const role = b.role || (req.user.isBuyer ? 'buyer' : 'seller');
  const t = await db.transaction(async trx => {
    const [row] = await trx('tickets').insert({ id: newId('r'), type: b.type, userId: req.user.id, role, reason: b.reason, details: b.details, dealId: b.dealId || null, productId: b.productId || null }).returning('*');
    await notify(trx, req.user.id, role, '📨', 'Report received', `Ticket ${shortId(row.id)}: we'll look into "${row.reason}" and get back to you.`);
    return row;
  });
  res.status(201).json({ data: ticketDTO(t) });
});

/* The customer's side of the conversation. A reply puts the ticket back in the support queue;
   replying to a resolved ticket (within REOPEN_DAYS) re-opens it instead of forcing a new one. */
const REOPEN_DAYS = 30;
r.post('/tickets/:id/messages', async (req, res) => {
  const { text } = parse(z.object({ text: z.string().trim().min(2, 'Write a message').max(2000) }), req.body);
  const t = await db.transaction(async trx => {
    const t = await trx('tickets').where({ id: req.params.id, userId: req.user.id }).forUpdate().first();
    if (!t) throw notFound('Ticket');
    const reopen = ['resolved', 'closed'].includes(t.status);
    if (reopen && t.resolvedAt && Date.now() - t.resolvedAt > REOPEN_DAYS * 86400e3) {
      throw rule(`This ticket was closed more than ${REOPEN_DAYS} days ago. Please raise a new one.`, 'TICKET_TOO_OLD');
    }
    const notes = [{ id: newId('msg'), kind: 'customer', by: req.user.name, at: Date.now(), text }, ...(t.notes || [])];
    const status = reopen ? 'open' : t.status === 'waiting' ? 'in_progress' : t.status;
    const [row] = await trx('tickets').where({ id: t.id })
      .update({ notes: JSON.stringify(notes), status, ...(reopen ? { reopenedAt: trx.fn.now() } : {}), updatedAt: trx.fn.now() }).returning('*');
    return row;
  });
  res.json({ data: ticketDTO(t) });
});

export default r;
