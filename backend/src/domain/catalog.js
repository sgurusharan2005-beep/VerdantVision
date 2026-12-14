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
  onion: { name: 'Onion', category: 'Vegetables', unit: 'kg', aliases: ['onion', 'vengayam', 'shallot'] },
  carrot: { name: 'Carrot', category: 'Vegetables', unit: 'kg', aliases: ['carrot'] },
  beans: { name: 'Beans', category: 'Vegetables', unit: 'kg', aliases: ['beans', 'avarakkai'] },
  beetroot: { name: 'Beetroot', category: 'Vegetables', unit: 'kg', aliases: ['beetroot', 'beet root'] },
  okra: { name: 'Ladies Finger', category: 'Vegetables', unit: 'kg', aliases: ['ladies finger', 'ladiesfinger', 'okra', 'vendakkai'] },
  drumstick: { name: 'Drumstick', category: 'Vegetables', unit: 'kg', aliases: ['drumstick', 'murungakkai'] },
  cabbage: { name: 'Cabbage', category: 'Vegetables', unit: 'kg', aliases: ['cabbage'] },
  cauliflower: { name: 'Cauliflower', category: 'Vegetables', unit: 'kg', aliases: ['cauliflower'] },
  capsicum: { name: 'Capsicum', category: 'Vegetables', unit: 'kg', aliases: ['capsicum', 'bell pepper', 'kudamilagai'] },
  bottle_gourd: { name: 'Bottle Gourd', category: 'Vegetables', unit: 'kg', aliases: ['bottle gourd', 'sorakkai'] },
  ridge_gourd: { name: 'Ridge Gourd', category: 'Vegetables', unit: 'kg', aliases: ['ridge gourd', 'peerkangai'] },
  bitter_gourd: { name: 'Bitter Gourd', category: 'Vegetables', unit: 'kg', aliases: ['bitter gourd', 'pavakkai'] },
  pumpkin: { name: 'Pumpkin', category: 'Vegetables', unit: 'kg', aliases: ['pumpkin', 'poosanikai'] },
  radish: { name: 'Radish', category: 'Vegetables', unit: 'kg', aliases: ['radish', 'mullangi'] },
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
/** Crops with a bundled photo in assets/catalog. The rest show only the grower's own photos. */
export const PHOTO_SLUGS = ['tomato', 'brinjal', 'potato', 'chilli', 'cucumber', 'spinach', 'keerai', 'lettuce', 'curry_leaves', 'coriander', 'mint', 'banana', 'papaya', 'guava', 'lemon', 'microgreens'];
export const catalogImageKey = slug => `catalog/${slug}.webp`;
export const isCatalogSlug = slug => typeof slug === 'string' && Object.hasOwn(CATALOG, slug);

/**
 * Resolve the catalogue entry for a listing. The title decides (longest alias first, so
 * "curry leaves" beats "leaves"): a slug the app picked earlier must not label an "Onion"
 * listing as tomato. The explicit slug is used only when the title names no known crop.
 * Returns null for crops not in the catalogue.
 */
const ALIASES = Object.entries(CATALOG)
  .flatMap(([slug, c]) => c.aliases.map(a => [a, slug]))
  .sort((a, b) => b[0].length - a[0].length);
export function resolveCatalogSlug(name, explicitSlug) {
  const n = String(name || '').toLowerCase();
  const byName = ALIASES.find(([alias]) => n.includes(alias))?.[1];
  return byName || (isCatalogSlug(explicitSlug) ? explicitSlug : null);
}

export const catalogImageUrl = slug => (PHOTO_SLUGS.includes(slug) ? publicUrl(catalogImageKey(slug)) : null);

/** Public catalogue for the apps' "what did you harvest?" picker. */
export const catalogList = () => CATALOG_SLUGS.map(slug => ({ slug, ...CATALOG[slug], image: catalogImageUrl(slug) }));
