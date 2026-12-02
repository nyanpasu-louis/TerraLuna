import { deg2rad, rad2deg } from '../astronomy/coordinateTransform';
import type { DayLengthResult } from './types';

/**
 * Earth daylight duration for a latitude and the current solar declination.
 *
 *   cos H0 = -tan(phi) tan(delta)
 *   D = 24 * H0 / pi
 *
 * This is the analytic solution of the very same `sin h = 0` condition used by
 * the altitude curves, so daylight and altitude can never disagree. The horizon
 * is the geometric one: no refraction and no solar semi-diameter.
 */
export function calculateEarthDaylightDuration(
  latDeg: number,
  solarDeclinationDeg: number,
): DayLengthResult {
  const arg =
    -Math.tan(deg2rad(latDeg)) * Math.tan(deg2rad(solarDeclinationDeg));

  if (arg <= -1) {
    return {
      hours: 24,
      fraction: 1,
      periodHours: 24,
      kind: 'polar-day',
      hourAngleDeg: 180,
    };
  }
  if (arg >= 1) {
    return {
      hours: 0,
      fraction: 0,
      periodHours: 24,
      kind: 'polar-night',
      hourAngleDeg: 0,
    };
  }

  const hourAngle = Math.acos(arg);
  const hours = (24 * hourAngle) / Math.PI;
  return {
    hours,
    fraction: hours / 24,
    periodHours: 24,
    kind: 'normal',
    hourAngleDeg: rad2deg(hourAngle),
  };
}
