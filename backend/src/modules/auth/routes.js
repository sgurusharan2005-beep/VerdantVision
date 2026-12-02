/* Customer authentication (mobile + OTP), matching the marketplace's sign-in:
     POST /v1/auth/otp        { mobile }                 → code sent by SMS
     POST /v1/auth/verify     { mobile, code }           → signed in, OR a registrationToken for new numbers
     POST /v1/auth/register   { registrationToken, name, email, area, role, supply? } → account + session
     POST /v1/auth/refresh    { refreshToken }           → new token pair (rotation)
     POST /v1/auth/logout     { refreshToken }           → session ended
*/
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import config from '../../config/index.js';
import db from '../../db/index.js';
import { parse, v, z } from '../../lib/validate.js';
import { conflict, unauthorized, AppError } from '../../lib/errors.js';
import { newId } from '../../lib/util.js';
import { AREAS } from '../../domain/constants.js';
import { notify, getRules } from '../../domain/common.js';
import { meDTO } from '../../domain/dto.js';
import { authLimiter } from '../../middleware/index.js';
import { requestOtp, verifyOtp } from './otp.js';
import { issueSession, rotate, revoke, publicSession } from './tokens.js';

const r = Router();
const PURPOSE = 'auth';
const meta = req => ({ ip: req.ip, userAgent: req.get('user-agent') });

const supplySchema = z.array(z.object({ name: z.string().trim().min(1).max(60), qty: z.coerce.number().positive().max(100000), unit: z.string().trim().max(20).default('kg') })).max(30);
export { supplySchema };

async function signIn(user, req) {
  await db('users').where({ id: user.id }).update({ lastLoginAt: db.fn.now() });
  return publicSession(await issueSession(db, { type: 'user', subjectId: user.id, meta: meta(req) }));
}

r.post('/otp', authLimiter, async (req, res) => {
  const { mobile } = parse(z.object({ mobile: v.mobile }), req.body);
  res.json({ data: await requestOtp(mobile, PURPOSE, req.ip) });
});

r.post('/verify', authLimiter, async (req, res) => {
  const { mobile, code } = parse(z.object({ mobile: v.mobile, code: z.string().trim().regex(/^\d{4,8}$/, 'Enter the code from the SMS') }), req.body);
  await verifyOtp(mobile, PURPOSE, code);
  const user = await db('users').where({ mobile, demo: false }).first();
  if (user) {
    if (user.status === 'blocked') throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended. Contact support to appeal.');
    return res.json({ data: { status: 'signed_in', user: meDTO(user), session: await signIn(user, req) } });
  }
  // New number: the phone is proven; finish sign-up within 30 minutes without another SMS.
  const registrationToken = jwt.sign({ mobile }, config.JWT_SECRET, { audience: 'register', issuer: config.JWT_ISSUER, expiresIn: 1800 });
  res.json({ data: { status: 'needs_registration', registrationToken } });
});

r.post('/register', authLimiter, async (req, res) => {
  const body = parse(z.object({
    registrationToken: z.string().min(10),
    name: v.name, email: v.email,
    area: z.string().trim().refine(a => AREAS[a], 'Select your area so we can show nearby produce'),
    role: v.role,
    supply: supplySchema.default([])
  }).refine(b => b.role !== 'seller' || b.supply.length > 0, { path: ['supply'], message: 'Pick at least one product you can supply' }), req.body);
  let mobile;
  try { ({ mobile } = jwt.verify(body.registrationToken, config.JWT_SECRET, { audience: 'register', issuer: config.JWT_ISSUER })); }
  catch { throw unauthorized('Your verification expired. Request a new code.'); }

  const [lat, lng] = AREAS[body.area];
  const rules = await getRules(db);
  const user = await db.transaction(async trx => {
    if (await trx('users').where({ mobile, demo: false }).first('id')) throw conflict('This number is already registered — log in instead.', 'MOBILE_TAKEN');
    const [u] = await trx('users').insert({
      id: newId('u'), name: body.name, mobile, email: body.email, area: body.area, lat, lng,
      isBuyer: body.role === 'buyer', isSeller: body.role === 'seller', supply: JSON.stringify(body.role === 'seller' ? body.supply : [])
    }).returning('*');
    await notify(trx, u.id, body.role, '👋', `Welcome to Verdant Vision, ${body.name.split(/\s+/)[0]}!`,
      body.role === 'seller' ? `Next: upload photos of your first harvest to get verified, and keep ₹${rules.SELLER_MIN} in your seller wallet.`
        : `Add money to your buyer wallet (min ₹${rules.BUYER_MIN}) to start sending deal requests.`);
    return u;
  });
  res.status(201).json({ data: { user: meDTO(user), session: await signIn(user, req) } });
});

r.post('/refresh', authLimiter, async (req, res) => {
  const { refreshToken } = parse(z.object({ refreshToken: z.string().min(10) }), req.body);
  const s = await rotate('user', refreshToken, async (id, trx) => {
    const u = await trx('users').where({ id }).first('status');
    if (!u) throw unauthorized('Account not found.');
    if (u.status === 'blocked') throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended. Contact support to appeal.');
    return {};
  }, meta(req));
  res.json({ data: publicSession(s) });
});

r.post('/logout', async (req, res) => {
  const { refreshToken } = parse(z.object({ refreshToken: z.string().optional() }), req.body);
  await revoke('user', refreshToken);
  res.status(204).end();
});

export default r;
