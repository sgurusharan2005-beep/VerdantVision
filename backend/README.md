# Verdant Vision API

One Node.js backend for both frontends:
- the customer app: `verdant-vision-app/verdant-vision-react`
- the admin portal: `verdant-admin`

The backend runs on PostgreSQL and is cloud-neutral: moving between local, AWS and GCP means changing
environment variables, not code.

| Concern | Choice | How to switch clouds |
|---|---|---|
| Runtime | Node.js 20+, Express 5, one Docker image | Same image on ECS / App Runner / Cloud Run |
| Database | PostgreSQL 13+ via Knex migrations | `DATABASE_URL` (RDS, Aurora, Cloud SQL, Neon…) |
| Photos | Storage adapter, S3 API | `STORAGE_DRIVER=s3` + `S3_ENDPOINT` (S3, GCS, R2, MinIO) |
| OTP SMS | SMS adapter | `SMS_DRIVER=twilio \| msg91` |
| Payments | Payment adapter with idempotent credit | `PAYMENT_DRIVER=razorpay` |
| Secrets | Environment only | Secrets Manager / Secret Manager inject env |
| Jobs | Idempotent jobs, triggered from outside | EventBridge / Cloud Scheduler |
| Logs | JSON (pino) | `LOG_FORMAT=json` (CloudWatch) or `gcp` (Cloud Logging) |

## Run it locally

You need Node 20+ and PostgreSQL. Your machine already has PostgreSQL 18 listening on port 2005.

```bash
cd backend
npm install
# 1. Open .env and put your Postgres password into DATABASE_URL (it is git-ignored)
# 2. Create the database, tables, first admin and sample marketplace
npm run setup
# 3. Start the API with auto-reload
npm run dev          # → http://localhost:4000
npm run check:env    # verifies config, DB, storage — run it any time
```

- **Admin sign-in:** `npm run db:seed` creates the first super admin (`SEED_ADMIN_EMAIL`). Set `SEED_ADMIN_PASSWORD`, or the seed generates a random one and prints it once. Add other staff in the portal under Settings → Team.
- **Customer sign-in:** in development the OTP is returned in the API response (`OTP_DEV_ECHO=true`) and printed in the server log.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `npm start` | API with reload / production start |
| `npm run setup` | `db:create` + `db:migrate` + `db:seed` |
| `npm run db:migrate` · `db:rollback` · `db:status` | Schema migrations (run before each deploy) |
| `npm run db:seed` | First super admin. With `SEED_SAMPLE_DATA=true` (local development only) also made-up sample listings. Safe to re-run |
| `npm run db:reset` | Drop and rebuild the schema, then seed (refused in production) |
| `npm run db:import -- backup.json` | Import an admin-portal backup or the old customer localStorage JSON |
| `npm run job -- auto-verify` / `housekeeping` | Run a scheduled job once |
| `npm run check:env` | Validate config and every connection |
| `npm test` | 27 integration tests against a real Postgres. Uses `DATABASE_URL` from `.env.test`; the database name must contain "test" |

## Layout

```
src/
  config/        env schema (zod): one place, fails fast, production guard rails
  db/            Knex + pg (camelCase ↔ snake_case, ms timestamps), migrations/
  adapters/      storage (local | s3), sms (console | twilio | msg91), payments (demo | razorpay)
  domain/        constants (rules, RBAC: same as the admin portal), DTOs, ledger/notify/audit helpers
  middleware/    request id, auth (user / admin audiences), RBAC, rate limits, error shape
  modules/       auth, account, meta, products, deals, wallet, client (bootstrap, cart, community, crops), admin/*
  jobs/          auto-verify, housekeeping
scripts/         create-db, migrate, seed, import-backup, run-job, check-env
test/            integration tests (node:test + supertest)
docs/            API.md, DEPLOYMENT.md (AWS + GCP)
```

## Design decisions

- **Money is transactional.** Every fee, refund, commission, top-up and adjustment runs inside one DB transaction. The rows it touches are locked with `SELECT … FOR UPDATE`, and it writes a ledger row (`txns`) with `balance_after`. Concurrency is covered by tests:
  - two buyers racing for the last unit can't oversell it;
  - a double tap can't overdraw a wallet;
  - a top-up is credited exactly once.
- **The database enforces invariants** with CHECK constraints: valid statuses, stock ≥ 0, buyer wallet ≥ 0. It also enforces one real account per mobile number and unique payment ids.
- **Auth:**
  - **Customers** sign in with OTP. Codes are HMAC-hashed, limited to 5 attempts, single-use, and capped per hour.
  - **Staff** sign in with bcrypt passwords and are locked out after repeated failures.
  - **Access tokens** are short-lived JWTs with separate `user` / `admin` audiences.
  - **Refresh tokens** rotate on each use. If an old one is replayed, every session from that sign-in is revoked.
  - **Suspension and staff deactivation** take effect on the next request.
- **Admin rules live on the server.** RBAC, maker–checker wallet adjustments, the goodwill cap and audit logging are ported from `verdant-admin/src/services`.
- **Same data shapes as the apps.** DTOs return the JSON the frontends already use, so wiring is a data-adapter change, not a rewrite. `GET /v1/admin/snapshot` feeds the admin portal's existing client-side analytics during the move.
- **Production guard rails.** With `NODE_ENV=production` the server refuses to start if any of these is true:
  - secrets are weak or still placeholders;
  - CORS is a wildcard;
  - OTP echo, demo login, console SMS, demo payments or local disk storage is still on.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for AWS and GCP, and [docs/API.md](docs/API.md) for every endpoint.
