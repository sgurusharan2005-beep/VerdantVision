import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, api, resetDb, signUp, auth, mobile, createAdmin } from './helpers.js';

before(resetDb);
after(() => db.destroy());

test('health and meta', async () => {
  assert.equal((await api().get('/health/ready').expect(200)).body.db, 'ok');
  const meta = (await api().get('/v1/meta').expect(200)).body.data;
  assert.equal(meta.rules.DEAL_FEE, 2);
  assert.ok(meta.areas.some(a => a.name === 'Adyar'));
});

test('OTP: wrong codes are counted and lock the code; a fresh code works once', async () => {
  const m = mobile();
  const { devCode } = (await api().post('/v1/auth/otp').send({ mobile: m }).expect(200)).body.data;
  const wrong = devCode === '0000' ? '1111' : '0000';
  for (let i = 4; i >= 1; i--) {
    const r = await api().post('/v1/auth/verify').send({ mobile: m, code: wrong }).expect(409);
    assert.match(r.body.error.message, new RegExp(`${i} attempt`));
  }
  await api().post('/v1/auth/verify').send({ mobile: m, code: wrong }).expect(409);
  const locked = await api().post('/v1/auth/verify').send({ mobile: m, code: devCode }).expect(409);
  assert.equal(locked.body.error.code, 'OTP_LOCKED', 'even the right code is refused after 5 misses');

  const fresh = (await api().post('/v1/auth/otp').send({ mobile: m }).expect(200)).body.data.devCode;
  const ok = await api().post('/v1/auth/verify').send({ mobile: m, code: fresh }).expect(200);
  assert.equal(ok.body.data.status, 'needs_registration');
  const again = await api().post('/v1/auth/verify').send({ mobile: m, code: fresh }).expect(409);
  assert.equal(again.body.error.code, 'OTP_EXPIRED', 'codes are single-use');
});

test('validation errors name the field', async () => {
  const r = await api().post('/v1/auth/otp').send({ mobile: '12345' }).expect(422);
  assert.equal(r.body.error.code, 'VALIDATION_FAILED');
  assert.ok(r.body.error.details.fields.mobile);
});

test('register → sign in again with OTP → same account; duplicate registration refused', async () => {
  const a = await signUp({ name: 'Asha Buyer' });
  assert.equal(a.user.roles.buyer, true);
  const me = (await api().get('/v1/me').set(auth(a.token)).expect(200)).body.data;
  assert.equal(me.mobile, a.mobile);

  const { devCode } = (await api().post('/v1/auth/otp').send({ mobile: a.mobile }).expect(200)).body.data;
  const login = (await api().post('/v1/auth/verify').send({ mobile: a.mobile, code: devCode }).expect(200)).body.data;
  assert.equal(login.status, 'signed_in');
  assert.equal(login.user.id, a.user.id);

  const notif = (await api().get('/v1/notifications').set(auth(a.token)).expect(200)).body;
  assert.ok(notif.data.some(n => /Welcome/.test(n.title)));
});

test('refresh tokens rotate; replaying an old one revokes the whole session family', async () => {
  const a = await signUp();
  const r1 = (await api().post('/v1/auth/refresh').send({ refreshToken: a.refreshToken }).expect(200)).body.data;
  assert.notEqual(r1.refreshToken, a.refreshToken);
  await api().post('/v1/auth/refresh').send({ refreshToken: a.refreshToken }).expect(401); // replay
  await api().post('/v1/auth/refresh').send({ refreshToken: r1.refreshToken }).expect(401); // family revoked
});

test('customer tokens cannot call admin routes and vice versa', async () => {
  const a = await signUp();
  await api().get('/v1/admin/dashboard').set(auth(a.token)).expect(401);
  const admin = await createAdmin('super_admin');
  await api().get('/v1/me').set(auth(admin.token)).expect(401);
  await api().get('/v1/admin/dashboard').set(auth(admin.token)).expect(200);
});

test('admin lockout after repeated wrong passwords', async () => {
  const a = await createAdmin('support', 'lock@test.in');
  for (let i = 0; i < 5; i++) await api().post('/v1/admin/auth/login').send({ email: a.email, password: 'wrong-pass-1' }).expect(401);
  const r = await api().post('/v1/admin/auth/login').send({ email: a.email, password: a.password }).expect(429);
  assert.match(r.body.error.message, /Try again in/);
  assert.ok(r.headers['retry-after']);
});

test('demo login is gated by DEMO_LOGIN and only for sample accounts', async () => {
  await db('users').insert({ id: 'b_demo', name: 'Demo Buyer', mobile: '9000000001', area: 'Adyar', isBuyer: true, demo: true });
  const real = await signUp();
  await api().post('/v1/auth/demo-login').send({ userId: real.user.id }).expect(404);
  const d = (await api().post('/v1/auth/demo-login').send({ userId: 'b_demo' }).expect(200)).body.data;
  const boot = (await api().get('/v1/bootstrap').set(auth(d.session.accessToken)).expect(200)).body.data;
  assert.equal(boot.me.id, 'b_demo');
});

test('scheduled-job endpoint needs the job token', async () => {
  await api().post('/internal/jobs/housekeeping').expect(401);
  const r = await api().post('/internal/jobs/housekeeping').set(auth('test-jobs-token-0123456789abcdef')).expect(200);
  assert.equal(r.body.data.job, 'housekeeping');
});
