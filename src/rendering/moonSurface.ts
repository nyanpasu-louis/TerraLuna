import { MOON_MARE_RINGS } from '../data/moonMaria';
import { CRATERS, type LunarCrater } from '../data/moonCraters';
import type { GeoPoint } from '../types/coordinates';
import { clamp, deg2rad } from '../astronomy/coordinateTransform';
import { polylineToPath, unwrapLongitudes, type MercatorMap } from '../projection/mercator';

function toPoints(flat: number[]): GeoPoint[] {
  const points: GeoPoint[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    points.push({ lon: flat[i], lat: flat[i + 1] });
  }
  return points;
}

/** Mare silhouettes: the dissolved USGS mare units, one closed ring per mare. */
export function buildMarePath(map: MercatorMap): string {
  return MOON_MARE_RINGS.map((ring) => polylineToPath(map, toPoints(ring), true)).join(' ');
}

/**
 * Outline path for one ring, skipping the edge where the source geologic map
 * was cut by its Mercator layout (+-57 deg), which is not a real contact.
 */
function outlinePath(map: MercatorMap, ring: number[], cutLat: number): string {
  const points = toPoints(ring);
  if (points.length < 3) return '';
  const longitudes = unwrapLongitudes(points);
  const projected = points.map((point, index) => ({
    x: map.xForLon(longitudes[index]).toFixed(2),
    y: map.yForLat(clamp(point.lat, map.minLat, map.maxLat)).toFixed(2),
    cut: Math.abs(point.lat) >= cutLat,
  }));

  const parts: string[] = [];
  let run: string[] = [];
  const flush = () => {
    if (run.length >= 2) parts.push(run.join(''));
    run = [];
  };

  for (let i = 0; i < projected.length; i += 1) {
    const from = projected[i];
    const to = projected[(i + 1) % projected.length];
    if (from.cut && to.cut) {
      flush();
      continue;
    }
    if (run.length === 0) run.push(`M${from.x} ${from.y}`);
    run.push(`L${to.x} ${to.y}`);
  }
  flush();
  return parts.join(' ');
}

/** Mare outlines. */
export function buildMareOutlinePath(map: MercatorMap): string {
  return MOON_MARE_RINGS.map((ring) => outlinePath(map, ring, 56.9))
    .filter(Boolean)
    .join(' ');
}

/**
 * A circle of angular radius `rDeg` around (lon, lat) sampled in geographic
 * coordinates. The longitude extent is scaled by 1/cos(lat) so the feature is
 * a true circle on the sphere (and therefore also on the conformal Mercator
 * map).
 */
function circleRing(crater: LunarCrater): GeoPoint[] {
  const cosLat = Math.max(0.09, Math.cos(deg2rad(crater.lat)));
  const rx = crater.r / cosLat;
  const segments = crater.r < 0.35 ? 10 : crater.r < 0.9 ? 14 : crater.r < 2 ? 20 : 28;
  const points: GeoPoint[] = [];
  for (let i = 0; i < segments; i += 1) {
    const t = (i / segments) * Math.PI * 2;
    points.push({
      lon: crater.lon + rx * Math.cos(t),
      lat: crater.lat + crater.r * Math.sin(t),
    });
  }
  return points;
}

export interface CraterPaths {
  faint: string;
  minor: string;
  major: string;
}

/** Crater rims split into three weight classes by angular radius. */
export function buildCraterPaths(map: MercatorMap): CraterPaths {
  const paths: CraterPaths = { faint: '', minor: '', major: '' };
  for (const crater of CRATERS) {
    if (Math.abs(crater.lat) > 88) continue;
    const cosLat = Math.max(0.09, Math.cos(deg2rad(crater.lat)));
    const rx = crater.r / cosLat;
    const ring = circleRing(crater);
    const bucket: keyof CraterPaths =
      crater.r >= 0.9 ? 'major' : crater.r >= 0.35 ? 'minor' : 'faint';
    paths[bucket] += polylineToPath(map, ring, true);
    // Craters that straddle the antimeridian get a wrapped second copy.
    if (crater.lon + rx > 180) {
      paths[bucket] += polylineToPath(
        map,
        ring.map((point) => ({ lon: point.lon - 360, lat: point.lat })),
        true,
      );
    } else if (crater.lon - rx < -180) {
      paths[bucket] += polylineToPath(
        map,
        ring.map((point) => ({ lon: point.lon + 360, lat: point.lat })),
        true,
      );
    }
  }
  return paths;
}

/** Crater, ray count and how many crater radii the rays reach out to. */
const RAY_CRATERS: Array<{ name: string; rays: number; reach: number }> = [
  { name: 'Tycho', rays: 34, reach: 5.5 },
  { name: 'Copernicus', rays: 22, reach: 3.2 },
  { name: 'Kepler', rays: 16, reach: 2.8 },
  { name: 'Aristarchus', rays: 14, reach: 2.6 },
  { name: 'Proclus', rays: 16, reach: 2.6 },
  { name: 'Giordano Bruno', rays: 14, reach: 3.2 },
  { name: 'Glushko', rays: 12, reach: 2.6 },
  { name: 'Jackson', rays: 14, reach: 3 },
  { name: 'Lichtenberg', rays: 12, reach: 2.4 },
  { name: 'Dionysius', rays: 10, reach: 2.2 },
];

/** Faint bright-ejecta ray systems for the iconic bright-ray craters. */
export function buildCraterRayPath(map: MercatorMap): string {
  const byName = new Map(CRATERS.map((crater) => [crater.name, crater]));
  const parts: string[] = [];
  for (const ray of RAY_CRATERS) {
    const crater = byName.get(ray.name);
    if (!crater) continue;
    const cosLat = Math.max(0.12, Math.cos(deg2rad(crater.lat)));
    const inner = crater.r * 1.15;
    for (let i = 0; i < ray.rays; i += 1) {
      const angle = (i / ray.rays) * Math.PI * 2 + crater.lon * 0.017;
      const variance = 0.7 + ((i * 37) % 100) / 180;
      const outer = inner + crater.r * ray.reach * variance;
      const start = map.project({
        lon: crater.lon + (inner * Math.cos(angle)) / cosLat,
        lat: crater.lat + inner * Math.sin(angle),
      });
      const end = map.project({
        lon: crater.lon + (outer * Math.cos(angle)) / cosLat,
        lat: crater.lat + outer * Math.sin(angle),
      });
      parts.push(
        `M${start.x.toFixed(2)} ${start.y.toFixed(2)}L${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
      );
    }
  }
  return parts.join(' ');
}
