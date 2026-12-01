# Verdant Vision

Community marketplace for home-grown, pesticide-free produce in Chennai. Terrace and backyard growers sell to buyers nearby.

The repository holds two separate projects:

| Folder | What it is | Run |
|---|---|---|
| [`verdant-vision-app/`](verdant-vision-app/) | **Customer app** (buyer + seller PWA, single `index.html`) | Open `index.html`, or `npx serve verdant-vision-app` |
| [`verdant-admin/`](verdant-admin/) | **Admin portal** (React + Vite): operations, customer insights, areas & demand, reviews, finance | `cd verdant-admin && npm install && npm run dev` → http://localhost:5174 |

Each project is deployed on its own. Details are in each folder's README.

> Both apps currently keep data in the browser (demo). The two apps share a data format, so connecting them to one backend
> (e.g. Supabase) is the step that makes admin actions reach customers live.
