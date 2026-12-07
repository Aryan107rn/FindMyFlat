import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FILTERS,
  findHub,
  findLocality,
  formatINR,
  fuzzySimilarity,
  haversineKm,
  matchesListing,
  NAGPUR_HUBS,
  NAGPUR_LOCALITIES,
  parseINR,
  sortListings,
  type Listing,
} from '../index.js';

const sampleListings: Listing[] = [
  {
    id: 'sample-001',
    is_sample: true,
    locality_id: 'manish-nagar',
    locality_name: 'Manish Nagar',
    type: 'flat',
    mode: 'rent',
    bhk: 2,
    title: '2 BHK semi-furnished flat',
    rent: 17000,
    deposit: 50000,
    area_sqft: 1400,
    furnishing: 'semi-furnished',
    available_for: ['family'],
    amenities: ['lift', 'parking'],
    address: 'Manish Nagar, Nagpur',
    lat: 21.0897,
    lng: 79.0766,
    contact: null,
    photos: [],
    posted_on: '2026-12-02',
    source: 'sample',
    verified: false,
  },
  {
    id: 'sample-004',
    is_sample: true,
    locality_id: 'hingna-road',
    locality_name: 'Hingna Road',
    type: 'room',
    mode: 'rent',
    bhk: null,
    title: 'Single room near colleges',
    rent: 4500,
    deposit: 9000,
    area_sqft: null,
    furnishing: 'basic',
    available_for: ['students'],
    amenities: ['wifi'],
    address: 'Hingna Road, Nagpur',
    lat: 21.1125,
    lng: 79.0055,
    contact: null,
    photos: [],
    posted_on: '2026-12-02',
    source: 'sample',
    verified: true,
  },
  {
    id: 'sample-005',
    is_sample: true,
    locality_id: 'gokulpeth',
    locality_name: 'Gokulpeth',
    type: 'pg',
    mode: 'rent',
    bhk: null,
    title: 'PG bed, double sharing',
    rent: 5500,
    deposit: 5500,
    area_sqft: null,
    furnishing: 'furnished',
    available_for: ['students', 'bachelors'],
    amenities: ['meals', 'wifi', 'laundry'],
    address: 'Gokulpeth, Nagpur',
    lat: 21.1422,
    lng: 79.0558,
    contact: null,
    photos: [],
    posted_on: '2026-12-02',
    source: 'sample',
    verified: false,
  },
];

describe('shared Nagpur filters, localities & INR utils', () => {
  it('contains all 163 Nagpur localities with valid coordinates and indicative rents', () => {
    expect(NAGPUR_LOCALITIES).toHaveLength(163);
    expect(findLocality('dharampeth')?.indicative_rent_inr_per_month['2bhk'].min).toBe(18000);
    expect(findLocality('Manish Nagar')?.tier).toBe('upper_mid');
  });

  it('formats and parses INR amounts', () => {
    expect(formatINR(17000, 'rent')).toBe('₹17k/mo');
    expect(formatINR(6500000, 'buy')).toBe('₹65 L');
    expect(parseINR('15k', 'rent')).toBe(15000);
    expect(parseINR('22k', 'rent')).toBe(22000);
  });

  it('matches property type, bhk, available_for, and search query', () => {
    expect(sampleListings.filter((l) => matchesListing(l, { ...DEFAULT_FILTERS, types: ['room', 'pg'] }))).toHaveLength(2);
    expect(sampleListings.filter((l) => matchesListing(l, { ...DEFAULT_FILTERS, bhk: [2] }))[0].id).toBe('sample-001');
    expect(sampleListings.filter((l) => matchesListing(l, { ...DEFAULT_FILTERS, availableFor: 'students' }))).toHaveLength(2);
    expect(sampleListings.filter((l) => matchesListing(l, { ...DEFAULT_FILTERS, q: 'gokulpeth' }))[0].id).toBe('sample-005');
  });

  it('sorts listings by rent and featured (verified first)', () => {
    const asc = sortListings(sampleListings, 'price_asc');
    expect(asc.map((l) => l.id)).toEqual(['sample-004', 'sample-005', 'sample-001']);
    const featured = sortListings(sampleListings, 'featured');
    expect(featured[0].id).toBe('sample-004');
  });

  it('supports Nagpur hub radius matching and typo-tolerant similarity scoring', () => {
    expect(NAGPUR_HUBS.length).toBeGreaterThanOrEqual(10);
    const vnit = findHub('vnit-nagpur')!;
    expect(haversineKm(vnit.lat, vnit.lng, 21.1422, 79.0558)).toBeLessThan(3);
    expect(sampleListings.filter((l) => matchesListing(l, { ...DEFAULT_FILTERS, nearHub: 'vnit-nagpur', maxKm: 3 }))).toHaveLength(1);
    expect(fuzzySimilarity('dharmpeth', 'Dharampeth')).toBeGreaterThan(0.45);
    expect(fuzzySimilarity('sitabardi', 'Sitabuldi')).toBeGreaterThan(0.3);
  });
});
