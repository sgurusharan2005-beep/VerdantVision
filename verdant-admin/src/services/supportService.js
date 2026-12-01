/* Support tickets (DB.reports). Statuses: open → in_progress → waiting → resolved → closed. */
import { run, fail, getR, getU, audit, notify, addTxn, round2, inr } from './core';
import { shortId, uid } from '../lib/format';
import { TICKET_STATUS } from '../data/constants';

export function assignTicket(actor, id, email) {
  return run(actor, 'support.manage', db => {
    const r = getR(db, id); if (!r) fail('Ticket not found.');
    if (email && !db.admins.some(a => a.email === email && a.active !== false)) fail('That admin is not active.');
    r.assignee = email || null;
    if (email && r.status === 'open') r.status = 'in_progress';
    audit(db, actor, 'Ticket assigned', `${shortId(r.id)} → ${email || 'unassigned'}`, { type: 'ticket', id: r.id, userId: r.userId });
  });
}

export function setTicketStatus(actor, id, status) {
  return run(actor, 'support.manage', db => {
    const r = getR(db, id); if (!r) fail('Ticket not found.');
    if (!TICKET_STATUS[status] || status === 'resolved') fail('Use "Resolve" to resolve a ticket.');
    if (status === 'closed' && r.status !== 'resolved') fail('Resolve the ticket before closing it.');
    const prev = r.status; r.status = status;
    if (status === 'open' && prev === 'resolved') { r.reopenedAt = Date.now(); }
    audit(db, actor, 'Ticket status changed', `${shortId(r.id)} ${prev} → ${status}`, { type: 'ticket', id: r.id, userId: r.userId });
  });
}

/** Message the user (sent as an in-app notification) and record it on the ticket. */
export function replyToTicket(actor, id, text, { waitForUser = false } = {}) {
  return run(actor, 'support.manage', db => {
    const r = getR(db, id); if (!r) fail('Ticket not found.');
    if (text.trim().length < 5) fail('Write a reply of at least 5 characters.');
    r.notes = [{ id: uid('msg'), kind: 'reply', by: actor.email, at: Date.now(), text: text.trim() }, ...(r.notes || [])];
    r.firstResponseAt ||= Date.now();
    if (waitForUser) r.status = 'waiting'; else if (r.status === 'open') r.status = 'in_progress';
    notify(db, r.userId, r.role || 'buyer', '💬', `Support · ticket ${shortId(r.id)}`, text.trim());
    audit(db, actor, 'Ticket reply sent', `${shortId(r.id)}`, { type: 'ticket', id: r.id, userId: r.userId });
  });
}

export function addInternalNote(actor, id, text) {
  return run(actor, 'support.manage', db => {
    const r = getR(db, id); if (!r) fail('Ticket not found.');
    if (text.trim().length < 3) fail('Write a note first.');
    r.notes = [{ id: uid('note'), kind: 'internal', by: actor.email, at: Date.now(), text: text.trim() }, ...(r.notes || [])];
  });
}

export function resolveTicket(actor, id, { note, refund }) {
  return run(actor, 'support.manage', db => {
    const r = getR(db, id); if (!r) fail('Ticket not found.');
    if (!['open', 'in_progress', 'waiting'].includes(r.status)) fail('This ticket is already resolved.');
    const amt = round2(+refund || 0), cap = db.adminConfig.goodwillCap;
    if ((note || '').trim().length < 5) fail('Add a resolution note for the user.');
    if (amt < 0 || amt > cap) fail(`Goodwill refund must be between ₹0 and ${inr(cap)}.`);
    const u = getU(db, r.userId);
    if (amt > 0) {
      if (!u?.roles?.buyer) fail('Goodwill refunds go to the buyer wallet, and this user has no buyer account. Raise a wallet adjustment instead.');
      u.buyerWallet = round2((u.buyerWallet || 0) + amt);
      addTxn(db, u.id, 'buyer', amt, `Support refund · ${r.reason}`, { ticketId: r.id });
    }
    Object.assign(r, { status: 'resolved', resolution: note.trim(), resolvedAt: Date.now(), resolvedBy: actor.email, refund: amt });
    r.firstResponseAt ||= Date.now();
    notify(db, r.userId, r.role || 'buyer', '🕊️', 'Your report was resolved', note.trim() + (amt ? ` ${inr(amt)} credited to your wallet.` : ''));
    audit(db, actor, 'Ticket resolved', `${shortId(r.id)} ${r.reason}${amt ? ' · goodwill refund ' + inr(amt) : ''}`, { type: 'ticket', id: r.id, userId: r.userId });
  });
}
