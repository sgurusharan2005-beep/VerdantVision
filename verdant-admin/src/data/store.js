/* =====================================================================
   DATA ADAPTER — the Verdant Vision backend API.

   Reads: GET /v1/admin/snapshot returns the whole marketplace in the shape this
   portal has always used, so pages and the client-side analytics (segments,
   risk signals, forecasts) are unchanged. It is cached here and refreshed after
   every action, every 15 s while the tab is visible, and when the tab regains focus.

   Writes: never from here. Services call the specific API endpoint
   (e.g. POST /v1/admin/users/:id/suspend) — the server checks permissions and
   business rules, writes in one transaction and audits — then call syncFromServer().
   ===================================================================== */
import { useSyncExternalStore } from 'react';
import { DEFAULT_SETTINGS, DEFAULT_ADMIN_CONFIG } from './constants';
import { api, readAdminToken } from '../lib/api';

let cache = null;          // normalised snapshot (treated as immutable by React)
let lastSync = 0;
let backendOnline = true;
let lastError = null;
let inflight = null;
const listeners = new Set();
const emit = () => listeners.forEach(l => l());

/** Fill defaults so pages can rely on every collection existing. */
export function normalise(db) {
  if (!db || !Array.isArray(db.users)) return null;
  db.settings = { ...DEFAULT_SETTINGS, ...(db.settings || {}) };
  db.adminConfig = { ...DEFAULT_ADMIN_CONFIG, ...(db.adminConfig || {}) };
  for (const k of ['products', 'deals', 'notifications', 'txns', 'reports', 'broadcasts', 'audit', 'adjustments', 'messages', 'savedViews', 'automations', 'admins']) db[k] ||= [];
  db.rbac ||= { roles: {} }; db.rbac.roles ||= {};
  db.automationHits ||= {}; db.automationState ||= {}; db.riskCases ||= {};
  db.session ||= {}; db.session.verifyMode ||= 'auto';
  db.users.forEach(u => { u.status ||= 'active'; u.roles ||= { buyer: true, seller: false }; u.adminNotes ||= []; });
  db.deals.forEach(d => { d.messages ||= []; });
  db.reports.forEach(r => { r.notes ||= []; });
  return db;
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const getSnapshot = () => cache;
export const getLastSync = () => lastSync;
export const isBackendOnline = () => backendOnline;
export const getLastError = () => lastError;
/** React hook: the latest server snapshot (null until loaded / when signed out). */
export const useDB = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

/** Fetch the snapshot. Concurrent calls share one request. */
export function syncFromServer() {
  if (!readAdminToken()) { if (cache) { cache = null; emit(); } return Promise.resolve(null); }
  inflight ||= api.get('/v1/admin/snapshot')
    .then(data => { cache = normalise(data); lastSync = Date.now(); backendOnline = true; lastError = null; emit(); return cache; })
    .catch(e => {
      if (e.status === 401) { cache = null; emit(); throw e; }
      backendOnline = false; lastError = e; emit();
      if (!cache) throw e;
      return cache;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

/** Forget cached data (sign-out). */
export function clearCache() { cache = null; lastSync = 0; emit(); }

export function ensureInitialised() {
  if (typeof window === 'undefined') return;
  if (readAdminToken()) syncFromServer().catch(() => {});
  document.addEventListener('visibilitychange', () => { if (!document.hidden && readAdminToken()) syncFromServer().catch(() => {}); });
  setInterval(() => { if (!document.hidden && readAdminToken()) syncFromServer().catch(() => {}); }, 15000);
}

/** Sample data lives on the server now; resetting it is a server command. */
export function resetToSample() {
  throw new Error('Sample data is managed on the server: run `npm run db:reset` in the backend folder (development only).');
}
