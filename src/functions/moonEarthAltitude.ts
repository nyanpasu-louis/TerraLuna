import type { AstronomicalState } from '../types/astronomy';
import { apparentRadiusDeg, geocentricAltitudeDeg, moonEarthAltitudeDeg } from '../astronomy/altitude';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM } from '../astronomy/visibility';

export interface MoonEarthAltitudeResult {
  altitudeDeg: number;
  /** Altitude of the Earth's centre ignoring the lunar observer's offset (deg). */
  geocentricAltitudeDeg: number;
  /** Topocentric minus geocentric altitude (deg); zero at the zenith. */
  parallaxDeg: number;
  /** Maximum possible parallax, at the horizon (deg). */
  horizontalParallaxDeg: number;
  moonDistanceKm: number;
  subEarthLatDeg: number;
  subEarthLonDeg: number;
  /** Apparent angular radius of the terrestrial disc seen from the Moon (deg). */
  earthRadiusDeg: number;
}

/**
 * Altitude of the Earth's centre above a lunar surface observer's horizon.
 *
 *   h = arcsin(n . e)
 *
 * `e` is the direction from the observer (not the Moon's centre) to the Earth's
 * centre. Because the Earth is close, its apparent radius is ~1 deg, so the
 * centre can be below the horizon while part of the disc is still visible.
 */
export function calculateMoonEarthAltitude(
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): MoonEarthAltitudeResult {
  const altitudeDeg = moonEarthAltitudeDeg(state, latDeg, lonDeg);
  const geo = geocentricAltitudeDeg(
    latDeg,
    lonDeg,
    state.moon.subEarthLatDeg,
    state.moon.subEarthLonDeg,
  );
  return {
    altitudeDeg,
    geocentricAltitudeDeg: geo,
    parallaxDeg: altitudeDeg - geo,
    horizontalParallaxDeg: apparentRadiusDeg(
      MOON_RADIUS_KM,
      state.moon.position.distanceKm,
    ),
    moonDistanceKm: state.moon.position.distanceKm,
    subEarthLatDeg: state.moon.subEarthLatDeg,
    subEarthLonDeg: state.moon.subEarthLonDeg,
    earthRadiusDeg: apparentRadiusDeg(
      EARTH_RADIUS_KM,
      state.moon.position.distanceKm,
    ),
  };
}
