/* =====================================================================
   Sessions: short-lived JWT access tokens + rotating opaque refresh tokens.

   • Access token (JWT, ACCESS_TOKEN_TTL, default 15 min): sent as `Authorization: Bearer`.
     `aud` is "user" or "admin", so a customer token can never call admin routes.
   • Refresh token (random 256-bit, stored only as a SHA-256 hash): exchanged for a new
     pair on every refresh. Presenting an already-rotated token = theft signal →
     the whole sign-in "family" is revoked.
   Stateless access tokens let any number of API instances run behind a load balancer.
   ===================================================================== */
import jwt from 'jsonwebtoken';
import config from '../../config/index.js';
import db from '../../db/index.js';
import { newId, randomToken, sha256, durationSec } from '../../lib/util.js';
import { unauthorized } from '../../lib/errors.js';

const ACCESS_SEC = durationSec(config.ACCESS_TOKEN_TTL);
const refreshTtlMs = type => (type === 'admin' ? config.ADMIN_REFRESH_TOKEN_TTL_HOURS * 3600e3 : config.REFRESH_TOKEN_TTL_DAYS * 86400e3);

export function signAccess(type, subject, claims = {}) {
  return jwt.sign({ ...claims, typ: type }, config.JWT_SECRET, {
    algorithm: 'HS256', subject, audience: type, issuer: config.JWT_ISSUER, expiresIn: ACCESS_SEC
  });
}

export function verifyAccess(token, type) {
  try {
    return jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'], audience: type, issuer: config.JWT_ISSUER });
  } catch (e) {
    throw unauthorized(e?.name === 'TokenExpiredError' ? 'Your session expired. Refresh or sign in again.' : 'Invalid session. Sign in again.');
  }
}

/** Create a new sign-in (new family) or continue one (rotation). Returns { accessToken, refreshToken, expiresIn }. */
export async function issueSession(q, { type, subjectId, claims, familyId, meta = {} }) {
  const refreshToken = randomToken(32);
  const id = newId('rt');
  await q('refresh_tokens').insert({
    id, subjectType: type, subjectId, tokenHash: sha256(refreshToken), familyId: familyId || id,
    expiresAt: new Date(Date.now() + refreshTtlMs(type)), userAgent: meta.userAgent?.slice(0, 300) || null, ip: meta.ip || null
  });
  return { id, accessToken: signAccess(type, subjectId, claims), refreshToken, tokenType: 'Bearer', expiresIn: ACCESS_SEC };
}

/**
 * Rotate a refresh token. `loadClaims(subjectId)` re-reads the account so a suspended user or
 * deactivated admin cannot keep refreshing (it should throw to refuse).
 */
export async function rotate(type, refreshToken, loadClaims, meta = {}) {
  if (!refreshToken) throw unauthorized('Missing refresh token.');
  const out = await db.transaction(async trx => {
    const row = await trx('refresh_tokens').where({ tokenHash: sha256(refreshToken), subjectType: type }).forUpdate().first();
    if (!row) throw unauthorized('Invalid session. Sign in again.');
    if (row.revokedAt) {
      // Reuse of a rotated/revoked token: assume it was stolen and end every session in this family.
      // Returned (not thrown) so the revocation COMMITS; the error is raised after the transaction.
      await trx('refresh_tokens').where({ familyId: row.familyId }).whereNull('revokedAt').update({ revokedAt: trx.fn.now() });
      return { reused: true };
    }
    if (row.expiresAt < Date.now()) throw unauthorized('Your session expired. Sign in again.');
    const claims = await loadClaims(row.subjectId, trx);
    const next = await issueSession(trx, { type, subjectId: row.subjectId, claims, familyId: row.familyId, meta });
    await trx('refresh_tokens').where({ id: row.id }).update({ revokedAt: trx.fn.now(), replacedBy: next.id });
    return next;
  });
  if (out.reused) throw unauthorized('This session was already used. For your safety, please sign in again.');
  return out;
}

export async function revoke(type, refreshToken) {
  if (!refreshToken) return;
  const row = await db('refresh_tokens').where({ tokenHash: sha256(refreshToken), subjectType: type }).first('familyId');
  if (row) await db('refresh_tokens').where({ familyId: row.familyId }).whereNull('revokedAt').update({ revokedAt: db.fn.now() });
}

export const revokeAllFor = (q, type, subjectId) =>
  q('refresh_tokens').where({ subjectType: type, subjectId }).whereNull('revokedAt').update({ revokedAt: q.fn.now() });

export const publicSession = s => ({ accessToken: s.accessToken, refreshToken: s.refreshToken, tokenType: s.tokenType, expiresIn: s.expiresIn });
