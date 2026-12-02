import type { GeoPoint } from '../types/coordinates';
import { clampUnit, deg2rad, normalize180, rad2deg } from './coordinateTransform';

/**
 * Generic illumination maths shared by the Earth and Moon maps.
 *
 * Everything here depends only on the *subsolar point* of the body in its own
 * body-fixed frame, so the same code serves both bodies while each keeps its
 * own coordinate system.
 */

export interface IlluminationProfile {
  /** Latitude of the point where the Sun is at the zenith (deg). */
  subsolarLatDeg: number;
  /** Longitude of the point where the Sun is at the zenith (deg, east +). */
  subsolarLonDeg: number;
}

/**
 * Solar elevation angle at a surface point.
 *
 *   sin(h) = sin(phi) sin(delta) + cos(phi) cos(delta) cos(H)
 *
 * with phi the latitude, delta the subsolar latitude and H the local solar
 * hour angle (longitude − subsolar longitude).
 */
export function solarElevationDeg(
  latDeg: number,
  lonDeg: number,
  profile: IlluminationProfile,
): number {
  const phi = deg2rad(latDeg);
  const delta = deg2rad(profile.subsolarLatDeg);
  const H = deg2rad(normalize180(lonDeg - profile.subsolarLonDeg));
  const sinH =
    Math.sin(phi) * Math.sin(delta) +
    Math.cos(phi) * Math.cos(delta) * Math.cos(H);
  return rad2deg(Math.asin(clampUnit(sinH)));
}

/** Local solar hour angle of a longitude (deg, in (-180, 180]). */
export function localHourAngleDeg(
  lonDeg: number,
  profile: IlluminationProfile,
): number {
  return normalize180(lonDeg - profile.subsolarLonDeg);
}

export type DayHourAngle =
  | { kind: 'polar-day' }
  | { kind: 'polar-night' }
  | { kind: 'crossing'; hourAngleDeg: number };
/**
 * Hour angle at which the terminator crosses a given latitude.
 *
 * Solving sin(phi) sin(delta) + cos(phi) cos(delta) cos(H) = 0 for H gives
 * H0 = acos(−tan(phi) tan(delta)). When the argument leaves [−1, 1] there is no
 * crossing: the latitude is in permanent daylight or permanent night.
 */
export function dayHourAngle(
  latDeg: number,
  subsolarLatDeg: number,
): DayHourAngle {
  const arg =
    -Math.tan(deg2rad(latDeg)) * Math.tan(deg2rad(subsolarLatDeg));
  if (arg <= -1) return { kind: 'polar-day' };
  if (arg >= 1) return { kind: 'polar-night' };
  return { kind: 'crossing', hourAngleDeg: rad2deg(Math.acos(arg)) };
}

/**
 * Build the terminator as two continuous polylines (the dawn and dusk limbs).
 * Longitudes are returned unwrapped (may fall outside ±180); the renderer is
 * responsible for the antimeridian copies. Latitude decreases along each.
 */
export function buildTerminatorBranches(
  profile: IlluminationProfile,
  latMax: number,
  latMin: number,
  stepDeg = 0.5,
): GeoPoint[][] {
  const dawn: GeoPoint[] = [];
  const dusk: GeoPoint[] = [];

  for (let lat = latMax; lat >= latMin - 1e-9; lat -= stepDeg) {
    const info = dayHourAngle(lat, profile.subsolarLatDeg);
    if (info.kind !== 'crossing') continue;
    const { hourAngleDeg } = info;
    dawn.push({ lon: profile.subsolarLonDeg - hourAngleDeg, lat });
    dusk.push({ lon: profile.subsolarLonDeg + hourAngleDeg, lat });
  }

  return [dawn, dusk];
}

/**
 * Half-width of the twilight band on each side of the terminator, in degrees of
 * longitude (hour angle). The full 12 deg is 1/30 of a rotation: ~48 min for
 * Earth, ~22 h for the Moon. Fixing it in hour angle (rather than in solar
 * elevation) keeps every point in the band for the same slip of time from the
 * sunrise/sunset line, at any latitude.
 */
export const TWILIGHT_HALF_WIDTH_DEG = 6;

/**
 * Whether a surface point lies in the twilight band around the terminator.
 * Polar day/night latitudes have no terminator, so they never qualify.
 */
export function isInTwilight(
  latDeg: number,
  lonDeg: number,
  profile: IlluminationProfile,
  halfWidthDeg: number = TWILIGHT_HALF_WIDTH_DEG,
): boolean {
  const info = dayHourAngle(latDeg, profile.subsolarLatDeg);
  if (info.kind !== 'crossing') return false;
  const hourAngle = Math.abs(localHourAngleDeg(lonDeg, profile));
  return Math.abs(hourAngle - info.hourAngleDeg) <= halfWidthDeg;
}
