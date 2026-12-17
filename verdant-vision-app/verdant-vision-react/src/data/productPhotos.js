/* Product photos — one rule for every screen:
     1st photo = the platform's common studio/catalogue PNG for the crop (same for every grower)
     then      = the grower's own harvest photos */
import { getProducePhoto } from './produceImages';

export function productGallery(p) {
  if (!p) return [];
  return [getProducePhoto(p.name, p.category), ...(Array.isArray(p.images) ? p.images : [])].filter(Boolean);
}

/** The photo used on cards, carts and deal rows (always the studio PNG). */
export const productCover = (p) => productGallery(p)[0] || null;

/** Cover photo of the listing behind a deal or cart row, if it is still loaded. */
export const coverById = (db, productId) => productCover(db?.products?.find((p) => p.id === productId));

export const photoLabel = (p, i) => (i === 0 ? 'Studio View' : `Terrace Photo ${i}`);
