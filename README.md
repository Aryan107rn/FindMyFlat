# FindMyFlat · Nagpur

Full-stack, map-first housing & rental discovery platform built exclusively for **Nagpur, Maharashtra** in pure **TypeScript** — powered by **React 19 + MapLibre GL JS**, **Express 5**, **PostgreSQL 18** (`cube` + `earthdistance` + `pg_trgm` + `tsvector`), **Redis 7**, and **`pg-boss`**.

---

## Table of Contents

- [Key Features](#key-features)
- [Architecture & Project Structure](#architecture--project-structure)
- [System Design (HLD & LLD)](#system-design-hld--lld)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [API Reference](#api-reference)
- [Database Migrations & Seed Data](#database-migrations--seed-data)
- [Testing & CI](#testing--ci)
- [Bulk JSON Import Format](#bulk-json-import-format)

---

## Key Features

### Interactive Nagpur Map & 3D Property Models
- **Full-Bleed MapLibre GL JS Canvas**: Frosted floating search bar (`/` shortcut), quick-filter chip rail, collapsible results/areas drawer (responsive bottom sheet on mobile), and map controls (`Light`, `Dark`, `Satellite`, `2D/3D`, `Cls` cluster mode, recenter, locate, zoom).
- **Custom Multi-Part 3D Building Models** (`client/src/building3d.ts`):
  - **Flats (`flat`)**: Courtyard pad, lobby podium with canopy, stepped tower + balconies, and rooftop crown.
  - **Independent Houses (`independent_house`)**: Garden lawn, compound perimeter wall with gate, veranda, 7-step pitched terracotta roof, and chimney.
  - **Rooms / PGs / 1 RK (`room`, `pg`, `studio_1rk`)**: Compact co-living blocks with balcony bands and terrace.
- **163 Nagpur Localities & 12 Hubs**: Indicative monthly rent tiers (`PG/Room`, `1 RK`, `1 BHK`, `2 BHK`, `3 BHK`) across Nagpur (`Prime`, `Upper Mid`, `Mid`, `Budget`, `Outskirts`), live PostgreSQL `PERCENTILE_CONT(0.5)` median benchmarks, and **Near Hub** commute radius filters (`VNIT`, `MIHAN SEZ`, `Sitabuldi Metro`, `Zero Mile`, etc.).
- **Server-Side Map Clustering (`Cls`)**: Zoom-adaptive PostgreSQL lat/lng grid aggregation (`GET /api/listings/clusters`) with interactive count + min-rent bubbles.

### Backend Engineering
- **Pure PostgreSQL 18 Engine**: Normalized schema (`schema_migrations`, `localities`, `nagpur_hubs`, `listings`, `users`, `refresh_tokens`, `saved_listings`, `visit_inquiries`, `notifications`, `listing_uploads`) with `GIST (ll_to_earth(lat, lng))` spatial indexing, `GIN` trigram + `tsvector` full-text search, and cursor-based pagination.
- **Auth, Refresh Token Rotation & RBAC**:
  - `scrypt` password hashing (`timingSafeEqual`), 15-minute HS256 JWT access tokens, and 7-day HTTP-only `fmf_refresh` cookies stored as SHA-256 hashes in PostgreSQL with automatic reuse-detection family revocation.
  - Role-based access control (`tenant`, `owner`, `admin`), per-listing `owner_id` enforcement (`403` across owners), and automatic guest phone masking.
- **Tenant & Owner Workflows**: Cross-device PostgreSQL wishlist sync on login (`POST /api/saved/sync`), inline **Schedule a Visit** requests, and an **Owner Inbox** (`Accept` / `Decline` / `Cancel` with notes).
- **Caching, Hardening & OpenAPI**:
  - Redis (`ioredis`) caching with automatic `MemoryCacheStore` fallback, `X-Cache: HIT|MISS` headers, and prefix invalidation on listing mutations.
  - `helmet` security headers, `express-rate-limit` policies (`429 RATE_LIMITED`), `X-Request-Id` tracing with structured JSON access logs, Zod request validation, and Swagger UI at `/api/docs`.
- **Background Jobs & Media Uploads**:
  - **`pg-boss` v12** PostgreSQL queues for async bulk imports (`202 Accepted` + job polling), async visit notifications (webhook / email log), and catalog health sweeps.
  - **`multer`** image upload pipeline (`POST /api/uploads`, JPEG/PNG/WEBP up to 5 MB, max 6 photos per upload) served statically under `/uploads/*`.

---

## Architecture & Project Structure

```text
FindMyFlat/
├── shared/                      # @findmyflat/shared — TS types, 163 Nagpur localities, 12 hubs, filters & fuzzy match
├── server/                      # @findmyflat/server — Express 5 REST API
│   ├── data/                    # Bundled Nagpur rental JSON datasets (354 seeded listings)
│   └── src/
│       ├── auth/                # scrypt hashing, JWT helpers, optionalAuth / requireAuth / requireRole
│       ├── cache/               # Redis (ioredis) + in-memory TTL/prefix-invalidation cache
│       ├── db/migrations/       # 001_postgres.sql, 002_auth_workflows.sql, 003_jobs_uploads_notifications.sql
│       ├── docs/                # OpenAPI 3.1 spec + Swagger UI setup
│       ├── errors/              # AppError hierarchy
│       ├── jobs/                # pg-boss queues & workers (bulk import, visit notify, sweep)
│       ├── middleware/          # X-Request-Id JSON logger & express-rate-limit policies
│       ├── uploads/             # multer disk storage & MIME/size validation
│       └── validation/          # Zod schemas & formatted error responses
├── client/                      # @findmyflat/client — React 19 + Vite + MapLibre GL JS
│   └── src/components/          # Map, TopBar, Drawer, DetailSheet, Auth, Inquiries, Add/Import, Filters modals
├── docs/
│   └── FindMyFlat-System-Design.pdf  # 5-page HLD & LLD System Design specification
├── .github/workflows/ci.yml     # GitHub Actions CI (typecheck + build + PostgreSQL 18 / Redis tests)
├── Dockerfile                   # Multi-stage Node 22 production build
└── docker-compose.yml           # PostgreSQL 18 + Redis 7 + FindMyFlat full-stack orchestration
```

### System Design (HLD & LLD)

The complete 5-page **High-Level Design (HLD)** and **Low-Level Design (LLD)** specification is available in [`docs/FindMyFlat-System-Design.pdf`](docs/FindMyFlat-System-Design.pdf):

- **System Architecture & C4 Container Diagram**: Supply/Demand ingress, Express 5 gateway, `pg-boss` background workers, geospatial domain engine, PostgreSQL 18, and Redis 7 boundaries.
- **Runtime Auth & Async Flows**: `scrypt` + JWT/HttpOnly refresh token rotation (`SELECT ... FOR UPDATE`), async bulk imports, Multer photo uploads, and webhook/email notifications.
- **Database Schema & Indexing (LLD)**: PostgreSQL 18 ERD across 9 core tables (`users`, `refresh_tokens`, `localities`, `nagpur_hubs`, `listings`, `listing_uploads`, `saved_listings`, `visit_inquiries`, `notifications`), `GIST`/`GIN` indexes, `PERCENTILE_CONT` locality analytics, and zoom-adaptive clustering SQL.
- **Service Contracts, RBAC & REST API**: `ListingRepository`, `CacheStore`, `JobQueue`, `createPhotoUploader`, role-based permissions (`Guest`, `Tenant`, `Owner`, `Admin`), and REST endpoint summary.

---

## Getting Started

Prerequisites for local non-Docker development: **Node.js >= 22**, **PostgreSQL 18** (`initdb`, `pg_ctl`, `createdb`, with `pg_trgm`, `cube`, `earthdistance` extensions).

### Option A: Local PostgreSQL Cluster (`.pgdata`)

```bash
npm install
npm run db:init                                              # First time only: initialize .pgdata/
npm run db:start                                             # Start PostgreSQL on 127.0.0.1:5432
createdb -h 127.0.0.1 -p 5432 -U findmyflat findmyflat       # First time only: create database
npm run dev                                                  # Run Vite (5173) + Express API (4000)
```

### Option B: Full-Stack Docker Compose (PostgreSQL 18 + Redis 7 + App)

```bash
docker compose up -d --build
```

Open `http://localhost:4000` (or run `docker compose up -d db redis` if developing locally with `npm run dev`).

### Production Build & Run (Local)

```bash
npm run build
PORT=4173 npm start
```

- **Dev Frontend (Vite):** `http://localhost:5173` (proxies `/api` to `http://localhost:4000`)
- **API & Production Server:** `http://localhost:4000` (or custom `PORT`)
- **Interactive Swagger Docs:** `http://localhost:4000/api/docs`

---
##System Design
<img width="1009" height="527" alt="image" src="https://github.com/user-attachments/assets/90991ece-9667-4f3b-bc41-60f378490df8" />


## Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `4000` | HTTP server port |
| `DATABASE_URL` | `postgres://findmyflat@127.0.0.1:5432/findmyflat` | PostgreSQL 18 connection string |
| `REDIS_URL` | *(unset — uses in-memory cache)* | Optional Redis connection URL (e.g., `redis://127.0.0.1:6379`) |
| `JWT_SECRET` | *(random per-process secret in dev)* | Signing secret for 15-minute HS256 access tokens |
| `NOTIFY_WEBHOOK_URL` | *(unset — logs email notifications in DB)* | Optional webhook target for `pg-boss` visit notification jobs |
| `LOG_REQUESTS` | `true` (disabled when `NODE_ENV=test`) | Set `'false'` to disable structured JSON access logs |

---

## API Reference

Interactive OpenAPI 3.1 documentation is available at `GET /api/docs` and `GET /api/openapi.json`.

### System, Reference & Analytics
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/health` | Public | DB status, listing/locality/hub counts, cache hit/miss stats, and `pg-boss` queue info |
| `GET /api/city` | Public | Nagpur map center, bounding box, tiers metadata, and 163 localities |
| `GET /api/hubs` | Public | 12 Nagpur Metro, campus & IT hubs *(cached)* |
| `GET /api/analytics/localities` | Public | Live SQL min / `PERCENTILE_CONT(0.5)` median / avg / max rents per locality *(cached)* |
| `GET /api/search/suggest?q=` | Optional | Typo-tolerant fuzzy suggestions across localities, hubs & listings |
| `GET /api/dataset` | Optional | Canonical dataset bundle (`meta`, `rental_sources`, `localities`, `hubs`, `listings`) |

### Listings, Geospatial Search & Clustering
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/listings` | Optional | Query by `bbox`, `nearHub`, `maxKm`, `near`, `radiusKm`, `q`, filters, `sortBy`, `cursor`, `limit` |
| `GET /api/listings/clusters` | Public | Zoom-adaptive PostgreSQL geospatial grid clusters (`bbox`, `zoom`) *(cached)* |
| `GET /api/listings/:id` | Optional | Fetch single listing (owner phone masked for guests) |
| `POST /api/listings` | `owner` / `admin` | Create listing (Zod-validated, auto-resolves `locality_id` → `lat`/`lng`, sets `owner_id`) |
| `PUT /api/listings/:id` | Owner / `admin` | Update listing (`403` if caller does not own listing) |
| `DELETE /api/listings/:id` | Owner / `admin` | Delete listing (`403` if caller does not own listing) |
| `DELETE /api/listings/samples` | `admin` | Remove illustrative `is_sample: true` entries |

### Auth & Sessions
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `POST /api/auth/register` | Public | Register `tenant` or `owner` account; returns JWT + `fmf_refresh` HTTP-only cookie |
| `POST /api/auth/login` | Public | Authenticate with email/password |
| `POST /api/auth/refresh` | Refresh Cookie | Rotate refresh token (revokes entire session family on token reuse) |
| `POST /api/auth/logout` | Cookie | Revoke active refresh token and clear cookie |
| `GET /api/auth/me` | Bearer JWT | Return authenticated user profile |

### Saved Flats, Visit Inquiries, Uploads & Jobs
| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /api/saved` | Bearer JWT | Get user's saved listing IDs and full listings |
| `POST /api/saved/sync` | Bearer JWT | Merge guest `localStorage` saved IDs into PostgreSQL |
| `POST` / `DELETE /api/saved/:listingId` | Bearer JWT | Save or unsave a listing |
| `POST /api/listings/:id/inquiries` | Bearer JWT | Submit visit inquiry (`preferred_date`, `message`); enqueues async notification |
| `GET /api/inquiries` | Bearer JWT | Fetch `sent` inquiries and owner `received` inbox |
| `PATCH /api/inquiries/:id` | Tenant / Owner / `admin` | Owner accepts/declines (with `owner_note`) or tenant cancels |
| `POST /api/uploads` & `GET /uploads/*` | `owner` / `admin` | Multipart upload for up to 6 JPEG/PNG/WEBP images (max 5 MB each) |
| `POST /api/listings/import` | `owner` / `admin` | Bulk JSON import (`?async=true` returns `202` via `pg-boss`; `replaceAll` is `admin`-only) |
| `GET /api/jobs/:queue/:id` | `owner` / `admin` | Inspect `pg-boss` job state and output |
| `POST /api/jobs/sweep` | `admin` | Trigger background catalog health sweep & analytics cache warm (`202 Accepted`) |
| `GET /api/notifications` | Bearer JWT | Fetch async visit notification delivery log |

---

## Database Migrations & Seed Data

Migrations in `server/src/db/migrations/` run automatically and idempotently on server startup (`repo.init()`):

1. `001_postgres.sql` — Extensions (`pg_trgm`, `cube`, `earthdistance`), `schema_migrations`, `localities`, `nagpur_hubs`, `listings` (with `GIST (ll_to_earth(lat, lng))`, stored `tsvector`, and trigram `GIN` indexes).
2. `002_auth_workflows.sql` — `users`, `refresh_tokens`, `listings.owner_id`, `saved_listings`, `visit_inquiries`.
3. `003_jobs_uploads_notifications.sql` — `notifications`, `listing_uploads`.

Initial listings seed automatically when `listings` is empty from `server/data/nagpur-listings.json` (fallback: `nagpur-rentals-complete.json` with **54** Square Yards listings + `nagpur-all-areas-rentals.json` with **300** illustrative sample records — clearly marked `verified: false`, excluding phone/name fields).

---

## Testing & CI

```bash
npm run typecheck  # Typecheck @findmyflat/shared, @findmyflat/server, and @findmyflat/client
npm test           # Run Vitest suite (3 files: shared filters, 3D geometry, PostgreSQL + pg-boss API integration)
```

The API integration suite ([server/src/__tests__/api.test.ts](server/src/__tests__/api.test.ts)) spins up an isolated temporary PostgreSQL schema (`test_<uuid>`) and `boss_<schema>` per test case and cleans them up in `afterEach`. GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs `typecheck`, `build`, and `test` against `postgres:18-alpine` and `redis:7-alpine` on every push/PR.

---

## Bulk JSON Import Format

Use **+ Add / Import** in the UI or `POST /api/listings/import` (`?async=true` to process via `pg-boss`). Listings with `locality_id` and `lat: null` / `lng: null` automatically resolve to that Nagpur locality's coordinates:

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
