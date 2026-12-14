/* Public reference data so the apps stop hard-coding business rules:
     GET /v1/meta → marketplace rules (fees, minimums, commission), areas, categories, slots, payment key. */
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { parse, z } from '../../lib/validate.js';
import { searchPlaces } from '../../adapters/geocode.js';
import db from '../../db/index.js';
import { getRules } from '../../domain/common.js';
import { AREAS, CATEGORIES, CAT_EMOJI, SLOTS } from '../../domain/constants.js';
import { payments } from '../../adapters/payments.js';
import { catalogList } from '../../domain/catalog.js';
import config from '../../config/index.js';

const r = Router();
const geocodeLimiter = rateLimit({ windowMs: 60e3, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false, skip: () => config.isTest });
r.get('/', async (req, res) => {
  const rules = await getRules(db);
  res.set('Cache-Control', 'public, max-age=60');
  res.json({
    data: {
      rules,
      areas: Object.entries(AREAS).map(([name, [lat, lng]]) => ({ name, lat, lng })),
      categories: CATEGORIES.map(name => ({ name, emoji: CAT_EMOJI[name] })),
      slots: SLOTS,
      catalog: catalogList(),   // common crop photos: [{ slug, name, category, unit, image }]
      payments: { provider: payments().name, publicKey: payments().publicKey, topupMin: config.TOPUP_MIN, topupMax: config.TOPUP_MAX },
      otp: { length: config.OTP_LENGTH }
    }
  });
});
r.get('/geocode', geocodeLimiter, async (req, res) => {
  const { q } = parse(z.object({ q: z.string().trim().min(3, 'Type at least 3 letters').max(80) }), req.query);
  res.json({ data: await searchPlaces(q) });
});

export default r;
