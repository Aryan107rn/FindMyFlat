import type {
  AuthSessionResponse,
  BackgroundJobStatus,
  CreateListingInput,
  InquiryStatus,
  Listing,
  ListingClustersResponse,
  ListingsResponse,
  LocalityAnalytics,
  NagpurHub,
  NotificationRecord,
  PublicUser,
  SearchSuggestionsResponse,
  UploadResponse,
  UserRole,
  VisitInquiry,
} from '@findmyflat/shared';

const BASE = '/api';

let accessToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

async function rawFetch(path: string, init?: RequestInit): Promise<Response> {
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };
  if (accessToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return fetch(`${BASE}${path}`, {
    credentials: 'include',
    ...init,
    headers,
  });
}

async function tryRefreshToken(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      accessToken = null;
      return false;
    }
    const data = (await res.json()) as AuthSessionResponse;
    accessToken = data.accessToken;
    return true;
  } catch {
    accessToken = null;
    return false;
  }
}

async function request<T>(path: string, init?: RequestInit, allowRefresh = true): Promise<T> {
  let res = await rawFetch(path, init);
  if (
    res.status === 401 &&
    allowRefresh &&
    accessToken !== null &&
    !path.startsWith('/auth/login') &&
    !path.startsWith('/auth/register') &&
    !path.startsWith('/auth/refresh')
  ) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      res = await rawFetch(path, init);
    } else {
      onUnauthorizedHandler?.();
    }
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  // Auth
  register: async (input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role: Extract<UserRole, 'tenant' | 'owner'>;
  }) => {
    const res = await request<AuthSessionResponse>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(input) },
      false,
    );
    accessToken = res.accessToken;
    return res;
  },
  login: async (input: { email: string; password: string }) => {
    const res = await request<AuthSessionResponse>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify(input) },
      false,
    );
    accessToken = res.accessToken;
    return res;
  },
  refreshSession: async () => {
    const res = await request<AuthSessionResponse>('/auth/refresh', { method: 'POST' }, false);
    accessToken = res.accessToken;
    return res;
  },
  logout: async () => {
    try {
      await request<{ ok: boolean }>('/auth/logout', { method: 'POST' }, false);
    } finally {
      accessToken = null;
    }
  },
  me: () => request<{ user: PublicUser }>('/auth/me'),

  // Catalog & spatial search
  getListings: (query?: Record<string, string | number | boolean | null | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(query ?? {})) {
      if (v != null && v !== '') sp.set(k, String(v));
    }
    const qs = sp.toString();
    return request<ListingsResponse>(`/listings${qs ? `?${qs}` : ''}`);
  },
  getClusters: (query?: Record<string, string | number | boolean | null | undefined>) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(query ?? {})) {
      if (v != null && v !== '') sp.set(k, String(v));
    }
    const qs = sp.toString();
    return request<ListingClustersResponse>(`/listings/clusters${qs ? `?${qs}` : ''}`);
  },
  getHubs: () => request<{ city: string; hubs: NagpurHub[] }>('/hubs'),
  getLocalityAnalytics: () =>
    request<{ city: string; totalLocalities: number; localities: LocalityAnalytics[] }>('/analytics/localities'),
  suggest: (q: string, limit = 6) =>
    request<SearchSuggestionsResponse>(`/search/suggest?q=${encodeURIComponent(q)}&limit=${limit}`),

  // Owner / Admin listing mutations
  createListing: (input: CreateListingInput) =>
    request<Listing>('/listings', { method: 'POST', body: JSON.stringify(input) }),
  updateListing: (id: string, patch: Partial<CreateListingInput>) =>
    request<Listing>(`/listings/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(patch) }),
  deleteListing: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/listings/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  importListings: (listings: Record<string, unknown>[], options: { replaceAll?: boolean; clearSamples?: boolean }) =>
    request<{ added: number; total: number; listings: Listing[] }>('/listings/import', {
      method: 'POST',
      body: JSON.stringify({ listings, ...options }),
    }),
  importListingsAsync: (
    listings: Record<string, unknown>[],
    options: { replaceAll?: boolean; clearSamples?: boolean },
  ) =>
    request<{ accepted: boolean; jobId: string; queue: string; statusUrl: string }>('/listings/import?async=true', {
      method: 'POST',
      body: JSON.stringify({ listings, ...options, async: true }),
    }),
  getJobStatus: (queue: string, jobId: string) =>
    request<BackgroundJobStatus>(`/jobs/${encodeURIComponent(queue)}/${encodeURIComponent(jobId)}`),
  uploadPhotos: (files: File[]) => {
    const form = new FormData();
    for (const file of files) {
      form.append('photos', file);
    }
    return request<UploadResponse>('/uploads', { method: 'POST', body: form });
  },
  getNotifications: () => request<{ notifications: NotificationRecord[] }>('/notifications'),
  clearSamples: () =>
    request<{ removed: number; total: number }>('/listings/samples', { method: 'DELETE' }),

  // Saved wishlist
  getSaved: () => request<{ listingIds: string[]; listings: Listing[] }>('/saved'),
  syncSaved: (listingIds: string[]) =>
    request<{ listingIds: string[] }>('/saved/sync', {
      method: 'POST',
      body: JSON.stringify({ listingIds }),
    }),
  saveListing: (listingId: string) =>
    request<{ saved: boolean; listingId: string }>(`/saved/${encodeURIComponent(listingId)}`, { method: 'POST' }),
  unsaveListing: (listingId: string) =>
    request<{ saved: boolean; removed: boolean; listingId: string }>(`/saved/${encodeURIComponent(listingId)}`, {
      method: 'DELETE',
    }),

  // Visit inquiries
  createInquiry: (listingId: string, input: { preferred_date: string; message: string }) =>
    request<VisitInquiry>(`/listings/${encodeURIComponent(listingId)}/inquiries`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  getInquiries: () => request<{ sent: VisitInquiry[]; received: VisitInquiry[] }>('/inquiries'),
  updateInquiryStatus: (
    inquiryId: string,
    status: Exclude<InquiryStatus, 'pending'>,
    owner_note?: string | null,
  ) =>
    request<VisitInquiry>(`/inquiries/${encodeURIComponent(inquiryId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, owner_note }),
    }),
};
