import { run, fail, getU, audit, notify, userRole } from './core';
import { uid } from '../lib/format';

export function suspendUser(actor, userId, { reason, note = '' }) {
  return run(actor, 'users.suspend', db => {
    const u = getU(db, userId);
    if (!u) fail('User not found.');
    if (u.status === 'blocked') fail('This user is already suspended.');
    if (!reason) fail('Choose a reason for the suspension.');
    if (reason === 'Other' && note.trim().length < 5) fail('Describe the reason.');
    const full = reason === 'Other' ? note.trim() : reason + (note.trim() ? ` — ${note.trim()}` : '');
    u.status = 'blocked'; u.blockReason = full; u.blockedAt = Date.now(); u.blockedBy = actor.email;
    let paused = 0;
    db.products.filter(p => p.sellerId === u.id && p.status === 'live').forEach(p => { p.status = 'paused'; p.pausedByAdmin = true; paused++; });
    notify(db, u.id, userRole(u), '⛔', 'Account suspended', 'Your account has been suspended. Contact support to appeal.');
    audit(db, actor, 'User suspended', `${u.name} (+91 ${u.mobile}) — ${full}${paused ? ` · ${paused} listing(s) paused` : ''}`, { type: 'user', id: u.id });
    return { paused };
  });
}

export function reinstateUser(actor, userId, note = '') {
  return run(actor, 'users.suspend', db => {
    const u = getU(db, userId);
    if (!u) fail('User not found.');
    if (u.status !== 'blocked') fail('This user is not suspended.');
    u.status = 'active'; u.blockReason = null; u.blockedAt = null;
    db.products.filter(p => p.sellerId === u.id && p.pausedByAdmin).forEach(p => { p.status = p.qty > 0 ? 'live' : 'soldout'; p.pausedByAdmin = false; });
    notify(db, u.id, userRole(u), '✅', 'Account restored', 'Your account is active again. Welcome back!');
    audit(db, actor, 'User reinstated', `${u.name} (+91 ${u.mobile})${note ? ' — ' + note : ''}`, { type: 'user', id: u.id });
  });
}

/** Internal staff note — never shown to the user. */
export function addUserNote(actor, userId, text) {
  return run(actor, 'users.view', db => {
    const u = getU(db, userId);
    if (!u) fail('User not found.');
    if (text.trim().length < 3) fail('Write a note first.');
    u.adminNotes = [{ id: uid('note'), by: actor.email, at: Date.now(), text: text.trim() }, ...(u.adminNotes || [])];
    audit(db, actor, 'Note added to user', u.name, { type: 'user', id: u.id });
  });
}
