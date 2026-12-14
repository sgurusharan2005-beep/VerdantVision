/* Pickup code: a 4-digit code only the buyer can see once a deal is accepted. They tell it to
   the grower at handover, after paying; the grower enters it to complete the sale. Derived from
   the order id (one code for every item in a cart order) with a server secret, so nothing extra
   is stored. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import config from '../../config/index.js';

export const pickupCode = dealId =>
  String(createHmac('sha256', config.OTP_SECRET).update(`pickup:${dealId}`).digest().readUInt32BE(0) % 10000).padStart(4, '0');

export const pickupCodeMatches = (dealId, code) => timingSafeEqual(Buffer.from(pickupCode(dealId)), Buffer.from(String(code).padStart(4, '0').slice(-4)));
