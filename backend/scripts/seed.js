/* Seed — safe to run repeatedly.
   1. Always: the first super admin (SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD) if no super admin exists.
   2. Non-production + SEED_SAMPLE_DATA=true: demo staff for every role, and the sample marketplace
      (same growers, buyers and listings as the customer app's demo) when the users table is empty.
   Sample rows have demo=true: they never get notifications and can be told apart from real customers. */
import bcrypt from 'bcryptjs';
import db from '../src/db/index.js';
import config from '../src/config/index.js';
import { AREAS, DEFAULT_RULES, DEFAULT_ADMIN_CONFIG } from '../src/domain/constants.js';
import { newId, newVerifyId } from '../src/lib/util.js';
import { resolveCatalogSlug } from '../src/domain/catalog.js';

const log = m => console.log(`  ${m}`);
const DAY = 86400e3, now = Date.now();
const at = ms => new Date(ms);

async function seedAdmins() {
  const [{ n }] = await db('admins').where({ role: 'super_admin' }).count({ n: '*' });
  if (!n) {
    let password = config.SEED_ADMIN_PASSWORD;
    if (!password) {
      if (config.isProd) throw new Error('Set SEED_ADMIN_PASSWORD (12+ characters) to create the first super admin in production.');
      password = 'Admin@123';
    }
    if (config.isProd && password.length < 12) throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters in production.');
    await db('admins').insert({ id: newId('adm'), email: config.SEED_ADMIN_EMAIL.toLowerCase(), name: 'Platform Admin', role: 'super_admin',
      passwordHash: await bcrypt.hash(password, 12), mustChangePassword: config.isProd, createdBy: 'seed' });
    log(`✓ super admin ${config.SEED_ADMIN_EMAIL}${config.SEED_ADMIN_PASSWORD ? '' : ' / Admin@123 (development default)'}`);
  } else log('• super admin already exists');

  if (config.isProd || !config.SEED_SAMPLE_DATA) return;
  for (const [email, pass, name, role] of [
    ['ops@verdantvision.in', 'Ops@12345', 'Operations Desk', 'operations'],
    ['finance@verdantvision.in', 'Finance@123', 'Finance Desk', 'finance'],
    ['support@verdantvision.in', 'Support@123', 'Support Desk', 'support']
  ]) {
    const exists = await db('admins').whereRaw('lower(email) = ?', [email]).first('id');
    if (!exists) { await db('admins').insert({ id: newId('adm'), email, name, role, passwordHash: await bcrypt.hash(pass, 10), createdBy: 'seed' }); log(`✓ demo staff ${email} / ${pass}`); }
  }
}

async function seedSettings() {
  for (const [key, value] of [['rules', DEFAULT_RULES], ['adminConfig', DEFAULT_ADMIN_CONFIG], ['verifyMode', 'auto']]) {
    await db('settings').insert({ key, value: JSON.stringify(value), updatedBy: 'seed' }).onConflict('key').ignore();
  }
  // Admin-portal defaults (same as verdant-admin/src/data/automations.js). All start switched off.
  const autos = [
    ['auto_winback', 'Win back at-risk buyers', 'seg:atrisk', 14, 'winback'],
    ['auto_second', 'Nudge the second order', 'seg:promising', 10, 'secondOrder'],
    ['auto_topup', 'Top-up reminder for returning buyers', 'buyer_low_wallet', 7, 'topUp'],
    ['auto_lowwallet', 'Unblock growers with low wallet', 'seller_low_wallet', 7, 'sellerFix'],
    ['auto_onboard', 'Help growers finish verification', 'seller_onboarding', 5, 'sellerOnboard']
  ];
  for (const [id, name, trigger, cooldownDays, template] of autos) {
    const rule = { id, name, trigger, cooldownDays, template, title: null, body: null, icon: null, runs: [], createdBy: 'system', createdAt: now };
    await db('automations').insert({ id, rule: JSON.stringify(rule), enabled: false, updatedBy: 'seed' }).onConflict('id').ignore();
  }
  const views = [
    ['vw_unassigned_sla', 'support', 'Overdue tickets', { f: 'breach' }],
    ['vw_low_sellers', 'users', 'Low-wallet users', { f: 'lowwallet' }],
    ['vw_disputed_deals', 'deals', 'Disputed deals', { f: 'disputed' }]
  ];
  for (const [id, page, name, params] of views) {
    await db('saved_views').insert({ id, page, name, shared: true, owner: config.SEED_ADMIN_EMAIL.toLowerCase(), params: JSON.stringify(params) }).onConflict('id').ignore();
  }
}

const CATALOG = {
  Tomato: ['Vegetables', '🍅', 'kg'], Brinjal: ['Vegetables', '🍆', 'kg'], 'Green Chilli': ['Vegetables', '🌶️', 'kg'], Cucumber: ['Vegetables', '🥒', 'kg'],
  'Amaranthus (Keerai)': ['Leafy Greens', '🥬', 'bunch'], Lettuce: ['Leafy Greens', '🥗', 'bunch'], Spinach: ['Leafy Greens', '🥬', 'bunch'],
  'Curry Leaves': ['Herbs', '🌿', 'bunch'], Mint: ['Herbs', '🌱', 'bunch'], Coriander: ['Herbs', '🌿', 'bunch'],
  Banana: ['Fruits', '🍌', 'dozen'], Papaya: ['Fruits', '🍈', 'kg'], Lemon: ['Fruits', '🍋', 'kg'], Guava: ['Fruits', '🍐', 'kg'],
  'Sunflower Microgreens': ['Microgreens', '🌻', 'box (100 g)'], 'Radish Microgreens': ['Microgreens', '🌱', 'box (100 g)']
};

async function seedMarketplace() {
  const [{ n }] = await db('users').count({ n: '*' });
  if (n) return log(`• ${n} users already present — sample marketplace skipped`);
  const user = (id, name, area, mobile, seller, extra = {}) => ({
    id, name, mobile, email: `${name.split(' ')[0].toLowerCase()}@example.com`, area, lat: AREAS[area][0], lng: AREAS[area][1],
    isBuyer: !seller, isSeller: seller, buyerWallet: seller ? 0 : 150, sellerWallet: seller ? 480 : 0, verification: seller ? 'verified' : 'none',
    demo: true, createdAt: at(now - (seller ? 90 : 40) * DAY), ...extra
  });
  const users = [
    user('s_lakshmi', 'Lakshmi Raghavan', 'Adyar', '9840011001', true, { rating: 4.8, ratingCount: 36 }),
    user('s_arun', 'Arun Kumar', 'Anna Nagar', '9840011002', true, { rating: 4.5, ratingCount: 21 }),
    user('s_fathima', 'Fathima Begum', 'Mylapore', '9840011003', true, { rating: 4.9, ratingCount: 52 }),
    user('s_suresh', 'Suresh Iyer', 'Velachery', '9840011004', true, { rating: 4.2, ratingCount: 14 }),
    user('s_priya', 'Priya Natarajan', 'Besant Nagar', '9840011005', true, { rating: 4.7, ratingCount: 29 }),
    user('s_karthik', 'Karthik Selvam', 'Porur', '9840011006', true, { rating: 4.0, ratingCount: 9 }),
    user('s_meena', 'Meena Joseph', 'T. Nagar', '9840011007', true, { rating: 4.6, ratingCount: 18 }),
    user('s_vasanth', 'Vasanth Rao', 'Kotturpuram', '9840011008', true, { rating: 4.4, ratingCount: 11 }),
    user('b_ravi', 'Ravi Shankar', 'Guindy', '9840022001', false),
    user('b_divya', 'Divya Menon', 'Saidapet', '9840022002', false),
    user('b_nisha', 'Nisha Paul', 'Thiruvanmiyur', '9840022003', false)
  ];
  const P = (sellerId, name, price, qty, slots, harvestAgo, desc, methods = ['Compost']) => {
    const [category, emoji, unit] = CATALOG[name];
    return { id: newId('p'), sellerId, name, category, emoji, unit, catalogSlug: resolveCatalogSlug(name), price, qty, slots: JSON.stringify(slots), harvestDate: at(now - harvestAgo * DAY),
      description: desc, pesticideFree: true, methods: JSON.stringify(methods), status: 'live', verifyId: newVerifyId(), verifiedAt: at(now - harvestAgo * DAY), createdAt: at(now - harvestAgo * DAY - 2 * 3600e3) };
  };
  const products = [
    P('s_lakshmi', 'Tomato', 60, 6, ['morning', 'evening'], 1, 'Country tomatoes from 14 grow bags on our terrace. Slightly tangy, great for rasam.', ['Vermicompost', 'Neem oil spray']),
    P('s_lakshmi', 'Curry Leaves', 15, 12, ['morning'], 0, 'Freshly cut sprigs from a 6-year-old plant. Very aromatic.'),
    P('s_arun', 'Brinjal', 55, 4, ['evening'], 1, 'Purple brinjal, harvested tender. No sprays at all – we hand-pick pests.', ['Compost', 'Cow-dung manure']),
    P('s_arun', 'Green Chilli', 90, 2, ['morning', 'afternoon', 'evening'], 2, 'Medium-hot chillies. Small surplus this week.'),
    P('s_fathima', 'Amaranthus (Keerai)', 25, 15, ['morning'], 0, 'Red and green keerai, cut at 28 days. Washed and bundled.', ['Vermicompost', 'Panchagavya']),
    P('s_fathima', 'Mint', 20, 10, ['morning', 'evening'], 0, 'Pudina from our balcony troughs. Pick up early for the freshest bunch.'),
    P('s_suresh', 'Cucumber', 45, 5, ['afternoon', 'evening'], 1, 'Crisp salad cucumbers grown on a terrace trellis.', ['Drip irrigation', 'Compost']),
    P('s_priya', 'Sunflower Microgreens', 80, 8, ['morning'], 0, 'Grown in coco peat trays, harvested on order day. Nutty and crunchy.'),
    P('s_priya', 'Lettuce', 40, 6, ['morning', 'afternoon'], 1, 'Loose-leaf lettuce from a hydro-style setup. Sweet, no bitterness.'),
    P('s_karthik', 'Banana', 70, 3, ['evening'], 3, 'Poovan bananas from our backyard tree. Naturally ripened.', ['Cow-dung manure']),
    P('s_karthik', 'Papaya', 35, 6, ['afternoon', 'evening'], 2, 'Ripe papaya, about 1.2 kg each.'),
    P('s_meena', 'Coriander', 18, 14, ['morning', 'evening'], 0, 'Bunches of tender coriander, roots on so it stays fresh longer.'),
    P('s_meena', 'Lemon', 120, 2, ['morning'], 4, 'Juicy country lemons. About 18–20 per kg.', ['Compost', 'Neem oil spray']),
    P('s_vasanth', 'Spinach', 22, 9, ['morning', 'afternoon'], 1, 'Palak grown in 12-inch pots. Dark, tender leaves.'),
    P('s_vasanth', 'Radish Microgreens', 70, 5, ['morning'], 0, 'Peppery radish shoots. Great on dosa and salads.'),
    P('s_suresh', 'Guava', 80, 4, ['evening'], 2, 'White-flesh guavas from a 5-year-old tree. Mild sweet.')
  ];
  const posts = [
    ['s_fathima', 'Fathima Begum', 'Mylapore', 'Keerai yield doubled after switching to panchagavya every 10 days. Happy to share my mix ratio with anyone nearby!', 24, 5],
    ['s_priya', 'Priya Natarajan', 'Besant Nagar', 'Microgreens tip: keep the trays in the dark for the first 3 days and the shoots come up taller and more even.', 17, 26],
    ['s_arun', 'Arun Kumar', 'Anna Nagar', 'Looking for a few neighbours in Anna Nagar to do a combined pickup on Saturdays — less running around for buyers.', 9, 50]
  ].map(([userId, author, area, text, likes, hAgo]) => ({ id: newId('post'), userId, author, area, text, likes, createdAt: at(now - hAgo * 3600e3) }));
  await db.transaction(async trx => {
    await trx('users').insert(users);
    await trx('products').insert(products);
    await trx('posts').insert(posts);
  });
  log(`✓ sample marketplace: ${users.length} users, ${products.length} listings, ${posts.length} posts`);
}

try {
  console.log(`Seeding (${config.NODE_ENV})`);
  await seedSettings();
  await seedAdmins();
  if (!config.isProd && config.SEED_SAMPLE_DATA) await seedMarketplace();
  console.log('✓ Seed complete');
} catch (e) {
  console.error(`✗ Seed failed: ${e.message}`);
  process.exitCode = 1;
} finally { await db.destroy(); }
