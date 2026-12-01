/* Formatting helpers — kept identical in behaviour to the marketplace so numbers match on both sides. */
export const round2 = n => Math.round((+n || 0) * 100) / 100;
export const inr = n => (n < 0 ? '−₹' : '₹') + Math.abs(round2(n)).toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const inrK = n => {
  const a = Math.abs(n), s = n < 0 ? '−' : '';
  return a >= 1e5 ? `${s}₹${(a / 1e5).toFixed(1)}L` : a >= 1000 ? `${s}₹${(a / 1000).toFixed(1)}k` : `${s}₹${Math.round(a)}`;
};
export const num = n => (+n || 0).toLocaleString('en-IN');
export const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
export const shortId = id => '#' + String(id || '').slice(-6).toUpperCase();
export const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
export const firstName = n => String(n || '').trim().split(/\s+/)[0] || '';
export const uid = p => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
export const now = () => Date.now();
export const HOUR = 3600e3, DAY = 864e5;

export const fmtDate = ts => (ts ? new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtTime = ts => (ts ? new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '');
export const fmtDateTime = ts => (ts ? `${fmtDate(ts)}, ${fmtTime(ts)}` : '—');
export const fmtDay = d => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };

export function ago(ts) {
  if (!ts) return '—';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  const d = Math.round(s / 86400);
  return d === 1 ? 'yesterday' : d + ' days ago';
}
export function duration(ms) {
  if (ms == null || !isFinite(ms)) return '—';
  const m = Math.round(ms / 60e3);
  if (m < 60) return `${m} min`;
  const h = m / 60;
  return h < 48 ? `${h.toFixed(h < 10 ? 1 : 0)} h` : `${Math.round(h / 24)} days`;
}
export const median = arr => {
  if (!arr.length) return null;
  const a = [...arr].sort((x, y) => x - y), m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
export const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (+f(x) || 0), 0);
export const matches = (q, ...parts) => !q.trim() || parts.join(' ').toLowerCase().includes(q.trim().toLowerCase());
