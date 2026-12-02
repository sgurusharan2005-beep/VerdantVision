/* =====================================================================
   SAMPLE DATA — used only when this browser has no admin data yet.

   The admin portal is its own project (own origin), so it cannot read the
   customer app's browser storage. Until both apps talk to a shared backend,
   the admin starts from this sample marketplace (same shape the customer app
   creates). Import real data any time via Settings → Data → Restore backup.

   The sample is generated from a fixed random seed so every reset gives the
   same, realistic picture: ~10 weeks of growth, loyal and churned buyers,
   under-supplied areas, low-rated reviews to moderate, open tickets.
   ===================================================================== */
import { DEFAULT_SETTINGS } from './constants';

export const SAMPLE_VERSION = 3;
const DAY = 864e5, HOUR = 3600e3, MIN = 60e3;
const round2 = n => Math.round(n * 100) / 100;

/** Deterministic PRNG (mulberry32) so the demo is stable across resets. */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const AREAS = {
  Adyar: [13.0012, 80.2565], 'Anna Nagar': [13.085, 80.2101], 'Besant Nagar': [12.999, 80.2707], Chromepet: [12.9516, 80.1462],
  Guindy: [13.0067, 80.2206], Kotturpuram: [13.0186, 80.2422], Mylapore: [13.0339, 80.2619], Nungambakkam: [13.0569, 80.2425],
  Perungudi: [12.9654, 80.2461], Porur: [13.0382, 80.1565], Saidapet: [13.0213, 80.2231], 'T. Nagar': [13.0418, 80.2341],
  Tambaram: [12.9249, 80.1], Thiruvanmiyur: [12.983, 80.2594], Velachery: [12.9815, 80.218], Kilpauk: [13.0827, 80.242],
  'Ashok Nagar': [13.0373, 80.2123], Vadapalani: [13.05, 80.2121]
};
const CATALOG = {
  Tomato: ['Vegetables', '🍅', 'kg'], Brinjal: ['Vegetables', '🍆', 'kg'], 'Green Chilli': ['Vegetables', '🌶️', 'kg'],
  Cucumber: ['Vegetables', '🥒', 'kg'], Beans: ['Vegetables', '🫘', 'kg'], Spinach: ['Leafy Greens', '🥬', 'bunch'],
  'Amaranthus (Keerai)': ['Leafy Greens', '🥬', 'bunch'], Lettuce: ['Leafy Greens', '🥗', 'bunch'], 'Curry Leaves': ['Herbs', '🌿', 'bunch'],
  Coriander: ['Herbs', '🌿', 'bunch'], Mint: ['Herbs', '🌱', 'bunch'], Tulsi: ['Herbs', '🍃', 'bunch'], Banana: ['Fruits', '🍌', 'dozen'],
  Papaya: ['Fruits', '🍈', 'kg'], Guava: ['Fruits', '🍐', 'kg'], Lemon: ['Fruits', '🍋', 'kg'],
  'Sunflower Microgreens': ['Microgreens', '🌻', 'box (100 g)'], 'Radish Microgreens': ['Microgreens', '🌱', 'box (100 g)']
};
const km = (a, b) => {
  const [la1, lo1] = AREAS[a], [la2, lo2] = AREAS[b], r = Math.PI / 180;
  const x = Math.sin((la2 - la1) * r / 2) ** 2 + Math.cos(la1 * r) * Math.cos(la2 * r) * Math.sin((lo2 - lo1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

// Sellers cluster in central/south Chennai; west & far-south suburbs (Tambaram, Chromepet, Kilpauk, Vadapalani) have buyers but no growers.
const SELLERS = [
  ['s_lakshmi', 'Lakshmi Raghavan', 'Adyar', 480, 120, [['Tomato', 60, 6], ['Curry Leaves', 15, 12]]],
  ['s_arun', 'Arun Kumar', 'Anna Nagar', 520, 110, [['Brinjal', 55, 4], ['Green Chilli', 90, 2]]],
  ['s_fathima', 'Fathima Begum', 'Mylapore', 610, 100, [['Amaranthus (Keerai)', 25, 15], ['Mint', 20, 10]]],
  ['s_suresh', 'Suresh Iyer', 'Velachery', 14, 95, [['Cucumber', 45, 5], ['Guava', 80, 4]]],
  ['s_priya', 'Priya Natarajan', 'Besant Nagar', 390, 90, [['Sunflower Microgreens', 80, 8], ['Lettuce', 40, 6], ['Coriander', 45, 5]]],
  ['s_karthik', 'Karthik Selvam', 'Porur', 260, 80, [['Banana', 70, 3], ['Papaya', 35, 0]]],
  ['s_meena', 'Meena Joseph', 'T. Nagar', 450, 75, [['Coriander', 18, 14], ['Lemon', 120, 2]]],
  ['s_vasanth', 'Vasanth Rao', 'Kotturpuram', 18, 70, [['Spinach', 22, 9], ['Radish Microgreens', 70, 5]]],
  ['s_revathi', 'Revathi Krishnan', 'Nungambakkam', 300, 34, [['Tulsi', 20, 10], ['Beans', 65, 4]]],
  ['s_imran', 'Imran Sheikh', 'Saidapet', 210, 26, [['Tomato', 55, 5], ['Coriander', 15, 8], ['Spinach', 11, 6]]],
  ['s_deepa', 'Deepa Subramanian', 'Perungudi', 160, 12, [['Spinach', 25, 6]]]
];
const BUYER_NAMES = [
  'Ravi Shankar', 'Divya Menon', 'Nisha Paul', 'Anitha Ramesh', 'Balaji Venkat', 'Catherine Dsouza', 'Dinesh Babu', 'Elakkiya Murugan',
  'Farhan Ali', 'Gayathri Srinivasan', 'Harish Chandran', 'Indhu Prakash', 'Jayanthi Mohan', 'Kavin Raj', 'Lavanya Sekar', 'Manoj Pillai',
  'Nandhini Ravi', 'Om Prakash', 'Pooja Iyengar', 'Rahul Varma', 'Sangeetha Bala', 'Thomas Mathew', 'Uma Maheswari', 'Vignesh Kannan',
  'Yamuna Devi', 'Zubair Ahmed', 'Abinaya Selvam', 'Bharath Kumar', 'Chitra Gopal', 'Deepak Nair', 'Esther Joseph', 'Gokul Krishna',
  'Hema Latha', 'Janani Arul', 'Karthika Siva', 'Lokesh Ram', 'Meera Nandakumar', 'Naveen Raj', 'Preethi Shankar', 'Sathish Kumar',
  'Shalini Vasudevan', 'Vinoth Kumar'
];
const BUYER_AREAS = ['Guindy', 'Saidapet', 'Thiruvanmiyur', 'Adyar', 'Mylapore', 'T. Nagar', 'Velachery', 'Tambaram', 'Chromepet', 'Kilpauk',
  'Vadapalani', 'Anna Nagar', 'Besant Nagar', 'Ashok Nagar', 'Nungambakkam', 'Porur', 'Tambaram', 'Velachery', 'Kilpauk', 'Chromepet', 'Vadapalani'];
// persona → [weight, orders per week while active, active share of lifetime (0..1, from signup)]
const PERSONAS = { champion: [0.14, 1.6, 1], regular: [0.3, 0.6, 1], oneoff: [0.18, 0, 1], churned: [0.18, 0.7, 0.4], browser: [0.2, 0, 0] };

const GOOD = ['Very fresh, smelled amazing!', 'Exactly as shown in the photos.', 'Friendly grower, quick pickup.', 'Great quality — will buy again.',
  'Tender and clean, no pests at all.', 'Generous quantity for the price.', 'Tasted like my grandmother\'s garden.', 'Picked fresh that morning, you can tell.'];
const OK = ['Good, but a bit smaller than expected.', 'Fine overall. Pickup slot was a little rushed.'];
const BAD = ['Leaves were wilted by pickup time.', 'Seller kept me waiting 40 minutes.', 'Quantity was less than the listing said.',
  'Total waste of money, this guy is a cheat. Call 98400 12345 instead.', 'Not fresh at all, looked like market stock.'];

export function createSampleData() {
  const R = rng(20251130), t = Date.now();
  const pick = a => a[Math.floor(R() * a.length)];
  const uid = p => `${p}_${Math.floor(R() * 2 ** 32).toString(36)}`;
  const at = (area, base) => ({ area, lat: AREAS[area][0], lng: AREAS[area][1], ...base });
  const mail = n => `${n.split(' ')[0].toLowerCase()}.${n.split(' ')[1]?.[0]?.toLowerCase() || 'x'}@example.com`;

  /* ---------- sellers & listings ---------- */
  const users = [], products = [];
  SELLERS.forEach(([id, name, area, wallet, ageDays, items], i) => {
    users.push(at(area, { id, name, mobile: `98400${String(11001 + i).padStart(5, '0')}`, email: mail(name), roles: { buyer: i % 4 === 0, seller: true },
      buyerWallet: i % 4 === 0 ? 120 : 0, sellerWallet: wallet, verification: 'verified', supply: [], rating: 0, ratingCount: 0,
      demo: true, status: 'active', createdAt: t - ageDays * DAY }));
    items.forEach(([pn, price, qty]) => {
      const [category, emoji, unit] = CATALOG[pn], h = Math.floor(R() * 3);
      products.push({ id: uid('p'), sellerId: id, name: pn, category, emoji, unit, images: [], price, qty, slots: R() < 0.5 ? ['morning', 'evening'] : ['morning'],
        harvestDate: t - h * DAY, desc: `Home-grown ${pn.toLowerCase()} from ${name.split(' ')[0]}'s terrace garden.`, pesticideFree: true,
        methods: [pick(['Compost', 'Vermicompost', 'Panchagavya']), pick(['Neem oil spray', 'Drip irrigation', 'Cow-dung manure'])],
        status: qty > 0 ? 'live' : 'soldout', verifyId: `VV-${100000 + Math.floor(R() * 899999)}`, createdAt: t - Math.min(ageDays, 30) * DAY });
    });
  });
  // Onboarding pipeline: one in review, one declined (asked to re-upload), one registered but never uploaded.
  users.push(at('Ashok Nagar', { id: 's_gowri', name: 'Gowri Shankar', mobile: '9840011020', email: 'gowri.s@example.com', roles: { buyer: false, seller: true },
    buyerWallet: 0, sellerWallet: 50, verification: 'pending', supply: [{ name: 'Brinjal', qty: 3, unit: 'kg' }, { name: 'Green Chilli', qty: 1, unit: 'kg' }],
    rating: 0, ratingCount: 0, demo: true, status: 'active', createdAt: t - 2 * DAY }));
  products.push({ id: uid('p'), sellerId: 's_gowri', name: 'Brinjal', category: 'Vegetables', emoji: '🍆', unit: 'kg', images: [], price: 0, qty: 0, slots: [],
    harvestDate: t - DAY, desc: '', pesticideFree: true, methods: ['Vermicompost', 'Neem oil spray'], status: 'pending', mode: 'manual', submittedAt: t - 30 * HOUR, createdAt: t - 30 * HOUR });
  users.push(at('Tambaram', { id: 's_selvi', name: 'Selvi Anand', mobile: '9840011021', email: 'selvi.a@example.com', roles: { buyer: false, seller: true },
    buyerWallet: 0, sellerWallet: 40, verification: 'pending', supply: [{ name: 'Spinach', qty: 5, unit: 'bunch' }], rating: 0, ratingCount: 0, demo: true, status: 'active', createdAt: t - 9 * HOUR }));
  products.push({ id: uid('p'), sellerId: 's_selvi', name: 'Spinach', category: 'Leafy Greens', emoji: '🥬', unit: 'bunch', images: [], price: 0, qty: 0, slots: [],
    harvestDate: t, desc: '', pesticideFree: true, methods: ['Compost'], status: 'pending', mode: 'manual', submittedAt: t - 8 * HOUR, createdAt: t - 8 * HOUR });
  users.push(at('Kilpauk', { id: 's_rajan', name: 'Rajan Pillai', mobile: '9840011022', email: 'rajan.p@example.com', roles: { buyer: false, seller: true },
    buyerWallet: 0, sellerWallet: 0, verification: 'declined', supply: [{ name: 'Mango', qty: 10, unit: 'kg' }], rating: 0, ratingCount: 0, demo: true, status: 'active', createdAt: t - 12 * DAY }));
  users.push(at('Vadapalani', { id: 's_kala', name: 'Kala Devi', mobile: '9840011023', email: 'kala.d@example.com', roles: { buyer: false, seller: true },
    buyerWallet: 0, sellerWallet: 0, verification: 'none', supply: [], rating: 0, ratingCount: 0, demo: true, status: 'active', createdAt: t - 5 * DAY }));

  /* ---------- buyers with behaviour personas ---------- */
  const personaKeys = Object.keys(PERSONAS);
  const buyers = BUYER_NAMES.map((name, i) => {
    let r = R(), persona = 'regular';
    for (const k of personaKeys) { if ((r -= PERSONAS[k][0]) <= 0) { persona = k; break; } }
    // Growth curve: more sign-ups in recent weeks.
    const ageDays = Math.max(1, Math.round(70 * Math.pow(R(), 1.35)));
    const area = BUYER_AREAS[i % BUYER_AREAS.length];
    const u = at(area, { id: `b_${name.split(' ')[0].toLowerCase()}${i}`, name, mobile: `98400${String(22001 + i).padStart(5, '0')}`, email: mail(name),
      roles: { buyer: true, seller: false }, buyerWallet: persona === 'browser' ? 10 : Math.round(40 + R() * 260), sellerWallet: 0, verification: 'none',
      supply: [], rating: 0, ratingCount: 0, demo: true, status: 'active', createdAt: t - ageDays * DAY - Math.floor(R() * 10) * HOUR });
    if (i % 9 === 4) u.buyerWallet = 6; // can't start a deal
    users.push(u);
    return { u, persona };
  });

  /* ---------- deals ---------- */
  const deals = [];
  const live = products.filter(p => p.price > 0);
  const sellerArea = Object.fromEntries(users.filter(u => u.roles.seller).map(u => [u.id, u.area]));
  const addDeal = (b, created, forcedStatus) => {
    // Buyers mostly pick from the 3 nearest growers' listings.
    const near = [...new Set(live.map(p => p.sellerId))].sort((x, y) => km(b.area, sellerArea[x]) - km(b.area, sellerArea[y])).slice(0, 3);
    const pool = R() < 0.8 ? live.filter(p => near.includes(p.sellerId)) : live;
    const p = pick(pool), qty = 1 + Math.floor(R() * 2), amount = round2(p.price * qty);
    const age = t - created, r = R();
    let status = forcedStatus || (r < 0.76 ? 'received' : r < 0.88 ? 'cancelled' : 'rejected');
    if (!forcedStatus && age < 6 * HOUR) status = R() < 0.6 ? 'pending' : 'accepted';
    const d = { id: uid('d'), buyerId: b.id, sellerId: p.sellerId, productId: p.id, name: p.name, emoji: p.emoji, unit: p.unit, qty, unitPrice: p.price,
      amount, fee: 2, status, createdAt: created, messages: [], refund: 0, commission: 0, rated: 0 };
    if (status === 'accepted') d.acceptedAt = created + (20 + R() * 60) * MIN;
    if (status === 'received') {
      d.acceptedAt = created + (15 + R() * 120) * MIN; d.receivedAt = Math.min(t - MIN, created + (3 + R() * 20) * HOUR); d.commission = round2(amount * 0.15);
      if (R() < 0.62) {
        const q = R();
        d.rated = q < 0.62 ? 5 : q < 0.84 ? 4 : q < 0.92 ? 3 : q < 0.97 ? 2 : 1;
        d.review = d.rated >= 4 ? pick(GOOD) : d.rated === 3 ? pick(OK) : pick(BAD);
      }
    } else if (status === 'cancelled') { d.cancelledBy = 'buyer'; d.refund = 1; d.closedAt = created + (20 + R() * 120) * MIN; d.cancelReason = pick(['Change of plans', 'Found it elsewhere', 'Pickup time doesn\'t suit me']); }
    else if (status === 'rejected') { d.refund = 2; d.closedAt = created + (10 + R() * 90) * MIN; }
    if (R() < 0.35) d.messages.push({ from: b.id, text: pick(['Can I pick up around 7?', 'Is it harvested today?', 'Coming in 10 minutes.']), at: created + 5 * MIN });
    deals.push(d);
    return d;
  };
  buyers.forEach(({ u, persona }) => {
    const [, perWeek, activeShare] = PERSONAS[persona];
    const life = t - u.createdAt;
    if (persona === 'oneoff') { addDeal(u, u.createdAt + R() * Math.min(life, 10 * DAY)); return; }
    if (!perWeek) return;
    const end = u.createdAt + life * activeShare;
    let c = u.createdAt + R() * 2 * DAY;
    while (c < end && c < t) { addDeal(u, c); c += (7 / perWeek) * DAY * (0.5 + R()); }
  });
  // Live pipeline: a few open requests right now, one stale.
  const actives = buyers.filter(b => b.persona === 'champion' || b.persona === 'regular').map(b => b.u);
  [20, 55, 95, 150].forEach((m, i) => addDeal(actives[i % actives.length], t - m * MIN, i % 2 ? 'accepted' : 'pending'));
  addDeal(actives[4 % actives.length], t - 5 * HOUR, 'pending');

  /* ---------- realistic abuse patterns for the Risk center ---------- */
  const bAt = (id, name, area, mobile, ageDays, wallet) => {
    const u = at(area, { id, name, mobile, email: mail(name), roles: { buyer: true, seller: false }, buyerWallet: wallet, sellerWallet: 0, verification: 'none',
      supply: [], rating: 0, ratingCount: 0, demo: true, status: 'active', createdAt: t - ageDays * DAY });
    users.push(u); return u;
  };
  const dealWith = (b, sellerId, created, status, extra = {}) => {
    const p = live.find(x => x.sellerId === sellerId) || live[0];
    const d = { id: uid('d'), buyerId: b.id, sellerId: p.sellerId, productId: p.id, name: p.name, emoji: p.emoji, unit: p.unit, qty: 1, unitPrice: p.price,
      amount: p.price, fee: 2, status, createdAt: created, messages: [], refund: 0, commission: 0, rated: 0, ...extra };
    if (status === 'received') { d.acceptedAt ||= created + 8 * MIN; d.receivedAt ||= created + 35 * MIN; d.commission = round2(d.amount * 0.15); }
    if (status === 'cancelled') { d.cancelledBy = 'buyer'; d.refund = 1; d.closedAt = created + 25 * MIN; d.cancelReason = 'Change of plans'; }
    if (status === 'rejected') { d.refund = 2; d.closedAt = created + 15 * MIN; }
    deals.push(d); return d;
  };
  // 1) Brand-new account, unusually large wallet, burst of requests, mostly self-cancelled (stock-locking).
  const rakesh = bAt('b_rakesh', 'Rakesh Mehta', 'Guindy', '9840099001', 2, 1850);
  ['s_lakshmi', 's_imran', 's_meena', 's_arun', 's_fathima'].forEach((sid, i) => dealWith(rakesh, sid, t - (40 - i * 7) * HOUR, i === 4 ? 'pending' : i === 2 ? 'received' : 'cancelled'));
  // 2) Second account on the same phone number (ban evasion / referral abuse).
  bAt('b_rkumar', 'R. Kumar', 'Saidapet', '9840099001', 1, 20);
  // 3) Review ring: one buyer, one grower, rapid 5★ deals with copy-paste praise.
  const sneha = bAt('b_sneha', 'Sneha Varma', 'Perungudi', '9840099003', 9, 140);
  [6, 5, 4, 3, 2].forEach(dAgo => dealWith(sneha, 's_deepa', t - dAgo * DAY - 3 * HOUR, 'received', { rated: 5, review: 'Best seller!! Must buy!!' }));
  // 4) Grower declining most requests (cherry-picking / ghost listings).
  [13, 11, 10, 9, 7, 6, 5, 4, 3, 2, 1].forEach((dAgo, i) => dealWith(actives[(i + 2) % actives.length], 's_imran', t - dAgo * DAY - 5 * HOUR, i === 3 ? 'received' : 'rejected'));
  // 5) Off-platform payment attempt inside deal chat.
  const offp = dealWith(actives[1 % actives.length], 's_karthik', t - 20 * HOUR, 'accepted', { acceptedAt: t - 19 * HOUR });
  offp.messages.push({ from: 's_karthik', text: 'Pay me direct on GPay 98400 55511, skip the app fee next time 👍', at: t - 19 * HOUR + 10 * MIN });

  deals.sort((a, b) => b.createdAt - a.createdAt);

  // Seller ratings from rated deals.
  users.filter(u => u.roles.seller).forEach(s => {
    const rated = deals.filter(d => d.sellerId === s.id && d.rated);
    s.ratingCount = rated.length; s.rating = rated.length ? round2(rated.reduce((a, d) => a + d.rated, 0) / rated.length) : 0;
  });

  /* ---------- support tickets ---------- */
  const b = i => buyers[i % buyers.length].u;
  const recv = deals.find(d => d.status === 'received' && t - d.createdAt < 3 * DAY) || deals[0];
  const reports = [
    { id: uid('r'), type: 'deal', userId: recv.buyerId, role: 'buyer', reason: 'Order not received', details: 'Seller marked the slot but nobody was home at pickup. I already paid the deal fee.', dealId: recv.id, productId: recv.productId, status: 'open', at: t - 26 * HOUR },
    { id: uid('r'), type: 'listing', userId: b(1).id, role: 'buyer', reason: 'Wrong price or quantity', details: 'Listing showed 5 kg available but the grower said only 2 kg was left when I called.', productId: products.find(p => p.sellerId === 's_suresh')?.id ?? null, dealId: null, status: 'open', at: t - 3 * HOUR },
    { id: uid('r'), type: 'support', userId: b(2).id, role: 'buyer', reason: 'Wallet or payment', details: 'Top-up of ₹200 debited from my bank but wallet shows old balance.', status: 'in_progress', assignee: 'support@verdantvision.in', firstResponseAt: t - 6 * HOUR, at: t - 7 * HOUR, notes: [{ id: uid('note'), kind: 'internal', by: 'support@verdantvision.in', at: t - 6 * HOUR, text: 'Asked finance to check gateway settlement for this UTR.' }] },
    { id: uid('r'), type: 'support', userId: 's_vasanth', role: 'seller', reason: 'Account or verification', details: 'How do I add a second product without another verification?', status: 'waiting', firstResponseAt: t - 44 * HOUR, at: t - 2 * DAY, notes: [{ id: uid('msg'), kind: 'reply', by: 'support@verdantvision.in', text: 'Only your first product needs verification. Could you share a screenshot of the error?', at: t - 44 * HOUR }] },
    { id: uid('r'), type: 'support', userId: b(3).id, role: 'buyer', reason: 'Wallet or payment', details: 'My ₹100 top-up took a few minutes to appear. It is fine now.', status: 'resolved', resolution: 'Payment gateway delay; balance confirmed and credited.', resolvedAt: t - 20 * HOUR, refund: 0, at: t - 30 * HOUR }
  ];

  return {
    version: 1, users, products, deals, notifications: [], txns: [], crops: [], posts: [], carts: {}, favs: {},
    settings: { ...DEFAULT_SETTINGS }, reports,
    broadcasts: [{ id: uid('bc'), title: 'Northeast monsoon is here 🌧️', msg: 'Raise pots on bricks and clear drainage holes. Growers: leafy greens are in high demand this week — list them early!', audience: 'all', type: 'info', at: t - DAY, active: true, reach: 0 }],
    audit: [{ id: uid('a'), at: t - 2 * DAY, by: 'system', action: 'Admin portal initialised', detail: 'Sample marketplace data loaded' }],
    messages: [],
    session: { verifyMode: 'manual' },
    seededV2: true, sampleVersion: SAMPLE_VERSION
  };
}
