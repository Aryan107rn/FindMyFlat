import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import multer from 'multer';
import swaggerUi from 'swagger-ui-express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  findHub,
  NAGPUR_CITY,
  NAGPUR_HUBS,
  type AvailableForOption,
  type BoundingBox,
  type FurnishingType,
  type Listing,
  type LocalityTier,
  type PropertyType,
  type PublicUser,
  type SortOrder,
} from '@findmyflat/shared';
import { createRepository, type ListingQueryOptions, type ListingRepository } from './db/index.js';
import { generateRefreshToken, hashPassword, hashRefreshToken, verifyPassword } from './auth/crypto.js';
import { signAccessToken } from './auth/jwt.js';
import { createAuthMiddleware, type AuthenticatedUser } from './auth/middleware.js';
import { MemoryCacheStore, type CacheStore } from './cache/cache.js';
import { openApiSpec } from './docs/openapi.js';
import { AppError } from './errors/AppError.js';
import { QUEUE_BULK_IMPORT, type JobQueue } from './jobs/queue.js';
import { createRateLimiters, type RateLimitConfig } from './middleware/rateLimit.js';
import { createRequestContextMiddleware } from './middleware/requestContext.js';
import { createPhotoUploader, DEFAULT_UPLOADS_DIR } from './uploads/uploadMiddleware.js';
import {
  clustersQuerySchema,
  createInquirySchema,
  formatZodError,
  listingCreateSchema,
  listingImportSchema,
  listingsQuerySchema,
  listingUpdateSchema,
  loginSchema,
  registerSchema,
  syncSavedSchema,
  updateInquiryStatusSchema,
} from './validation/schemas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REFRESH_COOKIE_NAME = 'fmf_refresh';
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function parseBboxParam(raw: unknown): BoundingBox | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parts = raw.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [west, south, east, north] = parts;
  if (west > east || south > north) return null;
  return { west, south, east, north };
}

function maskPhone(phone: string): string {
  const cleaned = phone.trim();
  if (cleaned.length <= 4) return '••••';
  return `${cleaned.slice(0, 4)}•••••${cleaned.slice(-2)}`;
}

function presentListingForViewer(listing: Listing, viewer?: AuthenticatedUser): Listing {
  if (viewer || !listing.contact?.phone) return listing;
  return {
    ...listing,
    contact: {
      ...listing.contact,
      phone: maskPhone(listing.contact.phone),
    },
  };
}

function setRefreshCookie(res: Response, rawToken: string): void {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/api/auth',
    maxAge: REFRESH_TTL_MS,
  });
}

async function issueAuthSession(
  res: Response,
  user: PublicUser,
  repo: ListingRepository,
  jwtSecret?: string,
) {
  const rawRefresh = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
  await repo.storeRefreshToken(user.id, hashRefreshToken(rawRefresh), expiresAt);
  setRefreshCookie(res, rawRefresh);
  const accessToken = signAccessToken(user, jwtSecret);
  return { user, accessToken };
}

export interface CreateAppOptions {
  jwtSecret?: string;
  cache?: CacheStore;
  jobQueue?: JobQueue;
  uploadDir?: string;
  rateLimit?: RateLimitConfig;
  enableLogging?: boolean;
}

function buildListingQueryOptions(
  q: ReturnType<typeof listingsQuerySchema.parse>,
): ListingQueryOptions {
  const bbox = q.bbox ? parseBboxParam(q.bbox) : null;
  if (q.bbox && !bbox) {
    throw AppError.badRequest('Invalid bbox parameter; expected west,south,east,north');
  }

  let nearLat: number | null = null;
  let nearLng: number | null = null;
  let radiusKm: number | null = null;

  if (q.nearHub && q.nearHub.trim()) {
    const hub = findHub(q.nearHub);
    if (!hub) {
      throw AppError.badRequest(`Unknown Nagpur hub: ${q.nearHub}`);
    }
    nearLat = hub.lat;
    nearLng = hub.lng;
    radiusKm = q.maxKm != null ? q.maxKm : 3;
  } else if (q.near && q.near.trim()) {
    const [latStr, lngStr] = q.near.split(',');
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw AppError.badRequest('Invalid near parameter; expected lat,lng');
    }
    nearLat = lat;
    nearLng = lng;
    radiusKm = q.radiusKm != null ? q.radiusKm : 3;
  }

  return {
    q: q.q ?? '',
    types: q.type ? (q.type.split(',').filter(Boolean) as PropertyType[]) : [],
    mode: q.mode ?? 'all',
    bhk: q.bhk ? q.bhk.split(',').map(Number).filter(Number.isFinite) : [],
    availableFor: q.availableFor ? (q.availableFor as AvailableForOption) : 'all',
    furnishing: q.furnishing ? (q.furnishing as FurnishingType) : 'all',
    tier: q.tier ? (q.tier as LocalityTier) : 'all',
    minPrice: q.minPrice ?? null,
    maxPrice: q.maxPrice ?? null,
    minSqft: q.minSqft ?? null,
    maxSqft: q.maxSqft ?? null,
    localityId: q.localityId ?? '',
    amenities: q.amenities ? q.amenities.split(',').filter(Boolean) : [],
    verifiedOnly: q.verifiedOnly === 'true' || q.verifiedOnly === '1',
    bbox,
    nearLat,
    nearLng,
    radiusKm: radiusKm != null && Number.isFinite(radiusKm) && radiusKm > 0 ? radiusKm : null,
    sortBy: (q.sortBy ?? (nearLat != null ? 'distance_asc' : 'featured')) as SortOrder,
    cursor: q.cursor ?? null,
    limit: q.limit ?? null,
  };
}

export function createApp(
  repo: ListingRepository = createRepository(),
  options: CreateAppOptions = {},
) {
  const app = express();
  const cache = options.cache ?? new MemoryCacheStore();
  const uploadDir = options.uploadDir ?? DEFAULT_UPLOADS_DIR;
  const photoUpload = createPhotoUploader(uploadDir);
  const { authLimiter, mutationLimiter, apiLimiter } = createRateLimiters(options.rateLimit);
  const { optionalAuth, requireAuth, requireRole } = createAuthMiddleware(options.jwtSecret);

  const invalidateListingCaches = async () => {
    await Promise.all([
      cache.invalidatePrefix('analytics:'),
      cache.invalidatePrefix('clusters:'),
    ]);
  };

  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use(cors({ origin: true, credentials: true }));
  app.use(cookieParser());
  app.use(express.json({ limit: '10mb' }));
  app.use(createRequestContextMiddleware({ enableLogging: options.enableLogging }));
  app.use('/uploads', express.static(uploadDir, { maxAge: '7d' }));
  app.use('/api', apiLimiter);

  app.get('/api/openapi.json', (_req: Request, res: Response) => {
    res.json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec, { customSiteTitle: 'FindMyFlat API Docs' }));

  app.get('/api/health', async (_req: Request, res: Response) => {
    const [dbStatus, cacheStats] = await Promise.all([repo.healthCheck(), cache.stats()]);
    res.json({
      ok: dbStatus.ok,
      service: 'FindMyFlat',
      city: NAGPUR_CITY.id,
      engine: dbStatus.engine,
      listingsCount: dbStatus.listingsCount,
      localityCount: NAGPUR_CITY.localities.length,
      hubCount: NAGPUR_HUBS.length,
      cache: cacheStats,
      jobs: options.jobQueue ? options.jobQueue.getInfo() : { enabled: false },
    });
  });

  // --- Auth & Session Routes ---

  app.post('/api/auth/register', authLimiter, async (req: Request, res: Response) => {
    const parsed = registerSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const existing = await repo.findUserByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await repo.createUser({
      email: parsed.data.email,
      name: parsed.data.name,
      phone: parsed.data.phone ?? null,
      role: parsed.data.role,
      passwordHash,
    });

    const session = await issueAuthSession(res, user, repo, options.jwtSecret);
    res.status(201).json(session);
  });

  app.post('/api/auth/login', authLimiter, async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const found = await repo.findUserByEmail(parsed.data.email);
    if (!found || !(await verifyPassword(parsed.data.password, found.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const { password_hash: _ignored, ...publicUser } = found;
    const session = await issueAuthSession(res, publicUser, repo, options.jwtSecret);
    res.json(session);
  });

  app.post('/api/auth/refresh', async (req: Request, res: Response) => {
    const rawOld = req.cookies?.[REFRESH_COOKIE_NAME];
    if (typeof rawOld !== 'string' || !rawOld) {
      res.status(401).json({ error: 'Refresh token missing' });
      return;
    }

    const rawNew = generateRefreshToken();
    const newExpiresAt = new Date(Date.now() + REFRESH_TTL_MS);
    const user = await repo.rotateRefreshToken(
      hashRefreshToken(rawOld),
      hashRefreshToken(rawNew),
      newExpiresAt,
    );

    if (!user) {
      res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
      res.status(401).json({ error: 'Invalid or expired refresh token' });
      return;
    }

    setRefreshCookie(res, rawNew);
    const accessToken = signAccessToken(user, options.jwtSecret);
    res.json({ user, accessToken });
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const raw = req.cookies?.[REFRESH_COOKIE_NAME];
    if (typeof raw === 'string' && raw) {
      await repo.revokeRefreshToken(hashRefreshToken(raw));
    }
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, async (req: Request, res: Response) => {
    const user = await repo.findUserById(req.user!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user });
  });

  // --- Reference & Analytics Routes ---

  app.get('/api/city', (_req: Request, res: Response) => {
    res.json(NAGPUR_CITY);
  });

  app.get('/api/hubs', async (_req: Request, res: Response) => {
    const cacheKey = 'ref:hubs';
    const cached = await cache.get<{ city: string; hubs: typeof NAGPUR_HUBS }>(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }
    const payload = { city: NAGPUR_CITY.id, hubs: NAGPUR_HUBS };
    await cache.set(cacheKey, payload, 3600);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  });

  app.get('/api/analytics/localities', async (_req: Request, res: Response) => {
    const cacheKey = 'analytics:localities';
    const cached = await cache.get<{ city: string; totalLocalities: number; localities: unknown[] }>(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }
    const analytics = await repo.getLocalityAnalytics();
    const payload = { city: NAGPUR_CITY.id, totalLocalities: analytics.length, localities: analytics };
    await cache.set(cacheKey, payload, 300);
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  });

  app.get('/api/search/suggest', optionalAuth, async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const limit = typeof req.query.limit === 'string' && Number(req.query.limit) > 0 ? Math.min(20, Number(req.query.limit)) : 6;
    const suggestions = await repo.suggest(q, limit);
    res.json({
      ...suggestions,
      listings: suggestions.listings.map((item) => presentListingForViewer(item, req.user)),
    });
  });

  app.get('/api/dataset', optionalAuth, async (req: Request, res: Response) => {
    const listings = (await repo.getAll()).map((item) => presentListingForViewer(item, req.user));
    res.json({
      meta: NAGPUR_CITY.meta,
      rental_sources: [
        {
          name: 'Square Yards',
          url: 'https://www.squareyards.com/rent/property-for-rent-in-shivaji-nagar-nagpur',
          listings: listings.filter((item) => item.data_source === 'Square Yards').length,
          verified: false,
        },
        {
          name: 'User-provided dataset (unverified)',
          url: null,
          listings: listings.filter((item) => item.is_sample).length,
          verified: false,
        },
      ],
      property_types: ['flat', 'room', 'pg', 'independent_house', 'studio_1rk'],
      furnishing_options: ['unfurnished', 'semi-furnished', 'furnished', 'basic'],
      available_for_options: ['family', 'bachelors', 'students', 'working_women', 'working_men', 'working_professionals', 'female', 'company_lease'],
      amenity_options: ['lift', 'parking', 'power_backup', 'security', 'wifi', 'meals', 'laundry', 'gym', 'water_24x7', 'cctv', 'balcony'],
      localities: NAGPUR_CITY.localities,
      hubs: NAGPUR_HUBS,
      listings,
    });
  });

  // --- Listings Read & Spatial Search ---

  app.get('/api/listings', optionalAuth, async (req: Request, res: Response) => {
    const parsedQuery = listingsQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json(formatZodError(parsedQuery.error));
      return;
    }

    const optionsList = buildListingQueryOptions(parsedQuery.data);
    const page = await repo.queryListings(optionsList);

    res.json({
      city: NAGPUR_CITY,
      listings: page.listings.map((item) => presentListingForViewer(item, req.user)),
      total: page.total,
      sampleCount: page.sampleCount,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
      limit: page.limit,
    });
  });

  app.get('/api/listings/clusters', async (req: Request, res: Response) => {
    const parsedQuery = clustersQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json(formatZodError(parsedQuery.error));
      return;
    }

    const filterOpts = buildListingQueryOptions(parsedQuery.data);
    const cacheKey = `clusters:${JSON.stringify({ ...filterOpts, zoom: parsedQuery.data.zoom })}`;
    const cached = await cache.get(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      res.json(cached);
      return;
    }

    const clusters = await repo.queryClusters({ ...filterOpts, zoom: parsedQuery.data.zoom });
    await cache.set(cacheKey, clusters, 60);
    res.setHeader('X-Cache', 'MISS');
    res.json(clusters);
  });

  app.get('/api/listings/:id', optionalAuth, async (req: Request, res: Response) => {
    const item = await repo.getById(String(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    res.json(presentListingForViewer(item, req.user));
  });

  // --- Protected Listing Mutations (Owner / Admin + Zod) ---

  app.post('/api/listings', mutationLimiter, requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
    const parsed = listingCreateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }
    try {
      const created = await repo.create(parsed.data as Record<string, unknown>, req.user!.id);
      await invalidateListingCaches();
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid listing payload' });
    }
  });

  app.post('/api/listings/import', mutationLimiter, requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
    const parsed = listingImportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    const payload = parsed.data;
    const items = Array.isArray(payload) ? payload : payload.listings;
    const replaceAll = Boolean(!Array.isArray(payload) && payload.replaceAll);
    const clearSamples = Boolean(
      Array.isArray(payload) || (payload.clearSamples !== false && payload.clearPlaceholders !== false),
    );
    const useAsync =
      req.query.async === 'true' ||
      req.query.async === '1' ||
      Boolean(!Array.isArray(payload) && payload.async);

    if ((replaceAll || clearSamples) && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Only admins can replace all or clear sample listings during import' });
      return;
    }

    if (useAsync && options.jobQueue) {
      const jobId = await options.jobQueue.enqueueBulkImport({
        items: items as Record<string, unknown>[],
        replaceAll,
        clearSamples,
        ownerId: req.user!.id,
      });
      res.status(202).json({
        accepted: true,
        jobId,
        queue: QUEUE_BULK_IMPORT,
        statusUrl: `/api/jobs/${QUEUE_BULK_IMPORT}/${jobId}`,
      });
      return;
    }

    try {
      const result = await repo.importBatch(items as Record<string, unknown>[], {
        replaceAll,
        clearSamples,
        ownerId: req.user!.id,
      });
      await invalidateListingCaches();
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid import payload' });
    }
  });

  app.put('/api/listings/:id', mutationLimiter, requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await repo.getById(id);
    if (!existing) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    if (req.user!.role !== 'admin' && existing.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only update listings that you own' });
      return;
    }

    const parsed = listingUpdateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }

    try {
      const updated = await repo.update(id, parsed.data as Record<string, unknown>);
      await invalidateListingCaches();
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid update payload' });
    }
  });

  app.delete('/api/listings/samples', mutationLimiter, requireAuth, requireRole('admin'), async (_req: Request, res: Response) => {
    const result = await repo.clearSamples();
    await invalidateListingCaches();
    res.json(result);
  });

  app.delete('/api/listings/:id', mutationLimiter, requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
    const id = String(req.params.id);
    const existing = await repo.getById(id);
    if (!existing) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    if (req.user!.role !== 'admin' && existing.owner_id !== req.user!.id) {
      res.status(403).json({ error: 'You can only delete listings that you own' });
      return;
    }

    await repo.delete(id);
    await invalidateListingCaches();
    res.json({ deleted: true, id });
  });

  // --- Saved / Wishlist Routes ---

  app.get('/api/saved', requireAuth, async (req: Request, res: Response) => {
    const [listingIds, listings] = await Promise.all([
      repo.getSavedListingIds(req.user!.id),
      repo.getSavedListings(req.user!.id),
    ]);
    res.json({ listingIds, listings });
  });

  app.post('/api/saved/sync', requireAuth, async (req: Request, res: Response) => {
    const parsed = syncSavedSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }
    const listingIds = await repo.syncSavedListings(req.user!.id, parsed.data.listingIds);
    res.json({ listingIds });
  });

  app.post('/api/saved/:listingId', requireAuth, async (req: Request, res: Response) => {
    const ok = await repo.saveListing(req.user!.id, String(req.params.listingId));
    if (!ok) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    res.status(201).json({ saved: true, listingId: req.params.listingId });
  });

  app.delete('/api/saved/:listingId', requireAuth, async (req: Request, res: Response) => {
    const removed = await repo.unsaveListing(req.user!.id, String(req.params.listingId));
    res.json({ saved: false, removed, listingId: req.params.listingId });
  });

  // --- Visit Inquiries & Owner Inbox Routes ---

  app.post('/api/listings/:id/inquiries', mutationLimiter, requireAuth, async (req: Request, res: Response) => {
    const parsed = createInquirySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }
    const inquiry = await repo.createInquiry({
      listingId: String(req.params.id),
      tenantId: req.user!.id,
      preferredDate: parsed.data.preferred_date,
      message: parsed.data.message,
    });
    if (!inquiry) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    if (options.jobQueue && inquiry.owner_id) {
      void options.jobQueue
        .enqueueVisitNotification({
          userId: inquiry.owner_id,
          eventType: 'inquiry.created',
          recipient: inquiry.owner_id,
          subject: `New visit request for ${inquiry.listing_title ?? inquiry.listing_id}`,
          payload: {
            inquiryId: inquiry.id,
            listingId: inquiry.listing_id,
            preferredDate: inquiry.preferred_date,
            tenantName: inquiry.tenant_name ?? req.user!.name,
          },
        })
        .catch(() => {});
    }
    res.status(201).json(inquiry);
  });

  app.get('/api/inquiries', requireAuth, async (req: Request, res: Response) => {
    const inquiries = await repo.getUserInquiries(req.user!.id);
    res.json(inquiries);
  });

  app.patch('/api/inquiries/:id', requireAuth, async (req: Request, res: Response) => {
    const parsed = updateInquiryStatusSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json(formatZodError(parsed.error));
      return;
    }
    const result = await repo.updateInquiryStatus(
      String(req.params.id),
      { id: req.user!.id, role: req.user!.role },
      parsed.data.status,
      parsed.data.owner_note ?? null,
    );
    if (result.outcome === 'not_found') {
      res.status(404).json({ error: 'Inquiry not found' });
      return;
    }
    if (result.outcome === 'forbidden') {
      res.status(403).json({ error: result.message });
      return;
    }
    if (options.jobQueue) {
      void options.jobQueue
        .enqueueVisitNotification({
          userId: result.inquiry.tenant_id,
          eventType: `inquiry.${result.inquiry.status}`,
          recipient: result.inquiry.tenant_email ?? result.inquiry.tenant_id,
          subject: `Visit request ${result.inquiry.status}: ${result.inquiry.listing_title ?? result.inquiry.listing_id}`,
          payload: {
            inquiryId: result.inquiry.id,
            listingId: result.inquiry.listing_id,
            status: result.inquiry.status,
            ownerNote: result.inquiry.owner_note ?? null,
          },
        })
        .catch(() => {});
    }
    res.json(result.inquiry);
  });

  // --- Photo Uploads, Async Jobs & Notifications ---

  app.post(
    '/api/uploads',
    mutationLimiter,
    requireAuth,
    requireRole('owner', 'admin'),
    photoUpload.array('photos', 6),
    async (req: Request, res: Response) => {
      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0) {
        res.status(400).json({ error: 'Attach at least one JPEG, PNG, or WEBP photo under field "photos"' });
        return;
      }
      const mapped = await Promise.all(
        files.map(async (f) => {
          const url = `/uploads/${f.filename}`;
          await repo.recordUpload({
            userId: req.user!.id,
            filename: f.filename,
            url,
            mimetype: f.mimetype,
            sizeBytes: f.size,
          });
          return {
            filename: f.filename,
            mimetype: f.mimetype,
            size: f.size,
            url,
          };
        }),
      );
      res.status(201).json({ urls: mapped.map((m) => m.url), files: mapped });
    },
  );

  app.get('/api/notifications', requireAuth, async (req: Request, res: Response) => {
    const notifications = await repo.getUserNotifications(req.user!.id);
    res.json({ notifications });
  });

  app.post('/api/jobs/sweep', requireAuth, requireRole('admin'), async (_req: Request, res: Response) => {
    if (!options.jobQueue) {
      res.status(503).json({ error: 'Background job queue is not active' });
      return;
    }
    const jobId = await options.jobQueue.enqueueCatalogSweep();
    res.status(202).json({ accepted: true, jobId });
  });

  app.get('/api/jobs/:queue/:id', requireAuth, requireRole('owner', 'admin'), async (req: Request, res: Response) => {
    if (!options.jobQueue) {
      res.status(503).json({ error: 'Background job queue is not active' });
      return;
    }
    const job = await options.jobQueue.getJobStatus(String(req.params.queue), String(req.params.id));
    if (!job) {
      res.status(404).json({ error: 'Background job not found' });
      return;
    }
    res.json(job);
  });

  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: err.message, code: err.code, requestId: req.requestId });
      return;
    }
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
        requestId: req.requestId,
        ...(err.details ? { details: err.details } : {}),
      });
      return;
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message, code: 'INTERNAL_ERROR', requestId: req.requestId });
  });

  return app;
}
