# Deploying the API on AWS or GCP

The code is identical on both clouds. You build one Docker image and give it environment variables.
This page lists which managed service fills each slot and which variables to set.

## Service mapping

| Slot | AWS | GCP | Env vars |
|---|---|---|---|
| Container | ECS Fargate or App Runner | Cloud Run | `PORT` (Cloud Run sets it), `TRUST_PROXY=1` |
| PostgreSQL | RDS / Aurora PostgreSQL | Cloud SQL for PostgreSQL | `DATABASE_URL`, `DB_SSL`, `DB_SSL_CA` |
| Photos | S3 (+ CloudFront) | Cloud Storage (+ Cloud CDN) | `STORAGE_DRIVER=s3`, `S3_*` |
| Secrets | Secrets Manager → task env | Secret Manager → Cloud Run env | `JWT_SECRET`, `OTP_SECRET`, `JOBS_TOKEN`, DB password, provider keys |
| Scheduled jobs | EventBridge Scheduler | Cloud Scheduler | `JOBS_TOKEN` |
| Logs | CloudWatch | Cloud Logging | `LOG_FORMAT=json` / `gcp` |
| SMS, payments | Twilio / MSG91, Razorpay (same on both clouds) | Same as AWS | `SMS_DRIVER`, `PAYMENT_DRIVER`, keys |

## Every deploy, on either cloud

1. Build and push the image: `docker build -t <registry>/verdant-api:<git-sha> .`
2. Run the migration as a one-off task with the same image and env: `npm run db:migrate`.
   - On ECS, this is a one-off RunTask with the command overridden.
   - On GCP, this is a Cloud Run Job.
   - Knex takes a lock, so this is safe even if two deploys overlap.
3. Roll out the service.
   - Health checks: liveness `GET /health/live`, readiness `GET /health/ready` (it checks the DB).
   - On SIGTERM the server drains in-flight requests for up to 25 s.
4. First deploy only: run `npm run db:seed` once with `SEED_ADMIN_PASSWORD` set (12+ characters). The first admin must change it after signing in.

## AWS

1. **Database: RDS PostgreSQL** in private subnets.
   - Allow the security group from the ECS service only.
   - Set `DATABASE_URL=postgres://verdant:<pw>@<endpoint>:5432/verdant` and `DB_SSL=require`.
   - For full verification, set `DB_SSL=verify-full` and `DB_SSL_CA=/app/rds-ca.pem` (bake the RDS CA bundle into the image or mount it).
2. **Photos: an S3 bucket.**
   - Set `STORAGE_DRIVER=s3`, `S3_BUCKET`, and `S3_REGION=ap-south-1`.
   - Leave the S3 keys empty. The ECS task role needs `s3:PutObject`, `s3:DeleteObject` and `s3:ListBucket` on the bucket.
   - Make `products/*` publicly readable, or put CloudFront in front and set `S3_PUBLIC_BASE_URL=https://cdn.example.com`.
3. **Service: ECS Fargate behind an ALB** (or App Runner).
   - Container port 4000, `TRUST_PROXY=1`.
   - Load secrets from Secrets Manager in the task definition's `secrets` block.
4. **Jobs: EventBridge Scheduler** runs `auto-verify` every minute and `housekeeping` daily. Use either:
   - an ECS RunTask with the command `npm run job -- auto-verify`, or
   - an API destination that POSTs `https://api.example.com/internal/jobs/auto-verify` with `Authorization: Bearer $JOBS_TOKEN`.

## GCP

1. **Database: Cloud SQL for PostgreSQL.** Choose one connection method:
   - **Unix socket (simplest).** Attach the instance to the Cloud Run service, set `DATABASE_URL=postgres://verdant:<pw>@/verdant?host=/cloudsql/<project>:<region>:<instance>`, and set `DB_SSL=disable` (the socket is already encrypted).
   - **Private IP.** Set `DATABASE_URL=postgres://verdant:<pw>@10.x.x.x:5432/verdant` and `DB_SSL=require`.
2. **Photos: a Cloud Storage bucket** through its S3-compatible API.
   - Create an HMAC key under Cloud Storage → Settings → Interoperability.
   - Set `STORAGE_DRIVER=s3`, `S3_ENDPOINT=https://storage.googleapis.com`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY`.
   - Grant `allUsers` the Storage Object Viewer role on the bucket, or use Cloud CDN and set `S3_PUBLIC_BASE_URL`.
3. **Service: Cloud Run.**
   - Mount secrets as environment variables from Secret Manager.
   - Set `LOG_FORMAT=gcp` and `TRUST_PROXY=1`.
   - Size the pool: `DB_POOL_MAX` × max instances must stay below Cloud SQL's `max_connections`.
4. **Jobs: Cloud Scheduler** sends HTTP POSTs to `/internal/jobs/<name>` with header `Authorization: Bearer <JOBS_TOKEN>`. A Cloud Run Job running `npm run job -- <name>` also works.

## Supabase (current hosted database)

Supabase is used as plain PostgreSQL + S3-compatible storage. The app does **not** use Supabase Auth, the Data API (PostgREST) or the anon key — every request goes through this API.

1. **Database.** Use the **Session Pooler** URL (Dashboard → Connect → Session pooler):
   `postgresql://postgres.<ref>:<password>@aws-1-<region>.pooler.supabase.com:5432/postgres` with `DB_SSL=require`.
   - The direct host `db.<ref>.supabase.co` is IPv6-only; most home/office networks and many containers can't reach it.
   - Don't use the transaction pooler (port 6543): migrations and `SET statement_timeout` need session mode.
   - URL-encode special characters in the password (`@` → `%40`).
   - Keep `DB_POOL_MAX` × instances below the pooler's client limit (about 15 on small plans).
2. **Schema.** `npm run db:migrate`. Migration `…0004_lock_down_data_api` enables RLS on every table and revokes `anon`/`authenticated`, so the public anon key can never read users, wallets or OTPs. Keep the Data API off, or leave it on — it returns nothing either way.
3. **Bucket.** `npm run supabase:setup` creates the public `product-photos` bucket (3 MB, JPEG/PNG/WebP). Idempotent.
4. **Photos via S3.** Dashboard → Project Settings → Storage → **S3 Access Keys** → New key. Then set:
   `STORAGE_DRIVER=s3`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET=product-photos`, `S3_REGION=<project region>`, `S3_ENDPOINT=https://<ref>.storage.supabase.co/storage/v1/s3`, `S3_FORCE_PATH_STYLE=true`, `S3_PUBLIC_BASE_URL=https://<ref>.supabase.co/storage/v1/object/public/product-photos`.
5. **Tests never run here.** `npm test` refuses any database whose name lacks "test"; point `.env.test` at a local or separate database.

## Moving between clouds later

1. Dump and restore the database.
   - `pg_dump -Fc` from the old database, `pg_restore` into the new one.
   - Or use AWS DMS or GCP Database Migration Service for near-zero downtime.
2. Copy the photos bucket.
   - From S3 to GCS: GCS Storage Transfer Service.
   - From GCS to S3: `aws s3 sync` or DataSync.
   - If the photo URLs change host, update them with one SQL `replace()` on `products.images`, or keep a CDN hostname so they never change.
3. Point the env vars at the new services and deploy the same image. No code changes.

## Real-time and push

**How it works.** A Postgres trigger (`vv_emit_change`) runs `pg_notify` on every committed write. Each API instance keeps one extra database connection that LISTENs and forwards those events to its Server-Sent Events streams. New `notifications` rows are sent as Web Push by an outbox: rows are claimed with `FOR UPDATE SKIP LOCKED`, so any number of instances deliver each push exactly once.

**Database connection.** LISTEN needs a session-mode connection. That means one of: the direct connection, the Supabase Session Pooler (port 5432), RDS, or Cloud SQL. The transaction pooler (port 6543) and RDS Proxy pinning do not work. Count one extra connection per instance.

**Load balancers.**
- Streams send a heartbeat every `REALTIME_HEARTBEAT_SEC` (25 s), which keeps them under the AWS ALB 60 s idle timeout.
- Streams close after 30 min and clients reconnect on their own.
- Cloud Run: raise the request timeout to 3600 s.
- Cloud Run, and any platform that pauses idle CPU: either enable "CPU always allocated", or schedule the `push` job every minute.

**Web Push.**
- Set `PUSH_DRIVER=webpush` with `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (`npx web-push generate-vapid-keys`).
- Keep the keys forever. Rotating them invalidates every subscribed browser.
- The customer app must be served over HTTPS (localhost is exempt).
- iPhone users get pushes after adding the app to their Home Screen (iOS 16.4+).

**Catalogue photos.** Run `npm run catalog:sync` on every deploy. It uploads `assets/catalog/*.webp` to `catalog/` in the photo bucket. Only the slug is stored on a listing, and the URL is derived from `S3_PUBLIC_BASE_URL`, so moving buckets or clouds needs no data migration.

## Production checklist

- [ ] `NODE_ENV=production`. The server refuses to start with unsafe settings and lists them.
- [ ] Random `JWT_SECRET`, `OTP_SECRET` and `JOBS_TOKEN` (`openssl rand -base64 48`).
- [ ] `CORS_ORIGINS` set to the exact customer and admin URLs.
- [ ] `SMS_DRIVER` is twilio or msg91 (DLT template approved for India).
- [ ] `PAYMENT_DRIVER=razorpay`, with the webhook `https://api…/v1/payments/webhooks/razorpay` subscribed to `payment.captured` and `payment.failed`.
- [ ] `STORAGE_DRIVER=s3`, and `npm run catalog:sync` has run.
- [ ] `PUSH_DRIVER=webpush` with permanent VAPID keys; the customer app is served over HTTPS.
- [ ] `push` job scheduled every minute where idle CPU is paused (Cloud Run without "CPU always allocated").
- [ ] Automated DB backups and point-in-time recovery are on.
- [ ] `npm run check:env` passes inside the deployed environment.
- [ ] Add a WAF rate rule (AWS WAF / Cloud Armor) in front of `/v1/auth/*`. The built-in limiter only counts per instance; OTP abuse is also capped in the database.
