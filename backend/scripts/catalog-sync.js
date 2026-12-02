/* Upload the common crop photos to object storage:  npm run catalog:sync

   backend/assets/catalog/<slug>.webp → <storage>/catalog/<slug>.webp
   Uses the storage adapter, so it targets whatever STORAGE_DRIVER/S3_* point at
   (local disk, Supabase Storage, AWS S3, GCS). Idempotent; run it on every deploy
   or whenever a catalogue photo changes. Uploads are cached for a year, so to
   change a photo for good, keep the slug and the CDN/browser cache will roll over
   within its max-age (or bump the file name in catalog.js). */
import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import config from '../src/config/index.js';
import { storage } from '../src/adapters/storage.js';
import { CATALOG_SLUGS, catalogImageKey } from '../src/domain/catalog.js';

const dir = resolve(config.rootDir, 'assets/catalog');
const s = await storage();
let ok = 0, missing = [];
for (const slug of CATALOG_SLUGS) {
  const file = resolve(dir, `${slug}.webp`);
  try { await access(file); } catch { missing.push(slug); continue; }
  const { url } = await s.put(catalogImageKey(slug), await readFile(file), 'image/webp');
  ok++;
  console.log(`  ✓ ${slug.padEnd(14)} ${url}`);
}
console.log(`✓ ${ok}/${CATALOG_SLUGS.length} catalogue photos uploaded to ${s.name} storage`);
if (missing.length) { console.error(`✗ Missing files in assets/catalog: ${missing.join(', ')}`); process.exitCode = 1; }
