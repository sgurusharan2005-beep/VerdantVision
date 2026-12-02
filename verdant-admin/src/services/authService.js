/*
 * Admin authentication against the backend: POST /v1/admin/auth/login (bcrypt + lockout on the server).
 * Tokens live in sessionStorage (closing the browser signs out); the idle timeout is enforced in AuthContext.
 */
import { syncFromServer, clearCache } from '../data/store';
import { api, readSession as read, writeSession } from '../lib/api';

/** Lockout is enforced by the server (429 + Retry-After); nothing is tracked in the browser. */
export const lockedFor = () => 0;

export async function signIn(email, password) {
  email = (email || '').trim().toLowerCase();
  const data = await api.login(email, password);
  const session = {
    email: data.admin.email,
    accessToken: data.session.accessToken,
    refreshToken: data.session.refreshToken,
    at: Date.now(),
    lastActive: Date.now()
  };
  writeSession(session);
  await syncFromServer();
  return session;
}

export const readSession = read;

export function touchSession() {
  const s = read(); if (!s) return;
  writeSession({ ...s, lastActive: Date.now() });
}

export function signOut() {
  const s = read();
  if (s?.refreshToken) api.logout(s.refreshToken).catch(() => {});
  writeSession(null);
  clearCache();
}
