# Verdant Vision — Admin Portal (React + Vite)

The operations console for the Verdant Vision marketplace. It is a **standalone project**, separate from the
customer app (buyer/seller). It contains only admin screens: admin sign-in → dashboard → admin operations.

```
verdant-vision-app/          (parent folder)
├── verdant-vision-app/      ← customer app (buyer + seller), deployed on its own
└── verdant-admin/           ← this project (admin only)
    ├── src/
    │   ├── data/       store.js · seed.js · selectors.js · insights.js (segments, health, cohorts, areas) · risk.js · automations.js · market.js · constants.js
    │   ├── services/   one file per domain: every write is permission-checked, validated, audited, async
    │   ├── context/    AuthContext (session, idle timeout, RBAC) · ToastContext
    │   ├── components/ ui.jsx (design kit, DataTable, modals) · charts.jsx · Layout · CommandPalette
    │   └── pages/      Login, Dashboard, Verifications, Users, UserDetail, Products, Deals, DealDetail,
    │                   Finance, Support, Broadcasts, Analytics, Audit, Settings
    └── vite.config.js
```

## Run it

```bash
cd verdant-admin
npm install
npm run dev      # http://localhost:5174  → admin sign-in → dashboard
npm run build    # writes dist/  (deploy that folder to its own site, e.g. admin.yourdomain.com)
npm run preview  # serve the production build locally
```

## Data

All data comes from the Verdant Vision API ([`../backend`](../backend/)); start it first (`npm run dev` there → :4000). Vite proxies `/v1` to it in development; for a deployed build set `VITE_API_URL`.

- **Reads:** `GET /v1/admin/snapshot` gives the whole marketplace in this portal's data shape. It is cached in `src/data/store.js` and refreshed after every action, every 15 s, and on tab focus. The client-side analytics (segments, risk, forecasts) work on it unchanged.
- **Writes:** each service in `src/services` calls one endpoint. The server checks permissions (including custom roles and overrides), business rules and maker–checker, writes in a single transaction and audits.
- **Sign-in:** `POST /v1/admin/auth/login` (bcrypt, server-side lockout). Tokens are kept in sessionStorage and rotated automatically.
- **Backups:** download from Settings → Data. Restoring is a server command (`npm run db:import`), because it replaces the live database.

### Demo sign-ins (one per role — change them in Settings → Team before sharing the link)

| Role | Email | Password |
|---|---|---|
| Super admin | admin@verdantvision.in | Admin@123 |
| Operations | ops@verdantvision.in | Ops@12345 |
| Finance | finance@verdantvision.in | Finance@123 |
| Support | support@verdantvision.in | Support@123 |

## What it does

| Area | Features |
|---|---|
| **Customer insights** *(new)* | Buyer segments (Champions, Loyal, Promising, New, At risk, Dormant, Never purchased) and grower segments (Top, Active, Needs attention, Idle, Onboarding), each with a recommended play, member table, CSV and one-click messaging. Grower onboarding funnel, weekly cohort retention heatmap, outbox of sent messages |
| **Areas & demand** *(new)* | Leaflet map of Chennai (opportunity / demand / supply), per-area requests, live listings, fill rate, average pickup distance, what buyers want vs. what growers offer, and a recommendation (recruit growers, under-supplied, grow demand, balanced) |
| **Ratings & reviews** *(new)* | Average rating trend, distribution, auto-flags (1–2★, abuse, phone numbers/links), hide with reason (buyer notified, star rating kept), restore, mark checked, growers to coach |
| **Customer 360** *(new, on every user)* | Explainable 0–100 health score (each factor shown), segment, lifetime value, favourite category and growers, merged activity timeline, direct message, message history |
| **Messaging** *(new)* | Personalised in-app messages (`{name}`, `{area}`) to a segment, an area or one person, 10 templates, live phone preview per recipient, confirmation above 25 recipients, outbox + audit |
| **Risk center** *(new)* | 8 explainable fraud/abuse signals (cancel abuse, new-account burst, large wallet on new account, shared phone number, review rings, decline abuse, off-platform payment attempts, review bombing) → 0–100 risk score per user. Evidence with links, case workflow (clear with reason / watch / contact / suspend). A cleared case reopens only if a new signal fires |
| **Automations** *(new)* | "When <customer condition> → send <message>" rules (8 triggers, 5 ready-made rules, start switched off). Dry run, run now, per-person cooldown, per-run cap, quiet hours 9 pm–7 am, scheduler safe across tabs, run history, audit |
| **Market intelligence** *(new)* | 14-day demand forecast with 80% band (level × trend × weekday pattern), busiest day ahead, category outlook with days-of-stock cover, price benchmarks per product (range strip, median, avg sold), price-outlier listings to check |
| **Dashboard** | KPIs, "action needed" queue (verifications past SLA, tickets, adjustments, disputes, stale deals, low-wallet sellers, ledger issues), daily GMV & revenue charts, pipeline, top growers, latest deals |
| **Verifications** | Oldest-first queue with SLA colouring, photo lightbox with zoom, seller context & previous decisions, **mandatory 4-point checklist**, three outcomes: approve / request changes / reject (reason sent to grower), decision history, auto/manual mode |
| **Users** | Filters (buyers, sellers, unverified, low wallet, suspended…), search, sort, paging, CSV. Profile page with wallet, deals, listings, tickets, **internal notes**, per-user admin activity; suspend with reason (pauses listings, restored on reinstate) |
| **Products** | Status/category filters incl. reported & low stock, **bulk feature / hide / unhide**, hide requires a reason sent to the grower, detail panel with verification history |
| **Deals** | Status + stale + disputed filters, deal page with chronological timeline, money breakdown, linked wallet transactions & tickets, buyer–seller messages, **flag/resolve disputes**, admin cancel with full refund, internal notes |
| **Wallets & finance** | Revenue ledger, wallet transactions, balances, **maker–checker adjustment approvals**, **integrity checks** (balance vs. ledger reconciliation, over-refunds, missing commission, overdue deals), CSV per tab |
| **Support tickets** | Open → In progress → Waiting for user → Resolved → Closed, auto-priority, first-response SLA, assignment ("assigned to me"), replies to the user (in-app notification), internal notes, resolve with capped goodwill refund |
| **Broadcasts** | Live preview, audience reach count, confirm before send, end banner |
| **Reports & analytics** | 7/30/90-day funnel, acceptance/completion/cancel rates, median time-to-accept, repeat buyers, daily requests & sign-ups, GMV by category/area/product, seller leaderboard, daily CSV |
| **Audit log** | Every admin action with actor & role, filters (category, admin, period), links to the affected record, CSV |
| **Settings** | Marketplace rules (validated, shows a diff before applying), admin policies (dual approval, limits, SLAs, idle timeout), **team & roles** (add, change role, deactivate, reset password, forced password change), my account, JSON backup/restore |
| **Everywhere** | Grouped navigation, live activity bell (unread since last visit), light/dark/system theme (`T`), `G` + key shortcuts and `?` help, role-based access (menu + routes + every service call), `Ctrl/⌘ + K` command palette, live sync across admin tabs, idle sign-out, login lockout after 5 attempts, double-submit protection, loading/empty/error states, mobile layout |

## Design decisions

* **One data contract.** The admin uses the same keys, status names (`data/constants.js`) and transaction/notification
  shapes as the customer app, so both can point at one backend without data migration.
* **Read–modify–write on the latest copy.** `store.commit()` re-reads storage before every write, so one admin tab never
  overwrites a change another tab made a moment earlier. Cross-tab changes arrive through the `storage` event.
* **Money never changes silently.** Balances change only through business rules or an approved adjustment; each one
  writes a transaction, a user notification and an audit entry. Approval must come from a second admin (configurable).
* **Admin-only data is additive.** New fields (`adjustments`, `adminConfig`, `adminNotes`, `dispute`, `reviews`,
  ticket `notes/assignee`) are ignored by the customer app, so nothing there breaks.
* **Swappable maps.** Maps use [Leaflet](https://leafletjs.com) through one component, `components/map/MapView.jsx`,
  which takes plain lat/lng markers. Pages never touch Leaflet or a tile server. To change the map:
  * **Tile provider:** set `VITE_MAP_PROVIDER` (`osm` | `carto` | `mapbox`) and `VITE_MAP_KEY` in `.env`, or add an entry in
    `src/lib/map/config.js`. Default is OpenStreetMap (no key); use a commercial provider for heavy production traffic.
  * **Map engine** (Google Maps, MapLibre…): rewrite `MapView.jsx` against the same props.

## Still to move server-side

1. Automations: triggers are evaluated in the portal. The server claims each scheduled run once and applies cooldowns, but runs happen only while an admin has the portal open. A server cron job would make them independent of the portal.
2. Risk signals and analytics are computed from the snapshot. For very large datasets, move them to SQL views and paginated endpoints.
