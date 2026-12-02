import type { AstronomicalState } from '../types/astronomy';
import { earthSolarAltitudeDeg } from '../astronomy/altitude';
import { normalize180 } from '../astronomy/coordinateTransform';

export interface EarthSolarAltitudeResult {
  altitudeDeg: number;
  solarDeclinationDeg: number;
  /** Local solar hour angle, longitude − subsolar longitude (deg). */
  hourAngleDeg: number;
  subsolarLatDeg: number;
  subsolarLonDeg: number;
}

/**
 * Solar altitude at an Earth surface point.
 *
 *   sin h = sin(phi) sin(delta) + cos(phi) cos(delta) cos(H)
 *
 * with H the local hour angle derived from the observer's longitude and the
 * real sidereal rotation — never the declination alone.
 */
export function calculateEarthSolarAltitude(
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): EarthSolarAltitudeResult {
  return {
    altitudeDeg: earthSolarAltitudeDeg(state, latDeg, lonDeg),
    solarDeclinationDeg: state.solar.declinationDeg,
    hourAngleDeg: normalize180(lonDeg - state.earth.subsolarLonDeg),
    subsolarLatDeg: state.earth.subsolarLatDeg,
    subsolarLonDeg: state.earth.subsolarLonDeg,
  };
}
