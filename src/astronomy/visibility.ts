import type { AstronomicalState } from '../types/astronomy';
import type { GeoPoint } from '../types/coordinates';
import { clamp, deg2rad, rad2deg } from './coordinateTransform';
import { KM_PER_AU } from './time';

/** Volumetric mean radii used for the horizon geometry (km). */
export const EARTH_RADIUS_KM = 6371.0;
export const MOON_RADIUS_KM = 1737.4;

export interface OppositeBodyView {
  /** Point where the other body is at the zenith, in this body's fixed frame. */
  overhead: GeoPoint;
  /**
   * Angular radius of the region from which the other body is above the
   * geometric horizon (deg).
   *
   * An observer on a sphere of radius R sees a body whose centre is d away when
   * `dot(zenith, bodyDirection) > R / d`, i.e. within `acos(R / d)` of the
   * overhead point. Both values are slightly below 90 deg: the visible cap is
   * a little smaller than a hemisphere, and the shortfall grows as the other
   * body comes closer.
   */
  capRadiusDeg: number;
  /** Centre-to-centre distance of the two bodies (km). */
  distanceKm: number;
}

/** Angular distance (deg) between two points of the same body-fixed frame. */
export function angularDistanceDeg(
  latA: number,
  lonA: number,
  latB: number,
  lonB: number,
): number {
  const cos =
    Math.sin(deg2rad(latA)) * Math.sin(deg2rad(latB)) +
    Math.cos(deg2rad(latA)) *
      Math.cos(deg2rad(latB)) *
      Math.cos(deg2rad(lonB - lonA));
  return rad2deg(Math.acos(clamp(cos, -1, 1)));
}

/** Radius of the visible cap for a body of radius `radiusKm` at `distanceKm`. */
export function visibleCapRadiusDeg(radiusKm: number, distanceKm: number): number {
  return rad2deg(Math.acos(clamp(radiusKm / distanceKm, -1, 1)));
}

/**
 * Geometry of the *other* body seen from this one: where it is overhead and how
 * much of this body can see it. The horizon is the geometric one (sea-level
 * sphere, no refraction, no topography).
 */
export function oppositeBodyView(
  state: Pick<AstronomicalState, 'earth' | 'moon' | 'solar'>,
  body: 'earth' | 'moon',
): OppositeBodyView {
  const distanceKm = state.moon.position.distanceKm;
  const overhead: GeoPoint =
    body === 'earth'
      ? { lat: state.earth.sublunarLatDeg, lon: state.earth.sublunarLonDeg }
      : { lat: state.moon.subEarthLatDeg, lon: state.moon.subEarthLonDeg };
  const radiusKm = body === 'earth' ? EARTH_RADIUS_KM : MOON_RADIUS_KM;
  return {
    overhead,
    capRadiusDeg: visibleCapRadiusDeg(radiusKm, distanceKm),
    distanceKm,
  };
}

/**
 * Geometry of the Sun seen from this body: the subsolar point and the region
 * that has the Sun above the horizon. The Sun is so far away that the cap is
 * within a few thousandths of a degree of a hemisphere — the daylight region,
 * which is exactly what the terminator bounds.
 */
export function sunView(
  state: Pick<AstronomicalState, 'earth' | 'moon' | 'solar'>,
  body: 'earth' | 'moon',
): OppositeBodyView {
  const distanceKm = state.solar.distanceAu * KM_PER_AU;
  const overhead: GeoPoint =
    body === 'earth'
      ? { lat: state.earth.subsolarLatDeg, lon: state.earth.subsolarLonDeg }
      : { lat: state.moon.subsolarLatDeg, lon: state.moon.subsolarLonDeg };
  const radiusKm = body === 'earth' ? EARTH_RADIUS_KM : MOON_RADIUS_KM;
  return {
    overhead,
    capRadiusDeg: visibleCapRadiusDeg(radiusKm, distanceKm),
    distanceKm,
  };
}

