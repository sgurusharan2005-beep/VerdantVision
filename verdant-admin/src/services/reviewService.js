/* Review moderation. Hidden reviews keep their star rating (it reflects a real deal) but the text is removed from public view. */
import { run, fail, audit, getD, notify } from './core';

export function hideReview(actor, dealId, reason) {
  return run(actor, 'reviews.moderate', db => {
    const d = getD(db, dealId);
    if (!d?.rated) fail('Review not found.');
    if (d.reviewHidden) fail('This review is already hidden.');
    if (String(reason || '').trim().length < 5) fail('Give a reason (at least 5 characters).');
    d.reviewHidden = { by: actor.email, at: Date.now(), reason: reason.trim() };
    d.reviewChecked = { by: actor.email, at: Date.now() };
    notify(db, d.buyerId, 'buyer', '🙈', 'Your review was hidden', `Your review of ${d.name} was hidden because it didn't follow our review guidelines: ${reason.trim()}`);
    audit(db, actor, 'Review hidden', `${d.rated}★ on ${d.name} — ${reason.trim()}`, { type: 'deal', id: d.id });
  });
}
export function restoreReview(actor, dealId) {
  return run(actor, 'reviews.moderate', db => {
    const d = getD(db, dealId);
    if (!d?.reviewHidden) fail('This review is not hidden.');
    d.reviewHidden = null;
    audit(db, actor, 'Review restored', `${d.rated}★ on ${d.name}`, { type: 'deal', id: d.id });
  });
}
export function markReviewed(actor, dealIds) {
  return run(actor, 'reviews.moderate', db => {
    let n = 0;
    dealIds.forEach(id => { const d = getD(db, id); if (d?.rated && !d.reviewChecked) { d.reviewChecked = { by: actor.email, at: Date.now() }; n++; } });
    if (!n) fail('Nothing to mark.');
    audit(db, actor, 'Reviews marked as checked', `${n} review(s)`);
    return n;
  });
}
