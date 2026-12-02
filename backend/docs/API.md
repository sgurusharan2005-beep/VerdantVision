# API reference (v1)

Base URL: `http://localhost:4000` (dev). Send and receive JSON.

## Conventions

- **Success:** `{ "data": … , "meta"?: … }`.
- **Error:** `{ "error": { "code", "message", "details"?, "requestId" } }`.

| Status | Meaning |
|---|---|
| 401 | Not signed in |
| 403 | Signed in, but not allowed |
| 404 | Not found |
| 409 | A business rule said no (`code` tells you which: `INSUFFICIENT_BALANCE`, `OUT_OF_STOCK`, `WINDOW_CLOSED`, `DUAL_APPROVAL` …) |
| 422 | Validation failed. `details.fields` lists each bad field |
| 429 | Rate limited. Wait for the time in `Retry-After` |

- **Auth:** send `Authorization: Bearer <accessToken>`.
  - Access tokens last 15 min. Call `/refresh` with the refresh token; you get a new pair and the old refresh token stops working.
  - Customer and admin tokens are not interchangeable.
- **Formats:**
  - Timestamps are epoch milliseconds.
  - Money is rupees with 2 decimals.
  - Lists take `limit` (max 200) and `offset`.
- Every response carries `X-Request-Id`. Quote it when reporting a problem.

## Public

| Method | Path | Notes |
|---|---|---|
| GET | `/health/live`, `/health/ready`, `/health` | Liveness / readiness (DB) |
| GET | `/v1/meta` | Rules (fees, minimums, commission), areas, categories, slots, payment provider and key |
| GET | `/v1/products` | Live listings. Query: `q`, `category`, `lat`+`lng` (or signed-in user's area), `radiusKm`, `maxPrice`, `slot`, `minRating`, `sellerId`, `sort=near\|price_asc\|price_desc\|newest\|rating` |
| GET | `/v1/products/:id` | One listing with the grower's public profile |
| GET | `/v1/sellers/:id` | Grower profile, live listings and visible reviews |
| GET | `/v1/bootstrap` | Everything a customer screen needs (`me`, users, products, deals, txns, notifications, posts, crops, carts, settings) in the app's DB shape |
| GET | `/v1/community/posts` | Community feed |

## Customer auth

| Method | Path | Body → result |
|---|---|---|
| POST | `/v1/auth/otp` | `{mobile}` → code sent by SMS. `devCode` is included only in development |
| POST | `/v1/auth/verify` | `{mobile, code}` → `{status:'signed_in', user, session}` or `{status:'needs_registration', registrationToken}` |
| POST | `/v1/auth/register` | `{registrationToken, name, email, area, role:'buyer'\|'seller', supply?}` → `{user, session}` |
| POST | `/v1/auth/refresh` | `{refreshToken}` → new `session` |
| POST | `/v1/auth/logout` | `{refreshToken}` |
| POST | `/v1/auth/demo-login` | `{userId}`. Sample accounts only, and only when `DEMO_LOGIN=true` |

## Signed-in customer

| Method | Path | Notes |
|---|---|---|
| GET / PATCH | `/v1/me` | Profile (`name`, `email`, `area`, `supply`) |
| POST | `/v1/me/roles` | `{role, supply?}`: turn on the buyer or seller side |
| GET | `/v1/notifications` | `?unread=true`. `meta.unread` holds the unread count |
| POST | `/v1/notifications/read` | `{ids}` marks those; `{all:true}` or an empty body marks all |
| GET / POST | `/v1/tickets` | My support tickets / open one `{type, reason, details, dealId?, productId?}` |
| POST | `/v1/tickets/:id/messages` | Reply to support `{text}`. Moves a waiting ticket to in-progress. Replying to a resolved ticket within 30 days re-opens it. Tickets are also in `/v1/bootstrap` as `tickets`; customers see staff replies and their own messages, never internal notes. |
| GET / PUT | `/v1/cart` | `{items:[{productId, qty}]}` |
| GET / POST / DELETE | `/v1/crops`, `/v1/crops/:id` | Grow Hub tracker |
| POST | `/v1/community/posts`, `/v1/community/posts/:id/like` | Post (1 per minute), like/unlike toggle |
| POST | `/v1/uploads` | Raw image body (`Content-Type: image/jpeg\|png\|webp`, ≤ `UPLOAD_MAX_MB`) → `{url, key}` |

### Seller listings

All routes are under `/v1/me/products`.

| Method | Path | Notes |
|---|---|---|
| GET | `/` | My listings, every status |
| POST | `/` | `{name, category, unit, images[], harvestDate, methods[], pesticideFree:true, price?, qty?, slots?, desc?}`. Images are uploaded URLs or `data:image/…` strings. The listing goes to the photo check; verified growers skip it. If price and slots are given, it goes live as soon as the photos pass |
| PUT | `/:id` | Re-submit photos and details (after a decline) |
| POST | `/:id/publish` | `{price, qty, slots[], desc?, unit?}` → live |
| POST | `/:id/pause`, `/:id/resume`, `/:id/restock` | `restock` takes `{addQty}` |
| DELETE | `/:id` | Only when there are no open deals |
| GET | `/:id/deals` | Requests on this listing |

### Deals

| Method | Path | Who | Effect |
|---|---|---|---|
| POST | `/v1/deals` | buyer | `{productId, qty}` or `{items:[…]}` (cart). Charges `DEAL_FEE`; `BUYER_MIN` must remain |
| GET | `/v1/deals`, `/v1/deals/:id` | either side | `?as=buyer\|seller&status=`. Detail includes messages; the seller's mobile is shown once the deal is accepted |
| POST | `/:id/accept` | seller | Needs seller wallet ≥ `SELLER_MIN` and stock; reserves the stock |
| POST | `/:id/reject` | seller | Refunds `REJECT_REFUND` |
| POST | `/:id/cancel` | either side | Within `CANCEL_HOURS`. Refunds `CANCEL_REFUND` (buyer cancels) or `SELLER_CANCEL_REFUND` (seller cancels); stock released |
| POST | `/:id/receive` | buyer | Completes the deal; `COMMISSION` is taken from the seller wallet |
| POST | `/:id/rate` | buyer | `{stars 1–5, review?}`, once |
| POST | `/:id/messages` | either side | `{text}` while the deal is open |

### Wallet

| Method | Path | Notes |
|---|---|---|
| GET | `/v1/wallet`, `/v1/wallet/txns` | Balances and ledger |
| POST | `/v1/wallet/topups` | `{wallet, amount}` → `{id, provider, orderId, publicKey}`. Open the provider checkout with this |
| POST | `/v1/wallet/topups/:id/confirm` | `{paymentId, signature}` from the checkout. Verified, then credited exactly once |
| POST | `/v1/wallet/topup` | Instant top-up. Demo payment driver only |
| POST | `/v1/payments/webhooks/razorpay` | Provider → API. Signature checked; idempotent |

## Admin

All routes are under `/v1/admin`. Each one requires the permission shown. The permissions match `verdant-admin/src/data/constants.js`.

| Area | Endpoints | Permission |
|---|---|---|
| Auth | `POST auth/login {email,password}`, `auth/refresh`, `auth/logout`, `GET me`, `POST me/password` | — |
| Dashboard | `GET dashboard`, `GET settings`, `GET snapshot` (whole dataset in the admin portal's DB shape) | `dashboard.view` |
| Users | `GET users?q&role&status`, `GET users/:id` (360 view) | `users.view` |
| | `POST users/:id/suspend {reason, note}`, `POST users/:id/reinstate` | `users.suspend` |
| | `POST users/:id/notes {text}` | `users.view` |
| Verification | `GET verifications`, `PUT verifications/mode {mode:auto\|manual}`, `POST products/:id/approve {checks}`, `POST products/:id/decline {kind, reason, note}` | `verify.manage` |
| Listings | `GET products` | `products.view` |
| | `POST products/hide {ids, reason}`, `products/unhide {ids}`, `products/feature {ids, featured}` | `products.manage` |
| Deals | `GET deals`, `GET deals/:id`, `POST deals/:id/notes` | `deals.view` |
| | `POST deals/:id/cancel {reason}` (full fee refund) | `deals.manage` |
| | `POST deals/:id/dispute`, `deals/:id/resolve` | `deals.flag` |
| Reviews | `GET reviews?state=unchecked\|hidden`, `POST reviews/:dealId/hide {reason}`, `reviews/:dealId/restore`, `reviews/checked {ids}` | `reviews.moderate` |
| Risk | `GET risk-cases` | `risk.view` |
| | `PUT risk-cases/:userId {status:watch\|cleared, signature, note}` | `risk.manage` |
| Wallet adjustments (maker–checker) | `POST adjustments {userId, wallet, direction, amount, reason}`, `POST adjustments/:id/withdraw` | `wallet.request` |
| | `POST adjustments/:id/approve`, `adjustments/:id/reject {note}` | `wallet.approve` (a different admin from the requester) |
| Finance | `GET adjustments`, `GET txns`, `GET payments`, `GET finance/summary` | `finance.view` |
| Support | `GET tickets`, `POST tickets/:id/assign\|status\|reply\|notes\|resolve {note, refund ≤ goodwillCap}` | `support.manage` |
| Broadcasts | `GET/POST broadcasts`, `POST broadcasts/:id/end` | `broadcasts.manage` |
| Messages | `GET/POST messages {userIds, title, body}` (`{first}`, `{name}`, `{area}` placeholders) | `customers.message` |
| Automations | `GET automations`, `PUT automations/:id`, `DELETE automations/:id` | `automations.manage` |
| Settings | `PUT settings/rules`, `PUT settings/policies` | `settings.rules` |
| Team | `GET/POST team`, `PATCH team/:id {role, active}`, `POST team/:id/password` | `team.manage` |
| Audit | `GET audit?by&refId&action` | `audit.view` |
| RBAC | `PUT rbac/roles {roles:{key:[perms]}}`, `POST rbac/roles {label, desc, cloneFrom}`, `DELETE rbac/roles/:key`, `POST rbac/reset`, `PUT team/:id/overrides {allow, deny}` | `team.manage` |
| Saved views | `POST views {page, name, params, shared}`, `DELETE views/:id` (creator or super admin) | any admin |
| Automation runs | `POST automations/tick` (claims the scheduled run, at most once per 10 min, respecting quiet hours in IST), `POST automations/:id/run {mode, userIds, title, body, icon}` (server applies cooldown and cap), `PATCH automations/config {quietHours, automationCap}` | `automations.manage` |
| Data | `POST backup/downloaded` (audit entry). To restore a backup, run `npm run db:import` on the server | `data.manage` |

Permissions are resolved on every request from the role (built-in or custom, `settings.rbac`) plus the admin's personal overrides. `GET me` and `snapshot.me.permissions` return the effective list, so the portal shows exactly what the API allows.

## Product photos

Every product carries three photo fields:

| Field | Contents |
|---|---|
| `images` | The grower's own uploads. These are the only photos stored on the listing. |
| `coverImage` | The common catalogue photo for the crop, or `null` for crops outside the catalogue. |
| `gallery` | What buyers see, in order: `coverImage` first, then `images`. |

The crop comes from `catalogSlug` in the create/update body, or is matched from the listing name ("Thakkali" → `tomato`). A listing still needs at least one photo of the grower's own. `GET /v1/meta` returns `catalog: [{ slug, name, category, unit, image }]`.

## Real-time and push

The server sends change signals, not data. Clients react by refetching through the normal endpoints.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/v1/events/ticket` | Bearer (optional) | Returns `{ ticket, expiresIn: 60 }`. |
| GET | `/v1/events?ticket=…` | ticket | Server-Sent Events. Without a ticket, the stream is a guest stream (public changes only). |
| POST | `/v1/admin/events/ticket` | admin Bearer | Returns a staff stream ticket. |
| GET | `/v1/admin/events?ticket=…` | ticket | Staff stream: every change. |
| GET | `/v1/push/config` | — | Returns `{ enabled, publicKey }` (VAPID). |
| POST | `/v1/push/subscriptions` | Bearer | Body `{ endpoint, keys: { p256dh, auth } }`: the browser's `PushSubscription.toJSON()`. |
| POST | `/v1/push/unsubscribe` | — | Body `{ endpoint }`. Called on sign-out. |

Stream events:

- `ready`: `{ at, live }`, sent on connect. Refetch once after a reconnect.
- `change`: `{ topics: ['products', 'deals', …], notifications?: [ids] }`, coalesced over 250 ms.

Streams end after 30 minutes. Reconnect with a new ticket.

Every row inserted into `notifications` is also sent as a push to the person's registered devices. This covers deal updates, admin messages, broadcasts and verification results.

## Internal

`POST /internal/jobs/:name` with `Authorization: Bearer <JOBS_TOKEN>`. The available jobs are `auto-verify`, `push` and `housekeeping`.
