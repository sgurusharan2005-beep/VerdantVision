# Verdant Vision — Admin Portal (React + Vite)

The operations console for the Verdant Vision marketplace. It is a **standalone project**, separate from the
customer app (buyer/seller). It contains only admin screens: admin sign-in → dashboard → admin operations.

```
verdant-vision-app/          (parent folder)
├── verdant-vision-app/      ← customer app (buyer + seller), deployed on its own
└── verdant-admin/           ← this project (admin only)
    ├── src/
    │   ├── data/       store.js (data adapter) · seed.js (sample data) · selectors.js · insights.js (segments, health, cohorts, areas) · constants.js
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

The customer app and this admin run on different addresses, so browsers keep their storage apart. Until a shared
backend exists, the admin creates its own sample marketplace on first run (`src/data/seed.js`, same data shape as the
customer app). To work on a copy of real data, use **Settings → Data → Restore from backup**.
Connecting both apps to one database/API is the step that makes admin actions reach customers live (see below).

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
| **Areas & demand** *(new)* | Chennai map (opportunity / demand / supply), per-area requests, live listings, fill rate, average pickup distance, what buyers want vs. what growers offer, and a recommendation (recruit growers, under-supplied, grow demand, balanced) |
| **Ratings & reviews** *(new)* | Average rating trend, distribution, auto-flags (1–2★, abuse, phone numbers/links), hide with reason (buyer notified, star rating kept), restore, mark checked, growers to coach |
| **Customer 360** *(new, on every user)* | Explainable 0–100 health score (each factor shown), segment, lifetime value, favourite category and growers, merged activity timeline, direct message, message history |
| **Messaging** *(new)* | Personalised in-app messages (`{name}`, `{area}`) to a segment, an area or one person, 10 templates, live phone preview per recipient, confirmation above 25 recipients, outbox + audit |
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

## Moving to a real backend

Only `src/data/store.js` (and `services/authService.js`) know about localStorage. Replace `commit()`/`useDB()` with API
calls (e.g. TanStack Query + REST/Supabase); the services are already async and permission-checked, and the pages already
handle pending/error states. Before handling real money:

1. Server-side auth with an admin role claim (the browser hash check here is demo-grade).
2. Enforce RBAC and maker–checker on the server; keep the audit log append-only in the database.
3. Run reconciliation as a scheduled job against the payment gateway's settlement reports.
