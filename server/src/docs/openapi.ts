export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'FindMyFlat Nagpur API',
    version: '3.0.0',
    description:
      'Geospatial Nagpur rental & flat discovery API powered by PostgreSQL 18 (cube + earthdistance + pg_trgm + tsvector), JWT/HTTP-only refresh rotation, RBAC ownership, Redis/memory caching, and grid clustering.',
  },
  servers: [{ url: '/', description: 'Current server' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          error: { type: 'string' },
          code: { type: 'string' },
          requestId: { type: 'string' },
          issues: {
            type: 'array',
            items: {
              type: 'object',
              properties: { path: { type: 'string' }, message: { type: 'string' } },
            },
          },
        },
      },
    },
  },
  paths: {
    '/api/health': {
      get: {
        tags: ['System'],
        summary: 'Health check, PostgreSQL stats & cache metrics',
        responses: { '200': { description: 'Service status' } },
      },
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a tenant or owner account',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'email', 'password'],
                properties: {
                  name: { type: 'string' },
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8 },
                  phone: { type: 'string' },
                  role: { type: 'string', enum: ['tenant', 'owner'] },
                },
              },
            },
          },
        },
        responses: {
          '201': { description: 'User created with accessToken and HTTP-only refresh cookie' },
          '400': { description: 'Zod validation error' },
          '409': { description: 'Duplicate email' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login with email and password',
        responses: { '200': { description: 'Access token + refresh cookie' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/api/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate HTTP-only refresh token and issue fresh JWT',
        responses: { '200': { description: 'Rotated access token' }, '401': { description: 'Invalid/reused refresh cookie' } },
      },
    },
    '/api/auth/logout': {
      post: { tags: ['Auth'], summary: 'Revoke refresh cookie and logout', responses: { '200': { description: 'Logged out' } } },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'],
        security: [{ bearerAuth: [] }],
        summary: 'Get authenticated user profile',
        responses: { '200': { description: 'Authenticated user' }, '401': { description: 'Unauthorized' } },
      },
    },
    '/api/listings': {
      get: {
        tags: ['Listings'],
        summary: 'Spatial, full-text, typo-tolerant & paginated Nagpur listings query',
        parameters: [
          { name: 'bbox', in: 'query', schema: { type: 'string' }, description: 'west,south,east,north' },
          { name: 'nearHub', in: 'query', schema: { type: 'string' } },
          { name: 'maxKm', in: 'query', schema: { type: 'number' } },
          { name: 'near', in: 'query', schema: { type: 'string' }, description: 'lat,lng' },
          { name: 'radiusKm', in: 'query', schema: { type: 'number' } },
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'cursor', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: { '200': { description: 'Paginated listings' } },
      },
      post: {
        tags: ['Listings'],
        security: [{ bearerAuth: [] }],
        summary: 'Create a Nagpur listing (owner/admin only)',
        responses: { '201': { description: 'Listing created' }, '401': { description: 'Unauthorized' }, '403': { description: 'Forbidden' } },
      },
    },
    '/api/listings/clusters': {
      get: {
        tags: ['Listings'],
        summary: 'Server-side PostgreSQL geospatial grid clusters by viewport & zoom',
        parameters: [
          { name: 'bbox', in: 'query', schema: { type: 'string' }, description: 'west,south,east,north' },
          { name: 'zoom', in: 'query', schema: { type: 'number', default: 12 } },
        ],
        responses: { '200': { description: 'Clustered spatial buckets' } },
      },
    },
    '/api/listings/{id}': {
      get: {
        tags: ['Listings'],
        summary: 'Get a single listing (owner phone masked unless authenticated)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Listing' }, '404': { description: 'Not found' } },
      },
      put: {
        tags: ['Listings'],
        security: [{ bearerAuth: [] }],
        summary: 'Update an owned listing (owner or admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Updated listing' }, '403': { description: 'Not listing owner' } },
      },
      delete: {
        tags: ['Listings'],
        security: [{ bearerAuth: [] }],
        summary: 'Delete an owned listing (owner or admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted' }, '403': { description: 'Not listing owner' } },
      },
    },
    '/api/analytics/localities': {
      get: {
        tags: ['Analytics'],
        summary: 'Cached PostgreSQL locality rent statistics (PERCENTILE_CONT median, min, avg, max)',
        responses: { '200': { description: 'Locality analytics list' } },
      },
    },
    '/api/search/suggest': {
      get: {
        tags: ['Search'],
        summary: 'Fuzzy suggestions across localities, Nagpur hubs & listings',
        parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }],
        responses: { '200': { description: 'Suggestions' } },
      },
    },
    '/api/hubs': {
      get: { tags: ['Reference'], summary: 'Nagpur Metro, campus & IT hubs', responses: { '200': { description: 'Hubs list' } } },
    },
    '/api/saved': {
      get: { tags: ['Saved'], security: [{ bearerAuth: [] }], summary: 'Get saved listings for current user', responses: { '200': { description: 'Saved list' } } },
    },
    '/api/saved/{listingId}': {
      post: {
        tags: ['Saved'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'listingId', in: 'path', required: true, schema: { type: 'string' } }],
        summary: 'Save a listing',
        responses: { '201': { description: 'Saved' } },
      },
      delete: {
        tags: ['Saved'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'listingId', in: 'path', required: true, schema: { type: 'string' } }],
        summary: 'Unsave a listing',
        responses: { '200': { description: 'Removed' } },
      },
    },
    '/api/listings/{id}/inquiries': {
      post: {
        tags: ['Inquiries'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        summary: 'Send a property visit inquiry to the listing owner',
        responses: { '201': { description: 'Inquiry created' } },
      },
    },
    '/api/inquiries': {
      get: {
        tags: ['Inquiries'],
        security: [{ bearerAuth: [] }],
        summary: 'Get sent and received visit inquiries',
        responses: { '200': { description: 'Inquiries inbox' } },
      },
    },
    '/api/inquiries/{id}': {
      patch: {
        tags: ['Inquiries'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        summary: 'Accept, decline (owner/admin), or cancel (tenant/admin) a visit inquiry',
        responses: { '200': { description: 'Updated inquiry' }, '403': { description: 'Forbidden' } },
      },
    },
    '/api/listings/import': {
      post: {
        tags: ['Listings', 'Jobs'],
        security: [{ bearerAuth: [] }],
        parameters: [
          {
            name: 'async',
            in: 'query',
            schema: { type: 'boolean' },
            description: 'Enqueue bulk import onto pg-boss background queue (returns 202 + jobId)',
          },
        ],
        summary: 'Bulk import Nagpur listings synchronously (201) or asynchronously via pg-boss (202)',
        responses: { '201': { description: 'Imported immediately' }, '202': { description: 'Queued in pg-boss' } },
      },
    },
    '/api/uploads': {
      post: {
        tags: ['Uploads'],
        security: [{ bearerAuth: [] }],
        summary: 'Upload up to 6 listing photos (JPEG, PNG, WEBP, max 5MB each)',
        responses: { '201': { description: 'Uploaded image URLs under /uploads/*' }, '400': { description: 'Invalid file' } },
      },
    },
    '/api/jobs/{queue}/{id}': {
      get: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: 'queue', in: 'path', required: true, schema: { type: 'string' } },
          { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
        ],
        summary: 'Inspect pg-boss background job status and output',
        responses: { '200': { description: 'Job state & output' }, '404': { description: 'Job not found' } },
      },
    },
    '/api/jobs/sweep': {
      post: {
        tags: ['Jobs'],
        security: [{ bearerAuth: [] }],
        summary: 'Trigger catalog health sweep & analytics cache warm job (admin only)',
        responses: { '202': { description: 'Sweep job enqueued' } },
      },
    },
    '/api/notifications': {
      get: {
        tags: ['Notifications'],
        security: [{ bearerAuth: [] }],
        summary: 'Get asynchronous visit notification delivery log for current user',
        responses: { '200': { description: 'Notifications list' } },
      },
    },
  },
} as const;
