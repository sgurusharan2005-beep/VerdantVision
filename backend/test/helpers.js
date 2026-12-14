/* Test harness: a real PostgreSQL database (DATABASE_URL from .env.test or the environment),
   schema rebuilt from migrations, and small fixture helpers. Never point this at real data. */
process.env.NODE_ENV = 'test';
import pg from 'pg';
import bcrypt from 'bcryptjs';
import request from 'supertest';

const { default: config } = await import('../src/config/index.js');
if (!/test/i.test(new URL(config.DATABASE_URL).pathname)) throw new Error(`Refusing to run tests against "${config.DATABASE_URL}" — the database name must contain "test".`);

// Create the test database if needed.
{
  const url = new URL(config.DATABASE_URL); const name = url.pathname.slice(1); url.pathname = '/postgres';
  const c = new pg.Client({ connectionString: url.toString() });
  await c.connect();
  if (!(await c.query('select 1 from pg_database where datname = $1', [name])).rowCount) await c.query(`create database "${name}"`);
  await c.end();
}

export const { default: db } = await import('../src/db/index.js');
const { createApp } = await import('../src/app.js');
const { clearSettingsCache } = await import('../src/domain/common.js');
export const app = createApp();
export const api = () => request(app);

export async function resetDb() {
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  clearSettingsCache();
}

let seq = 0;
export const mobile = () => `9${String(800000000 + (++seq * 7919) % 199999999).padStart(9, '0')}`;

/** Sign up a customer through the real OTP flow. Returns { user, token, refreshToken, mobile }. */
export async function signUp({ role = 'buyer', name = 'Test User', area = 'Guindy', supply } = {}) {
  const m = mobile();
  const otp = await api().post('/v1/auth/otp').send({ mobile: m }).expect(200);
  const ver = await api().post('/v1/auth/verify').send({ mobile: m, code: otp.body.data.devCode }).expect(200);
  const reg = await api().post('/v1/auth/register').send({
    registrationToken: ver.body.data.registrationToken, name, email: `${m}@example.com`, area, role,
    supply: supply || (role === 'seller' ? [{ name: 'Tomato', qty: 10, unit: 'kg' }] : [])
  }).expect(201);
  return { user: reg.body.data.user, token: reg.body.data.session.accessToken, refreshToken: reg.body.data.session.refreshToken, mobile: m };
}
export const auth = t => ({ Authorization: `Bearer ${t}` });

export async function createAdmin(role, email = `${role}-${++seq}@test.in`, password = 'Passw0rd!') {
  await db('admins').insert({ id: `adm_${role}_${seq}`, email, name: role, role, passwordHash: await bcrypt.hash(password, 4) });
  const res = await api().post('/v1/admin/auth/login').send({ email, password }).expect(200);
  return { email, password, token: res.body.data.session.accessToken };
}

/** A verified grower with one live listing, created through the API. */
export async function liveListing(seller, { name = 'Tomato', price = 50, qty = 5 } = {}) {
  await db('users').where({ id: seller.user.id }).update({ verification: 'verified' });
  const res = await api().post('/v1/me/products').set(auth(seller.token)).send({
    name, category: 'Vegetables', unit: 'kg', images: [PNG_DATA_URL], harvestDate: new Date().toISOString(), methods: ['Compost'], pesticideFree: true,
    price, qty, slots: ['morning']
  }).expect(201);
  if (res.body.data.status !== 'pending') return res.body.data;
  await approveListing(res.body.data.id);   // stands in for the reviewer
  return (await api().get('/v1/me/products').set(auth(seller.token)).expect(200)).body.data.find(p => p.id === res.body.data.id);
}

export const approveListing = id => db('products').where({ id }).update({ status: 'live', verifyAt: null });

/** Staff review is the default; some tests exercise the automatic mode. */
export async function setVerifyMode(mode) {
  await db('settings').insert({ key: 'verifyMode', value: JSON.stringify(mode) }).onConflict('key').merge();
  clearSettingsCache();
}

export const setWallet = (userId, wallet, amount) => db('users').where({ id: userId }).update({ [wallet === 'seller' ? 'sellerWallet' : 'buyerWallet']: amount });
export const balances = async id => db('users').where({ id }).first('buyerWallet', 'sellerWallet');
export const ledgerSum = async (userId, wallet) => Number((await db('txns').where({ userId, wallet }).sum({ s: 'amount' }))[0].s || 0);

// 1×1 transparent PNG
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
export const PNG_DATA_URL = `data:image/png;base64,${PNG.toString('base64')}`;
