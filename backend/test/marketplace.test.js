import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, api, resetDb, signUp, auth, liveListing, setWallet, balances, ledgerSum, setVerifyMode, PNG, PNG_DATA_URL } from './helpers.js';

before(resetDb);
after(() => db.destroy());

test('listing: photo check (auto) → verified → publish → visible to buyers', async () => {
  await setVerifyMode('auto');
  const s = await signUp({ role: 'seller', area: 'Adyar' });
  const p = (await api().post('/v1/me/products').set(auth(s.token)).send({
    name: 'Brinjal', category: 'Vegetables', images: [PNG_DATA_URL], harvestDate: new Date().toISOString(), pesticideFree: true
  }).expect(201)).body.data;
  assert.equal(p.status, 'pending');
  assert.match(p.images[0], /\/files\/products\/.+\.png$/, 'data-URL photo was stored and replaced by a URL');
  await api().post(`/v1/me/products/${p.id}/publish`).set(auth(s.token)).send({ price: 40, qty: 3, slots: ['morning'] }).expect(409);

  await db('products').where({ id: p.id }).update({ verifyAt: new Date(Date.now() - 1000) }); // automatic check is due
  const mine = (await api().get('/v1/me/products').set(auth(s.token)).expect(200)).body.data;
  assert.equal(mine[0].status, 'verified');
  const live = (await api().post(`/v1/me/products/${p.id}/publish`).set(auth(s.token)).send({ price: 40, qty: 3, slots: ['morning'], desc: 'Tender' }).expect(200)).body.data;
  assert.equal(live.status, 'live');

  const list = (await api().get('/v1/products?q=brin').expect(200)).body;
  assert.equal(list.data[0].id, p.id);
  assert.equal(list.data[0].seller.name, 'Test User');
  assert.equal(list.data[0].seller.mobile, undefined, 'no private data in public listings');
});

test('one-step form: verified grower with price goes live immediately; others wait for the photo check', async () => {
  const s = await signUp({ role: 'seller' });
  const p = await liveListing(s);
  assert.equal(p.status, 'live');
  const s2 = await signUp({ role: 'seller' });
  const p2 = (await api().post('/v1/me/products').set(auth(s2.token)).send({ name: 'Mint', category: 'Herbs', images: [PNG_DATA_URL], pesticideFree: true, price: 20, qty: 4, slots: ['evening'] }).expect(201)).body.data;
  assert.equal(p2.status, 'pending');
  await db('products').where({ id: p2.id }).update({ verifyAt: new Date(Date.now() - 1000) });
  await api().post('/internal/jobs/auto-verify').set(auth('test-jobs-token-0123456789abcdef')).expect(200);
  assert.equal((await db('products').where({ id: p2.id }).first()).status, 'live', 'went live as soon as photos passed');
});

test('full deal: fee, accept, stock, receive, commission, rating — ledger matches balances', async () => {
  const s = await signUp({ role: 'seller' });
  const b = await signUp({ name: 'Bala' });
  const p = await liveListing(s, { price: 60, qty: 5 });

  const poor = await api().post('/v1/deals').set(auth(b.token)).send({ productId: p.id, qty: 2 }).expect(409);
  assert.equal(poor.body.error.code, 'INSUFFICIENT_BALANCE', 'needs BUYER_MIN + fee');

  await api().post('/v1/wallet/topup').set(auth(b.token)).send({ wallet: 'buyer', amount: 100 }).expect(200);
  const d = (await api().post('/v1/deals').set(auth(b.token)).send({ productId: p.id, qty: 2 }).expect(201)).body.data;
  assert.equal(d.amount, 120);
  assert.equal((await balances(b.user.id)).buyerWallet, 98);

  const low = await api().post(`/v1/deals/${d.id}/accept`).set(auth(s.token)).expect(409);
  assert.equal(low.body.error.code, 'SELLER_WALLET_LOW');
  await setWallet(s.user.id, 'seller', 50);
  await api().post(`/v1/deals/${d.id}/accept`).set(auth(b.token)).expect(403); // buyer can't accept
  const acc = (await api().post(`/v1/deals/${d.id}/accept`).set(auth(s.token)).expect(200)).body.data;
  assert.equal(acc.status, 'accepted');
  assert.equal((await db('products').where({ id: p.id }).first()).qty, 3);

  const detail = (await api().get(`/v1/deals/${d.id}`).set(auth(b.token)).expect(200)).body.data;
  assert.equal(detail.seller.mobile, s.mobile, 'pickup contact shared after acceptance');
  await api().post(`/v1/deals/${d.id}/messages`).set(auth(b.token)).send({ text: 'Coming at 7' }).expect(201);

  await api().post(`/v1/deals/${d.id}/receive`).set(auth(s.token)).expect(403);
  const done = (await api().post(`/v1/deals/${d.id}/receive`).set(auth(b.token)).expect(200)).body.data;
  assert.equal(done.commission, 18);
  assert.equal((await balances(s.user.id)).sellerWallet, 32);
  assert.equal(done.messages[0].senderId, b.user.id);

  await api().post(`/v1/deals/${d.id}/rate`).set(auth(b.token)).send({ stars: 4, review: 'Fresh!' }).expect(200);
  await api().post(`/v1/deals/${d.id}/rate`).set(auth(b.token)).send({ stars: 5 }).expect(409);
  const seller = await db('users').where({ id: s.user.id }).first();
  assert.equal(seller.rating, 4);
  assert.equal(seller.ratingCount, 1);

  // Ledger integrity: buyer wallet = sum of buyer ledger (topup 100 − fee 2).
  assert.equal(await ledgerSum(b.user.id, 'buyer'), 98);
  assert.equal(await ledgerSum(s.user.id, 'seller'), -18);
});

test('refund rules: decline refunds REJECT_REFUND, buyer cancel refunds CANCEL_REFUND and releases stock', async () => {
  const s = await signUp({ role: 'seller' });
  const b = await signUp();
  const p = await liveListing(s, { qty: 4 });
  await setWallet(b.user.id, 'buyer', 50);
  await setWallet(s.user.id, 'seller', 100);

  const d1 = (await api().post('/v1/deals').set(auth(b.token)).send({ productId: p.id, qty: 1 }).expect(201)).body.data;
  await api().post(`/v1/deals/${d1.id}/reject`).set(auth(s.token)).expect(200);
  assert.equal((await balances(b.user.id)).buyerWallet, 50, 'full fee back on decline');

  const d2 = (await api().post('/v1/deals').set(auth(b.token)).send({ productId: p.id, qty: 4 }).expect(201)).body.data;
  await api().post(`/v1/deals/${d2.id}/accept`).set(auth(s.token)).expect(200);
  assert.equal((await db('products').where({ id: p.id }).first()).status, 'soldout');
  await api().post(`/v1/deals/${d2.id}/cancel`).set(auth(b.token)).expect(200);
  const prod = await db('products').where({ id: p.id }).first();
  assert.equal(prod.qty, 4);
  assert.equal(prod.status, 'live');
  assert.equal((await balances(b.user.id)).buyerWallet, 49, '₹1 of the ₹2 fee retained');
  await api().post(`/v1/deals/${d2.id}/cancel`).set(auth(b.token)).expect(409);
});

test('concurrency: two buyers race for the last unit — exactly one acceptance wins', async () => {
  const s = await signUp({ role: 'seller' });
  const p = await liveListing(s, { qty: 1 });
  await setWallet(s.user.id, 'seller', 100);
  const [b1, b2] = await Promise.all([signUp(), signUp()]);
  await Promise.all([setWallet(b1.user.id, 'buyer', 50), setWallet(b2.user.id, 'buyer', 50)]);
  const d1 = (await api().post('/v1/deals').set(auth(b1.token)).send({ productId: p.id, qty: 1 }).expect(201)).body.data;
  const d2 = (await api().post('/v1/deals').set(auth(b2.token)).send({ productId: p.id, qty: 1 }).expect(201)).body.data;
  const res = await Promise.all([d1, d2].map(d => api().post(`/v1/deals/${d.id}/accept`).set(auth(s.token))));
  assert.deepEqual(res.map(r => r.status).sort(), [200, 409]);
  const prod = await db('products').where({ id: p.id }).first();
  assert.equal(prod.qty, 0);
  assert.equal(prod.status, 'soldout');
});

test('concurrency: double-tapping "send request" cannot overdraw the wallet', async () => {
  const s = await signUp({ role: 'seller' });
  const p1 = await liveListing(s, { name: 'Lemon' });
  const p2 = await liveListing(s, { name: 'Mint' });
  const b = await signUp();
  await setWallet(b.user.id, 'buyer', 13); // enough for one fee (13 − 2 ≥ 10), not two
  const res = await Promise.all([p1, p2].map(p => api().post('/v1/deals').set(auth(b.token)).send({ productId: p.id, qty: 1 })));
  assert.deepEqual(res.map(r => r.status).sort(), [201, 409]);
  assert.equal((await balances(b.user.id)).buyerWallet, 11);
});

test('cart checkout creates one deal per item and reports failures', async () => {
  const s = await signUp({ role: 'seller' });
  const p = await liveListing(s, { qty: 2 });
  const b = await signUp();
  await setWallet(b.user.id, 'buyer', 100);
  await api().put('/v1/cart').set(auth(b.token)).send({ items: [{ productId: p.id, qty: 1 }] }).expect(200);
  const r = (await api().post('/v1/deals').set(auth(b.token)).send({ items: [{ productId: p.id, qty: 1 }, { productId: p.id, qty: 9 }] }).expect(201)).body;
  assert.equal(r.data.length, 1);
  assert.equal(r.meta.failed.length, 1);
});

test('top-up confirm is idempotent (client confirm retried)', async () => {
  const b = await signUp();
  const order = (await api().post('/v1/wallet/topups').set(auth(b.token)).send({ wallet: 'buyer', amount: 75 }).expect(201)).body.data;
  const [c1, c2] = await Promise.all([1, 2].map(() => api().post(`/v1/wallet/topups/${order.id}/confirm`).set(auth(b.token)).send({})));
  assert.deepEqual([c1.status, c2.status], [200, 200]);
  assert.equal((await balances(b.user.id)).buyerWallet, 75, 'credited exactly once');
});

test('uploads accept real images only', async () => {
  const s = await signUp({ role: 'seller' });
  const ok = await api().post('/v1/uploads').set(auth(s.token)).set('Content-Type', 'image/png').send(PNG).expect(201);
  assert.equal(ok.body.data.contentType, 'image/png');
  await api().post('/v1/uploads').set(auth(s.token)).set('Content-Type', 'image/png').send(Buffer.from('<script>alert(1)</script>')).expect(422);
  await api().get(`/files/${ok.body.data.key}`).expect(200);
});

test('community + crops + bootstrap', async () => {
  const u = await signUp();
  await api().post('/v1/community/posts').send({ text: 'guest post' }).expect(401);
  const post = (await api().post('/v1/community/posts').set(auth(u.token)).send({ text: 'Neem oil works!' }).expect(201)).body.data;
  const liked = (await api().post(`/v1/community/posts/${post.id}/like`).set(auth(u.token)).expect(200)).body.data;
  assert.deepEqual([liked.likes, liked.liked], [1, true]);
  const unliked = (await api().post(`/v1/community/posts/${post.id}/like`).set(auth(u.token)).expect(200)).body.data;
  assert.deepEqual([unliked.likes, unliked.liked], [0, false]);
  await api().post('/v1/crops').set(auth(u.token)).send({ name: 'Okra' }).expect(201);
  const boot = (await api().get('/v1/bootstrap').set(auth(u.token)).expect(200)).body.data;
  assert.equal(boot.me.id, u.user.id);
  assert.equal(boot.crops[0].name, 'Okra');
  assert.ok(boot.posts.some(p => p.id === post.id));
  assert.ok(boot.users.every(x => x.id === u.user.id || x.mobile === undefined), 'other people never expose mobile numbers');
});

test('seller commission reserve prevents accepting deals without enough wallet cover', async () => {
  const s = await signUp({ role: 'seller' });
  const b1 = await signUp({ name: 'Buyer One' });
  const b2 = await signUp({ name: 'Buyer Two' });
  const p = await liveListing(s, { price: 100, qty: 10 });
  await setWallet(b1.user.id, 'buyer', 100);
  await setWallet(b2.user.id, 'buyer', 100);
  await setWallet(s.user.id, 'seller', 30); // ₹30 covers one ₹200 deal (15% = ₹30), not two

  const d1 = (await api().post('/v1/deals').set(auth(b1.token)).send({ productId: p.id, qty: 2 }).expect(201)).body.data;
  const d2 = (await api().post('/v1/deals').set(auth(b2.token)).send({ productId: p.id, qty: 2 }).expect(201)).body.data;
  await api().post(`/v1/deals/${d1.id}/accept`).set(auth(s.token)).expect(200);
  const blocked = await api().post(`/v1/deals/${d2.id}/accept`).set(auth(s.token)).expect(409);
  assert.equal(blocked.body.error.code, 'SELLER_WALLET_LOW');
});

test('cart checkout assigns orderGroupId per seller and supports group accept', async () => {
  const s = await signUp({ role: 'seller' });
  const b = await signUp({ name: 'Group Buyer' });
  const p1 = await liveListing(s, { name: 'Tomato', price: 40, qty: 5 });
  const p2 = await liveListing(s, { name: 'Mint', price: 20, qty: 5 });
  await setWallet(b.user.id, 'buyer', 100);
  await setWallet(s.user.id, 'seller', 100);

  const res = (await api().post('/v1/deals').set(auth(b.token)).send({
    items: [{ productId: p1.id, qty: 1 }, { productId: p2.id, qty: 2 }]
  }).expect(201)).body;
  assert.equal(res.data.length, 2);
  assert.ok(res.data[0].orderGroupId);
  assert.equal(res.data[0].orderGroupId, res.data[1].orderGroupId);

  const accepted = (await api().post(`/v1/deals/group/${res.data[0].orderGroupId}/accept`).set(auth(s.token)).expect(200)).body.data;
  assert.equal(accepted.length, 2);
  assert.ok(accepted.every(d => d.status === 'accepted'));
});

test('notifications: user can mark read, clear read-only, delete single, and clear all', async () => {
  const u1 = await signUp({ name: 'Notif Owner' });
  const u2 = await signUp({ name: 'Notif Stranger' });
  await api().post('/v1/me/roles').set(auth(u1.token)).send({ role: 'seller', supply: [{ name: 'Okra', qty: 2 }] }).expect(200);
  await api().post('/v1/tickets').set(auth(u1.token)).send({ reason: 'General question', details: 'Check inbox' }).expect(201);

  const list1 = (await api().get('/v1/notifications').set(auth(u1.token)).expect(200)).body.data;
  assert.ok(list1.length >= 3);
  await api().delete(`/v1/notifications/${list1[0].id}`).set(auth(u2.token)).expect(404);

  await api().post('/v1/notifications/read').set(auth(u1.token)).send({ ids: [list1[0].id] }).expect(200);
  const clearedRead = (await api().delete('/v1/notifications?readOnly=true').set(auth(u1.token)).expect(200)).body.data;
  assert.equal(clearedRead.deleted, 1);

  await api().delete(`/v1/notifications/${list1[1].id}`).set(auth(u1.token)).expect(204);
  const clearedAll = (await api().delete('/v1/notifications').set(auth(u1.token)).expect(200)).body.data;
  assert.ok(clearedAll.deleted >= 1);

  const final = (await api().get('/v1/notifications').set(auth(u1.token)).expect(200)).body.data;
  assert.equal(final.length, 0);
});
