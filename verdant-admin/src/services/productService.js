/* Listing moderation → /v1/admin/products/hide|unhide|feature, PATCH /v1/admin/products/:id & POST /v1/admin/uploads */
import { call, fail, enc } from './core';
import { api } from '../lib/api';
import { can } from '../data/constants';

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

export async function uploadListingImage(actor, file, sellerId) {
  if (!can(actor, 'products.manage')) fail("Your admin role doesn't allow this action.");
  const out = await api.uploadImage(file, sellerId);
  return out.url;
}

export function updateListing(actor, id, { price, qty, status, category, unit, desc, images, expectedUpdatedAt, note = '' }) {
  const body = {};
  if (price !== undefined) {
    const num = Number(price);
    if (!Number.isFinite(num) || num <= 0 || num > 100000) fail('Enter a valid price between ₹1 and ₹1,00,000.');
    body.price = Math.round(num * 100) / 100;
  }
  if (qty !== undefined) {
    const num = Number(qty);
    if (!Number.isFinite(num) || num < 0 || num > 100000) fail('Stock quantity must be between 0 and 1,00,000.');
    body.qty = Math.round(num * 100) / 100;
  }
  if (status !== undefined) body.status = status;
  if (category !== undefined) body.category = category;
  if (unit !== undefined) {
    if (!unit.trim()) fail('Enter a unit (e.g. kg, bunch).');
    body.unit = unit.trim();
  }
  if (desc !== undefined) body.desc = desc.trim();
  if (images !== undefined) {
    if (!Array.isArray(images) || images.length > 4) fail('Keep at most 4 photos.');
    body.images = images;
  }
  if (!Object.keys(body).length) fail('Change at least one listing field first.');
  if (expectedUpdatedAt !== undefined) body.expectedUpdatedAt = expectedUpdatedAt;
  if (note.trim()) body.note = note.trim();
  return call(actor, 'products.manage', api => api.patch(`/v1/admin/products/${enc(id)}`, body));
}
