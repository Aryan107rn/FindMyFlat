import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AVAILABLE_FOR_LABELS,
  countActiveFilters,
  findHub,
  formatINR,
  FURNISHING_LABELS,
  fuzzySimilarity,
  NAGPUR_HUBS,
  NAGPUR_LOCALITIES,
  parseINR,
  TIER_LABELS,
  type AvailableForOption,
  type FilterCriteria,
  type FurnishingType,
  type Listing,
  type NagpurHub,
  type NagpurLocality,
  type PropertyType,
  type PublicUser,
} from '@findmyflat/shared';
import {
  BedDouble,
  Building2,
  ChevronDown,
  Home,
  MapPin,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  SlidersHorizontal,
  TrainFront,
  UserRound,
  X,
} from 'lucide-react';

interface SearchTopBarProps {
  filters: FilterCriteria;
  onChange: (next: FilterCriteria) => void;
  listings: Listing[];
  user: PublicUser | null;
  pendingInquiriesCount: number;
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  onSelectLocality: (loc: NagpurLocality) => void;
  onSelectHub: (hub: NagpurHub) => void;
  onSelectListing: (id: string) => void;
  onOpenMoreFilters: () => void;
  onOpenAddModal: () => void;
  onOpenAuth: () => void;
  onOpenInquiries: () => void;
}

type PopoverKind = 'bhk' | 'budget' | 'furnishing' | 'for' | 'hub' | null;

export function SearchTopBar({
  filters,
  onChange,
  listings,
  user,
  pendingInquiriesCount,
  drawerOpen,
  onToggleDrawer,
  onSelectLocality,
  onSelectHub,
  onSelectListing,
  onOpenMoreFilters,
  onOpenAddModal,
  onOpenAuth,
  onOpenInquiries,
}: SearchTopBarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [openMenu, setOpenMenu] = useState<PopoverKind>(null);
  const [minText, setMinText] = useState('');
  const [maxText, setMaxText] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName || '')) {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setFocused(false);
        setOpenMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setMinText(filters.minPrice ? formatINR(filters.minPrice).replace('₹', '') : '');
    setMaxText(filters.maxPrice ? formatINR(filters.maxPrice).replace('₹', '') : '');
  }, [filters.minPrice, filters.maxPrice]);

  const suggestions = useMemo(() => {
    const q = filters.q.trim();
    if (!q) {
      return {
        localities: NAGPUR_LOCALITIES.slice(0, 5),
        hubs: NAGPUR_HUBS.slice(0, 3),
        places: [] as Listing[],
      };
    }
    const localities = NAGPUR_LOCALITIES.map((l) => ({
      loc: l,
      score: Math.max(fuzzySimilarity(q, l.name), fuzzySimilarity(q, l.zone) * 0.75),
    }))
      .filter((x) => x.score >= 0.3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((x) => x.loc);

    const hubs = NAGPUR_HUBS.map((h) => ({
      hub: h,
      score: Math.max(fuzzySimilarity(q, h.name), fuzzySimilarity(q, h.note) * 0.7),
    }))
      .filter((x) => x.score >= 0.3)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((x) => x.hub);

    const places = listings
      .map((l) => ({
        listing: l,
        score: Math.max(
          fuzzySimilarity(q, l.title),
          fuzzySimilarity(q, l.locality_name),
          fuzzySimilarity(q, l.address),
        ),
      }))
      .filter((x) => x.score >= 0.32)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map((x) => x.listing);

    return { localities, hubs, places };
  }, [filters.q, listings]);

  const activeHub = filters.nearHub ? findHub(filters.nearHub) : undefined;

  const activeCount = countActiveFilters(filters);
  const budgetLabel =
    filters.minPrice || filters.maxPrice
      ? `${filters.minPrice ? formatINR(filters.minPrice) : 'Any'} – ${filters.maxPrice ? formatINR(filters.maxPrice) : 'Any'}`
      : 'Budget';

  const hasExactTypes = (target: PropertyType[]) =>
    filters.types.length === target.length && target.every((t) => filters.types.includes(t));

  const isAllChip = filters.types.length === 0 && filters.mode === 'all';
  const isFlatsChip = hasExactTypes(['flat']);
  const isHouseChip = hasExactTypes(['independent_house']);
  const isRoomsPgChip = hasExactTypes(['room', 'pg']);
  const isStudioChip = hasExactTypes(['studio_1rk']);

  const applyTypedBudget = () => {
    const mode = filters.mode === 'buy' ? 'buy' : 'rent';
    const lo = parseINR(minText, mode);
    const hi = parseINR(maxText, mode);
    onChange({
      ...filters,
      minPrice: lo === undefined ? filters.minPrice : lo,
      maxPrice: hi === undefined ? filters.maxPrice : hi,
    });
  };

  const sliderMaxVal = filters.maxPrice ?? 50000;

  return (
    <header className="topbar-wrap">
      <div className="search-capsule">
        <button
          type="button"
          className="drawer-toggle-btn"
          title={drawerOpen ? 'Hide list' : 'Show list'}
          aria-label={drawerOpen ? 'Hide list' : 'Show list'}
          onClick={onToggleDrawer}
        >
          {drawerOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
        </button>

        <div className="brand-mark" title="FindMyFlat · Nagpur">
          <span className="brand-dot" />
          <span className="brand-name">FindMyFlat</span>
        </div>

        <div className="search-field-wrap">
          <Search size={15} className="search-icon" />
          <input
            ref={inputRef}
            type="search"
            className="search-input"
            placeholder="Search Nagpur areas, flats, houses..."
            value={filters.q}
            onFocus={() => {
              setFocused(true);
              setOpenMenu(null);
            }}
            onBlur={() => setTimeout(() => setFocused(false), 180)}
            onChange={(e) => onChange({ ...filters, q: e.target.value, localityId: '' })}
          />
          {filters.q ? (
            <button
              type="button"
              className="clear-search-btn"
              aria-label="Clear search"
              onClick={() => onChange({ ...filters, q: '', localityId: '' })}
            >
              <X size={15} />
            </button>
          ) : (
            <kbd className="search-kbd">/</kbd>
          )}

          {focused && (suggestions.localities.length > 0 || suggestions.hubs.length > 0 || suggestions.places.length > 0) && (
            <div className="search-dropdown">
              {suggestions.hubs.length > 0 && (
                <div className="drop-section">
                  <div className="drop-title">Metro &amp; Nagpur Hubs</div>
                  {suggestions.hubs.map((hub) => (
                    <button
                      key={hub.id}
                      type="button"
                      className="drop-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onChange({ ...filters, q: '', nearHub: hub.id, maxKm: filters.maxKm ?? 3, sortBy: 'distance_asc' });
                        onSelectHub(hub);
                        setFocused(false);
                      }}
                    >
                      <TrainFront size={15} className="drop-ico" />
                      <span className="drop-main">
                        <strong>{hub.name}</strong>
                        <small>{hub.note}</small>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {suggestions.localities.length > 0 && (
                <div className="drop-section">
                  <div className="drop-title">
                    {filters.q ? 'Nagpur Localities' : 'Popular Nagpur Areas'}
                  </div>
                  {suggestions.localities.map((loc) => (
                    <button
                      key={loc.id}
                      type="button"
                      className="drop-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onChange({ ...filters, q: '', localityId: loc.id });
                        onSelectLocality(loc);
                        setFocused(false);
                      }}
                    >
                      <MapPin size={15} className="drop-ico" />
                      <span className="drop-main">
                        <strong>
                          {loc.name} · <em className="tier-inline">{TIER_LABELS[loc.tier]}</em>
                        </strong>
                        <small>
                          {loc.zone} · 2BHK ~{formatINR(loc.indicative_rent_inr_per_month['2bhk'].min)}–
                          {formatINR(loc.indicative_rent_inr_per_month['2bhk'].max)}/mo
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {suggestions.places.length > 0 && (
                <div className="drop-section">
                  <div className="drop-title">Listings</div>
                  {suggestions.places.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="drop-item"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onSelectListing(item.id);
                        setFocused(false);
                      }}
                    >
                      {item.type === 'room' || item.type === 'pg' ? (
                        <BedDouble size={15} className="drop-ico" />
                      ) : item.type === 'independent_house' ? (
                        <Home size={15} className="drop-ico" />
                      ) : (
                        <Building2 size={15} className="drop-ico" />
                      )}
                      <span className="drop-main">
                        <strong>{item.title}</strong>
                        <small>
                          {item.locality_name} · {formatINR(item.rent, item.mode)}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <nav className="chip-rail" aria-label="Quick filters">
        <button
          type="button"
          className={`map-chip ${isAllChip ? 'active' : ''}`}
          onClick={() => onChange({ ...filters, types: [], mode: 'all' })}
        >
          All
        </button>
        <button
          type="button"
          className={`map-chip ${isFlatsChip ? 'active' : ''}`}
          onClick={() => onChange({ ...filters, types: isFlatsChip ? [] : ['flat'] })}
        >
          <Building2 size={14} />
          Flats
        </button>
        <button
          type="button"
          className={`map-chip ${isHouseChip ? 'active' : ''}`}
          onClick={() => onChange({ ...filters, types: isHouseChip ? [] : ['independent_house'] })}
        >
          <Home size={14} />
          Houses
        </button>
        <button
          type="button"
          className={`map-chip ${isRoomsPgChip ? 'active' : ''}`}
          onClick={() => onChange({ ...filters, types: isRoomsPgChip ? [] : ['room', 'pg'] })}
        >
          <BedDouble size={14} />
          Rooms & PGs
        </button>
        <button
          type="button"
          className={`map-chip ${isStudioChip ? 'active' : ''}`}
          onClick={() => onChange({ ...filters, types: isStudioChip ? [] : ['studio_1rk'] })}
        >
          1 RK
        </button>

        <span className="chip-divider" />

        <button
          type="button"
          className={`map-chip ${filters.nearHub ? 'active' : ''}`}
          onClick={() => setOpenMenu((m) => (m === 'hub' ? null : 'hub'))}
        >
          <TrainFront size={13} />
          {activeHub ? `${activeHub.name.split(' ')[0]} (${filters.maxKm ?? 3} km)` : 'Near Hub'}
          <ChevronDown size={13} />
        </button>

        <button
          type="button"
          className={`map-chip ${filters.bhk.length > 0 ? 'active' : ''}`}
          onClick={() => setOpenMenu((m) => (m === 'bhk' ? null : 'bhk'))}
        >
          {filters.bhk.length > 0 ? `${filters.bhk.map((b) => (b >= 4 ? '4+' : b)).join(', ')} BHK` : 'BHK'}
          <ChevronDown size={13} />
        </button>

        <button
          type="button"
          className={`map-chip ${filters.minPrice != null || filters.maxPrice != null ? 'active' : ''}`}
          onClick={() => setOpenMenu((m) => (m === 'budget' ? null : 'budget'))}
        >
          {budgetLabel}
          <ChevronDown size={13} />
        </button>

        <button
          type="button"
          className={`map-chip ${filters.furnishing !== 'all' ? 'active' : ''}`}
          onClick={() => setOpenMenu((m) => (m === 'furnishing' ? null : 'furnishing'))}
        >
          {filters.furnishing !== 'all' ? FURNISHING_LABELS[filters.furnishing] : 'Furnishing'}
          <ChevronDown size={13} />
        </button>

        <button
          type="button"
          className={`map-chip ${filters.availableFor !== 'all' ? 'active' : ''}`}
          onClick={() => setOpenMenu((m) => (m === 'for' ? null : 'for'))}
        >
          {filters.availableFor !== 'all' ? AVAILABLE_FOR_LABELS[filters.availableFor] : 'For'}
          <ChevronDown size={13} />
        </button>

        <button
          type="button"
          className={`map-chip ${activeCount > 0 ? 'active' : ''}`}
          onClick={() => {
            setOpenMenu(null);
            onOpenMoreFilters();
          }}
        >
          <SlidersHorizontal size={14} />
          Filters{activeCount > 0 ? ` (${activeCount})` : ''}
        </button>

        <button type="button" className="map-chip chip-primary" onClick={onOpenAddModal}>
          <Plus size={14} />
          Add / Import
        </button>

        {user && (
          <button type="button" className="map-chip" onClick={onOpenInquiries}>
            <MessageSquare size={14} />
            Visits{pendingInquiriesCount > 0 ? ` (${pendingInquiriesCount})` : ''}
          </button>
        )}

        <button type="button" className={`map-chip ${user ? 'active' : ''}`} onClick={onOpenAuth}>
          <UserRound size={14} />
          {user ? user.name.split(' ')[0] : 'Sign in'}
        </button>
      </nav>

      {openMenu === 'hub' && (
        <div className="chip-popover budget-pop floating-pop">
          <div className="pop-head-row">
            <span className="pop-title">Distance Radius</span>
            <strong className="pop-val">{filters.maxKm ?? 3} km</strong>
          </div>
          <div className="pop-grid" style={{ marginBottom: 10 }}>
            {[1, 2, 3, 5].map((km) => (
              <button
                key={km}
                type="button"
                className={`pop-pill ${(filters.maxKm ?? 3) === km ? 'active' : ''}`}
                onClick={() => onChange({ ...filters, maxKm: km })}
              >
                Within {km} km
              </button>
            ))}
          </div>
          <div className="pop-title">Nagpur Metro, Colleges &amp; IT Hubs</div>
          <div className="pop-grid hub-grid">
            {NAGPUR_HUBS.map((hub) => {
              const on = filters.nearHub === hub.id;
              return (
                <button
                  key={hub.id}
                  type="button"
                  className={`pop-pill ${on ? 'active' : ''}`}
                  onClick={() => {
                    if (on) {
                      onChange({ ...filters, nearHub: '', maxKm: null, sortBy: 'featured' });
                    } else {
                      onChange({ ...filters, nearHub: hub.id, maxKm: filters.maxKm ?? 3, sortBy: 'distance_asc' });
                      onSelectHub(hub);
                    }
                    setOpenMenu(null);
                  }}
                >
                  {hub.name}
                </button>
              );
            })}
          </div>
          {filters.nearHub && (
            <button
              type="button"
              className="pop-clear"
              onClick={() => {
                onChange({ ...filters, nearHub: '', maxKm: null, sortBy: 'featured' });
                setOpenMenu(null);
              }}
            >
              Clear hub filter
            </button>
          )}
        </div>
      )}

      {openMenu === 'bhk' && (
        <div className="chip-popover floating-pop">
          <div className="pop-title">Select BHK</div>
          <div className="pop-grid">
            {[1, 2, 3, 4].map((b) => {
              const on = filters.bhk.includes(b);
              return (
                <button
                  key={b}
                  type="button"
                  className={`pop-pill ${on ? 'active' : ''}`}
                  onClick={() => {
                    const next = on ? filters.bhk.filter((x) => x !== b) : [...filters.bhk, b].sort();
                    onChange({ ...filters, bhk: next });
                  }}
                >
                  {b === 4 ? '4+ BHK' : `${b} BHK`}
                </button>
              );
            })}
          </div>
          {filters.bhk.length > 0 && (
            <button type="button" className="pop-clear" onClick={() => onChange({ ...filters, bhk: [] })}>
              Clear BHK
            </button>
          )}
        </div>
      )}

      {openMenu === 'budget' && (
        <div className="chip-popover budget-pop floating-pop">
          <div className="pop-head-row">
            <span className="pop-title">Max Monthly Rent</span>
            <strong className="pop-val">{filters.maxPrice ? formatINR(filters.maxPrice, 'rent') : 'Any'}</strong>
          </div>
          <input
            type="range"
            className="range-slider"
            min={4000}
            max={50000}
            step={1000}
            value={Math.min(50000, Math.max(4000, sliderMaxVal))}
            aria-label="Max monthly rent slider"
            onChange={(e) => {
              const v = Number(e.target.value);
              onChange({ ...filters, maxPrice: v >= 50000 ? null : v });
            }}
          />
          <div className="budget-inputs">
            <input
              type="text"
              placeholder="Min e.g. 5k"
              value={minText}
              onChange={(e) => setMinText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && applyTypedBudget()}
            />
            <span>to</span>
            <input
              type="text"
              placeholder="Max e.g. 22k"
              value={maxText}
              onChange={(e) => setMaxText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && applyTypedBudget()}
            />
            <button type="button" className="btn-apply-sm" onClick={applyTypedBudget}>
              Apply
            </button>
          </div>
          <div className="pop-presets">
            {[
              { label: 'Under ₹15k', min: null, max: 15000 },
              { label: '₹15k – ₹22k', min: 15000, max: 22000 },
              { label: '₹22k – ₹35k', min: 22000, max: 35000 },
              { label: '₹35k+', min: 35000, max: null },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                className="pop-pill"
                onClick={() => {
                  onChange({ ...filters, minPrice: p.min, maxPrice: p.max });
                  setOpenMenu(null);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          {(filters.minPrice != null || filters.maxPrice != null) && (
            <button
              type="button"
              className="pop-clear"
              onClick={() => {
                onChange({ ...filters, minPrice: null, maxPrice: null });
                setOpenMenu(null);
              }}
            >
              Clear budget
            </button>
          )}
        </div>
      )}

      {openMenu === 'furnishing' && (
        <div className="chip-popover floating-pop">
          <div className="pop-title">Furnishing Status</div>
          <div className="pop-grid">
            <button
              type="button"
              className={`pop-pill ${filters.furnishing === 'all' ? 'active' : ''}`}
              onClick={() => {
                onChange({ ...filters, furnishing: 'all' });
                setOpenMenu(null);
              }}
            >
              Any
            </button>
            {(Object.keys(FURNISHING_LABELS) as FurnishingType[]).map((f) => (
              <button
                key={f}
                type="button"
                className={`pop-pill ${filters.furnishing === f ? 'active' : ''}`}
                onClick={() => {
                  onChange({ ...filters, furnishing: f });
                  setOpenMenu(null);
                }}
              >
                {FURNISHING_LABELS[f]}
              </button>
            ))}
          </div>
        </div>
      )}

      {openMenu === 'for' && (
        <div className="chip-popover floating-pop">
          <div className="pop-title">Preferred Tenant</div>
          <div className="pop-grid">
            <button
              type="button"
              className={`pop-pill ${filters.availableFor === 'all' ? 'active' : ''}`}
              onClick={() => {
                onChange({ ...filters, availableFor: 'all' });
                setOpenMenu(null);
              }}
            >
              Anyone
            </button>
            {(Object.keys(AVAILABLE_FOR_LABELS) as AvailableForOption[]).map((opt) => (
              <button
                key={opt}
                type="button"
                className={`pop-pill ${filters.availableFor === opt ? 'active' : ''}`}
                onClick={() => {
                  onChange({ ...filters, availableFor: opt });
                  setOpenMenu(null);
                }}
              >
                {AVAILABLE_FOR_LABELS[opt]}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
