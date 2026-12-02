import type { GeoPoint } from '../types/coordinates';
import { clamp, deg2rad, normalize180, rad2deg } from '../astronomy/coordinateTransform';

/**
 * Spherical Mercator projection.
 *
 *   x = R * lambda
 *   y = R * ln[ tan(pi/4 + phi/2) ]
 *
 * The map window is fixed to the full 360 deg of longitude and a configurable
 * latitude band (default +/-85 deg) so the singularity at the poles is avoided.
 */

/** Forward Mercator ordinate for a latitude, in radians of "R". */
export function mercatorY(latDeg: number): number {
  const phi = deg2rad(latDeg);
  return Math.log(Math.tan(Math.PI / 4 + phi / 2));
}

/** Inverse Mercator ordinate. */
export function inverseMercatorY(y: number): number {
  return rad2deg(2 * Math.atan(Math.exp(y)) - Math.PI / 2);
}

export interface MercatorMap {
  /** Width of the map in unit space (longitude span of 360 deg). */
  width: number;
  /** Height of the map in unit space (latitude band). */
  height: number;
  minLat: number;
  maxLat: number;
  xForLon(lonDeg: number): number;
  yForLat(latDeg: number): number;
  lonForX(x: number): number;
  latForY(y: number): number;
  project(point: GeoPoint): { x: number; y: number };
  unproject(x: number, y: number): GeoPoint;
}

export function createMercatorMap(
  width: number,
  height: number,
  minLat: number,
  maxLat: number,
): MercatorMap {
  const yTop = mercatorY(maxLat);
  const yBottom = mercatorY(minLat);
  const ySpan = yTop - yBottom;

  const xForLon = (lonDeg: number) => ((lonDeg + 180) / 360) * width;
  const yForLat = (latDeg: number) => ((yTop - mercatorY(latDeg)) / ySpan) * height;
  const lonForX = (x: number) => (x / width) * 360 - 180;
  const latForY = (y: number) => {
    const yProj = yTop - (y / height) * ySpan;
    return inverseMercatorY(yProj);
  };

  return {
    width,
    height,
    minLat,
    maxLat,
    xForLon,
    yForLat,
    lonForX,
    latForY,
    project: (point) => ({ x: xForLon(point.lon), y: yForLat(point.lat) }),
    unproject: (x, y) => ({ lon: lonForX(x), lat: latForY(y) }),
  };
}

/** Latitudes at or beyond this are treated as the pole itself. */
const POLE_LAT_DEG = 89.5;

/**
 * Unwrap a sequence of longitudes so that consecutive values never jump by more
 * than 180 deg. This lets a polyline cross the antimeridian without drawing a
 * spurious line across the whole map; combined with the renderer's three
 * horizontally shifted copies the seam is seamless.
 *
 * Rings that touch a pole (e.g. Antarctica) carry an edge along the antimeridian
 * at |lat| = 90, where every longitude denotes the same point. That edge must
 * keep its full 360 deg span: collapsing it would make the ring close straight
 * across the map and flood the wrong area.
 */
export function unwrapLongitudes(points: GeoPoint[]): number[] {
  if (points.length === 0) return [];
  const result: number[] = [points[0].lon];
  for (let i = 1; i < points.length; i += 1) {
    const previous = result[i - 1];
    const delta = points[i].lon - points[i - 1].lon;
    const touchesPole =
      Math.abs(points[i].lat) >= POLE_LAT_DEG ||
      Math.abs(points[i - 1].lat) >= POLE_LAT_DEG;
    result.push(previous + (touchesPole ? delta : normalize180(delta)));
  }
  return result;
}

function formatCoord(value: number): string {
  return value.toFixed(2);
}

/** Build an SVG path for a geographic polyline in unit space. */
export function polylineToPath(
  map: MercatorMap,
  points: GeoPoint[],
  close = false,
): string {
  if (points.length < 2) return '';
  const lonUnwrapped = unwrapLongitudes(points);
  let d = '';
  for (let i = 0; i < points.length; i += 1) {
    const x = map.xForLon(lonUnwrapped[i]);
    const y = map.yForLat(clamp(points[i].lat, map.minLat, map.maxLat));
    d += `${i === 0 ? 'M' : 'L'}${formatCoord(x)} ${formatCoord(y)}`;
    if (i !== points.length - 1) d += ' ';
  }
  if (close) d += ' Z';
  return d;
}

/** Build an SVG path for a raw (already unwrapped) longitude/latitude list. */
export function unwrappedPolylineToPath(
  map: MercatorMap,
  longitudes: number[],
  latitudes: number[],
): string {
  if (longitudes.length < 2) return '';
  let d = '';
  for (let i = 0; i < longitudes.length; i += 1) {
    const x = map.xForLon(longitudes[i]);
    const y = map.yForLat(clamp(latitudes[i], map.minLat, map.maxLat));
    d += `${i === 0 ? 'M' : 'L'}${formatCoord(x)} ${formatCoord(y)}`;
    if (i !== longitudes.length - 1) d += ' ';
  }
  return d;
}
