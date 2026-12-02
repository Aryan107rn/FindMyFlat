import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { ListingStore } from '../store.js';

const tempDirs: string[] = [];

async function makeTempApp() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'findmyflat-test-'));
  const file = path.join(dir, 'listings.json');
  tempDirs.push(dir);
  const store = new ListingStore(file);
  return createApp(store);
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('FindMyFlat Nagpur Express API', () => {
  it('returns the expanded Nagpur locality catalog and the imported rental listings', async () => {
    const app = await makeTempApp();
    const res = await request(app).get('/api/listings');
    expect(res.status).toBe(200);
    expect(res.body.city.id).toBe('nagpur');
    expect(res.body.city.localities).toHaveLength(163);
    expect(res.body.listings).toHaveLength(354);
    expect(res.body.listings.some((l: { type: string }) => l.type === 'independent_house')).toBe(true);
    expect(res.body.listings.some((l: { type: string }) => l.type === 'flat')).toBe(true);
    expect(res.body.listings.some((l: { type: string }) => l.type === 'pg')).toBe(true);
    expect(res.body.sampleCount).toBe(300);
    expect(res.body.listings.find((l: { id: string }) => l.id === 'NGP-001-FLT-1001')).toMatchObject({
      locality_id: 'ajni',
      locality_name: 'Ajni',
      type: 'flat',
      rent: 10400,
      is_sample: true,
      verified: false,
      contact: null,
      photos: [],
      data_source: 'User-provided dataset (unverified)',
      available_from: '2026-12-05',
      maintenance_monthly: 500,
    });
    expect(res.body.listings.find((l: { id: string }) => l.id === 'NGP-001-HOM-1002').type).toBe('independent_house');
    expect(res.body.listings.find((l: { id: string }) => l.id === 'NGP-001-PG-1003')).toMatchObject({
      type: 'pg',
      gender_preference: 'Unisex',
      sharing_type: ['Single Sharing', 'Double Sharing', 'Triple Sharing'],
    });
    expect(res.body.listings.find((l: { id: string }) => l.id === 'NGP-002')).toMatchObject({
      locality_id: 'shilpa-society',
      locality_name: 'Shilpa Society',
      type: 'flat',
      data_source: 'Square Yards',
      source_url: 'https://www.squareyards.com/rent/property-for-rent-in-shivaji-nagar-nagpur',
      bathrooms: 3,
      floor: '3rd of 4 Floors',
      facing: 'east',
    });

    const areaRes = await request(app).get('/api/listings?localityId=shilpa-society');
    expect(areaRes.body.listings).toHaveLength(1);
    expect(areaRes.body.listings[0].id).toBe('NGP-002');

    const importedAreaRes = await request(app).get('/api/listings?localityId=bhadewadi');
    expect(importedAreaRes.body.listings).toHaveLength(3);
    expect(importedAreaRes.body.listings.every((l: { locality_id: string }) => l.locality_id === 'bhadewadi')).toBe(true);

    const datasetRes = await request(app).get('/api/dataset');
    expect(datasetRes.body.rental_sources).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Square Yards', listings: 54, verified: false }),
        expect.objectContaining({ name: 'User-provided dataset (unverified)', listings: 300, verified: false }),
      ]),
    );
  });

  it('creates a Nagpur listing using locality_id and auto-resolves lat/lng when null', async () => {
    const app = await makeTempApp();
    const createRes = await request(app).post('/api/listings').send({
      locality_id: 'pratap-nagar',
      type: 'flat',
      bhk: 2,
      title: '2 BHK near Subhash Nagar Metro',
      rent: 18500,
      deposit: 37000,
      area_sqft: 1050,
      furnishing: 'semi-furnished',
      available_for: ['family'],
      amenities: ['lift', 'parking'],
      lat: null,
      lng: null,
      source: 'owner',
      verified: true,
    });
    expect(createRes.status).toBe(201);
    expect(createRes.body.locality_id).toBe('pratap-nagar');
    expect(createRes.body.locality_name).toBe('Pratap Nagar');
    expect(createRes.body.lat).toBeGreaterThan(20.8);
    expect(createRes.body.lng).toBeGreaterThan(78.85);

    const listRes = await request(app).get('/api/listings?localityId=pratap-nagar');
    expect(listRes.status).toBe(200);
    expect(listRes.body.listings).toHaveLength(4);
    expect(listRes.body.listings[0].id).toBe(createRes.body.id);
  });

  it('imports bulk JSON listings with replaceAll', async () => {
    const app = await makeTempApp();
    const impRes = await request(app)
      .post('/api/listings/import')
      .send({
        replaceAll: true,
        listings: [
          {
            locality_id: 'bajaj-nagar',
            type: 'room',
            bhk: null,
            title: 'Single Student Room in Bajaj Nagar',
            rent: 6500,
            deposit: 6500,
            furnishing: 'basic',
            available_for: ['students'],
            amenities: ['wifi'],
            source: 'owner',
            verified: true,
          },
          {
            locality_id: 'civil-lines',
            type: 'flat',
            bhk: 3,
            title: '3 BHK Flat in Civil Lines',
            rent: 35000,
            deposit: 70000,
            furnishing: 'furnished',
            available_for: ['family'],
            amenities: ['lift', 'parking', 'security'],
            source: 'broker',
            verified: true,
          },
        ],
      });
    expect(impRes.status).toBe(201);
    expect(impRes.body.added).toBe(2);
    expect(impRes.body.total).toBe(2);

    const allRes = await request(app).get('/api/listings');
    expect(allRes.body.sampleCount).toBe(0);
    expect(allRes.body.total).toBe(2);
  });

  it('deletes a listing by id', async () => {
    const app = await makeTempApp();
    const delRes = await request(app).delete('/api/listings/NGP-001');
    expect(delRes.status).toBe(200);
    expect(delRes.body.deleted).toBe(true);

    const afterRes = await request(app).get('/api/listings');
    expect(afterRes.body.total).toBe(353);
  });
});
