import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_FILTERS,
  findLocality,
  matchesListing,
  sortListings,
  type CreateListingInput,
  type FilterCriteria,
  type Listing,
  type NagpurLocality,
  type PropertyType,
} from '@findmyflat/shared';
import { api } from './api';
import type { MapMode } from './mapStyle';
import { NagpurMap } from './components/NagpurMap';
import { SearchTopBar } from './components/SearchTopBar';
import { ListingDrawer } from './components/ListingDrawer';
import { MoreFiltersModal } from './components/MoreFiltersModal';
import { AddImportModal } from './components/AddImportModal';

const SAVED_STORAGE_KEY = 'findmyflat-nagpur-saved';
const MAP_MODE_STORAGE_KEY = 'findmyflat-nagpur-mapmode';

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
  return {
    ...DEFAULT_FILTERS,
    q: sp.get('q') ?? '',
    localityId: sp.get('locality') ?? '',
    types: typesRaw ? (typesRaw.split(',').filter(Boolean) as PropertyType[]) : [],
    bhk: bhkRaw ? bhkRaw.split(',').map(Number).filter(Number.isFinite) : [],
    minPrice: sp.get('min') ? Number(sp.get('min')) : null,
    maxPrice: sp.get('max') ? Number(sp.get('max')) : null,
  };
}

export function App() {
  const [allListings, setAllListings] = useState<Listing[]>([]);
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

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const loadListings = useCallback(async () => {
    try {
      setError(null);
      const res = await api.getListings();
      setAllListings(res.listings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Nagpur listings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadListings();
  }, [loadListings]);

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

  const focusedLocality = useMemo(
    () => (filters.localityId ? findLocality(filters.localityId) ?? null : null),
    [filters.localityId],
  );

  const { displayedListings, isFallbackResults } = useMemo(() => {
    const matched = allListings.filter((item) => matchesListing(item, filters, savedIds));
    if (matched.length > 0) {
      return { displayedListings: sortListings(matched, filters.sortBy), isFallbackResults: false };
    }
    if (allListings.length === 0) {
      return { displayedListings: [], isFallbackResults: false };
    }
    // Never leave the user on a "No listings match" dead-end: show nearest or closest Nagpur options
    const relaxedFilters: FilterCriteria = { ...filters, localityId: '', q: '' };
    let pool = allListings.filter((item) => matchesListing(item, relaxedFilters, savedIds));
    if (pool.length === 0) pool = [...allListings];

    if (focusedLocality) {
      const distSq = (l: Listing) => (l.lat - focusedLocality.lat) ** 2 + (l.lng - focusedLocality.lng) ** 2;
      pool = [...pool].sort((a, b) => distSq(a) - distSq(b));
    } else {
      pool = sortListings(pool, filters.sortBy);
    }
    return { displayedListings: pool, isFallbackResults: true };
  }, [allListings, filters, savedIds, focusedLocality]);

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

  const handleToggleSave = useCallback((id: string) => {
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleCreateListing = async (input: CreateListingInput) => {
    const created = await api.createListing(input);
    setAllListings((prev) => [created, ...prev]);
    setSelectedId(created.id);
    setDrawerOpen(true);
    setFlyTarget({ lat: created.lat, lng: created.lng, zoom: 16.4, ts: Date.now() });
    showToast(`Added "${created.title}" in ${created.locality_name}`);
  };

  const handleUpdateListing = async (id: string, patch: Partial<CreateListingInput>) => {
    const updated = await api.updateListing(id, patch);
    setAllListings((prev) => prev.map((item) => (item.id === id ? updated : item)));
    setSelectedId(updated.id);
    setFlyTarget({ lat: updated.lat, lng: updated.lng, zoom: 16.4, ts: Date.now() });
    showToast(`Updated "${updated.title}"`);
  };

  const handleImportListings = async (items: Record<string, unknown>[], clearSamples: boolean) => {
    const res = await api.importListings(items, { clearSamples });
    setAllListings(res.listings);
    setSelectedId(null);
    setDrawerOpen(true);
    showToast(`Imported ${res.added} Nagpur listing(s)`);
  };

  const handleDeleteListing = async (id: string) => {
    await api.deleteListing(id);
    setAllListings((prev) => prev.filter((item) => item.id !== id));
    if (selectedId === id) setSelectedId(null);
    showToast('Listing removed');
  };

  const handleClearSamples = async () => {
    const res = await api.clearSamples();
    setAllListings((prev) => prev.filter((item) => !item.is_sample));
    setSelectedId(null);
    showToast(`Cleared ${res.removed} sample entry(s)`);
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
        drawerOpen={drawerOpen}
        onToggleDrawer={() => setDrawerOpen((o) => !o)}
        onSelectLocality={handleSelectLocality}
        onSelectListing={(id) => handleSelectListing(id)}
        onOpenMoreFilters={() => setMoreFiltersOpen(true)}
        onOpenAddModal={() => {
          setEditingListing(null);
          setPickedCoords(null);
          setPickLocationMode(false);
          setAddModalOpen(true);
        }}
      />

      <ListingDrawer
        open={drawerOpen}
        listings={displayedListings}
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
        onExportListings={handleExportListings}
        onClearSamples={handleClearSamples}
        onOpenAddModal={() => {
          setEditingListing(null);
          setPickedCoords(null);
          setAddModalOpen(true);
        }}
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

      {loading && <div className="status-pill">Loading Nagpur map...</div>}
      {error && <div className="status-pill error">{error}</div>}
      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}
