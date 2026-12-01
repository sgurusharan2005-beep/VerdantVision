/* Product photo verification — mirrors approveProduct/declineProduct in the marketplace. */
import { run, fail, getP, getU, audit, notify } from './core';
import { VERIFY_CHECKS } from '../data/constants';

const newVerifyId = () => 'VV-' + Math.floor(100000 + Math.random() * 899999);

export function approveProduct(actor, productId, { checks = {}, note = '' } = {}) {
  return run(actor, 'verify.manage', db => {
    const p = getP(db, productId);
    if (!p) fail('Product not found.');
    if (p.status !== 'pending') fail('This product is no longer waiting for review.');
    const missing = VERIFY_CHECKS.filter(c => !checks[c.key]);
    if (missing.length) fail('Complete every checklist item before approving.');
    const s = getU(db, p.sellerId);
    const review = { outcome: 'approved', by: actor.email, at: Date.now(), checks, note: note.trim() };
    p.reviews = [...(p.reviews || []), review];
    if (s?.demo) {
      // Sample sellers can't add a price themselves, so publish with sensible defaults (marketplace behaviour).
      Object.assign(p, { price: p.price || 50, qty: p.qty || 3, slots: p.slots?.length ? p.slots : ['morning', 'evening'], desc: p.desc || 'Freshly harvested from my terrace.', status: 'live' });
    } else {
      p.status = 'verified';
    }
    p.verifyAt = null; p.verifiedAt = Date.now(); p.verifyId ||= newVerifyId();
    if (s) {
      s.verification = 'verified';
      notify(db, s.id, 'seller', '🛡️', 'Verified Grower!', `Your ${p.name} photos passed verification. Add your price to publish.`, { product: p.id });
    }
    audit(db, actor, 'Verification approved', `${p.name} by ${s?.name || '—'}${note ? ` — ${note}` : ''}`, { type: 'product', id: p.id, userId: p.sellerId });
  });
}

/**
 * kind = 'changes' → seller is asked to re-upload better photos (fixable).
 * kind = 'reject'  → listing is not acceptable as-is.
 * Both use the marketplace's 'declined' status (which already drives the re-upload flow);
 * `reviewOutcome` keeps the distinction for reporting.
 */
export function declineProduct(actor, productId, { kind, reason, note = '' }) {
  return run(actor, 'verify.manage', db => {
    const p = getP(db, productId);
    if (!p) fail('Product not found.');
    if (p.status !== 'pending') fail('This product is no longer waiting for review.');
    if (!reason) fail('Choose a reason — the grower will see it.');
    if (reason.startsWith('Other') && note.trim().length < 5) fail('Add a short note explaining what to change.');
    const s = getU(db, p.sellerId);
    p.status = 'declined'; p.verifyAt = null;
    p.reviewOutcome = kind === 'reject' ? 'rejected' : 'changes_requested';
    p.declineReason = reason + (note.trim() ? ` — ${note.trim()}` : '');
    p.reviews = [...(p.reviews || []), { outcome: p.reviewOutcome, by: actor.email, at: Date.now(), reason, note: note.trim() }];
    if (s && !db.products.some(x => x.sellerId === s.id && ['verified', 'live', 'paused', 'soldout'].includes(x.status))) s.verification = 'none';
    if (s) {
      if (kind === 'reject') notify(db, s.id, 'seller', '🚫', 'Listing not approved', `We can't approve your ${p.name}: ${p.declineReason}. Contact support if you think this is a mistake.`, { product: p.id });
      else notify(db, s.id, 'seller', '📷', 'Photos need another look', `Please re-upload your ${p.name} photos: ${p.declineReason}.`, { product: p.id });
    }
    audit(db, actor, kind === 'reject' ? 'Verification rejected' : 'Verification changes requested', `${p.name} by ${s?.name || '—'} — ${p.declineReason}`, { type: 'product', id: p.id, userId: p.sellerId });
  });
}

export function setVerifyMode(actor, mode) {
  return run(actor, 'verify.manage', db => {
    if (!['auto', 'manual'].includes(mode)) fail('Unknown mode.');
    if (db.session.verifyMode === mode) return;
    db.session.verifyMode = mode;
    audit(db, actor, 'Verification mode changed', mode === 'auto' ? 'Automatic' : 'Manual review');
  });
}
