import type { SolarPosition } from '../types/astronomy';
import type { Vector3 } from '../types/coordinates';
import { greenwichMeanSiderealTimeDeg } from './earthRotation';
import { clampUnit, deg2rad, normalize180, normalize360, rad2deg } from './coordinateTransform';

/** Mean obliquity of the ecliptic (deg) at a given Julian Date. */
export function meanObliquityDeg(jd: number): number {
  const T = (jd - 2451545.0) / 36525.0;
  return (
    23 + 26 / 60 + 21.448 / 3600 -
    (46.815 * T + 0.00059 * T * T - 0.001813 * T * T * T) / 3600
  );
}

/**
 * Low-precision solar ephemeris (Meeus, Astronomical Algorithms, ch. 25).
 *
 * Accuracy: ~0.01 deg in ecliptic longitude, which maps to ~0.0002 days of
 * time error. Deliberately keeps the Sun's *sky* position (right ascension /
 * declination) separate from the *subsolar point* (a geographic coordinate).
 *
 * Frame: mean equator and equinox of date.
 */
export function computeSolarPosition(jd: number): SolarPosition {
  const T = (jd - 2451545.0) / 36525.0;

  // Geometric mean longitude of the Sun (deg).
  const meanLongitude = normalize360(
    280.46646 + 36000.76983 * T + 0.0003032 * T * T,
  );
  // Mean anomaly of the Sun (deg).
  const meanAnomaly = normalize360(
    357.52911 + 35999.05029 * T - 0.0001537 * T * T,
  );
  // Eccentricity of Earth's orbit.
  const eccentricity = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;

  const M = deg2rad(meanAnomaly);
  const equationOfCenter =
    (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * M) +
    0.000289 * Math.sin(3 * M);

  const trueLongitude = meanLongitude + equationOfCenter;
  const trueAnomaly = meanAnomaly + equationOfCenter;

  const distanceAu =
    (1.000001018 * (1 - eccentricity * eccentricity)) /
    (1 + eccentricity * Math.cos(deg2rad(trueAnomaly)));

  // Longitude of the Moon's ascending node, used for nutation/aberration.
  const ascendingNode = deg2rad(125.04 - 1934.136 * T);
  const apparentLongitude =
    trueLongitude - 0.00569 - 0.00478 * Math.sin(ascendingNode);

  const obliquity = meanObliquityDeg(jd) + 0.00256 * Math.cos(ascendingNode);

  const lambda = deg2rad(apparentLongitude);
  const eps = deg2rad(obliquity);

  const sinDec = Math.sin(eps) * Math.sin(lambda);
  const declination = rad2deg(Math.asin(clampUnit(sinDec)));
  const rightAscension = normalize360(
    rad2deg(Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda))),
  );

  const gmst = greenwichMeanSiderealTimeDeg(jd);
  const greenwichHourAngle = normalize360(gmst - rightAscension);

  // A surface point at longitude L has hour angle H = GMST + L - RA.
  // The Sun is overhead when H = 0, i.e. L = RA - GMST = -GHA.
  const subsolarLon = normalize180(-greenwichHourAngle);
  const subsolarLat = declination;

  // Equation of time (minutes): difference between mean and apparent solar time.
  const equationOfTime =
    4 * normalize180(meanLongitude - 0.0057183 - rightAscension);

  return {
    apparentLongitudeDeg: apparentLongitude,
    declinationDeg: declination,
    rightAscensionDeg: rightAscension,
    obliquityDeg: obliquity,
    gmstDeg: gmst,
    greenwichHourAngleDeg: greenwichHourAngle,
    subsolarLatDeg: subsolarLat,
    subsolarLonDeg: subsolarLon,
    distanceAu,
    equationOfTimeMin: equationOfTime,
  };
}

/** Unit vector pointing from Earth's centre toward the Sun (mean equator of date). */
export function solarDirectionVector(solar: SolarPosition): Vector3 {
  const dec = deg2rad(solar.declinationDeg);
  const ra = deg2rad(solar.rightAscensionDeg);
  const c = Math.cos(dec);
  return { x: c * Math.cos(ra), y: c * Math.sin(ra), z: Math.sin(dec) };
}
