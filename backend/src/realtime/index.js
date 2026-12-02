/* =====================================================================
   REAL-TIME — database change feed → Server-Sent Events.

   Postgres trigger vv_emit_change() (migration 0005) runs pg_notify('vv_events', …)
   on every committed write. Each API instance holds ONE dedicated connection that
   LISTENs, and fans each event out to the SSE streams it serves:
     • customer streams get broadcast tables (products, posts, settings) plus rows that
       name them (their deals, wallet txns, notifications…);
     • staff streams get everything.
   Events are invalidation signals ({ topics: ['deals', …] }), never data: the app then
   refetches through the normal, permission-checked endpoints. So the feed can't leak
   anything, and any number of instances stay consistent behind a load balancer.

   Why SSE: one-way server→browser is all that's needed, it's plain HTTP (works through
   ALB, Cloud Run, Vite's proxy, CDNs with buffering off) and EventSource reconnects itself.
   ===================================================================== */
import pg from 'pg';
import config from '../config/index.js';
import logger from '../lib/logger.js';

const log = logger.child({ mod: 'realtime' });

/* ---------------- SSE hub ---------------- */
const clients = new Set();     // { res, userId|null, admin:boolean, pending:Set, timer }
const COALESCE_MS = 250;       // bulk writes (a broadcast to 5,000 users) become one event per stream

function write(c, event, data) {
  try { c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* socket gone; 'close' cleans up */ }
}
function queue(c, topic, extra) {
  c.pending.add(topic);
  if (extra?.notificationId) (c.notes ||= []).push(extra.notificationId);
  c.timer ||= setTimeout(() => {
    const topics = [...c.pending]; const notes = c.notes || [];
    c.pending.clear(); c.notes = null; c.timer = null;
    write(c, 'change', { topics, ...(notes.length ? { notifications: notes.slice(-20) } : {}) });
  }, COALESCE_MS);
}

/** Attach an SSE stream to `res`. `who` = { userId } for customers, { admin: true } for staff, {} for guests. */
export function openStream(req, res, who) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no'          // nginx / some proxies: don't buffer the stream
  });
  res.write(`retry: 3000\n\n`);
  const c = { res, userId: who.userId || null, admin: !!who.admin, pending: new Set(), timer: null };
  clients.add(c);
  write(c, 'ready', { at: Date.now(), live: listenerUp });
  const beat = setInterval(() => { try { res.write(`: ping\n\n`); } catch { /* closed */ } }, config.REALTIME_HEARTBEAT_SEC * 1000);
  // Streams are re-authorised periodically: end after 30 min, the client reconnects with a new ticket.
  const maxAge = setTimeout(() => res.end(), 30 * 60e3);
  req.on('close', () => { clearInterval(beat); clearTimeout(maxAge); clearTimeout(c.timer); clients.delete(c); });
}

/** Route one change event to the streams allowed to know about it. */
export function dispatch(evt) {
  const users = new Set(evt.u || []);
  for (const c of clients) {
    if (c.admin || evt.b || (c.userId && users.has(c.userId))) {
      queue(c, evt.t, !c.admin && evt.n && users.has(c.userId) ? { notificationId: evt.n } : null);
    }
  }
  for (const fn of subscribers) { try { fn(evt); } catch (err) { log.error({ err }, 'realtime subscriber failed'); } }
}

const subscribers = new Set();
/** In-process hook for server-side reactions (e.g. the push outbox). */
export const onChange = fn => { subscribers.add(fn); return () => subscribers.delete(fn); };
export const streamCount = () => clients.size;

/* ---------------- Postgres listener (one connection per instance) ---------------- */
let client = null, listenerUp = false, stopped = false, retryMs = 1000;

function sslOption() {
  if (config.DB_SSL === 'disable') return false;
  return { rejectUnauthorized: config.DB_SSL === 'verify-full', ...(config.DB_SSL_CA ? { ca: config.DB_SSL_CA } : {}) };
}

async function connect() {
  if (stopped) return;
  const c = new pg.Client({ connectionString: config.DATABASE_URL, ssl: sslOption(), application_name: `${config.APP_NAME}-realtime`, keepAlive: true });
  c.on('notification', msg => {
    if (msg.channel !== 'vv_events') return;
    try { dispatch(JSON.parse(msg.payload)); } catch (err) { log.warn({ err }, 'bad realtime payload'); }
  });
  let retried = false;
  const retry = why => {
    if (retried) return;            // 'error' and 'end' can both fire for one failure
    retried = true; listenerUp = false;
    if (client === c) client = null;
    c.end().catch(() => {});
    if (stopped) return;
    log.warn(`realtime listener ${why}; retrying in ${retryMs} ms`);
    setTimeout(connect, retryMs).unref();
    retryMs = Math.min(retryMs * 2, 30000);
  };
  c.on('error', err => { log.warn({ err: { message: err.message } }, 'realtime listener error'); retry('errored'); });
  c.on('end', () => retry('disconnected'));
  try {
    await c.connect();
    await c.query('LISTEN vv_events');
    client = c; listenerUp = true; retryMs = 1000;
    log.info('realtime listener connected');
    // Anything missed while disconnected: tell every stream to refetch once.
    for (const s of clients) queue(s, 'resync');
  } catch (err) {
    log.warn({ err: { message: err.message } }, 'realtime listener could not connect');
    retry('could not connect');
  }
}

export function startRealtime() {
  if (!config.REALTIME) { log.info('realtime disabled (REALTIME=false)'); return; }
  stopped = false;
  connect();
}

export async function stopRealtime() {
  stopped = true;
  for (const c of clients) { try { c.res.end(); } catch { /* ignore */ } }
  clients.clear();
  await client?.end().catch(() => {});
}

export const realtimeStatus = () => ({ enabled: config.REALTIME, listening: listenerUp, streams: clients.size });
