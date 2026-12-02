/* Product photos — one rule for every screen:
     1st photo = the platform's common catalogue photo for the crop (same for every grower)
     then      = the grower's own harvest photos
   The API sends this order as `gallery` (with `coverImage` = the catalogue photo).
   Offline / older API: fall back to the bundled catalogue picture for the crop name. */
import { getProducePhoto } from './produceImages';

export function productGallery(p) {
  if (!p) return [];
  if (Array.isArray(p.gallery) && p.gallery.length) return p.gallery;
  return [getProducePhoto(p.name, p.category), ...(Array.isArray(p.images) ? p.images : [])].filter(Boolean);
}

/** The photo used on cards, carts and deal rows. */
export const productCover = (p) => productGallery(p)[0] || null;

/** Label for a gallery slide: the first is the catalogue photo when the API says so. */
export const photoLabel = (p, i) => (i === 0 && (p?.coverImage || !p?.gallery) ? 'Catalogue photo' : "Grower's harvest photo");
