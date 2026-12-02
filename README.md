# FindMyFlat · Nagpur

Interactive map-first housing & rent-room discovery platform exclusively for **Nagpur**, built end-to-end in **TypeScript** with **Express** + **React**.

## Stack

- **`shared/` (`@findmyflat/shared`)**: TypeScript domain types, 30 Nagpur localities & bounding coordinates, filtering, sorting, and INR formatting/parsing utilities.
- **`server/` (`@findmyflat/server`)**: Express 5 TypeScript REST API (`GET/POST/PUT/DELETE /api/listings`, bulk JSON import `POST /api/listings/import`, placeholder cleanup) backed by `server/data/nagpur-listings.json`.
- **`client/` (`@findmyflat/client`)**: React 19 + TypeScript + Vite + MapLibre GL JS with a Google Maps / Apple Maps-inspired UI:
  - Full-bleed interactive Nagpur map (`Map` light mode, `Dark` mode, and `Satellite` mode + 2D/3D buildings)
  - Floating frosted search capsule with Nagpur locality + metro proximity autocomplete
  - Floating category & budget filter chips (`All`, `Flats`, `Rent Rooms`, `Buy`, `Rent`, `BHK`, `Budget`, `More Filters`)
  - Smooth collapsible place drawer & mobile bottom sheet
  - **Add Listing** (with click-on-map pin picker) & **Bulk JSON Import** modal

## Quick Start

```bash
npm install
npm run dev
```

- Frontend (React + Vite): `http://localhost:5173`
- Backend (Express API): `http://localhost:4000`

## Scripts

```bash
npm run dev        # Run Express server and React client concurrently
npm run build      # Build shared, server, and client
npm run typecheck  # Typecheck all workspaces
npm test           # Run Vitest unit & API tests
```

## Importing Nagpur Flats & Rent Rooms

Use the **"+ Add / Import"** button in the top bar or `POST /api/listings/import`:

```json
[
  {
    "title": "2 BHK Flat near Metro",
    "category": "flat",
    "mode": "rent",
    "price": 18500,
    "locality": "Pratap Nagar",
    "bhk": 2,
    "areaSqft": 1020,
    "furnishing": "semi-furnished",
    "amenities": ["Lift", "Parking", "Security"]
  },
  {
    "title": "Single AC Room for Students",
    "category": "rent_room",
    "mode": "rent",
    "price": 7000,
    "locality": "Dharampeth",
    "roomType": "private_room",
    "preferredTenant": "students",
    "amenities": ["Wi-Fi", "AC"]
  }
]
```

If `lat` and `lng` are omitted, coordinates are automatically resolved from the Nagpur `locality`.
