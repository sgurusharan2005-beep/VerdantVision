/* =====================================================================
   MARKET INTELLIGENCE — price benchmarks and a demand forecast.
   The forecast is deliberately simple and transparent (level × trend ×
   weekday pattern, 80% band from recent error) so admins can explain it.
   ===================================================================== */
import { median, round2, DAY } from '../lib/format';
import { productVisible } from './selectors';

/* ---------- price benchmarks per product ---------- */
export function priceBenchmarks(db, days = 30) {
  const from = Date.now() - days * DAY;
  const by = {};
  const row = (name, ref) => (by[name] ||= { name, emoji: ref.emoji, unit: ref.unit, category: ref.category || 'Other', listings: [], sold: [], requests: 0 });
  db.products.filter(p => p.price > 0 && (productVisible(p) || p.status === 'soldout')).forEach(p => {
    row(p.name, p).listings.push({ p, seller: db.users.find(u => u.id === p.sellerId) });
  });
  db.deals.filter(d => d.createdAt >= from).forEach(d => {
    const r = row(d.name, { emoji: d.emoji, unit: d.unit, category: db.products.find(p => p.id === d.productId)?.category });
    r.requests++;
    if (d.status === 'received') r.sold.push(d.unitPrice);
  });
  return Object.values(by).map(r => {
    const prices = r.listings.map(l => l.p.price);
    const ref = median(prices.length >= 2 ? prices : [...prices, ...r.sold]) || 0;
    const listings = r.listings.map(l => {
      const ratio = ref ? l.p.price / ref : 1;
      const flag = prices.length + r.sold.length >= 2 && ratio >= 1.4 ? 'high' : prices.length + r.sold.length >= 2 && ratio <= 0.65 ? 'low' : null;
      return { ...l, ratio, flag };
    });
    const qty = r.listings.reduce((a, l) => a + (productVisible(l.p) ? l.p.qty : 0), 0);
    return {
      ...r, listings, median: ref, min: prices.length ? Math.min(...prices) : null, max: prices.length ? Math.max(...prices) : null,
      avgSold: r.sold.length ? round2(r.sold.reduce((a, x) => a + x, 0) / r.sold.length) : null, soldCount: r.sold.length, liveQty: qty,
      outliers: listings.filter(l => l.flag).length,
      // Requests per unit of live stock: >1 means demand is outrunning what's listed.
      pressure: qty ? r.requests / qty : r.requests ? Infinity : 0
    };
  }).sort((a, b) => b.requests - a.requests || a.name.localeCompare(b.name));
}

/* ---------- demand forecast (deal requests per day) ---------- */
const dayStart = (offset = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset); return d.getTime(); };

function dailyCounts(deals, days) {
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const s = dayStart(-i), e = s + DAY;
    out.push({ ts: s, actual: deals.filter(d => d.createdAt >= s && d.createdAt < e).length, partial: i === 0 });
  }
  return out;
}

export function forecast(db, { history = 56, horizon = 14, filter = () => true } = {}) {
  const deals = db.deals.filter(filter);
  const hist = dailyCounts(deals, history);
  const full = hist.filter(h => !h.partial);
  const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const last14 = avg(full.slice(-14).map(h => h.actual)), prev14 = avg(full.slice(-28, -14).map(h => h.actual));
  const overall = avg(full.map(h => h.actual)) || 0.0001;
  // Weekday pattern, shrunk toward 1 so a few noisy weeks don't dominate.
  const wf = Array.from({ length: 7 }, (_, w) => { const v = full.filter(h => new Date(h.ts).getDay() === w).map(h => h.actual); return v.length ? 0.5 + 0.5 * (avg(v) / overall) : 1; });
  const trend = Math.min(1.25, Math.max(0.8, prev14 ? last14 / prev14 : 1));
  const level = last14;
  const resid = full.slice(-28).map(h => h.actual - level * wf[new Date(h.ts).getDay()]);
  const sd = Math.sqrt(avg(resid.map(r => r * r)));
  const points = hist.slice(-28).map(h => ({ ts: h.ts, actual: h.actual, partial: h.partial }));
  let next7 = 0;
  for (let k = 1; k <= horizon; k++) {
    const ts = dayStart(k), f = Math.max(0, level * Math.pow(trend, k / 14) * wf[new Date(ts).getDay()]);
    const spread = 1.28 * sd * Math.sqrt(1 + k / 14);
    if (k <= 7) next7 += f;
    points.push({ ts, forecast: round2(f), band: [round2(Math.max(0, f - spread)), round2(f + spread)] });
  }
  // Bridge the actual series to the forecast line so the chart reads continuously.
  const lastActual = points.findLast(p => p.actual != null && !p.partial);
  if (lastActual) { lastActual.forecast = lastActual.actual; lastActual.band = [lastActual.actual, lastActual.actual]; }
  const last7 = full.slice(-7).reduce((a, h) => a + h.actual, 0);
  return { points, next7: round2(next7), last7, trend, change: last7 ? (next7 - last7) / last7 : null, sd: round2(sd), level: round2(level) };
}

export function categoryOutlook(db) {
  const cats = [...new Set(db.products.map(p => p.category).filter(Boolean))];
  const catOf = d => db.products.find(p => p.id === d.productId)?.category;
  return cats.map(c => {
    const f = forecast(db, { filter: d => catOf(d) === c, horizon: 7 });
    const live = db.products.filter(p => p.category === c && productVisible(p));
    const perDay = f.next7 / 7;
    const cover = perDay ? live.reduce((a, p) => a + p.qty, 0) / perDay : Infinity; // days of stock at forecast demand
    const rec = perDay >= 0.3 && live.length === 0 ? { label: 'No supply', tone: 'danger' } : cover < 4 ? { label: 'Ask growers to list more', tone: 'warn' }
      : f.change != null && f.change < -0.25 ? { label: 'Demand cooling — promote', tone: 'info' } : { label: 'Healthy', tone: 'ok' };
    return { category: c, next7: f.next7, last7: f.last7, change: f.change, listings: live.length, cover, rec };
  }).sort((a, b) => b.next7 - a.next7);
}
