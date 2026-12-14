import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, api, resetDb, signUp, auth, liveListing, setWallet, balances, PNG_DATA_URL } from './helpers.js';
import { pickupCode } from '../src/modules/deals/pickup.js';

before(resetDb);
after(() => db.destroy());

const listing = { name: 'Onion', category: 'Vegetables', images: [PNG_DATA_URL], price: 40, qty: 5, slots: ['morning'], pesticideFree: true, methods: [] };

test('photo review: new listings and new photos wait for staff; price-only edits do not', async () => {
  const s = await signUp({ role: 'seller' });
  const first = await liveListing(s);                                   // grower is verified from here on
  await db('users').where({ id: s.user.id }).update({ verification: 'verified' });
  const second = (await api().post('/v1/me/products').set(auth(s.token)).send(listing).expect(201)).body.data;
  assert.equal(second.status, 'pending');
  await api().get('/v1/me/products').set(auth(s.token)).expect(200);    // nothing approves it by itself
  assert.equal((await db('products').where({ id: second.id }).first()).status, 'pending');
  assert.equal((await db('users').where({ id: s.user.id }).first()).verification, 'verified', 'badge is kept');

  const samePhotos = { ...listing, name: first.name, images: first.images };
  const edited = (await api().put(`/v1/me/products/${first.id}`).set(auth(s.token)).send(samePhotos).expect(200)).body.data;
  assert.equal(edited.status, 'live');
  const swapped = (await api().put(`/v1/me/products/${first.id}`).set(auth(s.token)).send({ ...samePhotos, images: [PNG_DATA_URL] }).expect(200)).body.data;
  assert.equal(swapped.status, 'pending');
});

test('pickup code: only the buyer sees it, and only the right code completes the sale', async () => {
  const s = await signUp({ role: 'seller' });
  const b = await signUp();
  const p = await liveListing(s, { price: 60, qty: 5 });
  await setWallet(b.user.id, 'buyer', 50);
  await setWallet(s.user.id, 'seller', 100);
  const d = (await api().post('/v1/deals').set(auth(b.token)).send({ productId: p.id, qty: 1 }).expect(201)).body.data;
  assert.equal(d.pickupCode, undefined, 'no code before the grower accepts');
  const accepted = (await api().post(`/v1/deals/${d.id}/accept`).set(auth(s.token)).expect(200)).body.data;
  assert.equal(accepted.pickupCode, undefined, 'the grower never receives it');

  const mine = (await api().get(`/v1/deals/${d.id}`).set(auth(b.token)).expect(200)).body.data;
  assert.equal(mine.pickupCode, pickupCode(d.id));
  assert.match(mine.pickupCode, /^\d{4}$/);
  const boot = (await api().get('/v1/bootstrap').set(auth(s.token)).expect(200)).body.data;
  assert.equal(boot.deals.find(x => x.id === d.id).pickupCode, undefined);

  const wrong = String((Number(mine.pickupCode) + 1) % 10000).padStart(4, '0');
  const bad = await api().post(`/v1/deals/${d.id}/handover`).set(auth(s.token)).send({ code: wrong }).expect(409);
  assert.equal(bad.body.error.code, 'WRONG_CODE');
  await api().post(`/v1/deals/${d.id}/handover`).set(auth(b.token)).send({ code: mine.pickupCode }).expect(403);
  const done = (await api().post(`/v1/deals/${d.id}/handover`).set(auth(s.token)).send({ code: mine.pickupCode }).expect(200)).body.data;
  assert.equal(done.status, 'received');
  assert.equal((await balances(s.user.id)).sellerWallet, 91);
  await api().post(`/v1/deals/${d.id}/handover`).set(auth(s.token)).send({ code: mine.pickupCode }).expect(409);
});

test('location: a searched place is kept with its coordinates; places outside Chennai are refused', async () => {
  const u = await signUp();
  const moved = (await api().patch('/v1/me').set(auth(u.token)).send({ area: 'Sholinganallur', lat: 12.9, lng: 80.2279 }).expect(200)).body.data;
  assert.deepEqual([moved.area, moved.lat, moved.lng], ['Sholinganallur', 12.9, 80.2279]);
  await api().patch('/v1/me').set(auth(u.token)).send({ area: 'Bengaluru', lat: 12.97, lng: 77.59 }).expect(422);
  await api().patch('/v1/me').set(auth(u.token)).send({ area: 'Nowhere' }).expect(422);
  const back = (await api().patch('/v1/me').set(auth(u.token)).send({ area: 'Adyar' }).expect(200)).body.data;
  assert.equal(back.lat, 13.0012);
});
