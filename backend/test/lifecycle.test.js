/* The whole marketplace, end to end, as the two apps drive it — and what staff see at every step.
   New grower + new buyer sign up → listing → staff verification → wallets → order → accept →
   chat → received (commission) → star rating & review → complaint → staff reply ↔ customer reply →
   resolution with goodwill refund. Plus decline/cancel refunds and rating guards. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, api, resetDb, signUp, auth, createAdmin, PNG_DATA_URL, app, balances, approveListing } from './helpers.js';

const { startRealtime, stopRealtime } = await import('../src/realtime/index.js');

let server, base, staff;
before(async () => {
  await resetDb();
  startRealtime();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
  staff = await createAdmin('super_admin');
});
after(async () => { await stopRealtime(); server?.close(); });

const snapshot = async () => (await api().get('/v1/admin/snapshot').set(auth(staff.token)).expect(200)).body.data;
const until = async (fn, ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await new Promise(r => setTimeout(r, 50)); } return false; };

/** Staff live feed: collect change topics. */
async function staffFeed() {
  const ticket = (await api().post('/v1/admin/events/ticket').set(auth(staff.token)).expect(200)).body.data.ticket;
  const topics = new Set(), ac = new AbortController();
  const res = await fetch(`${base}/v1/admin/events?ticket=${ticket}`, { signal: ac.signal });
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '';
  (async () => { try { for (;;) { const { value, done } = await reader.read(); if (done) return; buf += dec.decode(value, { stream: true });
    let i; while ((i = buf.indexOf('\n\n')) >= 0) { const c = buf.slice(0, i); buf = buf.slice(i + 2); const d = /event: change\ndata: (.*)/.exec(c)?.[1]; if (d) JSON.parse(d).topics.forEach(t => topics.add(t)); } } } catch { /* closed */ } })();
  return { saw: t => until(() => topics.has(t)), reset: () => topics.clear(), close: () => ac.abort() };
}

test('marketplace lifecycle: sign-up → order → feedback → support, visible to staff in real time', async () => {
  const feed = await staffFeed();

  /* 1. New grower signs up → stored, visible to staff immediately */
  const seller = await signUp({ role: 'seller', name: 'Kavitha Grower', area: 'Adyar', supply: [{ name: 'Tomato', qty: 10, unit: 'kg' }] });
  assert.ok(await feed.saw('users'), 'staff feed: new user');
  let snap = await snapshot();
  const sRow = snap.users.find(u => u.id === seller.user.id);
  assert.ok(sRow, 'staff see the new grower');
  assert.deepEqual([sRow.roles.seller, sRow.roles.buyer, sRow.mobile, sRow.area], [true, false, seller.mobile, 'Adyar']);

  /* 2. New buyer signs up */
  const buyer = await signUp({ role: 'buyer', name: 'Ravi Buyer', area: 'Guindy' });
  snap = await snapshot();
  assert.ok(snap.users.some(u => u.id === buyer.user.id && u.roles.buyer), 'staff see the new buyer');

  /* 3. Grower lists Tomato (unverified → waits for photo check) → staff verification queue */
  feed.reset();
  const listing = (await api().post('/v1/me/products').set(auth(seller.token)).send({
    name: 'Tomato', category: 'Vegetables', unit: 'kg', catalogSlug: 'tomato', images: [PNG_DATA_URL],
    price: 60, qty: 5, slots: ['morning', 'evening'], desc: 'Country tomatoes', pesticideFree: true, methods: ['Compost'], harvestDate: Date.now()
  }).expect(201)).body.data;
  assert.equal(listing.status, 'pending', 'first listing of a new grower waits for verification');
  assert.ok(await feed.saw('products'), 'staff feed: new listing');
  snap = await snapshot();
  assert.equal(snap.products.find(p => p.id === listing.id)?.status, 'pending', 'staff see it in the verification queue');
  // Buyers don't see unverified produce.
  assert.ok(!(await api().get('/v1/bootstrap').set(auth(buyer.token)).expect(200)).body.data.products.some(p => p.id === listing.id));

  /* 4. Staff approve → live for buyers; the grower is told it's live (price was given up-front) */
  const approved = (await api().post(`/v1/admin/products/${listing.id}/approve`).set(auth(staff.token))
    .send({ checks: { clear: true, actual: true, homegrown: true, original: true } }).expect(200)).body.data;
  assert.equal(approved.status, 'live');
  const sellerNote = await db('notifications').where({ userId: seller.user.id, title: 'Verified Grower!' }).first();
  assert.match(sellerNote.body, /is live/, 'approval message matches what happened (already priced → live)');
  const buyerView = (await api().get('/v1/bootstrap').set(auth(buyer.token)).expect(200)).body.data.products.find(p => p.id === listing.id);
  assert.ok(buyerView, 'buyers now see the listing');
  assert.match(buyerView.gallery[0], /\/files\/products\//, "buyers see the grower's own photo");

  /* 5. Wallets (demo payments): buyer needs ₹10+, grower ₹20+ to accept orders */
  await api().post('/v1/wallet/topup').set(auth(buyer.token)).send({ wallet: 'buyer', amount: 50 }).expect(200);
  await api().post('/v1/wallet/topup').set(auth(seller.token)).send({ wallet: 'seller', amount: 100 }).expect(200);

  /* 6. Buyer orders 2 kg → ₹2 deal fee, staff see the order, grower is notified */
  feed.reset();
  const [deal] = (await api().post('/v1/deals').set(auth(buyer.token)).send({ items: [{ productId: listing.id, qty: 2 }] }).expect(201)).body.data;
  assert.equal(deal.status, 'pending');
  assert.equal(deal.amount, 120);
  assert.ok(await feed.saw('deals'), 'staff feed: new order');
  snap = await snapshot();
  assert.equal(snap.deals.find(d => d.id === deal.id)?.status, 'pending', 'staff see the order');
  assert.equal((await balances(buyer.user.id)).buyerWallet, 48, 'deal fee charged');
  assert.ok(await db('notifications').where({ userId: seller.user.id }).where('title', 'ilike', '%request%').first(), 'grower notified of the request');

  /* 7. Grower accepts → stock reserved */
  await api().post(`/v1/deals/${deal.id}/accept`).set(auth(seller.token)).expect(200);
  assert.equal((await db('products').where({ id: listing.id }).first()).qty, 3);
  // Only the grower can accept; the buyer can't.
  await api().post(`/v1/deals/${deal.id}/accept`).set(auth(buyer.token)).expect(r => assert.ok(r.status >= 400));

  /* 8. Chat both ways; a stranger can't read it */
  await api().post(`/v1/deals/${deal.id}/messages`).set(auth(buyer.token)).send({ text: 'Can I pick up at 7 am?' }).expect(201);
  await api().post(`/v1/deals/${deal.id}/messages`).set(auth(seller.token)).send({ text: 'Yes, see you then.' }).expect(201);
  const stranger = await signUp();
  await api().get(`/v1/deals/${deal.id}`).set(auth(stranger.token)).expect(404);
  snap = await snapshot();
  assert.equal(snap.deals.find(d => d.id === deal.id).messages.length, 2, 'staff see the conversation');

  /* 9. Rating is only possible after pickup */
  await api().post(`/v1/deals/${deal.id}/rate`).set(auth(buyer.token)).send({ stars: 5 }).expect(r => assert.ok(r.status >= 400, 'cannot rate before received'));

  /* 10. Buyer marks received → 15 % commission from the grower */
  await api().post(`/v1/deals/${deal.id}/receive`).set(auth(buyer.token)).expect(200);
  assert.equal((await balances(seller.user.id)).sellerWallet, 100 - 18, 'commission 15% of ₹120');

  /* 11. Star rating + review → grower rating, product reviews, staff review queue */
  feed.reset();
  await api().post(`/v1/deals/${deal.id}/rate`).set(auth(stranger.token)).send({ stars: 1 }).expect(r => assert.ok(r.status >= 400, 'a stranger cannot rate'));
  await api().post(`/v1/deals/${deal.id}/rate`).set(auth(seller.token)).send({ stars: 5 }).expect(r => assert.ok(r.status >= 400, 'the grower cannot rate themself'));
  await api().post(`/v1/deals/${deal.id}/rate`).set(auth(buyer.token)).send({ stars: 4, review: 'Fresh and juicy, slightly small.' }).expect(200);
  await api().post(`/v1/deals/${deal.id}/rate`).set(auth(buyer.token)).send({ stars: 5 }).expect(r => assert.ok(r.status >= 400, 'only one rating per order'));
  const s2 = await db('users').where({ id: seller.user.id }).first();
  assert.deepEqual([s2.rating, s2.ratingCount], [4, 1], 'grower rating updated');
  assert.ok(await feed.saw('deals'), 'staff feed: new review');
  snap = await snapshot();
  const rated = snap.deals.find(d => d.id === deal.id);
  assert.deepEqual([rated.rated, rated.review], [4, 'Fresh and juicy, slightly small.'], 'staff see stars + review');
  const reviews = (await api().get('/v1/admin/reviews').set(auth(staff.token)).expect(200)).body.data;
  assert.ok(JSON.stringify(reviews).includes('Fresh and juicy'), 'review is in the moderation queue');
  const publicDeal = (await api().get('/v1/bootstrap').set(auth(seller.token)).expect(200)).body.data.deals.find(d => d.id === deal.id);
  assert.equal(publicDeal.rated, 4, 'the grower sees the feedback');

  /* 12. Complaint → staff inbox → reply ↔ customer reply → resolved with goodwill refund */
  feed.reset();
  const ticket = (await api().post('/v1/tickets').set(auth(buyer.token)).send({ type: 'deal', reason: 'Quality issue', details: 'Two tomatoes were bruised.', dealId: deal.id }).expect(201)).body.data;
  assert.equal(ticket.status, 'open');
  assert.ok(await feed.saw('tickets'), 'staff feed: new complaint');
  snap = await snapshot();
  assert.ok(snap.reports.some(r => r.id === ticket.id && r.dealId === deal.id), 'staff see the complaint linked to the order');
  // Complaints about someone else's order are refused.
  await api().post('/v1/tickets').set(auth(stranger.token)).send({ type: 'deal', reason: 'Quality issue', dealId: deal.id }).expect(404);

  await api().post(`/v1/admin/tickets/${ticket.id}/reply`).set(auth(staff.token)).send({ text: 'Sorry! Could you share a photo?', waitForUser: true }).expect(204);
  await api().post(`/v1/admin/tickets/${ticket.id}/notes`).set(auth(staff.token)).send({ text: 'Internal: seller has good history' }).expect(204);
  let mine = (await api().get('/v1/tickets').set(auth(buyer.token)).expect(200)).body.data.find(t => t.id === ticket.id);
  assert.equal(mine.status, 'waiting');
  assert.deepEqual(mine.notes.map(n => n.kind), ['reply'], 'customer sees staff replies, never internal notes');
  assert.ok((await api().get('/v1/bootstrap').set(auth(buyer.token))).body.data.tickets?.some(t => t.id === ticket.id), 'tickets come with the app data (live updates)');

  // Customer answers → back in the staff queue
  await api().post(`/v1/tickets/${ticket.id}/messages`).set(auth(buyer.token)).send({ text: 'Photo: both had soft spots on top.' }).expect(200);
  snap = await snapshot();
  const staffView = snap.reports.find(r => r.id === ticket.id);
  assert.equal(staffView.status, 'in_progress', 'a customer reply puts the ticket back in progress');
  assert.equal(staffView.notes[0].kind, 'customer');
  await api().post(`/v1/tickets/${ticket.id}/messages`).set(auth(stranger.token)).send({ text: 'hijack attempt' }).expect(404);

  await api().post(`/v1/admin/tickets/${ticket.id}/resolve`).set(auth(staff.token)).send({ note: 'Refunded the bruised ones. Thanks for reporting!', refund: 5 }).expect(204);
  mine = (await api().get('/v1/tickets').set(auth(buyer.token)).expect(200)).body.data.find(t => t.id === ticket.id);
  assert.deepEqual([mine.status, mine.refund, mine.resolution], ['resolved', 5, 'Refunded the bruised ones. Thanks for reporting!']);
  assert.equal((await balances(buyer.user.id)).buyerWallet, 53, 'goodwill refund credited');
  assert.ok(await db('notifications').where({ userId: buyer.user.id, title: 'Your report was resolved' }).first());

  // Still unhappy → replying re-opens a resolved ticket
  await api().post(`/v1/tickets/${ticket.id}/messages`).set(auth(buyer.token)).send({ text: 'Actually one more was bad.' }).expect(200);
  assert.equal((await db('tickets').where({ id: ticket.id }).first()).status, 'open', 'reopened');

  /* 13. General feedback / app question (no order) */
  const fb = (await api().post('/v1/tickets').set(auth(seller.token)).send({ type: 'other', reason: 'App feedback', details: 'Please add a Tamil language option.' }).expect(201)).body.data;
  assert.equal(fb.role, 'seller');

  feed.close();
});

test('declined and cancelled orders refund the buyer and release stock', async () => {
  const seller = await signUp({ role: 'seller' });
  await db('users').where({ id: seller.user.id }).update({ verification: 'verified', sellerWallet: 100 });
  const p = (await api().post('/v1/me/products').set(auth(seller.token)).send({
    name: 'Brinjal', category: 'Vegetables', images: [PNG_DATA_URL], price: 50, qty: 4, slots: ['morning'], pesticideFree: true, methods: []
  }).expect(201)).body.data;
  assert.equal(p.status, 'pending', 'every new listing waits for review');
  await approveListing(p.id);
  const buyer = await signUp();
  await api().post('/v1/wallet/topup').set(auth(buyer.token)).send({ wallet: 'buyer', amount: 20 }).expect(200);

  const order = async () => (await api().post('/v1/deals').set(auth(buyer.token)).send({ items: [{ productId: p.id, qty: 1 }] }).expect(201)).body.data[0];
  const d1 = await order();
  await api().post(`/v1/deals/${d1.id}/reject`).set(auth(seller.token)).expect(200);
  assert.equal((await balances(buyer.user.id)).buyerWallet, 20, 'declined: full ₹2 refund');

  const d2 = await order();
  await api().post(`/v1/deals/${d2.id}/accept`).set(auth(seller.token)).expect(200);
  assert.equal((await db('products').where({ id: p.id }).first()).qty, 3);
  await api().post(`/v1/deals/${d2.id}/cancel`).set(auth(buyer.token)).expect(200);
  assert.equal((await db('products').where({ id: p.id }).first()).qty, 4, 'stock released');
  assert.equal((await balances(buyer.user.id)).buyerWallet, 19, 'buyer cancel: ₹1 back');
});

test('a suspended customer sees why and can still appeal through support', async () => {
  const staff2 = await createAdmin('super_admin');
  const u = await signUp();
  await api().post(`/v1/admin/users/${u.user.id}/suspend`).set(auth(staff2.token)).send({ reason: 'Fake or misleading listings', note: 'test' }).expect(200);
  const boot = (await api().get('/v1/bootstrap').set(auth(u.token)).expect(200)).body.data;
  assert.equal(boot.me, null, 'no account data while suspended');
  assert.match(boot.suspended.reason, /Fake or misleading listings/);
  await api().post('/v1/deals').set(auth(u.token)).send({ items: [{ productId: 'p_x', qty: 1 }] }).expect(403);
  const t = (await api().post('/v1/tickets').set(auth(u.token)).send({ type: 'account', reason: 'Account suspended', details: 'Please review, it was a mistake.' }).expect(201)).body.data;
  assert.ok((await api().get('/v1/bootstrap').set(auth(u.token))).body.data.tickets.some(x => x.id === t.id), 'appeal visible to them');
  await api().post(`/v1/admin/users/${u.user.id}/reinstate`).set(auth(staff2.token)).send({}).expect(204);
  const after = (await api().get('/v1/bootstrap').set(auth(u.token)).expect(200)).body.data;
  assert.ok(after.me && !after.suspended, 'reinstated: back to normal');
});
