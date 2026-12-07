import { findHub, findLocality, haversineKm } from './nagpur.js';
import type {
  AvailableForOption,
  FilterCriteria,
  FurnishingType,
  Listing,
  ListingMode,
  LocalityTier,
  PropertyType,
} from './types.js';

export const DEFAULT_FILTERS: FilterCriteria = {
  q: '',
  types: [],
  mode: 'all',
  bhk: [],
  availableFor: 'all',
  furnishing: 'all',
  tier: 'all',
  minPrice: null,
  maxPrice: null,
  minSqft: null,
  maxSqft: null,
  localityId: '',
  nearHub: '',
  maxKm: null,
  amenities: [],
  verifiedOnly: false,
  onlySaved: false,
  sortBy: 'featured',
};

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  flat: 'Flat',
  room: 'Room',
  pg: 'PG / Hostel',
  independent_house: 'House',
  studio_1rk: '1 RK / Studio',
};

export const FURNISHING_LABELS: Record<FurnishingType, string> = {
  unfurnished: 'Unfurnished',
  'semi-furnished': 'Semi-furnished',
  furnished: 'Furnished',
  basic: 'Basic',
};

export const AVAILABLE_FOR_LABELS: Record<AvailableForOption, string> = {
  family: 'Family',
  bachelors: 'Bachelors',
  students: 'Students',
  working_women: 'Working Women',
  working_men: 'Working Men',
  company_lease: 'Company Lease',
  working_professionals: 'Working Professionals',
  female: 'Women',
};

export const AMENITY_LABELS: Record<string, string> = {
  lift: 'Lift',
  parking: 'Parking',
  power_backup: 'Power Backup',
  security: 'Security',
  wifi: 'Wi-Fi',
  meals: 'Meals',
  laundry: 'Laundry',
  gym: 'Gym',
  water_24x7: '24×7 Water',
  cctv: 'CCTV',
  balcony: 'Balcony',
};

export const TIER_LABELS: Record<LocalityTier, string> = {
  premium: 'Prime',
  upper_mid: 'Upper Mid',
  mid: 'Mid',
  budget: 'Budget',
  outskirts: 'Outskirts',
};

export const COMMON_AMENITIES = Object.keys(AMENITY_LABELS);

export function formatAmenity(key: string): string {
  return AMENITY_LABELS[key] ?? key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const norm = (v?: string | null): string =>
  (v ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function matchesListing(
  listing: Listing,
  filters: FilterCriteria,
  savedIds: ReadonlySet<string> = new Set(),
): boolean {
  if (filters.onlySaved && !savedIds.has(listing.id)) return false;
  if (filters.verifiedOnly && !listing.verified) return false;
  if (filters.mode !== 'all' && listing.mode !== filters.mode) return false;

  if (filters.types.length > 0 && !filters.types.includes(listing.type)) return false;

  if (filters.localityId && listing.locality_id !== filters.localityId) return false;

  if (filters.nearHub) {
    const hub = findHub(filters.nearHub);
    if (hub) {
      const dist = haversineKm(hub.lat, hub.lng, listing.lat, listing.lng);
      const limit = filters.maxKm ?? 3;
      if (dist > limit) return false;
    }
  }

  if (filters.tier !== 'all') {
    const loc = findLocality(listing.locality_id);
    if (!loc || loc.tier !== filters.tier) return false;
  }

  if (filters.q.trim()) {
    const loc = findLocality(listing.locality_id);
    const haystack = [
      listing.title,
      listing.locality_name,
      listing.locality_id,
      listing.address,
      listing.description,
      loc?.zone,
      loc?.note,
      ...listing.amenities.map(formatAmenity),
      ...listing.available_for,
    ]
      .map(norm)
      .join(' ');
    const words = norm(filters.q).split(' ').filter(Boolean);
    if (!words.every((w) => haystack.includes(w))) return false;
  }

  if (filters.bhk.length > 0) {
    if (listing.bhk == null) return false;
    const matchesBhk = filters.bhk.some((b) => (b >= 4 ? listing.bhk! >= 4 : listing.bhk === b));
    if (!matchesBhk) return false;
  }

  if (filters.availableFor !== 'all') {
    if (!listing.available_for.includes(filters.availableFor)) return false;
  }

  if (filters.furnishing !== 'all' && listing.furnishing !== filters.furnishing) return false;

  if (filters.minPrice != null && listing.rent < filters.minPrice) return false;
  if (filters.maxPrice != null && listing.rent > filters.maxPrice) return false;

  if (filters.minSqft != null) {
    if (listing.area_sqft == null || listing.area_sqft < filters.minSqft) return false;
  }
  if (filters.maxSqft != null) {
    if (listing.area_sqft != null && listing.area_sqft > filters.maxSqft) return false;
  }

  if (filters.amenities.length > 0) {
    const set = new Set(listing.amenities.map((a) => a.toLowerCase()));
    const hasAll = filters.amenities.every((req) => set.has(req.toLowerCase()));
    if (!hasAll) return false;
  }

  return true;
}

export function sortListings(listings: Listing[], sortBy: FilterCriteria['sortBy']): Listing[] {
  const copy = [...listings];
  switch (sortBy) {
    case 'price_asc':
      return copy.sort((a, b) => a.rent - b.rent);
    case 'price_desc':
      return copy.sort((a, b) => b.rent - a.rent);
    case 'area_desc':
      return copy.sort((a, b) => (b.area_sqft ?? 0) - (a.area_sqft ?? 0));
    case 'newest':
      return copy.sort((a, b) => Date.parse(b.posted_on) - Date.parse(a.posted_on));
    case 'distance_asc':
      return copy.sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
    case 'featured':
    default:
      return copy.sort(
        (a, b) =>
          Number(b.verified) - Number(a.verified) ||
          Number(a.is_sample) - Number(b.is_sample) ||
          Date.parse(b.posted_on) - Date.parse(a.posted_on),
      );
  }
}

export function formatINR(amount: number | null | undefined, mode?: ListingMode): string {
  if (amount == null || !Number.isFinite(amount)) return '';
  let formatted: string;
  if (amount >= 1e7) {
    formatted = `₹${(amount / 1e7).toFixed(2).replace(/\.?0+$/, '')} Cr`;
  } else if (amount >= 1e5) {
    formatted = `₹${(amount / 1e5).toFixed(1).replace(/\.0$/, '')} L`;
  } else if (amount >= 1000) {
    formatted = `₹${(amount / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  } else {
    formatted = `₹${amount.toLocaleString('en-IN')}`;
  }
  return mode === 'rent' ? `${formatted}/mo` : formatted;
}

export function formatPinPrice(amount: number): string {
  if (amount >= 1e7) return `₹${(amount / 1e7).toFixed(1).replace(/\.0$/, '')}Cr`;
  if (amount >= 1e5) return `₹${(amount / 1e5).toFixed(1).replace(/\.0$/, '')}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return `₹${amount}`;
}

export function parseINR(text: string | number | null | undefined, mode: ListingMode = 'rent'): number | null | undefined {
  const t = String(text ?? '')
    .toLowerCase()
    .replace(/rs\.?|inr|₹|,|\s|\/mo(nth)?|per month|a month/g, '');
  if (!t || /^(any|none|nolimit|-)$/.test(t)) return null;
  const m = /^(\d+(?:\.\d+)?)(cr|crs|crore|crores|l|lac|lacs|lakh|lakhs|k|thousand)?$/.exec(t);
  if (!m) return undefined;
  const n = Number(m[1]);
  const u = m[2] || '';
  if (u) return Math.round(n * (u.startsWith('c') ? 1e7 : u.startsWith('l') ? 1e5 : 1e3));
  if (n >= 1000) return Math.round(n);
  if (mode === 'rent') return Math.round(n * 1e3);
  return Math.round(n * (n < 50 ? 1e7 : 1e5));
}

export function countActiveFilters(f: FilterCriteria): number {
  let count = 0;
  if (f.types.length > 0) count++;
  if (f.mode !== 'all') count++;
  if (f.bhk.length > 0) count++;
  if (f.availableFor !== 'all') count++;
  if (f.furnishing !== 'all') count++;
  if (f.tier !== 'all') count++;
  if (f.minPrice != null || f.maxPrice != null) count++;
  if (f.minSqft != null || f.maxSqft != null) count++;
  if (f.localityId) count++;
  if (f.nearHub) count++;
  if (f.amenities.length > 0) count++;
  if (f.verifiedOnly) count++;
  if (f.onlySaved) count++;
  return count;
}
