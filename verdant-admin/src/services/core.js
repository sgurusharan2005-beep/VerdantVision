/* Shared plumbing for admin services.
   Every action: quick permission check (instant feedback) → the backend endpoint (the real
   authority: RBAC, business rules, one transaction, audit) → refresh the snapshot. */
import { syncFromServer } from '../data/store';
import { api } from '../lib/api';
import { can } from '../data/constants';
import { round2, inr } from '../lib/format';

export class ActionError extends Error {}
export const fail = msg => { throw new ActionError(msg); };

/** Run `fn(api)` as `actor`, then refresh data (also after a failure, in case part of a bulk action applied). */
export async function call(actor, perm, fn) {
  if (perm && !can(actor, perm)) fail("Your admin role doesn't allow this action.");
  try { return await fn(api); }
  finally { await syncFromServer().catch(() => {}); }
}

/** Apply `one(id)` to each id in order. Returns how many succeeded; throws the first error if none did. */
export async function each(ids, one) {
  let ok = 0, firstErr = null;
  for (const id of ids || []) {
    try { await one(id); ok++; } catch (e) { firstErr ||= e; }
  }
  if (!ok) throw firstErr || new ActionError('Nothing selected.');
  return ok;
}

export const enc = encodeURIComponent;
export const getU = (db, id) => db.users.find(u => u.id === id);
export const getP = (db, id) => db.products.find(p => p.id === id);
export const getD = (db, id) => db.deals.find(d => d.id === id);
export const getR = (db, id) => db.reports.find(r => r.id === id);
export const userRole = u => (u.roles?.seller && !u.roles?.buyer ? 'seller' : 'buyer');
export { inr, round2 };
