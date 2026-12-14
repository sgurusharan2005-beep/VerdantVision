/* =====================================================================
   CUSTOMER INTELLIGENCE — pure, derived views (no writes).
   Segments, health scores, cohorts, area supply/demand, review signals
   and the live activity feed. Everything is explainable: every score
   returns the factors that produced it so admins can trust and act on it.
   ===================================================================== */
import { round2, sum, median, DAY, HOUR } from '../lib/format';
import { AREAS } from './areas';
import { productVisible, ticketOpen, REVIEW_FLAG_RE } from './selectors';

const now = () => Date.now();

/* ---------- per-user aggregates (one pass over deals) ---------- */
export function profiles(db) {
  const m = new Map();
  const get = id => { if (!m.has(id)) m.set(id, { req: 0, orders: 0, spend: 0, orders30: 0, cancels: 0, first: null, last: null, lastReq: null,
    sReq: 0, sAccepted: 0, sDeclined: 0, sales: 0, sales30: 0, gmv: 0, gmv30: 0, lastSale: null, cats: {}, partners: {} }); return m.get(id); };
  const t30 = now() - 30 * DAY;
  for (const d of db.deals) {
    const b = get(d.buyerId), s = get(d.sellerId);
    b.req++; b.lastReq = Math.max(b.lastReq || 0, d.createdAt);
    s.sReq++;
    if (d.acceptedAt) s.sAccepted++;
    if (d.status === 'rejected') s.sDeclined++;
    if (d.status === 'cancelled' && d.cancelledBy === 'buyer') b.cancels++;
    if (d.status === 'received') {
      const at = d.receivedAt || d.createdAt;
      b.orders++; b.spend += d.amount; b.first = Math.min(b.first ?? at, at); b.last = Math.max(b.last || 0, at);
      if (at >= t30) { b.orders30++; s.sales30++; s.gmv30 += d.amount; }
      s.sales++; s.gmv += d.amount; s.lastSale = Math.max(s.lastSale || 0, at);
      const cat = db.products.find(p => p.id === d.productId)?.category || d.name;
      b.cats[cat] = (b.cats[cat] || 0) + 1;
      b.partners[d.sellerId] = (b.partners[d.sellerId] || 0) + 1;
      s.partners[d.buyerId] = (s.partners[d.buyerId] || 0) + 1;
    }
  }
  return { get: id => m.get(id) || get(id) };
}

/* ---------- segments ---------- */
export const BUYER_SEGMENTS = [
  { key: 'champions', label: 'Champions', icon: '🏆', desc: '3+ completed orders in the last 30 days', play: 'Reward & ask for referrals', template: 'thanks' },
  { key: 'loyal', label: 'Loyal', icon: '💚', desc: 'Repeat buyers who ordered in the last 30 days', play: 'Early access to new harvests', template: 'newHarvest' },
  { key: 'promising', label: 'Promising', icon: '🌱', desc: 'First order in the last 30 days', play: 'Nudge the second order', template: 'secondOrder' },
  { key: 'new', label: 'New sign-ups', icon: '✨', desc: 'Joined in the last 14 days, no order yet', play: 'Explain how deals work', template: 'welcome' },
  { key: 'atrisk', label: 'At risk', icon: '⚠️', desc: 'Ordered before, nothing for 30–60 days', play: 'Win back before they churn', template: 'winback' },
  { key: 'dormant', label: 'Dormant', icon: '💤', desc: 'No order for 60+ days', play: 'Seasonal reactivation', template: 'winback' },
  { key: 'never', label: 'Never purchased', icon: '🫥', desc: 'Joined 14+ days ago, never completed an order', play: 'Remove friction: wallet & nearby growers', template: 'firstOrder' }
];
export const SELLER_SEGMENTS = [
  { key: 'top', label: 'Top growers', icon: '🥇', desc: 'Top quarter by sales in the last 30 days', play: 'Feature their listings', template: 'sellerThanks' },
  { key: 'rising', label: 'Active', icon: '📈', desc: 'Verified and selling in the last 30 days', play: 'Encourage more listings', template: 'sellerDemand' },
  { key: 'attention', label: 'Needs attention', icon: '🩺', desc: 'Low wallet, high decline rate or nothing in stock', play: 'Fix the blocker with them', template: 'sellerFix' },
  { key: 'idle', label: 'Idle', icon: '💤', desc: 'Verified but no sale in 30 days', play: 'Share local demand', template: 'sellerDemand' },
  { key: 'onboarding', label: 'Onboarding', icon: '🧭', desc: 'Not verified yet', play: 'Help finish verification', template: 'sellerOnboard' }
];

export function buyerSegment(u, p) {
  const age = now() - u.createdAt;
  if (!p.orders) return age <= 14 * DAY ? 'new' : 'never';
  const since = now() - p.last;
  if (p.orders30 >= 3) return 'champions';
  if (since <= 30 * DAY) return p.orders >= 2 ? 'loyal' : 'promising';
  if (since <= 60 * DAY) return 'atrisk';
  return 'dormant';
}
export function sellerSegment(db, u, p, topCut) {
  if (u.verification !== 'verified') return 'onboarding';
  const live = db.products.some(x => x.sellerId === u.id && productVisible(x));
  const declineRate = p.sReq ? p.sDeclined / p.sReq : 0;
  if ((u.sellerWallet || 0) < db.settings.SELLER_MIN || declineRate > 0.25 || !live) return 'attention';
  if (p.gmv30 > 0 && p.gmv30 >= topCut) return 'top';
  if (p.sales30 > 0) return 'rising';
  return 'idle';
}

/** Segment every user once. Returns { byUser, buyers: {key: users[]}, sellers: {key: users[]} }. */
export function segmentAll(db) {
  const P = profiles(db);
  const sellers = db.users.filter(u => u.roles.seller && u.status !== 'blocked');
  const gmvs = sellers.map(u => P.get(u.id).gmv30).filter(v => v > 0).sort((a, b) => b - a);
  const topCut = gmvs.length ? gmvs[Math.max(0, Math.ceil(gmvs.length / 4) - 1)] : Infinity;
  const byUser = {}, buyers = {}, sell = {};
  BUYER_SEGMENTS.forEach(s => { buyers[s.key] = []; });
  SELLER_SEGMENTS.forEach(s => { sell[s.key] = []; });
  db.users.forEach(u => {
    if (u.status === 'blocked') return;
    const p = P.get(u.id);
    const e = {};
    if (u.roles.buyer) { e.buyer = buyerSegment(u, p); buyers[e.buyer].push(u); }
    if (u.roles.seller) { e.seller = sellerSegment(db, u, p, topCut); sell[e.seller].push(u); }
    byUser[u.id] = e;
  });
  return { byUser, buyers, sellers: sell, profiles: P };
}
export const segMeta = key => BUYER_SEGMENTS.find(s => s.key === key) || SELLER_SEGMENTS.find(s => s.key === key);

/* ---------- health score (0–100) with explainable factors ---------- */
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export function healthScore(db, u, P = profiles(db)) {
  const p = P.get(u.id), f = [];
  if (u.roles.seller && (!u.roles.buyer || p.sReq >= p.req)) {
    if (u.verification !== 'verified') return { score: 20, band: 'onboarding', factors: [{ label: 'Verification', detail: 'First product not verified yet', pts: 20, max: 100 }] };
    const accept = p.sReq ? p.sAccepted / p.sReq : 1;
    const rating = u.ratingCount ? u.rating / 5 : 0.8;
    const rec = p.lastSale ? clamp(1 - (now() - p.lastSale) / (30 * DAY)) : 0;
    const stock = db.products.some(x => x.sellerId === u.id && productVisible(x)) ? 1 : 0;
    const wallet = (u.sellerWallet || 0) >= db.settings.SELLER_MIN ? 1 : 0;
    f.push({ label: 'Acceptance rate', detail: `${Math.round(accept * 100)}% of ${p.sReq} requests accepted`, pts: Math.round(accept * 30), max: 30 });
    f.push({ label: 'Buyer rating', detail: u.ratingCount ? `★ ${u.rating.toFixed(1)} from ${u.ratingCount}` : 'No ratings yet (neutral)', pts: Math.round(rating * 25), max: 25 });
    f.push({ label: 'Recent sales', detail: p.lastSale ? `Last sale ${Math.round((now() - p.lastSale) / DAY)} days ago` : 'No completed sales', pts: Math.round(rec * 20), max: 20 });
    f.push({ label: 'Live stock', detail: stock ? 'Has listings buyers can request' : 'Nothing buyers can request', pts: stock * 15, max: 15 });
    f.push({ label: 'Wallet', detail: wallet ? 'Above minimum, can accept deals' : `Below ₹${db.settings.SELLER_MIN}, can't accept deals`, pts: wallet * 10, max: 10 });
  } else {
    const rec = p.last ? clamp(1 - (now() - p.last) / (60 * DAY)) : 0;
    const freq = clamp(p.orders / 6);
    const spend = clamp(p.spend / 1500);
    const cancelRate = p.req ? p.cancels / p.req : 0;
    const wallet = (u.buyerWallet || 0) >= db.settings.BUYER_MIN + db.settings.DEAL_FEE ? 1 : 0;
    f.push({ label: 'Recency', detail: p.last ? `Last order ${Math.round((now() - p.last) / DAY)} days ago` : 'No completed order yet', pts: Math.round(rec * 35), max: 35 });
    f.push({ label: 'Frequency', detail: `${p.orders} completed order${p.orders === 1 ? '' : 's'}`, pts: Math.round(freq * 25), max: 25 });
    f.push({ label: 'Lifetime value', detail: `₹${round2(p.spend)} spent`, pts: Math.round(spend * 15), max: 15 });
    f.push({ label: 'Reliability', detail: `${Math.round(cancelRate * 100)}% of requests self-cancelled`, pts: Math.round((1 - clamp(cancelRate * 2)) * 15), max: 15 });
    f.push({ label: 'Wallet ready', detail: wallet ? 'Can start a deal now' : 'Needs a top-up before the next deal', pts: wallet * 10, max: 10 });
  }
  const score = clamp(sum(f, x => x.pts), 0, 100);
  return { score, band: score >= 70 ? 'healthy' : score >= 40 ? 'watch' : 'risk', factors: f };
}
export const HEALTH_BAND = { healthy: { label: 'Healthy', tone: 'ok' }, watch: { label: 'Watch', tone: 'warn' }, risk: { label: 'At risk', tone: 'danger' }, onboarding: { label: 'Onboarding', tone: 'info' } };

/* ---------- headline customer KPIs ---------- */
export function customerKpis(db, seg) {
  const t30 = now() - 30 * DAY;
  const buyers = db.users.filter(u => u.roles.buyer);
  const P = seg.profiles;
  const active30 = buyers.filter(u => (P.get(u.id).lastReq || 0) >= t30).length;
  const purchasers = buyers.filter(u => P.get(u.id).orders > 0);
  const repeat = purchasers.filter(u => P.get(u.id).orders >= 2).length;
  const done = db.deals.filter(d => d.status === 'received');
  const sellers = db.users.filter(u => u.roles.seller);
  const verified = sellers.filter(u => u.verification === 'verified');
  const selling = verified.filter(u => P.get(u.id).sales30 > 0);
  const firstOrderGap = median(purchasers.map(u => P.get(u.id).first - u.createdAt).filter(v => v >= 0));
  return {
    buyers: buyers.length, active30, activeShare: buyers.length ? active30 / buyers.length : 0,
    repeatRate: purchasers.length ? repeat / purchasers.length : 0, purchasers: purchasers.length,
    aov: done.length ? sum(done, d => d.amount) / done.length : 0,
    ltv: purchasers.length ? sum(purchasers, u => P.get(u.id).spend) / purchasers.length : 0,
    atRisk: seg.buyers.atrisk.length, firstOrderGap,
    sellers: sellers.length, verified: verified.length, selling: selling.length
  };
}

/* ---------- seller onboarding funnel ---------- */
export function sellerFunnel(db) {
  const S = db.users.filter(u => u.roles.seller);
  const submitted = S.filter(u => u.verification !== 'none' || db.products.some(p => p.sellerId === u.id));
  const verified = S.filter(u => u.verification === 'verified');
  const listed = verified.filter(u => db.products.some(p => p.sellerId === u.id && p.price > 0));
  const sold = verified.filter(u => db.deals.some(d => d.sellerId === u.id && d.status === 'received'));
  return [
    { label: 'Registered', value: S.length }, { label: 'Uploaded', value: submitted.length },
    { label: 'Verified', value: verified.length }, { label: 'Listed', value: listed.length }, { label: 'First sale', value: sold.length }
  ];
}

/* ---------- weekly cohort retention (buyers) ---------- */
export function cohorts(db, weeks = 8) {
  const W = 7 * DAY;
  const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - start.getDay() - (weeks - 1) * 7); // Sundays
  const s0 = start.getTime();
  const rows = [];
  for (let i = 0; i < weeks; i++) {
    const from = s0 + i * W, to = from + W;
    const members = db.users.filter(u => u.roles.buyer && u.createdAt >= from && u.createdAt < to);
    const cells = [];
    for (let k = 0; from + k * W < now(); k++) {
      const a = from + k * W, b = a + W;
      const active = members.filter(u => db.deals.some(d => d.buyerId === u.id && d.createdAt >= a && d.createdAt < b)).length;
      cells.push({ k, active, pct: members.length ? active / members.length : 0, partial: b > now() });
    }
    rows.push({ from, size: members.length, cells });
  }
  return rows;
}

/* ---------- areas: supply vs demand ---------- */
export const AREA_LIST = Object.entries(AREAS).map(([name, [lat, lng]]) => ({ name, lat, lng }));
export function distKm(a, b) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
export function areaStats(db, days = 30) {
  const from = now() - days * DAY;
  const userArea = Object.fromEntries(db.users.map(u => [u.id, u.area]));
  const byName = Object.fromEntries(AREA_LIST.map(a => [a.name, { ...a, buyers: 0, sellers: 0, verified: 0, live: 0, requests: 0, completed: 0, gmv: 0,
    unmet: 0, dist: [], wanted: {}, supplied: {} }]));
  const A = n => byName[n] || (byName[n] = { name: n, lat: null, lng: null, buyers: 0, sellers: 0, verified: 0, live: 0, requests: 0, completed: 0, gmv: 0, unmet: 0, dist: [], wanted: {}, supplied: {} });
  db.users.forEach(u => {
    if (!u.area) return;
    const a = A(u.area);
    // Areas found through map search aren't in AREAS: place them where their first user is.
    if (a.lat == null && u.lat != null) { a.lat = u.lat; a.lng = u.lng; }
    if (u.roles.buyer) a.buyers++;
    if (u.roles.seller) { a.sellers++; if (u.verification === 'verified') a.verified++; }
  });
  db.products.filter(productVisible).forEach(p => { const a = A(userArea[p.sellerId]); if (a) { a.live++; a.supplied[p.category] = (a.supplied[p.category] || 0) + 1; } });
  db.deals.filter(d => d.createdAt >= from).forEach(d => {
    const a = A(userArea[d.buyerId]); if (!a) return;
    a.requests++;
    const cat = db.products.find(p => p.id === d.productId)?.category || 'Other';
    a.wanted[cat] = (a.wanted[cat] || 0) + 1;
    if (d.status === 'received') { a.completed++; a.gmv += d.amount; }
    if (d.status === 'rejected' || (d.status === 'cancelled' && d.cancelledBy !== 'buyer')) a.unmet++;
    const b = db.users.find(u => u.id === d.buyerId), s = db.users.find(u => u.id === d.sellerId);
    if (b?.lat != null && s?.lat != null) a.dist.push(distKm(b, s));
  });
  return Object.values(byName).map(a => {
    const avgKm = a.dist.length ? sum(a.dist, x => x) / a.dist.length : null;
    // Demand pressure: requests per live listing *in the area*. Buyers travelling far = local gap.
    const pressure = a.requests / Math.max(1, a.live);
    let rec;
    if (a.requests >= 3 && a.live === 0) rec = { key: 'recruit', label: 'Recruit growers', tone: 'danger', why: `${a.requests} requests but no local listings — buyers travel ${avgKm ? avgKm.toFixed(1) + ' km' : 'far'} on average.` };
    else if (pressure >= 4) rec = { key: 'under', label: 'Under-supplied', tone: 'warn', why: `${pressure.toFixed(1)} requests per local listing.` };
    else if (a.live > 0 && a.requests <= a.live) rec = { key: 'demand', label: 'Grow demand', tone: 'info', why: `${a.live} live listing(s) but only ${a.requests} request(s). Promote to nearby buyers.` };
    else if (!a.buyers && !a.sellers) rec = { key: 'empty', label: 'Not launched', tone: 'muted', why: 'No users here yet.' };
    else rec = { key: 'balanced', label: 'Balanced', tone: 'ok', why: 'Supply keeps up with requests.' };
    const top = o => Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ label: k, value: v }));
    return { ...a, gmv: round2(a.gmv), avgKm, pressure, fill: a.requests ? a.completed / a.requests : null, rec, wantedTop: top(a.wanted), suppliedTop: top(a.supplied) };
  }).sort((x, y) => y.requests - x.requests || y.buyers - x.buyers);
}

/* ---------- reviews ---------- */
export function reviewSignals(d) {
  const flags = [];
  if (d.rated && d.rated <= 2) flags.push({ key: 'low', label: `${d.rated}★ rating`, tone: 'warn' });
  if (d.review && REVIEW_FLAG_RE.test(d.review)) flags.push({ key: 'content', label: /\d{5}|\d{10}|https?:|@/.test(d.review) ? 'Contact info / link' : 'Abusive language', tone: 'danger' });
  return flags;
}
export function reviewList(db) {
  return db.deals.filter(d => d.rated).map(d => ({ ...d, flags: reviewSignals(d), at: d.ratedAt || d.receivedAt || d.createdAt }))
    .sort((a, b) => b.at - a.at);
}

/* ---------- live activity feed (bell) ---------- */
export function activityFeed(db, limit = 40) {
  const ev = [];
  const name = id => db.users.find(u => u.id === id)?.name || 'Someone';
  db.users.forEach(u => ev.push({ id: `u-${u.id}`, at: u.createdAt, icon: u.roles.seller ? '🧑‍🌾' : '🛒', text: `${u.name} joined as ${u.roles.seller ? 'a grower' : 'a buyer'}`, sub: u.area, to: `/users/${u.id}` }));
  db.deals.forEach(d => {
    ev.push({ id: `d-${d.id}`, at: d.createdAt, icon: '🤝', text: `${name(d.buyerId)} requested ${d.name}`, sub: `₹${d.amount} · from ${name(d.sellerId)}`, to: `/deals/${d.id}` });
    if (d.receivedAt) ev.push({ id: `dr-${d.id}`, at: d.receivedAt, icon: '✅', text: `${d.name} delivered`, sub: `${name(d.sellerId)} → ${name(d.buyerId)}`, to: `/deals/${d.id}` });
    if (d.rated && d.rated <= 2) ev.push({ id: `rv-${d.id}`, at: (d.receivedAt || d.createdAt) + HOUR, icon: '⭐', tone: 'warn', text: `${d.rated}★ review on ${d.name}`, sub: name(d.sellerId), to: '/reviews?f=attention' });
  });
  db.reports.forEach(r => ev.push({ id: `r-${r.id}`, at: r.at, icon: '💬', tone: ticketOpen(r) ? 'warn' : '', text: `Ticket: ${r.reason}`, sub: name(r.userId), to: `/support?open=${r.id}` }));
  db.products.filter(p => p.status === 'pending').forEach(p => ev.push({ id: `v-${p.id}`, at: p.submittedAt || p.createdAt, icon: '🛡️', tone: 'warn', text: `${name(p.sellerId)} submitted ${p.name} for verification`, sub: 'Needs review', to: '/verifications' }));
  db.adjustments.filter(a => a.status === 'pending').forEach(a => ev.push({ id: `a-${a.id}`, at: a.at, icon: '👛', tone: 'warn', text: `Wallet adjustment ₹${a.amount} awaiting approval`, sub: `for ${name(a.userId)}`, to: '/finance?tab=adjustments' }));
  return ev.filter(e => e.at && e.at <= now() + MINUTE).sort((a, b) => b.at - a.at).slice(0, limit);
}
const MINUTE = 60e3;
