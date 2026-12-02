/* Listing moderation → /v1/admin/products/hide|unhide|feature */
import { call, fail } from './core';

export function setFeatured(actor, ids, featured) {
  if (!ids?.length) fail('No listings selected.');
  return call(actor, 'products.manage', async api => (await api.post('/v1/admin/products/feature', { ids, featured })).updated);
}

export function hideListings(actor, ids, { reason, note = '' }) {
  if (!reason) fail('Choose a reason — the grower will see it.');
  return call(actor, 'products.manage', async api => (await api.post('/v1/admin/products/hide', { ids, reason, note })).updated);
}

export function unhideListings(actor, ids) {
  return call(actor, 'products.manage', async api => (await api.post('/v1/admin/products/unhide', { ids })).updated);
}
