import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_FILTERS,
  findHub,
  findLocality,
  haversineKm,
  matchesListing,
  sortListings,
  type CreateListingInput,
  type FilterCriteria,
  type InquiryStatus,
  type Listing,
  type LocalityAnalytics,
  type NagpurHub,
  type NagpurLocality,
  type PropertyType,
  type PublicUser,
  type UserRole,
  type VisitInquiry,
} from '@findmyflat/shared';
import { api, setAccessToken, setOnUnauthorized } from './api';
import type { MapMode } from './mapStyle';
import { NagpurMap } from './components/NagpurMap';
import { SearchTopBar } from './components/SearchTopBar';
import { ListingDrawer } from './components/ListingDrawer';
import { MoreFiltersModal } from './components/MoreFiltersModal';
import { AddImportModal } from './components/AddImportModal';
import { AuthModal } from './components/AuthModal';
import { InquiriesModal } from './components/InquiriesModal';

const SAVED_STORAGE_KEY = 'findmyflat-nagpur-saved';
const MAP_MODE_STORAGE_KEY = 'findmyflat-nagpur-mapmode';
const SESSION_HINT_KEY = 'findmyflat-has-session';

function setSessionHint(active: boolean) {
  try {
    if (active) localStorage.setItem(SESSION_HINT_KEY, '1');
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // ignore
  }
}

function hasSessionHint(): boolean {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function readSavedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function readMapMode(): MapMode {
  try {
    const raw = localStorage.getItem(MAP_MODE_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'satellite') return raw;
  } catch {
    // ignore
  }
  return 'light';
}

function readFiltersFromUrl(): FilterCriteria {
  const sp = new URLSearchParams(window.location.search);
  const typesRaw = sp.get('types');
  const bhkRaw = sp.get('bhk');
  const nearHub = sp.get('hub') ?? '';
  return {
    ...DEFAULT_FILTERS,
    q: sp.get('q') ?? '',
    localityId: sp.get('locality') ?? '',
    nearHub,
    maxKm: sp.get('km') ? Number(sp.get('km')) : nearHub ? 3 : null,
    types: typesRaw ? (typesRaw.split(',').filter(Boolean) as PropertyType[]) : [],
    bhk: bhkRaw ? bhkRaw.split(',').map(Number).filter(Number.isFinite) : [],
    minPrice: sp.get('min') ? Number(sp.get('min')) : null,
    maxPrice: sp.get('max') ? Number(sp.get('max')) : null,
    sortBy: nearHub ? 'distance_asc' : 'featured',
  };
}

export function App() {
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [analyticsList, setAnalyticsList] = useState<LocalityAnalytics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterCriteria>(() => readFiltersFromUrl());
  const [savedIds, setSavedIds] = useState<Set<string>>(() => readSavedIds());
  const [mapMode, setMapMode] = useState<MapMode>(() => readMapMode());

  const [drawerOpen, setDrawerOpen] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const p = new URLSearchParams(window.location.search).get('place');
    return p || null;
  });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom?: number; ts: number } | null>(null);

  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [pickLocationMode, setPickLocationMode] = useState(false);
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const [authInitialRole, setAuthInitialRole] = useState<Extract<UserRole, 'tenant' | 'owner'>>('tenant');
  const [inquiriesOpen, setInquiriesOpen] = useState(false);
  const [inquiries, setInquiries] = useState<{ sent: VisitInquiry[]; received: VisitInquiry[] }>({
    sent: [],
    received: [],
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadListingsAndAnalytics = useCallback(async () => {
    try {
      setError(null);
      const [listRes, analyticsRes] = await Promise.all([api.getListings(), api.getLocalityAnalytics()]);
      setAllListings(listRes.listings);
      setAnalyticsList(analyticsRes.localities);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Nagpur listings');
    } finally {
      setLoading(false);
    }
  }, []);

  const syncUserAccountData = useCallback(
    async (localSaved: Set<string>) => {
      try {
        const [synced, inq] = await Promise.all([
          localSaved.size > 0 ? api.syncSaved([...localSaved]) : api.getSaved(),
          api.getInquiries(),
        ]);
        setSavedIds(new Set(synced.listingIds));
        setInquiries(inq);
      } catch {
        // non-fatal sync error
      }
    },
    [],
  );

  useEffect(() => {
    setOnUnauthorized(() => {
      setSessionHint(false);
      setUser(null);
      setInquiries({ sent: [], received: [] });
    });

    void (async () => {
      if (hasSessionHint()) {
        try {
          const session = await api.refreshSession();
          setUser(session.user);
          await syncUserAccountData(readSavedIds());
        } catch {
          setSessionHint(false);
          setAccessToken(null);
        }
      }
      await loadListingsAndAnalytics();
    })();

    return () => setOnUnauthorized(null);
  }, [loadListingsAndAnalytics, syncUserAccountData]);

  useEffect(() => {
    document.documentElement.dataset.theme = mapMode === 'dark' || mapMode === 'satellite' ? 'dark' : 'light';
    try {
      localStorage.setItem(MAP_MODE_STORAGE_KEY, mapMode);
    } catch {
      // ignore
    }
  }, [mapMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify([...savedIds]));
    } catch {
      // ignore storage errors
    }
  }, [savedIds]);

  const analyticsByLocality = useMemo(() => {
    return new Map(analyticsList.map((a) => [a.locality_id, a]));
  }, [analyticsList]);

  const focusedLocality = useMemo(
    () => (filters.localityId ? findLocality(filters.localityId) ?? null : null),
    [filters.localityId],
  );

  const focusedHub = useMemo(
    () => (filters.nearHub ? findHub(filters.nearHub) ?? null : null),
    [filters.nearHub],
  );

  const { displayedListings, isFallbackResults } = useMemo(() => {
    const withDist = (items: Listing[]) =>
      focusedHub
        ? items.map((l) => ({
            ...l,
            distance_km: Number(haversineKm(focusedHub.lat, focusedHub.lng, l.lat, l.lng).toFixed(2)),
          }))
        : items;

    const matched = withDist(allListings.filter((item) => matchesListing(item, filters, savedIds)));
    if (matched.length > 0) {
      return { displayedListings: sortListings(matched, filters.sortBy), isFallbackResults: false };
    }
    if (allListings.length === 0) {
      return { displayedListings: [], isFallbackResults: false };
    }
    const relaxedFilters: FilterCriteria = { ...filters, localityId: '', nearHub: '', maxKm: null, q: '' };
    let pool = withDist(allListings.filter((item) => matchesListing(item, relaxedFilters, savedIds)));
    if (pool.length === 0) pool = withDist([...allListings]);

    const anchor = focusedHub ?? focusedLocality;
    if (anchor) {
      const distSq = (l: Listing) => (l.lat - anchor.lat) ** 2 + (l.lng - anchor.lng) ** 2;
      pool = [...pool].sort((a, b) => distSq(a) - distSq(b));
    } else {
      pool = sortListings(pool, filters.sortBy);
    }
    return { displayedListings: pool, isFallbackResults: true };
  }, [allListings, filters, savedIds, focusedLocality, focusedHub]);

  const sampleCount = useMemo(() => allListings.filter((l) => l.is_sample).length, [allListings]);

  const selectedListing = useMemo(
    () => allListings.find((l) => l.id === selectedId) ?? null,
    [allListings, selectedId],
  );

  useEffect(() => {
    const url = new URL(window.location.href);
    const setOrDel = (k: string, v: string | null) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
    setOrDel('place', selectedId);
    setOrDel('q', filters.q.trim() || null);
    setOrDel('locality', filters.localityId || null);
    setOrDel('hub', filters.nearHub || null);
    setOrDel('km', filters.nearHub && filters.maxKm ? String(filters.maxKm) : null);
    setOrDel('types', filters.types.length ? filters.types.join(',') : null);
    setOrDel('bhk', filters.bhk.length ? filters.bhk.join(',') : null);
    setOrDel('min', filters.minPrice != null ? String(filters.minPrice) : null);
    setOrDel('max', filters.maxPrice != null ? String(filters.maxPrice) : null);
    window.history.replaceState(null, '', url.toString());
  }, [selectedId, filters]);

  const handleSelectListing = useCallback(
    (id: string | null) => {
      setSelectedId(id);
      if (id) {
        setDrawerOpen(true);
        const found = allListings.find((l) => l.id === id);
        if (found) {
          setFlyTarget({ lat: found.lat, lng: found.lng, zoom: 16.4, ts: Date.now() });
        }
      }
    },
    [allListings],
  );

  const handleSelectLocality = useCallback((loc: NagpurLocality) => {
    setDrawerOpen(true);
    setSelectedId(null);
    setFlyTarget({ lat: loc.lat, lng: loc.lng, zoom: 14.0, ts: Date.now() });
  }, []);

  const handleSelectHub = useCallback((hub: NagpurHub) => {
    setDrawerOpen(true);
    setSelectedId(null);
    setFlyTarget({ lat: hub.lat, lng: hub.lng, zoom: 14.1, ts: Date.now() });
  }, []);

  const handleToggleSave = useCallback(
    (id: string) => {
      const wasSaved = savedIds.has(id);
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      if (user) {
        const op = wasSaved ? api.unsaveListing(id) : api.saveListing(id);
        void op.catch(() => {
          setSavedIds((prev) => {
            const reverted = new Set(prev);
            if (wasSaved) reverted.add(id);
            else reverted.delete(id);
            return reverted;
          });
          showToast('Unable to update saved flats right now');
        });
      }
    },
    [savedIds, user, showToast],
  );

  const openAuthPrompt = useCallback(
    (mode: 'login' | 'register' = 'login', role: Extract<UserRole, 'tenant' | 'owner'> = 'tenant') => {
      setAuthInitialMode(mode);
      setAuthInitialRole(role);
      setAuthModalOpen(true);
    },
    [],
  );

  const handleOpenAddListingFlow = useCallback(() => {
    if (!user) {
      showToast('Sign in as an Owner / Broker to post rentals');
      openAuthPrompt('register', 'owner');
      return;
    }
    if (user.role === 'tenant') {
      showToast('Listing creation requires an Owner or Admin account');
      openAuthPrompt('login', 'owner');
      return;
    }
    setEditingListing(null);
    setPickedCoords(null);
    setPickLocationMode(false);
    setAddModalOpen(true);
  }, [user, showToast, openAuthPrompt]);

  const handleRequestVisit = useCallback(
    async (listingId: string, preferredDate: string, message: string) => {
      const created = await api.createInquiry(listingId, { preferred_date: preferredDate, message });
      setInquiries((prev) => ({ ...prev, sent: [created, ...prev.sent] }));
      showToast('Visit request sent to owner');
    },
    [showToast],
  );

  const handleUpdateInquiryStatus = useCallback(
    async (id: string, status: Exclude<InquiryStatus, 'pending'>, note?: string) => {
      const updated = await api.updateInquiryStatus(id, status, note);
      setInquiries((prev) => ({
        sent: prev.sent.map((x) => (x.id === id ? updated : x)),
        received: prev.received.map((x) => (x.id === id ? updated : x)),
      }));
      showToast(`Visit request marked ${status}`);
    },
    [showToast],
  );

  const pendingInquiriesCount = useMemo(
    () =>
      inquiries.sent.filter((i) => i.status === 'pending').length +
      inquiries.received.filter((i) => i.status === 'pending').length,
    [inquiries],
  );

  const refreshAnalytics = useCallback(async () => {
    try {
      const analyticsRes = await api.getLocalityAnalytics();
      setAnalyticsList(analyticsRes.localities);
    } catch {
      // ignore non-fatal analytics refresh errors
    }
  }, []);

  const handleCreateListing = async (input: CreateListingInput) => {
    const created = await api.createListing(input);
    setAllListings((prev) => [created, ...prev]);
    setSelectedId(created.id);
    setDrawerOpen(true);
    setFlyTarget({ lat: created.lat, lng: created.lng, zoom: 16.4, ts: Date.now() });
    showToast(`Added "${created.title}" in ${created.locality_name}`);
    void refreshAnalytics();
  };

  const handleUpdateListing = async (id: string, patch: Partial<CreateListingInput>) => {
    const updated = await api.updateListing(id, patch);
    setAllListings((prev) => prev.map((item) => (item.id === id ? updated : item)));
    setSelectedId(updated.id);
    setFlyTarget({ lat: updated.lat, lng: updated.lng, zoom: 16.4, ts: Date.now() });
    showToast(`Updated "${updated.title}"`);
    void refreshAnalytics();
  };

  const handleImportListings = async (
    items: Record<string, unknown>[],
    clearSamples: boolean,
    useAsync = false,
  ) => {
    if (useAsync) {
      const queued = await api.importListingsAsync(items, { clearSamples });
      setSelectedId(null);
      setDrawerOpen(true);
      showToast(`Queued import job #${queued.jobId.slice(0, 8)}...`);
      void (async () => {
        for (let attempt = 0; attempt < 30; attempt++) {
          await new Promise((r) => window.setTimeout(r, 500));
          try {
            const job = await api.getJobStatus(queued.queue, queued.jobId);
            if (job.state === 'completed') {
              await loadListingsAndAnalytics();
              showToast(`Background import complete (${items.length} listing(s))`);
              return;
            }
            if (job.state === 'failed') {
              showToast('Background import job failed');
              return;
            }
          } catch {
            return;
          }
        }
      })();
      return;
    }

    const res = await api.importListings(items, { clearSamples });
    setAllListings(res.listings);
    setSelectedId(null);
    setDrawerOpen(true);
    showToast(`Imported ${res.added} Nagpur listing(s)`);
    void refreshAnalytics();
  };

  const handleDeleteListing = async (id: string) => {
    await api.deleteListing(id);
    setAllListings((prev) => prev.filter((item) => item.id !== id));
    if (selectedId === id) setSelectedId(null);
    showToast('Listing removed');
    void refreshAnalytics();
  };

  const handleClearSamples = async () => {
    const res = await api.clearSamples();
    setAllListings((prev) => prev.filter((item) => !item.is_sample));
    setSelectedId(null);
    showToast(`Cleared ${res.removed} sample entry(s)`);
    void refreshAnalytics();
  };

  const handleShareListing = async (listing: Listing) => {
    const url = new URL(window.location.href);
    url.searchParams.set('place', listing.id);
    try {
      await navigator.clipboard.writeText(url.toString());
      showToast('Listing link copied to clipboard');
    } catch {
      showToast(`Share URL: ${url.toString()}`);
    }
  };

  const handleExportListings = () => {
    const payload = JSON.stringify({ city: 'Nagpur', count: displayedListings.length, listings: displayedListings }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nagpur-listings.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${displayedListings.length} listing(s)`);
  };

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  return (
    <div className="app-root">
      <NagpurMap
        listings={displayedListings}
        focusedLocality={focusedLocality}
        focusedHub={focusedHub}
        selectedId={selectedId}
        hoveredId={hoveredId}
        mapMode={mapMode}
        onMapModeChange={setMapMode}
        onSelectListing={handleSelectListing}
        onHoverListing={setHoveredId}
        flyTarget={flyTarget}
        pickLocationMode={pickLocationMode}
        onPickLocation={(coords) => {
          setPickedCoords(coords);
          setPickLocationMode(false);
          setAddModalOpen(true);
          showToast(`Pinned at ${coords.lat}, ${coords.lng}`);
        }}
        drawerOpen={drawerOpen}
      />

      <SearchTopBar
        filters={filters}
        onChange={setFilters}
        listings={allListings}
        user={user}
        pendingInquiriesCount={pendingInquiriesCount}
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((o) => !o)}
        onSelectLocality={handleSelectLocality}
        onSelectHub={handleSelectHub}
        onSelectListing={(id) => handleSelectListing(id)}
        onOpenMoreFilters={() => setMoreFiltersOpen(true)}
        onOpenAddModal={handleOpenAddListingFlow}
        onOpenAuth={() => openAuthPrompt('login', 'tenant')}
        onOpenInquiries={() => setInquiriesOpen(true)}
      />

      <ListingDrawer
        open={drawerOpen}
        user={user}
        listings={displayedListings}
        analyticsByLocality={analyticsByLocality}
        isFallbackResults={isFallbackResults}
        sampleCount={sampleCount}
        selectedListing={selectedListing}
        hoveredId={hoveredId}
        savedIds={savedIds}
        filters={filters}
        onChangeFilters={setFilters}
        onResetFilters={handleResetFilters}
        onSelectListing={handleSelectListing}
        onSelectLocality={handleSelectLocality}
        onHoverListing={setHoveredId}
        onToggleSave={handleToggleSave}
        onEditListing={(listing) => {
          setEditingListing(listing);
          setPickedCoords(null);
          setPickLocationMode(false);
          setAddModalOpen(true);
        }}
        onDeleteListing={handleDeleteListing}
        onShareListing={handleShareListing}
        onRequestVisit={handleRequestVisit}
        onRequireAuth={() => openAuthPrompt('login', 'tenant')}
        onExportListings={handleExportListings}
        onClearSamples={handleClearSamples}
        onOpenAddModal={handleOpenAddListingFlow}
      />

      <MoreFiltersModal
        open={moreFiltersOpen}
        filters={filters}
        savedCount={savedIds.size}
        onChange={setFilters}
        onReset={handleResetFilters}
        onClose={() => setMoreFiltersOpen(false)}
      />

      <AddImportModal
        open={addModalOpen}
        editingListing={editingListing}
        pickedCoords={pickedCoords}
        onStartPickOnMap={() => {
          setAddModalOpen(false);
          setPickLocationMode(true);
        }}
        onClose={() => {
          setAddModalOpen(false);
          setEditingListing(null);
        }}
        onCreate={handleCreateListing}
        onUpdate={handleUpdateListing}
        onImport={handleImportListings}
      />

      <AuthModal
        open={authModalOpen}
        user={user}
        initialMode={authInitialMode}
        initialRole={authInitialRole}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={async (authenticatedUser) => {
          setSessionHint(true);
          setUser(authenticatedUser);
          await syncUserAccountData(savedIds);
          await loadListingsAndAnalytics();
          showToast(`Signed in as ${authenticatedUser.name}`);
        }}
        onLogout={async () => {
          setSessionHint(false);
          await api.logout();
          setUser(null);
          setInquiries({ sent: [], received: [] });
          await loadListingsAndAnalytics();
          showToast('Signed out');
        }}
      />

      <InquiriesModal
        open={inquiriesOpen}
        sent={inquiries.sent}
        received={inquiries.received}
        onClose={() => setInquiriesOpen(false)}
        onSelectListing={(id) => handleSelectListing(id)}
        onUpdateStatus={handleUpdateInquiryStatus}
      />

      {loading && <div className="status-pill">Loading Nagpur map...</div>}
      {error && <div className="status-pill error">{error}</div>}
      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}
