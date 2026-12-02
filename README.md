# FindMyFlat · Nagpur

Interactive map-first housing & rent-room discovery web app built exclusively for **Nagpur, Maharashtra** in pure **TypeScript** using **Express** and **React**.

## Highlights

- **Apple Maps / Google Maps-Inspired UI**: Full-bleed MapLibre GL JS canvas with frosted translucent floating search bar (`/` shortcut), single-row quick-filter rail, collapsible left drawer (bottom sheet on mobile), and bottom-right map controls (`Map` light, `Dark`, `Satellite`, `2D/3D`, recenter, locate, zoom).
- **Custom 3D Building & House Models**: Distinct multi-part 3D property models (`client/src/building3d.ts`) that stand out from muted background city buildings:
  - **Flats (`flat`)**: Landscaped courtyard pad, ground lobby podium + entrance canopy, stepped residential tower + side wing with protruding floor/balcony slabs, and rooftop penthouse crown.
  - **Independent Houses (`independent_house`)**: Green garden lawn, perimeter compound wall with front gate gap, cream walls, front porch veranda, 7-step pitched terracotta roof, and chimney stack.
  - **Rooms / PGs / 1 RK (`room`, `pg`, `studio_1rk`)**: Compact co-living block with balcony bands and rooftop terrace.
- **163 Nagpur Localities & Indicative Rent Benchmarks**: Browse Nagpur localities across `Prime`, `Upper Mid`, `Mid`, `Budget`, and `Outskirts` tiers with indicative monthly rent ranges (`PG/Room`, `1 RK`, `1 BHK`, `2 BHK`, `3 BHK`). Area references derived from the unverified import are labeled approximate in their locality notes.
- **Interactive Filters & Zero Dead-Ends**:
  - Quick chips for `All`, `Flats`, `Houses`, `Rooms & PGs`, `1 RK`, `BHK`, `Budget` (with interactive rent slider + presets), `Furnishing`, `For` (preferred tenant), and full `Filters` modal (including `Minimum Area` slider, locality, tier, amenities, verified, and saved).
  - Removable active filter pills and URL query sync (`?types=...`, `?bhk=...`, `?locality=...`, `?place=...`).
  - Smart proximity fallback: when a chosen locality or strict filter has no exact match, the drawer and map automatically display the nearest Nagpur options alongside that locality's indicative rent benchmark.
- **Nagpur Rental Data**: 54 source-attributed Square Yards records plus 300 user-provided unverified illustrative listings across 100 areas. Imported homes/flats/PGs carry availability and property details; the 300-record dataset is clearly marked unverified and owner phone/name fields are excluded.
- **Full CRUD, Bulk JSON Import & Export**: Add single listings (with click-on-map coordinate picker), edit pre-filled listings, 2-step delete confirmation, bulk import JSON (`locality_id` auto-geocodes to Nagpur coordinates when `lat`/`lng` are `null`), and export filtered listings to JSON.

## Project Structure

```text
├── shared/   # @findmyflat/shared — TS types, 163 Nagpur localities, filters & INR utils
├── server/   # @findmyflat/server — Express 5 REST API + JSON file persistence
└── client/   # @findmyflat/client — React 19 + Vite + MapLibre GL JS frontend
```

## API Endpoints

- `GET /api/health` — Service health & locality count
- `GET /api/city` — Nagpur config (`bbox`, `center`, `meta`, `localities`)
- `GET /api/dataset` — Full canonical Nagpur dataset (`meta`, schemas, `localities`, `listings`)
- `GET /api/listings` — List/filter Nagpur properties (`q`, `type`, `mode`, `bhk`, `minPrice`, `maxPrice`, `localityId`, `sortBy`)
- `GET /api/listings/:id` — Get a single listing
- `POST /api/listings` — Create a listing (auto-resolves Nagpur `locality_id` → `lat`/`lng` when omitted)
- `POST /api/listings/import` — Bulk import JSON (`{ listings: [...] }` or array; supports `replaceAll` / `clearSamples`)
- `PUT /api/listings/:id` — Update a listing
- `DELETE /api/listings/:id` — Delete a listing
- `DELETE /api/listings/samples` — Remove entries with `is_sample: true`

## Getting Started

```bash
npm install
npm run dev
```

- **Frontend (React + Vite)**: `http://localhost:5173`
- **Backend (Express API)**: `http://localhost:4000`

### Production Build & Run

```bash
npm run build
PORT=4173 npm start
```

### Checks & Tests

```bash
npm run typecheck  # Typecheck shared, server, and client
npm test           # Run Vitest suite (shared filters, server API, 3D building geometry)
```

## Importing Nagpur Data

Bundled datasets: `server/data/nagpur-rentals-complete.json` (54 Square Yards records) and `server/data/nagpur-all-areas-rentals.json` (300 user-provided unverified illustrative records). Runtime-normalized listings are stored in `server/data/nagpur-listings.json`. The 300 imported entries have no declared source and are not verified live properties; contact names/phone numbers and unavailable image paths are omitted.

Use **+ Add / Import** in the UI or `POST /api/listings/import` to add or replace listings:

```json
{
  "listings": [
    {
      "locality_id": "pratap-nagar",
      "type": "flat",
      "bhk": 2,
      "title": "2 BHK near Subhash Nagar Metro",
      "rent": 18500,
      "deposit": 37000,
      "area_sqft": 1050,
      "furnishing": "semi-furnished",
      "available_for": ["family", "working_women"],
      "amenities": ["lift", "parking", "balcony", "security"],
      "address": "Near Subhash Nagar Metro Station, Pratap Nagar, Nagpur",
      "lat": null,
      "lng": null,
      "source": "owner",
      "verified": true
    }
  ]
}
```
