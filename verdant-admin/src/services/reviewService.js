/* Review moderation → /v1/admin/reviews/*. Hidden reviews keep their star rating; only the text is removed from public view. */
import { call, fail, enc } from './core';

export function hideReview(actor, dealId, reason) {
  if (String(reason || '').trim().length < 5) fail('Give a reason (at least 5 characters).');
  return call(actor, 'reviews.moderate', api => api.post(`/v1/admin/reviews/${enc(dealId)}/hide`, { reason }));
}

export function restoreReview(actor, dealId) {
  return call(actor, 'reviews.moderate', api => api.post(`/v1/admin/reviews/${enc(dealId)}/restore`));
}

export function markReviewed(actor, dealIds) {
  if (!dealIds?.length) fail('Nothing to mark.');
  return call(actor, 'reviews.moderate', async api => (await api.post('/v1/admin/reviews/checked', { ids: dealIds })).updated);
}
