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
  it('generates distinct multi-part 3D silhouettes for flats, houses, and rooms/PGs', () => {
    const fc = buildListings3DGeoJSON([
      { ...base, id: 'f1', type: 'flat', bhk: 2, title: '2 BHK Flat' },
      { ...base, id: 'h1', type: 'independent_house', bhk: 3, title: '3 BHK House' },
      { ...base, id: 'p1', type: 'pg', bhk: null, title: 'PG Bed' },
    ]);

    const flatParts = fc.features.filter((f) => f.properties.id === 'f1');
    const houseParts = fc.features.filter((f) => f.properties.id === 'h1');
    const pgParts = fc.features.filter((f) => f.properties.id === 'p1');

    expect(flatParts.map((p) => p.properties.role)).toEqual(['site', 'podium', 'tower', 'tower', 'crown']);
    expect(houseParts.map((p) => p.properties.role)).toEqual(['site', 'podium', 'tower', 'crown']);
    expect(pgParts.map((p) => p.properties.role)).toEqual(['site', 'podium', 'tower', 'tower', 'crown']);

    const flatCrown = flatParts.find((p) => p.properties.role === 'crown')!;
    const houseCrown = houseParts.find((p) => p.properties.role === 'crown')!;
    expect(flatCrown.properties.h).toBeGreaterThan(houseCrown.properties.h);
  });
});
