# Software Requirements Specification (SRS)

## Verdant Vision: Community Marketplace for Home-Grown Produce

| | |
|---|---|
| **Document version** | 1.0 |
| **Date** | 2026-12-09 |
| **Basis** | Reverse-engineered from the repository source (backend, customer app, admin portal, landing page, migrations, tests, docs) |
| **Standard followed** | Structure based on IEEE 830 / ISO/IEC/IEEE 29148 |
| **Status** | Draft for review |

Requirement IDs use the form `FR-<area>-<n>` (functional), `NFR-<area>-<n>` (non-functional), `BR-<n>` (business rule). Items marked **[Observed]** describe what the code does today. Items marked **[Gap]** are risks, inconsistencies or missing pieces found during analysis (collected in §13).

---

## Table of contents

1. Introduction
2. Overall description
3. System architecture
4. User classes and roles
5. Business rules
6. Functional requirements
7. External interface requirements
8. Data requirements
9. Non-functional requirements
10. Configuration and deployment requirements
11. Background jobs and real-time behaviour
12. Verification: existing test coverage
13. Findings, gaps and recommendations
14. Appendices

---

## 1. Introduction

### 1.1 Purpose
This document specifies the requirements of **Verdant Vision**, a hyper-local marketplace where terrace and backyard growers in Chennai sell pesticide-free produce to nearby buyers. It is meant for developers, testers, product owners and operations staff who need a single reference for what the system does and the rules it enforces.

### 1.2 Scope
Verdant Vision consists of four deliverables in one repository:

| # | Component | Folder | Technology |
|---|---|---|---|
| 1 | **API server** (system of record) | `backend/` | Node.js 20+, Express 5, PostgreSQL 13+, Knex, Zod |
| 2 | **Customer app** (buyers and growers) | `verdant-vision-app/verdant-vision-react/` | React 19, Vite 8, GSAP, installable PWA |
| 3 | **Admin portal** (staff operations console) | `verdant-admin/` | React 19, Vite 8, React Router 7, Recharts, Leaflet |
| 4 | **Marketing landing page** | `landing-page/` | Static HTML, CSS and JS |

The repository also holds two legacy artefacts: `verdant-vision-app/verdant-vision-app/` (a single-file, browser-only PWA prototype) and `verdant-vision-react-app.html` (a single-file build). They are not part of the current architecture (see §13).

The platform **does not process the sale payment itself**. Buyers pay growers directly at handover. The platform earns money from a small per-request fee charged to the buyer and a commission charged to the grower on completed deals, both settled through in-app prepaid wallets.

### 1.3 Definitions

| Term | Meaning |
|---|---|
| **Grower / seller** | A user who lists produce for sale |
| **Buyer** | A user who requests produce |
| **Deal** | A buyer's request to purchase a quantity of one listing; the unit of transaction |
| **Deal fee** | Amount charged to the buyer's wallet when a deal request is sent (default ₹2) |
| **Commission** | Percentage of the deal amount taken from the grower's wallet after the buyer confirms receipt (default 15%) |
| **Wallet** | Prepaid balance. Each user has two: a buyer wallet and a seller wallet |
| **Listing / product** | A grower's offer of produce with photos, price, quantity and pickup slots |
| **Verification** | Photo check that a listing is genuinely home-grown |
| **Maker–checker** | Two-person control: one admin requests a wallet adjustment, a different admin approves it |
| **RBAC** | Role-based access control |
| **OTP** | One-time passcode sent by SMS |
| **SSE** | Server-Sent Events (one-way server-to-browser stream) |
| **Catalogue** | The set of common crop photos shipped with the backend |
| **Grow Hub** | Customer-app feature for tracking one's own crops |

### 1.4 References
Repository files: `README.md`, `backend/README.md`, `backend/docs/API.md`, `backend/docs/DEPLOYMENT.md`, `verdant-admin/README.md`, `verdant-vision-app/verdant-vision-app/README.md`, migrations `…0001` to `…0006`, `backend/test/*.test.js`.

> The file `AGENTS.md` found in the parent `Downloads` folder describes a different product (SenseUs, a workplace-training app). It is unrelated to Verdant Vision and was not used.

---

## 2. Overall description

### 2.1 Product perspective
A three-tier web system. Both front ends are thin clients over one REST/JSON API (`/v1`). PostgreSQL is the only datastore; product photos live in S3-compatible object storage (or local disk in development). Real-time updates reach clients through Server-Sent Events driven by PostgreSQL `LISTEN/NOTIFY`.

```
 Landing page ──(links with ?intent=buy|sell|support|install)──┐
                                                               v
 Customer PWA (buyers + growers) ──┐
                                   ├── HTTPS /v1 ──> API (Express) ──> PostgreSQL
 Admin portal (staff) ─────────────┘        │  ^                       (+ LISTEN/NOTIFY)
                                            │  └── SSE streams (guest / user / staff)
                                            ├──> Object storage (S3 / GCS / R2 / MinIO / local)
                                            ├──> SMS provider (console / Twilio / MSG91)
                                            ├──> Payment provider (demo / Razorpay)
                                            └──> Web Push (VAPID)
```

### 2.2 Product functions (summary)
- Browse and search live produce without signing in; filter by category, price, distance, slot and rating.
- Sign in with a mobile number and OTP; one account can act as both buyer and grower.
- Growers submit photos for verification, then price and publish listings, and manage stock.
- Buyers request deals (single item or cart); growers accept or decline; both can cancel inside a window; buyer confirms receipt and rates.
- Wallet top-ups, fee/commission/refund ledger, with an append-only transaction history.
- In-app notifications, Web Push, deal chat, support tickets, community feed, Grow Hub crop tracker.
- Staff console: verification queue, user and listing moderation, deal oversight and disputes, finance with maker–checker adjustments, support desk, broadcasts, automations, risk centre, analytics, audit log, role management.

### 2.3 Operating environment

| Item | Requirement |
|---|---|
| Server runtime | Node.js ≥ 20.11 (Docker image uses Node 22 on Alpine) |
| Database | PostgreSQL 13+ (local dev PostgreSQL 17/18; Supabase used as hosted instance) |
| Clients | Modern evergreen browsers; customer app installable as PWA (Android, desktop, iOS 16.4+ for push) |
| Hosting | Cloud-neutral container: AWS (ECS/App Runner) or GCP (Cloud Run) |

### 2.4 Design and implementation constraints
- All behaviour is configured through environment variables, validated at start-up with Zod. In production the server refuses to boot with unsafe settings (see FR-OPS-3).
- Realtime requires a **session-mode** PostgreSQL connection (not a transaction pooler).
- Money is in Indian rupees with two decimals. Timestamps are epoch milliseconds in API payloads.
- The service area is fixed to 18 named Chennai neighbourhoods (Appendix A).
- Service-layer rules mirror the former browser-only implementation; DTOs return the JSON shapes the front ends already used.

### 2.5 Assumptions and dependencies
- Buyers and growers settle the produce payment off-platform at handover.
- A third-party SMS gateway (Twilio or MSG91, with DLT-approved template in India) and Razorpay are available in production.
- The customer app and admin portal are served from distinct origins listed in `CORS_ORIGINS`.

---

## 3. System architecture

### 3.1 Backend module map

| Module | Path | Responsibility |
|---|---|---|
| App / server | `src/app.js`, `src/server.js` | Express wiring, health checks, graceful shutdown (25 s drain) |
| Config | `src/config/` | Zod env schema; production guard rails |
| DB | `src/db/` | Knex + `pg`; camelCase to snake_case mapping; 6 migrations |
| Auth | `src/modules/auth/` | OTP, token issue/rotation, customer sign-in and registration |
| Account | `src/modules/account/` | Profile, roles, notifications, support tickets |
| Products | `src/modules/products/` | Public search, seller listing lifecycle, uploads, verification |
| Deals | `src/modules/deals/` | Deal engine (transactional state machine) |
| Wallet | `src/modules/wallet/` | Balances, ledger, top-ups, payment webhook |
| Client | `src/modules/client/` | `/bootstrap`, cart, community, crops, demo top-up |
| Meta | `src/modules/meta/` | Public rules, areas, categories, catalogue |
| Admin | `src/modules/admin/` | Staff auth, operations, finance and support, settings, portal features |
| Realtime | `src/realtime/` | SSE hub, LISTEN/NOTIFY bridge, push outbox |
| Adapters | `src/adapters/` | Storage, SMS, payments, push (swappable drivers) |
| Jobs | `src/jobs/` | `auto-verify`, `push`, `housekeeping` |
| Middleware | `src/middleware/` | Request ID, auth, RBAC, rate limits, error shape |

### 3.2 Adapter (driver) matrix

| Concern | Drivers | Production rule |
|---|---|---|
| Storage | `local`, `s3` (AWS S3, GCS via HMAC, MinIO, R2, Supabase) | `s3` required |
| SMS | `console`, `twilio`, `msg91` | not `console` |
| Payments | `demo`, `razorpay` | not `demo` |
| Push | `none`, `webpush` (VAPID) | optional |

`ALLOW_DEMO_IN_PRODUCTION=true` relaxes these rules for staging only.

---

## 4. User classes and roles

### 4.1 Customer users (mobile + OTP)

| Class | Description | Capabilities |
|---|---|---|
| **Guest** | Not signed in | Browse listings, grower profiles, community feed, `meta`; guest SSE stream |
| **Buyer** | `is_buyer = true` | Search, cart, send deals, cancel, mark received, rate, chat, top up buyer wallet |
| **Grower** | `is_seller = true` | Create/publish listings, accept/decline deals, restock, pause, top up seller wallet |
| **Dual-role** | Both flags | Switches workspace in the app; two separate wallets |
| **Suspended user** | `status = blocked` | May read own account and use support tickets to appeal; all other actions return 403 `ACCOUNT_SUSPENDED` |

### 4.2 Staff users (email + password)

Built-in roles and their permissions (`PERMISSIONS` table). Super admins always hold every permission. Custom roles and per-person allow/deny overrides can be created at run time.

| Permission | super_admin | operations | finance | support |
|---|:-:|:-:|:-:|:-:|
| dashboard.view | ✔ | ✔ | ✔ | ✔ |
| users.view | ✔ | ✔ | ✔ | ✔ |
| users.suspend | ✔ | ✔ | | |
| verify.manage | ✔ | ✔ | | |
| products.view | ✔ | ✔ | | ✔ |
| products.manage | ✔ | ✔ | | |
| deals.view | ✔ | ✔ | ✔ | ✔ |
| deals.manage | ✔ | ✔ | | |
| deals.flag | ✔ | ✔ | | ✔ |
| finance.view | ✔ | | ✔ | |
| wallet.request | ✔ | | ✔ | ✔ |
| wallet.approve | ✔ | | ✔ | |
| support.manage | ✔ | ✔ | | ✔ |
| broadcasts.manage | ✔ | ✔ | | |
| analytics.view | ✔ | ✔ | ✔ | |
| audit.view | ✔ | ✔ | ✔ | |
| settings.rules | ✔ | | | |
| team.manage | ✔ | | | |
| data.manage | ✔ | | | |
| customers.message | ✔ | ✔ | | ✔ |
| reviews.moderate | ✔ | ✔ | | ✔ |
| risk.view | ✔ | ✔ | ✔ | |
| risk.manage | ✔ | ✔ | | |
| automations.manage | ✔ | ✔ | | |

### 4.3 Machine actors
- **Job scheduler** (EventBridge / Cloud Scheduler): calls `POST /internal/jobs/:name` with a bearer `JOBS_TOKEN`.
- **Payment provider**: calls `POST /v1/payments/webhooks/razorpay` with an HMAC signature.

---

## 5. Business rules

All values below are defaults stored in the `settings` table and editable by a super admin (changes propagate within 5 s across instances).

| ID | Rule |
|---|---|
| **BR-1** | A buyer must keep at least **₹10** in their buyer wallet *after* the **₹2** deal fee is charged (`BUYER_MIN`, `DEAL_FEE`). |
| **BR-2** | A grower needs at least **₹20** in their seller wallet to accept a deal (`SELLER_MIN`). |
| **BR-3** | On accept, the grower's wallet must also cover the commission on this deal **plus** the commission already committed on all other accepted-but-not-received deals. |
| **BR-4** | Commission is **15%** of the deal amount, charged to the grower only after the buyer marks the deal received. It may push the wallet below `SELLER_MIN`; the grower must top up to accept more deals. |
| **BR-5** | Declined request: buyer refunded **₹2** (`REJECT_REFUND`, capped at the fee paid). |
| **BR-6** | Cancellation allowed only for `pending` or `accepted` deals within **4 hours** of creation (`CANCEL_HOURS`). Buyer cancel refunds **₹1**, grower cancel refunds **₹2** (capped at fee). Accepted-deal stock is returned to the listing. |
| **BR-7** | Accepting a deal reserves stock immediately; stock reaching 0 sets the listing to `soldout`; restock or cancellation returns it to `live`. |
| **BR-8** | A buyer cannot deal on their own listing and cannot hold two `pending` requests on the same listing. |
| **BR-9** | A buyer can rate a deal once, 1–5 stars, only after it is `received`. The grower's average rating is recomputed on each rating. |
| **BR-10** | A grower's mobile number is revealed to the buyer only once the deal is `accepted`. |
| **BR-11** | A listing must carry at least one grower-uploaded photo, a "pesticide-free" assurance, and a harvest date not in the future. |
| **BR-12** | First-time growers pass photo verification (automatic after ~5.2 s, or manual by staff). Verified growers skip the check for later listings. |
| **BR-13** | A listing may be deleted only when it has no `pending` or `accepted` deals. |
| **BR-14** | Staff wallet adjustments need two people when `dualApproval` is on: the approver must differ from the requester. Limit ₹10,000 per request (`adjustmentLimit`). A debit cannot make a wallet negative. |
| **BR-15** | Support goodwill refunds are capped at ₹500 (`goodwillCap`). |
| **BR-16** | Suspending a user pauses their live listings and revokes all their sessions; reinstating restores only the listings paused by the admin. |
| **BR-17** | A top-up credits exactly once, whichever of the client confirm or provider webhook arrives first. Top-up amount ₹1 to ₹10,000 (`TOPUP_MIN/MAX`). |
| **BR-18** | One real account per mobile number (demo seed rows exempt). |

---

## 6. Functional requirements

### 6.1 Authentication and sessions (customers)

| ID | Requirement |
|---|---|
| FR-AUTH-1 | The system shall accept Indian mobile numbers matching `^[6-9]\d{9}$` and send a numeric OTP (default 4 digits) via the configured SMS driver. |
| FR-AUTH-2 | OTP codes shall be stored only as HMAC hashes, expire after 300 s, be single-use, and allow at most 5 wrong attempts. |
| FR-AUTH-3 | A new code shall invalidate earlier unused codes; resend is blocked for 60 s (measured on the database clock); at most 8 codes per number per hour. |
| FR-AUTH-4 | `POST /v1/auth/verify` shall return either a signed-in session or `needs_registration` with a short-lived registration token. |
| FR-AUTH-5 | `POST /v1/auth/register` shall create the account (name, email, area, role buyer/seller, supply list for growers) and a welcome notification, and return a session. |
| FR-AUTH-6 | Access tokens (JWT, audience `user`) shall last 15 min; refresh tokens (30 days) shall rotate on every use. Replaying an old refresh token shall revoke the entire token family. |
| FR-AUTH-7 | Suspension shall take effect on the **next request**, not at token expiry (user row is loaded per request). |
| FR-AUTH-8 | In development only, the OTP may be echoed in the response (`OTP_DEV_ECHO`); this shall be refused in production. |
| FR-AUTH-9 | Auth endpoints shall be rate limited (default 20 per 15 min per instance). |

### 6.2 Account and profile

| ID | Requirement |
|---|---|
| FR-ACC-1 | `GET/PATCH /v1/me`: read and update name, email, area (must be one of the 18 areas; lat/lng derived) and supply list. |
| FR-ACC-2 | `POST /v1/me/roles`: enable the buyer or seller side. A seller must list at least one supply item. |
| FR-ACC-3 | Notifications: list (with unread count), mark selected or all as read. |
| FR-ACC-4 | Support tickets: create (type deal / product / account / payment / other; reason; details; optional deal or product), list own, reply. Replying moves a `waiting` ticket to `in_progress`; replying to a `resolved` ticket within 30 days reopens it. Customers never see internal staff notes. |
| FR-ACC-5 | Suspended users shall still read their account and tickets so they can appeal. |

### 6.3 Discovery and listings

| ID | Requirement |
|---|---|
| FR-PRD-1 | `GET /v1/products` (public) shall return only `live`/`soldout`, non-hidden listings from active growers, with filters `q`, `category`, `lat`+`lng` or user's area, `radiusKm`, `maxPrice`, `slot`, `minRating`, `sellerId`, and sort by `near`, `price_asc`, `price_desc`, `newest`, `rating`; paginated (max 200). Featured listings sort first. |
| FR-PRD-2 | Product DTOs shall expose `images` (grower photos), `coverImage` (catalogue photo or null) and `gallery` (cover first, then own images). Crop is matched from `catalogSlug` or from the name, including Tamil names (e.g. Thakkali → tomato). |
| FR-PRD-3 | `GET /v1/sellers/:id` shall return the public grower profile, up to 50 live listings, up to 20 non-hidden reviews, and completed deal count. |
| FR-PRD-4 | Listing lifecycle: `draft → pending → verified → live ⇄ paused`, `live → soldout`, `pending → declined`. Statuses are constrained in the database. |
| FR-PRD-5 | `POST /v1/me/products` shall accept 1–4 images (uploaded URLs or `data:image/…;base64` strings), validate content type by byte sniffing (JPEG/PNG/WebP, ≤ 3 MB each), and either send the listing to verification or, for verified growers, publish directly. |
| FR-PRD-6 | If price, quantity and at least one pickup slot (morning/afternoon/evening) are supplied with the photos, the listing shall go live as soon as photos pass (one-step form). |
| FR-PRD-7 | Seller actions: publish/update price-stock-slots, pause, resume, restock (`addQty`), delete (BR-13), list deals on a listing. Admin-paused or admin-hidden listings cannot be changed by the grower. |
| FR-PRD-8 | `POST /v1/uploads` shall accept a raw image body, verify it by content, store it under `products/<userId>/…` and return its URL. |

### 6.4 Deals

| ID | Requirement |
|---|---|
| FR-DL-1 | `POST /v1/deals` shall create a single deal or a cart checkout (≤ 20 items). Each cart item is its own deal with its own fee; items from one seller share an `order_group_id`. The response lists successes and per-item failures. |
| FR-DL-2 | Creating a deal shall, in one transaction: lock the product, verify stock and status, charge the fee honouring BR-1, insert the deal, and notify both parties. |
| FR-DL-3 | Deal state machine: `pending → accepted → received`; `pending → rejected`; `pending/accepted → cancelled`. Illegal transitions return 409 `WRONG_STATE`. |
| FR-DL-4 | Only the grower may accept/decline; only the buyer may mark received and rate; either party may cancel (BR-6). |
| FR-DL-5 | Group endpoints (`/v1/deals/group/:orderGroupId/:action`) shall accept or decline a whole order group. |
| FR-DL-6 | Either party may post chat messages while the deal is `pending` or `accepted`; the other party is notified. |
| FR-DL-7 | Deal detail shall be visible only to the two parties; others receive 404. |
| FR-DL-8 | Every deal action shall be atomic. Two buyers racing for the last unit: exactly one acceptance succeeds. Double-tapping "send request" shall not overdraw a wallet. |

### 6.5 Wallet and payments

| ID | Requirement |
|---|---|
| FR-WAL-1 | `moveMoney` shall lock the user row, enforce an optional floor, update the balance and append a `txns` row with `balance_after`, all in the caller's transaction. |
| FR-WAL-2 | `GET /v1/wallet` and `/wallet/txns` shall return balances and the ledger (filter by wallet, paginated). |
| FR-WAL-3 | `POST /v1/wallet/topups` shall create a provider order and a `payments` row; `…/confirm` shall verify the provider signature and credit once; retries return `alreadyCredited`. |
| FR-WAL-4 | `POST /v1/payments/webhooks/razorpay` shall use the raw body, verify the HMAC signature, credit on `payment.captured`/`order.paid`, and mark failed on `payment.failed`. |
| FR-WAL-5 | With the demo driver, `POST /v1/wallet/topup` credits instantly (refused for real providers). |
| FR-WAL-6 | Abandoned `created` payments older than 2 days shall be marked `failed` (housekeeping job). |

### 6.6 Customer-app features

| ID | Requirement |
|---|---|
| FR-APP-1 | `GET /v1/bootstrap` shall return, in the app's data shape, everything one screen load needs: `me`, relevant users (public fields), products (≤ 500), deals (≤ 200) with messages, ledger (≤ 200), notifications (≤ 100), tickets, posts, crops, cart, rules, and feature flags. Suspended users receive the public catalogue plus a `suspended` block with the reason. |
| FR-APP-2 | Cart: `GET/PUT /v1/cart` stores up to 50 lines server-side, merges duplicate lines and drops deleted products so the cart follows the user across devices. |
| FR-APP-3 | Community feed: list (≤ 100, hidden posts excluded), post 3–600 characters (max one per minute per user), like/unlike toggle with one like per user per post. |
| FR-APP-4 | Grow Hub: create, list and delete crops (name, stage, days to harvest 1–400, sown date); max 100 per user. |
| FR-APP-5 | UI shall provide: buyer home with search, filter sheet and location picker (radius 5 km / 10 km / not defined); product detail; wishlist; cart with fly-to-cart animation; deal detail and confirmation; seller home and Add Produce form; revenue view; profile; help/FAQ and how-it-works; notifications; support; role-switch overlay. |
| FR-APP-6 | The app shall open from landing-page deep links `?intent=buy|sell|support|install` and then strip the parameter. |
| FR-APP-7 | The app shall refresh tokens automatically (single shared refresh for concurrent requests), toast new notifications, and open the notification list when a push is tapped. |
| FR-APP-8 | The app shall be installable (manifest, icons, service worker) and register for Web Push when enabled. |

### 6.7 Real-time and push

| ID | Requirement |
|---|---|
| FR-RT-1 | A database trigger shall emit `pg_notify` on committed writes; each API instance shall hold one LISTEN connection and fan events out to its SSE clients. |
| FR-RT-2 | Events shall be **invalidation signals** (`{topics:[…]}`), coalesced over 250 ms, never row data; clients refetch through permission-checked endpoints. |
| FR-RT-3 | Three stream kinds: guest (public topics: products, posts, settings), customer (plus rows naming that user), staff (everything). Streams open with a 60-second single-purpose ticket, close after 30 minutes, and send a heartbeat every 25 s. |
| FR-RT-4 | Every new `notifications` row shall be delivered as Web Push to the user's registered devices. Delivery uses an outbox claimed with `FOR UPDATE SKIP LOCKED`, so each push is sent once across instances. |
| FR-RT-5 | Subscriptions are per device, move on account switch, and are removed on sign-out. |

### 6.8 Admin portal

#### 6.8.1 Staff authentication
| ID | Requirement |
|---|---|
| FR-ADM-1 | Email + password sign-in (bcrypt cost 12); password policy: 8–128 chars, at least one letter and one digit. Response time shall not reveal whether the email exists. |
| FR-ADM-2 | 5 consecutive failures lock the account for 15 minutes (configurable); all outcomes are audited. |
| FR-ADM-3 | Admin tokens use audience `admin`, 15 min access / 12 h refresh; customer and admin tokens are not interchangeable. Deactivated staff lose access on the next request. |
| FR-ADM-4 | Changing a password ends the admin's other sessions; `must_change_password` forces a change at first sign-in in production. The portal also signs out on inactivity. |

#### 6.8.2 Operations
| ID | Requirement |
|---|---|
| FR-ADM-5 | **Dashboard**: KPIs, action-needed queue (verifications past SLA, tickets, adjustments, disputes, stale deals, low-wallet growers, ledger issues), GMV/revenue charts, top growers, latest deals. |
| FR-ADM-6 | **Verifications**: oldest-first queue with SLA colouring; approval requires all four checklist items (`clear`, `actual`, `homegrown`, `original`); outcomes approve, request changes or reject with a reason sent to the grower; auto/manual mode switch. Declining resets the grower's verification state. |
| FR-ADM-7 | **Users**: search/filter, 360° profile (wallets, deals, listings, tickets, notes, admin activity), internal notes, suspend with a mandatory reason from a fixed list (or free text for "Other"), reinstate (BR-16). |
| FR-ADM-8 | **Products**: filter, bulk hide (reason required, grower notified), unhide, feature/unfeature. |
| FR-ADM-9 | **Deals**: filters incl. stale and disputed; timeline; flag and resolve disputes; admin-cancel with full fee refund and stock release; internal notes. |
| FR-ADM-10 | **Reviews**: unchecked and hidden queues; hide with reason (star rating kept, buyer notified), restore, mark checked; auto-flags for low stars, abuse, phone numbers and links. |
| FR-ADM-11 | **Risk centre**: 8 explainable signals (cancel abuse, new-account burst, large wallet on new account, shared phone number, review rings, decline abuse, off-platform payment attempts, review bombing) combine into a 0–100 score; cases can be set `watch` or `cleared`; a cleared case reopens only if a new signal fires. |

#### 6.8.3 Finance and support
| ID | Requirement |
|---|---|
| FR-ADM-12 | **Adjustments** implement BR-14 with request, approve, reject (reason required) and withdraw; each step audited; user notified on approval. Identical pending requests are refused. |
| FR-ADM-13 | **Finance views**: ledger, payments, summary, reconciliation (balance vs. ledger, over-refunds, missing commission, overdue deals), CSV export. |
| FR-ADM-14 | **Support desk**: statuses `open / in_progress / waiting / resolved / closed`, assignment, replies (notify the customer), internal notes, resolve with goodwill refund up to the cap, first-response and resolution SLAs (24 h default). |
| FR-ADM-15 | **Broadcasts** (banner announcements to an audience, with reach count, end action) and **direct messages** with `{first}`, `{name}`, `{area}` placeholders to selected users, with confirmation above 25 recipients. |

#### 6.8.4 Intelligence and automation
| ID | Requirement |
|---|---|
| FR-ADM-16 | **Customer insights**: buyer segments (Champions, Loyal, Promising, New, At risk, Dormant, Never purchased) and grower segments (Top, Active, Needs attention, Idle, Onboarding); health score 0–100 with visible factors; cohort retention heatmap. |
| FR-ADM-17 | **Areas and demand**: Leaflet map (provider selectable: OSM, Carto, Mapbox), per-area demand, supply, fill rate and recommendation. |
| FR-ADM-18 | **Analytics and market**: 7/30/90-day funnel and rates, repeat buyers, GMV by category/area/product, 14-day demand forecast with 80% band, category stock cover, price benchmarks and outlier listings. |
| FR-ADM-19 | **Automations**: rules "when condition then message" (8 triggers, 5 seeded rules, all start disabled) with dry run, run-now, per-person cooldown, per-run cap (200), quiet hours (IST 21:00–07:00). The server claims each scheduled tick at most once per 10 minutes. |
| FR-ADM-20 | **Audit log**: append-only record of every staff action with actor, role, IP, request ID and affected record; filter by actor, action or record; CSV export. |

#### 6.8.5 Settings and team
| ID | Requirement |
|---|---|
| FR-ADM-21 | Marketplace rules (BR values) and admin policies are editable by `settings.rules`, validated, with before/after diff shown. |
| FR-ADM-22 | Team management: add staff, change role, deactivate, reset password. The **last active super admin shall be protected** from demotion or deactivation. |
| FR-ADM-23 | Editable RBAC: edit built-in roles, create/delete custom roles (clone from existing), per-person allow/deny overrides. Effective permissions are resolved on every request and returned to the UI so the portal mirrors the API. |
| FR-ADM-24 | Saved views (named filters, optionally shared; deletable by creator or super admin); backup download is audited; restore is a server command (`npm run db:import`). |
| FR-ADM-25 | UX: grouped navigation, command palette (Ctrl/⌘+K), `G`+key shortcuts, light/dark/system theme, live sync across tabs, activity bell, loading/empty/error states, mobile layout. |

### 6.9 Landing page
| ID | Requirement |
|---|---|
| FR-LP-1 | A static page presenting the proposition, harvest produce strip, how-it-works, community, and served areas, with calls to action linking to the customer app via `?intent=` parameters. |

---

## 7. External interface requirements

### 7.1 REST API conventions
- Base path `/v1`; JSON in and out. Success `{ "data": …, "meta"?: … }`; error `{ "error": { "code", "message", "details"?, "requestId" } }`.
- Every response carries `X-Request-Id` (an incoming ID from the load balancer is honoured).
- Auth via `Authorization: Bearer <accessToken>`.
- Status mapping: 401 not signed in, 403 forbidden, 404 not found, 409 business-rule refusal (`INSUFFICIENT_BALANCE`, `OUT_OF_STOCK`, `WINDOW_CLOSED`, `DUAL_APPROVAL`, `WRONG_STATE`, …), 413 payload too large, 422 validation (`details.fields`), 429 rate limited (`Retry-After`), 503 timeout.
- Database errors map to friendly codes: unique violation to 409 `DUPLICATE`, check violation to 409 `RULE_VIOLATION`, deadlock to 409 `RETRY`, statement timeout to 503 `TIMEOUT`.
- Pagination: `limit` (≤ 200, default 50) and `offset`.

### 7.2 Endpoint inventory (see `backend/docs/API.md` for full detail)

| Group | Routes (count) |
|---|---|
| Health and public | `/health`, `/health/live`, `/health/ready`, `/v1/meta`, `/v1/products`, `/v1/products/:id`, `/v1/sellers/:id`, `/v1/bootstrap`, `/v1/community/posts` |
| Customer auth | `/v1/auth/{otp,verify,register,refresh,logout}` |
| Customer account | `/v1/me`, `/v1/me/roles`, `/v1/notifications(+/read)`, `/v1/tickets(+/:id/messages)`, `/v1/cart`, `/v1/crops`, `/v1/community/posts(+/:id/like)`, `/v1/uploads` |
| Listings (seller) | `/v1/me/products` + `/:id`, `/publish`, `/pause`, `/resume`, `/restock`, `/deals` |
| Deals | `/v1/deals` + `/:id`, `/accept`, `/reject`, `/cancel`, `/receive`, `/rate`, `/messages`, `/group/:id/:action` |
| Wallet | `/v1/wallet`, `/wallet/txns`, `/wallet/topups(+/:id/confirm)`, `/wallet/topup`, `/v1/payments/webhooks/razorpay` |
| Admin | About 70 routes under `/v1/admin/*` (auth, dashboard, snapshot, users, verifications, products, deals, reviews, risk, adjustments, finance, tickets, broadcasts, messages, automations, settings, team, audit, rbac, views, backup) |
| Realtime | `/v1/events(+/ticket)`, `/v1/admin/events(+/ticket)`, `/v1/push/{config,subscriptions,unsubscribe}` |
| Internal | `POST /internal/jobs/:name` |

### 7.3 Third-party interfaces

| Interface | Direction | Notes |
|---|---|---|
| Twilio / MSG91 | outbound | OTP SMS |
| Razorpay | outbound + inbound webhook | Orders API, HMAC-SHA256 on checkout and webhook |
| S3-compatible storage | outbound | Product photos and catalogue images (`npm run catalog:sync`) |
| Web Push (VAPID) | outbound | Browser push services |
| Map tiles | outbound (browser) | OSM by default |

### 7.4 User interface
- **Customer app**: mobile-first, bottom tab bar (Home, Cart/Revenue, Switch, Profile), top bar with notification bell, bottom sheets for flows, toasts, haptics, launch loader.
- **Admin portal**: desktop-first console with sidebar, tables with CSV export, charts, modal dialogs, map view.
- Both shall provide loading, empty and error states.

---

## 8. Data requirements

### 8.1 Entity overview (PostgreSQL, about 27 tables including the push tables from migration 0005)

| Group | Tables |
|---|---|
| Identity | `users`, `admins`, `refresh_tokens`, `otp_codes`, `user_notes` |
| Catalogue | `products` |
| Transactions | `deals`, `deal_messages`, `txns` (ledger), `payments`, `adjustments` |
| Engagement | `notifications`, `tickets`, `posts`, `post_likes`, `crops`, `carts`, push subscriptions and outbox (migration 0005) |
| Admin tooling | `audit_log`, `settings`, `broadcasts`, `admin_messages`, `automations`, `automation_hits`, `risk_cases`, `saved_views` |

### 8.2 Key constraints enforced by the database

| Constraint | Purpose |
|---|---|
| `users.buyer_wallet >= 0` | A buyer wallet can never be negative |
| `users.status in ('active','blocked')`, `verification in ('none','pending','verified')` | Valid enumerations |
| Unique index on `users.mobile` where `demo = false` | One real account per number |
| Unique index on `lower(admins.email)` | Case-insensitive staff email |
| `products.qty >= 0`, `price >= 0`, status in 7 values | Stock integrity |
| `deals.buyer_id <> seller_id`, `rated between 0 and 5`, status in 5 values | Deal integrity |
| `payments.provider_payment_id` unique, `amount > 0` | A payment credits once |
| `posts.likes >= 0`; `post_likes` primary key (post, user) | One like per user |
| `refresh_tokens.token_hash` unique; `family_id` | Rotation and reuse detection |
| `txns` append-only with `balance_after` | Auditable ledger |

### 8.3 Row-level security
Migration `…0004_lock_down_data_api` enables RLS on every table and revokes `anon`/`authenticated` privileges so that the Supabase public Data API cannot expose any data; all access goes through this API.

### 8.4 Data retention
- Housekeeping (daily) deletes OTP rows older than 7 days and refresh tokens expired more than 1 day ago.
- Ledger, audit log and deals are retained indefinitely. **[Gap]** No data-retention or erasure policy is defined for personal data (see §13).

### 8.5 Seed and sample data
- `npm run db:seed` is idempotent: it creates the first super admin (password from `SEED_ADMIN_PASSWORD` or generated and printed once), default settings, 5 disabled automation rules and default saved views.
- `SEED_SAMPLE_DATA=true` (local only) adds made-up growers, buyers and listings flagged `demo = true`; demo users never receive notifications.

---

## 9. Non-functional requirements

### 9.1 Security

| ID | Requirement |
|---|---|
| NFR-SEC-1 | Passwords hashed with bcrypt (cost 12); OTPs HMAC-hashed; refresh tokens stored hashed. |
| NFR-SEC-2 | Short-lived JWT access tokens; rotating refresh tokens with family revocation on reuse. |
| NFR-SEC-3 | Every route is guarded by `requireUser`, `requireAdmin` or `requirePerm`; access to deals, tickets, wallets and notifications is scoped to the owning user. |
| NFR-SEC-4 | Input validated by Zod on every route; images validated by magic bytes, not by header. |
| NFR-SEC-5 | Helmet headers; CORS restricted to configured origins (wildcard rejected in production); `x-powered-by` disabled; request bodies limited (8 MB JSON, 3 MB image). |
| NFR-SEC-6 | Rate limits: auth 20 per 15 min, API 300 per min (per instance; WAF rule recommended in front of `/v1/auth/*`); OTP hourly cap in the database. |
| NFR-SEC-7 | Secrets only from environment; production refuses weak/placeholder `JWT_SECRET`, `OTP_SECRET`, `JOBS_TOKEN` (< 32/24 chars). Stream tickets are redacted from logs. |
| NFR-SEC-8 | Constant-time comparison for secrets and signatures; dummy hash on unknown admin email to equalise timing. |
| NFR-SEC-9 | Sensitive staff actions are audited with IP and request ID. |

### 9.2 Reliability and data integrity

| ID | Requirement |
|---|---|
| NFR-REL-1 | Each money-moving action shall run in one transaction with `SELECT … FOR UPDATE` on the rows it changes. |
| NFR-REL-2 | Payment credit is idempotent across client confirm, retries and webhook. |
| NFR-REL-3 | Jobs are idempotent and safe to overlap. |
| NFR-REL-4 | Graceful shutdown drains in-flight requests for up to 25 s on SIGTERM. |
| NFR-REL-5 | Liveness (`/health/live`) and readiness (`/health/ready`, checks DB and realtime status). |

### 9.3 Performance and scalability

| ID | Requirement |
|---|---|
| NFR-PERF-1 | Stateless API; horizontal scaling by instance count. Pool size × instances shall stay below the database `max_connections` (`DB_POOL_MAX` default 10). |
| NFR-PERF-2 | Statement timeout 15 s (`DB_STATEMENT_TIMEOUT_MS`). |
| NFR-PERF-3 | SSE events are coalesced (250 ms) so bulk writes become one event per stream. |
| NFR-PERF-4 | Admin analytics currently run client-side over a snapshot. **[Gap]** For large datasets they should move to SQL views and paginated endpoints. |
| NFR-PERF-5 | Admin route-level code splitting; images served from CDN-capable storage with immutable caching. |

*No numeric latency or throughput targets are defined in the repository; recommended targets are given in §13.*

### 9.4 Usability and accessibility
- Mobile-first customer UI, bottom sheets and haptics; admin keyboard shortcuts and command palette; theme switching.
- User-facing error messages are plain-language and name the offending field (422 `details.fields`).
- **[Gap]** No accessibility (WCAG) requirement or audit is documented.

### 9.5 Maintainability
- ES modules throughout; one concern per module; DTO layer isolates API shape from table shape.
- Cloud-neutral adapters; Knex migrations with locking; structured JSON logging (pino) with `pretty`, `json` or `gcp` formats.

### 9.6 Portability
- Single Docker image (non-root user, tini init, health check). Runs on AWS ECS/App Runner, GCP Cloud Run, or any Docker host; database moves via `pg_dump`/`pg_restore`.

### 9.7 Observability
- Request-ID correlation, per-request log lines with level by status, health endpoints, audit log. **[Gap]** No metrics or tracing exporter is configured.

### 9.8 Localisation
- Currency INR; mobile numbers India-only; areas Chennai-only; catalogue maps English and Tamil crop names; admin quiet hours in IST. UI text is English.

---

## 10. Configuration and deployment requirements

### 10.1 Key environment variables

| Group | Variables |
|---|---|
| Runtime | `NODE_ENV`, `PORT`, `HOST`, `PUBLIC_URL`, `TRUST_PROXY`, `LOG_LEVEL`, `LOG_FORMAT`, `CORS_ORIGINS` |
| Database | `DATABASE_URL`, `DB_SSL` (`disable`/`require`/`verify-full`), `DB_SSL_CA`, `DB_POOL_MIN/MAX`, `DB_STATEMENT_TIMEOUT_MS` |
| Auth | `JWT_SECRET`, `JWT_ISSUER`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL_DAYS`, `ADMIN_REFRESH_TOKEN_TTL_HOURS`, `OTP_*`, `ADMIN_MAX_FAILED_LOGINS`, `ADMIN_LOCK_MINUTES` |
| SMS | `SMS_DRIVER`, `TWILIO_*`, `MSG91_*` |
| Storage | `STORAGE_DRIVER`, `STORAGE_LOCAL_DIR`, `S3_*`, `UPLOAD_MAX_MB` |
| Push | `PUSH_DRIVER`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| Realtime | `REALTIME`, `REALTIME_HEARTBEAT_SEC` |
| Payments | `PAYMENT_DRIVER`, `RAZORPAY_*`, `TOPUP_MIN`, `TOPUP_MAX` |
| Operations | `JOBS_TOKEN`, `AUTH_RATE_LIMIT_PER_15M`, `API_RATE_LIMIT_PER_MIN`, `ALLOW_DEMO_IN_PRODUCTION`, `SEED_*` |

### 10.2 Production start-up guard rails (FR-OPS-3)
With `NODE_ENV=production` the server shall refuse to start and list every violation if any of these hold: missing `DATABASE_URL`; `JWT_SECRET`/`OTP_SECRET` shorter than 32 characters or containing `change-me`/`local-dev`; OTP echo on; CORS empty or wildcard; console SMS, demo payments or local storage (unless `ALLOW_DEMO_IN_PRODUCTION`); `JOBS_TOKEN` missing or under 24 characters.

### 10.3 Deployment procedure
1. Build and push image. 2. Run `npm run db:migrate` as a one-off task (Knex lock makes overlap safe). 3. Roll out the service. 4. First deploy only: `npm run db:seed` with a 12+ character `SEED_ADMIN_PASSWORD`. 5. `npm run catalog:sync` on every deploy. 6. Schedule jobs (`auto-verify` every minute, `push` every minute where idle CPU is paused, `housekeeping` daily).

### 10.4 Production checklist
See `backend/docs/DEPLOYMENT.md`: random secrets, exact CORS origins, SMS and payments live, S3 storage, permanent VAPID keys, HTTPS, automated DB backups with point-in-time recovery, WAF rate rule on auth routes, `npm run check:env` passing.

### 10.5 Local development
`cd backend && npm install && npm run setup && npm run dev` (API on :4000); each front end `npm install && npm run dev`. Optional `docker compose` brings up Postgres 17, MinIO and the API.

---

## 11. Background jobs and real-time behaviour

| Job | Frequency | Behaviour |
|---|---|---|
| `auto-verify` | every minute (plus an in-process 2-second ticker and lazy settle on read) | Approves `pending` listings in auto mode whose `verify_at` has passed; marks the grower verified; notifies |
| `push` | every minute where idle CPU is paused | Drains the Web Push outbox |
| `housekeeping` | daily | Purges old OTPs and tokens; fails abandoned payments |

Real-time flow: write commits, then trigger `vv_emit_change`, then `pg_notify('vv_events')`, then each instance's LISTEN connection, then coalesced SSE `change` event, then client refetches.

---

## 12. Verification: existing test coverage

37 integration test cases in 5 files (`node --test`, Supertest, real PostgreSQL; the runner refuses any database whose name does not contain "test"). *(The backend README says 27; the current count is 37.)*

| File | Cases | Covers |
|---|:-:|---|
| `auth.test.js` | 9 | Health/meta, OTP counting and lock-out, validation messages, register then sign-in, refresh rotation and replay revocation, audience separation, admin lock-out, no passwordless demo login, job-token guard |
| `marketplace.test.js` | 10 | Photo verification flow, one-step listing, full deal with ledger reconciliation, refund rules, two concurrency races, cart checkout, idempotent top-up, upload validation, community/crops/bootstrap |
| `lifecycle.test.js` | 3 | End-to-end sign-up → order → feedback → support with live staff stream; decline/cancel refunds; suspended user appeals |
| `admin.test.js` | 10 | RBAC table, maker–checker, suspension, manual verification, tickets and goodwill cap, admin cancel, rule validation, last-super-admin protection, custom roles and overrides, automation claim and cooldown |
| `realtime.test.js` | 5 | Catalogue mapping (English and Tamil), cover-photo ordering, stream isolation, ticket expiry and kind, push registration |

**Not covered by automated tests [Gap]:** both front ends (no test runner configured), Razorpay webhook path with a real signature, SMS drivers, S3 driver, risk-signal and analytics computation, CSV exports, push delivery to a real endpoint, load/performance.

---

## 13. Findings, gaps and recommendations

### 13.1 Inconsistencies in the repository

| # | Finding | Recommendation |
|---|---|---|
| 1 | Root `README.md` says the admin portal "still keeps its own browser data", while `verdant-admin/README.md` and `src/lib/api.js` / `data/store.js` show it already reads `/v1/admin/snapshot`. | Update the root README. |
| 2 | Customer app `vite.config.js` pins port **5174** (`strictPort`), but the root README says 5173 and the admin portal README also says 5174. Both cannot run at once on the same port. | Align ports and docs; the default `CORS_ORIGINS` lists 5173–5175. |
| 3 | Backend README says "27 integration tests"; there are 37. | Update. |
| 4 | Two legacy front-end artefacts (`verdant-vision-app/verdant-vision-app/`, `verdant-vision-react-app.html`) duplicate the product with browser-only storage. Its README states it must move to a server before real money. | Archive or delete to avoid confusion. |
| 5 | `backend/.env` and `.env.test` exist in the working tree. They are git-ignored per the README, but the folder is not a git repository here, so this cannot be confirmed. | Verify they are not committed or shared; rotate any real secrets. |
| 6 | `AGENTS.md` in the parent folder is for a different product (SenseUs). | Remove or move so tooling does not apply it to this project. |
| 7 | The admin README lists "still to move server-side": automations are evaluated only in the portal while an admin has it open; risk and analytics are computed client-side. | Add a server cron for automations; move heavy analytics into SQL. |

### 13.2 Functional and product gaps
1. **Payment of produce is off-platform**, so the platform cannot verify that the sale happened. The commission depends on the buyer pressing "received"; there is no auto-completion or dispute path when a buyer never confirms (staff can only intervene manually). Consider a timeout-based completion and a nudge.
2. **No grower payout or KYC**; not required by the current model but needed if pay-on-platform is ever added.
3. **No password or alternate sign-in for customers**: loss of the mobile number means loss of the account; no account-deletion or number-change flow.
4. **Seller-visible deal contact** is limited to a mobile number; there is no masked-call option.
5. **No review or report flow for community posts** apart from admin `hidden`; no admin UI route for post moderation was found in the API list.
6. **Single city**: areas are hard-coded in `constants.js` (duplicated in both front ends), so adding a city needs a code change.
7. **Language**: UI is English only although the user base likely includes Tamil speakers.

### 13.3 Non-functional gaps and recommended targets (proposed, not currently specified)

| Area | Proposed target |
|---|---|
| Availability | 99.5% monthly for API and customer app |
| Latency | p95 < 300 ms for read endpoints, < 600 ms for deal actions at 100 concurrent users |
| Capacity | 10,000 registered users, 500 concurrent SSE streams per instance |
| Backups | RPO ≤ 15 min (PITR), RTO ≤ 4 h |
| Accessibility | WCAG 2.1 AA on the customer app |
| Privacy | Define retention and deletion for personal data (name, mobile, email, location) under India's DPDP Act; publish privacy policy and consent capture |
| Security | Add dependency scanning, secret scanning in CI, WAF rule on auth, CSRF review if tokens ever move to cookies; the customer app currently keeps tokens in `localStorage` (XSS exposure), the admin in `sessionStorage` |
| Testing | Add front-end unit and end-to-end tests (e.g. Vitest, Playwright), webhook signature test, coverage threshold in CI |
| Observability | Add metrics and tracing, alerting on job failure, `5xx` rate and wallet-ledger reconciliation mismatches |
| CI/CD | No pipeline file is present; add lint, test and migrate-check stages |

---

## 14. Appendices

### Appendix A: Service areas (18)
Adyar, Anna Nagar, Ashok Nagar, Besant Nagar, Chromepet, Guindy, Kilpauk, Kotturpuram, Mylapore, Nungambakkam, Perungudi, Porur, Saidapet, T. Nagar, Tambaram, Thiruvanmiyur, Vadapalani, Velachery.

### Appendix B: Categories, slots, units
- Categories: Vegetables, Leafy Greens, Fruits, Herbs, Microgreens, Other.
- Pickup slots: morning, afternoon, evening.
- Catalogue crops (16 photos): banana, brinjal, chilli, coriander, cucumber, curry leaves, guava, keerai, lemon, lettuce, microgreens, mint, papaya, potato, spinach, tomato.

### Appendix C: State diagrams

**Deal**
```
pending ──accept──> accepted ──receive──> received ──rate──> (rated)
   │                   │
   ├──reject──> rejected
   └──cancel (≤4h)──> cancelled <──cancel (≤4h)──┘
```

**Listing**
```
draft ──submit──> pending ──approve──> verified ──publish──> live ⇄ paused
                     │                                        │
                     └──decline──> declined ──re-submit       └──stock 0──> soldout ──restock──> live
```

**Wallet adjustment**
```
pending ──approve (different admin)──> approved
   ├──reject──> rejected
   └──withdraw (requester)──> withdrawn
```

**Support ticket**
```
open ──> in_progress ⇄ waiting ──> resolved ──(≤30 d customer reply)──> in_progress
                                       └──> closed
```

### Appendix D: Money flow example (₹200 order, defaults)
1. Buyer sends request: buyer wallet −₹2 (fee); balance must stay ≥ ₹10.
2. Grower accepts: no wallet change; stock reserved; grower wallet must cover ₹30 commission (15% of ₹200) plus other open commitments.
3. Handover: buyer pays grower ₹200 **off-platform**.
4. Buyer marks received: grower wallet −₹30; platform revenue = ₹2 + ₹30.
5. Alternative outcomes: decline refunds ₹2; buyer cancel within 4 h refunds ₹1; grower cancel refunds ₹2; admin cancel refunds the full fee.

### Appendix E: Requirement traceability (high level)

| Business goal | Requirements | Tests |
|---|---|---|
| Trustworthy home-grown supply | BR-11, BR-12, FR-PRD-4..6, FR-ADM-6 | marketplace, admin |
| Safe money handling | BR-1..6, BR-14, BR-17, FR-WAL-*, NFR-REL-1..2 | marketplace (ledger, concurrency, top-up), admin (maker–checker) |
| Fair marketplace operations | BR-16, FR-ADM-7..11 | admin (suspension, verification), lifecycle |
| Secure access | FR-AUTH-*, FR-ADM-1..4, NFR-SEC-* | auth, admin (RBAC) |
| Live experience | FR-RT-* | realtime, lifecycle |
