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
export const DEFAULT_DATA_FILE = path.resolve(__dirname, '../data/nagpur-listings.json');

const VALID_TYPES = new Set<PropertyType>(['flat', 'room', 'pg', 'independent_house', 'studio_1rk']);
const VALID_FURNISHING = new Set<FurnishingType>(['unfurnished', 'semi-furnished', 'furnished', 'basic']);

const SAMPLE_LISTINGS_RAW: Record<string, unknown>[] = [
  {
    id: 'sample-001',
    is_sample: true,
    locality_id: 'manish-nagar',
    type: 'flat',
    bhk: 2,
    title: '2 BHK semi-furnished flat',
    rent: 17000,
    deposit: 50000,
    area_sqft: 1400,
    furnishing: 'semi-furnished',
    available_for: ['family'],
    amenities: ['lift', 'parking'],
    contact: null,
    source: 'sample',
    verified: false,
    posted_on: '2026-12-02',
  },
  {
    id: 'sample-002',
    is_sample: true,
    locality_id: 'dharampeth',
    type: 'flat',
    bhk: 2,
    title: '2 BHK apartment',
    rent: 22000,
    deposit: 66000,
    area_sqft: 1000,
    furnishing: 'unfurnished',
    available_for: ['family', 'bachelors'],
    amenities: ['parking'],
    contact: null,
    source: 'sample',
    verified: false,
    posted_on: '2026-12-02',
  },
  {
    id: 'sample-003',
    is_sample: true,
    locality_id: 'somalwada',
    type: 'flat',
    bhk: 2,
    title: '2 BHK unfurnished flat',
    rent: 15000,
    deposit: 45000,
    area_sqft: 750,
    furnishing: 'unfurnished',
    available_for: ['family'],
    amenities: ['lift', 'power_backup', 'security'],
    contact: null,
    source: 'sample',
    verified: false,
    posted_on: '2026-12-02',
  },
  {
    id: 'sample-004',
    is_sample: true,
    locality_id: 'hingna-road',
    type: 'room',
    bhk: null,
    title: 'Single room near colleges',
    rent: 4500,
    deposit: 9000,
    area_sqft: null,
    furnishing: 'basic',
    available_for: ['students'],
    amenities: ['wifi'],
    contact: null,
    source: 'sample',
    verified: false,
    posted_on: '2026-12-02',
  },
  {
    id: 'sample-005',
    is_sample: true,
    locality_id: 'gokulpeth',
    type: 'pg',
    bhk: null,
    title: 'PG bed, double sharing',
    rent: 5500,
    deposit: 5500,
    area_sqft: null,
    furnishing: 'furnished',
    available_for: ['students', 'bachelors'],
    amenities: ['meals', 'wifi', 'laundry'],
    contact: null,
    source: 'sample',
    verified: false,
    posted_on: '2026-12-02',
  },
];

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

  const rawLocalityRef = String(raw.locality_id ?? raw.locality ?? existing?.locality_id ?? 'sitabuldi').trim();
  const matchedLoc = findLocality(rawLocalityRef);
  const locality_id = matchedLoc?.id ?? (rawLocalityRef.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'sitabuldi');
  const locality_name = matchedLoc?.name ?? String(raw.locality_name ?? raw.locality ?? existing?.locality_name ?? rawLocalityRef);

  const rawType = String(raw.type ?? existing?.type ?? 'flat') as PropertyType;
  const type: PropertyType = VALID_TYPES.has(rawType) ? rawType : 'flat';
  const mode = raw.mode === 'buy' ? 'buy' : raw.mode === 'rent' ? 'rent' : existing?.mode ?? 'rent';

  const rentVal = Number(raw.rent ?? raw.price ?? existing?.rent);
  if (!Number.isFinite(rentVal) || rentVal < 0) {
    throw new Error(`Valid non-negative rent/price is required for "${title}"`);
  }

  let lat = Number(raw.lat ?? existing?.lat);
  let lng = Number(raw.lng ?? existing?.lng);
  if (!isWithinNagpurBounds(lat, lng)) {
    const baseLat = matchedLoc ? matchedLoc.lat : NAGPUR_CITY.center[1];
    const baseLng = matchedLoc ? matchedLoc.lng : NAGPUR_CITY.center[0];
    const [dLat, dLng] = deterministicJitter(`${raw.id ?? title}:${locality_id}`);
    lat = Number((baseLat + dLat).toFixed(6));
    lng = Number((baseLng + dLng).toFixed(6));
  }

  const rawFurnishing = String(raw.furnishing ?? existing?.furnishing ?? 'semi-furnished') as FurnishingType;
  const furnishing: FurnishingType = VALID_FURNISHING.has(rawFurnishing)
    ? rawFurnishing
    : rawFurnishing === ('fully-furnished' as string)
      ? 'furnished'
      : 'semi-furnished';

  const available_for = Array.isArray(raw.available_for)
    ? (raw.available_for.map((x) => String(x).trim()).filter(Boolean) as AvailableForOption[])
    : existing?.available_for ?? [];

  const amenities = Array.isArray(raw.amenities)
    ? raw.amenities.map((a) => String(a).trim()).filter(Boolean)
    : existing?.amenities ?? [];

  const photos = Array.isArray(raw.photos)
    ? raw.photos.map((p) => String(p).trim()).filter(Boolean)
    : Array.isArray(raw.images)
      ? raw.images.map((p) => String(p).trim()).filter(Boolean)
      : existing?.photos ?? [];

  const rawBhk = raw.bhk !== undefined ? raw.bhk : existing?.bhk;
  const bhk = rawBhk === null || rawBhk === '' || rawBhk === undefined ? null : Number(rawBhk);

  const rawArea = raw.area_sqft !== undefined ? raw.area_sqft : raw.areaSqft !== undefined ? raw.areaSqft : existing?.area_sqft;
  const area_sqft = rawArea === null || rawArea === '' || rawArea === undefined ? null : Number(rawArea);

  const rawDeposit = raw.deposit !== undefined ? raw.deposit : existing?.deposit;
  const deposit = rawDeposit === null || rawDeposit === '' || rawDeposit === undefined ? null : Number(rawDeposit);

  const is_sample = Boolean(raw.is_sample ?? raw.isPlaceholder ?? existing?.is_sample ?? false);
  const source: ListingSource =
    raw.source === 'owner' || raw.source === 'broker' || raw.source === 'sample'
      ? raw.source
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
    address: String(raw.address ?? existing?.address ?? `${locality_name}, Nagpur`).trim(),
    lat,
    lng,
    contact,
    photos,
    posted_on: String(raw.posted_on ?? existing?.posted_on ?? new Date().toISOString().slice(0, 10)),
    source,
    verified: Boolean(raw.verified ?? existing?.verified ?? false),
    description: raw.description != null ? String(raw.description).trim() : existing?.description,
  };
}

const SAMPLE_LISTINGS: Listing[] = SAMPLE_LISTINGS_RAW.map((raw) => {
  const normalized = normalizeListingInput(raw);
  return {
    ...normalized,
    id: normalized.id!,
    posted_on: normalized.posted_on || '2026-12-02',
  };
});

export class ListingStore {
  private filePath: string;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(filePath: string = DEFAULT_DATA_FILE) {
    this.filePath = filePath;
  }

  private async ensureInitialized(): Promise<Listing[]> {
    try {
      const content = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        return parsed.map((row) => {
          const n = normalizeListingInput(row as Record<string, unknown>);
          return { ...n, id: n.id || `ngp-${crypto.randomUUID().slice(0, 8)}`, posted_on: n.posted_on || '2026-12-02' };
        });
      }
    } catch {
      // file missing or unreadable: seed sample Nagpur listings
    }
    await this.save(SAMPLE_LISTINGS);
    return [...SAMPLE_LISTINGS];
  }

  private async save(listings: Listing[]): Promise<void> {
    const dir = path.dirname(this.filePath);
    const writeOp = async () => {
      await fs.mkdir(dir, { recursive: true });
      const tmp = `${this.filePath}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(listings, null, 2), 'utf-8');
      await fs.rename(tmp, this.filePath);
    };
    this.writeQueue = this.writeQueue.then(writeOp, writeOp);
    await this.writeQueue;
  }

  async getAll(): Promise<Listing[]> {
    return this.ensureInitialized();
  }

  async getById(id: string): Promise<Listing | undefined> {
    const all = await this.getAll();
    return all.find((item) => item.id === id);
  }

  async create(raw: Record<string, unknown>): Promise<Listing> {
    const all = await this.getAll();
    const input = normalizeListingInput(raw);
    const listing: Listing = {
      ...input,
      id: input.id || `ngp-${crypto.randomUUID().slice(0, 8)}`,
      posted_on: input.posted_on || new Date().toISOString().slice(0, 10),
    };
    all.unshift(listing);
    await this.save(all);
    return listing;
  }

  async importBatch(
    items: Record<string, unknown>[],
    options: { replaceAll?: boolean; clearSamples?: boolean } = {},
  ): Promise<{ added: number; total: number; listings: Listing[] }> {
    const current = options.replaceAll ? [] : await this.getAll();
    const base = options.clearSamples ? current.filter((l) => !l.is_sample) : [...current];
    const byId = new Map(base.map((l) => [l.id, l]));
    let added = 0;

    for (const raw of items) {
      const existing = typeof raw.id === 'string' ? byId.get(raw.id) : undefined;
      const input = normalizeListingInput(raw, existing);
      const id = input.id || `ngp-${crypto.randomUUID().slice(0, 8)}`;
      const listing: Listing = {
        ...input,
        id,
        posted_on: input.posted_on || new Date().toISOString().slice(0, 10),
      };
      byId.set(id, listing);
      added++;
    }

    const next = Array.from(byId.values());
    await this.save(next);
    return { added, total: next.length, listings: next };
  }

  async update(id: string, patch: Record<string, unknown>): Promise<Listing | null> {
    const all = await this.getAll();
    const idx = all.findIndex((item) => item.id === id);
    if (idx === -1) return null;
    const existing = all[idx];
    const normalized = normalizeListingInput({ ...existing, ...patch, id }, existing);
    const updated: Listing = {
      ...normalized,
      id,
      posted_on: normalized.posted_on || existing.posted_on,
    };
    all[idx] = updated;
    await this.save(all);
    return updated;
  }

  async delete(id: string): Promise<boolean> {
    const all = await this.getAll();
    const next = all.filter((item) => item.id !== id);
    if (next.length === all.length) return false;
    await this.save(next);
    return true;
  }

  async clearSamples(): Promise<{ removed: number; total: number }> {
    const all = await this.getAll();
    const next = all.filter((item) => !item.is_sample);
    const removed = all.length - next.length;
    await this.save(next);
    return { removed, total: next.length };
  }
}
