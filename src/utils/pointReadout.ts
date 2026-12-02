import type { AstronomicalState } from '../types/astronomy';
import type { GeoPoint } from '../types/coordinates';
import type { BodyKind, PointReadout, TerminatorInspection } from '../types/map';
import type { OppositeBodyView } from '../astronomy/visibility';
import { angularDistanceDeg } from '../astronomy/visibility';
import { illuminationProfileFor } from '../astronomy/time';
import {
  isInTwilight,
  localHourAngleDeg,
  solarElevationDeg,
} from '../astronomy/illumination';

/**
 * Everything shown when a surface point is selected. Shared by the 2D maps and
 * the 3D globes so both panels report exactly the same numbers for the same
 * point from the same astronomical state.
 */
export function buildPointReadout(
  point: GeoPoint,
  state: AstronomicalState,
  body: BodyKind,
  opposite: OppositeBodyView,
): PointReadout {
  const profile = illuminationProfileFor(state, body);
  const elevationDeg = solarElevationDeg(point.lat, point.lon, profile);
  const otherBodyDistanceDeg = angularDistanceDeg(
    point.lat,
    point.lon,
    opposite.overhead.lat,
    opposite.overhead.lon,
  );
  return {
    point,
    elevationDeg,
    isDaylight: elevationDeg >= 0,
    isTwilight: isInTwilight(point.lat, point.lon, profile),
    terminatorDistanceDeg: Math.abs(elevationDeg),
    hourAngleDeg: localHourAngleDeg(point.lon, profile),
    subsolar: { lon: profile.subsolarLonDeg, lat: profile.subsolarLatDeg },
    otherBodyDistanceDeg,
    seesOtherBody: otherBodyDistanceDeg <= opposite.capRadiusDeg,
  };
}

/** The terminator explanation card for a click on the zero-elevation line. */
export function buildTerminatorInspection(
  point: GeoPoint,
  state: AstronomicalState,
  body: BodyKind,
): TerminatorInspection {
  const profile = illuminationProfileFor(state, body);
  return {
    body,
    point,
    subsolar: { lon: profile.subsolarLonDeg, lat: profile.subsolarLatDeg },
    hourAngleDeg: localHourAngleDeg(point.lon, profile),
    elevationDeg: solarElevationDeg(point.lat, point.lon, profile),
    solarDeclinationDeg:
      body === 'earth' ? state.solar.declinationDeg : profile.subsolarLatDeg,
    greenwichHourAngleDeg: state.solar.greenwichHourAngleDeg,
  };
}
