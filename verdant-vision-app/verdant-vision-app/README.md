# Verdant Vision — Community home-grown produce marketplace

A complete, installable web app (PWA) for the Verdant Vision buyer–seller marketplace, with a full admin console.
Everything runs in the browser today; the data layer is isolated so a database (e.g. Supabase) can be plugged in later.

## What's in this folder

| File | Purpose |
|---|---|
| `index.html` | The whole app: buyer app, seller app and admin console (HTML + CSS + JS in one file) |
| `manifest.webmanifest` | Makes the app installable ("Add to Home screen") on Android, iOS and desktop |
| `sw.js` | Service worker — offline support and fast reloads |
| `icons/` | App icons (192, 512, maskable, Apple touch) |
| `netlify.toml`, `vercel.json` | Ready-made hosting configs with sensible security headers |
| `.nojekyll`, `robots.txt` | GitHub Pages and search-engine helpers |

## Run it

- **Quick look:** double-click `index.html`. Everything works except "install as app" and offline mode, which need a web server.
- **Local server:** `npx serve .` or `python3 -m http.server 8080`, then open http://localhost:8080

## Deploy (pick one — all free for this size)

**Netlify (fastest):** go to https://app.netlify.com/drop and drag this whole folder onto the page. You get a live `https://…netlify.app` link in seconds.

**Vercel:** `npm i -g vercel`, then run `vercel` inside this folder and accept the defaults.

**GitHub Pages:** push this folder to a repository → Settings → Pages → Deploy from branch → `main` / root.

**Any web host / cPanel:** upload all files to `public_html` (keep the `icons` folder).

The app uses hash routes (`#/home`, `#/admin`), so no server rewrite rules are needed.

## Key links once deployed

- Marketplace: `https://your-site/`
- Admin console: `https://your-site/#/admin`
- Demo admin login: **admin@verdantvision.in** / **Admin@123** (change it in Admin → Settings)

## Feature checklist (from the requirements)

- Guest browsing first; registration (name, mobile with OTP, email, location) only when needed
- Register as Buyer / Register as Seller; one account can switch roles (Switch tab)
- Seller onboarding collects products and approximate weekly quantities
- Search with filters: price, available time, location radius (5 km / 10 km / Not Defined), ratings
- Buyer wallet minimum ₹10; ₹2 deducted per deal request
- First product upload → photo verification (automatic or manual by admin) → then price & details
- Seller wallet minimum ₹20; Accept / Reject deal
- 15% commission deducted from seller wallet only after buyer marks Received
- Cancellation within 4 hours: ₹1 refunded, ₹1 retained
- Notification bell top-right; bottom tabs: Home, Cart / Revenue, Switch, Profile
- Extras from the pitch deck: pesticide-free assurance, traceability ID, in-app chat, ratings & reviews, grower profiles,
  favourites, receipts, weather, crop lifecycle reminders, gardening tips, community feed, help & support tickets

**Admin console:** dashboard (GMV, revenue, charts), verification queue, users (block / unblock, wallet adjustments),
listings (feature / hide), deals (inspect chats, cancel & refund), finance (revenue ledger, wallet transactions, balances),
reports & support (resolve with goodwill refunds), broadcasts (in-app announcements), editable marketplace rules,
JSON backup / restore, CSV exports and a full audit log.

All fees, minimum balances, commission and the cancellation window are editable in **Admin → Settings** and apply instantly.

## Before going live with real users

This build is ready for client demos, pilots and user testing. For a public launch with real money, these pieces must move to a server:

1. **Database** — data currently lives in each browser's local storage, so two phones don't see each other's listings yet.
   All reads and writes go through a small data layer (`load`, `save`, `DB.*` in the code), which is the only part to replace.
2. **Admin login** — the demo admin password is checked in the browser. Use server-side authentication (e.g. Supabase Auth with an admin role).
3. **OTP** — the code is shown on screen in demo mode. Connect an SMS provider (MSG91, Twilio, Firebase Phone Auth).
4. **Payments** — wallet top-ups are simulated. Connect Razorpay / Cashfree and credit wallets from a server webhook.
5. **Photos** — stored as compressed images in the browser. Move to object storage (Supabase Storage, S3, Cloudinary).

### Suggested tables when the database is added

`users`, `products`, `product_images`, `deals`, `deal_messages`, `wallet_transactions`, `notifications`,
`reports`, `broadcasts`, `settings`, `audit_log`, `crops`, `community_posts`, `favourites`.
The field names in the app's `DB` object map one-to-one to these tables.
