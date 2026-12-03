/* =====================================================================
   CONFIG — the single place the backend reads its environment.

   Everything that differs between laptop, AWS and GCP (database URL, file
   storage, SMS, payments, secrets) comes from environment variables, so moving
   clouds is a configuration change, never a code change.

   Load order (first wins, real environment variables always beat files):
     1. process.env (set by the platform: ECS task, Cloud Run, Secrets Manager…)
     2. .env.<NODE_ENV>.local   (your machine only, git-ignored)
     3. .env.<NODE_ENV>
     4. .env
   In the cloud there are usually no files at all — only (1).

   The schema below fails fast with a readable list of problems, and refuses
   unsafe settings in production (weak secrets, demo SMS/payments, wildcard CORS).
   ===================================================================== */
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const NODE_ENV = process.env.NODE_ENV || 'development';
for (const f of [`.env.${NODE_ENV}.local`, `.env.${NODE_ENV}`, '.env']) {
  const p = resolve(ROOT, f);
  if (existsSync(p)) dotenv.config({ path: p, quiet: true }); // dotenv never overrides already-set vars
}

const bool = (def) => z.preprocess(v => (v === undefined || v === '' ? def : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase())), z.boolean());
const int = (def, min = 0, max = Number.MAX_SAFE_INTEGER) => z.coerce.number().int().min(min).max(max).default(def);
const str = (def) => (def === undefined ? z.string().trim().optional().transform(v => v || undefined) : z.string().trim().default(def));
const list = z.string().default('').transform(s => s.split(',').map(x => x.trim()).filter(Boolean));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_NAME: str('verdant-vision-api'),
  HOST: str('0.0.0.0'),
  PORT: int(4000, 1, 65535),
  PUBLIC_URL: str('http://localhost:4000'),      // how clients reach this API (used for local upload links)
  TRUST_PROXY: str('loopback'),                   // behind a load balancer: number of hops, e.g. 1
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  LOG_FORMAT: z.enum(['pretty', 'json', 'gcp']).default('json'),
  CORS_ORIGINS: list,                             // comma-separated allow-list of frontend origins

  // ---- Database: any PostgreSQL 13+ (local, AWS RDS/Aurora, GCP Cloud SQL, Neon…) ----
  DATABASE_URL: z.string().default(''),
  DB_SSL: z.enum(['disable', 'require', 'verify-full']).default('disable'),
  DB_SSL_CA: str(),                               // PEM text or a file path (RDS/Cloud SQL CA bundle) for verify-full
  DB_POOL_MIN: int(0, 0, 50),
  DB_POOL_MAX: int(10, 1, 200),
  DB_STATEMENT_TIMEOUT_MS: int(15000, 0),

  // ---- Auth ----
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').default('local-dev-jwt-secret-change-in-production-32ch'),
  JWT_ISSUER: str('verdant-vision'),
  ACCESS_TOKEN_TTL: str('7d'),
  REFRESH_TOKEN_TTL_DAYS: int(30, 1, 365),
  ADMIN_REFRESH_TOKEN_TTL_HOURS: int(12, 1, 720),
  OTP_SECRET: z.string().min(16, 'OTP_SECRET must be at least 16 characters').default('local-dev-otp-secret-change-in-production-32ch'),
  OTP_LENGTH: int(4, 4, 8),
  OTP_TTL_SECONDS: int(300, 60, 3600),
  OTP_MAX_ATTEMPTS: int(5, 1, 20),
  OTP_RESEND_SECONDS: int(60, 0, 3600),
  OTP_DEV_ECHO: bool(true),                       // return the OTP in the API response (local testing only)
  ADMIN_MAX_FAILED_LOGINS: int(5, 1, 50),
  ADMIN_LOCK_MINUTES: int(15, 1, 1440),

  // ---- SMS (OTP delivery) ----
  SMS_DRIVER: z.enum(['console', 'twilio', 'msg91']).default('console'),
  TWILIO_ACCOUNT_SID: str(), TWILIO_AUTH_TOKEN: str(), TWILIO_FROM: str(),
  MSG91_AUTH_KEY: str(), MSG91_TEMPLATE_ID: str(),

  // ---- File storage (product photos) ----
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_DIR: str('./storage'),
  S3_BUCKET: str(), S3_REGION: str('ap-south-1'),
  S3_ENDPOINT: str(),                             // empty for AWS S3; https://storage.googleapis.com for GCS; MinIO/R2 URL
  S3_ACCESS_KEY_ID: str(), S3_SECRET_ACCESS_KEY: str(), // empty on AWS = use the task/instance IAM role
  S3_FORCE_PATH_STYLE: bool(false),
  S3_PUBLIC_BASE_URL: str(),                      // CDN or public bucket URL; empty = serve via signed URLs
  UPLOAD_MAX_MB: int(3, 1, 25),

  // ---- Push notifications (browser Web Push, VAPID) ----
  PUSH_DRIVER: z.enum(['none', 'webpush']).default('none'),
  VAPID_PUBLIC_KEY: str(), VAPID_PRIVATE_KEY: str(),
  VAPID_SUBJECT: str('mailto:admin@verdantvision.in'),  // contact push services can reach (mailto: or https:)

  // ---- Real-time change feed (Postgres LISTEN/NOTIFY → Server-Sent Events) ----
  REALTIME: bool(true),
  REALTIME_HEARTBEAT_SEC: int(25, 5, 300),        // keeps proxies (ALB 60 s, Cloud Run, nginx) from closing idle streams

  // ---- Payments (wallet top-ups) ----
  PAYMENT_DRIVER: z.enum(['demo', 'razorpay']).default('demo'),
  RAZORPAY_KEY_ID: str(), RAZORPAY_KEY_SECRET: str(), RAZORPAY_WEBHOOK_SECRET: str(),
  TOPUP_MIN: int(1, 1), TOPUP_MAX: int(10000, 1),

  // ---- Operations ----
  JOBS_TOKEN: str(),                              // bearer token for Cloud Scheduler / EventBridge → POST /internal/jobs/:name
  AUTH_RATE_LIMIT_PER_15M: int(20, 1),
  API_RATE_LIMIT_PER_MIN: int(300, 1),
  ALLOW_DEMO_IN_PRODUCTION: bool(false),
  DEMO_LOGIN: bool(false),                        // allow one-tap sign-in as seeded sample accounts (local demos only)          // staging only: permit console SMS + demo payments with NODE_ENV=production
  SEED_ADMIN_EMAIL: str('admin@verdantvision.in'),
  SEED_ADMIN_PASSWORD: str(),
  SEED_SAMPLE_DATA: bool(true)
}).superRefine((c, ctx) => {
  const bad = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
  if (c.STORAGE_DRIVER === 's3' && !c.S3_BUCKET) bad('S3_BUCKET', 'required when STORAGE_DRIVER=s3');
  if (c.SMS_DRIVER === 'twilio' && !(c.TWILIO_ACCOUNT_SID && c.TWILIO_AUTH_TOKEN && c.TWILIO_FROM)) bad('SMS_DRIVER', 'twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM');
  if (c.SMS_DRIVER === 'msg91' && !(c.MSG91_AUTH_KEY && c.MSG91_TEMPLATE_ID)) bad('SMS_DRIVER', 'msg91 needs MSG91_AUTH_KEY and MSG91_TEMPLATE_ID');
  if (c.PAYMENT_DRIVER === 'razorpay' && !(c.RAZORPAY_KEY_ID && c.RAZORPAY_KEY_SECRET && c.RAZORPAY_WEBHOOK_SECRET)) bad('PAYMENT_DRIVER', 'razorpay needs RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET');
  if (c.TOPUP_MIN > c.TOPUP_MAX) bad('TOPUP_MIN', 'must not exceed TOPUP_MAX');
  if (c.PUSH_DRIVER === 'webpush' && !(c.VAPID_PUBLIC_KEY && c.VAPID_PRIVATE_KEY)) bad('PUSH_DRIVER', 'webpush needs VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (generate: npx web-push generate-vapid-keys)');
  if (c.PUSH_DRIVER === 'webpush' && !/^(mailto:|https:)/.test(c.VAPID_SUBJECT)) bad('VAPID_SUBJECT', 'must start with mailto: or https:');
  if (c.NODE_ENV !== 'production') return;
  // Production guard rails: refuse to boot with settings that are only safe on a laptop.
  if (!c.DATABASE_URL) bad('DATABASE_URL', 'required in production');
  if (c.JWT_SECRET.length < 32 || /change-me|local-dev/i.test(c.JWT_SECRET)) bad('JWT_SECRET', 'use a random value of 32+ characters in production (openssl rand -base64 48)');
  if (c.OTP_SECRET.length < 32 || /change-me|local-dev/i.test(c.OTP_SECRET)) bad('OTP_SECRET', 'use a random value of 32+ characters in production');
  if (c.OTP_DEV_ECHO && !c.ALLOW_DEMO_IN_PRODUCTION) bad('OTP_DEV_ECHO', 'must be false in production (unless ALLOW_DEMO_IN_PRODUCTION=true)');
  if (c.DEMO_LOGIN && !c.ALLOW_DEMO_IN_PRODUCTION) bad('DEMO_LOGIN', 'signs in without an OTP; never enable it in production');
  if (!c.CORS_ORIGINS.length || c.CORS_ORIGINS.includes('*')) bad('CORS_ORIGINS', 'list the exact frontend origins in production');
  if (!c.ALLOW_DEMO_IN_PRODUCTION) {
    if (c.SMS_DRIVER === 'console') bad('SMS_DRIVER', 'console only logs OTPs; choose twilio or msg91 (or set ALLOW_DEMO_IN_PRODUCTION=true for staging)');
    if (c.PAYMENT_DRIVER === 'demo') bad('PAYMENT_DRIVER', 'demo credits wallets without payment; choose razorpay (or set ALLOW_DEMO_IN_PRODUCTION=true for staging)');
    if (c.STORAGE_DRIVER === 'local') bad('STORAGE_DRIVER', 'container disks are wiped on redeploy; use s3 (AWS S3 / GCS / R2) in production');
  }
  if (!c.JOBS_TOKEN || c.JOBS_TOKEN.length < 24) bad('JOBS_TOKEN', 'set a random token of 24+ characters so scheduled jobs can be triggered safely');
});

function load() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map(i => `  • ${i.path.join('.') || '(root)'}: ${i.message}`);
    const err = new Error(`Invalid configuration (${NODE_ENV}). Fix these environment variables:\n${lines.join('\n')}\nSee backend/.env.example for every option.`);
    err.code = 'CONFIG_INVALID';
    throw err;
  }
  const c = parsed.data;
  return Object.freeze({
    ...c,
    isProd: c.NODE_ENV === 'production',
    isTest: c.NODE_ENV === 'test',
    rootDir: ROOT,
    uploadMaxBytes: c.UPLOAD_MAX_MB * 1024 * 1024,
    trustProxy: /^\d+$/.test(c.TRUST_PROXY) ? Number(c.TRUST_PROXY) : c.TRUST_PROXY === 'true' ? true : c.TRUST_PROXY === 'false' ? false : c.TRUST_PROXY
  });
}

export const config = load();
export default config;
