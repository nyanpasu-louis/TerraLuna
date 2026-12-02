import type { AstronomicalState } from '../types/astronomy';
import type { Vector3 } from '../types/coordinates';
import {
  clampUnit,
  dot,
  normalize,
  rad2deg,
  scale,
  sphericalToVector,
  subtract,
} from './coordinateTransform';
import { solarElevationDeg } from './illumination';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM } from './visibility';

/**
 * Altitude angles above the local geometric horizon.
 *
 * Every function here works from the *same* unified astronomical state used by
 * the maps and the 3D globes, so a curve drawn by the function lab and the
 * shading on a map can never disagree.
 *
 * All altitudes are geometric (no atmospheric refraction) and use the centre of
 * the body, matching the phase 2 conventions. The topocentric variants subtract
 * the observer's displacement from the body centre, which is what produces the
 * Moon's ~1 deg horizontal parallax at the Earth's surface.
 */

/**
 * Altitude of a body whose centre lies in direction `bodyDir` (unit vector in
 * the observer's body-fixed frame) at `distanceKm`, seen from a surface point
 * whose zenith is `zenith` on a sphere of `radiusKm`.
 */
export function topocentricAltitudeDeg(
  zenith: Vector3,
  bodyDir: Vector3,
  radiusKm: number,
  distanceKm: number,
): number {
  const fromObserver = subtract(
    scale(bodyDir, distanceKm),
    scale(zenith, radiusKm),
  );
  const length = Math.hypot(fromObserver.x, fromObserver.y, fromObserver.z);
  if (length === 0) return 90;
  return rad2deg(Math.asin(clampUnit(dot(zenith, fromObserver) / length)));
}

/** Solar altitude at an Earth surface point (deg). */
export function earthSolarAltitudeDeg(
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): number {
  return solarElevationDeg(latDeg, lonDeg, {
    subsolarLatDeg: state.earth.subsolarLatDeg,
    subsolarLonDeg: state.earth.subsolarLonDeg,
  });
}

/** Topocentric lunar altitude at an Earth surface point (deg). */
export function earthMoonAltitudeDeg(
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): number {
  const zenith = sphericalToVector(lonDeg, latDeg);
  // The sublunar point is exactly the direction of the Moon in the Earth-fixed
  // frame, so it doubles as the geocentric Moon unit vector.
  const moonDir = sphericalToVector(
    state.earth.sublunarLonDeg,
    state.earth.sublunarLatDeg,
  );
  return topocentricAltitudeDeg(
    zenith,
    moonDir,
    EARTH_RADIUS_KM,
    state.moon.position.distanceKm,
  );
}

/** Solar altitude at a lunar surface point (deg), selenographic frame. */
export function moonSolarAltitudeDeg(
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): number {
  const normal = sphericalToVector(lonDeg, latDeg);
  const sunDir = sphericalToVector(
    state.moon.subsolarLonDeg,
    state.moon.subsolarLatDeg,
  );
  return rad2deg(Math.asin(clampUnit(dot(normal, sunDir))));
}

/** Topocentric Earth altitude at a lunar surface point (deg). */
export function moonEarthAltitudeDeg(
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): number {
  const zenith = sphericalToVector(lonDeg, latDeg);
  // The sub-Earth point is the direction of the Earth in the moon-fixed frame.
  const earthDir = sphericalToVector(
    state.moon.subEarthLonDeg,
    state.moon.subEarthLatDeg,
  );
  return topocentricAltitudeDeg(
    zenith,
    earthDir,
    MOON_RADIUS_KM,
    state.moon.position.distanceKm,
  );
}

/**
 * Geocentric (parallax-free) altitude of a body as seen from a surface point,
 * useful for showing how much the observer's offset shifts the apparent
 * position.
 */
export function geocentricAltitudeDeg(
  latDeg: number,
  lonDeg: number,
  bodyLatDeg: number,
  bodyLonDeg: number,
): number {
  const zenith = sphericalToVector(lonDeg, latDeg);
  const bodyDir = normalize(sphericalToVector(bodyLonDeg, bodyLatDeg));
  return rad2deg(Math.asin(clampUnit(dot(zenith, bodyDir))));
}

/** Apparent angular radius (deg) of a body of `radiusKm` at `distanceKm`. */
export function apparentRadiusDeg(radiusKm: number, distanceKm: number): number {
  return rad2deg(Math.asin(clampUnit(radiusKm / distanceKm)));
}
