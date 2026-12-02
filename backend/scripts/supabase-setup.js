/* Supabase one-time setup (idempotent — safe to run on every deploy):  npm run supabase:setup

   Creates the Storage bucket the API writes product photos to, through the same
   DATABASE_URL (Supabase Storage keeps its bucket registry in storage.buckets).
   Nothing here runs on AWS/GCP: there the bucket is created with the cloud's own tooling.

     bucket     = S3_BUCKET (default "product-photos")
     public     = true   (product photos are public catalogue content; URLs are stable)
     size limit = UPLOAD_MAX_MB
     mime types = image/jpeg, image/png, image/webp (the API sniffs bytes; this is a second fence)

   Writes go through Supabase's S3-compatible endpoint with S3 access keys
   (Dashboard → Project Settings → Storage → S3 Access Keys). The anon key cannot
   write: there are no storage.objects policies for anon/authenticated. */
import pg from 'pg';
import config from '../src/config/index.js';

const bucket = config.S3_BUCKET || 'product-photos';
const mimes = ['image/jpeg', 'image/png', 'image/webp'];

const client = new pg.Client({ connectionString: config.DATABASE_URL, ssl: config.DB_SSL === 'disable' ? false : { rejectUnauthorized: config.DB_SSL === 'verify-full' } });
try {
  await client.connect();
  const { rowCount: isSupabase } = await client.query("select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets'");
  if (!isSupabase) throw new Error('this database has no storage.buckets table — it is not a Supabase project');

  const { rows } = await client.query(
    `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
     values ($1, $1, true, $2, $3)
     on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types
     returning (xmax = 0) as created`,
    [bucket, config.uploadMaxBytes, mimes]
  );
  console.log(`✓ Storage bucket "${bucket}" ${rows[0].created ? 'created' : 'up to date'} (public, ${config.UPLOAD_MAX_MB} MB, ${mimes.join(', ')})`);

  const ref = new URL(config.DATABASE_URL).username.split('.')[1] || new URL(config.DATABASE_URL).hostname.split('.')[1];
  if (ref) {
    console.log(`  S3_ENDPOINT=https://${ref}.storage.supabase.co/storage/v1/s3`);
    console.log(`  S3_PUBLIC_BASE_URL=https://${ref}.supabase.co/storage/v1/object/public/${bucket}`);
  }
} catch (e) {
  console.error(`✗ Supabase setup failed: ${e.message}`);
  process.exitCode = 1;
} finally { await client.end().catch(() => {}); }
