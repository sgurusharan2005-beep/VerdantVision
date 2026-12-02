/* Product photo verification → /v1/admin/products/:id/approve|decline, /v1/admin/verifications/mode */
import { call, each, fail, enc } from './core';
import { VERIFY_CHECKS } from '../data/constants';

const allChecked = checks => VERIFY_CHECKS.every(c => checks?.[c.key]);

export function approveProduct(actor, productId, { checks = {}, note = '' } = {}) {
  if (!allChecked(checks)) fail('Complete every checklist item before approving.');
  return call(actor, 'verify.manage', api => api.post(`/v1/admin/products/${enc(productId)}/approve`, { checks, note }));
}

export function bulkApproveProducts(actor, ids, { checks = {}, note = '' } = {}) {
  if (!allChecked(checks)) fail('Confirm every checklist item before bulk approving.');
  return call(actor, 'verify.manage', api => each(ids, id => api.post(`/v1/admin/products/${enc(id)}/approve`, { checks, note })));
}

/**
 * kind = 'changes' → seller re-uploads better photos (fixable); 'reject' → not acceptable as-is.
 */
export function declineProduct(actor, productId, { kind, reason, note = '' }) {
  if (!reason) fail('Choose a reason — the grower will see it.');
  if (reason.startsWith('Other') && note.trim().length < 5) fail('Add a short note explaining what to change.');
  return call(actor, 'verify.manage', api => api.post(`/v1/admin/products/${enc(productId)}/decline`, { kind, reason, note }));
}

export function bulkDeclineProducts(actor, ids, { kind, reason, note = '' }) {
  if (!reason) fail('Choose a reason — the growers will see it.');
  if (reason.startsWith('Other') && note.trim().length < 5) fail('Add a short note explaining what to change.');
  return call(actor, 'verify.manage', api => each(ids, id => api.post(`/v1/admin/products/${enc(id)}/decline`, { kind, reason, note })));
}

export function setVerifyMode(actor, mode) {
  if (!['auto', 'manual'].includes(mode)) fail('Unknown mode.');
  return call(actor, 'verify.manage', api => api.put('/v1/admin/verifications/mode', { mode }));
}
