import type { ExpressionSpecification, StyleSpecification } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';

export type MapMode = 'light' | 'dark' | 'satellite';

const EMPTY_FC: FeatureCollection = { type: 'FeatureCollection', features: [] };

function listingColorExpr(role: 'site' | 'podium' | 'tower' | 'crown', isLight: boolean): ExpressionSpecification {
  const normalColor: ExpressionSpecification = [
    'match',
    ['get', 'partKind'],
    'lawn',
    isLight ? '#86efac' : '#166534',
    'wall',
    isLight ? '#f8fafc' : '#cbd5e1',
    'roof',
    isLight ? '#dc2626' : '#ef4444',
    'slab',
    [
      'match',
      ['get', 'propType'],
      'flat',
      isLight ? '#dbeafe' : '#93c5fd',
      'independent_house',
      isLight ? '#e2e8f0' : '#94a3b8',
      isLight ? '#ffedd5' : '#fed7aa',
    ],
    [
      'match',
      ['get', 'propType'],
      'flat',
      role === 'crown' ? (isLight ? '#38bdf8' : '#7dd3fc') : role === 'podium' ? (isLight ? '#1e3a8a' : '#1d4ed8') : isLight ? '#2563eb' : '#3b82f6',
      'independent_house',
      isLight ? '#0d9488' : '#14b8a6',
      role === 'crown' ? (isLight ? '#fbbf24' : '#fde68a') : role === 'podium' ? (isLight ? '#9a3412' : '#c2410c') : isLight ? '#ea580c' : '#f97316',
    ],
  ];

  const selectedColor: ExpressionSpecification = [
    'match',
    ['get', 'partKind'],
    'lawn',
    '#4ade80',
    'roof',
    '#f97316',
    'slab',
    '#fef9c3',
    'wall',
    '#ffffff',
    '#facc15',
  ];

  const hoverColor: ExpressionSpecification = [
    'match',
    ['get', 'partKind'],
    'lawn',
    '#86efac',
    'roof',
    '#ef4444',
    'slab',
    '#fef08a',
    'wall',
    '#f8fafc',
    '#fde047',
  ];

  return [
    'case',
    ['boolean', ['feature-state', 'sel'], false],
    selectedColor,
    ['boolean', ['feature-state', 'hov'], false],
    hoverColor,
    normalColor,
  ];
}

export function buildMapStyle(mode: MapMode, show3dBuildings: boolean): StyleSpecification {
  const isLight = mode === 'light';
  const isDark = mode === 'dark';
  const isSat = mode === 'satellite';

  const sources: StyleSpecification['sources'] = {
    omt: {
      type: 'vector',
      url: 'https://tiles.openfreemap.org/planet',
      attribution: '© OpenStreetMap contributors · OpenFreeMap',
    },
    'listing-3d': {
      type: 'geojson',
      data: EMPTY_FC,
      promoteId: 'id',
    },
  };

  if (isSat) {
    sources.sat = {
      type: 'raster',
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Imagery © Esri',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    };
  }

  const layers: StyleSpecification['layers'] = [
    {
      id: 'bg',
      type: 'background',
      paint: {
        'background-color': isLight ? '#f4f2ec' : isDark ? '#14171c' : '#0b0e12',
      },
    },
  ];

  if (isSat) {
    layers.push({
      id: 'sat-raster',
      type: 'raster',
      source: 'sat',
      paint: { 'raster-saturation': 0.05, 'raster-contrast': 0.06 },
    });
  } else {
    layers.push(
      {
        id: 'landcover',
        type: 'fill',
        source: 'omt',
        'source-layer': 'landcover',
        filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland', 'wetland']]],
        paint: {
          'fill-color': isLight ? '#e1eed8' : '#1b241f',
          'fill-opacity': isLight ? 0.85 : 0.75,
        },
      },
      {
        id: 'park',
        type: 'fill',
        source: 'omt',
        'source-layer': 'park',
        paint: {
          'fill-color': isLight ? '#cfe8c3' : '#1d2b22',
          'fill-opacity': 0.9,
        },
      },
      {
        id: 'water',
        type: 'fill',
        source: 'omt',
        'source-layer': 'water',
        paint: {
          'fill-color': isLight ? '#b4dbf8' : '#13273d',
        },
      },
      {
        id: 'waterway',
        type: 'line',
        source: 'omt',
        'source-layer': 'waterway',
        paint: {
          'line-color': isLight ? '#aad5f6' : '#152c44',
          'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 16, 4],
        },
      },
      {
        id: 'road-casing',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': isLight ? '#d8d3c8' : '#0b0d10',
          'line-width': [
            'interpolate',
            ['exponential', 1.5],
            ['zoom'],
            10,
            ['match', ['get', 'class'], ['motorway', 'trunk'], 3.2, ['primary', 'secondary'], 2.2, 0.8],
            17,
            ['match', ['get', 'class'], ['motorway', 'trunk'], 22, ['primary', 'secondary'], 16, ['tertiary', 'minor'], 11, 6],
          ],
        },
      },
      {
        id: 'road-fill',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service']]],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': [
            'match',
            ['get', 'class'],
            ['motorway', 'trunk'],
            isLight ? '#f9cf67' : '#80643b',
            ['primary', 'secondary'],
            isLight ? '#ffffff' : '#323844',
            isLight ? '#fbfaf7' : '#252a33',
          ],
          'line-width': [
            'interpolate',
            ['exponential', 1.5],
            ['zoom'],
            10,
            ['match', ['get', 'class'], ['motorway', 'trunk'], 2.2, ['primary', 'secondary'], 1.4, 0.5],
            17,
            ['match', ['get', 'class'], ['motorway', 'trunk'], 18, ['primary', 'secondary'], 13, ['tertiary', 'minor'], 8.5, 4.5],
          ],
        },
      },
      {
        id: 'rail',
        type: 'line',
        source: 'omt',
        'source-layer': 'transportation',
        filter: ['==', ['get', 'class'], 'rail'],
        paint: {
          'line-color': isLight ? '#b8b6b0' : '#4a505c',
          'line-width': 1.2,
          'line-dasharray': [4, 3],
        },
      },
    );
  }

  // Muted background city buildings so FindMyFlat 3D House & Building models stand out
  if (show3dBuildings && !isSat) {
    layers.push({
      id: 'buildings-3d',
      type: 'fill-extrusion',
      source: 'omt',
      'source-layer': 'building',
      minzoom: 13.2,
      paint: {
        'fill-extrusion-color': isLight ? '#dfdbd2' : '#1d2129',
        'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': isLight ? 0.45 : 0.58,
      },
    });
  }

  // Distinct FindMyFlat 3D House & Building Models
  layers.push(
    {
      id: 'listing-site-fill',
      type: 'fill',
      source: 'listing-3d',
      filter: ['==', ['get', 'role'], 'site'],
      paint: {
        'fill-color': listingColorExpr('site', isLight),
        'fill-opacity': [
          'case',
          ['boolean', ['feature-state', 'sel'], false],
          0.3,
          ['boolean', ['feature-state', 'hov'], false],
          0.24,
          0.14,
        ],
      },
    },
    {
      id: 'listing-site-line',
      type: 'line',
      source: 'listing-3d',
      filter: ['==', ['get', 'role'], 'site'],
      paint: {
        'line-color': listingColorExpr('site', isLight),
        'line-width': [
          'case',
          ['boolean', ['feature-state', 'sel'], false],
          3,
          ['boolean', ['feature-state', 'hov'], false],
          2.5,
          1.6,
        ],
        'line-opacity': 0.95,
      },
    },
  );

  if (show3dBuildings) {
    layers.push(
      {
        id: 'listing-3d-podium',
        type: 'fill-extrusion',
        source: 'listing-3d',
        filter: ['==', ['get', 'role'], 'podium'],
        paint: {
          'fill-extrusion-color': listingColorExpr('podium', isLight),
          'fill-extrusion-base': ['get', 'b'],
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-opacity': 0.96,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      {
        id: 'listing-3d-tower',
        type: 'fill-extrusion',
        source: 'listing-3d',
        filter: ['==', ['get', 'role'], 'tower'],
        paint: {
          'fill-extrusion-color': listingColorExpr('tower', isLight),
          'fill-extrusion-base': ['get', 'b'],
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-opacity': 0.97,
          'fill-extrusion-vertical-gradient': true,
        },
      },
      {
        id: 'listing-3d-crown',
        type: 'fill-extrusion',
        source: 'listing-3d',
        filter: ['==', ['get', 'role'], 'crown'],
        paint: {
          'fill-extrusion-color': listingColorExpr('crown', isLight),
          'fill-extrusion-base': ['get', 'b'],
          'fill-extrusion-height': ['get', 'h'],
          'fill-extrusion-opacity': 0.99,
          'fill-extrusion-vertical-gradient': true,
        },
      },
    );
  }

  // Labels above buildings
  layers.push(
    {
      id: 'lbl-road',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'transportation_name',
      minzoom: 12.5,
      filter: ['in', ['get', 'class'], ['literal', ['motorway', 'trunk', 'primary', 'secondary', 'tertiary']]],
      layout: {
        'symbol-placement': 'line',
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Regular'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12.5, 10, 17, 13],
        'text-max-angle': 30,
      },
      paint: {
        'text-color': isLight ? '#5a5f66' : '#d5d8de',
        'text-halo-color': isLight ? 'rgba(255,255,255,0.92)' : 'rgba(12,14,18,0.9)',
        'text-halo-width': 1.5,
      },
    },
    {
      id: 'lbl-place',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'place',
      minzoom: 10,
      filter: ['in', ['get', 'class'], ['literal', ['suburb', 'neighbourhood', 'quarter', 'village', 'town', 'city']]],
      layout: {
        'text-field': ['coalesce', ['get', 'name:en'], ['get', 'name']],
        'text-font': ['Noto Sans Bold'],
        'text-size': ['match', ['get', 'class'], ['city', 'town'], 14, 11.5],
        'text-letter-spacing': 0.04,
      },
      paint: {
        'text-color': isLight ? '#3b4252' : '#eef1f6',
        'text-halo-color': isLight ? 'rgba(255,255,255,0.95)' : 'rgba(10,12,16,0.9)',
        'text-halo-width': 1.6,
      },
    },
    {
      id: 'lbl-transit',
      type: 'symbol',
      source: 'omt',
      'source-layer': 'poi',
      minzoom: 12.5,
      filter: ['in', ['get', 'class'], ['literal', ['railway']]],
      layout: {
        'text-field': ['concat', 'M · ', ['coalesce', ['get', 'name:en'], ['get', 'name']]],
        'text-font': ['Noto Sans Bold'],
        'text-size': 10.5,
      },
      paint: {
        'text-color': isLight ? '#1a73e8' : '#7cb2ff',
        'text-halo-color': isLight ? 'rgba(255,255,255,0.95)' : 'rgba(10,12,16,0.92)',
        'text-halo-width': 1.5,
      },
    },
  );

  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources,
    layers,
  };
}
