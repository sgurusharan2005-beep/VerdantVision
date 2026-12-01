import { run, fail, getP, getU, audit, notify } from './core';

export function setFeatured(actor, ids, featured) {
  return run(actor, 'products.manage', db => {
    const list = ids.map(id => getP(db, id)).filter(Boolean);
    if (!list.length) fail('No listings selected.');
    if (featured && list.some(p => p.hidden)) fail('Hidden listings cannot be featured. Unhide them first.');
    list.forEach(p => { p.featured = featured; });
    audit(db, actor, featured ? 'Listing featured' : 'Listing unfeatured', list.map(p => `${p.name} by ${getU(db, p.sellerId)?.name || '—'}`).join('; '),
      list.length === 1 ? { type: 'product', id: list[0].id, userId: list[0].sellerId } : null);
    return list.length;
  });
}

export function hideListings(actor, ids, { reason, note = '' }) {
  return run(actor, 'products.manage', db => {
    const list = ids.map(id => getP(db, id)).filter(p => p && !p.hidden);
    if (!list.length) fail('Selected listings are already hidden.');
    if (!reason) fail('Choose a reason — the grower will see it.');
    const full = reason === 'Other' ? note.trim() : reason + (note.trim() ? ` — ${note.trim()}` : '');
    if (!full) fail('Describe the reason.');
    list.forEach(p => {
      p.hidden = true; p.featured = false; p.hiddenReason = full; p.hiddenAt = Date.now(); p.hiddenBy = actor.email;
      notify(db, p.sellerId, 'seller', '🙈', 'Listing hidden by admin', `Your ${p.name} listing was hidden: ${full}. Contact support for details.`, { product: p.id });
      audit(db, actor, 'Listing hidden', `${p.name} by ${getU(db, p.sellerId)?.name || '—'} — ${full}`, { type: 'product', id: p.id, userId: p.sellerId });
    });
    return list.length;
  });
}

export function unhideListings(actor, ids) {
  return run(actor, 'products.manage', db => {
    const list = ids.map(id => getP(db, id)).filter(p => p && p.hidden);
    if (!list.length) fail('Selected listings are not hidden.');
    list.forEach(p => {
      p.hidden = false; p.hiddenReason = null;
      notify(db, p.sellerId, 'seller', '👀', 'Listing visible again', `Your ${p.name} listing is visible to buyers again.`, { product: p.id });
      audit(db, actor, 'Listing unhidden', `${p.name} by ${getU(db, p.sellerId)?.name || '—'}`, { type: 'product', id: p.id, userId: p.sellerId });
    });
    return list.length;
  });
}
