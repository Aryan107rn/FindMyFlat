import { describe, expect, it } from 'vitest';
import type { Listing } from '@findmyflat/shared';
import { buildListings3DGeoJSON } from '../building3d';

const base: Omit<Listing, 'id' | 'type' | 'bhk' | 'title'> = {
  is_sample: true,
  locality_id: 'dharampeth',
  locality_name: 'Dharampeth',
  mode: 'rent',
  rent: 20000,
  deposit: 40000,
  area_sqft: 1000,
  furnishing: 'semi-furnished',
  available_for: ['family'],
  amenities: ['parking'],
  address: 'Dharampeth, Nagpur',
  lat: 21.1397,
  lng: 79.0619,
  contact: null,
  photos: [],
  posted_on: '2026-12-02',
  source: 'sample',
  verified: false,
};

describe('buildListings3DGeoJSON', () => {
  it('generates detailed 3D building slabs for flats and pitched-roof house models for independent houses', () => {
    const fc = buildListings3DGeoJSON([
      { ...base, id: 'f1', type: 'flat', bhk: 2, title: '2 BHK Flat' },
      { ...base, id: 'h1', type: 'independent_house', bhk: 3, title: '3 BHK House' },
      { ...base, id: 'p1', type: 'pg', bhk: null, title: 'PG Bed' },
    ]);

    const flatParts = fc.features.filter((f) => f.properties.id === 'f1');
    const houseParts = fc.features.filter((f) => f.properties.id === 'h1');
    const pgParts = fc.features.filter((f) => f.properties.id === 'p1');

    expect(flatParts.some((p) => p.properties.partKind === 'slab')).toBe(true);
    expect(flatParts.some((p) => p.properties.partKind === 'crown')).toBe(true);

    expect(houseParts.some((p) => p.properties.partKind === 'lawn')).toBe(true);
    expect(houseParts.some((p) => p.properties.partKind === 'wall')).toBe(true);
    expect(houseParts.filter((p) => p.properties.partKind === 'roof').length).toBeGreaterThanOrEqual(7);

    expect(pgParts.some((p) => p.properties.partKind === 'slab')).toBe(true);
    expect(pgParts.some((p) => p.properties.partKind === 'crown')).toBe(true);
  });
});
