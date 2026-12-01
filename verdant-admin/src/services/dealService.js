import { run, fail, getD, getU, getP, audit, notify, addTxn, round2, inr } from './core';
import { shortId, uid } from '../lib/format';

/** Support cancels an open deal: full fee refund, reserved stock released, both parties notified. */
export function adminCancelDeal(actor, dealId, reason) {
  return run(actor, 'deals.manage', db => {
    const d = getD(db, dealId);
    if (!d) fail('Deal not found.');
    if (!['pending', 'accepted'].includes(d.status)) fail(`A ${d.status} deal can't be cancelled.`);
    if (!reason || reason.trim().length < 5) fail('Give a reason — both parties will see it.');
    const b = getU(db, d.buyerId), p = getP(db, d.productId);
    if (d.status === 'accepted' && p) { p.qty = round2(p.qty + d.qty); if (p.status === 'soldout') p.status = 'live'; }
    const refund = round2(d.fee - (d.refund || 0));
    d.status = 'cancelled'; d.cancelledBy = 'admin'; d.closedAt = Date.now(); d.refund = d.fee; d.cancelReason = reason.trim();
    if (b && refund > 0) {
      b.buyerWallet = round2((b.buyerWallet || 0) + refund);
      addTxn(db, b.id, 'buyer', refund, `Refund · deal cancelled by support (${d.name})`, { dealId: d.id });
    }
    notify(db, d.buyerId, 'buyer', '🛑', 'Deal cancelled by support', `${reason.trim()}. ${inr(refund)} refunded to your wallet.`, { deal: d.id });
    notify(db, d.sellerId, 'seller', '🛑', 'Deal cancelled by support', `The deal for ${d.name} was cancelled: ${reason.trim()}.`, { deal: d.id });
    if (d.dispute && !d.dispute.resolvedAt) Object.assign(d.dispute, { resolvedAt: Date.now(), resolvedBy: actor.email, resolution: 'Deal cancelled and refunded' });
    audit(db, actor, 'Deal cancelled by admin', `${shortId(d.id)} ${d.name} ${inr(d.amount)} — ${reason.trim()} · refund ${inr(refund)}`, { type: 'deal', id: d.id });
  });
}

export function flagDispute(actor, dealId, reason) {
  return run(actor, 'deals.flag', db => {
    const d = getD(db, dealId);
    if (!d) fail('Deal not found.');
    if (d.dispute && !d.dispute.resolvedAt) fail('This deal already has an open dispute.');
    if (!reason || reason.trim().length < 5) fail('Describe the dispute.');
    d.dispute = { reason: reason.trim(), by: actor.email, at: Date.now() };
    audit(db, actor, 'Deal flagged as disputed', `${shortId(d.id)} — ${reason.trim()}`, { type: 'deal', id: d.id });
  });
}

export function resolveDispute(actor, dealId, resolution) {
  return run(actor, 'deals.flag', db => {
    const d = getD(db, dealId);
    if (!d?.dispute || d.dispute.resolvedAt) fail('No open dispute on this deal.');
    if (!resolution || resolution.trim().length < 5) fail('Describe how it was resolved.');
    Object.assign(d.dispute, { resolvedAt: Date.now(), resolvedBy: actor.email, resolution: resolution.trim() });
    audit(db, actor, 'Dispute resolved', `${shortId(d.id)} — ${resolution.trim()}`, { type: 'deal', id: d.id });
  });
}

export function addDealNote(actor, dealId, text) {
  return run(actor, 'deals.view', db => {
    const d = getD(db, dealId);
    if (!d) fail('Deal not found.');
    if (text.trim().length < 3) fail('Write a note first.');
    d.adminNotes = [{ id: uid('note'), by: actor.email, at: Date.now(), text: text.trim() }, ...(d.adminNotes || [])];
    audit(db, actor, 'Note added to deal', shortId(d.id), { type: 'deal', id: d.id });
  });
}
