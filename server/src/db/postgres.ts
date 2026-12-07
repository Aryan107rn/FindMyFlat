import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import {
  findLocality,
  fuzzySimilarity,
  NAGPUR_HUBS,
  NAGPUR_LOCALITIES,
  type CreateListingInput,
  type InquiryStatus,
  type Listing,
  type ListingClustersResponse,
  type LocalityAnalytics,
  type NotificationRecord,
  type PropertyType,
  type PublicUser,
  type SearchSuggestionsResponse,
  type UserRole,
  type VisitInquiry,
} from '@findmyflat/shared';
import { DEFAULT_DATA_FILE, loadInitialSeedListings, normalizeListingInput } from './normalize.js';
import type {
  InquiryUpdateResult,
  ListingPage,
  ListingQueryOptions,
  ListingRepository,
  UserWithPassword,
} from './repository.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_FILES = ['001_postgres.sql', '002_auth_workflows.sql', '003_jobs_uploads_notifications.sql'];

async function readMigrationSql(fileName: string): Promise<string> {
  const candidates = [
    path.resolve(__dirname, 'migrations', fileName),
    path.resolve(__dirname, '../../src/db/migrations', fileName),
    path.resolve(process.cwd(), 'src/db/migrations', fileName),
    path.resolve(process.cwd(), 'server/src/db/migrations', fileName),
  ];
  for (const candidate of candidates) {
    try {
      return await fs.readFile(candidate, 'utf-8');
    } catch {
      // try next path
    }
  }
  throw new Error(`Migration SQL not found for ${fileName} in: ${candidates.join(', ')}`);
}

export const DEFAULT_DATABASE_URL = 'postgres://findmyflat@127.0.0.1:5432/findmyflat';

export interface PostgresRepositoryOptions {
  seedJsonPath?: string;
  schema?: string;
}

function encodeCursor(offset: number): string {
  return Buffer.from(JSON.stringify({ offset }), 'utf-8').toString('base64url');
}

function decodeCursor(cursor?: string | null): number {
  if (!cursor) return 0;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8')) as { offset?: unknown };
    const off = Number(parsed.offset);
    return Number.isInteger(off) && off >= 0 ? off : 0;
  } catch {
    return 0;
  }
}

function rowToListing(row: Record<string, unknown>): Listing {
  return {
    id: String(row.id),
    is_sample: Boolean(row.is_sample),
    locality_id: String(row.locality_id),
    locality_name: String(row.locality_name),
    type: row.type as Listing['type'],
    mode: row.mode as Listing['mode'],
    bhk: row.bhk == null ? null : Number(row.bhk),
    title: String(row.title),
    rent: Number(row.rent),
    deposit: row.deposit == null ? null : Number(row.deposit),
    area_sqft: row.area_sqft == null ? null : Number(row.area_sqft),
    furnishing: row.furnishing as Listing['furnishing'],
    available_for: (row.available_for as Listing['available_for']) ?? [],
    amenities: (row.amenities as string[]) ?? [],
    address: String(row.address ?? ''),
    lat: Number(row.lat),
    lng: Number(row.lng),
    contact: (row.contact as Listing['contact']) ?? null,
    photos: (row.photos as string[]) ?? [],
    posted_on: String(row.posted_on),
    source: row.source as Listing['source'],
    verified: Boolean(row.verified),
    description: row.description == null ? undefined : String(row.description),
    bathrooms: row.bathrooms == null ? null : Number(row.bathrooms),
    floor: row.floor == null ? null : String(row.floor),
    facing: row.facing == null ? null : String(row.facing),
    parking: row.parking == null ? null : String(row.parking),
    area_type: row.area_type == null ? null : String(row.area_type),
    data_source: row.data_source == null ? null : String(row.data_source),
    source_url: row.source_url == null ? null : String(row.source_url),
    pg_details: (row.pg_details as Record<string, unknown>) ?? null,
    available_from: row.available_from == null ? null : String(row.available_from),
    maintenance_monthly: row.maintenance_monthly == null ? null : Number(row.maintenance_monthly),
    pincode: row.pincode == null ? null : String(row.pincode),
    landmarks: (row.landmarks as string[]) ?? [],
    gender_preference: row.gender_preference == null ? null : String(row.gender_preference),
    sharing_type: (row.sharing_type as string[]) ?? [],
    distance_km: row.distance_km == null ? undefined : Number(Number(row.distance_km).toFixed(2)),
    owner_id: row.owner_id == null ? null : String(row.owner_id),
  };
}

function rowToPublicUser(row: Record<string, unknown>): PublicUser {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    phone: row.phone == null ? null : String(row.phone),
    role: row.role as UserRole,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

function rowToInquiry(row: Record<string, unknown>): VisitInquiry {
  return {
    id: String(row.id),
    listing_id: String(row.listing_id),
    listing_title: row.listing_title == null ? undefined : String(row.listing_title),
    locality_name: row.locality_name == null ? undefined : String(row.locality_name),
    listing_rent: row.listing_rent == null ? undefined : Number(row.listing_rent),
    tenant_id: String(row.tenant_id),
    tenant_name: row.tenant_name == null ? undefined : String(row.tenant_name),
    tenant_email: row.tenant_email == null ? undefined : String(row.tenant_email),
    tenant_phone: row.tenant_phone == null ? null : String(row.tenant_phone),
    owner_id: row.owner_id == null ? null : String(row.owner_id),
    preferred_date: String(row.preferred_date),
    message: String(row.message),
    status: row.status as InquiryStatus,
    owner_note: row.owner_note == null ? null : String(row.owner_note),
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export class PostgresListingRepository implements ListingRepository {
  readonly engine = 'postgres' as const;
  private pool: Pool;
  private connectionString: string;
  private seedJsonPath: string;
  private schema?: string;
  private initPromise: Promise<void> | null = null;

  constructor(
    connectionString: string = DEFAULT_DATABASE_URL,
    optionsOrSeedPath: string | PostgresRepositoryOptions = DEFAULT_DATA_FILE,
  ) {
    const opts: PostgresRepositoryOptions =
      typeof optionsOrSeedPath === 'string'
        ? { seedJsonPath: optionsOrSeedPath }
        : optionsOrSeedPath;

    if (opts.schema) {
      if (!/^[a-z_][a-z0-9_]*$/i.test(opts.schema)) {
        throw new Error(`Invalid PostgreSQL schema name: ${opts.schema}`);
      }
      this.schema = opts.schema;
    }

    this.connectionString = connectionString;
    this.pool = new Pool({
      connectionString,
      ...(this.schema ? { options: `-c search_path=${this.schema},public` } : {}),
    });
    this.seedJsonPath = opts.seedJsonPath ?? DEFAULT_DATA_FILE;
  }

  getConnectionString(): string {
    return this.connectionString;
  }

  getSchema(): string | undefined {
    return this.schema;
  }

  async init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initialize();
    }
    await this.initPromise;
  }

  private async initialize(): Promise<void> {
    const client = await this.pool.connect();
    try {
      if (this.schema) {
        await client.query(`CREATE SCHEMA IF NOT EXISTS "${this.schema}"`);
        await client.query(`SET search_path TO "${this.schema}", public`);
      }
      for (const fileName of MIGRATION_FILES) {
        const ddl = await readMigrationSql(fileName);
        await client.query(ddl);
      }
      await client.query('BEGIN');
      for (const loc of NAGPUR_LOCALITIES) {
        await client.query(
          `INSERT INTO localities (id, name, zone, tier, good_for, note, indicative_rents, lat, lng)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7::jsonb, $8, $9)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name, zone = EXCLUDED.zone, tier = EXCLUDED.tier,
             good_for = EXCLUDED.good_for, note = EXCLUDED.note,
             indicative_rents = EXCLUDED.indicative_rents, lat = EXCLUDED.lat, lng = EXCLUDED.lng`,
          [
            loc.id,
            loc.name,
            loc.zone,
            loc.tier,
            JSON.stringify(loc.good_for),
            loc.note,
            JSON.stringify(loc.indicative_rent_inr_per_month),
            loc.lat,
            loc.lng,
          ],
        );
      }
      for (const hub of NAGPUR_HUBS) {
        await client.query(
          `INSERT INTO nagpur_hubs (id, name, kind, lat, lng, note)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name, kind = EXCLUDED.kind, lat = EXCLUDED.lat, lng = EXCLUDED.lng, note = EXCLUDED.note`,
          [hub.id, hub.name, hub.kind, hub.lat, hub.lng, hub.note],
        );
      }

      const cntRes = await client.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM listings');
      if (Number(cntRes.rows[0].cnt) === 0) {
        const initial = await loadInitialSeedListings(this.seedJsonPath);
        for (const item of initial) {
          await this.upsertListing(client, item);
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  private async upsertListing(
    runner: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
    listing: Listing,
  ): Promise<void> {
    await runner.query(
      `INSERT INTO listings (
        id, is_sample, locality_id, locality_name, type, mode, bhk, title, rent, deposit,
        area_sqft, furnishing, available_for, amenities, address, lat, lng, contact, photos,
        posted_on, source, verified, description, bathrooms, floor, facing, parking, area_type,
        data_source, source_url, pg_details, available_from, maintenance_monthly, pincode,
        landmarks, gender_preference, sharing_type, owner_id, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13::jsonb, $14::jsonb, $15, $16, $17, $18::jsonb, $19::jsonb,
        $20, $21, $22, $23, $24, $25, $26, $27, $28,
        $29, $30, $31::jsonb, $32, $33, $34,
        $35::jsonb, $36, $37::jsonb, $38, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        is_sample = EXCLUDED.is_sample, locality_id = EXCLUDED.locality_id, locality_name = EXCLUDED.locality_name,
        type = EXCLUDED.type, mode = EXCLUDED.mode, bhk = EXCLUDED.bhk, title = EXCLUDED.title,
        rent = EXCLUDED.rent, deposit = EXCLUDED.deposit, area_sqft = EXCLUDED.area_sqft,
        furnishing = EXCLUDED.furnishing, available_for = EXCLUDED.available_for, amenities = EXCLUDED.amenities,
        address = EXCLUDED.address, lat = EXCLUDED.lat, lng = EXCLUDED.lng, contact = EXCLUDED.contact,
        photos = EXCLUDED.photos, posted_on = EXCLUDED.posted_on, source = EXCLUDED.source,
        verified = EXCLUDED.verified, description = EXCLUDED.description, bathrooms = EXCLUDED.bathrooms,
        floor = EXCLUDED.floor, facing = EXCLUDED.facing, parking = EXCLUDED.parking,
        area_type = EXCLUDED.area_type, data_source = EXCLUDED.data_source, source_url = EXCLUDED.source_url,
        pg_details = EXCLUDED.pg_details, available_from = EXCLUDED.available_from,
        maintenance_monthly = EXCLUDED.maintenance_monthly, pincode = EXCLUDED.pincode,
        landmarks = EXCLUDED.landmarks, gender_preference = EXCLUDED.gender_preference,
        sharing_type = EXCLUDED.sharing_type, owner_id = COALESCE(EXCLUDED.owner_id, listings.owner_id),
        updated_at = NOW()`,
      [
        listing.id,
        listing.is_sample,
        listing.locality_id,
        listing.locality_name,
        listing.type,
        listing.mode,
        listing.bhk,
        listing.title,
        listing.rent,
        listing.deposit,
        listing.area_sqft,
        listing.furnishing,
        JSON.stringify(listing.available_for),
        JSON.stringify(listing.amenities),
        listing.address,
        listing.lat,
        listing.lng,
        listing.contact ? JSON.stringify(listing.contact) : null,
        JSON.stringify(listing.photos),
        listing.posted_on,
        listing.source,
        listing.verified,
        listing.description ?? null,
        listing.bathrooms ?? null,
        listing.floor ?? null,
        listing.facing ?? null,
        listing.parking ?? null,
        listing.area_type ?? null,
        listing.data_source ?? null,
        listing.source_url ?? null,
        listing.pg_details ? JSON.stringify(listing.pg_details) : null,
        listing.available_from ?? null,
        listing.maintenance_monthly ?? null,
        listing.pincode ?? null,
        JSON.stringify(listing.landmarks ?? []),
        listing.gender_preference ?? null,
        JSON.stringify(listing.sharing_type ?? []),
        listing.owner_id ?? null,
      ],
    );
  }

  private buildWhereClause(options: ListingQueryOptions) {
    const where: string[] = ['1 = 1'];
    const params: unknown[] = [];
    const addParam = (val: unknown) => {
      params.push(val);
      return `$${params.length}`;
    };

    if (options.types && options.types.length > 0) {
      where.push(`l.type = ANY(${addParam(options.types)}::text[])`);
    }
    if (options.mode && options.mode !== 'all') {
      where.push(`l.mode = ${addParam(options.mode)}`);
    }
    if (options.bhk && options.bhk.length > 0) {
      const hasFourPlus = options.bhk.some((b) => b >= 4);
      const exact = options.bhk.filter((b) => b < 4);
      const parts: string[] = [];
      if (exact.length > 0) parts.push(`l.bhk = ANY(${addParam(exact)}::int[])`);
      if (hasFourPlus) parts.push('l.bhk >= 4');
      where.push(`(${parts.join(' OR ')})`);
    }
    if (options.furnishing && options.furnishing !== 'all') {
      where.push(`l.furnishing = ${addParam(options.furnishing)}`);
    }
    if (options.availableFor && options.availableFor !== 'all') {
      where.push(`l.available_for ? ${addParam(options.availableFor)}`);
    }
    if (options.tier && options.tier !== 'all') {
      where.push(`loc.tier = ${addParam(options.tier)}`);
    }
    if (options.minPrice != null) {
      where.push(`l.rent >= ${addParam(options.minPrice)}`);
    }
    if (options.maxPrice != null) {
      where.push(`l.rent <= ${addParam(options.maxPrice)}`);
    }
    if (options.minSqft != null) {
      where.push(`l.area_sqft IS NOT NULL AND l.area_sqft >= ${addParam(options.minSqft)}`);
    }
    if (options.maxSqft != null) {
      where.push(`(l.area_sqft IS NULL OR l.area_sqft <= ${addParam(options.maxSqft)})`);
    }
    if (options.localityId) {
      where.push(`l.locality_id = ${addParam(options.localityId)}`);
    }
    if (options.verifiedOnly) {
      where.push('l.verified = TRUE');
    }
    if (options.amenities && options.amenities.length > 0) {
      where.push(`l.amenities @> ${addParam(JSON.stringify(options.amenities))}::jsonb`);
    }
    if (options.bbox) {
      const pW = addParam(options.bbox.west);
      const pS = addParam(options.bbox.south);
      const pE = addParam(options.bbox.east);
      const pN = addParam(options.bbox.north);
      where.push(`l.lat BETWEEN ${pS} AND ${pN} AND l.lng BETWEEN ${pW} AND ${pE}`);
    }

    let distanceExpr = 'NULL::double precision AS distance_km';
    const hasCenter = options.nearLat != null && options.nearLng != null;
    if (hasCenter) {
      const pLat = addParam(options.nearLat!);
      const pLng = addParam(options.nearLng!);
      const centerExpr = `ll_to_earth(${pLat}, ${pLng})`;
      const pointExpr = 'll_to_earth(l.lat, l.lng)';
      distanceExpr = `(earth_distance(${pointExpr}, ${centerExpr}) / 1000.0) AS distance_km`;
      if (options.radiusKm != null) {
        const pMeters = addParam(options.radiusKm * 1000);
        where.push(
          `earth_box(${centerExpr}, ${pMeters}) @> ${pointExpr} AND earth_distance(${pointExpr}, ${centerExpr}) <= ${pMeters}`,
        );
      }
    }

    if (options.q && options.q.trim()) {
      const qText = options.q.trim();
      const pQ = addParam(qText);
      const pLike = addParam(`%${qText}%`);
      where.push(
        `(l.search_vector @@ websearch_to_tsquery('english', ${pQ}) OR l.locality_name ILIKE ${pLike} OR l.title ILIKE ${pLike} OR similarity(l.locality_name, ${pQ}) > 0.28 OR similarity(l.title, ${pQ}) > 0.25)`,
      );
    }

    return { where, params, addParam, distanceExpr, hasCenter };
  }

  async queryClusters(options: ListingQueryOptions & { zoom?: number } = {}): Promise<ListingClustersResponse> {
    await this.init();
    const zoom = Number.isFinite(options.zoom) ? Number(options.zoom) : 12;
    const gridSizeDeg =
      zoom <= 10 ? 0.04 : zoom <= 11 ? 0.025 : zoom <= 12 ? 0.015 : zoom <= 13 ? 0.008 : zoom <= 14 ? 0.004 : 0.0015;

    const { where, params, addParam } = this.buildWhereClause(options);
    const pGrid = addParam(gridSizeDeg);

    const res = await this.pool.query<{
      gx: string;
      gy: string;
      lat: number;
      lng: number;
      cnt: number;
      min_rent: number;
      avg_rent: number;
      sample_listing_id: string | null;
    }>(
      `SELECT
         FLOOR(l.lat / ${pGrid})::bigint::text AS gx,
         FLOOR(l.lng / ${pGrid})::bigint::text AS gy,
         AVG(l.lat)::double precision AS lat,
         AVG(l.lng)::double precision AS lng,
         COUNT(*)::int AS cnt,
         MIN(l.rent)::int AS min_rent,
         ROUND(AVG(l.rent))::int AS avg_rent,
         CASE WHEN COUNT(*) = 1 THEN MIN(l.id) ELSE NULL END AS sample_listing_id
       FROM listings l
       LEFT JOIN localities loc ON loc.id = l.locality_id
       WHERE ${where.join(' AND ')}
       GROUP BY FLOOR(l.lat / ${pGrid})::bigint, FLOOR(l.lng / ${pGrid})::bigint
       ORDER BY cnt DESC`,
      params,
    );

    const clusters = res.rows.map((r) => ({
      id: `c:${zoom.toFixed(1)}:${r.gx}:${r.gy}`,
      lat: Number(r.lat.toFixed(6)),
      lng: Number(r.lng.toFixed(6)),
      count: r.cnt,
      min_rent: r.min_rent,
      avg_rent: r.avg_rent,
      sample_listing_id: r.sample_listing_id,
    }));

    const totalInViewport = clusters.reduce((sum, c) => sum + c.count, 0);
    return { zoom, gridSizeDeg, totalInViewport, clusters };
  }

  async queryListings(options: ListingQueryOptions = {}): Promise<ListingPage> {
    await this.init();
    const { where, params, addParam, distanceExpr, hasCenter } = this.buildWhereClause(options);

    let orderSql = 'l.verified DESC, l.is_sample ASC, l.posted_on DESC, l.id ASC';
    switch (options.sortBy) {
      case 'price_asc':
        orderSql = 'l.rent ASC, l.id ASC';
        break;
      case 'price_desc':
        orderSql = 'l.rent DESC, l.id ASC';
        break;
      case 'area_desc':
        orderSql = 'COALESCE(l.area_sqft, 0) DESC, l.id ASC';
        break;
      case 'newest':
        orderSql = 'l.posted_on DESC, l.id ASC';
        break;
      case 'distance_asc':
        if (hasCenter) orderSql = 'distance_km ASC, l.id ASC';
        break;
    }

    const limit = options.limit && options.limit > 0 ? Math.min(options.limit, 1000) : 500;
    const offset = decodeCursor(options.cursor);

    const countRes = await this.pool.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM listings l LEFT JOIN localities loc ON loc.id = l.locality_id WHERE ${where.join(' AND ')}`,
      params,
    );
    const total = Number(countRes.rows[0].total);

    const sampleRes = await this.pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM listings WHERE is_sample = TRUE');
    const sampleCount = Number(sampleRes.rows[0].cnt);

    const pLimit = addParam(limit);
    const pOffset = addParam(offset);
    const rowsRes = await this.pool.query(
      `SELECT l.*, ${distanceExpr}
       FROM listings l
       LEFT JOIN localities loc ON loc.id = l.locality_id
       WHERE ${where.join(' AND ')}
       ORDER BY ${orderSql}
       LIMIT ${pLimit} OFFSET ${pOffset}`,
      params,
    );

    const listings = rowsRes.rows.map((r) => rowToListing(r as Record<string, unknown>));
    const hasMore = offset + listings.length < total;
    const nextCursor = hasMore ? encodeCursor(offset + listings.length) : null;

    return { listings, total, sampleCount, nextCursor, hasMore, limit };
  }

  async getAll(): Promise<Listing[]> {
    const page = await this.queryListings({ limit: 1000 });
    return page.listings;
  }

  async getById(id: string): Promise<Listing | undefined> {
    await this.init();
    const res = await this.pool.query('SELECT * FROM listings WHERE id = $1', [id]);
    return res.rows[0] ? rowToListing(res.rows[0] as Record<string, unknown>) : undefined;
  }

  async create(raw: Record<string, unknown>, ownerId: string | null = null): Promise<Listing> {
    await this.init();
    const input: CreateListingInput = normalizeListingInput(raw);
    const listing: Listing = {
      ...input,
      id: input.id || `ngp-${crypto.randomUUID().slice(0, 8)}`,
      posted_on: input.posted_on || new Date().toISOString().slice(0, 10),
      owner_id: ownerId ?? input.owner_id ?? null,
    };
    await this.upsertListing(this.pool, listing);
    return listing;
  }

  async importBatch(
    items: Record<string, unknown>[],
    options: { replaceAll?: boolean; clearSamples?: boolean; ownerId?: string | null } = {},
  ): Promise<{ added: number; total: number; listings: Listing[] }> {
    await this.init();
    const client = await this.pool.connect();
    let added = 0;
    try {
      await client.query('BEGIN');
      if (options.replaceAll) {
        await client.query('DELETE FROM listings');
      } else if (options.clearSamples) {
        await client.query('DELETE FROM listings WHERE is_sample = TRUE');
      }
      for (const raw of items) {
        const existing = typeof raw.id === 'string' ? await this.getById(raw.id) : undefined;
        const input = normalizeListingInput(raw, existing);
        const id = input.id || `ngp-${crypto.randomUUID().slice(0, 8)}`;
        const listing: Listing = {
          ...input,
          id,
          posted_on: input.posted_on || new Date().toISOString().slice(0, 10),
          owner_id: options.ownerId ?? existing?.owner_id ?? input.owner_id ?? null,
        };
        await this.upsertListing(client, listing);
        added++;
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    const listings = await this.getAll();
    return { added, total: listings.length, listings };
  }

  async update(id: string, patch: Record<string, unknown>): Promise<Listing | null> {
    const existing = await this.getById(id);
    if (!existing) return null;
    const normalized = normalizeListingInput({ ...existing, ...patch, id }, existing);
    const updated: Listing = {
      ...normalized,
      id,
      posted_on: normalized.posted_on || existing.posted_on,
    };
    await this.upsertListing(this.pool, updated);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    await this.init();
    const res = await this.pool.query('DELETE FROM listings WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }

  async clearSamples(): Promise<{ removed: number; total: number }> {
    await this.init();
    const del = await this.pool.query('DELETE FROM listings WHERE is_sample = TRUE');
    const cnt = await this.pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM listings');
    return { removed: del.rowCount ?? 0, total: Number(cnt.rows[0].cnt) };
  }

  async getLocalityAnalytics(): Promise<LocalityAnalytics[]> {
    await this.init();
    const res = await this.pool.query<{
      locality_id: string;
      locality_name: string;
      listing_count: string;
      min_rent: number;
      median_rent: number;
      avg_rent: number;
      max_rent: number;
      by_type: Partial<Record<PropertyType, number>>;
    }>(`
      WITH type_counts AS (
        SELECT locality_id, jsonb_object_agg(type, cnt) AS by_type
        FROM (
          SELECT locality_id, type, COUNT(*)::int AS cnt
          FROM listings
          GROUP BY locality_id, type
        ) t
        GROUP BY locality_id
      )
      SELECT
        l.locality_id,
        MAX(l.locality_name) AS locality_name,
        COUNT(*)::text AS listing_count,
        MIN(l.rent)::int AS min_rent,
        ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY l.rent))::int AS median_rent,
        ROUND(AVG(l.rent))::int AS avg_rent,
        MAX(l.rent)::int AS max_rent,
        COALESCE(tc.by_type, '{}'::jsonb) AS by_type
      FROM listings l
      LEFT JOIN type_counts tc ON tc.locality_id = l.locality_id
      GROUP BY l.locality_id, tc.by_type
      ORDER BY COUNT(*) DESC, MAX(l.locality_name) ASC
    `);

    return res.rows.map((r) => {
      const loc = findLocality(r.locality_id);
      return {
        locality_id: r.locality_id,
        locality_name: loc?.name ?? r.locality_name,
        zone: loc?.zone ?? 'Nagpur',
        tier: loc?.tier ?? 'mid',
        listing_count: Number(r.listing_count),
        min_rent: r.min_rent,
        median_rent: r.median_rent,
        avg_rent: r.avg_rent,
        max_rent: r.max_rent,
        indicative_2bhk_min: loc?.indicative_rent_inr_per_month['2bhk'].min ?? 0,
        indicative_2bhk_max: loc?.indicative_rent_inr_per_month['2bhk'].max ?? 0,
        by_type: r.by_type,
      };
    });
  }

  async suggest(query: string, limit = 6): Promise<SearchSuggestionsResponse> {
    const q = query.trim();
    if (!q) {
      return {
        query: '',
        localities: NAGPUR_LOCALITIES.slice(0, limit).map((l) => ({ ...l, score: 1 })),
        hubs: NAGPUR_HUBS.slice(0, 4).map((h) => ({ ...h, score: 1 })),
        listings: [],
      };
    }

    const localities = NAGPUR_LOCALITIES.map((l) => ({
      ...l,
      score: Math.max(fuzzySimilarity(q, l.name), fuzzySimilarity(q, l.zone) * 0.8),
    }))
      .filter((x) => x.score >= 0.3)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const hubs = NAGPUR_HUBS.map((h) => ({
      ...h,
      score: Math.max(fuzzySimilarity(q, h.name), fuzzySimilarity(q, h.note) * 0.75),
    }))
      .filter((x) => x.score >= 0.28)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    const listingPage = await this.queryListings({ q, limit });
    return { query: q, localities, hubs, listings: listingPage.listings };
  }

  async healthCheck(): Promise<{ ok: boolean; engine: 'postgres'; listingsCount: number }> {
    await this.init();
    const res = await this.pool.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM listings');
    return { ok: true, engine: 'postgres', listingsCount: Number(res.rows[0].cnt) };
  }

  async createUser(input: {
    email: string;
    name: string;
    phone: string | null;
    role: UserRole;
    passwordHash: string;
  }): Promise<PublicUser> {
    await this.init();
    const id = `usr-${crypto.randomUUID().slice(0, 12)}`;
    const res = await this.pool.query(
      `INSERT INTO users (id, email, name, phone, role, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, name, phone, role, created_at`,
      [id, input.email.toLowerCase(), input.name, input.phone, input.role, input.passwordHash],
    );
    return rowToPublicUser(res.rows[0] as Record<string, unknown>);
  }

  async findUserByEmail(email: string): Promise<UserWithPassword | undefined> {
    await this.init();
    const res = await this.pool.query(
      `SELECT id, email, name, phone, role, password_hash, created_at
       FROM users WHERE email = $1`,
      [email.toLowerCase()],
    );
    if (!res.rows[0]) return undefined;
    const row = res.rows[0] as Record<string, unknown>;
    return {
      ...rowToPublicUser(row),
      password_hash: String(row.password_hash),
    };
  }

  async findUserById(id: string): Promise<PublicUser | undefined> {
    await this.init();
    const res = await this.pool.query(
      `SELECT id, email, name, phone, role, created_at
       FROM users WHERE id = $1`,
      [id],
    );
    return res.rows[0] ? rowToPublicUser(res.rows[0] as Record<string, unknown>) : undefined;
  }

  async storeRefreshToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.init();
    await this.pool.query(
      `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [`rt-${crypto.randomUUID().slice(0, 12)}`, userId, tokenHash, expiresAt.toISOString()],
    );
  }

  async rotateRefreshToken(
    oldTokenHash: string,
    newTokenHash: string,
    newExpiresAt: Date,
  ): Promise<PublicUser | null> {
    await this.init();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const tokenRes = await client.query<{
        id: string;
        user_id: string;
        expires_at: Date;
        revoked_at: Date | null;
      }>(
        `SELECT id, user_id, expires_at, revoked_at
         FROM refresh_tokens
         WHERE token_hash = $1
         FOR UPDATE`,
        [oldTokenHash],
      );
      const tokenRow = tokenRes.rows[0];
      if (!tokenRow) {
        await client.query('COMMIT');
        return null;
      }

      if (tokenRow.revoked_at) {
        // Reuse of a rotated/revoked token invalidates the entire session family
        await client.query(
          `UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`,
          [tokenRow.user_id],
        );
        await client.query('COMMIT');
        return null;
      }

      if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
        await client.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`, [tokenRow.id]);
        await client.query('COMMIT');
        return null;
      }

      await client.query(`UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = $1`, [tokenRow.id]);
      await client.query(
        `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [`rt-${crypto.randomUUID().slice(0, 12)}`, tokenRow.user_id, newTokenHash, newExpiresAt.toISOString()],
      );

      const userRes = await client.query(
        `SELECT id, email, name, phone, role, created_at FROM users WHERE id = $1`,
        [tokenRow.user_id],
      );
      await client.query('COMMIT');
      return userRes.rows[0] ? rowToPublicUser(userRes.rows[0] as Record<string, unknown>) : null;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async revokeRefreshToken(tokenHash: string): Promise<void> {
    await this.init();
    await this.pool.query(
      `UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
      [tokenHash],
    );
  }

  async getSavedListingIds(userId: string): Promise<string[]> {
    await this.init();
    const res = await this.pool.query<{ listing_id: string }>(
      `SELECT listing_id FROM saved_listings WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId],
    );
    return res.rows.map((r) => r.listing_id);
  }

  async getSavedListings(userId: string): Promise<Listing[]> {
    await this.init();
    const res = await this.pool.query(
      `SELECT l.*
       FROM saved_listings s
       JOIN listings l ON l.id = s.listing_id
       WHERE s.user_id = $1
       ORDER BY s.created_at DESC`,
      [userId],
    );
    return res.rows.map((r) => rowToListing(r as Record<string, unknown>));
  }

  async saveListing(userId: string, listingId: string): Promise<boolean> {
    await this.init();
    const exists = await this.pool.query('SELECT 1 FROM listings WHERE id = $1', [listingId]);
    if (exists.rowCount === 0) return false;
    await this.pool.query(
      `INSERT INTO saved_listings (user_id, listing_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, listing_id) DO NOTHING`,
      [userId, listingId],
    );
    return true;
  }

  async unsaveListing(userId: string, listingId: string): Promise<boolean> {
    await this.init();
    const res = await this.pool.query(
      `DELETE FROM saved_listings WHERE user_id = $1 AND listing_id = $2`,
      [userId, listingId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  async syncSavedListings(userId: string, listingIds: string[]): Promise<string[]> {
    await this.init();
    if (listingIds.length > 0) {
      await this.pool.query(
        `INSERT INTO saved_listings (user_id, listing_id)
         SELECT $1, l.id FROM listings l WHERE l.id = ANY($2::text[])
         ON CONFLICT (user_id, listing_id) DO NOTHING`,
        [userId, listingIds],
      );
    }
    return this.getSavedListingIds(userId);
  }

  async createInquiry(input: {
    listingId: string;
    tenantId: string;
    preferredDate: string;
    message: string;
  }): Promise<VisitInquiry | null> {
    await this.init();
    const listRes = await this.pool.query<{ id: string; owner_id: string | null }>(
      `SELECT id, owner_id FROM listings WHERE id = $1`,
      [input.listingId],
    );
    const listing = listRes.rows[0];
    if (!listing) return null;

    const id = `inq-${crypto.randomUUID().slice(0, 12)}`;
    await this.pool.query(
      `INSERT INTO visit_inquiries (id, listing_id, tenant_id, owner_id, preferred_date, message)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, listing.id, input.tenantId, listing.owner_id, input.preferredDate, input.message],
    );

    const res = await this.pool.query(
      `SELECT vi.*, l.title AS listing_title, l.locality_name, l.rent AS listing_rent,
              u.name AS tenant_name, u.email AS tenant_email, u.phone AS tenant_phone
       FROM visit_inquiries vi
       JOIN listings l ON l.id = vi.listing_id
       JOIN users u ON u.id = vi.tenant_id
       WHERE vi.id = $1`,
      [id],
    );
    return rowToInquiry(res.rows[0] as Record<string, unknown>);
  }

  async getUserInquiries(userId: string): Promise<{ sent: VisitInquiry[]; received: VisitInquiry[] }> {
    await this.init();
    const sentRes = await this.pool.query(
      `SELECT vi.*, l.title AS listing_title, l.locality_name, l.rent AS listing_rent,
              u.name AS tenant_name, u.email AS tenant_email, u.phone AS tenant_phone
       FROM visit_inquiries vi
       JOIN listings l ON l.id = vi.listing_id
       JOIN users u ON u.id = vi.tenant_id
       WHERE vi.tenant_id = $1
       ORDER BY vi.created_at DESC`,
      [userId],
    );

    const receivedRes = await this.pool.query(
      `SELECT vi.*, l.title AS listing_title, l.locality_name, l.rent AS listing_rent,
              u.name AS tenant_name, u.email AS tenant_email, u.phone AS tenant_phone
       FROM visit_inquiries vi
       JOIN listings l ON l.id = vi.listing_id
       JOIN users u ON u.id = vi.tenant_id
       WHERE vi.owner_id = $1
       ORDER BY vi.created_at DESC`,
      [userId],
    );

    return {
      sent: sentRes.rows.map((r) => rowToInquiry(r as Record<string, unknown>)),
      received: receivedRes.rows.map((r) => rowToInquiry(r as Record<string, unknown>)),
    };
  }

  async updateInquiryStatus(
    inquiryId: string,
    actor: { id: string; role: UserRole },
    status: Exclude<InquiryStatus, 'pending'>,
    ownerNote: string | null = null,
  ): Promise<InquiryUpdateResult> {
    await this.init();
    const existingRes = await this.pool.query<{
      id: string;
      tenant_id: string;
      owner_id: string | null;
    }>(`SELECT id, tenant_id, owner_id FROM visit_inquiries WHERE id = $1`, [inquiryId]);
    const existing = existingRes.rows[0];
    if (!existing) return { outcome: 'not_found' };

    const isOwner = existing.owner_id != null && existing.owner_id === actor.id;
    const isTenant = existing.tenant_id === actor.id;
    const isAdmin = actor.role === 'admin';

    if (status === 'cancelled') {
      if (!isTenant && !isAdmin) {
        return { outcome: 'forbidden', message: 'Only the requesting tenant or admin can cancel an inquiry' };
      }
    } else if (!isOwner && !isAdmin) {
      return { outcome: 'forbidden', message: 'Only the property owner or admin can accept or decline inquiries' };
    }

    await this.pool.query(
      `UPDATE visit_inquiries
       SET status = $1, owner_note = COALESCE($2, owner_note), updated_at = NOW()
       WHERE id = $3`,
      [status, ownerNote, inquiryId],
    );

    const updatedRes = await this.pool.query(
      `SELECT vi.*, l.title AS listing_title, l.locality_name, l.rent AS listing_rent,
              u.name AS tenant_name, u.email AS tenant_email, u.phone AS tenant_phone
       FROM visit_inquiries vi
       JOIN listings l ON l.id = vi.listing_id
       JOIN users u ON u.id = vi.tenant_id
       WHERE vi.id = $1`,
      [inquiryId],
    );
    return {
      outcome: 'ok',
      inquiry: rowToInquiry(updatedRes.rows[0] as Record<string, unknown>),
    };
  }

  async recordNotification(input: {
    userId: string | null;
    channel: 'webhook' | 'email_log';
    eventType: string;
    recipient: string;
    subject: string;
    payload?: Record<string, unknown>;
  }): Promise<NotificationRecord> {
    await this.init();
    const id = `ntf-${crypto.randomUUID().slice(0, 12)}`;
    const res = await this.pool.query(
      `INSERT INTO notifications (id, user_id, channel, event_type, recipient, subject, payload, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'queued')
       RETURNING *`,
      [
        id,
        input.userId,
        input.channel,
        input.eventType,
        input.recipient,
        input.subject,
        JSON.stringify(input.payload ?? {}),
      ],
    );
    const row = res.rows[0] as Record<string, unknown>;
    return {
      id: String(row.id),
      user_id: row.user_id == null ? null : String(row.user_id),
      channel: row.channel as NotificationRecord['channel'],
      event_type: String(row.event_type),
      recipient: String(row.recipient),
      subject: String(row.subject),
      payload: (row.payload as Record<string, unknown>) ?? {},
      status: row.status as NotificationRecord['status'],
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
      delivered_at:
        row.delivered_at == null
          ? null
          : row.delivered_at instanceof Date
            ? row.delivered_at.toISOString()
            : String(row.delivered_at),
    };
  }

  async markNotificationDelivered(id: string): Promise<void> {
    await this.init();
    await this.pool.query(
      `UPDATE notifications SET status = 'delivered', delivered_at = NOW() WHERE id = $1`,
      [id],
    );
  }

  async getUserNotifications(userId: string): Promise<NotificationRecord[]> {
    await this.init();
    const res = await this.pool.query(
      `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [userId],
    );
    return res.rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id),
        user_id: row.user_id == null ? null : String(row.user_id),
        channel: row.channel as NotificationRecord['channel'],
        event_type: String(row.event_type),
        recipient: String(row.recipient),
        subject: String(row.subject),
        payload: (row.payload as Record<string, unknown>) ?? {},
        status: row.status as NotificationRecord['status'],
        created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
        delivered_at:
          row.delivered_at == null
            ? null
            : row.delivered_at instanceof Date
              ? row.delivered_at.toISOString()
              : String(row.delivered_at),
      };
    });
  }

  async recordUpload(input: {
    userId: string;
    filename: string;
    url: string;
    mimetype: string;
    sizeBytes: number;
  }): Promise<void> {
    await this.init();
    await this.pool.query(
      `INSERT INTO listing_uploads (id, user_id, filename, url, mimetype, size_bytes)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        `upl-${crypto.randomUUID().slice(0, 12)}`,
        input.userId,
        input.filename,
        input.url,
        input.mimetype,
        input.sizeBytes,
      ],
    );
  }

  async countCatalogHealth(): Promise<{ totalListings: number; sampleListings: number; missingPhotos: number }> {
    await this.init();
    const res = await this.pool.query<{
      total_listings: string;
      sample_listings: string;
      missing_photos: string;
    }>(`
      SELECT
        COUNT(*)::text AS total_listings,
        COUNT(*) FILTER (WHERE is_sample = TRUE)::text AS sample_listings,
        COUNT(*) FILTER (WHERE jsonb_array_length(photos) = 0)::text AS missing_photos
      FROM listings
    `);
    const row = res.rows[0];
    return {
      totalListings: Number(row.total_listings),
      sampleListings: Number(row.sample_listings),
      missingPhotos: Number(row.missing_photos),
    };
  }

  async dropSchema(): Promise<void> {
    if (!this.schema) return;
    await this.pool.query(`DROP SCHEMA IF EXISTS "boss_${this.schema}" CASCADE`);
    await this.pool.query(`DROP SCHEMA IF EXISTS "${this.schema}" CASCADE`);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
