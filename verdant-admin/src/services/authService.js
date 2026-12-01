/*
 * Admin authentication (demo-grade, browser only).
 * - Salted SHA-256 hashes; legacy plain-text demo passwords are upgraded on first successful sign-in.
 * - Lockout after 5 failed attempts for 5 minutes (per browser).
 * - Session lives in sessionStorage (closing the browser signs out) with an idle timeout.
 * Production: replace with server-side auth (e.g. Supabase Auth / JWT with an admin role claim).
 */
import { commit, getSnapshot } from '../data/store';
import { SESSION_KEY, LOCK_KEY } from '../data/constants';
import { hashPassword, newSalt } from '../lib/files';
import { audit } from './core';

const MAX_TRIES = 5, LOCK_MS = 5 * 60e3;

function lockState() {
  try { return JSON.parse(localStorage.getItem(LOCK_KEY)) || { fails: 0, until: 0 }; } catch { return { fails: 0, until: 0 }; }
}
const saveLock = s => { try { localStorage.setItem(LOCK_KEY, JSON.stringify(s)); } catch { /* ignore */ } };
export const lockedFor = () => Math.max(0, lockState().until - Date.now());

export async function signIn(email, password) {
  email = (email || '').trim().toLowerCase();
  if (lockedFor() > 0) throw new Error(`Too many attempts. Try again in ${Math.ceil(lockedFor() / 60e3)} min.`);
  const db = getSnapshot();
  if (!db) throw new Error('Admin data not found. Reload the page.');
  const a = db.admins.find(x => x.email === email);
  let ok = false;
  if (a?.passHash) ok = (await hashPassword(password, a.salt)) === a.passHash;
  else if (a?.pass) ok = a.pass === password;
  if (!ok || a.active === false) {
    const s = lockState(); s.fails += 1;
    if (s.fails >= MAX_TRIES) { s.until = Date.now() + LOCK_MS; s.fails = 0; }
    saveLock(s);
    if (a && a.active === false && ok) throw new Error('This admin account is deactivated.');
    throw new Error(s.until > Date.now() ? 'Too many attempts. Sign-in locked for 5 minutes.' : `Incorrect email or password. ${MAX_TRIES - s.fails} attempt(s) left.`);
  }
  saveLock({ fails: 0, until: 0 });
  const upgrade = a.pass ? { salt: newSalt() } : null;
  if (upgrade) upgrade.passHash = await hashPassword(password, upgrade.salt);
  commit(d => {
    const x = d.admins.find(y => y.email === email);
    if (upgrade) { x.salt = upgrade.salt; x.passHash = upgrade.passHash; delete x.pass; }
    x.lastLoginAt = Date.now();
    audit(d, x, 'Admin signed in', x.email);
  });
  const session = { email, at: Date.now(), lastActive: Date.now() };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

export function readSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { return null; }
}
export function touchSession() {
  const s = readSession(); if (!s) return;
  s.lastActive = Date.now();
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
}
export function signOut(reason) {
  const s = readSession();
  sessionStorage.removeItem(SESSION_KEY);
  if (s) { try { commit(d => audit(d, { email: s.email }, reason === 'idle' ? 'Admin signed out (idle)' : 'Admin signed out', s.email)); } catch { /* data gone */ } }
}
