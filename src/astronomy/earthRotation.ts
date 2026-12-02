import { normalize360 } from './coordinateTransform';

/**
 * Earth rotation angles.
 *
 * Uses the classical expression for Greenwich Mean Sidereal Time (Meeus,
 * Astronomical Algorithms, eq. 12.4) evaluated from a UT-based Julian Date.
 * Nutation in the sidereal angle is neglected (< 1.2 s of time).
 */

export function greenwichMeanSiderealTimeDeg(jd: number): number {
  const d = jd - 2451545.0;
  const T = d / 36525;
  const gmst =
    280.46061837 +
    360.98564736629 * d +
    0.000387933 * T * T -
    (T * T * T) / 38710000;
  return normalize360(gmst);
}

/**
 * Earth rotation angle about the Earth-fixed polar axis, expressed as the
 * Greenwich sidereal angle (deg). Provided as an explicitly named quantity so
 * the time module can report it.
 */
export function earthRotationAngleDeg(jd: number): number {
  return greenwichMeanSiderealTimeDeg(jd);
}

/** Local solar hour angle (deg) at a given east-positive longitude. */
export function localSolarHourAngleDeg(
  longitudeDeg: number,
  gmstDeg: number,
  sunRightAscensionDeg: number,
): number {
  return normalize360(gmstDeg + longitudeDeg - sunRightAscensionDeg);
}
