import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, api, resetDb, signUp, auth, createAdmin, liveListing, setWallet, balances, PNG_DATA_URL } from './helpers.js';

let sup, ops, fin, support;
before(async () => {
  await resetDb();
  [sup, ops, fin, support] = [await createAdmin('super_admin'), await createAdmin('operations'), await createAdmin('finance'), await createAdmin('support')];
});
after(() => db.destroy());

test('RBAC: permissions match the admin portal', async () => {
  await api().get('/v1/admin/team').set(auth(ops.token)).expect(403);
  await api().get('/v1/admin/team').set(auth(sup.token)).expect(200);
  await api().get('/v1/admin/adjustments').set(auth(support.token)).expect(403);
  await api().get('/v1/admin/adjustments').set(auth(fin.token)).expect(200);
  await api().put('/v1/admin/settings/rules').set(auth(ops.token)).send({}).expect(403);
  const me = (await api().get('/v1/admin/me').set(auth(support.token)).expect(200)).body.data;
  assert.ok(me.permissions.includes('support.manage') && !me.permissions.includes('wallet.approve'));
});

test('maker–checker: requester cannot approve own adjustment; another approver can', async () => {
  const u = await signUp();
  const req = (await api().post('/v1/admin/adjustments').set(auth(fin.token)).send({ userId: u.user.id, wallet: 'buyer', direction: 'credit', amount: 40, reason: 'Goodwill for late pickup' }).expect(201)).body.data;
  assert.equal(req.status, 'pending');
  await api().post('/v1/admin/adjustments').set(auth(fin.token)).send({ userId: u.user.id, wallet: 'buyer', direction: 'credit', amount: 40, reason: 'Goodwill for late pickup' }).expect(409); // duplicate
  const own = await api().post(`/v1/admin/adjustments/${req.id}/approve`).set(auth(fin.token)).send({}).expect(409);
  assert.equal(own.body.error.code, 'DUAL_APPROVAL');
  await api().post(`/v1/admin/adjustments/${req.id}/approve`).set(auth(support.token)).send({}).expect(403);
  await api().post(`/v1/admin/adjustments/${req.id}/approve`).set(auth(sup.token)).send({}).expect(200);
  assert.equal((await balances(u.user.id)).buyerWallet, 40);
  await api().post(`/v1/admin/adjustments/${req.id}/approve`).set(auth(sup.token)).send({}).expect(409); // already decided
  const audit = (await api().get(`/v1/admin/audit?refId=${u.user.id}`).set(auth(sup.token)).expect(200)).body.data;
  assert.deepEqual(audit.map(a => a.action).sort(), ['Wallet adjustment approved', 'Wallet adjustment requested']);
});

test('suspension blocks the customer immediately and pauses their listings; reinstate restores', async () => {
  const s = await signUp({ role: 'seller' });
  const p = await liveListing(s);
  await api().post(`/v1/admin/users/${s.user.id}/suspend`).set(auth(support.token)).send({ reason: 'Fake or misleading listings' }).expect(403);
  const r = (await api().post(`/v1/admin/users/${s.user.id}/suspend`).set(auth(ops.token)).send({ reason: 'Fake or misleading listings' }).expect(200)).body.data;
  assert.equal(r.paused, 1);
  const blocked = await api().post('/v1/me/products').set(auth(s.token)).send({}).expect(403);
  assert.equal(blocked.body.error.code, 'ACCOUNT_SUSPENDED');
  await api().post('/v1/auth/refresh').send({ refreshToken: s.refreshToken }).expect(401);
  assert.equal((await db('products').where({ id: p.id }).first()).status, 'paused');
  await api().post(`/v1/admin/users/${s.user.id}/reinstate`).set(auth(ops.token)).send({}).expect(204);
  assert.equal((await db('products').where({ id: p.id }).first()).status, 'live');
});

test('manual verification: checklist required; decline resets grower verification', async () => {
  await api().put('/v1/admin/verifications/mode').set(auth(ops.token)).send({ mode: 'manual' }).expect(200);
  const s = await signUp({ role: 'seller' });
  const p = (await api().post('/v1/me/products').set(auth(s.token)).send({ name: 'Okra', images: [PNG_DATA_URL], pesticideFree: true }).expect(201)).body.data;
  assert.equal(p.status, 'pending');
  const queue = (await api().get('/v1/admin/verifications').set(auth(ops.token)).expect(200)).body.data;
  assert.ok(queue.some(x => x.id === p.id));
  await api().post(`/v1/admin/products/${p.id}/approve`).set(auth(ops.token)).send({ checks: { clear: true } }).expect(409);
  await api().post(`/v1/admin/products/${p.id}/decline`).set(auth(ops.token)).send({ kind: 'changes', reason: 'Photos are unclear or too dark' }).expect(200);
  assert.equal((await db('users').where({ id: s.user.id }).first()).verification, 'none');
  await api().put(`/v1/me/products/${p.id}`).set(auth(s.token)).send({ name: 'Okra', images: [PNG_DATA_URL], pesticideFree: true }).expect(200);
  const ok = (await api().post(`/v1/admin/products/${p.id}/approve`).set(auth(ops.token)).send({ checks: { clear: true, actual: true, homegrown: true, original: true } }).expect(200)).body.data;
  assert.equal(ok.status, 'verified');
  await api().put('/v1/admin/verifications/mode').set(auth(ops.token)).send({ mode: 'auto' }).expect(200);
});

test('support ticket: reply, goodwill refund within cap, resolve', async () => {
  const b = await signUp();
  const t = (await api().post('/v1/tickets').set(auth(b.token)).send({ type: 'deal', reason: 'Order not received', details: 'Grower did not show up' }).expect(201)).body.data;
  await api().post(`/v1/admin/tickets/${t.id}/notes`).set(auth(support.token)).send({ text: 'Called grower, no answer' }).expect(204);
  await api().post(`/v1/admin/tickets/${t.id}/reply`).set(auth(support.token)).send({ text: 'Sorry about this, checking now.' }).expect(204);
  await api().post(`/v1/admin/tickets/${t.id}/resolve`).set(auth(support.token)).send({ note: 'Refunded as goodwill.', refund: 9999 }).expect(409);
  await api().post(`/v1/admin/tickets/${t.id}/resolve`).set(auth(support.token)).send({ note: 'Refunded as goodwill.', refund: 25 }).expect(204);
  assert.equal((await balances(b.user.id)).buyerWallet, 25);
  const mine = (await api().get('/v1/tickets').set(auth(b.token)).expect(200)).body.data[0];
  assert.equal(mine.status, 'resolved');
  assert.equal(mine.notes.length, 1, 'customer sees the reply but not the internal note');
});

test('admin cancels an accepted deal: full fee refunded, stock released, audited', async () => {
  const s = await signUp({ role: 'seller' });
  const b = await signUp();
  const p = await liveListing(s, { qty: 3 });
  await setWallet(b.user.id, 'buyer', 20); await setWallet(s.user.id, 'seller', 50);
  const d = (await api().post('/v1/deals').set(auth(b.token)).send({ productId: p.id, qty: 3 }).expect(201)).body.data;
  await api().post(`/v1/deals/${d.id}/accept`).set(auth(s.token)).expect(200);
  await api().post(`/v1/admin/deals/${d.id}/cancel`).set(auth(support.token)).send({ reason: 'Grower unreachable' }).expect(403);
  await api().post(`/v1/admin/deals/${d.id}/cancel`).set(auth(ops.token)).send({ reason: 'Grower unreachable' }).expect(200);
  assert.equal((await balances(b.user.id)).buyerWallet, 20);
  assert.equal((await db('products').where({ id: p.id }).first()).qty, 3);
});

test('rules are validated and take effect for new deals', async () => {
  const bad = await api().put('/v1/admin/settings/rules').set(auth(sup.token)).send({ BUYER_MIN: 10, SELLER_MIN: 20, DEAL_FEE: 2, CANCEL_REFUND: 5, REJECT_REFUND: 2, SELLER_CANCEL_REFUND: 2, COMMISSION: 0.15, CANCEL_HOURS: 4 }).expect(409);
  assert.match(bad.body.error.message, /Refunds cannot be more/);
  await api().put('/v1/admin/settings/rules').set(auth(sup.token)).send({ BUYER_MIN: 10, SELLER_MIN: 20, DEAL_FEE: 3, CANCEL_REFUND: 1, REJECT_REFUND: 3, SELLER_CANCEL_REFUND: 3, COMMISSION: 0.1, CANCEL_HOURS: 4 }).expect(200);
  const { clearSettingsCache } = await import('../src/domain/common.js'); clearSettingsCache();
  assert.equal((await api().get('/v1/meta').expect(200)).body.data.rules.DEAL_FEE, 3);
});

test('team: last super admin is protected; snapshot respects role', async () => {
  const supRow = await db('admins').where({ email: sup.email }).first();
  const r = await api().patch(`/v1/admin/team/${supRow.id}`).set(auth(sup.token)).send({ active: false }).expect(409);
  assert.match(r.body.error.message, /own role/);
  const snapSup = (await api().get('/v1/admin/snapshot').set(auth(sup.token)).expect(200)).body.data;
  assert.equal(snapSup.version, 1);
  assert.ok(snapSup.users.length > 0 && snapSup.audit.length > 0);
  const snapSupport = (await api().get('/v1/admin/snapshot').set(auth(support.token)).expect(200)).body.data;
  assert.equal(snapSupport.audit.length, 0, 'support has no audit.view');
  assert.ok(snapSupport.admins.every(a => a.passwordHash === undefined));
});

test('editable RBAC: custom role and personal overrides are enforced by the server', async () => {
  const role = (await api().post('/v1/admin/rbac/roles').set(auth(sup.token)).send({ label: 'Field Agent', cloneFrom: 'support' }).expect(201)).body.data.key;
  assert.equal(role, 'field_agent');
  await api().put('/v1/admin/rbac/roles').set(auth(sup.token)).send({ roles: { field_agent: ['dashboard.view', 'users.view'] } }).expect(200);
  const agent = await createAdmin('field_agent');
  await api().get('/v1/admin/users').set(auth(agent.token)).expect(200);
  await api().get('/v1/admin/tickets').set(auth(agent.token)).expect(403);
  const row = await db('admins').where({ email: agent.email }).first();
  await api().put(`/v1/admin/team/${row.id}/overrides`).set(auth(sup.token)).send({ allow: ['support.manage'], deny: ['users.view'] }).expect(204);
  const { clearSettingsCache } = await import('../src/domain/common.js'); clearSettingsCache();
  await api().get('/v1/admin/tickets').set(auth(agent.token)).expect(200);
  await api().get('/v1/admin/users').set(auth(agent.token)).expect(403);
  await api().delete('/v1/admin/rbac/roles/field_agent').set(auth(sup.token)).expect(409); // still assigned
});

test('automations: scheduled run is claimed once; cooldown blocks repeat messages', async () => {
  const u = await signUp();
  await api().put('/v1/admin/automations/auto_x').set(auth(ops.token)).send({ name: 'Test rule', trigger: 'seg:new', cooldownDays: 7, enabled: true }).expect(200);
  // Enabling just now starts the schedule from now → not due yet.
  const first = (await api().post('/v1/admin/automations/tick').set(auth(ops.token)).expect(200)).body.data;
  assert.equal(first.due, false);
  assert.equal(first.reason, undefined, 'not even claimed: interval has not passed');
  // Pretend the interval passed, then three tabs tick at once.
  await db('settings').where({ key: 'automationState' }).update({ value: JSON.stringify({ lastAutoRun: 0 }) });
  const { clearSettingsCache } = await import('../src/domain/common.js'); clearSettingsCache();
  const claims = await Promise.all([1, 2, 3].map(() => api().post('/v1/admin/automations/tick').set(auth(ops.token))));
  assert.ok(claims.filter(c => c.body.data.due || c.body.data.reason === 'quiet-hours').length === 1, 'exactly one tab wins the claim');
  const send = () => api().post('/v1/admin/automations/auto_x/run').set(auth(ops.token)).send({ mode: 'manual', userIds: [u.user.id], title: 'Hello {name}', body: 'Fresh produce near {area} this week!' }).expect(200);
  assert.equal((await send()).body.data.sent, 1);
  assert.equal((await send()).body.data.sent, 0, 'cooldown');
  const n = (await api().get('/v1/notifications').set(auth(u.token)).expect(200)).body.data.find(x => x.title.startsWith('Hello'));
  assert.equal(n.title, 'Hello Test', '{name} is the first name');
});

test('admin product edit: ops can update price and images with notification and audit', async () => {
  const s = await signUp({ role: 'seller' });
  const p = await liveListing(s, { name: 'Spinach', price: 40 });
  await api().patch(`/v1/admin/products/${p.id}`).set(auth(support.token)).send({ price: 55 }).expect(403);
  await api().patch(`/v1/admin/products/${p.id}`).set(auth(ops.token)).send({ images: ['not-an-image'] }).expect(422);

  const edited = (await api().patch(`/v1/admin/products/${p.id}`).set(auth(ops.token))
    .send({ price: 55, images: [PNG_DATA_URL], note: 'Corrected harvest price and cover' }).expect(200)).body.data;
  assert.equal(edited.price, 55);
  assert.equal(edited.images.length, 1);
  assert.ok(!edited.images[0].startsWith('data:'), 'data URL stored cleanly in storage');

  const n = (await api().get('/v1/notifications').set(auth(s.token)).expect(200)).body.data.find(x => x.title === 'Listing updated by admin');
  assert.ok(n);
  assert.match(n.body, /Spinach: price ₹40 → ₹55, photos \(1\)/);

  const logs = (await api().get(`/v1/admin/audit?refId=${p.id}`).set(auth(sup.token)).expect(200)).body.data;
  assert.ok(logs.some(a => a.action === 'Listing updated'));

  const restocked = (await api().patch(`/v1/admin/products/${p.id}`).set(auth(ops.token))
    .send({ qty: 0, category: 'Leafy Greens', unit: 'bunch', desc: 'Freshly washed morning harvest.' }).expect(200)).body.data;
  assert.equal(restocked.qty, 0);
  assert.equal(restocked.status, 'soldout');
  assert.equal(restocked.unit, 'bunch');

  // Cannot make a 0-stock listing live; stale expectedUpdatedAt returns 409 CONFLICT.
  await api().patch(`/v1/admin/products/${p.id}`).set(auth(ops.token)).send({ status: 'live' }).expect(409);
  const conflictRes = await api().patch(`/v1/admin/products/${p.id}`).set(auth(ops.token))
    .send({ price: 60, expectedUpdatedAt: restocked.updatedAt - 1000 }).expect(409);
  assert.equal(conflictRes.body.error.code, 'CONFLICT');

  // Raw admin image upload returns storage URL for ops; blocked for support and fake bytes.
  const pngBytes = Buffer.from(PNG_DATA_URL.split(',')[1], 'base64');
  await api().post(`/v1/admin/uploads?sellerId=${s.user.id}`).set(auth(support.token)).set('Content-Type', 'image/png').send(pngBytes).expect(403);
  await api().post(`/v1/admin/uploads?sellerId=${s.user.id}`).set(auth(ops.token)).set('Content-Type', 'image/png').send(Buffer.from('not-an-image')).expect(422);
  const up = (await api().post(`/v1/admin/uploads?sellerId=${s.user.id}`).set(auth(ops.token)).set('Content-Type', 'image/png').send(pngBytes).expect(201)).body.data;
  assert.ok(up.url);
  const withUpload = (await api().patch(`/v1/admin/products/${p.id}`).set(auth(ops.token))
    .send({ images: [up.url], expectedUpdatedAt: restocked.updatedAt }).expect(200)).body.data;
  assert.deepEqual(withUpload.images, [up.url]);
});

test('bulk cancel open deals refunds buyers, restores accepted stock, groups notices, and audits', async () => {
  const s = await signUp({ role: 'seller' });
  const b = await signUp();
  const p1 = await liveListing(s, { name: 'Tomato', price: 40, qty: 5 });
  const p2 = await liveListing(s, { name: 'Mint', price: 20, qty: 4 });
  await setWallet(b.user.id, 'buyer', 20);
  await setWallet(s.user.id, 'seller', 50);
  const created = (await api().post('/v1/deals').set(auth(b.token)).send({ items: [{ productId: p1.id, qty: 2 }, { productId: p2.id, qty: 1 }] }).expect(201)).body.data;
  const [d1, d2] = created;
  await api().post(`/v1/deals/${d1.id}/accept`).set(auth(s.token)).expect(200);
  await db('notifications').del();

  await api().post('/v1/admin/deals/bulk-cancel').set(auth(support.token)).send({ ids: [d1.id, d2.id], reason: 'Stale order cleanup' }).expect(403);
  const out = (await api().post('/v1/admin/deals/bulk-cancel').set(auth(ops.token)).send({ ids: [d1.id, d2.id], reason: 'Stale order cleanup' }).expect(200)).body.data;
  assert.equal(out.cancelled, 2);
  assert.ok(out.totalRefund > 0);
  assert.equal((await balances(b.user.id)).buyerWallet, 20);
  assert.equal((await db('products').where({ id: p1.id }).first()).qty, 5);
  const buyerNotes = (await api().get('/v1/notifications').set(auth(b.token)).expect(200)).body.data;
  assert.equal(buyerNotes.length, 1, 'grouped order emits one buyer notice');
  assert.match(buyerNotes[0].body, /2 items \(/);
});

test('system diagnostics & jobs: data.manage only, reports health and runs housekeeping', async () => {
  await api().get('/v1/admin/system/status').set(auth(ops.token)).expect(403);
  const st = (await api().get('/v1/admin/system/status').set(auth(sup.token)).expect(200)).body.data;
  assert.equal(st.db.ok, true);
  assert.ok(st.jobs.includes('housekeeping'));

  const job = (await api().post('/v1/admin/system/jobs/housekeeping').set(auth(sup.token)).send({}).expect(200)).body.data;
  assert.equal(job.job, 'housekeeping');
  const logs = (await api().get('/v1/admin/audit?action=Maintenance').set(auth(sup.token)).expect(200)).body.data;
  assert.ok(logs.some(a => a.action === 'Maintenance job run'));
});
