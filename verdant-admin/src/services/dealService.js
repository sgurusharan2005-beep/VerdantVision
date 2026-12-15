/* Deal interventions → /v1/admin/deals/:id/* */
import { call, fail, enc } from './core';

/** Support cancels an open deal: full fee refund, reserved stock released, both parties notified (server side). */
export function adminCancelDeal(actor, dealId, reason) {
  if (!reason || reason.trim().length < 5) fail('Give a reason — both parties will see it.');
  return call(actor, 'deals.manage', api => api.post(`/v1/admin/deals/${enc(dealId)}/cancel`, { reason }));
}

export function adminBulkCancelDeals(actor, ids, reason) {
  if (!ids?.length) fail('Select at least one open deal.');
  if (!reason || reason.trim().length < 5) fail('Give a reason — both parties will see it.');
  return call(actor, 'deals.manage', api => api.post('/v1/admin/deals/bulk-cancel', { ids, reason }));
}

export function flagDispute(actor, dealId, reason) {
  if (!reason || reason.trim().length < 5) fail('Describe the dispute.');
  return call(actor, 'deals.flag', api => api.post(`/v1/admin/deals/${enc(dealId)}/dispute`, { reason }));
}

export function resolveDispute(actor, dealId, resolution) {
  if (!resolution || resolution.trim().length < 5) fail('Describe how it was resolved.');
  return call(actor, 'deals.flag', api => api.post(`/v1/admin/deals/${enc(dealId)}/resolve`, { resolution }));
}

export function addDealNote(actor, dealId, text) {
  if ((text || '').trim().length < 3) fail('Write a note first.');
  return call(actor, 'deals.view', api => api.post(`/v1/admin/deals/${enc(dealId)}/notes`, { text }));
}
