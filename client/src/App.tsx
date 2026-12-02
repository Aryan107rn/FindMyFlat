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
} from '@findmyflat/shared';
import { api } from './api';
import type { MapMode } from './mapStyle';
import { NagpurMap } from './components/NagpurMap';
import { SearchTopBar } from './components/SearchTopBar';
import { ListingDrawer } from './components/ListingDrawer';
import { MoreFiltersModal } from './components/MoreFiltersModal';
import { AddImportModal } from './components/AddImportModal';

const SAVED_STORAGE_KEY = 'findmyflat-nagpur-saved';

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

export function App() {
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterCriteria>(DEFAULT_FILTERS);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => readSavedIds());
  const [mapMode, setMapMode] = useState<MapMode>('light');

  const [drawerOpen, setDrawerOpen] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const p = new URLSearchParams(window.location.search).get('place');
    return p || null;
  });
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [flyTarget, setFlyTarget] = useState<{ lat: number; lng: number; zoom?: number; ts: number } | null>(null);

  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const [addModalOpen, setAddModalOpen] = useState(false);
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
  }, [mapMode]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify([...savedIds]));
    } catch {
      // ignore storage errors
    }
  }, [savedIds]);

  const filteredListings = useMemo(() => {
    const matched = allListings.filter((item) => matchesListing(item, filters, savedIds));
    return sortListings(matched, filters.sortBy);
  }, [allListings, filters, savedIds]);

  const sampleCount = useMemo(() => allListings.filter((l) => l.is_sample).length, [allListings]);

  const selectedListing = useMemo(
    () => allListings.find((l) => l.id === selectedId) ?? null,
    [allListings, selectedId],
  );

  const focusedLocality = useMemo(
    () => (filters.localityId ? findLocality(filters.localityId) ?? null : null),
    [filters.localityId],
  );

  useEffect(() => {
    const url = new URL(window.location.href);
    if (selectedId) url.searchParams.set('place', selectedId);
    else url.searchParams.delete('place');
    window.history.replaceState(null, '', url.toString());
  }, [selectedId]);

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

  const handleResetFilters = () => {
    setFilters(DEFAULT_FILTERS);
  };

  return (
    <div className="app-root">
      <NagpurMap
        listings={filteredListings}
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
          setPickLocationMode(false);
          setAddModalOpen(true);
        }}
      />

      <ListingDrawer
        open={drawerOpen}
        listings={filteredListings}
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
        onDeleteListing={handleDeleteListing}
        onShareListing={handleShareListing}
        onClearSamples={handleClearSamples}
        onOpenAddModal={() => setAddModalOpen(true)}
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
        pickedCoords={pickedCoords}
        onStartPickOnMap={() => {
          setAddModalOpen(false);
          setPickLocationMode(true);
        }}
        onClose={() => setAddModalOpen(false)}
        onCreate={handleCreateListing}
        onImport={handleImportListings}
      />

      {loading && <div className="status-pill">Loading Nagpur map...</div>}
      {error && <div className="status-pill error">{error}</div>}
      {toast && <div className="toast-pill">{toast}</div>}
    </div>
  );
}
