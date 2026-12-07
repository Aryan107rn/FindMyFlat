import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  findLocality,
  isWithinNagpurBounds,
  NAGPUR_CITY,
  type AvailableForOption,
  type CreateListingInput,
  type FurnishingType,
  type Listing,
  type ListingSource,
  type PropertyType,
} from '@findmyflat/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_DATA_FILE = path.resolve(__dirname, '../../data/nagpur-listings.json');
const CANONICAL_DATA_FILE = path.resolve(__dirname, '../../data/nagpur-rentals-complete.json');
const ALL_AREAS_DATA_FILE = path.resolve(__dirname, '../../data/nagpur-all-areas-rentals.json');

const VALID_TYPES = new Set<PropertyType>(['flat', 'room', 'pg', 'independent_house', 'studio_1rk']);
const VALID_FURNISHING = new Set<FurnishingType>(['unfurnished', 'semi-furnished', 'furnished', 'basic']);

function deterministicJitter(seed: string): [number, number] {
  const hash = crypto.createHash('sha256').update(seed).digest();
  const dx = (hash[0] / 255 - 0.5) * 0.005;
  const dy = (hash[1] / 255 - 0.5) * 0.005;
  return [dy, dx];
}

export function normalizeListingInput(raw: Record<string, unknown>, existing?: Listing): CreateListingInput {
  const title = String(raw.title ?? existing?.title ?? '').trim();
  if (!title) {
    throw new Error('Listing title is required');
  }

  const rawLocation = raw.location && typeof raw.location === 'object' ? (raw.location as Record<string, unknown>) : {};
  const rawLocalityRef = String(raw.locality_id ?? raw.locality ?? rawLocation.locality ?? existing?.locality_id ?? 'sitabuldi').trim();
  const matchedLoc = findLocality(rawLocalityRef);
  const locality_id = matchedLoc?.id ?? (rawLocalityRef.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'sitabuldi');
  const locality_name = matchedLoc?.name ?? String(raw.locality_name ?? raw.locality ?? existing?.locality_name ?? rawLocalityRef);

  const rawType = String(raw.type ?? raw.property_type ?? existing?.type ?? 'flat').toLowerCase();
  const mappedType =
    rawType === 'apartment' || rawType === 'builder_floor'
      ? 'flat'
      : rawType === 'home' || rawType === 'villa'
        ? 'independent_house'
        : rawType === 'studio'
          ? 'studio_1rk'
          : rawType;
  const type: PropertyType = VALID_TYPES.has(mappedType as PropertyType) ? (mappedType as PropertyType) : 'flat';
  const mode = raw.mode === 'buy' ? 'buy' : raw.mode === 'rent' ? 'rent' : existing?.mode ?? 'rent';

  const rentVal = Number(raw.rent ?? raw.monthly_rent ?? raw.price ?? existing?.rent);
  if (!Number.isFinite(rentVal) || rentVal < 0) {
    throw new Error(`Valid non-negative rent/price is required for "${title}"`);
  }

  const coords = raw.coordinates;
  const coordinateObject = coords && typeof coords === 'object' && !Array.isArray(coords) ? (coords as Record<string, unknown>) : null;
  const coordinateArray = Array.isArray(coords) ? coords : [];
  let lat = Number(raw.lat ?? coordinateObject?.lat ?? coordinateArray[0] ?? raw.latitude ?? rawLocation.latitude ?? existing?.lat);
  let lng = Number(raw.lng ?? coordinateObject?.lng ?? coordinateArray[1] ?? raw.longitude ?? rawLocation.longitude ?? existing?.lng);
  if (!isWithinNagpurBounds(lat, lng)) {
    const baseLat = matchedLoc ? matchedLoc.lat : NAGPUR_CITY.center[1];
    const baseLng = matchedLoc ? matchedLoc.lng : NAGPUR_CITY.center[0];
    const [dLat, dLng] = deterministicJitter(`${raw.id ?? title}:${locality_id}`);
    lat = Number((baseLat + dLat).toFixed(6));
    lng = Number((baseLng + dLng).toFixed(6));
  }

  const rawFurnishing = String(raw.furnishing ?? existing?.furnishing ?? 'semi-furnished').replaceAll('_', '-') as FurnishingType;
  const furnishing: FurnishingType = VALID_FURNISHING.has(rawFurnishing)
    ? rawFurnishing
    : rawFurnishing === ('fully-furnished' as string)
      ? 'furnished'
      : 'semi-furnished';

  const preferences = raw.available_for ?? raw.tenant_preferences ?? raw.preferred_tenants;
  const available_for = Array.isArray(preferences)
    ? (preferences
        .map((x) => String(x).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''))
        .filter(Boolean) as AvailableForOption[])
    : existing?.available_for ?? [];

  const rawAmenities = [
    ...(Array.isArray(raw.amenities) ? raw.amenities : []),
    ...(Array.isArray(raw.facilities) ? raw.facilities : []),
  ];
  const amenities =
    rawAmenities.length > 0
      ? [...new Set(rawAmenities.map((a) => String(a).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')).filter(Boolean))]
      : existing?.amenities ?? [];

  const photos = Array.isArray(raw.photos)
    ? raw.photos.map((p) => String(p).trim()).filter(Boolean)
    : Array.isArray(raw.images)
      ? raw.images.map((p) => String(p).trim()).filter(Boolean)
      : existing?.photos ?? [];

  const rawBhk = raw.bhk !== undefined ? raw.bhk : raw.bedrooms !== undefined ? raw.bedrooms : existing?.bhk;
  const bhkNumber = typeof rawBhk === 'string' ? rawBhk.match(/\d+/)?.[0] : rawBhk;
  const bhk = rawBhk === null || rawBhk === '' || rawBhk === undefined ? null : Number(bhkNumber);

  const rawArea = raw.area_sqft !== undefined ? raw.area_sqft : raw.areaSqft !== undefined ? raw.areaSqft : existing?.area_sqft;
  const area_sqft = rawArea === null || rawArea === '' || rawArea === undefined ? null : Number(rawArea);

  const rawDeposit = raw.deposit !== undefined ? raw.deposit : raw.security_deposit !== undefined ? raw.security_deposit : existing?.deposit;
  const deposit = rawDeposit === null || rawDeposit === '' || rawDeposit === undefined ? null : Number(rawDeposit);
  const rawLandmarks = raw.landmarks ?? rawLocation.landmarks;

  const is_sample = Boolean(raw.is_sample ?? raw.isPlaceholder ?? existing?.is_sample ?? false);
  const listedBy = raw.listed_by === 'agent' ? 'broker' : raw.listed_by;
  const source: ListingSource =
    raw.source === 'owner' || raw.source === 'broker' || raw.source === 'sample'
      ? raw.source
      : listedBy === 'owner' || listedBy === 'broker'
        ? listedBy
        : is_sample
          ? 'sample'
          : existing?.source ?? 'owner';

  let contact: Listing['contact'] = existing?.contact ?? null;
  if (raw.contact && typeof raw.contact === 'object') {
    const c = raw.contact as Record<string, unknown>;
    const name = String(c.name ?? '').trim();
    const phone = String(c.phone ?? '').trim();
    contact = name || phone ? { name, phone } : null;
  } else if (raw.contact === null) {
    contact = null;
  }

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : existing?.id,
    is_sample,
    locality_id,
    locality_name,
    type,
    mode,
    bhk: Number.isFinite(bhk as number) ? bhk : null,
    title,
    rent: Math.round(rentVal),
    deposit: Number.isFinite(deposit as number) ? Math.round(deposit as number) : null,
    area_sqft: Number.isFinite(area_sqft as number) ? Math.round(area_sqft as number) : null,
    furnishing,
    available_for,
    amenities,
    address: String(raw.address ?? rawLocation.address ?? existing?.address ?? `${locality_name}, Nagpur`).trim(),
    lat,
    lng,
    contact,
    photos,
    posted_on: String(raw.posted_on ?? existing?.posted_on ?? new Date().toISOString().slice(0, 10)),
    source,
    verified: Boolean(raw.verified ?? existing?.verified ?? false),
    description: raw.description != null ? String(raw.description).trim() : existing?.description,
    bathrooms: raw.bathrooms === null ? null : Number.isFinite(Number(raw.bathrooms)) ? Number(raw.bathrooms) : existing?.bathrooms,
    floor: raw.floor == null ? existing?.floor ?? null : String(raw.floor),
    facing: raw.facing == null ? existing?.facing ?? null : String(raw.facing),
    parking: raw.parking == null ? existing?.parking ?? null : String(raw.parking),
    area_type: raw.area_type == null ? existing?.area_type ?? null : String(raw.area_type),
    data_source:
      String(
        raw.data_source ??
          existing?.data_source ??
          (typeof raw.source === 'string' && !['owner', 'broker', 'sample'].includes(raw.source) ? raw.source : ''),
      ).trim() || null,
    source_url: String(raw.source_url ?? existing?.source_url ?? '').trim() || null,
    pg_details: raw.pg_details && typeof raw.pg_details === 'object' ? (raw.pg_details as Record<string, unknown>) : existing?.pg_details ?? null,
    available_from: raw.available_from == null ? existing?.available_from ?? null : String(raw.available_from),
    maintenance_monthly:
      raw.maintenance_monthly === null
        ? null
        : Number.isFinite(Number(raw.maintenance_monthly))
          ? Number(raw.maintenance_monthly)
          : existing?.maintenance_monthly ?? null,
    pincode: String(raw.pincode ?? rawLocation.pincode ?? existing?.pincode ?? '').trim() || null,
    landmarks: Array.isArray(rawLandmarks) ? rawLandmarks.map(String) : existing?.landmarks ?? [],
    gender_preference: String(raw.gender_preference ?? existing?.gender_preference ?? '').trim() || null,
    sharing_type: Array.isArray(raw.sharing_type) ? raw.sharing_type.map(String) : existing?.sharing_type ?? [],
    owner_id: typeof raw.owner_id === 'string' ? raw.owner_id : existing?.owner_id ?? null,
  };
}

async function readFirstExisting(paths: string[]): Promise<string> {
  for (const candidate of paths) {
    try {
      return await fs.readFile(candidate, 'utf-8');
    } catch {
      // try next path
    }
  }
  throw new Error(`Data file not found in: ${paths.join(', ')}`);
}

export async function loadInitialSeedListings(jsonPath: string = DEFAULT_DATA_FILE): Promise<Listing[]> {
  try {
    const content = await readFirstExisting([
      jsonPath,
      path.resolve(process.cwd(), 'data/nagpur-listings.json'),
      path.resolve(process.cwd(), 'server/data/nagpur-listings.json'),
    ]);
    const parsed = JSON.parse(content);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((row) => {
        const n = normalizeListingInput(row as Record<string, unknown>);
        return { ...n, id: n.id || `ngp-${crypto.randomUUID().slice(0, 8)}`, posted_on: n.posted_on || '2026-12-02' };
      });
    }
  } catch {
    // Fallback to raw bundled datasets
  }

  const seeded: Listing[] = [];
  try {
    const content = await readFirstExisting([
      CANONICAL_DATA_FILE,
      path.resolve(process.cwd(), 'data/nagpur-rentals-complete.json'),
      path.resolve(process.cwd(), 'server/data/nagpur-rentals-complete.json'),
    ]);
    const dataset = JSON.parse(content) as { metadata?: Record<string, unknown>; listings?: Record<string, unknown>[] };
    for (const raw of dataset.listings ?? []) {
      const normalized = normalizeListingInput({
        ...raw,
        data_source: dataset.metadata?.source ?? 'Square Yards',
        source_url: dataset.metadata?.source_url,
        posted_on: dataset.metadata?.retrieved_on,
        is_sample: false,
      });
      seeded.push({ ...normalized, id: normalized.id!, posted_on: normalized.posted_on || new Date().toISOString().slice(0, 10) });
    }
  } catch {
    // ignore missing file
  }

  try {
    const content = await readFirstExisting([
      ALL_AREAS_DATA_FILE,
      path.resolve(process.cwd(), 'data/nagpur-all-areas-rentals.json'),
      path.resolve(process.cwd(), 'server/data/nagpur-all-areas-rentals.json'),
    ]);
    const dataset = JSON.parse(content) as { metadata?: Record<string, unknown>; listings?: Record<string, unknown>[] };
    for (const raw of dataset.listings ?? []) {
      const location = raw.location && typeof raw.location === 'object' ? (raw.location as Record<string, unknown>) : {};
      const normalized = normalizeListingInput({
        ...raw,
        type: raw.property_type,
        rent: raw.monthly_rent,
        locality: location.locality,
        address: location.address,
        lat: location.latitude,
        lng: location.longitude,
        landmarks: location.landmarks,
        pincode: location.pincode,
        photos: [],
        contact: null,
        source: 'sample',
        data_source: 'User-provided dataset (unverified)',
        source_url: null,
        posted_on: dataset.metadata?.last_updated,
        is_sample: true,
        verified: false,
        description: 'Unverified listing data supplied by the user. Confirm availability and details before relying on this listing.',
      });
      seeded.push({ ...normalized, id: normalized.id!, posted_on: normalized.posted_on || new Date().toISOString().slice(0, 10) });
    }
  } catch {
    // ignore missing file
  }

  return seeded;
}
