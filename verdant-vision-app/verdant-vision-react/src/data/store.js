import { CFG, AREAS, CATALOG } from './constants';

const STORE_KEY = 'verdant_vision_v1';

const uid = (p) => p + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
const now = () => Date.now();
const round2 = (n) => Math.round(n * 100) / 100;

export const areaByName = (n) => AREAS.find((a) => a.name === n);
export const catalogFind = (n) =>
  CATALOG.find((c) => c.name.toLowerCase() === String(n || '').trim().toLowerCase());

export function distKm(a, b) {
  const R = 6371, toR = (x) => (x * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat), dLng = toR(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const inr = (n) =>
  (n < 0 ? '−₹' : '₹') + Math.abs(round2(n)).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export const fmtKm = (d) =>
  d < 0.3 ? 'nearby' : d < 1 ? Math.round(d * 1000) + ' m' : d.toFixed(1) + ' km';

export const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || 'there';
export const initials = (n) =>
  String(n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export function ago(ts) {
  const s = Math.max(0, (now() - ts) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  const d = Math.round(s / 86400);
  return d === 1 ? 'yesterday' : d + ' days ago';
}

export const fmtDate = (ts) =>
  new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const fmtTime = (ts) =>
  new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export function fmtLeft(ms) {
  if (ms <= 0) return 'closed';
  const h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(Math.floor(ms % 60e3 / 1e3)).padStart(2, '0')}s`;
}

export const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

/* The marketplace starts empty in the browser; everything real comes from the API
   (/v1/bootstrap). Version 2 drops copies cached by older builds, which held made-up
   sample growers and listings. */
const STORE_VERSION = 2;
function seed() {
  return {
    version: STORE_VERSION, users: [], products: [], deals: [], notifications: [], txns: [], crops: [], posts: [], carts: {},
    session: { userId: null, role: 'buyer', guestArea: null, verifyMode: 'auto' },
    settings: { ...CFG },
  };
}

function migrate() { /* version migration hook */ }

export function loadDB() {
  let db = null;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        db = d;
      }
    }
  } catch (e) { /* ignore */ }

  const defaultDb = seed();
  if (!db || !Array.isArray(db.users) || !Array.isArray(db.products) || db.version !== STORE_VERSION) {
    db = defaultDb;
  } else {
    // Ensure all required collections exist safely
    db.users = Array.isArray(db.users) ? db.users : defaultDb.users;
    db.products = Array.isArray(db.products) ? db.products : defaultDb.products;
    db.deals = Array.isArray(db.deals) ? db.deals : [];
    db.notifications = Array.isArray(db.notifications) ? db.notifications : defaultDb.notifications;
    db.txns = Array.isArray(db.txns) ? db.txns : [];
    db.crops = Array.isArray(db.crops) ? db.crops : defaultDb.crops;
    db.posts = Array.isArray(db.posts) ? db.posts : defaultDb.posts;
    db.carts = db.carts && typeof db.carts === 'object' ? db.carts : {};
    db.session = {
      userId: null,
      role: 'buyer',
      guestArea: 'Guindy',
      verifyMode: 'auto',
      ...(db.session || {}),
    };
    db.settings = { ...CFG, ...(db.settings || {}) };
  }

  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch (e) { /* ignore */ }
  return db;
}

export function saveDB(db) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); } catch (e) { /* ignore */ }
}

// Pure deal engine functions (take db, return [newDb, error])
export function createDeal(db, buyerId, pid, qty) {
  const db2 = deepClone(db);
  const p = db2.products.find((x) => x.id === pid);
  const b = db2.users.find((x) => x.id === buyerId);
  if (!p || !b) return [db2, 'Product or buyer not found'];
  const d = {
    id: uid('d'), buyerId, sellerId: p.sellerId, productId: pid,
    name: p.name, unit: p.unit, qty,
    unitPrice: p.price, amount: round2(p.price * qty),
    fee: CFG.DEAL_FEE, status: 'pending', createdAt: now(),
    messages: [], refund: 0, commission: 0, rated: 0,
  };
  b.buyerWallet = round2(b.buyerWallet - CFG.DEAL_FEE);
  db2.txns.unshift({ id: uid('t'), userId: b.id, wallet: 'buyer', amount: -CFG.DEAL_FEE, title: `Deal fee · ${p.name}`, at: now() });
  db2.deals.unshift(d);
  return [db2, null];
}

export function acceptDeal(db, dealId) {
  const db2 = deepClone(db);
  const d = db2.deals.find((x) => x.id === dealId);
  const s = db2.users.find((x) => x.id === d?.sellerId);
  const p = db2.products.find((x) => x.id === d?.productId);
  if (!d || d.status !== 'pending') return [db2, 'Deal not pending'];
  if (!s || s.sellerWallet < CFG.SELLER_MIN) return [db2, 'wallet'];
  if (!p || p.qty < d.qty) return [db2, 'Not enough stock'];
  p.qty = round2(p.qty - d.qty);
  if (p.qty <= 0) { p.qty = 0; p.status = 'soldout'; }
  d.status = 'accepted'; d.acceptedAt = now();
  return [db2, null];
}

export function rejectDeal(db, dealId) {
  const db2 = deepClone(db);
  const d = db2.deals.find((x) => x.id === dealId);
  const b = db2.users.find((x) => x.id === d?.buyerId);
  if (!d || d.status !== 'pending') return [db2, 'Deal not pending'];
  d.status = 'rejected'; d.closedAt = now(); d.refund = CFG.REJECT_REFUND;
  if (b) {
    b.buyerWallet = round2(b.buyerWallet + CFG.REJECT_REFUND);
    db2.txns.unshift({ id: uid('t'), userId: b.id, wallet: 'buyer', amount: CFG.REJECT_REFUND, title: `Refund · request declined (${d.name})`, at: now() });
  }
  return [db2, null];
}

export function cancelDeal(db, dealId, by) {
  const db2 = deepClone(db);
  const d = db2.deals.find((x) => x.id === dealId);
  const b = db2.users.find((x) => x.id === d?.buyerId);
  const p = db2.products.find((x) => x.id === d?.productId);
  if (!d) return [db2, 'Deal not found'];
  if (now() - d.createdAt > CFG.CANCEL_WINDOW) return [db2, `${CFG.CANCEL_HOURS}-hour window closed`];
  const refund = by === 'buyer' ? CFG.CANCEL_REFUND : CFG.SELLER_CANCEL_REFUND;
  if (d.status === 'accepted' && p) { p.qty = round2(p.qty + d.qty); if (p.status === 'soldout') p.status = 'live'; }
  d.status = 'cancelled'; d.cancelledBy = by; d.closedAt = now(); d.refund = refund;
  if (b) {
    b.buyerWallet = round2(b.buyerWallet + refund);
    db2.txns.unshift({ id: uid('t'), userId: b.id, wallet: 'buyer', amount: refund, title: `Refund · cancelled (${d.name})`, at: now() });
  }
  return [db2, null];
}

export function markReceived(db, dealId) {
  const db2 = deepClone(db);
  const d = db2.deals.find((x) => x.id === dealId);
  const s = db2.users.find((x) => x.id === d?.sellerId);
  if (!d || d.status !== 'accepted') return [db2, 'Only accepted deals can be received'];
  const c = round2(d.amount * CFG.COMMISSION);
  if (s) {
    s.sellerWallet = round2(s.sellerWallet - c);
    db2.txns.unshift({ id: uid('t'), userId: s.id, wallet: 'seller', amount: -c, title: `Commission 15% · ${d.name}`, at: now() });
  }
  d.commission = c; d.status = 'received'; d.receivedAt = now();
  return [db2, null];
}

export function rateDeal(db, dealId, stars, review = '') {
  const db2 = deepClone(db);
  const d = db2.deals.find((x) => x.id === dealId);
  const s = db2.users.find((x) => x.id === d?.sellerId);
  if (!d || d.rated) return [db2, 'Already rated'];
  if (s) {
    s.rating = round2((s.rating * s.ratingCount + stars) / (s.ratingCount + 1));
    s.ratingCount += 1;
  }
  d.rated = stars; d.review = review;
  return [db2, null];
}

export function topUpWallet(db, userId, wallet, amount) {
  const db2 = deepClone(db);
  const u = db2.users.find((x) => x.id === userId);
  if (!u) return [db2, 'User not found'];
  const amt = round2(amount);
  if (wallet === 'buyer') u.buyerWallet = round2(u.buyerWallet + amt);
  else u.sellerWallet = round2(u.sellerWallet + amt);
  db2.txns.unshift({ id: uid('t'), userId, wallet, amount: amt, title: `Wallet top-up`, at: now() });
  return [db2, null];
}

export function sellerStats(db, userId) {
  const ds = db.deals.filter((d) => d.sellerId === userId);
  const done = ds.filter((d) => d.status === 'received');
  const gross = done.reduce((a, d) => a + d.amount, 0);
  const comm = done.reduce((a, d) => a + d.commission, 0);
  return {
    ds, done, gross, comm, net: gross - comm,
    pending: ds.filter((d) => d.status === 'pending'),
    active: ds.filter((d) => d.status === 'accepted'),
  };
}

export function seedDatabase() {
  return seed();
}

function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }
