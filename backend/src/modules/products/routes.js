/* Listings.
   Public:  GET /v1/products   GET /v1/products/:id   GET /v1/sellers/:id
   Seller:  GET /v1/me/products   POST /v1/me/products   PUT /v1/me/products/:id (re-submit details)
            POST /v1/me/products/:id/publish   POST …/pause   POST …/resume   DELETE /v1/me/products/:id
   Upload:  POST /v1/uploads  (raw image body; returns { url } to put in `images`) */
import { Router } from 'express';
import express from 'express';
import db from '../../db/index.js';
import config from '../../config/index.js';
import { parse, v, z, page } from '../../lib/validate.js';
import { notFound, rule, validation } from '../../lib/errors.js';
import { newId } from '../../lib/util.js';
import { CATEGORIES, CAT_EMOJI, SLOTS } from '../../domain/constants.js';
import { productDTO, publicUserDTO, dealDTO } from '../../domain/dto.js';
import { requireUser, optionalUser } from '../../middleware/index.js';
import { storage, sniffImage } from '../../adapters/storage.js';
import { submitDetails, publish, setPaused, removeListing, settleAutoVerify, restock } from './service.js';

export const publicRouter = Router();
export const sellerRouter = Router();
export const uploadRouter = Router();

/* Great-circle distance from a point to the seller, in SQL so it can filter and sort. */
const distanceSql = 'cast(12742 * asin(sqrt(power(sin(radians(s.lat - ?) / 2), 2) + cos(radians(?)) * cos(radians(s.lat)) * power(sin(radians(s.lng - ?) / 2), 2))) as double precision)';

publicRouter.get('/products', optionalUser, async (req, res) => {
  const q = parse(page.extend({
    q: z.string().trim().max(60).optional(),
    category: z.enum(CATEGORIES).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(), lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: z.coerce.number().positive().max(100).optional(),
    maxPrice: z.coerce.number().positive().optional(),
    slot: z.enum(SLOTS).optional(),
    minRating: z.coerce.number().min(0).max(5).optional(),
    sellerId: v.id.optional(),
    sort: z.enum(['near', 'price_asc', 'price_desc', 'newest', 'rating']).default('newest')
  }), req.query);
  const origin = q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : req.user?.lat != null ? { lat: req.user.lat, lng: req.user.lng } : null;
  const base = db('products as p').join('users as s', 's.id', 'p.sellerId')
    .where({ 'p.status': 'live', 'p.hidden': false, 's.status': 'active' })
    .modify(x => {
      if (q.q) x.whereILike('p.name', `%${q.q.replace(/[%_\\]/g, '\\$&')}%`);
      if (q.category) x.where('p.category', q.category);
      if (q.maxPrice) x.where('p.price', '<=', q.maxPrice);
      if (q.slot) x.whereRaw('p.slots \\? ?', [q.slot]);
      if (q.minRating) x.where('s.rating', '>=', q.minRating);
      if (q.sellerId) x.where('p.sellerId', q.sellerId);
      if (req.user) x.whereNot('p.sellerId', req.user.id);
      if (origin && q.radiusKm) x.whereRaw(`${distanceSql} <= ?`, [origin.lat, origin.lat, origin.lng, q.radiusKm]);
    });
  const rows = await base.clone()
    .select('p.*', db.raw('json_build_object(\'id\', s.id, \'name\', s.name, \'area\', s.area, \'lat\', s.lat, \'lng\', s.lng, \'rating\', s.rating, \'ratingCount\', s.rating_count, \'verification\', s.verification) as seller'))
    .modify(x => origin && x.select(db.raw(`${distanceSql} as distance_km`, [origin.lat, origin.lat, origin.lng])))
    .modify(x => {
      if (q.sort === 'near' && origin) x.orderBy('distanceKm', 'asc');
      else if (q.sort === 'price_asc') x.orderBy('p.price', 'asc');
      else if (q.sort === 'price_desc') x.orderBy('p.price', 'desc');
      else if (q.sort === 'rating') x.orderBy('s.rating', 'desc');
      x.orderBy([{ column: 'p.featured', order: 'desc' }, { column: 'p.createdAt', order: 'desc' }]);
    })
    .limit(q.limit).offset(q.offset);
  const [{ total }] = await base.clone().count({ total: '*' });
  res.json({ data: rows.map(p => productDTO(p)), meta: { total, limit: q.limit, offset: q.offset, origin } });
});

publicRouter.get('/products/:id', optionalUser, async (req, res) => {
  const p = await db('products').where({ id: req.params.id }).first();
  const own = p && req.user?.id === p.sellerId;
  if (!p || (!own && (p.status !== 'live' && p.status !== 'soldout' || p.hidden))) throw notFound('Listing');
  const s = await db('users').where({ id: p.sellerId }).first();
  if (!s || (!own && s.status !== 'active')) throw notFound('Listing');
  res.json({ data: productDTO({ ...p, seller: publicUserDTO(s) }) });
});

publicRouter.get('/sellers/:id', async (req, res) => {
  const s = await db('users').where({ id: req.params.id, isSeller: true, status: 'active' }).first();
  if (!s) throw notFound('Grower');
  const [listings, reviews, [{ completed }]] = await Promise.all([
    db('products').where({ sellerId: s.id, status: 'live', hidden: false }).orderBy('createdAt', 'desc').limit(50),
    db('deals').where({ sellerId: s.id }).where('rated', '>', 0).whereNull('reviewHidden').orderBy('receivedAt', 'desc').limit(20)
      .select('id', 'name', 'rated', 'review', 'receivedAt'),
    db('deals').where({ sellerId: s.id, status: 'received' }).count({ completed: '*' })
  ]);
  res.json({ data: { seller: publicUserDTO(s), completedDeals: completed, listings: listings.map(p => productDTO(p)), reviews: reviews.map(r => ({ dealId: r.id, name: r.name, rated: r.rated, review: r.review, at: r.receivedAt })) } });
});

/* ---------- Seller ---------- */
sellerRouter.use(requireUser());
sellerRouter.use((req, res, next) => (req.user.isSeller ? next() : next(rule('Turn on your seller account first.', 'NOT_A_SELLER'))));

const detailsSchema = z.object({
  name: z.string().trim().min(1, 'Choose or type what you harvested').max(60),
  category: z.enum(CATEGORIES).default('Other'),
  unit: z.string().trim().min(1).max(20).default('kg'),
  images: z.array(z.string()).min(1, 'Add at least one photo of the produce').max(4),
  harvestDate: z.union([z.number(), z.string()]).default(() => Date.now()).pipe(z.coerce.date()).refine(d => d.getTime() <= Date.now() + 86400e3, 'Harvest date cannot be in the future'),
  methods: z.array(z.string().trim().max(40)).max(12).default([]),
  pesticideFree: z.literal(true, { error: 'Please confirm the pesticide-free assurance' }),
  emoji: z.string().trim().max(12).optional(),
  catalogSlug: z.string().trim().max(40).optional(),   // crop picked in the app; unknown slugs fall back to matching the name
  // Optional: price step in the same request (the React app's one-step form).
  price: z.coerce.number().positive('Enter a price above ₹0').max(100000, 'That price looks too high').optional(),
  qty: z.coerce.number().min(0).max(100000).optional(),
  slots: z.array(z.enum(SLOTS)).optional(),
  desc: z.string().trim().max(1000).optional()
}).refine(x => !x.price || (x.slots?.length && x.qty !== undefined), { path: ['slots'], message: 'Pick at least one pickup time' })
  .transform(x => ({ ...x, emoji: x.emoji || CAT_EMOJI[x.category] || '🌱' }));
const publishSchema = z.object({
  price: z.coerce.number().positive('Enter a price above ₹0').max(100000, 'That price looks too high'),
  qty: z.coerce.number().min(0).max(100000),
  unit: z.string().trim().min(1).max(20).optional(),
  slots: z.array(z.enum(SLOTS)).min(1, 'Pick at least one pickup time'),
  desc: z.string().trim().max(1000).default('')
});

sellerRouter.get('/', async (req, res) => {
  await settleAutoVerify(req.user.id);
  const rows = await db('products').where({ sellerId: req.user.id }).orderBy('createdAt', 'desc');
  res.json({ data: rows.map(p => productDTO(p)) });
});
sellerRouter.post('/', async (req, res) => {
  const p = await submitDetails(req.user, parse(detailsSchema, req.body));
  res.status(201).json({ data: productDTO(p) });
});
sellerRouter.put('/:id', async (req, res) => {
  res.json({ data: productDTO(await submitDetails(req.user, parse(detailsSchema, req.body), req.params.id)) });
});
sellerRouter.post('/:id/publish', async (req, res) => {
  await settleAutoVerify(req.user.id);
  res.json({ data: productDTO(await publish(req.user, req.params.id, parse(publishSchema, req.body))) });
});
sellerRouter.post('/:id/pause', async (req, res) => res.json({ data: productDTO(await setPaused(req.user, req.params.id, true)) }));
sellerRouter.post('/:id/resume', async (req, res) => res.json({ data: productDTO(await setPaused(req.user, req.params.id, false)) }));
sellerRouter.post('/:id/restock', async (req, res) => {
  const { addQty } = parse(z.object({ addQty: v.qty }), req.body);
  res.json({ data: productDTO(await restock(req.user, req.params.id, addQty)) });
});
sellerRouter.delete('/:id', async (req, res) => { await removeListing(req.user, req.params.id); res.status(204).end(); });
sellerRouter.get('/:id/deals', async (req, res) => {
  const rows = await db('deals').where({ productId: req.params.id, sellerId: req.user.id }).orderBy('createdAt', 'desc').limit(100);
  res.json({ data: rows.map(d => dealDTO(d)) });
});

/* ---------- Upload: raw bytes, validated by content, stored via the storage adapter ---------- */
uploadRouter.post('/', requireUser(), express.raw({ type: ['image/*', 'application/octet-stream'], limit: config.uploadMaxBytes }), async (req, res) => {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || !buf.length) throw validation('Send the image bytes as the request body with Content-Type: image/jpeg, image/png or image/webp.');
  const kind = sniffImage(buf);
  if (!kind) throw validation('Only JPEG, PNG or WebP photos are allowed.');
  const s = await storage();
  const out = await s.put(`products/${req.user.id}/${newId('img')}.${kind.ext}`, buf, kind.type);
  res.status(201).json({ data: { url: out.url, key: out.key, contentType: kind.type, size: buf.length } });
});
