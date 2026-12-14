/* Shared write helpers used inside service transactions: ledger, notifications, audit, settings.
   Every helper takes the transaction (`trx`) so a business action commits or rolls back as one unit. */
import { newId, round2 } from '../lib/util.js';
import { DEFAULT_RULES, DEFAULT_ADMIN_CONFIG } from './constants.js';
import { rule } from '../lib/errors.js';

/**
 * Move money in or out of a wallet and write the ledger row.
 * Locks the user row (SELECT … FOR UPDATE) so concurrent requests can't double-spend.
 * `floor` = the lowest allowed balance after the change (null = no floor).
 */
export async function moveMoney(trx, { userId, wallet, amount, title, refType = null, refId = null, floor = null, floorMessage }) {
  const col = wallet === 'seller' ? 'sellerWallet' : 'buyerWallet';
  const u = await trx('users').where({ id: userId }).forUpdate().first('id', col);
  if (!u) throw rule('User not found.', 'NOT_FOUND');
  const next = round2(Number(u[col]) + Number(amount));
  if (floor !== null && next < floor) throw rule(floorMessage || 'Insufficient wallet balance.', 'INSUFFICIENT_BALANCE');
  await trx('users').where({ id: userId }).update({ [col]: next, updatedAt: trx.fn.now() });
  await trx('txns').insert({ id: newId('t'), userId, wallet, amount: round2(amount), balanceAfter: next, title, refType, refId });
  return next;
}

/** In-app notification. Sample (demo) accounts never receive notifications, like the marketplace. */
export async function notify(trx, userId, role, icon, title, body, link = null, extra = {}) {
  const u = await trx('users').where({ id: userId }).first('demo');
  if (!u || u.demo) return;
  await trx('notifications').insert({ id: newId('n'), userId, role, icon, title, body, link: link ? JSON.stringify(link) : null, ...extra });
}

/** Append-only audit trail for staff actions. `ctx` carries actor, ip and request id from the HTTP layer. */
export async function audit(trx, ctx, action, detail = '', ref = null) {
  await trx('audit_log').insert({
    by: ctx?.actor?.email || 'system', role: ctx?.actor?.role || null, action, detail: String(detail).slice(0, 2000),
    ref: ref ? JSON.stringify(ref) : null, ip: ctx?.ip || null, requestId: ctx?.requestId || null
  });
}

/* ---------- Settings (rules, admin policies, verify mode) with a short in-process cache ---------- */
const DEFAULTS = { rules: DEFAULT_RULES, adminConfig: DEFAULT_ADMIN_CONFIG, verifyMode: 'manual', rbac: { roles: {} }, automationState: {} };
const cache = new Map();
const TTL = 5000; // ms. Multiple instances converge within 5 s of an admin change.

export async function getSetting(q, key) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL && !q.isTransaction) return hit.value;
  const row = await q('settings').where({ key }).first('value');
  const def = DEFAULTS[key];
  const value = row ? (def && typeof def === 'object' ? { ...def, ...row.value } : row.value) : def;
  cache.set(key, { value, at: Date.now() });
  return value;
}
export async function setSetting(trx, key, value, by) {
  await trx('settings').insert({ key, value: JSON.stringify(value), updatedBy: by, updatedAt: trx.fn.now() })
    .onConflict('key').merge(['value', 'updatedBy', 'updatedAt']);
  cache.delete(key);
}
export const clearSettingsCache = () => cache.clear();
export const getRules = q => getSetting(q, 'rules');
export const getAdminConfig = q => getSetting(q, 'adminConfig');
