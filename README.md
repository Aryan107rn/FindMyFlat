# FindMyFlat 

Interactive map-first housing & rent-room discovery platform built exclusively for **Nagpur, Maharashtra** in **TypeScript** with **Express** + **React**.

## Architecture

- **`shared/` (`@findmyflat/shared`)**: TypeScript schemas (`Listing`, `NagpurLocality`, `FilterCriteria`), **80 Nagpur localities** with coordinates and indicative monthly rent benchmarks, filtering, sorting, and INR formatting/parsing utilities.
- **`server/` (`@findmyflat/server`)**: Express 5 REST API backed by `server/data/nagpur-listings.json` and canonical dataset `server/data/nagpur-dataset.json`:
  - `GET /api/health`
  - `GET /api/city` & `GET /api/dataset`
  - `GET /api/listings` (with query filters)
  - `POST /api/listings` (auto-resolves Nagpur `locality_id` → `lat`/`lng` when omitted)
  - `POST /api/listings/import` (bulk JSON import with optional sample cleanup)
  - `PUT /api/listings/:id` & `DELETE /api/listings/:id`
  - `DELETE /api/listings/samples`
- **`client/` (`@findmyflat/client`)**: React 19 + TypeScript + Vite + MapLibre GL JS with a Google Maps / Apple Maps-inspired UI:
  - Full-bleed interactive Nagpur map (`Map` light, `Dark`, `Satellite`, and `2D/3D` toggle)
  - Distinct multi-part 3D property models (`flat`, `independent_house`, `room` / `pg` / `studio_1rk`) with hover/selection highlighting
  - Floating frosted search capsule (`/`) with 80 Nagpur localities autocomplete and quick filter chips (`All`, `Flats`, `Rooms & PGs`, `1 RK`, `Houses`, `BHK`, `Budget`, `Filters`)
  - Collapsible drawer (bottom sheet on mobile) with **Listings** & **Nagpur Areas (80)** tabs, URL filter sync, shortlist saving, **Edit** / 2-step **Delete**, **Export JSON**, and **Add / Bulk Import JSON** modal (with click-on-map pin picker)

## Quick Start

```bash
npm install
npm run dev
```

- React client (Vite): `http://localhost:5173`
- Express API: `http://localhost:4000`

## Scripts

```bash
npm run dev        # Run Express server and React client concurrently
npm run build      # Build shared, server, and client
npm run start      # Run production Express server (serves API + client/dist)
npm run typecheck  # Typecheck all workspaces
npm test           # Run Vitest unit & API tests
```
