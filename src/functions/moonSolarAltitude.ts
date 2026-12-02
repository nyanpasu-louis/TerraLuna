import type { AstronomicalState } from '../types/astronomy';
import { moonSolarAltitudeDeg } from '../astronomy/altitude';
import { normalize180 } from '../astronomy/coordinateTransform';

export interface MoonSolarAltitudeResult {
  altitudeDeg: number;
  /** Selenographic latitude of the subsolar point (deg). */
  subsolarLatDeg: number;
  /** Selenographic east longitude of the subsolar point (deg). */
  subsolarLonDeg: number;
  /** Selenographic hour angle, longitude − subsolar longitude (deg). */
  hourAngleDeg: number;
}

/**
 * Solar altitude at a lunar surface point.
 *
 *   h = arcsin(n . s)
 *
 * `s` is the Sun direction rotated into the moon-fixed frame by the IAU 2000
 * lunar orientation, so the Moon's axial tilt and libration enter the curve.
 */
export function calculateMoonSolarAltitude(
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): MoonSolarAltitudeResult {
  return {
    altitudeDeg: moonSolarAltitudeDeg(state, latDeg, lonDeg),
    subsolarLatDeg: state.moon.subsolarLatDeg,
    subsolarLonDeg: state.moon.subsolarLonDeg,
    hourAngleDeg: normalize180(lonDeg - state.moon.subsolarLonDeg),
  };
}
