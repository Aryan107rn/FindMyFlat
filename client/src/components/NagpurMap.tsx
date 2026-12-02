import { useCallback, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { formatPinPrice, NAGPUR_CITY, type Listing, type NagpurLocality } from '@findmyflat/shared';
import { buildMapStyle, type MapMode } from '../mapStyle';
import { buildListings3DGeoJSON } from '../building3d';
import { Compass, Layers, LocateFixed, Minus, Plus, Sun, Moon, Satellite } from 'lucide-react';

interface NagpurMapProps {
  listings: Listing[];
  focusedLocality: NagpurLocality | null;
  selectedId: string | null;
  hoveredId: string | null;
  mapMode: MapMode;
  onMapModeChange: (mode: MapMode) => void;
  onSelectListing: (id: string) => void;
  onHoverListing: (id: string | null) => void;
  flyTarget: { lat: number; lng: number; zoom?: number; ts: number } | null;
  pickLocationMode: boolean;
  onPickLocation?: (coords: { lat: number; lng: number }) => void;
  drawerOpen: boolean;
}

const LISTING_3D_LAYERS = ['listing-3d-crown', 'listing-3d-tower', 'listing-3d-podium', 'listing-site-fill'] as const;

function getMapPadding(drawerOpen: boolean) {
  const isMobile = window.innerWidth <= 768;
  return isMobile
    ? { top: 96, bottom: 200, left: 16, right: 16 }
    : { top: 80, bottom: 28, left: drawerOpen ? 404 : 24, right: 64 };
}

export function NagpurMap({
  listings,
  focusedLocality,
  selectedId,
  hoveredId,
  mapMode,
  onMapModeChange,
  onSelectListing,
  onHoverListing,
  flyTarget,
  pickLocationMode,
  onPickLocation,
  drawerOpen,
}: NagpurMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Map<string, { marker: maplibregl.Marker; btn: HTMLButtonElement }>>(new Map());
  const areaMarkerRef = useRef<maplibregl.Marker | null>(null);
  const [is3d, setIs3d] = useState(true);
  const [layersOpen, setLayersOpen] = useState(false);

  const listingsRef = useRef(listings);
  const selectedRef = useRef(selectedId);
  const hoveredRef = useRef(hoveredId);
  const onSelectRef = useRef(onSelectListing);
  const onHoverRef = useRef(onHoverListing);
  const onPickRef = useRef(onPickLocation);
  const pickModeRef = useRef(pickLocationMode);
  listingsRef.current = listings;
  selectedRef.current = selectedId;
  hoveredRef.current = hoveredId;
  onSelectRef.current = onSelectListing;
  onHoverRef.current = onHoverListing;
  onPickRef.current = onPickLocation;
  pickModeRef.current = pickLocationMode;

  const sync3DDataAndStates = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const src = map.getSource('listing-3d') as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData(buildListings3DGeoJSON(listingsRef.current));
    for (const item of listingsRef.current) {
      map.setFeatureState(
        { source: 'listing-3d', id: item.id },
        {
          sel: item.id === selectedRef.current,
          hov: item.id === hoveredRef.current && item.id !== selectedRef.current,
        },
      );
    }
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const isMobile = window.innerWidth <= 768;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildMapStyle(mapMode, true),
      center: NAGPUR_CITY.center,
      zoom: isMobile ? 11.4 : NAGPUR_CITY.zoom,
      pitch: isMobile ? 25 : 44,
      bearing: -10,
      maxPitch: 68,
      attributionControl: { compact: true },
    });
    map.setPadding(getMapPadding(drawerOpen));
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 90 }), 'bottom-left');

    map.on('style.load', () => {
      sync3DDataAndStates();
    });

    for (const layerId of LISTING_3D_LAYERS) {
      map.on('click', layerId, (e) => {
        if (pickModeRef.current) return;
        const id = e.features?.[0]?.properties?.id;
        if (typeof id === 'string') {
          e.preventDefault();
          onSelectRef.current(id);
        }
      });
      map.on('mousemove', layerId, (e) => {
        if (pickModeRef.current) return;
        map.getCanvas().style.cursor = 'pointer';
        const id = e.features?.[0]?.properties?.id;
        if (typeof id === 'string') onHoverRef.current(id);
      });
      map.on('mouseleave', layerId, () => {
        if (!pickModeRef.current) map.getCanvas().style.cursor = '';
        onHoverRef.current(null);
      });
    }

    map.on('click', (e) => {
      if (pickModeRef.current && onPickRef.current) {
        onPickRef.current({
          lat: Number(e.lngLat.lat.toFixed(6)),
          lng: Number(e.lngLat.lng.toFixed(6)),
        });
      }
    });

    mapRef.current = map;
    return () => {
      for (const { marker } of markersRef.current.values()) marker.remove();
      markersRef.current.clear();
      areaMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      padding: getMapPadding(drawerOpen),
      duration: 320,
    });
  }, [drawerOpen]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(buildMapStyle(mapMode, is3d));
  }, [mapMode, is3d]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = pickLocationMode ? 'crosshair' : '';
  }, [pickLocationMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTarget) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cam = {
      center: [flyTarget.lng, flyTarget.lat] as [number, number],
      zoom: flyTarget.zoom ?? 15.4,
      pitch: is3d ? 54 : 0,
      bearing: is3d ? -14 : 0,
      padding: getMapPadding(drawerOpen),
      duration: 950,
      curve: 1.35,
      essential: true,
    };
    if (prefersReduced) map.jumpTo(cam);
    else map.flyTo(cam);
  }, [flyTarget, is3d, drawerOpen]);

  // Focused Nagpur locality badge on map
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    areaMarkerRef.current?.remove();
    areaMarkerRef.current = null;
    if (!focusedLocality) return;

    const el = document.createElement('div');
    el.className = 'area-focus-pin';
    el.innerHTML = `<span class="area-pulse"></span><span class="area-pill">${focusedLocality.name}</span>`;
    areaMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'center' })
      .setLngLat([focusedLocality.lng, focusedLocality.lat])
      .addTo(map);
  }, [focusedLocality]);

  // Sync listing price pins & 3D building models
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    sync3DDataAndStates();

    const incomingIds = new Set(listings.map((l) => l.id));
    for (const [id, entry] of markersRef.current.entries()) {
      if (!incomingIds.has(id)) {
        entry.marker.remove();
        markersRef.current.delete(id);
      }
    }

    for (const listing of listings) {
      const existing = markersRef.current.get(listing.id);
      const label = formatPinPrice(listing.rent);
      const isRoom = listing.type === 'room' || listing.type === 'pg' || listing.type === 'studio_1rk';
      const catClass = isRoom ? 'pin-room' : listing.type === 'independent_house' ? 'pin-house' : 'pin-buy';

      if (existing) {
        existing.marker.setLngLat([listing.lng, listing.lat]);
        existing.btn.className = `map-pin ${catClass}`;
        existing.btn.dataset.id = listing.id;
        existing.btn.innerHTML = `<span class="pin-dot"></span><span class="pin-price">${label}</span>`;
      } else {
        const wrap = document.createElement('div');
        wrap.className = 'map-pin-wrap';

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `map-pin ${catClass}`;
        btn.dataset.id = listing.id;
        btn.setAttribute('aria-label', `${listing.title} (${label})`);
        btn.innerHTML = `<span class="pin-dot"></span><span class="pin-price">${label}</span>`;
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onSelectRef.current(listing.id);
        });
        btn.addEventListener('mouseenter', () => onHoverRef.current(listing.id));
        btn.addEventListener('mouseleave', () => onHoverRef.current(null));

        wrap.appendChild(btn);
        const marker = new maplibregl.Marker({ element: wrap, anchor: 'bottom', offset: [0, -14] })
          .setLngLat([listing.lng, listing.lat])
          .addTo(map);
        markersRef.current.set(listing.id, { marker, btn });
      }
    }
  }, [listings, sync3DDataAndStates]);

  // Sync hover/selection state across both price pins & 3D buildings
  useEffect(() => {
    const map = mapRef.current;
    for (const [id, { btn }] of markersRef.current.entries()) {
      btn.classList.toggle('is-selected', id === selectedId);
      btn.classList.toggle('is-hovered', id === hoveredId && id !== selectedId);
    }
    if (map?.getSource('listing-3d')) {
      for (const item of listingsRef.current) {
        map.setFeatureState(
          { source: 'listing-3d', id: item.id },
          {
            sel: item.id === selectedId,
            hov: item.id === hoveredId && item.id !== selectedId,
          },
        );
      }
    }
  }, [selectedId, hoveredId]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: NAGPUR_CITY.center,
      zoom: NAGPUR_CITY.zoom,
      pitch: is3d ? 44 : 0,
      bearing: is3d ? -10 : 0,
      padding: getMapPadding(drawerOpen),
      duration: 900,
      essential: true,
    });
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        mapRef.current?.flyTo({
          center: [pos.coords.longitude, pos.coords.latitude],
          zoom: 15,
          duration: 900,
          essential: true,
        });
      },
      () => {
        handleRecenter();
      },
    );
  };

  const handleToggle3d = () => {
    const next = !is3d;
    setIs3d(next);
    mapRef.current?.easeTo({ pitch: next ? 46 : 0, bearing: next ? -10 : 0, duration: 500 });
  };

  return (
    <div className={`map-shell ${drawerOpen ? 'drawer-open' : ''}`}>
      <div ref={containerRef} className="map-canvas" />

      {pickLocationMode && (
        <div className="pick-banner">
          Click anywhere on the Nagpur map to set the exact pin location
        </div>
      )}

      <div className="map-controls">
        <div className="layers-wrap">
          {layersOpen && (
            <div className="layers-popover" role="menu">
              <button
                type="button"
                className={mapMode === 'light' ? 'active' : ''}
                onClick={() => {
                  onMapModeChange('light');
                  setLayersOpen(false);
                }}
              >
                <Sun size={15} />
                <span>Map</span>
              </button>
              <button
                type="button"
                className={mapMode === 'dark' ? 'active' : ''}
                onClick={() => {
                  onMapModeChange('dark');
                  setLayersOpen(false);
                }}
              >
                <Moon size={15} />
                <span>Dark</span>
              </button>
              <button
                type="button"
                className={mapMode === 'satellite' ? 'active' : ''}
                onClick={() => {
                  onMapModeChange('satellite');
                  setLayersOpen(false);
                }}
              >
                <Satellite size={15} />
                <span>Satellite</span>
              </button>
            </div>
          )}
          <button
            type="button"
            className="ctl-btn"
            title="Map style"
            aria-label="Map style"
            onClick={() => setLayersOpen((o) => !o)}
          >
            <Layers size={18} />
          </button>
        </div>

        <button type="button" className="ctl-btn" title="My location" aria-label="My location" onClick={handleLocateMe}>
          <LocateFixed size={18} />
        </button>

        <button type="button" className="ctl-btn" title="Recenter Nagpur" aria-label="Recenter Nagpur" onClick={handleRecenter}>
          <Compass size={18} />
        </button>

        <button
          type="button"
          className={`ctl-btn ctl-text ${is3d ? 'active' : ''}`}
          title="Toggle 2D / 3D"
          aria-label="Toggle 2D or 3D"
          onClick={handleToggle3d}
        >
          {is3d ? '3D' : '2D'}
        </button>

        <div className="zoom-group">
          <button type="button" className="ctl-btn" title="Zoom in" aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn({ duration: 280 })}>
            <Plus size={18} />
          </button>
          <button type="button" className="ctl-btn" title="Zoom out" aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut({ duration: 280 })}>
            <Minus size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
