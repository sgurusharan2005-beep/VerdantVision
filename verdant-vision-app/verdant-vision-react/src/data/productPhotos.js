/* Product photos — one rule for every screen: the grower's own photos. Only a listing without
   any gets a stand-in (the API's catalogue photo, or the bundled picture of that exact crop). */
import { getProducePhoto } from './produceImages';

export function productGallery(p) {
  if (!p) return [];
  if (p.images?.length) return p.images;
  if (p.gallery?.length) return p.gallery;
  return [getProducePhoto(p.name)];
}

/** The photo used on cards, carts and deal rows. */
export const productCover = (p) => productGallery(p)[0] || null;

/** Cover photo of the listing behind a deal or cart row, if it is still loaded. */
export const coverById = (db, productId) => productCover(db?.products?.find((p) => p.id === productId));

export const photoLabel = (p, i) => (p?.images?.length ? `Grower's photo ${i + 1}` : 'Sample photo');
