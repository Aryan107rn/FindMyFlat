import type { Feature, FeatureCollection, Polygon } from 'geojson';
import type { Listing, PropertyType } from '@findmyflat/shared';

export type PartRole = 'site' | 'podium' | 'tower' | 'crown';
export type PartKind = 'site' | 'lawn' | 'wall' | 'podium' | 'tower' | 'slab' | 'roof' | 'crown';

export interface BuildingPartProps {
  id: string;
  title: string;
  role: PartRole;
  partKind: PartKind;
  propType: PropertyType;
  h: number;
  b: number;
}

function metersToPolygon(
  lng: number,
  lat: number,
  cx: number,
  cy: number,
  w: number,
  d: number,
  angleDeg = 0,
): Polygon {
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((lat * Math.PI) / 180);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const hw = w / 2;
  const hd = d / 2;
  const corners: [number, number][] = [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
    [-hw, -hd],
  ];

  const ring = corners.map(([lx, ly]): [number, number] => {
    const rx = cx + lx * cos - ly * sin;
    const ry = cy + lx * sin + ly * cos;
    return [
      Number((lng + rx / mPerDegLng).toFixed(7)),
      Number((lat + ry / mPerDegLat).toFixed(7)),
    ];
  });

  return { type: 'Polygon', coordinates: [ring] };
}

function hashRotation(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 5) * 6 - 12;
}

export function buildListings3DGeoJSON(listings: Listing[]): FeatureCollection<Polygon, BuildingPartProps> {
  const features: Feature<Polygon, BuildingPartProps>[] = [];

  for (const l of listings) {
    const angle = hashRotation(l.id);
    const makePart = (
      role: PartRole,
      partKind: PartKind,
      cx: number,
      cy: number,
      w: number,
      d: number,
      b: number,
      h: number,
    ): Feature<Polygon, BuildingPartProps> => ({
      type: 'Feature',
      id: l.id,
      properties: {
        id: l.id,
        title: l.title,
        role,
        partKind,
        propType: l.type,
        b,
        h,
      },
      geometry: metersToPolygon(l.lng, l.lat, cx, cy, w, d, angle),
    });

    if (l.type === 'flat') {
      // Multi-storey residential apartment building with lobby canopy, balcony floor slabs & penthouse
      const bhk = l.bhk ?? 2;
      const floors = Math.min(10, 5 + bhk + ((l.area_sqft ?? 900) > 1200 ? 1 : 0));
      const floorH = 3.8;
      const lobbyH = 5.5;
      const topH = lobbyH + floors * floorH;

      features.push(
        makePart('site', 'site', 0, 0, 50, 42, 0, 0),
        makePart('podium', 'lawn', 0, 0, 44, 36, 0, 0.4),
        // Ground-floor podium + entrance canopy
        makePart('podium', 'podium', 0, 0, 34, 24, 0.4, lobbyH),
        makePart('podium', 'slab', 0, -14, 12, 6, 3.6, 4.4),
        // Main glazed apartment tower core
        makePart('tower', 'tower', -2, 1, 22, 16, lobbyH, topH),
        // Side residential wing
        makePart('tower', 'tower', 10, -2, 10, 14, lobbyH, topH - floorH * 2),
      );

      // Horizontal balcony/floor slabs every storey for realistic building silhouette
      for (let f = 1; f < floors; f++) {
        const z = lobbyH + f * floorH;
        features.push(makePart('tower', 'slab', -2, 1, 24.4, 18.2, z - 0.55, z));
        if (f < floors - 2) {
          features.push(makePart('tower', 'slab', 10, -2, 11.8, 15.6, z - 0.55, z));
        }
      }

      // Rooftop elevator bulkhead & pergola crown
      features.push(
        makePart('crown', 'crown', -2, 1, 13, 9, topH, topH + 3.2),
        makePart('crown', 'slab', -2, 1, 14.5, 10.5, topH + 3.2, topH + 4.0),
      );
    } else if (l.type === 'independent_house') {
      // Detailed 3D House: green garden lawn, perimeter compound wall, cream walls, porch, 7-step pitched terracotta roof & chimney
      features.push(
        makePart('site', 'site', 0, 0, 42, 38, 0, 0),
        makePart('podium', 'lawn', 0, 0, 38, 34, 0, 0.4),
        // Compound wall segments (front gate gap on -y side)
        makePart('podium', 'wall', -18.2, 0, 1.2, 34, 0.4, 2.2),
        makePart('podium', 'wall', 18.2, 0, 1.2, 34, 0.4, 2.2),
        makePart('podium', 'wall', 0, 16.4, 37.6, 1.2, 0.4, 2.2),
        makePart('podium', 'wall', -11.5, -16.4, 14.6, 1.2, 0.4, 2.2),
        makePart('podium', 'wall', 11.5, -16.4, 14.6, 1.2, 0.4, 2.2),
        // House plinth & cream walls
        makePart('podium', 'slab', 0, 1, 24, 20, 0.4, 1.2),
        makePart('tower', 'wall', 0, 1, 21, 17, 1.2, 7.6),
        // Front porch & veranda overhang
        makePart('podium', 'wall', 0, -9.5, 10, 5, 1.2, 5.2),
        makePart('tower', 'roof', 0, -9.5, 11.4, 6, 5.2, 6.2),
      );

      // 7-step pitched hipped terracotta roof
      const steps = 7;
      for (let i = 0; i < steps; i++) {
        const b = 7.6 + i * 0.85;
        const h = b + 0.85;
        const shrink = i * 2.5;
        features.push(makePart('crown', 'roof', 0, 1, Math.max(4, 23.4 - shrink), Math.max(3, 19.4 - shrink), b, h));
      }

      // Chimney stack
      features.push(makePart('crown', 'wall', 6, 4.5, 2.4, 2.4, 10.5, 15.2));
    } else {
      // Room / PG / 1 RK: Compact modern co-living building with entrance awning, balcony bands & rooftop pergola
      const floors = l.type === 'pg' ? 5 : 4;
      const floorH = 3.6;
      const topH = 4.5 + floors * floorH;

      features.push(
        makePart('site', 'site', 0, 0, 36, 32, 0, 0),
        makePart('podium', 'lawn', 0, 0, 32, 28, 0, 0.35),
        makePart('podium', 'podium', 0, 0, 22, 18, 0.35, 4.5),
        makePart('tower', 'tower', -2, 0, 14, 15, 4.5, topH),
        makePart('tower', 'tower', 6.5, 2.5, 8, 10, 4.5, topH - floorH),
      );

      for (let f = 1; f < floors; f++) {
        const z = 4.5 + f * floorH;
        features.push(makePart('tower', 'slab', -2, 0, 15.6, 16.6, z - 0.45, z));
      }

      features.push(makePart('crown', 'crown', -2, 0, 8, 7, topH, topH + 3.0));
    }
  }

  return { type: 'FeatureCollection', features };
}
