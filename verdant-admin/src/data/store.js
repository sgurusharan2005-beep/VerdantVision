/* =====================================================================
   DATA ADAPTER — browser localStorage of the admin portal's own origin

   This is the ONLY module that knows where data lives. Pages read through
   `useDB()` and write through the services in /services, which call `commit()`.
   To move to a real backend, replace `readRaw/writeRaw` + `commit` with API calls
   (the services are already async and permission-checked).
   ===================================================================== */
import { useSyncExternalStore } from 'react';
import { STORE_KEY, DEFAULT_SETTINGS, DEFAULT_ADMIN_CONFIG, DEMO_STAFF } from './constants';
import { createSampleData, SAMPLE_VERSION } from './seed';

let raw;            // last raw JSON string we saw
let cache = null;   // parsed + normalised snapshot (immutable from React's point of view)
let lastSync = Date.now();
const listeners = new Set();

function readRaw() {
  try { return localStorage.getItem(STORE_KEY); } catch { return null; }
}
function writeRaw(str) {
  try { localStorage.setItem(STORE_KEY, str); }
  catch (e) {
    if (/quota/i.test(`${e?.name} ${e?.message}`)) throw new Error('Browser storage is full. Download a backup and remove old photos or data.');
    throw new Error('Could not save — browser storage is unavailable (private mode?).');
  }
}

/** Fill in collections/fields the admin portal relies on. Safe to run repeatedly; never removes marketplace data. */
export function normalise(db) {
  if (!db || db.version !== 1 || !Array.isArray(db.users)) return null;
  db.settings = { ...DEFAULT_SETTINGS, ...(db.settings || {}) };
  db.adminConfig = { ...DEFAULT_ADMIN_CONFIG, ...(db.adminConfig || {}) };
  for (const k of ['products', 'deals', 'notifications', 'txns', 'reports', 'broadcasts', 'audit', 'adjustments', 'messages']) db[k] ||= [];
  db.session ||= {};
  db.session.verifyMode ||= 'auto';
  db.admins ||= [{ email: 'admin@verdantvision.in', pass: 'Admin@123', name: 'Platform Admin' }];
  db.admins.forEach((a, i) => { a.role ||= i === 0 ? 'super_admin' : 'support'; if (a.active === undefined) a.active = true; });
  if (!db.adminStaffSeeded) {
    DEMO_STAFF.forEach(s => { if (!db.admins.some(a => a.email === s.email)) db.admins.push({ ...s, active: true, createdAt: Date.now() }); });
    db.adminStaffSeeded = true;
  }
  db.users.forEach(u => { u.status ||= 'active'; u.roles ||= { buyer: true, seller: false }; });
  db.deals.forEach(d => { d.messages ||= []; });
  db.reports.forEach(r => { r.notes ||= []; });
  return db;
}

function refresh() {
  const r = readRaw();
  if (r === raw) return false;
  raw = r;
  try { cache = r ? normalise(JSON.parse(r)) : null; } catch { cache = null; }
  lastSync = Date.now();
  return true;
}
const emit = () => listeners.forEach(l => l());

refresh();

if (typeof window !== 'undefined') {
  // Another admin tab changed the data → re-read.
  window.addEventListener('storage', e => { if (e.key === STORE_KEY || e.key === null) { if (refresh()) emit(); } });
  // Fallback for browsers that throttle storage events in background tabs.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && refresh()) emit(); });
}

export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const getSnapshot = () => cache;
export const getLastSync = () => lastSync;

/** React hook: the live database snapshot. */
export const useDB = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

/**
 * Read–modify–write against the LATEST stored copy (not the cached one), so a change
 * another admin tab made a moment ago is never overwritten by a stale snapshot.
 * `fn` mutates a fresh copy; throwing aborts without saving.
 */
export function commit(fn) {
  const current = readRaw();
  if (!current) throw new Error('Admin data not found. Reload the page to re-create it.');
  const db = normalise(JSON.parse(current));
  if (!db) throw new Error('Stored marketplace data is not in a format this admin portal understands.');
  const result = fn(db);
  const str = JSON.stringify(db);
  writeRaw(str);
  raw = str; cache = normalise(JSON.parse(str)); lastSync = Date.now();
  emit();
  return result;
}

/** Replace the whole dataset (backup restore). */
export function replaceAll(db) {
  const n = normalise(db);
  if (!n) throw new Error("That file isn't a valid Verdant Vision backup.");
  const str = JSON.stringify(n);
  writeRaw(str);
  raw = str; cache = normalise(JSON.parse(str)); lastSync = Date.now();
  emit();
}

/**
 * First run in this browser: create the sample marketplace (the admin portal is a separate
 * project, so it has its own data until both apps share a backend). Afterwards, persist
 * admin-only normalisation (staff accounts, policies).
 */
export function ensureInitialised() {
  const current = readRaw();
  if (!current) {
    try { writeRaw(JSON.stringify(normalise(createSampleData()))); refresh(); emit(); } catch { /* storage unavailable — Gate shows the error */ }
    return;
  }
  try {
    const parsed = JSON.parse(current);
    // Sample-only data from an older sample generator → upgrade it, keeping the admin team and policies.
    if (parsed.sampleVersion !== SAMPLE_VERSION && Array.isArray(parsed.users) && parsed.users.every(u => u.demo)) {
      const fresh = createSampleData();
      for (const k of ['admins', 'adminConfig', 'adminStaffSeeded']) if (parsed[k] !== undefined) fresh[k] = parsed[k];
      writeRaw(JSON.stringify(normalise(fresh))); refresh(); emit();
      return;
    }
    if (!parsed.adminStaffSeeded || !parsed.adminConfig) commit(() => {});
  } catch { /* corrupt data — the UI shows the recovery screen */ }
}

/** Throw away this browser's data and start again from the sample marketplace. */
export function resetToSample() {
  const fresh = createSampleData(), prev = cache;
  if (prev) for (const k of ['admins', 'adminConfig', 'adminStaffSeeded']) fresh[k] = prev[k];
  writeRaw(JSON.stringify(normalise(fresh)));
  refresh(); emit();
}
