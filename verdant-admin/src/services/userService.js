/* Customer accounts → /v1/admin/users/* */
import { call, each, fail, enc } from './core';

const check = (reason, note) => {
  if (!reason) fail('Choose a reason for the suspension.');
  if (reason === 'Other' && (note || '').trim().length < 5) fail('Describe the reason.');
};

export function suspendUser(actor, userId, { reason, note = '' }) {
  check(reason, note);
  return call(actor, 'users.suspend', api => api.post(`/v1/admin/users/${enc(userId)}/suspend`, { reason, note }));
}

export function bulkSuspendUsers(actor, ids, { reason, note = '' }) {
  check(reason, note);
  return call(actor, 'users.suspend', async api => {
    let paused = 0;
    const count = await each(ids, async id => { const r = await api.post(`/v1/admin/users/${enc(id)}/suspend`, { reason, note }); paused += r?.paused || 0; });
    return { count, paused };
  });
}

export function reinstateUser(actor, userId, note = '') {
  return call(actor, 'users.suspend', api => api.post(`/v1/admin/users/${enc(userId)}/reinstate`, { note }));
}

export function bulkReinstateUsers(actor, ids, note = '') {
  return call(actor, 'users.suspend', api => each(ids, id => api.post(`/v1/admin/users/${enc(id)}/reinstate`, { note })));
}

/** Internal staff note — never shown to the user. */
export function addUserNote(actor, userId, text) {
  if ((text || '').trim().length < 3) fail('Write a note first.');
  return call(actor, 'users.view', api => api.post(`/v1/admin/users/${enc(userId)}/notes`, { text }));
}
