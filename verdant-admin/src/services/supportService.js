/* Support tickets → /v1/admin/tickets/*. Statuses: open → in_progress → waiting → resolved → closed. */
import { call, each, fail, enc, getR } from './core';
import { getSnapshot } from '../data/store';
import { TICKET_STATUS } from '../data/constants';

const T = id => `/v1/admin/tickets/${enc(id)}`;

export function assignTicket(actor, id, email) {
  return call(actor, 'support.manage', api => api.post(`${T(id)}/assign`, { email: email || null }));
}

export function setTicketStatus(actor, id, status) {
  if (!TICKET_STATUS[status] || status === 'resolved') fail('Use "Resolve" to resolve a ticket.');
  return call(actor, 'support.manage', api => api.post(`${T(id)}/status`, { status }));
}

/** Message the user (in-app notification) and record it on the ticket. */
export function replyToTicket(actor, id, text, { waitForUser = false } = {}) {
  if ((text || '').trim().length < 5) fail('Write a reply of at least 5 characters.');
  return call(actor, 'support.manage', api => api.post(`${T(id)}/reply`, { text: text.trim(), waitForUser }));
}

export function addInternalNote(actor, id, text) {
  if ((text || '').trim().length < 3) fail('Write a note first.');
  return call(actor, 'support.manage', api => api.post(`${T(id)}/notes`, { text: text.trim() }));
}

export function resolveTicket(actor, id, { note, refund }) {
  if ((note || '').trim().length < 5) fail('Add a resolution note for the user.');
  return call(actor, 'support.manage', api => api.post(`${T(id)}/resolve`, { note: note.trim(), refund: +refund || 0 }));
}

export function bulkAssignTickets(actor, ids, email) {
  if (!ids?.length) fail('No tickets selected.');
  return call(actor, 'support.manage', api => each(ids, id => api.post(`${T(id)}/assign`, { email: email || null })));
}

export function bulkSetTicketStatus(actor, ids, status) {
  if (!TICKET_STATUS[status] || status === 'resolved') fail('Use "Resolve" to resolve tickets.');
  const db = getSnapshot();
  const eligible = (ids || []).filter(id => { const r = getR(db, id); return r && (status === 'closed' ? r.status === 'resolved' : r.status !== status); });
  if (!eligible.length) fail(status === 'closed' ? 'Only resolved tickets can be closed.' : 'No eligible tickets in selection.');
  return call(actor, 'support.manage', api => each(eligible, id => api.post(`${T(id)}/status`, { status })));
}

export function bulkResolveTickets(actor, ids, { note, refund = 0 }) {
  if ((note || '').trim().length < 5) fail('Add a resolution note for the users.');
  const db = getSnapshot();
  const open = (ids || []).filter(id => ['open', 'in_progress', 'waiting'].includes(getR(db, id)?.status));
  if (!open.length) fail('No open tickets in the selection.');
  return call(actor, 'support.manage', api => each(open, id => api.post(`${T(id)}/resolve`, { note: note.trim(), refund: +refund || 0 })));
}
