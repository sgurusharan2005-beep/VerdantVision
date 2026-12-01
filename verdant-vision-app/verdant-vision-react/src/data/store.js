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

function seed() {
  const t = now(), day = 864e5;
  const A = (n) => areaByName(n);
  const seller = (id, name, area, rating, count, mobile) => ({
    id, name, mobile, email: name.split(' ')[0].toLowerCase() + '@example.com',
    area, lat: A(area).lat, lng: A(area).lng,
    roles: { buyer: false, seller: true }, buyerWallet: 0, sellerWallet: 480,
    verification: 'verified', supply: [], rating, ratingCount: count,
    demo: true, createdAt: t - 90 * day, status: 'active',
  });
  const buyer = (id, name, area, mobile) => ({
    id, name, mobile, email: name.split(' ')[0].toLowerCase() + '@example.com',
    area, lat: A(area).lat, lng: A(area).lng,
    roles: { buyer: true, seller: false }, buyerWallet: 150, sellerWallet: 0,
    verification: 'none', supply: [], rating: 0, ratingCount: 0,
    demo: true, createdAt: t - 40 * day, status: 'active',
  });
  const users = [
    seller('s_lakshmi', 'Lakshmi Raghavan', 'Adyar', 4.8, 36, '9840011001'),
    seller('s_arun', 'Arun Kumar', 'Anna Nagar', 4.5, 21, '9840011002'),
    seller('s_fathima', 'Fathima Begum', 'Mylapore', 4.9, 52, '9840011003'),
    seller('s_suresh', 'Suresh Iyer', 'Velachery', 4.2, 14, '9840011004'),
    seller('s_priya', 'Priya Natarajan', 'Besant Nagar', 4.7, 29, '9840011005'),
    seller('s_karthik', 'Karthik Selvam', 'Porur', 4.0, 9, '9840011006'),
    seller('s_meena', 'Meena Joseph', 'T. Nagar', 4.6, 18, '9840011007'),
    seller('s_vasanth', 'Vasanth Rao', 'Kotturpuram', 4.4, 11, '9840011008'),
    buyer('b_ravi', 'Ravi Shankar', 'Guindy', '9840022001'),
    buyer('b_divya', 'Divya Menon', 'Saidapet', '9840022002'),
  ];

  const P = (sellerId, name, price, qty, slots, harvestAgo, desc, methods = ['Compost']) => {
    const c = catalogFind(name) || { name, cat: 'Vegetables', unit: 'kg', mrp: Math.round(price * 1.25) };
    return {
      id: uid('p'), sellerId, name: c.name, category: c.cat, unit: c.unit,
      mrp: c.mrp || Math.round(price * 1.25),
      images: [], price, qty, slots, harvestDate: t - harvestAgo * day, desc,
      pesticideFree: true, methods, status: 'live',
      verifyId: 'VV-' + Math.floor(100000 + Math.random() * 899999),
      createdAt: t - harvestAgo * day - 2 * 3600e3,
    };
  };

  const products = [
    P('s_lakshmi', 'Tomato', 60, 6, ['morning', 'evening'], 1, 'Country tomatoes from 14 grow bags on our terrace.', ['Vermicompost', 'Neem oil spray']),
    P('s_lakshmi', 'Curry Leaves', 15, 12, ['morning'], 0, 'Freshly cut sprigs from a 6-year-old plant.'),
    P('s_arun', 'Brinjal', 55, 4, ['evening'], 1, 'Purple brinjal, harvested tender.', ['Compost', 'Cow-dung manure']),
    P('s_arun', 'Potato', 42, 8, ['morning', 'evening'], 1, 'Organic terrace-bed golden potatoes, earthy and sweet.', ['Compost', 'Coco-peat beds']),
    P('s_arun', 'Green Chilli', 90, 2, ['morning', 'afternoon', 'evening'], 2, 'Medium-hot chillies.'),
    P('s_fathima', 'Amaranthus (Keerai)', 25, 15, ['morning'], 0, 'Red and green keerai, cut at 28 days.', ['Vermicompost', 'Panchagavya']),
    P('s_fathima', 'Mint', 20, 10, ['morning', 'evening'], 0, 'Pudina from our balcony troughs.'),
    P('s_suresh', 'Cucumber', 45, 5, ['afternoon', 'evening'], 1, 'Crisp salad cucumbers grown on a terrace trellis.', ['Drip irrigation', 'Compost']),
    P('s_priya', 'Sunflower Microgreens', 80, 8, ['morning'], 0, 'Grown in coco peat trays, harvested on order day.'),
    P('s_priya', 'Lettuce', 40, 6, ['morning', 'afternoon'], 1, 'Loose-leaf lettuce. Sweet, no bitterness.'),
    P('s_karthik', 'Banana', 70, 3, ['evening'], 3, 'Poovan bananas from our backyard tree.', ['Cow-dung manure']),
    P('s_karthik', 'Papaya', 35, 6, ['afternoon', 'evening'], 2, 'Ripe papaya, about 1.2 kg each.'),
    P('s_meena', 'Coriander', 18, 14, ['morning', 'evening'], 0, 'Bunches of tender coriander, roots on so it stays fresh.'),
    P('s_meena', 'Lemon', 120, 2, ['morning'], 4, 'Juicy country lemons. About 18–20 per kg.', ['Compost', 'Neem oil spray']),
    P('s_vasanth', 'Spinach', 22, 9, ['morning', 'afternoon'], 1, 'Palak grown in 12-inch pots. Dark, tender leaves.'),
    P('s_vasanth', 'Radish Microgreens', 70, 5, ['morning'], 0, 'Peppery radish shoots. Great on dosa and salads.'),
    P('s_suresh', 'Guava', 80, 4, ['evening'], 2, 'White-flesh guavas from a 5-year-old tree.'),
  ];

  const posts = [
    { id: uid('post'), author: 'Fathima Begum', area: 'Mylapore', text: 'Keerai yield doubled after switching to panchagavya every 10 days!', likes: 24, liked: false, at: t - 5 * 3600e3 },
    { id: uid('post'), author: 'Priya Natarajan', area: 'Besant Nagar', text: 'Microgreens tip: keep trays in the dark for the first 3 days.', likes: 17, liked: false, at: t - 26 * 3600e3 },
    { id: uid('post'), author: 'Arun Kumar', area: 'Anna Nagar', text: 'Looking for neighbours in Anna Nagar to do combined pickup on Saturdays.', likes: 9, liked: false, at: t - 50 * 3600e3 },
  ];

  return {
    version: 1, users, products, deals: [], notifications: [], txns: [], crops: [], posts, carts: {},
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
  if (!db || !Array.isArray(db.users) || !Array.isArray(db.products) || db.version !== 1) {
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
