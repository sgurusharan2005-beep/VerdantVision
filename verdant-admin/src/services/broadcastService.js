import { run, fail, audit, notify } from './core';
import { uid } from '../lib/format';

export const broadcastTargets = (db, audience) => db.users.filter(u => !u.demo && u.status !== 'blocked' && (audience === 'all' || u.roles[audience]));

export function sendBroadcast(actor, { title, msg, audience, type }) {
  return run(actor, 'broadcasts.manage', db => {
    title = (title || '').trim(); msg = (msg || '').trim();
    if (title.length < 3) fail('Add a title (at least 3 characters).');
    if (msg.length < 10) fail('Add a message (at least 10 characters).');
    if (!['all', 'buyer', 'seller'].includes(audience)) fail('Choose an audience.');
    if (!['info', 'promo', 'alert'].includes(type)) fail('Choose a style.');
    if (db.broadcasts.some(b => b.active && b.title === title && Date.now() - b.at < 60e3)) fail('This broadcast was just sent.');
    const targets = broadcastTargets(db, audience);
    const icon = type === 'alert' ? '⚠️' : type === 'promo' ? '🎁' : '📣';
    targets.forEach(u => notify(db, u.id, audience === 'all' ? (u.roles.buyer ? 'buyer' : 'seller') : audience, icon, title, msg));
    db.broadcasts.unshift({ id: uid('bc'), title, msg, audience, type, at: Date.now(), active: true, reach: targets.length, by: actor.email });
    audit(db, actor, 'Broadcast sent', `"${title}" to ${audience} (${targets.length})`);
    return targets.length;
  });
}

export function endBroadcast(actor, id) {
  return run(actor, 'broadcasts.manage', db => {
    const b = db.broadcasts.find(x => x.id === id);
    if (!b || !b.active) fail('Broadcast is not active.');
    b.active = false; b.endedAt = Date.now();
    audit(db, actor, 'Broadcast ended', b.title);
  });
}
