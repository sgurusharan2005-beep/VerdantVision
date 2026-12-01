/* Shared plumbing for all admin services. */
import { commit } from '../data/store';
import { can } from '../data/constants';
import { uid, round2, inr } from '../lib/format';

export class ActionError extends Error {}
export const fail = msg => { throw new ActionError(msg); };

/**
 * Run a permission-checked mutation. Returns a Promise so pages already handle
 * async/pending/error states — swapping in a REST API later changes nothing in the UI.
 */
export function run(actor, perm, fn) {
  return new Promise((resolve, reject) => {
    try {
      if (perm && !can(actor, perm)) fail("Your admin role doesn't allow this action.");
      resolve(commit(db => fn(db)));
    } catch (e) { reject(e instanceof Error ? e : new Error(String(e))); }
  });
}

export const getU = (db, id) => db.users.find(u => u.id === id);
export const getP = (db, id) => db.products.find(p => p.id === id);
export const getD = (db, id) => db.deals.find(d => d.id === id);
export const getR = (db, id) => db.reports.find(r => r.id === id);

/** Append-only audit trail. `ref` links the entry to a user/product/deal/ticket for per-record history. */
export function audit(db, actor, action, detail = '', ref = null) {
  db.audit.unshift({ id: uid('a'), at: Date.now(), by: actor?.email || 'system', role: actor?.role || null, action, detail, ref });
  if (db.audit.length > 2000) db.audit.length = 2000;
}

/* Same shapes the marketplace writes, so its wallet & notification screens show admin actions. */
export function addTxn(db, userId, wallet, amount, title, meta = {}) {
  db.txns.unshift({ id: uid('t'), userId, wallet, amount: round2(amount), title, at: Date.now(), ...meta });
}
export function notify(db, userId, role, icon, title, body, link = null) {
  const u = getU(db, userId);
  if (!u || u.demo) return; // sample accounts never read notifications (matches marketplace)
  db.notifications.unshift({ id: uid('n'), userId, role, icon, title, body, link, at: Date.now(), read: false });
}
export const userRole = u => (u.roles?.seller && !u.roles?.buyer ? 'seller' : 'buyer');
export { inr, round2 };
