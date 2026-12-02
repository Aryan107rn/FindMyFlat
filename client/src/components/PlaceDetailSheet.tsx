import { useEffect, useState } from 'react';
import {
  AVAILABLE_FOR_LABELS,
  findLocality,
  formatAmenity,
  formatINR,
  FURNISHING_LABELS,
  PROPERTY_TYPE_LABELS,
  TIER_LABELS,
  type Listing,
} from '@findmyflat/shared';
import {
  ArrowLeft,
  BadgeCheck,
  BedDouble,
  Bookmark,
  Building2,
  Calendar,
  Home,
  MapPin,
  Navigation,
  Pencil,
  Phone,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Users,
} from 'lucide-react';

interface PlaceDetailSheetProps {
  listing: Listing;
  isSaved: boolean;
  onToggleSave: (id: string) => void;
  onBack: () => void;
  onEdit: (listing: Listing) => void;
  onDelete: (id: string) => void;
  onShare: (listing: Listing) => void;
}

export function PlaceDetailSheet({
  listing,
  isSaved,
  onToggleSave,
  onBack,
  onEdit,
  onDelete,
  onShare,
}: PlaceDetailSheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [listing.id]);

  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${listing.lat},${listing.lng}`;
  const isRoom = listing.type === 'room' || listing.type === 'pg' || listing.type === 'studio_1rk';
  const locality = findLocality(listing.locality_id);

  const typeLabel =
    listing.type === 'flat' && listing.bhk
      ? `${listing.bhk} BHK Flat`
      : listing.type === 'independent_house' && listing.bhk
        ? `${listing.bhk} BHK House`
        : PROPERTY_TYPE_LABELS[listing.type];

  return (
    <div className="detail-sheet">
      <div className="detail-nav">
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft size={17} />
          <span>Back to results</span>
        </button>
        <div className="detail-nav-actions">
          <button
            type="button"
            className="icon-pill"
            title="Edit listing"
            aria-label="Edit listing"
            onClick={() => onEdit(listing)}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className={`icon-pill ${isSaved ? 'saved' : ''}`}
            title={isSaved ? 'Remove from saved' : 'Save place'}
            onClick={() => onToggleSave(listing.id)}
          >
            <Bookmark size={16} fill={isSaved ? 'currentColor' : 'none'} />
          </button>
          <button type="button" className="icon-pill" title="Share link" onClick={() => onShare(listing)}>
            <Share2 size={16} />
          </button>
          {confirmDelete ? (
            <button
              type="button"
              className="confirm-del-btn"
              onClick={() => onDelete(listing.id)}
              onBlur={() => setConfirmDelete(false)}
            >
              Confirm delete
            </button>
          ) : (
            <button
              type="button"
              className="icon-pill danger"
              title="Delete listing"
              aria-label="Delete listing"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="detail-hero">
        {listing.photos.length > 0 ? (
          <img src={listing.photos[0]} alt={listing.title} className="detail-hero-img" />
        ) : (
          <div className={`detail-hero-fallback ${isRoom ? 'hero-room' : 'hero-flat'}`}>
            {isRoom ? <BedDouble size={36} /> : listing.type === 'independent_house' ? <Home size={36} /> : <Building2 size={36} />}
            <span>{typeLabel}</span>
          </div>
        )}
        <div className="hero-badges">
          <span className="badge">{typeLabel}</span>
          {listing.verified && (
            <span className="badge badge-verified">
              <BadgeCheck size={12} /> Verified
            </span>
          )}
          {listing.is_sample && <span className="badge">Illustrative Sample</span>}
        </div>
      </div>

      <div className="detail-body">
        <h2 className="detail-title">{listing.title}</h2>
        <div className="detail-loc">
          <MapPin size={15} />
          <span>
            {listing.address || `${listing.locality_name}, Nagpur`}
            {listing.pincode ? ` · ${listing.pincode}` : ''}
            {locality ? ` · ${locality.zone}` : ''}
          </span>
        </div>

        <div className="detail-price-box">
          <div>
            <div className="detail-price">{formatINR(listing.rent, listing.mode)}</div>
            <div className="detail-price-sub">
              {listing.deposit ? `Deposit ${formatINR(listing.deposit)}` : 'Nagpur'}
              {listing.maintenance_monthly != null ? ` · Maintenance ${formatINR(listing.maintenance_monthly)}/mo` : ''} ·{' '}
              <span className="cap">{listing.source === 'sample' ? 'Unverified listing' : `Listed by ${listing.source}`}</span>
            </div>
          </div>
          <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className="directions-btn">
            <Navigation size={15} />
            Directions
          </a>
        </div>

        <div className="specs-grid">
          <div className="spec-item">
            <Building2 size={15} />
            <div>
              <small>Type</small>
              <strong>{typeLabel}</strong>
            </div>
          </div>
          {listing.area_sqft != null && (
            <div className="spec-item">
              <Square size={15} />
              <div>
                <small>Area</small>
                <strong>
                  {listing.area_sqft.toLocaleString('en-IN')} sq ft
                  {listing.area_type ? ` · ${listing.area_type.replaceAll('_', ' ')}` : ''}
                </strong>
              </div>
            </div>
          )}
          {listing.bathrooms != null && (
            <div className="spec-item">
              <Home size={15} />
              <div>
                <small>Bathrooms</small>
                <strong>{listing.bathrooms}</strong>
              </div>
            </div>
          )}
          {listing.floor && (
            <div className="spec-item">
              <Building2 size={15} />
              <div>
                <small>Floor</small>
                <strong>{listing.floor}</strong>
              </div>
            </div>
          )}
          {listing.facing && (
            <div className="spec-item">
              <Navigation size={15} />
              <div>
                <small>Facing</small>
                <strong>{listing.facing}</strong>
              </div>
            </div>
          )}
          <div className="spec-item">
            <Sparkles size={15} />
            <div>
              <small>Furnishing</small>
              <strong>{FURNISHING_LABELS[listing.furnishing]}</strong>
            </div>
          </div>
          <div className="spec-item">
            <Calendar size={15} />
            <div>
              <small>Posted on</small>
              <strong>{listing.posted_on}</strong>
            </div>
          </div>
        </div>

        {listing.available_from && (
          <section className="detail-sec">
            <h3>Availability</h3>
            <p>Available from {listing.available_from}</p>
          </section>
        )}

        {(listing.gender_preference || listing.sharing_type?.length) && (
          <section className="detail-sec">
            <h3>PG Preferences</h3>
            <p>
              {[listing.gender_preference, ...(listing.sharing_type ?? [])].filter(Boolean).join(' · ')}
            </p>
          </section>
        )}

        {listing.landmarks?.length ? (
          <section className="detail-sec">
            <h3>Nearby landmarks</h3>
            <p>{listing.landmarks.join(' · ')}</p>
          </section>
        ) : null}

        {listing.available_for.length > 0 && (
          <section className="detail-sec">
            <h3>Available For</h3>
            <div className="amenity-pills">
              {listing.available_for.map((opt) => (
                <span key={opt} className="amenity-pill">
                  <Users size={12} style={{ marginRight: 5, verticalAlign: '-1px' }} />
                  {AVAILABLE_FOR_LABELS[opt] ?? opt}
                </span>
              ))}
            </div>
          </section>
        )}

        {listing.pg_details && (
          <section className="detail-sec">
            <h3>PG Details</h3>
            <p>
              {Object.entries(listing.pg_details)
                .map(([key, value]) => `${key.replaceAll('_', ' ')}: ${Array.isArray(value) ? value.join(', ') : String(value)}`)
                .join(' · ')}
            </p>
          </section>
        )}

        {listing.parking && (
          <section className="detail-sec">
            <h3>Parking</h3>
            <p>{listing.parking}</p>
          </section>
        )}

        {listing.data_source && (
          <section className="detail-sec source-attribution">
            <h3>Listing source</h3>
            <p>
              {listing.source_url ? (
                <a href={listing.source_url} target="_blank" rel="noopener noreferrer">
                  {listing.data_source} listing <span aria-hidden="true">↗</span>
                </a>
              ) : listing.data_source}
            </p>
          </section>
        )}

        {listing.description && (
          <section className="detail-sec">
            <h3>Notes</h3>
            <p>{listing.description}</p>
          </section>
        )}

        {listing.amenities.length > 0 && (
          <section className="detail-sec">
            <h3>Amenities</h3>
            <div className="amenity-pills">
              {listing.amenities.map((a) => (
                <span key={a} className="amenity-pill">
                  {formatAmenity(a)}
                </span>
              ))}
            </div>
          </section>
        )}

        {locality && (
          <section className="locality-bench">
            <div className="bench-head">
              <strong>{locality.name} Indicative Rents</strong>
              <span className="tier-pill">{TIER_LABELS[locality.tier]}</span>
            </div>
            <p className="bench-note">
              {locality.note} · {locality.zone}
            </p>
            <div className="bench-grid">
              <div>
                <small>PG / Room</small>
                <span>
                  {formatINR(locality.indicative_rent_inr_per_month.pg_room_bed.min)}–
                  {formatINR(locality.indicative_rent_inr_per_month.pg_room_bed.max)}
                </span>
              </div>
              <div>
                <small>1 RK</small>
                <span>
                  {formatINR(locality.indicative_rent_inr_per_month['1rk_studio'].min)}–
                  {formatINR(locality.indicative_rent_inr_per_month['1rk_studio'].max)}
                </span>
              </div>
              <div>
                <small>1 BHK</small>
                <span>
                  {formatINR(locality.indicative_rent_inr_per_month['1bhk'].min)}–
                  {formatINR(locality.indicative_rent_inr_per_month['1bhk'].max)}
                </span>
              </div>
              <div>
                <small>2 BHK</small>
                <span>
                  {formatINR(locality.indicative_rent_inr_per_month['2bhk'].min)}–
                  {formatINR(locality.indicative_rent_inr_per_month['2bhk'].max)}
                </span>
              </div>
              <div>
                <small>3 BHK</small>
                <span>
                  {formatINR(locality.indicative_rent_inr_per_month['3bhk'].min)}–
                  {formatINR(locality.indicative_rent_inr_per_month['3bhk'].max)}
                </span>
              </div>
            </div>
          </section>
        )}

        {listing.contact && (listing.contact.name || listing.contact.phone) && (
          <section className="detail-sec contact-box">
            {listing.contact.name && (
              <div>
                Contact: <strong>{listing.contact.name}</strong>
              </div>
            )}
            {listing.contact.phone && (
              <div className="contact-actions">
                <a href={`tel:${listing.contact.phone}`} className="contact-link">
                  <Phone size={14} />
                  {listing.contact.phone}
                </a>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
