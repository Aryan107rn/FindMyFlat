import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_FILTERS,
  matchesListing,
  NAGPUR_CITY,
  sortListings,
  type FilterCriteria,
  type ListingMode,
  type PropertyType,
  type SortOrder,
} from '@findmyflat/shared';
import { ListingStore } from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp(store = new ListingStore()) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'FindMyFlat', city: NAGPUR_CITY.id, localityCount: NAGPUR_CITY.localities.length });
  });

  app.get('/api/city', (_req: Request, res: Response) => {
    res.json(NAGPUR_CITY);
  });

  app.get('/api/dataset', async (_req: Request, res: Response) => {
    const listings = await store.getAll();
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
      listings,
    });
  });

  app.get('/api/listings', async (req: Request, res: Response) => {
    const all = await store.getAll();
    const q = req.query;

    const hasQueryFilters =
      Boolean(q.q) ||
      Boolean(q.type) ||
      Boolean(q.mode) ||
      Boolean(q.bhk) ||
      Boolean(q.minPrice) ||
      Boolean(q.maxPrice) ||
      Boolean(q.localityId) ||
      Boolean(q.sortBy);

    let listings = all;
    if (hasQueryFilters) {
      const filters: FilterCriteria = {
        ...DEFAULT_FILTERS,
        q: typeof q.q === 'string' ? q.q : '',
        types: typeof q.type === 'string' ? (q.type.split(',').filter(Boolean) as PropertyType[]) : [],
        mode: q.mode === 'buy' || q.mode === 'rent' ? (q.mode as ListingMode) : 'all',
        bhk: typeof q.bhk === 'string' ? q.bhk.split(',').map(Number).filter(Number.isFinite) : [],
        minPrice: q.minPrice != null && q.minPrice !== '' ? Number(q.minPrice) : null,
        maxPrice: q.maxPrice != null && q.maxPrice !== '' ? Number(q.maxPrice) : null,
        localityId: typeof q.localityId === 'string' ? q.localityId : '',
        sortBy: (typeof q.sortBy === 'string' ? q.sortBy : 'featured') as SortOrder,
      };
      listings = sortListings(
        all.filter((item) => matchesListing(item, filters)),
        filters.sortBy,
      );
    }

    res.json({
      city: NAGPUR_CITY,
      listings,
      total: listings.length,
      sampleCount: all.filter((l) => l.is_sample).length,
    });
  });

  app.get('/api/listings/:id', async (req: Request, res: Response) => {
    const item = await store.getById(String(req.params.id));
    if (!item) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    res.json(item);
  });

  app.post('/api/listings', async (req: Request, res: Response) => {
    try {
      const created = await store.create((req.body ?? {}) as Record<string, unknown>);
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid listing payload' });
    }
  });

  app.post('/api/listings/import', async (req: Request, res: Response) => {
    try {
      const body = req.body;
      const items = Array.isArray(body) ? body : Array.isArray(body?.listings) ? body.listings : null;
      if (!items) {
        res.status(400).json({ error: 'Expected an array of listings or { listings: [...] }' });
        return;
      }
      const replaceAll = Boolean(!Array.isArray(body) && body?.replaceAll);
      const clearSamples = Boolean(
        Array.isArray(body) || (body?.clearSamples !== false && body?.clearPlaceholders !== false),
      );
      const result = await store.importBatch(items as Record<string, unknown>[], { replaceAll, clearSamples });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid import payload' });
    }
  });

  app.put('/api/listings/:id', async (req: Request, res: Response) => {
    try {
      const updated = await store.update(String(req.params.id), (req.body ?? {}) as Record<string, unknown>);
      if (!updated) {
        res.status(404).json({ error: 'Listing not found' });
        return;
      }
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid update payload' });
    }
  });

  app.delete('/api/listings/samples', async (_req: Request, res: Response) => {
    const result = await store.clearSamples();
    res.json(result);
  });

  app.delete('/api/listings/:id', async (req: Request, res: Response) => {
    const ok = await store.delete(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    res.json({ deleted: true, id: req.params.id });
  });

  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error';
    res.status(500).json({ error: message });
  });

  return app;
}
