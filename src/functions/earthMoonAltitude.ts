import type { AstronomicalState } from '../types/astronomy';
import { earthMoonAltitudeDeg, geocentricAltitudeDeg, apparentRadiusDeg } from '../astronomy/altitude';
import { EARTH_RADIUS_KM, MOON_RADIUS_KM } from '../astronomy/visibility';

export interface EarthMoonAltitudeResult {
  altitudeDeg: number;
  /** Altitude ignoring the observer's offset from the Earth's centre (deg). */
  geocentricAltitudeDeg: number;
  /** Topocentric minus geocentric altitude (deg); zero at the zenith. */
  parallaxDeg: number;
  /** Maximum possible parallax, at the horizon (deg). */
  horizontalParallaxDeg: number;
  moonDistanceKm: number;
  sublunarLatDeg: number;
  sublunarLonDeg: number;
  /** Apparent angular radius of the lunar disc (deg). */
  moonRadiusDeg: number;
}

/**
 * Altitude of the Moon's centre above an Earth surface observer's horizon.
 *
 * The observer sits on the surface, so the direction to the Moon differs from
 * the geocentric direction by the horizontal parallax (~1 deg at the Earth's
 * surface). Using the geocentric altitude instead would be visibly wrong near
 * moonrise and moonset.
 */
export function calculateEarthMoonAltitude(
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): EarthMoonAltitudeResult {
  const altitudeDeg = earthMoonAltitudeDeg(state, latDeg, lonDeg);
  const geo = geocentricAltitudeDeg(
    latDeg,
    lonDeg,
    state.earth.sublunarLatDeg,
    state.earth.sublunarLonDeg,
  );
  return {
    altitudeDeg,
    geocentricAltitudeDeg: geo,
    parallaxDeg: altitudeDeg - geo,
    horizontalParallaxDeg: apparentRadiusDeg(
      EARTH_RADIUS_KM,
      state.moon.position.distanceKm,
    ),
    moonDistanceKm: state.moon.position.distanceKm,
    sublunarLatDeg: state.earth.sublunarLatDeg,
    sublunarLonDeg: state.earth.sublunarLonDeg,
    moonRadiusDeg: apparentRadiusDeg(
      MOON_RADIUS_KM,
      state.moon.position.distanceKm,
    ),
  };
}
