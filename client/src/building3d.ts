import type { Feature, FeatureCollection, Polygon } from 'geojson';
import type { Listing, PropertyType } from '@findmyflat/shared';

type PartRole = 'site' | 'podium' | 'tower' | 'crown';

export interface BuildingPartProps {
  id: string;
  title: string;
  role: PartRole;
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
  return (Math.abs(h) % 5) * 7 - 14; // -14 to +14 degrees slight natural orientation
}

export function buildListings3DGeoJSON(listings: Listing[]): FeatureCollection<Polygon, BuildingPartProps> {
  const features: Feature<Polygon, BuildingPartProps>[] = [];

  for (const l of listings) {
    const angle = hashRotation(l.id);
    const makePart = (
      role: PartRole,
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
        propType: l.type,
        b,
        h,
      },
      geometry: metersToPolygon(l.lng, l.lat, cx, cy, w, d, angle),
    });

    if (l.type === 'flat') {
      const bhk = l.bhk ?? 2;
      const towerH = Math.min(48, 22 + bhk * 6 + ((l.area_sqft ?? 900) > 1200 ? 6 : 0));
      features.push(
        makePart('site', 0, 0, 48, 40, 0, 0),
        makePart('podium', 0, 0, 34, 26, 0, 7),
        makePart('tower', -3, 2, 22, 16, 7, towerH),
        makePart('tower', 9, -4, 11, 14, 7, Math.round(towerH * 0.78)),
        makePart('crown', -3, 2, 12, 9, towerH, towerH + 6),
      );
    } else if (l.type === 'independent_house') {
      features.push(
        makePart('site', 0, 0, 36, 32, 0, 0),
        makePart('podium', 0, 0, 24, 20, 0, 6),
        makePart('tower', -2, 1, 15, 13, 6, 13),
        makePart('crown', -2, 1, 9, 8, 13, 17),
      );
    } else {
      // room, pg, studio_1rk — stepped co-living / studio block
      const hMain = l.type === 'pg' ? 22 : 17;
      features.push(
        makePart('site', 0, 0, 32, 28, 0, 0),
        makePart('podium', 0, 0, 22, 18, 0, 5),
        makePart('tower', -3, 0, 12, 14, 5, hMain),
        makePart('tower', 5, 3, 9, 9, 5, hMain - 4),
        makePart('crown', -3, 0, 7, 7, hMain, hMain + 4),
      );
    }
  }

  return { type: 'FeatureCollection', features };
}
