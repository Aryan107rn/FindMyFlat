import type { CreateListingInput, Listing, ListingsResponse } from '@findmyflat/shared';

const BASE = '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getListings: () => request<ListingsResponse>('/listings'),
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
  clearSamples: () =>
    request<{ removed: number; total: number }>('/listings/samples', { method: 'DELETE' }),
};
