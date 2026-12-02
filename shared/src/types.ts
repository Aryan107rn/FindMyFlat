export type PropertyType = 'flat' | 'room' | 'pg' | 'independent_house' | 'studio_1rk';
export type ListingMode = 'rent' | 'buy';
export type FurnishingType = 'unfurnished' | 'semi-furnished' | 'furnished' | 'basic';
export type AvailableForOption =
  | 'family'
  | 'bachelors'
  | 'students'
  | 'working_women'
  | 'working_men'
  | 'company_lease'
  | 'working_professionals'
  | 'female';
export type LocalityTier = 'premium' | 'upper_mid' | 'mid' | 'budget' | 'outskirts';
export type ListingSource = 'owner' | 'broker' | 'sample';

export interface RentRange {
  min: number;
  max: number;
}

export interface IndicativeRentMap {
  pg_room_bed: RentRange;
  '1rk_studio': RentRange;
  '1bhk': RentRange;
  '2bhk': RentRange;
  '3bhk': RentRange;
}

export interface NagpurLocality {
  id: string;
  name: string;
  zone: string;
  city: 'Nagpur';
  state: 'Maharashtra';
  tier: LocalityTier;
  good_for: string[];
  note: string;
  indicative_rent_inr_per_month: IndicativeRentMap;
  lat: number;
  lng: number;
}

export interface NagpurMeta {
  city: string;
  state: string;
  country: string;
  currency: string;
  rent_period: string;
  generated: string;
  locality_count: number;
  disclaimer: string;
  tiers: Record<LocalityTier, string>;
}

export interface ListingContact {
  name: string;
  phone: string;
}

export interface Listing {
  id: string;
  is_sample: boolean;
  locality_id: string;
  locality_name: string;
  type: PropertyType;
  mode: ListingMode;
  bhk: number | null;
  title: string;
  rent: number; // INR/month (or sale price when mode === 'buy')
  deposit: number | null;
  area_sqft: number | null;
  furnishing: FurnishingType;
  available_for: AvailableForOption[];
  amenities: string[];
  address: string;
  lat: number;
  lng: number;
  contact: ListingContact | null;
  photos: string[];
  posted_on: string;
  source: ListingSource;
  verified: boolean;
  description?: string;
  bathrooms?: number | null;
  floor?: string | null;
  facing?: string | null;
  parking?: string | null;
  area_type?: string | null;
  data_source?: string | null;
  source_url?: string | null;
  pg_details?: Record<string, unknown> | null;
  available_from?: string | null;
  maintenance_monthly?: number | null;
  pincode?: string | null;
  landmarks?: string[];
  gender_preference?: string | null;
  sharing_type?: string[];
}

export type CreateListingInput = Omit<Listing, 'id' | 'posted_on'> & {
  id?: string;
  posted_on?: string;
};

export interface CityConfig {
  id: 'nagpur';
  name: 'Nagpur';
  state: 'Maharashtra';
  country: 'India';
  center: [number, number]; // [lng, lat]
  zoom: number;
  bbox: [number, number, number, number]; // [south, west, north, east]
  meta: NagpurMeta;
  localities: NagpurLocality[];
}

export type SortOrder = 'featured' | 'price_asc' | 'price_desc' | 'newest' | 'area_desc';

export interface FilterCriteria {
  q: string;
  types: PropertyType[];
  mode: 'all' | ListingMode;
  bhk: number[];
  availableFor: AvailableForOption | 'all';
  furnishing: FurnishingType | 'all';
  tier: LocalityTier | 'all';
  minPrice: number | null;
  maxPrice: number | null;
  minSqft: number | null;
  maxSqft: number | null;
  localityId: string;
  amenities: string[];
  verifiedOnly: boolean;
  onlySaved: boolean;
  sortBy: SortOrder;
}

export interface ListingsResponse {
  city: CityConfig;
  listings: Listing[];
  total: number;
  sampleCount: number;
}
