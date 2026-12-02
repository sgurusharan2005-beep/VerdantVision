/* Public reference data so the apps stop hard-coding business rules:
     GET /v1/meta → marketplace rules (fees, minimums, commission), areas, categories, slots, payment key. */
import { Router } from 'express';
import db from '../../db/index.js';
import { getRules } from '../../domain/common.js';
import { AREAS, CATEGORIES, CAT_EMOJI, SLOTS } from '../../domain/constants.js';
import { payments } from '../../adapters/payments.js';
import { catalogList } from '../../domain/catalog.js';
import config from '../../config/index.js';

const r = Router();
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
export default r;
