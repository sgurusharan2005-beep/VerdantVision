/* HTTP middleware: request ids, authentication, RBAC, rate limits, errors. */
import { randomUUID } from 'node:crypto';
import rateLimit from 'express-rate-limit';
import config from '../config/index.js';
import db from '../db/index.js';
import logger from '../lib/logger.js';
import { AppError, unauthorized, forbidden } from '../lib/errors.js';
import { verifyAccess } from '../modules/auth/tokens.js';
import { can, effectivePerms } from '../domain/constants.js';
import { getSetting } from '../domain/common.js';

/** Correlate logs across services: honour an incoming id (load balancer / gateway) or create one. */
export function requestId(req, res, next) {
  const incoming = req.get('x-request-id') || req.get('x-cloud-trace-context')?.split('/')[0] || req.get('x-amzn-trace-id');
  req.id = (incoming && /^[\w.=;:-]{6,128}$/.test(incoming) ? incoming : randomUUID());
  res.setHeader('X-Request-Id', req.id);
  next();
}

const bearer = req => {
  const h = req.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

/** Customer routes. Loads the user fresh on each request so suspensions apply immediately. */
export function requireUser({ allowBlocked = false } = {}) {
  return async (req, res, next) => {
    const token = bearer(req);
    if (!token) return next(unauthorized());
    const claims = verifyAccess(token, 'user');
    const user = await db('users').where({ id: claims.sub }).first();
    if (!user) return next(unauthorized('Account not found. Sign in again.'));
    if (user.status === 'blocked' && !allowBlocked) return next(new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended. Contact support to appeal.'));
    req.user = user;
    next();
  };
}

/** Optional customer auth: public routes that personalise when signed in (e.g. distance from me).
    No token → anonymous. A token that is expired/invalid → 401, so the client refreshes its
    session instead of silently seeing the signed-out view. */
export async function optionalUser(req, res, next) {
  const token = bearer(req);
  if (!token) return next();
  const claims = verifyAccess(token, 'user');
  req.user = await db('users').where({ id: claims.sub }).first();
  next();
}

/** Admin routes. Deactivated staff lose access on the next request, not when their token expires. */
export async function requireAdmin(req, res, next) {
  const token = bearer(req);
  if (!token) return next(unauthorized());
  const claims = verifyAccess(token, 'admin');
  const admin = await db('admins').where({ id: claims.sub }).first('id', 'email', 'name', 'role', 'active', 'mustChangePassword', 'permOverrides');
  if (!admin || !admin.active) return next(unauthorized('Your admin access was removed.'));
  admin.perms = effectivePerms(admin, await getSetting(db, 'rbac'));
  req.admin = admin;
  next();
}

/** RBAC gate: `requirePerm('wallet.approve')`. Same permission table as the admin portal. */
export const requirePerm = perm => (req, res, next) => (can(req.admin, perm) ? next() : next(forbidden("Your admin role doesn't allow this action.")));

/** Context passed to services for auditing. */
export const ctx = req => ({ actor: req.admin || (req.user ? { email: `user:${req.user.id}`, role: 'customer' } : null), ip: req.ip, requestId: req.id });

const limiter = (limit, windowMs, message) => rateLimit({
  windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false,
  skip: () => config.isTest,
  handler: (req, res) => res.status(429).json({ error: { code: 'RATE_LIMITED', message, requestId: req.id } })
});
// Note: the default store is per-instance memory. With many instances, put the API behind
// a gateway/WAF rate rule (AWS WAF, Cloud Armor) — OTP abuse is also capped in the database.
export const authLimiter = limiter(config.AUTH_RATE_LIMIT_PER_15M, 15 * 60e3, 'Too many sign-in attempts. Please wait a few minutes.');
// Four digits are guessable, so wrong tries per grower are capped.
export const handoverLimiter = rateLimit({
  windowMs: 15 * 60e3, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false,
  skip: () => config.isTest,
  keyGenerator: req => req.user.id, skipSuccessfulRequests: true,
  handler: (req, res) => res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many wrong codes. Wait 15 minutes and try again.', requestId: req.id } })
});
export const apiLimiter = limiter(config.API_RATE_LIMIT_PER_MIN, 60e3, 'Too many requests. Slow down a little.');

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}`, requestId: req.id } });
}

/** Single error shape for every failure: { error: { code, message, details?, requestId } }. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let e = err;
  if (err?.type === 'entity.too.large') e = new AppError(413, 'PAYLOAD_TOO_LARGE', 'That upload is too large.');
  else if (err?.type === 'entity.parse.failed') e = new AppError(400, 'BAD_JSON', 'Request body is not valid JSON.');
  else if (err?.code === '23505') e = new AppError(409, 'DUPLICATE', 'That already exists.');             // unique_violation
  else if (err?.code === '23514') e = new AppError(409, 'RULE_VIOLATION', 'That change breaks a data rule.'); // check_violation
  else if (err?.code === '23503') e = new AppError(409, 'REFERENCE', 'A referenced record does not exist.'); // foreign_key_violation
  else if (err?.code === '40P01' || err?.code === '40001') e = new AppError(409, 'RETRY', 'Someone else changed this at the same moment. Please try again.'); // deadlock / serialization
  else if (err?.code === '57014') e = new AppError(503, 'TIMEOUT', 'That took too long. Please try again.'); // statement_timeout
  if (!(e instanceof AppError) && !e?.status) {
    (req.log || logger).error({ err }, 'Unhandled error');
    return res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong on our side. Please try again.', requestId: req.id } });
  }
  const status = e.status || 500;
  if (status >= 500) (req.log || logger).error({ err }, 'Server error');
  if (e.retryAfterSec) res.setHeader('Retry-After', String(e.retryAfterSec));
  res.status(status).json({ error: { code: e.code || 'ERROR', message: e.message, ...(e.details ? { details: e.details } : {}), requestId: req.id } });
}
