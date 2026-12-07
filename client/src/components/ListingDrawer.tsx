import { useMemo, useState } from 'react';
import {
  countActiveFilters,
  findHub,
  findLocality,
  formatINR,
  FURNISHING_LABELS,
  NAGPUR_LOCALITIES,
  NAGPUR_META,
  PROPERTY_TYPE_LABELS,
  TIER_LABELS,
  type FilterCriteria,
  type Listing,
  type LocalityAnalytics,
  type LocalityTier,
  type NagpurLocality,
  type PublicUser,
  type SortOrder,
} from '@findmyflat/shared';
import {
  BadgeCheck,
  BedDouble,
  Bookmark,
  Building2,
  ChevronUp,
  Download,
  Home,
  MapPin,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { PlaceDetailSheet } from './PlaceDetailSheet';

interface ListingDrawerProps {
  open: boolean;
  user: PublicUser | null;
  listings: Listing[];
  analyticsByLocality: ReadonlyMap<string, LocalityAnalytics>;
  isFallbackResults: boolean;
  sampleCount: number;
  selectedListing: Listing | null;
  hoveredId: string | null;
  savedIds: ReadonlySet<string>;
  filters: FilterCriteria;
  onChangeFilters: (next: FilterCriteria) => void;
  onResetFilters: () => void;
  onSelectListing: (id: string | null) => void;
  onSelectLocality: (loc: NagpurLocality) => void;
  onHoverListing: (id: string | null) => void;
  onToggleSave: (id: string) => void;
  onEditListing: (listing: Listing) => void;
  onDeleteListing: (id: string) => void;
  onShareListing: (listing: Listing) => void;
  onRequestVisit: (listingId: string, preferredDate: string, message: string) => Promise<void>;
  onRequireAuth: () => void;
  onExportListings: () => void;
  onClearSamples: () => void;
  onOpenAddModal: () => void;
}

export function ListingDrawer({
  open,
  user,
  listings,
  analyticsByLocality,
  isFallbackResults,
  sampleCount,
  selectedListing,
  hoveredId,
  savedIds,
  filters,
  onChangeFilters,
  onResetFilters,
  onSelectListing,
  onSelectLocality,
  onHoverListing,
  onToggleSave,
  onEditListing,
  onDeleteListing,
  onShareListing,
  onRequestVisit,
  onRequireAuth,
  onExportListings,
  onClearSamples,
  onOpenAddModal,
}: ListingDrawerProps) {
  const [drawerTab, setDrawerTab] = useState<'listings' | 'areas'>('listings');
  const [areaTier, setAreaTier] = useState<LocalityTier | 'all'>('all');
  const [mobileSheet, setMobileSheet] = useState<'peek' | 'half' | 'full'>('half');
  const activeFiltersCount = countActiveFilters(filters);

  const selectedLocality = filters.localityId ? findLocality(filters.localityId) : undefined;
  const selectedLocalityStats = selectedLocality ? analyticsByLocality.get(selectedLocality.id) : undefined;
  const selectedHub = filters.nearHub ? findHub(filters.nearHub) : undefined;

  const filteredAreas = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return NAGPUR_LOCALITIES.filter((loc) => {
      if (areaTier !== 'all' && loc.tier !== areaTier) return false;
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.zone.toLowerCase().includes(q) ||
        loc.note.toLowerCase().includes(q)
      );
    });
  }, [areaTier, filters.q]);

  const cycleSheet = () => {
    setMobileSheet((prev) => (prev === 'peek' ? 'half' : prev === 'half' ? 'full' : 'peek'));
  };

  return (
    <aside
      className={`side-drawer ${open ? 'is-open' : 'is-closed'} sheet-${mobileSheet}`}
      aria-label="Nagpur listings and areas"
    >
      <button type="button" className="sheet-grab" onClick={cycleSheet} aria-label="Resize panel">
        <span className="grab-bar" />
        <span className="grab-label">
          {selectedListing
            ? selectedListing.title
            : `${listings.length} ${listings.length === 1 ? 'place' : 'places'} in Nagpur`}
          <ChevronUp size={15} className={mobileSheet === 'full' ? 'rot-180' : ''} />
        </span>
      </button>

      {selectedListing ? (
        <PlaceDetailSheet
          listing={selectedListing}
          isSaved={savedIds.has(selectedListing.id)}
          user={user}
          canManage={Boolean(user && (user.role === 'admin' || selectedListing.owner_id === user.id))}
          onToggleSave={onToggleSave}
          onBack={() => onSelectListing(null)}
          onEdit={onEditListing}
          onDelete={onDeleteListing}
          onShare={onShareListing}
          onRequestVisit={onRequestVisit}
          onRequireAuth={onRequireAuth}
        />
      ) : (
        <div className="drawer-inner">
          <div className="drawer-tabs">
            <button
              type="button"
              className={drawerTab === 'listings' ? 'active' : ''}
              onClick={() => setDrawerTab('listings')}
            >
              Listings ({listings.length})
            </button>
            <button
              type="button"
              className={drawerTab === 'areas' ? 'active' : ''}
              onClick={() => setDrawerTab('areas')}
            >
              Nagpur Areas ({NAGPUR_LOCALITIES.length})
            </button>
          </div>

          {drawerTab === 'listings' ? (
            <>
              <div className="drawer-header">
                <div>
                  <h1 className="drawer-count">
                    {listings.length} {listings.length === 1 ? 'listing' : 'listings'}
                  </h1>
                  <p className="drawer-sub">
                    {selectedLocality ? `${selectedLocality.name} (${selectedLocality.zone})` : 'Across Nagpur, Maharashtra'}
                  </p>
                </div>
                <select
                  className="sort-select"
                  aria-label="Sort results"
                  value={filters.sortBy}
                  onChange={(e) => onChangeFilters({ ...filters, sortBy: e.target.value as SortOrder })}
                >
                  <option value="featured">Featured</option>
                  {selectedHub && <option value="distance_asc">Nearest to {selectedHub.name.split(' ')[0]}</option>}
                  <option value="price_asc">Rent: Low to High</option>
                  <option value="price_desc">Rent: High to Low</option>
                  <option value="area_desc">Largest Area</option>
                  <option value="newest">Newest</option>
                </select>
              </div>

              {selectedLocality && (
                <div className="locality-bench compact">
                  <div className="bench-head">
                    <strong>{selectedLocality.name}</strong>
                    <span className="tier-pill">{TIER_LABELS[selectedLocality.tier]}</span>
                  </div>
                  <p className="bench-note">{selectedLocality.note}</p>
                  <div className="bench-grid">
                    <div>
                      <small>PG/Room</small>
                      <span>
                        {formatINR(selectedLocality.indicative_rent_inr_per_month.pg_room_bed.min)}–
                        {formatINR(selectedLocality.indicative_rent_inr_per_month.pg_room_bed.max)}
                      </span>
                    </div>
                    <div>
                      <small>1 BHK</small>
                      <span>
                        {formatINR(selectedLocality.indicative_rent_inr_per_month['1bhk'].min)}–
                        {formatINR(selectedLocality.indicative_rent_inr_per_month['1bhk'].max)}
                      </span>
                    </div>
                    <div>
                      <small>2 BHK</small>
                      <span>
                        {formatINR(selectedLocality.indicative_rent_inr_per_month['2bhk'].min)}–
                        {formatINR(selectedLocality.indicative_rent_inr_per_month['2bhk'].max)}
                      </span>
                    </div>
                  </div>
                  {selectedLocalityStats && (
                    <div className="bench-live">
                      Live in DB: <strong>{selectedLocalityStats.listing_count}</strong> listing(s) · median{' '}
                      <strong>{formatINR(selectedLocalityStats.median_rent, 'rent')}</strong>
                    </div>
                  )}
                </div>
              )}

              {sampleCount > 0 && (
                <div className="placeholder-banner">
                  <Sparkles size={15} />
                  <div className="placeholder-text">
                    <strong>Illustrative samples ({sampleCount})</strong>
                    <span>Replace with verified Nagpur owner/broker listings anytime.</span>
                  </div>
                  {user?.role === 'admin' && (
                    <button type="button" className="link-btn" onClick={onClearSamples}>
                      Clear
                    </button>
                  )}
                </div>
              )}

              {(activeFiltersCount > 0 || filters.q) && (
                <div className="active-bar">
                  <div className="active-chips">
                    {filters.q && (
                      <button type="button" className="active-pill" onClick={() => onChangeFilters({ ...filters, q: '' })}>
                        “{filters.q}” ×
                      </button>
                    )}
                    {filters.types.length > 0 && (
                      <button type="button" className="active-pill" onClick={() => onChangeFilters({ ...filters, types: [] })}>
                        {filters.types.map((t) => PROPERTY_TYPE_LABELS[t]).join(', ')} ×
                      </button>
                    )}
                    {filters.bhk.length > 0 && (
                      <button type="button" className="active-pill" onClick={() => onChangeFilters({ ...filters, bhk: [] })}>
                        {filters.bhk.join(', ')} BHK ×
                      </button>
                    )}
                    {(filters.minPrice != null || filters.maxPrice != null) && (
                      <button
                        type="button"
                        className="active-pill"
                        onClick={() => onChangeFilters({ ...filters, minPrice: null, maxPrice: null })}
                      >
                        {filters.minPrice ? formatINR(filters.minPrice) : '₹0'}–{filters.maxPrice ? formatINR(filters.maxPrice) : 'Any'} ×
                      </button>
                    )}
                    {filters.furnishing !== 'all' && (
                      <button
                        type="button"
                        className="active-pill"
                        onClick={() => onChangeFilters({ ...filters, furnishing: 'all' })}
                      >
                        {FURNISHING_LABELS[filters.furnishing]} ×
                      </button>
                    )}
                    {filters.availableFor !== 'all' && (
                      <button
                        type="button"
                        className="active-pill"
                        onClick={() => onChangeFilters({ ...filters, availableFor: 'all' })}
                      >
                        For: {filters.availableFor.replace('_', ' ')} ×
                      </button>
                    )}
                    {filters.minSqft != null && (
                      <button
                        type="button"
                        className="active-pill"
                        onClick={() => onChangeFilters({ ...filters, minSqft: null })}
                      >
                        {filters.minSqft}+ sq ft ×
                      </button>
                    )}
                    {selectedLocality && (
                      <button
                        type="button"
                        className="active-pill"
                        onClick={() => onChangeFilters({ ...filters, localityId: '' })}
                      >
                        {selectedLocality.name} ×
                      </button>
                    )}
                    {selectedHub && (
                      <button
                        type="button"
                        className="active-pill"
                        onClick={() => onChangeFilters({ ...filters, nearHub: '', maxKm: null, sortBy: 'featured' })}
                      >
                        ≤{filters.maxKm ?? 3} km from {selectedHub.name.split(' ')[0]} ×
                      </button>
                    )}
                  </div>
                  <button type="button" className="link-btn" onClick={onResetFilters}>
                    <RotateCcw size={13} />
                    Reset
                  </button>
                </div>
              )}

              {isFallbackResults && (
                <div className="placeholder-banner">
                  <MapPin size={15} />
                  <div className="placeholder-text">
                    <strong>
                      {selectedLocality ? `Nearby properties around ${selectedLocality.name}` : 'Closest properties in Nagpur'}
                    </strong>
                    <span>Showing nearby Nagpur buildings & houses while matching your search.</span>
                  </div>
                  <button type="button" className="link-btn" onClick={onResetFilters}>
                    Show all
                  </button>
                </div>
              )}

              <ul className="listing-list">
                {listings.map((item) => {
                  const isRoom = item.type === 'room' || item.type === 'pg' || item.type === 'studio_1rk';
                  const isSaved = savedIds.has(item.id);
                  const typeTag =
                    item.type === 'flat' && item.bhk
                      ? `${item.bhk} BHK`
                      : PROPERTY_TYPE_LABELS[item.type];
                  const specParts = [
                    item.area_sqft ? `${item.area_sqft.toLocaleString('en-IN')} sq ft` : null,
                    FURNISHING_LABELS[item.furnishing],
                    item.available_for.length > 0 ? item.available_for.slice(0, 2).join(', ') : null,
                  ].filter(Boolean);

                  return (
                    <li
                      key={item.id}
                      className={`listing-card ${hoveredId === item.id ? 'is-hovered' : ''}`}
                      onMouseEnter={() => onHoverListing(item.id)}
                      onMouseLeave={() => onHoverListing(null)}
                      onClick={() => onSelectListing(item.id)}
                    >
                      <div className={`card-thumb ${isRoom ? 'thumb-room' : 'thumb-flat'}`}>
                        {item.photos.length > 0 ? (
                          <img src={item.photos[0]} alt={item.title} loading="lazy" />
                        ) : isRoom ? (
                          <BedDouble size={22} />
                        ) : item.type === 'independent_house' ? (
                          <Home size={22} />
                        ) : (
                          <Building2 size={22} />
                        )}
                      </div>

                      <div className="card-content">
                        <div className="card-top">
                          <span className={`card-tag ${isRoom ? 'tag-room' : item.mode === 'buy' ? 'tag-buy' : 'tag-rent'}`}>
                            {typeTag}
                          </span>
                          {item.verified && (
                            <span className="card-verified" title="Verified">
                              <BadgeCheck size={12} />
                            </span>
                          )}
                          {item.is_sample && <span className="card-sample">Sample</span>}
                          <button
                            type="button"
                            className={`card-save ${isSaved ? 'saved' : ''}`}
                            aria-label={isSaved ? 'Unsave' : 'Save'}
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleSave(item.id);
                            }}
                          >
                            <Bookmark size={14} fill={isSaved ? 'currentColor' : 'none'} />
                          </button>
                        </div>

                        <h3 className="card-title">{item.title}</h3>
                        <div className="card-loc">
                          {item.locality_name}, Nagpur
                          {item.distance_km != null && <span className="dist-tag">{item.distance_km} km</span>}
                        </div>
                        {item.data_source && <div className="card-source">Source: {item.data_source}</div>}

                        <div className="card-bottom">
                          <strong className="card-price">{formatINR(item.rent, item.mode)}</strong>
                          <span className="card-specs">{specParts.join(' · ')}</span>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="areas-panel">
              <div className="area-tier-bar">
                {(['all', 'premium', 'upper_mid', 'mid', 'budget', 'outskirts'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`pop-pill ${areaTier === t ? 'active' : ''}`}
                    onClick={() => setAreaTier(t)}
                  >
                    {t === 'all' ? 'All' : TIER_LABELS[t]}
                  </button>
                ))}
              </div>

              <ul className="listing-list">
                {filteredAreas.map((loc) => {
                  const stats = analyticsByLocality.get(loc.id);
                  return (
                    <li
                      key={loc.id}
                      className={`area-card ${filters.localityId === loc.id ? 'is-selected' : ''}`}
                      onClick={() => {
                        onChangeFilters({ ...filters, localityId: loc.id });
                        onSelectLocality(loc);
                        setDrawerTab('listings');
                      }}
                    >
                      <div className="area-card-top">
                        <strong>{loc.name}</strong>
                        <span className="tier-pill">{TIER_LABELS[loc.tier]}</span>
                      </div>
                      <div className="area-card-sub">
                        {loc.zone} · {loc.note}
                      </div>
                      <div className="area-card-rents">
                        <span>PG/Room {formatINR(loc.indicative_rent_inr_per_month.pg_room_bed.min)}–{formatINR(loc.indicative_rent_inr_per_month.pg_room_bed.max)}</span>
                        <span>2BHK {formatINR(loc.indicative_rent_inr_per_month['2bhk'].min)}–{formatINR(loc.indicative_rent_inr_per_month['2bhk'].max)}</span>
                      </div>
                      {stats && (
                        <div className="area-live-row">
                          <span>{stats.listing_count} live</span>
                          <span>median {formatINR(stats.median_rent, 'rent')}</span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="drawer-footer">
            <div className="drawer-footer-row">
              <button type="button" className="footer-add-btn" onClick={onOpenAddModal}>
                <Plus size={16} />
                Add / Import JSON
              </button>
              <button
                type="button"
                className="footer-export-btn"
                title="Export filtered listings as JSON"
                onClick={onExportListings}
                disabled={listings.length === 0}
              >
                <Download size={15} />
                Export
              </button>
            </div>
            <p className="disclaimer-note" title={NAGPUR_META.disclaimer}>
              Indicative Nagpur locality rent ranges; sample entries are illustrative only. ·{' '}
              <a href="/api/docs" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
                API Docs
              </a>
            </p>
          </div>
        </div>
      )}
    </aside>
  );
}
