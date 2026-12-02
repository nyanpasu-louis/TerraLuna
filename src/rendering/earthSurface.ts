import { LAND_RINGS, LAKE_RINGS } from '../data/earthLand';
import type { GeoPoint } from '../types/coordinates';
import { polylineToPath, type MercatorMap } from '../projection/mercator';

function toPoints(flat: number[]): GeoPoint[] {
  const points: GeoPoint[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    points.push({ lon: flat[i], lat: flat[i + 1] });
  }
  return points;
}

/** SVG path covering every Natural Earth land ring in unit space. */
export function buildLandPath(map: MercatorMap): string {
  return LAND_RINGS.map((ring) => polylineToPath(map, toPoints(ring), true)).join(' ');
}

/** SVG path covering the major inland water bodies. */
export function buildLakePath(map: MercatorMap): string {
  return LAKE_RINGS.map((ring) => polylineToPath(map, toPoints(ring), true)).join(' ');
}
