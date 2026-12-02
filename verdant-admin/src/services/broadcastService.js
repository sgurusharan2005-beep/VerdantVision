/* Broadcasts → /v1/admin/broadcasts */
import { call, fail, enc } from './core';

/** Preview of who will receive a broadcast (the server computes the real list). */
export const broadcastTargets = (db, audience) => db.users.filter(u => !u.demo && u.status !== 'blocked' && (audience === 'all' || u.roles[audience]));

export function sendBroadcast(actor, { title, msg, audience, type }) {
  title = (title || '').trim(); msg = (msg || '').trim();
  if (title.length < 3) fail('Add a title (at least 3 characters).');
  if (msg.length < 10) fail('Add a message (at least 10 characters).');
  if (!['all', 'buyer', 'seller'].includes(audience)) fail('Choose an audience.');
  if (!['info', 'promo', 'alert'].includes(type)) fail('Choose a style.');
  return call(actor, 'broadcasts.manage', async api => (await api.post('/v1/admin/broadcasts', { title, msg, audience, type })).reach);
}

export function endBroadcast(actor, id) {
  return call(actor, 'broadcasts.manage', api => api.post(`/v1/admin/broadcasts/${enc(id)}/end`));
}
