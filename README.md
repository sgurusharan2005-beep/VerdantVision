# Verdant Vision

Verdant Vision is a community marketplace for home-grown, pesticide-free produce in Chennai: terrace and backyard growers sell to buyers nearby.

| Folder | What it is | Run |
|---|---|---|
| [`backend/`](backend/) | **API**: Node.js, Express and PostgreSQL. Cloud-neutral, so it runs on AWS or GCP by changing env vars only | `cd backend && npm install && npm run setup && npm run dev` → http://localhost:4000 |
| [`verdant-vision-app/verdant-vision-react/`](verdant-vision-app/verdant-vision-react/) | **Customer app** for buyers and sellers (React + Vite). It talks to the API through `src/api/client.js` | `npm install && npm run dev` → http://localhost:5173. Requests to `/v1` are proxied to the API |
| [`verdant-admin/`](verdant-admin/) | **Admin portal** (React + Vite): operations, insights, risk, automations, market | `npm install && npm run dev` → http://localhost:5174 |

Start the backend first. [backend/README.md](backend/README.md) covers setup. [backend/docs/DEPLOYMENT.md](backend/docs/DEPLOYMENT.md) covers AWS and GCP, and [backend/docs/API.md](backend/docs/API.md) lists every endpoint.

> **Status:** the customer app already uses the API. The admin portal still keeps its own browser data. The API already serves
> everything it needs: the `/v1/admin/*` endpoints, plus `GET /v1/admin/snapshot` in the portal's data shape. The next step
> is switching the portal's adapter, `verdant-admin/src/data/store.js`, over to the API.
