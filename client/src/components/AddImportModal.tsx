import { useEffect, useState, type FormEvent } from 'react';
import {
  AVAILABLE_FOR_LABELS,
  COMMON_AMENITIES,
  findLocality,
  formatAmenity,
  FURNISHING_LABELS,
  NAGPUR_LOCALITIES,
  PROPERTY_TYPE_LABELS,
  type AvailableForOption,
  type CreateListingInput,
  type FurnishingType,
  type Listing,
  type ListingSource,
  type PropertyType,
} from '@findmyflat/shared';
import { Crosshair, FileJson, ImagePlus, Plus, Upload, X } from 'lucide-react';
import { api } from '../api';

interface AddImportModalProps {
  open: boolean;
  editingListing: Listing | null;
  pickedCoords: { lat: number; lng: number } | null;
  onStartPickOnMap: () => void;
  onClose: () => void;
  onCreate: (input: CreateListingInput) => Promise<void>;
  onUpdate: (id: string, patch: Partial<CreateListingInput>) => Promise<void>;
  onImport: (items: Record<string, unknown>[], clearSamples: boolean, useAsync?: boolean) => Promise<void>;
}

const SAMPLE_JSON = JSON.stringify(
  {
    listings: [
      {
        locality_id: 'pratap-nagar',
        type: 'flat',
        bhk: 2,
        title: '2 BHK near Subhash Nagar Metro',
        rent: 18500,
        deposit: 37000,
        area_sqft: 1050,
        furnishing: 'semi-furnished',
        available_for: ['family', 'working_women'],
        amenities: ['lift', 'parking', 'balcony', 'security'],
        address: 'Near Subhash Nagar Metro Station, Pratap Nagar, Nagpur',
        contact: { name: 'Owner', phone: '' },
        source: 'owner',
        verified: true,
      },
      {
        locality_id: 'gokulpeth',
        type: 'pg',
        bhk: null,
        title: 'Single AC Room PG with Meals',
        rent: 7500,
        deposit: 7500,
        area_sqft: null,
        furnishing: 'furnished',
        available_for: ['students'],
        amenities: ['wifi', 'meals', 'laundry', 'water_24x7'],
        source: 'owner',
        verified: true,
      },
    ],
  },
  null,
  2,
);

export function AddImportModal({
  open,
  editingListing,
  pickedCoords,
  onStartPickOnMap,
  onClose,
  onCreate,
  onUpdate,
  onImport,
}: AddImportModalProps) {
  const [tab, setTab] = useState<'single' | 'import'>('single');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<PropertyType>('flat');
  const [localityId, setLocalityId] = useState('dharampeth');
  const [address, setAddress] = useState('');
  const [rent, setRent] = useState('');
  const [deposit, setDeposit] = useState('');
  const [bhk, setBhk] = useState('2');
  const [furnishing, setFurnishing] = useState<FurnishingType>('semi-furnished');
  const [availableFor, setAvailableFor] = useState<AvailableForOption[]>(['family']);
  const [areaSqft, setAreaSqft] = useState('');
  const [lat, setLat] = useState('21.1397');
  const [lng, setLng] = useState('79.0619');
  const [amenities, setAmenities] = useState<string[]>(['parking', 'water_24x7']);
  const [source, setSource] = useState<ListingSource>('owner');
  const [verified, setVerified] = useState(true);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadedPhotos, setUploadedPhotos] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  const [jsonText, setJsonText] = useState(SAMPLE_JSON);
  const [clearSamples, setClearSamples] = useState(true);
  const [useAsyncQueue, setUseAsyncQueue] = useState(true);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingListing) {
      setTab('single');
      setTitle(editingListing.title);
      setType(editingListing.type);
      setLocalityId(editingListing.locality_id);
      setAddress(editingListing.address);
      setRent(String(editingListing.rent));
      setDeposit(editingListing.deposit != null ? String(editingListing.deposit) : '');
      setBhk(editingListing.bhk != null ? String(editingListing.bhk) : '2');
      setFurnishing(editingListing.furnishing);
      setAvailableFor(editingListing.available_for);
      setAreaSqft(editingListing.area_sqft != null ? String(editingListing.area_sqft) : '');
      setLat(String(editingListing.lat));
      setLng(String(editingListing.lng));
      setAmenities(editingListing.amenities);
      setSource(editingListing.source === 'sample' ? 'owner' : editingListing.source);
      setVerified(editingListing.verified);
      setContactName(editingListing.contact?.name ?? '');
      setContactPhone(editingListing.contact?.phone ?? '');
      setDescription(editingListing.description ?? '');
      setPhotoUrl(editingListing.photos.find((p) => p.startsWith('http')) ?? '');
      setUploadedPhotos(editingListing.photos.filter((p) => !p.startsWith('http')));
    } else if (!pickedCoords) {
      setTitle('');
      setType('flat');
      setLocalityId('dharampeth');
      setAddress('');
      setRent('');
      setDeposit('');
      setBhk('2');
      setFurnishing('semi-furnished');
      setAvailableFor(['family']);
      setAreaSqft('');
      setLat('21.1397');
      setLng('79.0619');
      setAmenities(['parking', 'water_24x7']);
      setSource('owner');
      setVerified(true);
      setContactName('');
      setContactPhone('');
      setDescription('');
      setPhotoUrl('');
      setUploadedPhotos([]);
    }
  }, [open, editingListing, pickedCoords]);

  useEffect(() => {
    if (pickedCoords) {
      setLat(String(pickedCoords.lat));
      setLng(String(pickedCoords.lng));
    }
  }, [pickedCoords]);

  if (!open) return null;

  const handleLocalityChange = (id: string) => {
    setLocalityId(id);
    const loc = findLocality(id);
    if (loc) {
      setLat(String(loc.lat));
      setLng(String(loc.lng));
    }
  };

  const toggleAmenity = (am: string) => {
    setAmenities((prev) => (prev.includes(am) ? prev.filter((x) => x !== am) : [...prev, am]));
  };

  const toggleAvailable = (opt: AvailableForOption) => {
    setAvailableFor((prev) => (prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]));
  };

  const handleSingleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const numRent = Number(rent);
    if (!title.trim()) {
      setError('Please enter a listing title.');
      return;
    }
    if (!Number.isFinite(numRent) || numRent <= 0) {
      setError('Please enter a valid monthly rent in INR.');
      return;
    }
    const loc = findLocality(localityId);
    const payload: CreateListingInput = {
      title: title.trim(),
      type,
      mode: 'rent',
      rent: numRent,
      deposit: deposit ? Number(deposit) : null,
      locality_id: localityId,
      locality_name: loc?.name ?? localityId,
      address: address.trim() || `${loc?.name ?? localityId}, Nagpur`,
      lat: Number(lat),
      lng: Number(lng),
      bhk: type === 'flat' || type === 'independent_house' ? Number(bhk) : null,
      furnishing,
      available_for: availableFor,
      area_sqft: areaSqft ? Number(areaSqft) : null,
      amenities,
      contact: contactName.trim() || contactPhone.trim() ? { name: contactName.trim(), phone: contactPhone.trim() } : null,
      photos: [...uploadedPhotos, ...(photoUrl.trim() ? [photoUrl.trim()] : [])],
      source,
      verified,
      is_sample: false,
      description: description.trim() || undefined,
    };

    setSubmitting(true);
    try {
      if (editingListing) {
        await onUpdate(editingListing.id, payload);
      } else {
        await onCreate(payload);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save listing');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJsonUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setJsonText(reader.result);
    };
    reader.readAsText(file);
  };

  const handleImportSubmit = async () => {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setError('Invalid JSON format. Please check syntax.');
      return;
    }
    const items = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { listings?: unknown }).listings)
        ? (parsed as { listings: unknown[] }).listings
        : null;
    if (!items || items.length === 0) {
      setError('Provide a non-empty JSON array or { "listings": [...] } object.');
      return;
    }
    setSubmitting(true);
    try {
      await onImport(items as Record<string, unknown>[], clearSamples, useAsyncQueue);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet modal-lg" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={editingListing ? 'Edit Nagpur Listing' : 'Add or Import Nagpur Listings'}>
        <div className="modal-head">
          <h2>{editingListing ? 'Edit Nagpur Listing' : 'Add Nagpur Flats & Rent Rooms'}</h2>
          <button type="button" className="icon-pill" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {!editingListing && (
          <div className="modal-tabs">
            <button
              type="button"
              className={tab === 'single' ? 'active' : ''}
              onClick={() => {
                setTab('single');
                setError(null);
              }}
            >
              <Plus size={15} />
              Add Single Listing
            </button>
            <button
              type="button"
              className={tab === 'import' ? 'active' : ''}
              onClick={() => {
                setTab('import');
                setError(null);
              }}
            >
              <FileJson size={15} />
              Bulk Import JSON
            </button>
          </div>
        )}

        {error && <div className="form-error">{error}</div>}

        {tab === 'single' ? (
          <form onSubmit={handleSingleSubmit} className="modal-body">
            <div className="filter-sec">
              <label className="sec-label" htmlFor="add-title">Title *</label>
              <input
                id="add-title"
                className="field-input"
                placeholder="e.g. 2 BHK semi-furnished flat near Metro"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </div>

            <div className="two-col">
              <div>
                <label className="sec-label" htmlFor="add-type">Property Type</label>
                <select id="add-type" className="field-input" value={type} onChange={(e) => setType(e.target.value as PropertyType)}>
                  {(Object.keys(PROPERTY_TYPE_LABELS) as PropertyType[]).map((t) => (
                    <option key={t} value={t}>
                      {PROPERTY_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="sec-label" htmlFor="add-locality">Nagpur Locality</label>
                <select id="add-locality" className="field-input" value={localityId} onChange={(e) => handleLocalityChange(e.target.value)}>
                  {NAGPUR_LOCALITIES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.zone})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="three-col">
              <div>
                <label className="sec-label" htmlFor="add-rent">Rent / month (INR) *</label>
                <input
                  id="add-rent"
                  type="number"
                  className="field-input"
                  placeholder="e.g. 16000"
                  value={rent}
                  onChange={(e) => setRent(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="sec-label" htmlFor="add-deposit">Deposit (INR)</label>
                <input
                  id="add-deposit"
                  type="number"
                  className="field-input"
                  placeholder="e.g. 32000"
                  value={deposit}
                  onChange={(e) => setDeposit(e.target.value)}
                />
              </div>
              <div>
                <label className="sec-label" htmlFor="add-sqft">Area (sq ft)</label>
                <input
                  id="add-sqft"
                  type="number"
                  className="field-input"
                  placeholder="Optional"
                  value={areaSqft}
                  onChange={(e) => setAreaSqft(e.target.value)}
                />
              </div>
            </div>

            <div className="three-col">
              {(type === 'flat' || type === 'independent_house') && (
                <div>
                  <label className="sec-label" htmlFor="add-bhk">BHK</label>
                  <select id="add-bhk" className="field-input" value={bhk} onChange={(e) => setBhk(e.target.value)}>
                    <option value="1">1 BHK</option>
                    <option value="2">2 BHK</option>
                    <option value="3">3 BHK</option>
                    <option value="4">4 BHK</option>
                  </select>
                </div>
              )}
              <div>
                <label className="sec-label" htmlFor="add-furnishing">Furnishing</label>
                <select id="add-furnishing" className="field-input" value={furnishing} onChange={(e) => setFurnishing(e.target.value as FurnishingType)}>
                  {(Object.keys(FURNISHING_LABELS) as FurnishingType[]).map((f) => (
                    <option key={f} value={f}>
                      {FURNISHING_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="sec-label" htmlFor="add-source">Source</label>
                <select id="add-source" className="field-input" value={source} onChange={(e) => setSource(e.target.value as ListingSource)}>
                  <option value="owner">Owner</option>
                  <option value="broker">Broker</option>
                </select>
              </div>
            </div>

            <div className="filter-sec">
              <div className="sec-label">Available For</div>
              <div className="pill-wrap">
                {(Object.keys(AVAILABLE_FOR_LABELS) as AvailableForOption[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className={`pop-pill ${availableFor.includes(opt) ? 'active' : ''}`}
                    onClick={() => toggleAvailable(opt)}
                  >
                    {AVAILABLE_FOR_LABELS[opt]}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-sec">
              <div className="sec-row">
                <label className="sec-label">Map Coordinates (Nagpur)</label>
                <button type="button" className="link-btn" onClick={onStartPickOnMap}>
                  <Crosshair size={14} />
                  Pick exact pin on map
                </button>
              </div>
              <div className="two-col">
                <input className="field-input" value={lat} onChange={(e) => setLat(e.target.value)} aria-label="Latitude" />
                <input className="field-input" value={lng} onChange={(e) => setLng(e.target.value)} aria-label="Longitude" />
              </div>
            </div>

            <div className="two-col">
              <div>
                <label className="sec-label" htmlFor="add-address">Address</label>
                <input
                  id="add-address"
                  className="field-input"
                  placeholder="Street, landmark, metro station"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div>
                <label className="sec-label" htmlFor="add-photo">Photos (upload or URL)</label>
                <div className="photo-upload-row">
                  <label className="btn-secondary upload-lbl">
                    <ImagePlus size={14} />
                    {uploadingPhotos ? 'Uploading...' : 'Upload'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      hidden
                      disabled={uploadingPhotos}
                      onChange={async (e) => {
                        const picked = Array.from(e.target.files ?? []);
                        if (picked.length === 0) return;
                        setError(null);
                        setUploadingPhotos(true);
                        try {
                          const res = await api.uploadPhotos(picked);
                          setUploadedPhotos((prev) => [...prev, ...res.urls].slice(0, 6));
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Photo upload failed');
                        } finally {
                          setUploadingPhotos(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                  <input
                    id="add-photo"
                    className="field-input"
                    placeholder="or https://..."
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                  />
                </div>
                {uploadedPhotos.length > 0 && (
                  <div className="photo-thumbs">
                    {uploadedPhotos.map((u) => (
                      <div key={u} className="photo-thumb">
                        <img src={u} alt="Uploaded preview" />
                        <button
                          type="button"
                          aria-label="Remove photo"
                          onClick={() => setUploadedPhotos((prev) => prev.filter((x) => x !== u))}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="filter-sec">
              <div className="sec-label">Amenities</div>
              <div className="pill-wrap">
                {COMMON_AMENITIES.map((am) => (
                  <button
                    key={am}
                    type="button"
                    className={`pop-pill ${amenities.includes(am) ? 'active' : ''}`}
                    onClick={() => toggleAmenity(am)}
                  >
                    {formatAmenity(am)}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-sec">
              <label className="sec-label" htmlFor="add-desc">Notes / Description</label>
              <textarea
                id="add-desc"
                rows={2}
                className="field-input"
                placeholder="Floor, nearby metro/college, maintenance, etc."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="two-col">
              <input className="field-input" placeholder="Contact name (optional)" value={contactName} onChange={(e) => setContactName(e.target.value)} />
              <input className="field-input" placeholder="Phone (optional)" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
            </div>

            <label className="check-label">
              <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
              <span>Mark as verified owner/broker listing</span>
            </label>

            <div className="modal-foot">
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Saving...' : editingListing ? 'Update Listing' : 'Save to Nagpur Map'}
              </button>
            </div>
          </form>
        ) : (
          <div className="modal-body">
            <p className="import-hint">
              Paste your Nagpur JSON (`&#123; "listings": [...] &#125;` or array `[...]`). Listings with <code>locality_id</code> and <code>lat: null</code> automatically pin to that Nagpur locality.
            </p>
            <div className="import-upload-row">
              <label className="btn-secondary upload-lbl">
                <Upload size={15} />
                Choose .json file
                <input
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleJsonUpload(file);
                  }}
                />
              </label>
              <label className="check-label">
                <input type="checkbox" checked={clearSamples} onChange={(e) => setClearSamples(e.target.checked)} />
                <span>Remove sample entries on import (admin)</span>
              </label>
              <label className="check-label">
                <input type="checkbox" checked={useAsyncQueue} onChange={(e) => setUseAsyncQueue(e.target.checked)} />
                <span>Run in background queue (pg-boss)</span>
              </label>
            </div>

            <textarea
              className="json-editor"
              rows={13}
              spellCheck={false}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
            />

            <div className="modal-foot">
              <button type="button" className="btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="btn-primary" disabled={submitting} onClick={handleImportSubmit}>
                {submitting ? 'Importing...' : 'Import Listings'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
