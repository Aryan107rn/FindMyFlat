import {
  AVAILABLE_FOR_LABELS,
  COMMON_AMENITIES,
  formatAmenity,
  FURNISHING_LABELS,
  NAGPUR_LOCALITIES,
  PROPERTY_TYPE_LABELS,
  TIER_LABELS,
  type AvailableForOption,
  type FilterCriteria,
  type FurnishingType,
  type LocalityTier,
  type PropertyType,
} from '@findmyflat/shared';
import { X } from 'lucide-react';

interface MoreFiltersModalProps {
  open: boolean;
  filters: FilterCriteria;
  savedCount: number;
  onChange: (next: FilterCriteria) => void;
  onReset: () => void;
  onClose: () => void;
}

export function MoreFiltersModal({
  open,
  filters,
  savedCount,
  onChange,
  onReset,
  onClose,
}: MoreFiltersModalProps) {
  if (!open) return null;

  const toggleType = (t: PropertyType) => {
    const exists = filters.types.includes(t);
    onChange({
      ...filters,
      types: exists ? filters.types.filter((x) => x !== t) : [...filters.types, t],
    });
  };

  const toggleAmenity = (am: string) => {
    const exists = filters.amenities.includes(am);
    onChange({
      ...filters,
      amenities: exists ? filters.amenities.filter((x) => x !== am) : [...filters.amenities, am],
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="More filters">
        <div className="modal-head">
          <h2>Filters · Nagpur</h2>
          <button type="button" className="icon-pill" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="two-col">
            <div className="filter-sec">
              <label className="sec-label" htmlFor="filter-locality">Nagpur Locality ({NAGPUR_LOCALITIES.length})</label>
              <select
                id="filter-locality"
                className="field-input"
                value={filters.localityId}
                onChange={(e) => onChange({ ...filters, localityId: e.target.value })}
              >
                <option value="">All Nagpur localities</option>
                {NAGPUR_LOCALITIES.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name} ({loc.zone})
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-sec">
              <label className="sec-label" htmlFor="filter-tier">Locality Tier</label>
              <select
                id="filter-tier"
                className="field-input"
                value={filters.tier}
                onChange={(e) => onChange({ ...filters, tier: e.target.value as LocalityTier | 'all' })}
              >
                <option value="all">All tiers</option>
                {(Object.keys(TIER_LABELS) as LocalityTier[]).map((t) => (
                  <option key={t} value={t}>
                    {TIER_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="filter-sec">
            <div className="sec-label">Property Types</div>
            <div className="pill-wrap">
              {(Object.keys(PROPERTY_TYPE_LABELS) as PropertyType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`pop-pill ${filters.types.includes(t) ? 'active' : ''}`}
                  onClick={() => toggleType(t)}
                >
                  {PROPERTY_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-sec">
            <div className="sec-label">Furnishing</div>
            <div className="pill-wrap">
              <button
                type="button"
                className={`pop-pill ${filters.furnishing === 'all' ? 'active' : ''}`}
                onClick={() => onChange({ ...filters, furnishing: 'all' })}
              >
                Any
              </button>
              {(Object.keys(FURNISHING_LABELS) as FurnishingType[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`pop-pill ${filters.furnishing === f ? 'active' : ''}`}
                  onClick={() => onChange({ ...filters, furnishing: f })}
                >
                  {FURNISHING_LABELS[f]}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-sec">
            <div className="sec-label">Available For</div>
            <div className="pill-wrap">
              <button
                type="button"
                className={`pop-pill ${filters.availableFor === 'all' ? 'active' : ''}`}
                onClick={() => onChange({ ...filters, availableFor: 'all' })}
              >
                Anyone
              </button>
              {(Object.keys(AVAILABLE_FOR_LABELS) as AvailableForOption[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`pop-pill ${filters.availableFor === opt ? 'active' : ''}`}
                  onClick={() => onChange({ ...filters, availableFor: opt })}
                >
                  {AVAILABLE_FOR_LABELS[opt]}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-sec">
            <div className="sec-row">
              <span className="sec-label">Minimum Area</span>
              <strong className="pop-val">{filters.minSqft ? `${filters.minSqft.toLocaleString('en-IN')}+ sq ft` : 'Any'}</strong>
            </div>
            <input
              type="range"
              className="range-slider"
              min={0}
              max={2500}
              step={100}
              value={filters.minSqft ?? 0}
              aria-label="Minimum area slider"
              onChange={(e) => {
                const v = Number(e.target.value);
                onChange({ ...filters, minSqft: v <= 0 ? null : v });
              }}
            />
            <div className="two-col">
              <input
                type="number"
                className="field-input"
                placeholder="Min sq ft"
                value={filters.minSqft ?? ''}
                onChange={(e) => onChange({ ...filters, minSqft: e.target.value ? Number(e.target.value) : null })}
              />
              <input
                type="number"
                className="field-input"
                placeholder="Max sq ft"
                value={filters.maxSqft ?? ''}
                onChange={(e) => onChange({ ...filters, maxSqft: e.target.value ? Number(e.target.value) : null })}
              />
            </div>
          </div>

          <div className="filter-sec">
            <div className="sec-label">Amenities</div>
            <div className="pill-wrap">
              {COMMON_AMENITIES.map((am) => (
                <button
                  key={am}
                  type="button"
                  className={`pop-pill ${filters.amenities.includes(am) ? 'active' : ''}`}
                  onClick={() => toggleAmenity(am)}
                >
                  {formatAmenity(am)}
                </button>
              ))}
            </div>
          </div>

          <div className="filter-sec switch-row">
            <label className="check-label">
              <input
                type="checkbox"
                checked={filters.verifiedOnly}
                onChange={(e) => onChange({ ...filters, verifiedOnly: e.target.checked })}
              />
              <span>Verified listings only</span>
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={filters.onlySaved}
                onChange={(e) => onChange({ ...filters, onlySaved: e.target.checked })}
              />
              <span>Saved places only ({savedCount})</span>
            </label>
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn-secondary" onClick={onReset}>
            Reset all
          </button>
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
