import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { hashPassword } from '../auth/crypto.js';
import { MemoryCacheStore } from '../cache/cache.js';
import { DEFAULT_DATABASE_URL, PostgresListingRepository } from '../db/index.js';
import { JobQueue } from '../jobs/queue.js';

const repos: PostgresListingRepository[] = [];
const jobQueues: JobQueue[] = [];
const tempDirs: string[] = [];

async function makeTempApp(opts: { withJobs?: boolean } = {}) {
  const schema = `test_${crypto.randomUUID().replace(/-/g, '')}`;
  const databaseUrl = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const repo = new PostgresListingRepository(databaseUrl, { schema });
  repos.push(repo);
  await repo.init();

  const uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fmf-uploads-'));
  tempDirs.push(uploadDir);

  const cache = new MemoryCacheStore();
  let jobQueue: JobQueue | undefined;
  if (opts.withJobs) {
    jobQueue = new JobQueue(repo, cache, { pollingIntervalSeconds: 0.5 });
    await jobQueue.init();
    jobQueues.push(jobQueue);
  }

  const app = createApp(repo, {
    jwtSecret: 'test-jwt-secret-findmyflat-nagpur',
    cache,
    jobQueue,
    uploadDir,
  });
  return { app, repo, jobQueue, cache };
}

async function registerUser(
  app: ReturnType<typeof createApp>,
  input: { name: string; email: string; password: string; role: 'tenant' | 'owner'; phone?: string },
) {
  const res = await request(app).post('/api/auth/register').send(input);
  expect(res.status).toBe(201);
  return res.body as {
    user: { id: string; email: string; name: string; role: string };
    accessToken: string;
  };
}

async function createAndLoginAdmin(app: ReturnType<typeof createApp>, repo: PostgresListingRepository) {
  const email = `admin-${crypto.randomUUID().slice(0, 8)}@findmyflat.test`;
  const password = 'AdminPassword#2026';
  const passwordHash = await hashPassword(password);
  await repo.createUser({
    email,
    name: 'Nagpur Admin',
    phone: '+91 98230 11111',
    role: 'admin',
    passwordHash,
  });
  const loginRes = await request(app).post('/api/auth/login').send({ email, password });
  expect(loginRes.status).toBe(200);
  return loginRes.body as { user: { id: string; role: string }; accessToken: string };
}

afterEach(async () => {
  await Promise.all(jobQueues.splice(0).map((jq) => jq.stop().catch(() => {})));
  await Promise.all(
    repos.splice(0).map(async (repo) => {
      await repo.dropSchema().catch(() => {});
      await repo.close();
    }),
  );
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('FindMyFlat Nagpur Express API', () => {
  it('returns the expanded Nagpur locality catalog and the imported rental listings', async () => {
    const { app } = await makeTempApp();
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

  it('requires owner/admin auth and Zod validation when creating listings, and enforces ownership on edits/deletes', async () => {
    const { app, repo } = await makeTempApp();

    // Unauthenticated POST is blocked
    const anonRes = await request(app).post('/api/listings').send({
      locality_id: 'pratap-nagar',
      title: 'Unauth Flat',
      rent: 15000,
    });
    expect(anonRes.status).toBe(401);

    // Tenant cannot create listings
    const tenant = await registerUser(app, {
      name: 'Tenant One',
      email: 'tenant1@nagpur.test',
      password: 'Password#123',
      role: 'tenant',
    });
    const tenantPost = await request(app)
      .post('/api/listings')
      .set('Authorization', `Bearer ${tenant.accessToken}`)
      .send({ locality_id: 'pratap-nagar', title: 'Tenant Flat', rent: 15000 });
    expect(tenantPost.status).toBe(403);

    // Owner 1 creates a listing (with Zod validation + locality coord auto-resolution)
    const owner1 = await registerUser(app, {
      name: 'Owner One',
      email: 'owner1@nagpur.test',
      password: 'Password#123',
      role: 'owner',
      phone: '+91 98230 12345',
    });
    const badRes = await request(app)
      .post('/api/listings')
      .set('Authorization', `Bearer ${owner1.accessToken}`)
      .send({ locality_id: 'pratap-nagar', title: 'X', rent: -500 });
    expect(badRes.status).toBe(400);

    const createRes = await request(app)
      .post('/api/listings')
      .set('Authorization', `Bearer ${owner1.accessToken}`)
      .send({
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
        contact: { name: 'Owner One', phone: '+91 98230 12345' },
        lat: null,
        lng: null,
        source: 'owner',
        verified: true,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.owner_id).toBe(owner1.user.id);
    expect(createRes.body.locality_id).toBe('pratap-nagar');
    expect(createRes.body.locality_name).toBe('Pratap Nagar');
    expect(createRes.body.lat).toBeGreaterThan(20.8);
    expect(createRes.body.lng).toBeGreaterThan(78.85);

    // Guest sees masked contact phone; signed-in user sees full phone
    const guestView = await request(app).get(`/api/listings/${createRes.body.id}`);
    expect(guestView.status).toBe(200);
    expect(guestView.body.contact.phone).toContain('•••••');

    const authView = await request(app)
      .get(`/api/listings/${createRes.body.id}`)
      .set('Authorization', `Bearer ${tenant.accessToken}`);
    expect(authView.status).toBe(200);
    expect(authView.body.contact.phone).toBe('+91 98230 12345');

    // Another owner cannot edit or delete Owner 1's listing
    const owner2 = await registerUser(app, {
      name: 'Owner Two',
      email: 'owner2@nagpur.test',
      password: 'Password#123',
      role: 'owner',
    });
    const hijackEdit = await request(app)
      .put(`/api/listings/${createRes.body.id}`)
      .set('Authorization', `Bearer ${owner2.accessToken}`)
      .send({ rent: 9999 });
    expect(hijackEdit.status).toBe(403);

    const hijackDel = await request(app)
      .delete(`/api/listings/${createRes.body.id}`)
      .set('Authorization', `Bearer ${owner2.accessToken}`);
    expect(hijackDel.status).toBe(403);

    // Owner 1 can edit and delete their own listing
    const ownEdit = await request(app)
      .put(`/api/listings/${createRes.body.id}`)
      .set('Authorization', `Bearer ${owner1.accessToken}`)
      .send({ rent: 19000 });
    expect(ownEdit.status).toBe(200);
    expect(ownEdit.body.rent).toBe(19000);

    // Admin can delete any listing (e.g. seeded NGP-001)
    const admin = await createAndLoginAdmin(app, repo);
    const adminDel = await request(app)
      .delete('/api/listings/NGP-001')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(adminDel.status).toBe(200);
    expect(adminDel.body.deleted).toBe(true);
  });

  it('requires admin role for bulk replaceAll import', async () => {
    const { app, repo } = await makeTempApp();
    const owner = await registerUser(app, {
      name: 'Owner Import',
      email: 'owner-import@nagpur.test',
      password: 'Password#123',
      role: 'owner',
    });
    const payload = {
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
    };

    const ownerImp = await request(app)
      .post('/api/listings/import')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send(payload);
    expect(ownerImp.status).toBe(403);

    const admin = await createAndLoginAdmin(app, repo);
    const adminImp = await request(app)
      .post('/api/listings/import')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send(payload);
    expect(adminImp.status).toBe(201);
    expect(adminImp.body.added).toBe(2);
    expect(adminImp.body.total).toBe(2);

    const allRes = await request(app).get('/api/listings');
    expect(allRes.body.sampleCount).toBe(0);
    expect(allRes.body.total).toBe(2);
  });

  it('supports JWT + HTTP-only refresh rotation with reuse detection, PostgreSQL saved sync, and visit inquiries', async () => {
    const { app } = await makeTempApp();

    // Public register refuses 'admin' role (Zod strict tenant|owner)
    const adminReg = await request(app).post('/api/auth/register').send({
      name: 'Fake Admin',
      email: 'fake@nagpur.test',
      password: 'Password#123',
      role: 'admin',
    });
    expect(adminReg.status).toBe(400);

    // Owner registers with agent to hold cookies
    const ownerAgent = request.agent(app);
    const ownerReg = await ownerAgent.post('/api/auth/register').send({
      name: 'Rohan Joshi',
      email: 'rohan@nagpur.test',
      password: 'Password#123',
      phone: '+91 98230 55555',
      role: 'owner',
    });
    expect(ownerReg.status).toBe(201);
    const ownerToken = ownerReg.body.accessToken as string;
    const oldCookies = ownerAgent.jar.getCookies({ path: '/api/auth', domain: '127.0.0.1', secure: false, script: false });
    const oldCookieHeader = oldCookies.map((c) => `${c.name}=${c.value}`).join('; ');

    // Me endpoint works
    const meRes = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${ownerToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('rohan@nagpur.test');

    // Refresh rotates cookie cleanly
    const refresh1 = await ownerAgent.post('/api/auth/refresh');
    expect(refresh1.status).toBe(200);
    expect(typeof refresh1.body.accessToken).toBe('string');

    // Reusing the old revoked refresh cookie triggers reuse detection (401) and revokes active family
    const reuseRes = await request(app).post('/api/auth/refresh').set('Cookie', oldCookieHeader);
    expect(reuseRes.status).toBe(401);

    const afterReuseRes = await ownerAgent.post('/api/auth/refresh');
    expect(afterReuseRes.status).toBe(401);

    // Owner creates a listing
    const flatRes = await request(app)
      .post('/api/listings')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        locality_id: 'dharampeth',
        type: 'flat',
        bhk: 2,
        title: 'Owner 2 BHK in Dharampeth',
        rent: 24000,
        furnishing: 'furnished',
        lat: null,
        lng: null,
      });
    expect(flatRes.status).toBe(201);
    const listingId = flatRes.body.id as string;

    // Tenant registers, syncs saved flats to PostgreSQL, and sends a visit inquiry
    const tenant = await registerUser(app, {
      name: 'Sneha Kulkarni',
      email: 'sneha@nagpur.test',
      password: 'Password#123',
      phone: '+91 98230 77777',
      role: 'tenant',
    });

    const syncRes = await request(app)
      .post('/api/saved/sync')
      .set('Authorization', `Bearer ${tenant.accessToken}`)
      .send({ listingIds: [listingId, 'NGP-002', 'NONEXISTENT-999'] });
    expect(syncRes.status).toBe(200);
    expect(syncRes.body.listingIds).toEqual(expect.arrayContaining([listingId, 'NGP-002']));
    expect(syncRes.body.listingIds).not.toContain('NONEXISTENT-999');

    const savedRes = await request(app)
      .get('/api/saved')
      .set('Authorization', `Bearer ${tenant.accessToken}`);
    expect(savedRes.status).toBe(200);
    expect(savedRes.body.listings).toHaveLength(2);

    const delSaved = await request(app)
      .delete('/api/saved/NGP-002')
      .set('Authorization', `Bearer ${tenant.accessToken}`);
    expect(delSaved.status).toBe(200);
    expect(delSaved.body.removed).toBe(true);

    // Create visit inquiry
    const inqRes = await request(app)
      .post(`/api/listings/${listingId}/inquiries`)
      .set('Authorization', `Bearer ${tenant.accessToken}`)
      .send({
        preferred_date: '2026-12-12',
        message: 'Would like to inspect this flat around 5 PM on Saturday.',
      });
    expect(inqRes.status).toBe(201);
    expect(inqRes.body.status).toBe('pending');
    expect(inqRes.body.owner_id).toBe(ownerReg.body.user.id);

    // Tenant cannot accept their own inquiry (403)
    const tenantAccept = await request(app)
      .patch(`/api/inquiries/${inqRes.body.id}`)
      .set('Authorization', `Bearer ${tenant.accessToken}`)
      .send({ status: 'accepted' });
    expect(tenantAccept.status).toBe(403);

    // Owner sees it in received inbox and accepts it
    const ownerInbox = await request(app)
      .get('/api/inquiries')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerInbox.status).toBe(200);
    expect(ownerInbox.body.received).toHaveLength(1);

    const acceptRes = await request(app)
      .patch(`/api/inquiries/${inqRes.body.id}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'accepted', owner_note: 'Confirmed for 5 PM, Gate B.' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.status).toBe('accepted');
    expect(acceptRes.body.owner_note).toBe('Confirmed for 5 PM, Gate B.');
  });

  it('supports Phase 1 PostgreSQL spatial bbox, hub radius, cursor pagination, typo search, and locality analytics', async () => {
    const { app } = await makeTempApp();

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.engine).toBe('postgres');
    expect(health.body.listingsCount).toBe(354);

    const hubs = await request(app).get('/api/hubs');
    expect(hubs.status).toBe(200);
    expect(hubs.body.hubs.length).toBeGreaterThanOrEqual(10);

    // Cursor pagination
    const page1 = await request(app).get('/api/listings?limit=25');
    expect(page1.status).toBe(200);
    expect(page1.body.listings).toHaveLength(25);
    expect(page1.body.total).toBe(354);
    expect(page1.body.hasMore).toBe(true);
    expect(typeof page1.body.nextCursor).toBe('string');

    const page2 = await request(app).get(`/api/listings?limit=25&cursor=${page1.body.nextCursor}`);
    expect(page2.status).toBe(200);
    expect(page2.body.listings).toHaveLength(25);
    expect(page2.body.listings[0].id).not.toBe(page1.body.listings[0].id);

    // Viewport bbox around central/west Nagpur
    const bboxRes = await request(app).get('/api/listings?bbox=79.04,21.12,79.08,21.15');
    expect(bboxRes.status).toBe(200);
    expect(bboxRes.body.total).toBeGreaterThan(0);
    expect(bboxRes.body.total).toBeLessThan(354);
    for (const item of bboxRes.body.listings) {
      expect(item.lat).toBeGreaterThanOrEqual(21.12);
      expect(item.lat).toBeLessThanOrEqual(21.15);
      expect(item.lng).toBeGreaterThanOrEqual(79.04);
      expect(item.lng).toBeLessThanOrEqual(79.08);
    }

    // Radius search around VNIT Nagpur
    const nearRes = await request(app).get('/api/listings?nearHub=vnit-nagpur&maxKm=2.5');
    expect(nearRes.status).toBe(200);
    expect(nearRes.body.total).toBeGreaterThan(0);
    expect(nearRes.body.listings[0].distance_km).toBeLessThanOrEqual(2.5);
    for (let i = 1; i < nearRes.body.listings.length; i++) {
      expect(nearRes.body.listings[i].distance_km).toBeGreaterThanOrEqual(nearRes.body.listings[i - 1].distance_km);
    }

    // Typo-tolerant search & suggest
    const typoRes = await request(app).get('/api/listings?q=dharmpeth');
    expect(typoRes.status).toBe(200);
    expect(typoRes.body.total).toBeGreaterThan(0);

    const suggestRes = await request(app).get('/api/search/suggest?q=sitabardi');
    expect(suggestRes.status).toBe(200);
    expect(suggestRes.body.localities.some((l: { id: string }) => l.id === 'sitabuldi')).toBe(true);

    // SQL locality analytics
    const analyticsRes = await request(app).get('/api/analytics/localities');
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.localities.length).toBeGreaterThan(50);
    const first = analyticsRes.body.localities[0];
    expect(first.listing_count).toBeGreaterThan(0);
    expect(first.min_rent).toBeLessThanOrEqual(first.median_rent);
    expect(first.median_rent).toBeLessThanOrEqual(first.max_rent);
  });

  it('supports Phase 3 caching with invalidation, PostgreSQL geospatial clusters, OpenAPI docs, security headers, and rate limiting', async () => {
    const { app, repo } = await makeTempApp();

    // Helmet & Request-Id headers
    const traced = await request(app).get('/api/health').set('X-Request-Id', 'trace-phase3-001');
    expect(traced.status).toBe(200);
    expect(traced.headers['x-request-id']).toBe('trace-phase3-001');
    expect(traced.headers['x-content-type-options']).toBe('nosniff');
    expect(traced.body.cache).toMatchObject({ driver: 'memory', hits: 0, misses: 0 });

    // Caching + automatic invalidation on listing mutations
    const missRes = await request(app).get('/api/analytics/localities');
    expect(missRes.status).toBe(200);
    expect(missRes.headers['x-cache']).toBe('MISS');

    const hitRes = await request(app).get('/api/analytics/localities');
    expect(hitRes.status).toBe(200);
    expect(hitRes.headers['x-cache']).toBe('HIT');

    const owner = await registerUser(app, {
      name: 'Cache Owner',
      email: 'cache-owner@nagpur.test',
      password: 'Password#123',
      role: 'owner',
    });
    const postRes = await request(app)
      .post('/api/listings')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        locality_id: 'dharampeth',
        type: 'flat',
        bhk: 2,
        title: 'Fresh Flat Invalidating Cache',
        rent: 21000,
      });
    expect(postRes.status).toBe(201);

    const invalidatedRes = await request(app).get('/api/analytics/localities');
    expect(invalidatedRes.status).toBe(200);
    expect(invalidatedRes.headers['x-cache']).toBe('MISS');

    // PostgreSQL geospatial grid clustering
    const coarseRes = await request(app).get('/api/listings/clusters?bbox=78.95,21.05,79.20,21.22&zoom=11');
    expect(coarseRes.status).toBe(200);
    expect(coarseRes.headers['x-cache']).toBe('MISS');
    expect(coarseRes.body.clusters.length).toBeGreaterThan(0);
    const coarseSum = coarseRes.body.clusters.reduce((acc: number, c: { count: number }) => acc + c.count, 0);
    expect(coarseSum).toBe(coarseRes.body.totalInViewport);

    const fineRes = await request(app).get('/api/listings/clusters?bbox=78.95,21.05,79.20,21.22&zoom=15');
    expect(fineRes.status).toBe(200);
    expect(fineRes.body.clusters.length).toBeGreaterThanOrEqual(coarseRes.body.clusters.length);

    // OpenAPI spec & Swagger UI
    const specRes = await request(app).get('/api/openapi.json');
    expect(specRes.status).toBe(200);
    expect(specRes.body.openapi).toBe('3.1.0');
    expect(specRes.body.paths['/api/listings/clusters']).toBeDefined();

    const docsRes = await request(app).get('/api/docs/');
    expect(docsRes.status).toBe(200);
    expect(docsRes.text).toContain('swagger-ui');
    expect(docsRes.text).toContain('FindMyFlat API Docs');

    // Auth rate limiter returns 429 after exceeding authMax
    const tightApp = createApp(repo, {
      jwtSecret: 'tight-secret',
      rateLimit: { authMax: 2, windowMs: 60_000 },
    });
    await request(tightApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'wrong' });
    await request(tightApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'wrong' });
    const limited = await request(tightApp).post('/api/auth/login').send({ email: 'a@b.com', password: 'wrong' });
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe('RATE_LIMITED');
  });

  it('supports Phase 4 photo uploads, pg-boss async bulk import & visit notifications, and catalog sweep', async () => {
    const { app, repo } = await makeTempApp({ withJobs: true });

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.jobs).toMatchObject({ enabled: true, started: true });

    const owner = await registerUser(app, {
      name: 'Photo Owner',
      email: 'photos@nagpur.test',
      password: 'Password#123',
      role: 'owner',
    });
    const tenant = await registerUser(app, {
      name: 'Notify Tenant',
      email: 'notify-tenant@nagpur.test',
      password: 'Password#123',
      role: 'tenant',
    });

    // Tenant cannot upload listing photos (403)
    const pngStub = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const tenantUpload = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${tenant.accessToken}`)
      .attach('photos', pngStub, { filename: 'flat.png', contentType: 'image/png' });
    expect(tenantUpload.status).toBe(403);

    // Non-image upload rejected (400)
    const badUpload = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .attach('photos', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(badUpload.status).toBe(400);

    // Owner uploads PNG and fetches it back statically via /uploads/*
    const okUpload = await request(app)
      .post('/api/uploads')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .attach('photos', pngStub, { filename: 'living-room.png', contentType: 'image/png' });
    expect(okUpload.status).toBe(201);
    expect(okUpload.body.urls).toHaveLength(1);
    const uploadedUrl = okUpload.body.urls[0] as string;
    expect(uploadedUrl.startsWith('/uploads/')).toBe(true);

    const staticFetch = await request(app).get(uploadedUrl);
    expect(staticFetch.status).toBe(200);
    expect(staticFetch.headers['content-type']).toContain('image/png');

    // Create a listing using the uploaded photo & send inquiry -> triggers async pg-boss notification
    const createdListing = await request(app)
      .post('/api/listings')
      .set('Authorization', `Bearer ${owner.accessToken}`)
      .send({
        locality_id: 'dharampeth',
        type: 'flat',
        bhk: 2,
        title: 'Photo Verified Flat',
        rent: 22000,
        photos: [uploadedUrl],
      });
    expect(createdListing.status).toBe(201);

    const inquiryRes = await request(app)
      .post(`/api/listings/${createdListing.body.id}/inquiries`)
      .set('Authorization', `Bearer ${tenant.accessToken}`)
      .send({ preferred_date: '2026-12-15', message: 'Interested in visiting at 4 PM.' });
    expect(inquiryRes.status).toBe(201);

    // Poll owner notifications until pg-boss worker delivers notification
    let ownerNotifications: Array<{ event_type: string; status: string }> = [];
    for (let i = 0; i < 30; i++) {
      const nRes = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${owner.accessToken}`);
      ownerNotifications = nRes.body.notifications;
      if (ownerNotifications.some((n) => n.event_type === 'inquiry.created' && n.status === 'delivered')) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    expect(ownerNotifications.some((n) => n.event_type === 'inquiry.created' && n.status === 'delivered')).toBe(true);

    // Admin enqueues async bulk import onto pg-boss -> 202 Accepted -> poll until completed
    const admin = await createAndLoginAdmin(app, repo);
    const asyncImp = await request(app)
      .post('/api/listings/import?async=true')
      .set('Authorization', `Bearer ${admin.accessToken}`)
      .send({
        replaceAll: false,
        clearSamples: false,
        listings: [
          {
            locality_id: 'manish-nagar',
            type: 'flat',
            bhk: 2,
            title: 'Async Queue Imported 2BHK',
            rent: 17500,
            verified: true,
          },
        ],
      });
    expect(asyncImp.status).toBe(202);
    expect(typeof asyncImp.body.jobId).toBe('string');

    let finalJob: { state: string; output?: { added?: number } } | null = null;
    for (let i = 0; i < 40; i++) {
      const jobRes = await request(app)
        .get(asyncImp.body.statusUrl)
        .set('Authorization', `Bearer ${admin.accessToken}`);
      expect(jobRes.status).toBe(200);
      finalJob = jobRes.body;
      if (finalJob?.state === 'completed' || finalJob?.state === 'failed') break;
      await new Promise((r) => setTimeout(r, 150));
    }
    expect(finalJob?.state).toBe('completed');
    expect(finalJob?.output?.added).toBe(1);

    // Admin catalog sweep job
    const sweepRes = await request(app)
      .post('/api/jobs/sweep')
      .set('Authorization', `Bearer ${admin.accessToken}`);
    expect(sweepRes.status).toBe(202);
  });
});
