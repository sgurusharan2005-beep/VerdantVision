/*
 * Wallet adjustments use a maker–checker workflow: no admin can change a balance directly.
 * 1. Someone with `wallet.request` raises a request with amount + reason.
 * 2. A *different* admin with `wallet.approve` approves (balance changes, txn + notification written) or rejects.
 * Dual approval can be turned off in Settings → Policies for single-person teams (still audited).
 */
import { run, fail, getU, audit, notify, addTxn, round2, inr } from './core';
import { uid } from '../lib/format';

export function requestAdjustment(actor, { userId, wallet, direction, amount, reason }) {
  return run(actor, 'wallet.request', db => {
    const u = getU(db, userId);
    if (!u) fail('User not found.');
    if (!['buyer', 'seller'].includes(wallet)) fail('Choose a wallet.');
    if (!u.roles[wallet]) fail(`This user has no ${wallet} account.`);
    const amt = round2(+amount);
    const limit = db.adminConfig.adjustmentLimit;
    if (!(amt > 0) || amt > limit) fail(`Enter an amount between ₹1 and ${inr(limit)}.`);
    if (!reason || reason.trim().length < 5) fail('Add a reason (at least 5 characters). The user will see it.');
    const delta = direction === 'debit' ? -amt : amt;
    if (db.adjustments.some(a => a.status === 'pending' && a.userId === u.id && a.wallet === wallet && a.amount === delta))
      fail('An identical request is already waiting for approval.');
    const req = { id: uid('adj'), userId: u.id, wallet, amount: delta, reason: reason.trim(), requestedBy: actor.email, at: Date.now(), status: 'pending' };
    db.adjustments.unshift(req);
    audit(db, actor, 'Wallet adjustment requested', `${u.name} ${wallet} ${delta > 0 ? '+' : ''}${inr(delta)} — ${req.reason}`, { type: 'user', id: u.id });
    // Self-approval allowed only when dual approval is disabled.
    if (!db.adminConfig.dualApproval && ['super_admin', 'finance'].includes(actor.role)) applyAdjustment(db, actor, req, 'Auto-approved (dual approval off)');
    return req;
  });
}

function applyAdjustment(db, actor, a, note) {
  const u = getU(db, a.userId);
  if (!u) fail('User no longer exists.');
  const key = a.wallet + 'Wallet';
  const next = round2((u[key] || 0) + a.amount);
  if (next < 0) fail(`Debit would make the ${a.wallet} wallet negative (current ${inr(u[key] || 0)}).`);
  u[key] = next;
  addTxn(db, u.id, a.wallet, a.amount, `Admin adjustment · ${a.reason}`, { adjustmentId: a.id });
  notify(db, u.id, a.wallet, a.amount > 0 ? '💰' : '➖', a.amount > 0 ? 'Wallet credited' : 'Wallet debited',
    `${inr(Math.abs(a.amount))} ${a.amount > 0 ? 'added to' : 'deducted from'} your ${a.wallet} wallet: ${a.reason}`);
  Object.assign(a, { status: 'approved', decidedBy: actor.email, decidedAt: Date.now(), note: note || '' });
  audit(db, actor, 'Wallet adjustment approved', `${u.name} ${a.wallet} ${a.amount > 0 ? '+' : ''}${inr(a.amount)} — ${a.reason} (requested by ${a.requestedBy})`, { type: 'user', id: u.id });
}

export function decideAdjustment(actor, id, approve, note = '') {
  return run(actor, 'wallet.approve', db => {
    const a = db.adjustments.find(x => x.id === id);
    if (!a) fail('Request not found.');
    if (a.status !== 'pending') fail('This request was already decided.');
    if (db.adminConfig.dualApproval && a.requestedBy === actor.email) fail('Another admin must review a request you raised (dual approval is on).');
    if (approve) return applyAdjustment(db, actor, a, note.trim());
    if (note.trim().length < 3) fail('Give a reason for rejecting.');
    Object.assign(a, { status: 'rejected', decidedBy: actor.email, decidedAt: Date.now(), note: note.trim() });
    audit(db, actor, 'Wallet adjustment rejected', `${getU(db, a.userId)?.name || '—'} ${inr(a.amount)} — ${note.trim()}`, { type: 'user', id: a.userId });
  });
}

export function withdrawAdjustment(actor, id) {
  return run(actor, 'wallet.request', db => {
    const a = db.adjustments.find(x => x.id === id);
    if (!a || a.status !== 'pending') fail('Only pending requests can be withdrawn.');
    if (a.requestedBy !== actor.email && actor.role !== 'super_admin') fail('Only the requester can withdraw this.');
    Object.assign(a, { status: 'withdrawn', decidedBy: actor.email, decidedAt: Date.now() });
    audit(db, actor, 'Wallet adjustment withdrawn', `${getU(db, a.userId)?.name || '—'} ${inr(a.amount)}`, { type: 'user', id: a.userId });
  });
}
