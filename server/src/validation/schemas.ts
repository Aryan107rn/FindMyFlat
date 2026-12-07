import { z } from 'zod';

const PROPERTY_TYPES = ['flat', 'room', 'pg', 'independent_house', 'studio_1rk'] as const;
const LISTING_MODES = ['rent', 'buy'] as const;
const FURNISHING_TYPES = ['unfurnished', 'semi-furnished', 'furnished', 'basic'] as const;
const SORT_ORDERS = ['featured', 'price_asc', 'price_desc', 'newest', 'area_desc', 'distance_asc'] as const;

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').max(160).transform((v) => v.toLowerCase()),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{7,20}$/, 'Invalid phone number format')
    .optional()
    .or(z.literal(''))
    .transform((v) => (v ? v : null)),
  role: z.enum(['tenant', 'owner']).default('tenant'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

const optionalFiniteNumber = z
  .union([z.number(), z.string()])
  .optional()
  .nullable()
  .transform((val, ctx) => {
    if (val === undefined || val === null || val === '') return null;
    const n = Number(val);
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Expected a valid number' });
      return z.NEVER;
    }
    return n;
  });

export const listingCreateSchema = z
  .object({
    id: z.string().trim().min(1).max(80).optional(),
    title: z.string().trim().min(2, 'Title is required').max(160),
    type: z.enum(PROPERTY_TYPES).optional().default('flat'),
    mode: z.enum(LISTING_MODES).optional().default('rent'),
    bhk: z.number().int().min(1).max(10).nullable().optional(),
    rent: z.coerce.number().finite().min(0, 'Rent must be non-negative').max(500_000_000),
    deposit: z.coerce.number().finite().min(0).nullable().optional(),
    area_sqft: z.coerce.number().finite().positive().nullable().optional(),
    furnishing: z.enum(FURNISHING_TYPES).optional(),
    locality_id: z.string().trim().optional(),
    locality_name: z.string().trim().optional(),
    address: z.string().trim().max(300).optional(),
    lat: z.coerce.number().finite().min(-90).max(90).nullable().optional(),
    lng: z.coerce.number().finite().min(-180).max(180).nullable().optional(),
    available_for: z.array(z.string()).optional(),
    amenities: z.array(z.string()).optional(),
    description: z.string().max(2000).optional(),
  })
  .passthrough();

export const listingUpdateSchema = listingCreateSchema.partial();

export const listingImportSchema = z.union([
  z.array(listingCreateSchema).min(1, 'Provide at least one listing').max(1000),
  z.object({
    listings: z.array(listingCreateSchema).min(1, 'Provide at least one listing').max(1000),
    replaceAll: z.boolean().optional(),
    clearSamples: z.boolean().optional(),
    clearPlaceholders: z.boolean().optional(),
    async: z.boolean().optional(),
  }),
]);

export const listingsQuerySchema = z
  .object({
    q: z.string().optional(),
    type: z.string().optional(),
    mode: z.enum(['all', 'rent', 'buy']).optional(),
    bhk: z.string().optional(),
    availableFor: z.string().optional(),
    furnishing: z.string().optional(),
    tier: z.string().optional(),
    minPrice: optionalFiniteNumber,
    maxPrice: optionalFiniteNumber,
    minSqft: optionalFiniteNumber,
    maxSqft: optionalFiniteNumber,
    localityId: z.string().optional(),
    amenities: z.string().optional(),
    verifiedOnly: z.string().optional(),
    bbox: z.string().optional(),
    nearHub: z.string().optional(),
    maxKm: optionalFiniteNumber,
    near: z.string().optional(),
    radiusKm: optionalFiniteNumber,
    sortBy: z.enum(SORT_ORDERS).optional(),
    cursor: z.string().optional(),
    limit: optionalFiniteNumber,
  })
  .passthrough();

export const createInquirySchema = z.object({
  preferred_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Preferred date must be YYYY-MM-DD'),
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(1000),
});

export const updateInquiryStatusSchema = z.object({
  status: z.enum(['accepted', 'declined', 'cancelled']),
  owner_note: z.string().trim().max(500).optional().nullable(),
});

export const syncSavedSchema = z.object({
  listingIds: z.array(z.string().trim().min(1)).max(200),
});

export const clustersQuerySchema = listingsQuerySchema.extend({
  zoom: z.coerce.number().finite().min(1).max(22).optional().default(12),
});

export function formatZodError(err: z.ZodError): { error: string; issues: Array<{ path: string; message: string }> } {
  const issues = err.issues.map((i) => ({
    path: i.path.join('.') || 'body',
    message: i.message,
  }));
  const first = issues[0];
  return {
    error: first ? `${first.path}: ${first.message}` : 'Validation failed',
    issues,
  };
}
