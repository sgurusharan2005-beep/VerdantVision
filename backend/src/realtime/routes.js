/* Real-time + push endpoints.

   Customer
     POST /v1/events/ticket        (Bearer, optional) → { ticket, expiresIn }   60-second stream ticket
     GET  /v1/events?ticket=…      Server-Sent Events. No ticket = guest (public catalogue changes only)
     GET  /v1/push/config          → { enabled, publicKey }
     POST /v1/push/subscriptions   (Bearer) { endpoint, keys: { p256dh, auth } }   register this browser
     POST /v1/push/unsubscribe     { endpoint }                                   forget this browser
   Staff
     POST /v1/admin/events/ticket  (Bearer admin) → { ticket, expiresIn }
     GET  /v1/admin/events?ticket=…

   Why tickets: EventSource can't send an Authorization header, and access tokens must not
   sit in URLs (proxy/access logs). A ticket is a separate, 60-second JWT (aud "stream")
   that only opens a stream, and our own request log redacts it. */
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import config from '../config/index.js';
import db from '../db/index.js';
import { newId } from '../lib/util.js';
import { unauthorized } from '../lib/errors.js';
import { parse } from '../lib/validate.js';
import { requireUser, optionalUser, requireAdmin } from '../middleware/index.js';
import { push } from '../adapters/push.js';
import { openStream } from './index.js';

const TICKET_SEC = 60;
const signTicket = (kind, sub) => jwt.sign({ kind }, config.JWT_SECRET, { algorithm: 'HS256', audience: 'stream', issuer: config.JWT_ISSUER, subject: sub, expiresIn: TICKET_SEC });
function readTicket(t, kind) {
  try {
    const c = jwt.verify(String(t), config.JWT_SECRET, { algorithms: ['HS256'], audience: 'stream', issuer: config.JWT_ISSUER });
    if (c.kind !== kind) throw new Error('wrong kind');
    return c;
  } catch { throw unauthorized('Stream ticket expired. Request a new one.'); }
}

/* ---------- customer ---------- */
export const eventsRouter = Router();
eventsRouter.post('/ticket', optionalUser, (req, res) => {
  res.json({ data: { ticket: signTicket('user', req.user?.id || 'guest'), expiresIn: TICKET_SEC } });
});
eventsRouter.get('/', async (req, res) => {
  let userId = null;
  if (req.query.ticket) {
    const c = readTicket(req.query.ticket, 'user');
    if (c.sub !== 'guest') {
      const u = await db('users').where({ id: c.sub }).first('id', 'status');
      if (!u || u.status === 'blocked') throw unauthorized('Sign in again.');
      userId = u.id;
    }
  }
  openStream(req, res, { userId });
});

export const pushRouter = Router();
pushRouter.get('/config', async (req, res) => {
  const p = await push();
  res.json({ data: { enabled: p.enabled, publicKey: p.publicKey } });
});
const subSchema = z.object({
  endpoint: z.string().url().max(1000).refine(u => u.startsWith('https://'), 'Push endpoint must be https'),
  keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) })
});
pushRouter.post('/subscriptions', requireUser(), async (req, res) => {
  const b = parse(subSchema, req.body);
  // One row per browser. If another account used this browser before, it now belongs to this one.
  await db('push_subscriptions')
    .insert({ id: newId('ps'), userId: req.user.id, endpoint: b.endpoint, p256dh: b.keys.p256dh, auth: b.keys.auth, userAgent: req.get('user-agent')?.slice(0, 300) || null })
    .onConflict('endpoint').merge({ userId: req.user.id, p256dh: b.keys.p256dh, auth: b.keys.auth, failures: 0 });
  res.status(201).json({ data: { subscribed: true } });
});
pushRouter.post('/unsubscribe', async (req, res) => {
  const { endpoint } = parse(z.object({ endpoint: z.string().max(1000) }), req.body);
  await db('push_subscriptions').where({ endpoint }).del();   // the endpoint itself is the secret
  res.status(204).end();
});

/* ---------- staff ---------- */
export const adminEventsRouter = Router();
adminEventsRouter.post('/ticket', requireAdmin, (req, res) => {
  res.json({ data: { ticket: signTicket('admin', req.admin.id), expiresIn: TICKET_SEC } });
});
adminEventsRouter.get('/', async (req, res) => {
  const c = readTicket(req.query.ticket, 'admin');
  const a = await db('admins').where({ id: c.sub }).first('id', 'active');
  if (!a?.active) throw unauthorized('Your admin access was removed.');
  openStream(req, res, { admin: true });
});
