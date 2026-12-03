/* =====================================================================
   Customer-app routes used by the React app (verdant-vision-react/src/api/client.js):
     GET  /v1/bootstrap                 everything one screen load needs, in the app's DB shape
     POST /v1/auth/demo-login {userId}  one-tap sign-in as a SAMPLE account (only when DEMO_LOGIN=true)
     GET  /v1/cart   PUT /v1/cart {items}
     POST /v1/wallet/topup {wallet, amount}   instant top-up — demo payments only; real gateways use
                                              /v1/wallet/topups + /confirm (see wallet/routes.js)
     POST /v1/community/posts {text}   POST /v1/community/posts/:id/like
     GET  /v1/crops   POST /v1/crops {name, daysToHarvest, stage}   DELETE /v1/crops/:id
   All data comes from PostgreSQL; nothing here bypasses the marketplace rules.
   ===================================================================== */
import { Router } from 'express';
import db from '../../db/index.js';
import config from '../../config/index.js';
import { parse, v, z } from '../../lib/validate.js';
import { notFound, rule, AppError } from '../../lib/errors.js';
import { newId } from '../../lib/util.js';
import { getRules } from '../../domain/common.js';
import { meDTO, publicUserDTO, productDTO, dealDTO, txnDTO, notifDTO, ticketDTO } from '../../domain/dto.js';
import { requireUser, optionalUser, authLimiter } from '../../middleware/index.js';
import { issueSession, publicSession } from '../auth/tokens.js';
import { settleAutoVerify } from '../products/service.js';
import { payments } from '../../adapters/payments.js';
import { creditPayment } from '../wallet/routes.js';

const r = Router();
export default r;

const postDTO = (p, likedSet) => ({ id: p.id, userId: p.userId, author: p.author, area: p.area, text: p.text, likes: p.likes, liked: !!likedSet?.has(p.id), at: p.createdAt });
const cropDTO = c => ({ id: c.id, userId: c.userId, name: c.name, stage: c.stage, daysToHarvest: c.daysToHarvest, sownAgo: Math.max(1, Math.floor((Date.now() - c.sownAt) / 86400e3) + 1), sownAt: c.sownAt });

r.get('/bootstrap', optionalUser, async (req, res) => {
  const me = req.user && req.user.status === 'active' ? req.user : null;
  // A suspended person sees the public catalogue, plus why they are suspended and their support
  // tickets, so they can appeal from the app (the ticket endpoints allow suspended users).
  const suspended = req.user && req.user.status === 'blocked' ? req.user : null;
  if (me?.isSeller) await settleAutoVerify(me.id);
  const [products, deals, posts] = await Promise.all([
    db('products as p').join('users as s', 's.id', 'p.sellerId')
      .where(w => w.where(x => x.whereIn('p.status', ['live', 'soldout']).where({ 'p.hidden': false, 's.status': 'active' }))
        .modify(x => me && x.orWhere('p.sellerId', me.id)))
      .orderBy([{ column: 'p.featured', order: 'desc' }, { column: 'p.createdAt', order: 'desc' }]).limit(500).select('p.*'),
    me ? db('deals').where({ buyerId: me.id }).orWhere({ sellerId: me.id }).orderBy('createdAt', 'desc').limit(200) : [],
    db('posts').where({ hidden: false }).orderBy('createdAt', 'desc').limit(50)
  ]);
  const dealIds = deals.map(d => d.id);
  const [messages, txns, notifications, crops, cart, likes, tickets] = await Promise.all([
    dealIds.length ? db('deal_messages as m').leftJoin('users as u', 'u.id', 'm.fromId').whereIn('m.dealId', dealIds).orderBy('m.createdAt').select('m.*', 'u.name as senderName') : [],
    me ? db('txns').where({ userId: me.id }).orderBy('createdAt', 'desc').limit(200) : [],
    me ? db('notifications').where({ userId: me.id }).orderBy('createdAt', 'desc').limit(100) : [],
    me ? db('crops').where({ userId: me.id }).orderBy('createdAt') : [],
    me ? db('carts').where({ userId: me.id }).first('items') : null,
    me && posts.length ? db('post_likes').where({ userId: me.id }).whereIn('postId', posts.map(p => p.id)).select('postId') : [],
    (me || suspended) ? db('tickets').where({ userId: (me || suspended).id }).orderBy('updatedAt', 'desc').limit(50) : []
  ]);
  // People the screens need to show: sellers of listed produce + my deal counterparties. Public fields only.
  const ids = new Set([...products.map(p => p.sellerId), ...deals.flatMap(d => [d.buyerId, d.sellerId])]);
  if (config.DEMO_LOGIN) (await db('users').where({ demo: true, status: 'active' }).select('id')).forEach(u => ids.add(u.id));
  if (me) ids.delete(me.id);
  const people = ids.size ? await db('users').whereIn('id', [...ids]) : [];
  const msgsBy = {}; messages.forEach(m => (msgsBy[m.dealId] ||= []).push(m));
  const liked = new Set(likes.map(l => l.postId));
  res.json({ data: {
    version: 1,
    me: me ? meDTO(me) : null,
    users: [...(me ? [meDTO(me)] : []), ...people.map(publicUserDTO)],
    products: products.map(p => productDTO(p)),
    deals: deals.map(d => dealDTO(d, msgsBy[d.id] || [])),
    txns: txns.map(txnDTO),
    notifications: notifications.map(notifDTO),
    tickets: tickets.map(t => ticketDTO(t)),   // my help & support conversations (live via the 'tickets' topic)
    posts: posts.map(p => postDTO(p, liked)),
    crops: crops.map(cropDTO),
    carts: me ? { [me.id]: cart?.items || [] } : {},
    settings: await getRules(db),
    features: { demoLogin: config.DEMO_LOGIN, payments: payments().name },
    ...(suspended ? { suspended: { name: suspended.name, reason: suspended.blockReason || null, at: suspended.blockedAt || null } } : {})
  } });
});

/* Local demos only: sign in as a seeded sample account without an SMS. Refused in production by config. */
r.post('/auth/demo-login', authLimiter, async (req, res) => {
  if (!config.DEMO_LOGIN) throw new AppError(403, 'DEMO_LOGIN_DISABLED', 'Demo sign-in is turned off on this server. Sign in with your mobile number.');
  const { userId } = parse(z.object({ userId: v.id }), req.body);
  const u = await db('users').where({ id: userId, demo: true }).first();
  if (!u) throw notFound('Demo account');
  if (u.status === 'blocked') throw new AppError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended.');
  const s = await issueSession(db, { type: 'user', subjectId: u.id, meta: { ip: req.ip, userAgent: req.get('user-agent') } });
  res.json({ data: { user: meDTO(u), session: publicSession(s) } });
});

/* ---------- Cart (server copy so it follows the user across devices) ---------- */
r.get('/cart', requireUser(), async (req, res) => {
  const c = await db('carts').where({ userId: req.user.id }).first('items');
  res.json({ data: c?.items || [] });
});
r.put('/cart', requireUser(), async (req, res) => {
  const { items } = parse(z.object({ items: z.array(z.object({ productId: v.id, qty: v.qty })).max(50) }), req.body);
  // Merge duplicate lines and drop products that no longer exist.
  const merged = Object.values(items.reduce((m, i) => ((m[i.productId] = { productId: i.productId, qty: (m[i.productId]?.qty || 0) + i.qty }), m), {}));
  const existing = new Set((await db('products').whereIn('id', merged.map(i => i.productId)).select('id')).map(p => p.id));
  const clean = merged.filter(i => existing.has(i.productId));
  await db('carts').insert({ userId: req.user.id, items: JSON.stringify(clean), updatedAt: db.fn.now() }).onConflict('userId').merge(['items', 'updatedAt']);
  res.json({ data: clean });
});

/* ---------- Instant top-up (demo payment driver only) ---------- */
r.post('/wallet/topup', requireUser(), async (req, res) => {
  const b = parse(z.object({ wallet: v.wallet, amount: z.coerce.number().min(config.TOPUP_MIN).max(config.TOPUP_MAX) }), req.body);
  const provider = payments();
  if (provider.name !== 'demo') throw rule('Use the payment checkout: POST /v1/wallet/topups, then /v1/wallet/topups/:id/confirm.', 'CHECKOUT_REQUIRED');
  if (!req.user[b.wallet === 'seller' ? 'isSeller' : 'isBuyer']) throw rule(`You don't have a ${b.wallet} account yet.`);
  const amount = Math.round(b.amount * 100) / 100;
  const id = newId('pay');
  const order = await provider.createOrder({ amount, receipt: id });
  await db('payments').insert({ id, userId: req.user.id, wallet: b.wallet, amount, provider: provider.name, providerOrderId: order.orderId });
  await creditPayment(id, provider.verifyCheckout({ orderId: order.orderId }).paymentId);
  res.json({ data: meDTO(await db('users').where({ id: req.user.id }).first()) });
});

/* ---------- Community ---------- */
r.get('/community/posts', optionalUser, async (req, res) => {
  const posts = await db('posts').where({ hidden: false }).orderBy('createdAt', 'desc').limit(100);
  const liked = req.user ? new Set((await db('post_likes').where({ userId: req.user.id }).select('postId')).map(l => l.postId)) : null;
  res.json({ data: posts.map(p => postDTO(p, liked)) });
});

r.post('/community/posts', requireUser(), async (req, res) => {
  const { text } = parse(z.object({ text: z.string().trim().min(3, 'Write something to share').max(600) }), req.body);
  const recent = await db('posts').where({ userId: req.user.id }).where('createdAt', '>', new Date(Date.now() - 60e3)).first('id');
  if (recent) throw rule('Please wait a minute before posting again.', 'SLOW_DOWN');
  const [p] = await db('posts').insert({ id: newId('post'), userId: req.user.id, author: req.user.name, area: req.user.area, text }).returning('*');
  res.status(201).json({ data: postDTO(p) });
});

r.post('/community/posts/:id/like', requireUser(), async (req, res) => {
  const out = await db.transaction(async trx => {
    const p = await trx('posts').where({ id: req.params.id, hidden: false }).forUpdate().first();
    if (!p) throw notFound('Post');
    const removed = await trx('post_likes').where({ postId: p.id, userId: req.user.id }).del();
    if (!removed) await trx('post_likes').insert({ postId: p.id, userId: req.user.id });
    const [row] = await trx('posts').where({ id: p.id }).update({ likes: trx.raw('greatest(likes + ?, 0)', [removed ? -1 : 1]) }).returning('*');
    return postDTO(row, removed ? null : new Set([row.id]));
  });
  res.json({ data: out });
});

/* ---------- Grow Hub crops ---------- */
r.get('/crops', requireUser(), async (req, res) => res.json({ data: (await db('crops').where({ userId: req.user.id }).orderBy('createdAt')).map(cropDTO) }));
r.post('/crops', requireUser(), async (req, res) => {
  const b = parse(z.object({ name: z.string().trim().min(1, 'Enter crop name').max(80), daysToHarvest: z.coerce.number().int().min(1).max(400).default(60), stage: z.string().trim().max(60).default('Seedling Germination') }), req.body);
  const count = await db('crops').where({ userId: req.user.id }).count({ n: '*' });
  if (count[0].n >= 100) throw rule('You can track up to 100 crops.');
  const [c] = await db('crops').insert({ id: newId('crop'), userId: req.user.id, ...b }).returning('*');
  res.status(201).json({ data: cropDTO(c) });
});
r.delete('/crops/:id', requireUser(), async (req, res) => {
  const n = await db('crops').where({ id: req.params.id, userId: req.user.id }).del();
  if (!n) throw notFound('Crop');
  res.status(204).end();
});
