import { randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto';

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';
/** Prefixed, URL-safe, unguessable id — same style as the frontends' ids (u_…, p_…, d_…). */
export function newId(prefix) {
  const bytes = randomBytes(14);
  let s = '';
  for (const b of bytes) s += ALPHABET[b % 36];
  return `${prefix}_${s}`;
}
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = s => createHash('sha256').update(s).digest('hex');
export const hmac = (secret, s) => createHmac('sha256', secret).update(s).digest('hex');
export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Money is stored as NUMERIC(12,2) rupees; all arithmetic goes through round2 to avoid float drift. */
export const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const inr = n => `${n < 0 ? '−' : ''}₹${Math.abs(round2(n)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const shortId = id => String(id || '').slice(-6).toUpperCase();
export const newVerifyId = () => `VV-${Math.floor(100000 + Math.random() * 899999)}`;

/** Haversine distance in km. */
export function distKm(a, b) {
  const r = Math.PI / 180;
  const x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

/** Parse "15m" / "12h" / "30d" / "900" (seconds) → seconds. */
export function durationSec(v) {
  const m = /^(\d+)\s*([smhd]?)$/.exec(String(v).trim());
  if (!m) throw new Error(`Bad duration: ${v}`);
  return Number(m[1]) * ({ '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]]);
}
