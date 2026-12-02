import type { LunarPosition } from '../types/astronomy';
import { deg2rad, eclipticToEquatorial, normalize180, normalize360, sphericalToVector, vectorToSpherical } from './coordinateTransform';
import { meanObliquityDeg } from './solarPosition';

/** Mean Earth–Moon distance (km), used for the unit-vector frame. */
export const MEAN_MOON_DISTANCE_KM = 385_001;

/**
 * Low-precision lunar geocentric position (Astronomical Almanac compact series,
 * the leading terms of the ELP-2000 expansion).
 *
 * Accuracy: ~0.1–0.3 deg in longitude / ~0.05 deg in latitude, ~0.5 % in
 * distance. This is an explicitly *low-precision* ephemeris: sufficient for
 * choosing the illuminated hemisphere and for display, but not for eclipse or
 * occultation work (out of scope for phase 1).
 *
 * Frame: mean equator and equinox of date.
 */
export function computeLunarPosition(jd: number): LunarPosition {
  const d = jd - 2451545.0;

  const meanLongitude = normalize360(218.316 + 13.176396 * d);
  const meanAnomaly = normalize360(134.963 + 13.064993 * d);
  const argumentOfLatitude = normalize360(93.272 + 13.22935 * d);
  const sunMeanLongitude = normalize360(280.466 + 0.9856474 * d);
  const sunMeanAnomaly = normalize360(357.529 + 0.9856003 * d);

  const M = deg2rad(meanAnomaly);
  const F = deg2rad(argumentOfLatitude);
  const D = deg2rad(normalize360(meanLongitude - sunMeanLongitude));
  const Ms = deg2rad(sunMeanAnomaly);

  const longitude = normalize360(
    meanLongitude +
      6.289 * Math.sin(M) +
      1.274 * Math.sin(2 * D - M) +
      0.658 * Math.sin(2 * D) +
      0.214 * Math.sin(2 * M) -
      0.186 * Math.sin(Ms) -
      0.114 * Math.sin(2 * F),
  );

  const latitude =
    5.128 * Math.sin(F) +
    0.281 * Math.sin(M + F) -
    0.278 * Math.sin(F - M) -
    0.173 * Math.sin(F - 2 * D);

  const distanceKm =
    385001 -
    20905 * Math.cos(M) -
    3699 * Math.cos(2 * D - M) -
    2956 * Math.cos(2 * D) -
    570 * Math.cos(2 * M) +
    246 * Math.cos(2 * M - 2 * D);

  const eclipticVector = sphericalToVector(longitude, latitude);
  const equatorialVector = eclipticToEquatorial(
    eclipticVector,
    meanObliquityDeg(jd),
  );
  const { lonDeg: rightAscension, latDeg: declination } =
    vectorToSpherical(equatorialVector);

  return {
    eclipticLongitudeDeg: normalize180(longitude),
    eclipticLatitudeDeg: normalize180(latitude),
    distanceKm,
    rightAscensionDeg: normalize360(rightAscension),
    declinationDeg: declination,
    direction: equatorialVector,
  };
}
