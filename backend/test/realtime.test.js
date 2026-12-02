/* Catalogue photos, real-time change feed (Postgres trigger → LISTEN → SSE) and Web Push subscriptions. */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { db, api, resetDb, signUp, auth, createAdmin, liveListing, PNG_DATA_URL, app } from './helpers.js';

const { startRealtime, stopRealtime } = await import('../src/realtime/index.js');
const { resolveCatalogSlug } = await import('../src/domain/catalog.js');

let server, base;
before(async () => {
  await resetDb();
  startRealtime();
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await stopRealtime(); server?.close(); });

/** Open an SSE stream and collect its events. */
function openStream(path) {
  const events = [], ac = new AbortController();
  const opened = fetch(base + path, { signal: ac.signal }).then(async res => {
    if (res.status !== 200) { events.push({ event: 'http', data: res.status }); return; }
    const reader = res.body.getReader(), dec = new TextDecoder(); let buf = '';
    (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read(); if (done) return;
          buf += dec.decode(value, { stream: true });
          let i; while ((i = buf.indexOf('\n\n')) >= 0) {
            const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
            const ev = /event: (.*)/.exec(chunk)?.[1], data = /data: (.*)/.exec(chunk)?.[1];
            if (ev) events.push({ event: ev, data: JSON.parse(data) });
          }
        }
      } catch { /* aborted */ }
    })();
  });
  return { events, opened, close: () => ac.abort() };
}
const until = async (fn, ms = 4000) => { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return true; await new Promise(r => setTimeout(r, 50)); } return false; };
const changed = (s, topic) => s.events.some(e => e.event === 'change' && e.data.topics.includes(topic));

test('catalogue: crop names map to one common photo (English + Tamil names)', () => {
  assert.equal(resolveCatalogSlug('Country Tomato'), 'tomato');
  assert.equal(resolveCatalogSlug('Thakkali'), 'tomato');
  assert.equal(resolveCatalogSlug('Fresh Curry Leaves'), 'curry_leaves');
  assert.equal(resolveCatalogSlug('Radish Microgreens'), 'microgreens');
  assert.equal(resolveCatalogSlug('Okra'), null);
  assert.equal(resolveCatalogSlug('Okra', 'brinjal'), 'brinjal', 'an explicit slug from the app wins');
  assert.equal(resolveCatalogSlug('Okra', 'not-a-slug'), null);
});

test('catalogue: buyers see the common photo first, then the grower\'s own', async () => {
  const s = await signUp({ role: 'seller' });
  const p = await liveListing(s, { name: 'Tomato' });
  assert.equal(p.catalogSlug, 'tomato');
  assert.match(p.coverImage, /\/catalog\/tomato\.webp$/);
  assert.equal(p.gallery.length, 2);
  assert.equal(p.gallery[0], p.coverImage);
  assert.equal(p.gallery[1], p.images[0]);
  assert.equal(p.images.length, 1, 'only the grower\'s photo is stored on the listing');

  // Re-saving with the gallery (catalogue URL included) must not copy the catalogue photo into the listing.
  const upd = await api().put(`/v1/me/products/${p.id}`).set(auth(s.token)).send({
    name: 'Tomato', category: 'Vegetables', images: p.gallery, pesticideFree: true, methods: []
  }).expect(200);
  assert.deepEqual(upd.body.data.images, p.images);

  // Only the catalogue photo is not enough: a grower must show their own harvest.
  await api().post('/v1/me/products').set(auth(s.token)).send({
    name: 'Tomato', category: 'Vegetables', images: [p.coverImage], pesticideFree: true, methods: []
  }).expect(422);

  // Crops outside the catalogue show only the grower's photos.
  const okra = (await api().post('/v1/me/products').set(auth(s.token)).send({
    name: 'Okra', category: 'Vegetables', images: [PNG_DATA_URL], pesticideFree: true, methods: [], price: 40, qty: 2, slots: ['morning']
  }).expect(201)).body.data;
  assert.equal(okra.coverImage, null);
  assert.deepEqual(okra.gallery, okra.images);

  const meta = (await api().get('/v1/meta').expect(200)).body.data;
  assert.ok(meta.catalog.some(c => c.slug === 'tomato' && c.image.endsWith('/catalog/tomato.webp')));
});

test('realtime: database writes reach the right streams, and only those', async () => {
  const seller = await signUp({ role: 'seller' });
  const buyer = await signUp();
  const other = await signUp();
  const admin = await createAdmin('super_admin');
  const ticket = async (path, t) => (await api().post(path).set(auth(t)).expect(200)).body.data.ticket;

  const guest = openStream('/v1/events');
  const sBuyer = openStream(`/v1/events?ticket=${await ticket('/v1/events/ticket', buyer.token)}`);
  const sOther = openStream(`/v1/events?ticket=${await ticket('/v1/events/ticket', other.token)}`);
  const sStaff = openStream(`/v1/admin/events?ticket=${await ticket('/v1/admin/events/ticket', admin.token)}`);
  await Promise.all([guest.opened, sBuyer.opened, sOther.opened, sStaff.opened]);
  assert.ok(await until(() => [guest, sBuyer, sOther, sStaff].every(s => s.events[0]?.event === 'ready')), 'every stream gets "ready"');
  assert.ok(await until(() => sStaff.events[0]?.data.live === true), 'the database listener is connected');

  // Public catalogue change → everyone.
  await liveListing(seller);
  assert.ok(await until(() => changed(guest, 'products') && changed(sBuyer, 'products') && changed(sStaff, 'products')), 'new listing reaches guests, customers and staff');

  // A private notification → that person (+ staff), never anyone else.
  const msg = await api().post('/v1/admin/messages').set(auth(admin.token)).send({ userIds: [buyer.user.id], title: 'Hello there', body: 'A private message for you' }).expect(201);
  assert.ok(msg);
  assert.ok(await until(() => sBuyer.events.some(e => e.data?.notifications?.length)), 'recipient gets the notification id');
  assert.ok(await until(() => changed(sStaff, 'notifications')));
  await new Promise(r => setTimeout(r, 400));
  assert.ok(!changed(sOther, 'notifications') && !changed(guest, 'notifications'), 'nobody else hears about it');

  // New notifications enter the push outbox.
  const n = await db('notifications').where({ userId: buyer.user.id, title: 'Hello there' }).first();
  assert.equal(n.pushStatus, 'pending');

  for (const s of [guest, sBuyer, sOther, sStaff]) s.close();
});

test('realtime: stream tickets are short-lived and kind-specific', async () => {
  const u = await signUp();
  const t = (await api().post('/v1/events/ticket').set(auth(u.token)).expect(200)).body.data;
  assert.equal(t.expiresIn, 60);
  await api().get(`/v1/admin/events?ticket=${t.ticket}`).expect(401);   // customer ticket can't open the staff feed
  await api().get('/v1/admin/events').expect(401);
  await api().get('/v1/events?ticket=forged').expect(401);
  await api().post('/v1/admin/events/ticket').set(auth(u.token)).expect(401); // customer token can't mint staff tickets
  // Access tokens are not tickets.
  await api().get(`/v1/events?ticket=${u.token}`).expect(401);
});

test('push: devices register per account, move on account switch, and unsubscribe', async () => {
  const a = await signUp(), b = await signUp();
  const sub = { endpoint: 'https://push.example.com/send/abc123', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } };
  const cfg = (await api().get('/v1/push/config').expect(200)).body.data;
  assert.equal(typeof cfg.enabled, 'boolean');

  await api().post('/v1/push/subscriptions').send(sub).expect(401);
  await api().post('/v1/push/subscriptions').set(auth(a.token)).send({ ...sub, endpoint: 'http://insecure.example.com/x' }).expect(422);
  await api().post('/v1/push/subscriptions').set(auth(a.token)).send(sub).expect(201);
  await api().post('/v1/push/subscriptions').set(auth(a.token)).send(sub).expect(201);   // idempotent
  assert.equal((await db('push_subscriptions').where({ endpoint: sub.endpoint })).length, 1);

  // Same browser, different account: the device now belongs to b only.
  await api().post('/v1/push/subscriptions').set(auth(b.token)).send(sub).expect(201);
  assert.equal((await db('push_subscriptions').where({ endpoint: sub.endpoint }).first()).userId, b.user.id);

  await api().post('/v1/push/unsubscribe').send({ endpoint: sub.endpoint }).expect(204);
  assert.equal((await db('push_subscriptions').where({ endpoint: sub.endpoint })).length, 0);
});
