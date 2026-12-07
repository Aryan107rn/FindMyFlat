-- Phase 1: PostgreSQL schema for FindMyFlat (Nagpur) using cube + earthdistance + pg_trgm

CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA public;
CREATE EXTENSION IF NOT EXISTS cube SCHEMA public;
CREATE EXTENSION IF NOT EXISTS earthdistance SCHEMA public;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS localities (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  zone TEXT NOT NULL,
  tier TEXT NOT NULL,
  good_for JSONB NOT NULL DEFAULT '[]'::jsonb,
  note TEXT NOT NULL DEFAULT '',
  indicative_rents JSONB NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_localities_earth ON localities USING GIST (ll_to_earth(lat, lng));
CREATE INDEX IF NOT EXISTS idx_localities_name_trgm ON localities USING GIN (name gin_trgm_ops);

CREATE TABLE IF NOT EXISTS nagpur_hubs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  note TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_hubs_earth ON nagpur_hubs USING GIST (ll_to_earth(lat, lng));

CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  is_sample BOOLEAN NOT NULL DEFAULT FALSE,
  locality_id TEXT NOT NULL,
  locality_name TEXT NOT NULL,
  type TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'rent',
  bhk INTEGER,
  title TEXT NOT NULL,
  rent INTEGER NOT NULL CHECK (rent >= 0),
  deposit INTEGER,
  area_sqft INTEGER,
  furnishing TEXT NOT NULL DEFAULT 'semi-furnished',
  available_for JSONB NOT NULL DEFAULT '[]'::jsonb,
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  address TEXT NOT NULL DEFAULT '',
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  contact JSONB,
  photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  posted_on TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'owner',
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT,
  bathrooms INTEGER,
  floor TEXT,
  facing TEXT,
  parking TEXT,
  area_type TEXT,
  data_source TEXT,
  source_url TEXT,
  pg_details JSONB,
  available_from TEXT,
  maintenance_monthly INTEGER,
  pincode TEXT,
  landmarks JSONB NOT NULL DEFAULT '[]'::jsonb,
  gender_preference TEXT,
  sharing_type JSONB NOT NULL DEFAULT '[]'::jsonb,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(locality_name, '') || ' ' || coalesce(address, '') || ' ' || coalesce(description, ''))
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_earth ON listings USING GIST (ll_to_earth(lat, lng));
CREATE INDEX IF NOT EXISTS idx_listings_lat_lng ON listings (lat, lng);
CREATE INDEX IF NOT EXISTS idx_listings_locality_id ON listings (locality_id);
CREATE INDEX IF NOT EXISTS idx_listings_type_rent ON listings (type, rent);
CREATE INDEX IF NOT EXISTS idx_listings_bhk ON listings (bhk);
CREATE INDEX IF NOT EXISTS idx_listings_search_fts ON listings USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_listings_title_trgm ON listings USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_listings_locality_trgm ON listings USING GIN (locality_name gin_trgm_ops);

INSERT INTO schema_migrations (version, name)
VALUES (1, '001_postgres')
ON CONFLICT (version) DO NOTHING;
CREATE INDEX IF NOT EXISTS idx_listings_locality_trgm ON listings USING GIN (locality_name gin_trgm_ops);
