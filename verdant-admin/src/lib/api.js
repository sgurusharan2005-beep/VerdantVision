/* =====================================================================
   Admin API client → Verdant Vision backend (/v1/admin/*).
   Dev: Vite proxies /v1 to http://localhost:4000. Builds: set VITE_API_URL.

   Session = { email, accessToken, refreshToken, lastActive } in sessionStorage
   (closing the browser signs out). Access tokens last 15 min; on a 401 the
   client swaps the refresh token for a new pair once and retries.
   ===================================================================== */
import { SESSION_KEY } from '../data/constants';

const BASE = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');

export function readSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; }
}
export function writeSession(s) {
  try { if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); else sessionStorage.removeItem(SESSION_KEY); } catch { /* ignore */ }
}
export const readAdminToken = () => readSession()?.accessToken || '';

/** Listeners told when the server ends the session (revoked, expired refresh). */
const expiredListeners = new Set();
export const onSessionExpired = fn => { expiredListeners.add(fn); return () => expiredListeners.delete(fn); };

export class ApiError extends Error {
  constructor(message, status, code, details) { super(message); this.status = status; this.code = code; this.details = details; }
}

let refreshing = null;
function refreshSession(failedToken = '') {
  const current = readAdminToken();
  if (failedToken && current && current !== failedToken) return Promise.resolve(true);
  const s = readSession();
  if (!s?.refreshToken) return Promise.resolve(false);
  refreshing ||= fetch(`${BASE}/v1/admin/auth/refresh`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: s.refreshToken })
  }).then(async r => {
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j?.data?.accessToken) return false;
    const cur = readSession();
    if (cur) writeSession({ ...cur, accessToken: j.data.accessToken, refreshToken: j.data.refreshToken });
    return true;
  }).catch(() => false).finally(() => { refreshing = null; });
  return refreshing;
}

async function req(method, path, body, { auth = true, retried = false, headers = {} } = {}) {
  const token = auth ? readAdminToken() : '';
  const isRaw = body instanceof Blob || body instanceof ArrayBuffer || body instanceof Uint8Array;
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(!isRaw && body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body === undefined ? undefined : isRaw ? body : JSON.stringify(body)
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and that the API is running.', 0, 'NETWORK');
  }
  if (res.status === 204) return null;
  const json = await res.json().catch(() => ({}));
  if (res.ok) return json.data;
  if (res.status === 401 && token && !retried) {
    if (await refreshSession(token)) return req(method, path, body, { auth, retried: true, headers });
    writeSession(null);
    expiredListeners.forEach(fn => fn());
  }
  throw new ApiError(json?.error?.message || `Request failed (${res.status})`, res.status, json?.error?.code, json?.error?.details);
}

export const api = {
  get: path => req('GET', path),
  post: (path, body = {}) => req('POST', path, body),
  put: (path, body = {}) => req('PUT', path, body),
  patch: (path, body = {}) => req('PATCH', path, body),
  del: path => req('DELETE', path),
  uploadImage: (file, sellerId = '') => req('POST', `/v1/admin/uploads${sellerId ? `?sellerId=${encodeURIComponent(sellerId)}` : ''}`, file, { headers: { 'Content-Type': file.type || 'image/jpeg' } }),
  login: (email, password) => req('POST', '/v1/admin/auth/login', { email, password }, { auth: false }),
  logout: refreshToken => req('POST', '/v1/admin/auth/logout', { refreshToken }, { auth: false }),
  health: () => req('GET', '/health/ready', undefined, { auth: false })
};
