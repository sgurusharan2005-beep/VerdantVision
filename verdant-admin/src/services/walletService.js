/*
 * Wallet adjustments (maker–checker), enforced by the server:
 * 1. Someone with `wallet.request` raises a request with amount + reason.
 * 2. A *different* admin with `wallet.approve` approves (balance + ledger + notification) or rejects.
 * Dual approval can be switched off in Settings → Policies for one-person teams (still audited).
 */
import { call, fail, enc } from './core';

export function requestAdjustment(actor, { userId, wallet, direction, amount, reason }) {
  if (!['buyer', 'seller'].includes(wallet)) fail('Choose a wallet.');
  if (!(+amount > 0)) fail('Enter an amount above ₹0.');
  if (!reason || reason.trim().length < 5) fail('Add a reason (at least 5 characters). The user will see it.');
  return call(actor, 'wallet.request', api => api.post('/v1/admin/adjustments', { userId, wallet, direction, amount: +amount, reason: reason.trim() }));
}

export function decideAdjustment(actor, id, approve, note = '') {
  if (!approve && note.trim().length < 3) fail('Give a reason for rejecting.');
  return call(actor, 'wallet.approve', api => api.post(`/v1/admin/adjustments/${enc(id)}/${approve ? 'approve' : 'reject'}`, { note: note.trim() }));
}

export function withdrawAdjustment(actor, id) {
  return call(actor, 'wallet.request', api => api.post(`/v1/admin/adjustments/${enc(id)}/withdraw`));
}
