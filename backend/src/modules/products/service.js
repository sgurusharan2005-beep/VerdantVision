/* Listings: photo verification → price → live, mirroring the marketplace flow.
   draft → pending (photo check) → verified (add price) → live ⇄ paused, live → soldout (stock 0)
                 ↘ declined (re-upload photos) */
import db from '../../db/index.js';
import config from '../../config/index.js';
import { newId, newVerifyId } from '../../lib/util.js';
import { rule, validation, notFound } from '../../lib/errors.js';
import { notify, getSetting } from '../../domain/common.js';
import { storage, sniffImage } from '../../adapters/storage.js';
import { resolveCatalogSlug } from '../../domain/catalog.js';

const AUTO_VERIFY_MS = 5200; // same delay as the marketplace's automatic check

/** After photos pass: go straight to live when the grower already gave price + pickup slots
    (one-step "add produce" form), otherwise wait in 'verified' for the price step. */
export const statusAfterVerify = p => (Number(p.price) > 0 && (p.slots || []).length ? (Number(p.qty) > 0 ? 'live' : 'soldout') : 'verified');

/**
 * Accept product images as either URLs already in our storage, or `data:image/…;base64,…`
 * strings (what the current customer app produces) — those are uploaded here, so the app can
 * move to the API without changing its photo code. Anything else is rejected.
 */
export async function ingestImages(userId, images) {
  const s = await storage();
  const out = [];
  for (const img of images) {
    if (typeof img !== 'string') throw validation('Invalid image.');
    if (img.startsWith(`${s.baseUrl}/catalog/`)) continue; // the common catalogue photo is added by the API, never stored per listing
    if (img.startsWith(`${s.baseUrl}/`)) { out.push(img); continue; }
    const m = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(img);
    if (!m) throw validation('Images must be uploaded photos.', { fields: { images: 'Upload the photo again.' } });
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > config.uploadMaxBytes) throw validation(`Each photo must be under ${config.UPLOAD_MAX_MB} MB.`);
    const kind = sniffImage(buf);
    if (!kind) throw validation('Only JPEG, PNG or WebP photos are allowed.');
    const { url } = await s.put(`products/${userId}/${newId('img')}.${kind.ext}`, buf, kind.type);
    out.push(url);
  }
  return out;
}

/** Approve listings whose automatic verification time has passed (lazy, plus the auto-verify job). */
export async function settleAutoVerify(sellerId = null) {
  const due = await db('products').where({ status: 'pending', verifyMode: 'auto' }).where('verifyAt', '<=', new Date())
    .modify(q => sellerId && q.where({ sellerId })).select('id');
  for (const { id } of due) {
    await db.transaction(async trx => {
      const p = await trx('products').where({ id, status: 'pending' }).forUpdate().first();
      if (!p) return;
      await trx('products').where({ id }).update({ status: statusAfterVerify(p), verifyAt: null, verifiedAt: trx.fn.now(), verifyId: p.verifyId || newVerifyId(), updatedAt: trx.fn.now() });
      await trx('users').where({ id: p.sellerId }).update({ verification: 'verified', updatedAt: trx.fn.now() });
      await notify(trx, p.sellerId, 'seller', '🛡️', 'Verified Grower!', statusAfterVerify(p) === 'verified'
        ? `Your ${p.name} photos passed verification. Add your price to publish.` : `Your ${p.name} photos passed verification and the listing is live.`, { product: p.id });
    });
  }
  return due.length;
}

/** Create or update the photo/details step. In manual mode (the default) staff review every new
    listing and every photo change. In automatic mode verified growers skip the check. */
export async function submitDetails(user, input, productId = null) {
  const images = await ingestImages(user.id, input.images);
  if (!images.length) throw validation('Add at least one photo of your own harvest.', { fields: { images: 'Upload a photo you took.' } });
  const mode = await getSetting(db, 'verifyMode');
  return db.transaction(async trx => {
    let p = productId ? await trx('products').where({ id: productId, sellerId: user.id }).forUpdate().first() : null;
    if (productId && !p) throw notFound('Listing');
    if (p && p.status === 'pending') throw rule('These photos are already being checked.');
    const previous = p;
    const fields = {
      name: input.name, category: input.category, emoji: input.emoji, images: JSON.stringify(images),
      catalogSlug: resolveCatalogSlug(input.name, input.catalogSlug),
      harvestDate: new Date(input.harvestDate), pesticideFree: true, methods: JSON.stringify(input.methods), updatedAt: trx.fn.now(),
      // Optional price step sent together with the photos (one-step form).
      ...(input.price ? { price: input.price, qty: input.qty ?? 0, slots: JSON.stringify(input.slots || []), description: input.desc ?? '' } : {})
    };
    if (!p) [p] = await trx('products').insert({ id: newId('p'), sellerId: user.id, unit: input.unit, status: 'draft', ...fields }).returning('*');
    else [p] = await trx('products').where({ id: p.id }).update(fields).returning('*');

    const keepsLiveState = ['live', 'paused', 'soldout'].includes(p.status);
    // Photos a reviewer has already seen don't need a second look.
    const unreviewed = !previous || !['verified', 'live', 'paused', 'soldout'].includes(previous.status)
      || images.some(img => !(previous.images || []).includes(img));
    if (mode === 'auto' ? user.verification === 'verified' : !unreviewed) {
      if (!keepsLiveState) {
        [p] = await trx('products').where({ id: p.id }).update({ status: statusAfterVerify(p), verifyId: p.verifyId || newVerifyId() }).returning('*');
        if (p.status === 'live') await notify(trx, user.id, 'seller', '🟢', 'Listing published', `${p.name} at ₹${p.price}/${p.unit} is live for buyers nearby.`, { product: p.id });
      }
    } else {
      [p] = await trx('products').where({ id: p.id }).update({
        status: 'pending', submittedAt: trx.fn.now(), verifyMode: mode, declineReason: null, reviewOutcome: null,
        verifyAt: mode === 'auto' ? new Date(Date.now() + AUTO_VERIFY_MS) : null
      }).returning('*');
      // A verified grower keeps the badge while a new listing waits.
      if (user.verification !== 'verified') await trx('users').where({ id: user.id }).update({ verification: 'pending', updatedAt: trx.fn.now() });
      if (mode !== 'auto') await notify(trx, user.id, 'seller', '🛡️', 'Photos submitted', `Your ${p.name} photos are in the manual verification queue.`, { product: p.id });
    }
    return p;
  });
}

/** Price, stock and pickup slots → live (first publish) or an update to a live listing. */
export async function publish(user, productId, input) {
  return db.transaction(async trx => {
    const p = await trx('products').where({ id: productId, sellerId: user.id }).forUpdate().first();
    if (!p) throw notFound('Listing');
    if (!['verified', 'live', 'paused', 'soldout'].includes(p.status)) throw rule('Photos must be verified before you can set a price.');
    if (p.hidden) throw rule('This listing was hidden by our team. Contact support.');
    const wasLive = ['live', 'paused', 'soldout'].includes(p.status);
    const status = p.status === 'paused' ? 'paused' : input.qty > 0 ? 'live' : 'soldout';
    const [row] = await trx('products').where({ id: p.id }).update({
      price: input.price, qty: input.qty, unit: input.unit || p.unit, slots: JSON.stringify(input.slots), description: input.desc,
      status, ...(wasLive ? {} : { createdAt: trx.fn.now() }), updatedAt: trx.fn.now()
    }).returning('*');
    if (!wasLive) await notify(trx, user.id, 'seller', '🟢', 'Listing published', `${row.name} at ₹${row.price}/${row.unit} is live for buyers nearby.`, { product: row.id });
    return row;
  });
}

export async function setPaused(user, productId, paused) {
  return db.transaction(async trx => {
    const p = await trx('products').where({ id: productId, sellerId: user.id }).forUpdate().first();
    if (!p) throw notFound('Listing');
    if (p.pausedByAdmin) throw rule('This listing was paused by our team. Contact support.');
    if (paused && p.status !== 'live') throw rule('Only live listings can be paused.');
    if (!paused && p.status !== 'paused') throw rule('This listing is not paused.');
    const [row] = await trx('products').where({ id: p.id }).update({ status: paused ? 'paused' : p.qty > 0 ? 'live' : 'soldout', updatedAt: trx.fn.now() }).returning('*');
    return row;
  });
}

/** Add stock to a listing; a sold-out listing goes live again. */
export async function restock(user, productId, addQty) {
  return db.transaction(async trx => {
    const p = await trx('products').where({ id: productId, sellerId: user.id }).forUpdate().first();
    if (!p) throw notFound('Listing');
    if (!['live', 'paused', 'soldout'].includes(p.status)) throw rule('Publish the listing before adding stock.');
    const qty = Math.round((Number(p.qty) + addQty) * 100) / 100;
    const [row] = await trx('products').where({ id: p.id }).update({ qty, ...(p.status === 'soldout' && qty > 0 ? { status: 'live' } : {}), updatedAt: trx.fn.now() }).returning('*');
    return row;
  });
}

export async function removeListing(user, productId) {
  return db.transaction(async trx => {
    const p = await trx('products').where({ id: productId, sellerId: user.id }).forUpdate().first();
    if (!p) throw notFound('Listing');
    const open = await trx('deals').where({ productId: p.id }).whereIn('status', ['pending', 'accepted']).first('id');
    if (open) throw rule('Finish or cancel the open deals on this listing first.');
    await trx('products').where({ id: p.id }).del();
  });
}
