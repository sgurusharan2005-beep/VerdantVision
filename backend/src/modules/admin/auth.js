/* Staff authentication (email + password).
     POST /v1/admin/auth/login {email, password}    POST /v1/admin/auth/refresh {refreshToken}
     POST /v1/admin/auth/logout {refreshToken}      GET  /v1/admin/me
     POST /v1/admin/me/password {currentPassword, newPassword}
   Passwords: bcrypt (cost 12). Lockout after ADMIN_MAX_FAILED_LOGINS for ADMIN_LOCK_MINUTES.
   Changing a password ends every other session of that admin. */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import config from '../../config/index.js';
import db from '../../db/index.js';
import { parse, v, z } from '../../lib/validate.js';
import { unauthorized, tooMany, rule } from '../../lib/errors.js';
import { audit } from '../../domain/common.js';
import { adminDTO } from '../../domain/dto.js';
import { effectivePerms } from '../../domain/constants.js';
import { getSetting } from '../../domain/common.js';
import { authLimiter, requireAdmin, ctx } from '../../middleware/index.js';
import { issueSession, rotate, revoke, revokeAllFor, publicSession } from '../auth/tokens.js';

export const PASSWORD_RULE = z.string().min(8, 'Use at least 8 characters').max(128).regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number');
export const hashPassword = p => bcrypt.hash(p, 12);
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-not-a-password', 12);

export const authRouter = Router();
export const meRouter = Router();
const meta = req => ({ ip: req.ip, userAgent: req.get('user-agent') });
const profile = async a => ({ ...adminDTO(a), permOverrides: a.permOverrides || null, permissions: [...effectivePerms(a, await getSetting(db, 'rbac'))] });

authRouter.post('/login', authLimiter, async (req, res) => {
  const b = parse(z.object({ email: v.email, password: z.string().min(1).max(128) }), req.body);
  const a = await db('admins').whereRaw('lower(email) = ?', [b.email]).first();
  if (a?.lockedUntil && a.lockedUntil > Date.now()) {
    const mins = Math.ceil((a.lockedUntil - Date.now()) / 60e3);
    throw tooMany(`Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, mins * 60);
  }
  // Compare even when the email is unknown so response time doesn't reveal which emails exist.
  const ok = await bcrypt.compare(b.password, a?.passwordHash || DUMMY_HASH);
  if (!a || !ok || !a.active) {
    if (a && !ok) {
      const failed = a.failedLogins + 1;
      const lock = failed >= config.ADMIN_MAX_FAILED_LOGINS;
      await db('admins').where({ id: a.id }).update({ failedLogins: lock ? 0 : failed, lockedUntil: lock ? new Date(Date.now() + config.ADMIN_LOCK_MINUTES * 60e3) : null });
      await audit(db, { actor: { email: a.email, role: a.role }, ip: req.ip, requestId: req.id }, lock ? 'Admin locked out' : 'Admin sign-in failed', lock ? `${config.ADMIN_MAX_FAILED_LOGINS} wrong passwords` : '');
    }
    throw unauthorized(a && ok && !a.active ? 'This admin account is deactivated.' : 'Email or password is incorrect.');
  }
  await db('admins').where({ id: a.id }).update({ failedLogins: 0, lockedUntil: null, lastLoginAt: db.fn.now() });
  const s = await issueSession(db, { type: 'admin', subjectId: a.id, claims: { role: a.role }, meta: meta(req) });
  await audit(db, { actor: a, ip: req.ip, requestId: req.id }, 'Admin signed in', '');
  res.json({ data: { admin: await profile(a), session: publicSession(s) } });
});

authRouter.post('/refresh', authLimiter, async (req, res) => {
  const { refreshToken } = parse(z.object({ refreshToken: z.string().min(10) }), req.body);
  const s = await rotate('admin', refreshToken, async (id, trx) => {
    const a = await trx('admins').where({ id }).first('role', 'active');
    if (!a?.active) throw unauthorized('Your admin access was removed.');
    return { role: a.role };
  }, meta(req));
  res.json({ data: publicSession(s) });
});

authRouter.post('/logout', async (req, res) => {
  const { refreshToken } = parse(z.object({ refreshToken: z.string().optional() }), req.body);
  await revoke('admin', refreshToken);
  res.status(204).end();
});

meRouter.use(requireAdmin);
meRouter.get('/', async (req, res) => res.json({ data: await profile(await db('admins').where({ id: req.admin.id }).first()) }));
meRouter.post('/password', async (req, res) => {
  const b = parse(z.object({ currentPassword: z.string().optional(), newPassword: PASSWORD_RULE }), req.body);
  const a = await db('admins').where({ id: req.admin.id }).first();
  // A forced change right after sign-in (temporary password) doesn't ask for the old one again.
  if (!a.mustChangePassword && !(b.currentPassword && await bcrypt.compare(b.currentPassword, a.passwordHash))) throw rule('Your current password is incorrect.', 'WRONG_PASSWORD');
  if (await bcrypt.compare(b.newPassword, a.passwordHash)) throw rule('Choose a password you have not just used.');
  const hash = await hashPassword(b.newPassword);
  await db.transaction(async trx => {
    await trx('admins').where({ id: a.id }).update({ passwordHash: hash, mustChangePassword: false, updatedAt: trx.fn.now() });
    await revokeAllFor(trx, 'admin', a.id);
    await audit(trx, ctx(req), 'Password changed', a.email);
  });
  const s = await issueSession(db, { type: 'admin', subjectId: a.id, claims: { role: a.role }, meta: meta(req) });
  res.json({ data: { session: publicSession(s) } });
});
