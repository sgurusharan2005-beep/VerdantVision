/* Listing moderation → /v1/admin/products/hide|unhide|feature & PATCH /v1/admin/products/:id */
import { call, fail, enc } from './core';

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

export function updateListing(actor, id, { price, images, note = '' }) {
  const body = {};
  if (price !== undefined) {
    const num = Number(price);
    if (!Number.isFinite(num) || num <= 0 || num > 100000) fail('Enter a valid price between ₹1 and ₹1,00,000.');
    body.price = Math.round(num * 100) / 100;
  }
  if (images !== undefined) {
    if (!Array.isArray(images) || images.length > 4) fail('Keep at most 4 photos.');
    body.images = images;
  }
  if (body.price === undefined && body.images === undefined) fail('Change the price or photos first.');
  if (note.trim()) body.note = note.trim();
  return call(actor, 'products.manage', api => api.patch(`/v1/admin/products/${enc(id)}`, body));
}
