/* =====================================================================
   FILE STORAGE adapter (product photos).  STORAGE_DRIVER=local | s3

   • local — files on disk under STORAGE_LOCAL_DIR, served by this API at /files/…
             Development only: container disks are wiped on every deploy.
   • s3    — any S3-compatible object store, chosen purely by env:
               AWS S3 ............ S3_BUCKET + S3_REGION (credentials from the IAM role)
               GCP Cloud Storage . S3_ENDPOINT=https://storage.googleapis.com + HMAC keys
                                   (S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY from "Interoperability")
               MinIO / R2 ........ S3_ENDPOINT + keys (+ S3_FORCE_PATH_STYLE=true for MinIO)

   Interface: put(key, buffer, contentType) → { key, url }, url(key), baseUrl, remove(key), health().

   Product photos are public content, so URLs are stable (no expiring signatures, safe to
   store in the database). Make the bucket — or just its products/ prefix — publicly
   readable, or put a CDN in front and set S3_PUBLIC_BASE_URL (CloudFront / Cloud CDN).
   Without it the URL is derived: AWS virtual-hosted URL, or <S3_ENDPOINT>/<bucket>.
   ===================================================================== */
import { mkdir, writeFile, unlink, access } from 'node:fs/promises';
import { resolve, dirname, sep } from 'node:path';
import config from '../config/index.js';

const trim = s => s.replace(/\/+$/, '');

/** Public base URL for stored objects. Pure config, so it's usable synchronously (DTOs). */
export const storageBaseUrl = () => (config.STORAGE_DRIVER === 's3'
  ? trim(config.S3_PUBLIC_BASE_URL || (config.S3_ENDPOINT ? `${trim(config.S3_ENDPOINT)}/${config.S3_BUCKET}` : `https://${config.S3_BUCKET}.s3.${config.S3_REGION}.amazonaws.com`))
  : `${trim(config.PUBLIC_URL)}/files`);
export const publicUrl = key => `${storageBaseUrl()}/${key}`;

function localDriver() {
  const root = resolve(config.rootDir, config.STORAGE_LOCAL_DIR);
  const baseUrl = storageBaseUrl();
  const full = key => {
    const p = resolve(root, key);
    if (!p.startsWith(root + sep)) throw new Error('Invalid storage key'); // no path traversal
    return p;
  };
  return {
    name: 'local',
    root,
    baseUrl,
    url: key => `${baseUrl}/${key}`,
    async put(key, body) {
      const p = full(key);
      await mkdir(dirname(p), { recursive: true });
      await writeFile(p, body);
      return { key, url: this.url(key) };
    },
    async remove(key) { await unlink(full(key)).catch(() => {}); },
    async health() { await mkdir(root, { recursive: true }); await access(root); return true; }
  };
}

async function s3Driver() {
  const { S3Client, PutObjectCommand, DeleteObjectCommand, HeadBucketCommand } = await import('@aws-sdk/client-s3');
  const client = new S3Client({
    region: config.S3_REGION,
    ...(config.S3_ENDPOINT ? { endpoint: config.S3_ENDPOINT } : {}),
    forcePathStyle: config.S3_FORCE_PATH_STYLE,
    ...(config.S3_ACCESS_KEY_ID ? { credentials: { accessKeyId: config.S3_ACCESS_KEY_ID, secretAccessKey: config.S3_SECRET_ACCESS_KEY } } : {})
  });
  const Bucket = config.S3_BUCKET;
  const baseUrl = storageBaseUrl();
  return {
    name: 's3',
    baseUrl,
    url: key => `${baseUrl}/${key}`,
    async put(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType, CacheControl: 'public, max-age=31536000, immutable' }));
      return { key, url: this.url(key) };
    },
    async remove(key) { await client.send(new DeleteObjectCommand({ Bucket, Key: key })).catch(() => {}); },
    async health() { await client.send(new HeadBucketCommand({ Bucket })); return true; }
  };
}

let driver;
export async function storage() {
  driver ||= config.STORAGE_DRIVER === 's3' ? await s3Driver() : localDriver();
  return driver;
}

/* ---------- Image helpers ---------- */
const SIGNATURES = [
  { type: 'image/jpeg', ext: 'jpg', test: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/png', ext: 'png', test: b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { type: 'image/webp', ext: 'webp', test: b => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' }
];
/** Identify an image by its bytes (never trust the declared Content-Type). */
export const sniffImage = buf => (buf?.length > 12 ? SIGNATURES.find(s => s.test(buf)) || null : null);
