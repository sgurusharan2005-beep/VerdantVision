/* =====================================================================
   PRODUCE CATALOG — the common, platform-owned photo for each crop.

   Every listing of a crop shows the same catalogue photo first, then the
   grower's own photos (`gallery` in the product DTO). Buyers get a clean,
   consistent marketplace; the grower's photo still proves *their* harvest.

   Images live in object storage under catalog/<slug>.webp (uploaded by
   `npm run catalog:sync` from backend/assets/catalog), so the URL follows
   STORAGE_DRIVER/S3_* and moving clouds needs no data migration: only the
   slug is stored on products.catalog_slug and the URL is derived per request.

   Keep slugs in step with CATALOG in verdant-vision-react/src/data/constants.js.
   ===================================================================== */
import { publicUrl } from '../adapters/storage.js';

/** slug → { name, category, unit, aliases (lowercase keywords, English + Tamil transliteration) } */
export const CATALOG = Object.freeze({
  tomato: { name: 'Tomato', category: 'Vegetables', unit: 'kg', aliases: ['tomato', 'thakkali'] },
  brinjal: { name: 'Brinjal', category: 'Vegetables', unit: 'kg', aliases: ['brinjal', 'eggplant', 'kathiri', 'kathirikai'] },
  potato: { name: 'Potato', category: 'Vegetables', unit: 'kg', aliases: ['potato', 'urulai'] },
  chilli: { name: 'Green Chilli', category: 'Vegetables', unit: 'kg', aliases: ['chilli', 'chili', 'milagai'] },
  cucumber: { name: 'Cucumber', category: 'Vegetables', unit: 'kg', aliases: ['cucumber', 'vellarikkai', 'vellari'] },
  spinach: { name: 'Spinach', category: 'Leafy Greens', unit: 'bunch', aliases: ['spinach', 'palak', 'pasalai'] },
  keerai: { name: 'Amaranthus (Keerai)', category: 'Leafy Greens', unit: 'bunch', aliases: ['keerai', 'amaranth', 'amaranthus'] },
  lettuce: { name: 'Lettuce', category: 'Leafy Greens', unit: 'bunch', aliases: ['lettuce', 'salad leaves'] },
  curry_leaves: { name: 'Curry Leaves', category: 'Herbs', unit: 'bunch', aliases: ['curry leaf', 'curry leaves', 'karuveppilai'] },
  coriander: { name: 'Coriander', category: 'Herbs', unit: 'bunch', aliases: ['coriander', 'cilantro', 'kothamalli', 'kothumalli'] },
  mint: { name: 'Mint', category: 'Herbs', unit: 'bunch', aliases: ['mint', 'pudina'] },
  banana: { name: 'Banana', category: 'Fruits', unit: 'dozen', aliases: ['banana', 'valaipazham', 'valai', 'poovan'] },
  papaya: { name: 'Papaya', category: 'Fruits', unit: 'kg', aliases: ['papaya', 'pappali'] },
  guava: { name: 'Guava', category: 'Fruits', unit: 'kg', aliases: ['guava', 'koyya'] },
  lemon: { name: 'Lemon', category: 'Fruits', unit: 'kg', aliases: ['lemon', 'lime', 'elumichai'] },
  microgreens: { name: 'Microgreens', category: 'Microgreens', unit: 'box (100 g)', aliases: ['microgreen', 'micro green'] }
});

export const CATALOG_SLUGS = Object.keys(CATALOG);
export const catalogImageKey = slug => `catalog/${slug}.webp`;
export const isCatalogSlug = slug => typeof slug === 'string' && Object.hasOwn(CATALOG, slug);

/**
 * Resolve the catalogue entry for a listing: an explicit slug from the app wins,
 * otherwise match the listing title against aliases (longest alias first, so
 * "curry leaves" beats "leaves"). Returns null for crops not in the catalogue.
 */
const ALIASES = Object.entries(CATALOG)
  .flatMap(([slug, c]) => c.aliases.map(a => [a, slug]))
  .sort((a, b) => b[0].length - a[0].length);
export function resolveCatalogSlug(name, explicitSlug) {
  if (isCatalogSlug(explicitSlug)) return explicitSlug;
  const n = String(name || '').toLowerCase();
  return ALIASES.find(([alias]) => n.includes(alias))?.[1] || null;
}

export const catalogImageUrl = slug => (isCatalogSlug(slug) ? publicUrl(catalogImageKey(slug)) : null);

/** Public catalogue for the apps' "what did you harvest?" picker. */
export const catalogList = () => CATALOG_SLUGS.map(slug => ({ slug, ...CATALOG[slug], image: catalogImageUrl(slug) }));
