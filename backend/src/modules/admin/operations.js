/* Admin operations — server-side versions of verdant-admin/src/services
   (userService, verificationService, productService, dealService, reviewService, riskService).
   Every write: permission check → one transaction → notification to the customer → audit entry. */
import express, { Router } from 'express';
import config from '../../config/index.js';
import db from '../../db/index.js';
import { parse, v, z, page } from '../../lib/validate.js';
import { rule, notFound, validation } from '../../lib/errors.js';
import { newId, round2, inr, shortId, newVerifyId } from '../../lib/util.js';
import { moveMoney, notify, audit, getSetting, setSetting } from '../../domain/common.js';
import { VERIFY_CHECKS, SUSPEND_REASONS, DEAL_STATUSES, PRODUCT_STATUSES, CATEGORIES, CAT_EMOJI } from '../../domain/constants.js';
import { adminUserDTO, productDTO, dealDTO, txnDTO, ticketDTO } from '../../domain/dto.js';
import { requirePerm as perm, ctx } from '../../middleware/index.js';
import { storage, sniffImage } from '../../adapters/storage.js';
import { statusAfterVerify, ingestImages } from '../products/service.js';

const r = Router();
export default r;
const text = (min, label) => z.string().trim().min(min, `${label} (at least ${min} characters)`).max(1000);
const roleOf = u => (u.isSeller && !u.isBuyer ? 'seller' : 'buyer');
const like = s => `%${s.replace(/[%_\\]/g, '\\$&')}%`;

/* ================= USERS ================= */
r.get('/users', perm('users.view'), async (req, res) => {
  const q = parse(page.extend({ q: z.string().trim().max(80).optional(), role: z.enum(['buyer', 'seller']).optional(), status: z.enum(['active', 'blocked']).optional() }), req.query);
  const base = db('users').modify(x => {
    if (q.q) x.where(w => w.whereILike('name', like(q.q)).orWhereILike('mobile', like(q.q)).orWhereILike('email', like(q.q)).orWhereILike('area', like(q.q)).orWhere('id', q.q));
    if (q.role) x.where(q.role === 'seller' ? 'isSeller' : 'isBuyer', true);
    if (q.status) x.where({ status: q.status });
  });
  const [rows, [{ total }]] = await Promise.all([base.clone().orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset), base.clone().count({ total: '*' })]);
  res.json({ data: rows.map(adminUserDTO), meta: { total, limit: q.limit, offset: q.offset } });
});

r.get('/users/:id', perm('users.view'), async (req, res) => {
  const u = await db('users').where({ id: req.params.id }).first();
  if (!u) throw notFound('User');
  const [deals, listings, txns, tickets, notes, adjustments, activity] = await Promise.all([
    db('deals').where({ buyerId: u.id }).orWhere({ sellerId: u.id }).orderBy('createdAt', 'desc').limit(200),
    db('products').where({ sellerId: u.id }).orderBy('createdAt', 'desc'),
    db('txns').where({ userId: u.id }).orderBy('createdAt', 'desc').limit(200),
    db('tickets').where({ userId: u.id }).orderBy('createdAt', 'desc'),
    db('userNotes').where({ userId: u.id }).orderBy('createdAt', 'desc'),
    db('adjustments').where({ userId: u.id }).orderBy('createdAt', 'desc'),
    db('auditLog').whereRaw("ref->>'id' = ? or ref->>'userId' = ?", [u.id, u.id]).orderBy('at', 'desc').limit(100)
  ]);
  res.json({ data: {
    user: { ...adminUserDTO(u), adminNotes: notes.map(n => ({ id: n.id, by: n.by, text: n.text, at: n.createdAt })) },
    deals: deals.map(d => dealDTO(d, null, { admin: true })), listings: listings.map(p => productDTO(p, { admin: true })),
    txns: txns.map(txnDTO), tickets: tickets.map(t => ticketDTO(t, { admin: true })), adjustments, activity
  } });
});

r.post('/users/:id/suspend', perm('users.suspend'), async (req, res) => {
  const b = parse(z.object({ reason: z.enum(SUSPEND_REASONS, { error: 'Choose a reason for the suspension' }), note: z.string().trim().max(500).default('') })
    .refine(x => x.reason !== 'Other' || x.note.length >= 5, { path: ['note'], message: 'Describe the reason' }), req.body);
  const out = await db.transaction(async trx => {
    const u = await trx('users').where({ id: req.params.id }).forUpdate().first();
    if (!u) throw notFound('User');
    if (u.status === 'blocked') throw rule('This user is already suspended.');
    const full = b.reason === 'Other' ? b.note : b.reason + (b.note ? ` — ${b.note}` : '');
    await trx('users').where({ id: u.id }).update({ status: 'blocked', blockReason: full, blockedAt: trx.fn.now(), blockedBy: req.admin.email, updatedAt: trx.fn.now() });
    const paused = await trx('products').where({ sellerId: u.id, status: 'live' }).update({ status: 'paused', pausedByAdmin: true, updatedAt: trx.fn.now() });
    await trx('refreshTokens').where({ subjectType: 'user', subjectId: u.id }).whereNull('revokedAt').update({ revokedAt: trx.fn.now() });
    await notify(trx, u.id, roleOf(u), '⛔', 'Account suspended', 'Your account has been suspended. Contact support to appeal.');
    await audit(trx, ctx(req), 'User suspended', `${u.name} (+91 ${u.mobile}) — ${full}${paused ? ` · ${paused} listing(s) paused` : ''}`, { type: 'user', id: u.id });
    return { paused };
  });
  res.json({ data: out });
});

r.post('/users/:id/reinstate', perm('users.suspend'), async (req, res) => {
  const { note } = parse(z.object({ note: z.string().trim().max(500).default('') }), req.body);
  await db.transaction(async trx => {
    const u = await trx('users').where({ id: req.params.id }).forUpdate().first();
    if (!u) throw notFound('User');
    if (u.status !== 'blocked') throw rule('This user is not suspended.');
    await trx('users').where({ id: u.id }).update({ status: 'active', blockReason: null, blockedAt: null, blockedBy: null, updatedAt: trx.fn.now() });
    await trx('products').where({ sellerId: u.id, pausedByAdmin: true }).update({ status: trx.raw("case when qty > 0 then 'live' else 'soldout' end"), pausedByAdmin: false, updatedAt: trx.fn.now() });
    await notify(trx, u.id, roleOf(u), '✅', 'Account restored', 'Your account is active again. Welcome back!');
    await audit(trx, ctx(req), 'User reinstated', `${u.name} (+91 ${u.mobile})${note ? ' — ' + note : ''}`, { type: 'user', id: u.id });
  });
  res.status(204).end();
});

r.post('/users/:id/notes', perm('users.view'), async (req, res) => {
  const b = parse(z.object({ text: text(3, 'Write a note') }), req.body);
  const u = await db('users').where({ id: req.params.id }).first('id', 'name');
  if (!u) throw notFound('User');
  const note = { id: newId('note'), userId: u.id, by: req.admin.email, text: b.text };
  await db.transaction(async trx => { await trx('userNotes').insert(note); await audit(trx, ctx(req), 'Note added to user', u.name, { type: 'user', id: u.id }); });
  res.status(201).json({ data: { id: note.id, by: note.by, text: note.text, at: Date.now() } });
});

/* ================= VERIFICATION ================= */
r.get('/verifications', perm('verify.manage'), async (req, res) => {
  const rows = await db('products as p').join('users as s', 's.id', 'p.sellerId').where('p.status', 'pending')
    .select('p.*', db.raw("json_build_object('id', s.id, 'name', s.name, 'area', s.area, 'verification', s.verification) as seller")).orderBy('p.submittedAt', 'asc');
  res.json({ data: rows.map(p => productDTO(p, { admin: true })), meta: { verifyMode: await getSetting(db, 'verifyMode') } });
});

r.put('/verifications/mode', perm('verify.manage'), async (req, res) => {
  const { mode } = parse(z.object({ mode: z.enum(['auto', 'manual']) }), req.body);
  await db.transaction(async trx => {
    await setSetting(trx, 'verifyMode', mode, req.admin.email);
    await audit(trx, ctx(req), 'Verification mode changed', mode === 'auto' ? 'Automatic' : 'Manual review');
  });
  res.json({ data: { mode } });
});

r.post('/products/:id/approve', perm('verify.manage'), async (req, res) => {
  const b = parse(z.object({ checks: z.record(z.string(), z.boolean()).default({}), note: z.string().trim().max(500).default('') }), req.body);
  if (VERIFY_CHECKS.some(k => !b.checks[k])) throw rule('Complete every checklist item before approving.');
  const p = await db.transaction(async trx => {
    const p = await trx('products').where({ id: req.params.id }).forUpdate().first();
    if (!p) throw notFound('Listing');
    if (p.status !== 'pending') throw rule('This product is no longer waiting for review.');
    const s = await trx('users').where({ id: p.sellerId }).first('id', 'name', 'demo');
    const review = { outcome: 'approved', by: req.admin.email, at: Date.now(), checks: b.checks, note: b.note };
    const patch = { status: statusAfterVerify(p), verifyAt: null, verifiedAt: trx.fn.now(), verifyId: p.verifyId || newVerifyId(), reviews: JSON.stringify([...(p.reviews || []), review]), updatedAt: trx.fn.now() };
    // Sample sellers can't add a price themselves, so publish them with sensible defaults (marketplace behaviour).
    if (s?.demo) Object.assign(patch, { status: 'live', price: p.price || 50, qty: p.qty || 3, slots: JSON.stringify(p.slots?.length ? p.slots : ['morning', 'evening']), description: p.description || 'Freshly harvested from my terrace.' });
    const [row] = await trx('products').where({ id: p.id }).update(patch).returning('*');
    await trx('users').where({ id: p.sellerId }).update({ verification: 'verified', updatedAt: trx.fn.now() });
    await notify(trx, p.sellerId, 'seller', '🛡️', 'Verified Grower!', row.status === 'verified'
      ? `Your ${p.name} photos passed verification. Add your price to publish.`
      : `Your ${p.name} photos passed verification and the listing is live for buyers nearby.`, { product: p.id });
    await audit(trx, ctx(req), 'Verification approved', `${p.name} by ${s?.name || '—'}${b.note ? ` — ${b.note}` : ''}`, { type: 'product', id: p.id, userId: p.sellerId });
    return row;
  });
  res.json({ data: productDTO(p, { admin: true }) });
});

r.post('/products/:id/decline', perm('verify.manage'), async (req, res) => {
  const b = parse(z.object({ kind: z.enum(['changes', 'reject']), reason: z.string().trim().min(3, 'Choose a reason — the grower will see it').max(200), note: z.string().trim().max(500).default('') })
    .refine(x => !x.reason.startsWith('Other') || x.note.length >= 5, { path: ['note'], message: 'Add a short note explaining what to change' }), req.body);
  const p = await db.transaction(async trx => {
    const p = await trx('products').where({ id: req.params.id }).forUpdate().first();
    if (!p) throw notFound('Listing');
    if (p.status !== 'pending') throw rule('This product is no longer waiting for review.');
    const outcome = b.kind === 'reject' ? 'rejected' : 'changes_requested';
    const declineReason = b.reason + (b.note ? ` — ${b.note}` : '');
    const [row] = await trx('products').where({ id: p.id }).update({
      status: 'declined', verifyAt: null, reviewOutcome: outcome, declineReason,
      reviews: JSON.stringify([...(p.reviews || []), { outcome, by: req.admin.email, at: Date.now(), reason: b.reason, note: b.note }]), updatedAt: trx.fn.now()
    }).returning('*');
    // (other listings keep the grower verified)
    const stillVerified = await trx('products').where({ sellerId: p.sellerId }).whereIn('status', ['verified', 'live', 'paused', 'soldout']).first('id');
    if (!stillVerified) await trx('users').where({ id: p.sellerId }).update({ verification: 'none', updatedAt: trx.fn.now() });
    if (b.kind === 'reject') await notify(trx, p.sellerId, 'seller', '🚫', 'Listing not approved', `We can't approve your ${p.name}: ${declineReason}. Contact support if you think this is a mistake.`, { product: p.id });
    else await notify(trx, p.sellerId, 'seller', '📷', 'Photos need another look', `Please re-upload your ${p.name} photos: ${declineReason}.`, { product: p.id });
    await audit(trx, ctx(req), b.kind === 'reject' ? 'Verification rejected' : 'Verification changes requested', `${p.name} — ${declineReason}`, { type: 'product', id: p.id, userId: p.sellerId });
    return row;
  });
  res.json({ data: productDTO(p, { admin: true }) });
});

/* ================= LISTINGS ================= */
r.get('/products', perm('products.view'), async (req, res) => {
  const q = parse(page.extend({ q: z.string().trim().max(80).optional(), status: z.enum(PRODUCT_STATUSES).optional(), hidden: v.bool.optional(), sellerId: v.id.optional() }), req.query);
  const base = db('products').modify(x => {
    if (q.q) x.whereILike('name', like(q.q));
    if (q.status) x.where({ status: q.status });
    if (q.hidden !== undefined) x.where({ hidden: q.hidden });
    if (q.sellerId) x.where({ sellerId: q.sellerId });
  });
  const [rows, [{ total }]] = await Promise.all([base.clone().orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset), base.clone().count({ total: '*' })]);
  res.json({ data: rows.map(p => productDTO(p, { admin: true })), meta: { total, limit: q.limit, offset: q.offset } });
});

const idsBody = z.object({ ids: z.array(v.id).min(1, 'No listings selected').max(200) });

r.post('/products/hide', perm('products.manage'), async (req, res) => {
  const b = parse(idsBody.extend({ reason: z.string().trim().min(3, 'Choose a reason — the grower will see it').max(200), note: z.string().trim().max(500).default('') }), req.body);
  const full = b.reason === 'Other' ? b.note : b.reason + (b.note ? ` — ${b.note}` : '');
  if (!full) throw rule('Describe the reason.');
  const n = await db.transaction(async trx => {
    const list = await trx('products').whereIn('id', b.ids).where({ hidden: false }).forUpdate();
    if (!list.length) throw rule('Selected listings are already hidden.');
    for (const p of list) {
      await trx('products').where({ id: p.id }).update({ hidden: true, featured: false, hiddenReason: full, hiddenAt: trx.fn.now(), hiddenBy: req.admin.email, updatedAt: trx.fn.now() });
      await notify(trx, p.sellerId, 'seller', '🙈', 'Listing hidden by admin', `Your ${p.name} listing was hidden: ${full}. Contact support for details.`, { product: p.id });
      await audit(trx, ctx(req), 'Listing hidden', `${p.name} — ${full}`, { type: 'product', id: p.id, userId: p.sellerId });
    }
    return list.length;
  });
  res.json({ data: { updated: n } });
});

r.post('/products/unhide', perm('products.manage'), async (req, res) => {
  const b = parse(idsBody, req.body);
  const n = await db.transaction(async trx => {
    const list = await trx('products').whereIn('id', b.ids).where({ hidden: true }).forUpdate();
    if (!list.length) throw rule('Selected listings are not hidden.');
    for (const p of list) {
      await trx('products').where({ id: p.id }).update({ hidden: false, hiddenReason: null, updatedAt: trx.fn.now() });
      await notify(trx, p.sellerId, 'seller', '👀', 'Listing visible again', `Your ${p.name} listing is visible to buyers again.`, { product: p.id });
      await audit(trx, ctx(req), 'Listing unhidden', p.name, { type: 'product', id: p.id, userId: p.sellerId });
    }
    return list.length;
  });
  res.json({ data: { updated: n } });
});

r.post('/products/feature', perm('products.manage'), async (req, res) => {
  const b = parse(idsBody.extend({ featured: z.boolean() }), req.body);
  const n = await db.transaction(async trx => {
    const list = await trx('products').whereIn('id', b.ids).forUpdate();
    if (!list.length) throw rule('No listings selected.');
    if (b.featured && list.some(p => p.hidden)) throw rule('Hidden listings cannot be featured. Unhide them first.');
    await trx('products').whereIn('id', list.map(p => p.id)).update({ featured: b.featured, updatedAt: trx.fn.now() });
    await audit(trx, ctx(req), b.featured ? 'Listing featured' : 'Listing unfeatured', list.map(p => p.name).join('; '));
    return list.length;
  });
  res.json({ data: { updated: n } });
});

r.post('/uploads', perm('products.manage'), express.raw({ type: ['image/*', 'application/octet-stream'], limit: config.uploadMaxBytes }), async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) throw validation('Send the image bytes with Content-Type: image/jpeg, image/png or image/webp.');
  const kind = sniffImage(buf);
  if (!kind) throw validation('Only JPEG, PNG or WebP photos are allowed.');
  const rawSeller = req.query.sellerId ? String(req.query.sellerId).trim() : '';
  const folder = /^[\w-]+$/.test(rawSeller) ? rawSeller : 'admin';
  const s = await storage();
  const out = await s.put(`products/${folder}/${newId('img')}.${kind.ext}`, buf, kind.type);
  res.status(201).json({ data: { url: out.url, key: out.key, contentType: kind.type, size: buf.length } });
});

const editProductBody = z.object({
  price: z.coerce.number().finite().positive('Enter a price above ₹0').max(100000, 'That price looks too high').optional(),
  qty: z.coerce.number().finite().min(0, 'Stock cannot be negative').max(100000).optional(),
  status: z.enum(['live', 'paused', 'soldout']).optional(),
  category: z.enum(CATEGORIES).optional(),
  unit: z.string().trim().min(1, 'Enter a unit').max(20).optional(),
  desc: z.string().trim().max(1000).optional(),
  images: z.array(z.string().min(1)).max(4, 'Keep at most 4 photos').optional(),
  expectedUpdatedAt: z.coerce.number().finite().positive().optional(),
  note: z.string().trim().max(300).default('')
}).refine(x => ['price', 'qty', 'status', 'category', 'unit', 'desc', 'images'].some(k => x[k] !== undefined), { message: 'Change at least one listing field first.' });

r.patch('/products/:id', perm('products.manage'), async (req, res) => {
  const b = parse(editProductBody, req.body);
  const target = await db('products').where({ id: req.params.id }).first('id', 'sellerId');
  if (!target) throw notFound('Listing');
  const nextImages = b.images !== undefined ? await ingestImages(target.sellerId, b.images) : undefined;
  let removedUrls = [];
  const updated = await db.transaction(async trx => {
    const p = await trx('products').where({ id: req.params.id }).forUpdate().first();
    if (!p) throw notFound('Listing');
    if (b.expectedUpdatedAt !== undefined && Number(p.updatedAt) !== b.expectedUpdatedAt) {
      throw rule('This listing was updated elsewhere. Refresh and try again.', 'CONFLICT');
    }
    const patch = {};
    const changes = [];
    if (b.price !== undefined) {
      const nextPrice = round2(b.price);
      if (nextPrice !== Number(p.price)) {
        patch.price = nextPrice;
        changes.push(`price ${Number(p.price) > 0 ? `${inr(p.price)} → ` : ''}${inr(nextPrice)}`);
      }
    }
    if (b.qty !== undefined) {
      const nextQty = round2(b.qty);
      if (nextQty !== Number(p.qty)) {
        patch.qty = nextQty;
        changes.push(`stock ${p.qty} → ${nextQty} ${b.unit || p.unit}`);
      }
    }
    if (b.category !== undefined && b.category !== p.category) {
      patch.category = b.category;
      patch.emoji = CAT_EMOJI[b.category] || p.emoji;
      changes.push(`category ${b.category}`);
    }
    if (b.unit !== undefined && b.unit !== p.unit) {
      patch.unit = b.unit;
      changes.push(`unit ${b.unit}`);
    }
    if (b.desc !== undefined && b.desc !== (p.description || '')) {
      patch.description = b.desc;
      changes.push('description updated');
    }
    const effectiveQty = patch.qty !== undefined ? patch.qty : Number(p.qty);
    if (b.status !== undefined && b.status !== p.status) {
      if (!['verified', 'live', 'paused', 'soldout'].includes(p.status)) {
        throw rule(`Cannot set status to ${b.status} while listing is ${p.status}.`);
      }
      if (b.status === 'live' && effectiveQty <= 0) {
        throw rule('Set stock above 0 before making a listing live.');
      }
      patch.status = b.status;
      if (b.status === 'live') patch.pausedByAdmin = false;
      changes.push(`status ${p.status} → ${b.status}`);
    } else if (patch.qty !== undefined && ['live', 'soldout'].includes(p.status)) {
      const autoStatus = patch.qty <= 0 ? 'soldout' : 'live';
      if (autoStatus !== p.status) patch.status = autoStatus;
    }
    if (nextImages !== undefined && JSON.stringify(p.images || []) !== JSON.stringify(nextImages)) {
      removedUrls = (p.images || []).filter(u => typeof u === 'string' && !nextImages.includes(u));
      patch.images = JSON.stringify(nextImages);
      changes.push(`photos (${nextImages.length})`);
    }
    if (!changes.length) throw rule('No listing changes to save.');
    const [row] = await trx('products').where({ id: p.id }).update({ ...patch, updatedAt: trx.fn.now() }).returning('*');
    const detail = `${p.name}: ${changes.join(', ')}${b.note ? ` — ${b.note}` : ''}`;
    await notify(trx, p.sellerId, 'seller', '✏️', 'Listing updated by admin', `Your ${detail}.`, { product: p.id });
    await audit(trx, ctx(req), 'Listing updated', detail, { type: 'product', id: p.id, userId: p.sellerId });
    return row;
  });
  if (removedUrls.length) {
    const s = await storage();
    const prefix = `${s.baseUrl}/products/`;
    await Promise.all(removedUrls.filter(u => u.startsWith(prefix)).map(u => s.remove(u.slice(s.baseUrl.length + 1))));
  }
  res.json({ data: productDTO(updated, { admin: true }) });
});

/* ================= DEALS ================= */
r.get('/deals', perm('deals.view'), async (req, res) => {
  const q = parse(page.extend({ status: z.enum(DEAL_STATUSES).optional(), userId: v.id.optional(), disputed: v.bool.optional() }), req.query);
  const base = db('deals').modify(x => {
    if (q.status) x.where({ status: q.status });
    if (q.userId) x.where(w => w.where({ buyerId: q.userId }).orWhere({ sellerId: q.userId }));
    if (q.disputed) x.whereNotNull('dispute').whereRaw("dispute->>'resolvedAt' is null");
  });
  const [rows, [{ total }]] = await Promise.all([base.clone().orderBy('createdAt', 'desc').limit(q.limit).offset(q.offset), base.clone().count({ total: '*' })]);
  res.json({ data: rows.map(d => dealDTO(d, null, { admin: true })), meta: { total, limit: q.limit, offset: q.offset } });
});

r.get('/deals/:id', perm('deals.view'), async (req, res) => {
  const d = await db('deals').where({ id: req.params.id }).first();
  if (!d) throw notFound('Deal');
  const [messages, buyer, seller, activity] = await Promise.all([
    db('dealMessages').where({ dealId: d.id }).orderBy('createdAt'),
    db('users').where({ id: d.buyerId }).first(), db('users').where({ id: d.sellerId }).first(),
    db('auditLog').whereRaw("ref->>'id' = ?", [d.id]).orderBy('at', 'desc')
  ]);
  res.json({ data: { ...dealDTO(d, messages, { admin: true }), buyer: adminUserDTO(buyer), seller: adminUserDTO(seller), activity } });
});

async function cancelOneDeal(trx, req, d, reason, { notifyParties = true } = {}) {
  if (d.status === 'accepted' && d.productId) {
    const p = await trx('products').where({ id: d.productId }).forUpdate().first();
    if (p) await trx('products').where({ id: p.id }).update({ qty: round2(p.qty + d.qty), ...(p.status === 'soldout' ? { status: 'live' } : {}), updatedAt: trx.fn.now() });
  }
  const refund = round2(d.fee - (d.refund || 0));
  if (refund > 0) await moveMoney(trx, { userId: d.buyerId, wallet: 'buyer', amount: refund, title: `Refund · deal cancelled by support (${d.name})`, refType: 'deal', refId: d.id });
  const dispute = d.dispute && !d.dispute.resolvedAt ? JSON.stringify({ ...d.dispute, resolvedAt: Date.now(), resolvedBy: req.admin.email, resolution: 'Deal cancelled and refunded' }) : undefined;
  const [row] = await trx('deals').where({ id: d.id }).update({ status: 'cancelled', cancelledBy: 'admin', cancelReason: reason, closedAt: trx.fn.now(), refund: d.fee, ...(dispute ? { dispute } : {}), updatedAt: trx.fn.now() }).returning('*');
  if (notifyParties) {
    await notify(trx, d.buyerId, 'buyer', '🛑', 'Deal cancelled by support', `${reason}. ${inr(refund)} refunded to your wallet.`, { deal: d.id });
    await notify(trx, d.sellerId, 'seller', '🛑', 'Deal cancelled by support', `The deal for ${d.name} was cancelled: ${reason}.`, { deal: d.id });
  }
  await audit(trx, ctx(req), 'Deal cancelled by admin', `${shortId(d.id)} ${d.name} ${inr(d.amount)} — ${reason} · refund ${inr(refund)}`, { type: 'deal', id: d.id });
  return { row, refund };
}

/** Support cancels open deals in bulk: full fee refund, reserved stock released, grouped notices per order. */
r.post('/deals/bulk-cancel', perm('deals.manage'), async (req, res) => {
  const b = parse(z.object({
    ids: z.array(v.id).min(1, 'Select at least one deal').max(100),
    reason: text(5, 'Give a reason — both parties will see it')
  }), req.body);
  const out = await db.transaction(async trx => {
    const rows = await trx('deals').whereIn('id', b.ids).whereIn('status', ['pending', 'accepted']).orderBy('id', 'asc').forUpdate();
    if (!rows.length) throw rule('No open deals selected to cancel.');
    let totalRefund = 0;
    const byGroup = new Map();
    for (const row of rows) {
      const { row: cancelled, refund } = await cancelOneDeal(trx, req, row, b.reason, { notifyParties: false });
      totalRefund = round2(totalRefund + refund);
      const gk = cancelled.orderGroupId || cancelled.id;
      const entry = byGroup.get(gk) || { buyerId: cancelled.buyerId, sellerId: cancelled.sellerId, dealId: cancelled.id, names: [], refund: 0 };
      entry.names.push(cancelled.name);
      entry.refund = round2(entry.refund + refund);
      byGroup.set(gk, entry);
    }
    for (const g of byGroup.values()) {
      const label = g.names.length > 1 ? `${g.names.length} items (${g.names.join(', ')})` : g.names[0];
      await notify(trx, g.buyerId, 'buyer', '🛑', 'Deal cancelled by support', `${label}: ${b.reason}. ${inr(g.refund)} refunded to your wallet.`, { deal: g.dealId });
      await notify(trx, g.sellerId, 'seller', '🛑', 'Deal cancelled by support', `The deal for ${label} was cancelled: ${b.reason}.`, { deal: g.dealId });
    }
    return { cancelled: rows.length, totalRefund };
  });
  res.json({ data: out });
});

/** Support cancels an open deal: the full fee is refunded, reserved stock released, both parties told. */
r.post('/deals/:id/cancel', perm('deals.manage'), async (req, res) => {
  const { reason } = parse(z.object({ reason: text(5, 'Give a reason — both parties will see it') }), req.body);
  const { row: d } = await db.transaction(async trx => {
    const row = await trx('deals').where({ id: req.params.id }).forUpdate().first();
    if (!row) throw notFound('Deal');
    if (!['pending', 'accepted'].includes(row.status)) throw rule(`A ${row.status} deal can't be cancelled.`);
    return cancelOneDeal(trx, req, row, reason);
  });
  res.json({ data: dealDTO(d, null, { admin: true }) });
});

r.post('/deals/:id/dispute', perm('deals.flag'), async (req, res) => {
  const { reason } = parse(z.object({ reason: text(5, 'Describe the dispute') }), req.body);
  await db.transaction(async trx => {
    const d = await trx('deals').where({ id: req.params.id }).forUpdate().first();
    if (!d) throw notFound('Deal');
    if (d.dispute && !d.dispute.resolvedAt) throw rule('This deal already has an open dispute.');
    await trx('deals').where({ id: d.id }).update({ dispute: JSON.stringify({ reason, by: req.admin.email, at: Date.now() }), updatedAt: trx.fn.now() });
    await audit(trx, ctx(req), 'Deal flagged as disputed', `${shortId(d.id)} — ${reason}`, { type: 'deal', id: d.id });
  });
  res.status(204).end();
});

r.post('/deals/:id/resolve', perm('deals.flag'), async (req, res) => {
  const { resolution } = parse(z.object({ resolution: text(5, 'Describe how it was resolved') }), req.body);
  await db.transaction(async trx => {
    const d = await trx('deals').where({ id: req.params.id }).forUpdate().first();
    if (!d?.dispute || d.dispute.resolvedAt) throw rule('No open dispute on this deal.');
    await trx('deals').where({ id: d.id }).update({ dispute: JSON.stringify({ ...d.dispute, resolvedAt: Date.now(), resolvedBy: req.admin.email, resolution }), updatedAt: trx.fn.now() });
    await audit(trx, ctx(req), 'Dispute resolved', `${shortId(d.id)} — ${resolution}`, { type: 'deal', id: d.id });
  });
  res.status(204).end();
});

r.post('/deals/:id/notes', perm('deals.view'), async (req, res) => {
  const b = parse(z.object({ text: text(3, 'Write a note') }), req.body);
  const note = { id: newId('note'), by: req.admin.email, at: Date.now(), text: b.text };
  await db.transaction(async trx => {
    const d = await trx('deals').where({ id: req.params.id }).forUpdate().first('id', 'adminNotes');
    if (!d) throw notFound('Deal');
    await trx('deals').where({ id: d.id }).update({ adminNotes: JSON.stringify([note, ...(d.adminNotes || [])]) });
    await audit(trx, ctx(req), 'Note added to deal', shortId(d.id), { type: 'deal', id: d.id });
  });
  res.status(201).json({ data: note });
});

/* ================= REVIEWS ================= */
r.get('/reviews', perm('reviews.moderate'), async (req, res) => {
  const q = parse(page.extend({ state: z.enum(['all', 'unchecked', 'hidden']).default('all') }), req.query);
  const rows = await db('deals').where('rated', '>', 0).modify(x => {
    if (q.state === 'unchecked') x.whereNull('reviewChecked');
    if (q.state === 'hidden') x.whereNotNull('reviewHidden');
  }).orderBy('receivedAt', 'desc').limit(q.limit).offset(q.offset);
  res.json({ data: rows.map(d => dealDTO(d, null, { admin: true })) });
});

r.post('/reviews/:dealId/hide', perm('reviews.moderate'), async (req, res) => {
  const { reason } = parse(z.object({ reason: text(5, 'Give a reason') }), req.body);
  await db.transaction(async trx => {
    const d = await trx('deals').where({ id: req.params.dealId }).forUpdate().first();
    if (!d?.rated) throw notFound('Review');
    if (d.reviewHidden) throw rule('This review is already hidden.');
    const stamp = { by: req.admin.email, at: Date.now() };
    await trx('deals').where({ id: d.id }).update({ reviewHidden: JSON.stringify({ ...stamp, reason }), reviewChecked: JSON.stringify(stamp) });
    await notify(trx, d.buyerId, 'buyer', '🙈', 'Your review was hidden', `Your review of ${d.name} was hidden because it didn't follow our review guidelines: ${reason}`);
    await audit(trx, ctx(req), 'Review hidden', `${d.rated}★ on ${d.name} — ${reason}`, { type: 'deal', id: d.id });
  });
  res.status(204).end();
});

r.post('/reviews/:dealId/restore', perm('reviews.moderate'), async (req, res) => {
  await db.transaction(async trx => {
    const d = await trx('deals').where({ id: req.params.dealId }).forUpdate().first();
    if (!d?.reviewHidden) throw rule('This review is not hidden.');
    await trx('deals').where({ id: d.id }).update({ reviewHidden: null });
    await audit(trx, ctx(req), 'Review restored', `${d.rated}★ on ${d.name}`, { type: 'deal', id: d.id });
  });
  res.status(204).end();
});

r.post('/reviews/checked', perm('reviews.moderate'), async (req, res) => {
  const { ids } = parse(z.object({ ids: z.array(v.id).min(1).max(500) }), req.body);
  const n = await db.transaction(async trx => {
    const n = await trx('deals').whereIn('id', ids).where('rated', '>', 0).whereNull('reviewChecked').update({ reviewChecked: JSON.stringify({ by: req.admin.email, at: Date.now() }) });
    if (!n) throw rule('Nothing to mark.');
    await audit(trx, ctx(req), 'Reviews marked as checked', `${n} review(s)`);
    return n;
  });
  res.json({ data: { updated: n } });
});

/* ================= RISK DECISIONS ================= */
/* Signals are computed by the admin portal (src/data/risk.js); the server stores the reviewed decision.
   `signature` pins it to the exact signals reviewed so a new signal reopens the case. */
r.get('/risk-cases', perm('risk.view'), async (req, res) => res.json({ data: await db('riskCases').select() }));
r.put('/risk-cases/:userId', perm('risk.manage'), async (req, res) => {
  const b = parse(z.object({ status: z.enum(['watch', 'cleared']), signature: z.string().max(500).default(''), note: z.string().trim().max(500).default('') })
    .refine(x => x.status !== 'cleared' || x.note.length >= 5, { path: ['note'], message: 'Explain why this is a false positive (at least 5 characters)' }), req.body);
  const u = await db('users').where({ id: req.params.userId }).first('id', 'name');
  if (!u) throw notFound('User');
  const row = { userId: u.id, status: b.status, signature: b.signature, note: b.note, by: req.admin.email, at: new Date() };
  await db.transaction(async trx => {
    await trx('riskCases').insert(row).onConflict('userId').merge();
    await audit(trx, ctx(req), b.status === 'cleared' ? 'Risk case cleared' : 'Risk case on watch', `${u.name}${b.note ? ' — ' + b.note : ''}`, { type: 'user', id: u.id });
  });
  res.json({ data: { ...row, at: row.at.getTime() } });
});
