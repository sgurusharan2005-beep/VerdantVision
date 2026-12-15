import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, api, resetDb, signUp, auth, liveListing, setWallet, balances } from './helpers.js';

before(resetDb);
after(() => db.destroy());

/* A two-item order from one grower is one order to the people in it. */
async function order() {
  const s = await signUp({ role: 'seller', name: 'Grower' });
  const b = await signUp({ name: 'Buyer' });
  const onion = await liveListing(s, { name: 'Onion', price: 50 });
  const carrot = await liveListing(s, { name: 'Carrot', price: 55 });
  await setWallet(b.user.id, 'buyer', 50);
  await setWallet(s.user.id, 'seller', 100);
  const items = [{ productId: onion.id, qty: 1 }, { productId: carrot.id, qty: 1 }];
  await api().put('/v1/cart').set(auth(b.token)).send({ items }).expect(200);
  await db('notifications').del();
  const deals = (await api().post('/v1/deals').set(auth(b.token)).send({ items }).expect(201)).body.data;
  return { s, b, deals, group: deals[0].orderGroupId };
}
/* Titles each side received since the last call. */
async function notices({ s, b }) {
  const rows = await db('notifications').whereIn('userId', [s.user.id, b.user.id]);
  await db('notifications').del();
  const of = u => rows.filter(n => n.userId === u.user.id).map(n => n.title).sort();
  return { seller: of(s), buyer: of(b), rows };
}
const statuses = async deals => (await db('deals').whereIn('id', deals.map(d => d.id))).map(d => d.status);

test('checkout: one notice each, and the sent items leave the basket', async () => {
  const o = await order();
  const n = await notices(o);
  assert.deepEqual(n.seller, ['New deal request']);
  assert.deepEqual(n.buyer, ['Deal request sent']);
  assert.match(n.rows.find(x => x.userId === o.s.user.id).body, /2 items \(Onion, Carrot\).*₹105/);
  assert.deepEqual((await db('carts').where({ userId: o.b.user.id }).first()).items, []);
});

test('checkout: an item that could not be sent stays in the basket', async () => {
  const s = await signUp({ role: 'seller' });
  const b = await signUp();
  const ok = await liveListing(s, { name: 'Beans' });
  const short = await liveListing(s, { name: 'Radish', qty: 1 });
  await setWallet(b.user.id, 'buyer', 50);
  const items = [{ productId: ok.id, qty: 1 }, { productId: short.id, qty: 3 }];
  await api().put('/v1/cart').set(auth(b.token)).send({ items }).expect(200);
  await api().post('/v1/deals').set(auth(b.token)).send({ items }).expect(201);
  assert.deepEqual((await db('carts').where({ userId: b.user.id }).first()).items, [items[1]]);
});

test('accept and pickup code cover the whole order with one notice each', async () => {
  const o = await order();
  await notices(o);
  await api().post(`/v1/deals/group/${o.group}/accept`).set(auth(o.s.token)).expect(200);
  let n = await notices(o);
  assert.deepEqual([n.seller, n.buyer], [['You accepted a deal'], ['Deal accepted']]);

  const code = (await api().get(`/v1/deals/${o.deals[0].id}`).set(auth(o.b.token)).expect(200)).body.data.pickupCode;
  const wrong = String((Number(code) + 1) % 10000).padStart(4, '0');
  await api().post(`/v1/deals/group/${o.group}/handover`).set(auth(o.s.token)).send({ code: wrong }).expect(409);
  assert.deepEqual(await statuses(o.deals), ['accepted', 'accepted']);
  await api().post(`/v1/deals/group/${o.group}/handover`).set(auth(o.b.token)).send({ code }).expect(404);

  await api().post(`/v1/deals/group/${o.group}/handover`).set(auth(o.s.token)).send({ code }).expect(200);
  assert.deepEqual(await statuses(o.deals), ['received', 'received']);
  assert.equal((await balances(o.s.user.id)).sellerWallet, 84.25);
  n = await notices(o);
  assert.deepEqual([n.seller, n.buyer], [['Sale completed'], ['Handover confirmed']]);
  assert.match(n.rows.find(x => x.userId === o.s.user.id).body, /₹15\.75/);
});

test('the buyer can confirm a whole order; a low wallet is warned about once', async () => {
  const o = await order();
  await api().post(`/v1/deals/group/${o.group}/accept`).set(auth(o.s.token)).expect(200);
  await setWallet(o.s.user.id, 'seller', 25);
  await notices(o);
  await api().post(`/v1/deals/group/${o.group}/receive`).set(auth(o.s.token)).expect(404);
  await api().post(`/v1/deals/group/${o.group}/receive`).set(auth(o.b.token)).expect(200);
  const n = await notices(o);
  assert.deepEqual([n.seller, n.buyer], [['Sale completed', 'Seller wallet low'], ['Marked as received']]);
});

test('declining an order sends the buyer one notice with the total refund', async () => {
  const o = await order();
  await notices(o);
  await api().post(`/v1/deals/group/${o.group}/reject`).set(auth(o.s.token)).expect(200);
  const n = await notices(o);
  assert.deepEqual(n.buyer, ['Deal declined']);
  assert.match(n.rows[0].body, /₹4 deal fee refunded/);
});

test('the buyer cancels a whole order: every item, stock returned, one notice each', async () => {
  const o = await order();
  await api().post(`/v1/deals/group/${o.group}/accept`).set(auth(o.s.token)).expect(200);
  await notices(o);
  await api().post(`/v1/deals/group/${o.group}/cancel`).set(auth(o.b.token)).expect(200);
  assert.deepEqual(await statuses(o.deals), ['cancelled', 'cancelled']);
  assert.equal((await balances(o.b.user.id)).buyerWallet, 48);   // 50 - ₹4 fees + ₹1 back per item
  const stock = await db('products').whereIn('id', o.deals.map(d => d.productId));
  assert.deepEqual(stock.map(p => Number(p.qty)), [5, 5]);
  const n = await notices(o);
  assert.deepEqual([n.seller, n.buyer], [['Deal cancelled by buyer'], ['Deal cancelled']]);
  assert.match(n.rows.find(x => x.userId === o.b.user.id).body, /₹2 refunded\. ₹2 is retained/);
  await api().post(`/v1/deals/group/${o.group}/cancel`).set(auth(o.b.token)).expect(404);
});

test('the grower cancels a whole order; a stranger cannot', async () => {
  const o = await order();
  const stranger = await signUp();
  await notices(o);
  await api().post(`/v1/deals/group/${o.group}/cancel`).set(auth(stranger.token)).expect(404);
  assert.deepEqual(await statuses(o.deals), ['pending', 'pending']);
  await api().post(`/v1/deals/group/${o.group}/cancel`).set(auth(o.s.token)).expect(200);
  assert.deepEqual(await statuses(o.deals), ['cancelled', 'cancelled']);
  assert.equal((await balances(o.b.user.id)).buyerWallet, 50);
  const n = await notices(o);
  assert.deepEqual([n.seller, n.buyer], [[], ['Grower cancelled the deal']]);
  assert.match(n.rows[0].body, /₹4 deal fee refunded/);
});

test('group accept is atomic: failure on item 2 rolls back item 1 stock and notifications', async () => {
  const o = await order();
  await notices(o);
  const firstProdId = o.deals[0].productId;
  const secondProdId = o.deals[1].productId;
  const firstBefore = (await db('products').where({ id: firstProdId }).first('qty')).qty;
  await db('products').where({ id: secondProdId }).update({ qty: 0 });

  const res = await api().post(`/v1/deals/group/${o.group}/accept`).set(auth(o.s.token)).expect(409);
  assert.equal(res.body.error.code, 'OUT_OF_STOCK');

  assert.deepEqual(await statuses(o.deals), ['pending', 'pending']);
  assert.equal((await db('products').where({ id: firstProdId }).first('qty')).qty, firstBefore);
  const n = await notices(o);
  assert.deepEqual([n.seller, n.buyer], [[], []]);
});

test('group cancel is atomic: failure on item 2 rolls back item 1 refund and notifications', async () => {
  const o = await order();
  await notices(o);
  await db('deals').where({ id: o.deals[1].id }).update({ createdAt: new Date(Date.now() - 48 * 3600e3) });

  const res = await api().post(`/v1/deals/group/${o.group}/cancel`).set(auth(o.b.token)).expect(409);
  assert.equal(res.body.error.code, 'WINDOW_CLOSED');

  assert.deepEqual(await statuses(o.deals), ['pending', 'pending']);
  assert.equal((await balances(o.b.user.id)).buyerWallet, 46);
  const n = await notices(o);
  assert.deepEqual([n.seller, n.buyer], [[], []]);
});
