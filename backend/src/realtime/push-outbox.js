/* =====================================================================
   PUSH OUTBOX — every row inserted into `notifications` becomes a phone/desktop push.

   The notifications table is the outbox (push_status: pending → sending → sent|none|failed),
   so every producer is covered without calling push code: deal updates, admin broadcasts,
   admin messages, verification results, jobs.

   Delivery is exactly-once across any number of API instances: a batch is claimed with
   UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED), so two instances never take the
   same row. Triggered instantly by the realtime feed (new notification), with a sweep every
   30 s as the safety net (listener down, instance restarted mid-batch).
   ===================================================================== */
import db from '../db/index.js';
import logger from '../lib/logger.js';
import { push } from '../adapters/push.js';
import { onChange } from './index.js';

const log = logger.child({ mod: 'push' });
const BATCH = 50;
const MAX_AGE_MS = 24 * 3600e3;     // never push something older than a day
const MAX_FAILURES = 5;             // drop a device after repeated hard failures

/* Paths are relative to the app's service-worker scope, so the app works at any domain or sub-path.
   The app opens on its home screen and shows the notifications sheet. */
export function payloadFor(n) {
  return {
    title: n.title,
    body: n.body || '',
    tag: n.id,
    icon: 'icon-192.png',
    badge: 'badge-72.png',
    data: { notificationId: n.id, role: n.role || null, link: n.link || null, url: './' }
  };
}

async function claimBatch() {
  const ids = db('notifications').select('id')
    .whereIn('pushStatus', ['pending']).where('createdAt', '>', new Date(Date.now() - MAX_AGE_MS))
    .orderBy('createdAt').limit(BATCH).forUpdate().skipLocked();
  return db('notifications').whereIn('id', ids)
    .update({ pushStatus: 'sending', pushedAt: db.fn.now() })
    .returning(['id', 'userId', 'role', 'title', 'body', 'link']);
}

async function deliver(p, batch) {
  const subs = await db('push_subscriptions').whereIn('userId', [...new Set(batch.map(n => n.userId))]);
  const byUser = new Map();
  for (const s of subs) byUser.set(s.userId, [...(byUser.get(s.userId) || []), s]);

  const result = { sent: [], none: [], failed: [] };
  const gone = new Set(), ok = new Set(), bad = new Set();
  await Promise.all(batch.map(async n => {
    const mine = byUser.get(n.userId) || [];
    if (!mine.length) { result.none.push(n.id); return; }
    const outcomes = await Promise.all(mine.map(async s => {
      const r = await p.send(s, payloadFor(n));
      if (r.ok) ok.add(s.id); else if (r.gone) gone.add(s.id); else { bad.add(s.id); log.warn({ sub: s.id, err: r.error }, 'push failed'); }
      return !!r.ok;
    }));
    result[outcomes.some(Boolean) ? 'sent' : 'failed'].push(n.id);
  }));

  for (const [status, ids] of Object.entries(result)) if (ids.length) await db('notifications').whereIn('id', ids).update({ pushStatus: status });
  if (gone.size) await db('push_subscriptions').whereIn('id', [...gone]).del();
  if (ok.size) await db('push_subscriptions').whereIn('id', [...ok]).update({ failures: 0, lastSuccessAt: db.fn.now() });
  if (bad.size) {
    await db('push_subscriptions').whereIn('id', [...bad]).increment('failures', 1);
    await db('push_subscriptions').where('failures', '>=', MAX_FAILURES).del();
  }
  return result;
}

let running = false, again = false;
/** Send every pending push. Safe to call often: overlapping calls coalesce. */
export async function drainPush() {
  const p = await push();
  if (!p.enabled) return { skipped: 'push disabled' };
  if (running) { again = true; return { queued: true }; }
  running = true;
  const total = { sent: 0, none: 0, failed: 0 };
  try {
    do {
      again = false;
      for (;;) {
        const batch = await claimBatch();
        if (!batch.length) break;
        const r = await deliver(p, batch);
        total.sent += r.sent.length; total.none += r.none.length; total.failed += r.failed.length;
      }
    } while (again);
    // Rows stuck in 'sending' (instance died mid-batch) are not retried: a late duplicate is worse than a miss.
    await db('notifications').where({ pushStatus: 'sending' }).where('pushedAt', '<', new Date(Date.now() - 5 * 60e3)).update({ pushStatus: 'failed' });
    if (total.sent || total.failed) log.info(total, 'push batch delivered');
    return total;
  } finally { running = false; }
}

let timer = null, unsubscribe = null, kick = null;
export async function startPushOutbox() {
  const p = await push();
  if (!p.enabled) { log.info('push disabled (PUSH_DRIVER=none)'); return; }
  const run = () => drainPush().catch(err => log.error({ err }, 'push drain failed'));
  unsubscribe = onChange(evt => {
    if (evt.t !== 'notifications' || !evt.n) return;
    clearTimeout(kick); kick = setTimeout(run, 150);   // a broadcast inserts thousands of rows: one drain
  });
  timer = setInterval(run, 30000); timer.unref();
  run();
  log.info('push outbox started (webpush)');
}
export function stopPushOutbox() { clearInterval(timer); clearTimeout(kick); unsubscribe?.(); }
