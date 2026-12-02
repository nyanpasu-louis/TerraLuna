import { dot, normalize, scale, sphericalToVector, subtract } from '../astronomy/coordinateTransform';
import { inertialToMoonFixed } from '../astronomy/lunarOrientation';
import { solarDirectionVector } from '../astronomy/solarPosition';
import { computeAstronomicalState, KM_PER_AU } from '../astronomy/time';
import type { Vector3 } from '../types/coordinates';
import type { DayLengthResult } from './types';

const DAY_MS = 86_400_000;

/** Mean synodic month, which is also the Moon's solar-day length. */
export const SYNODIC_MONTH_DAYS = 29.530588853;
export const LUNAR_SOLAR_DAY_HOURS = SYNODIC_MONTH_DAYS * 24;

export interface MoonDaylightResult extends DayLengthResult {
  sampleCount: number;
  sampleStepHours: number;
}

/** Integration resolution: one lunar solar day sampled 120 times (~5.9 h each). */
export const MOON_DAYLIGHT_SAMPLES = 120;

// The Sun's selenographic direction over a lunar day does not depend on the
// observation latitude or longitude, so caching it makes a latitude-dragging
// recompute almost free. Keys are time bins of 1/8 day.
const SUN_DIR_QUANT_MS = 0.125 * DAY_MS;
const SUN_DIR_CACHE_LIMIT = 20_000;
const sunDirectionCache = new Map<number, Vector3>();

function sunDirectionMoonFixedAt(ms: number): Vector3 {
  const key = Math.round(ms / SUN_DIR_QUANT_MS);
  const cached = sunDirectionCache.get(key);
  if (cached) return cached;

  const state = computeAstronomicalState(new Date(key * SUN_DIR_QUANT_MS));
  const sunFromEarth = scale(
    solarDirectionVector(state.solar),
    state.solar.distanceAu * KM_PER_AU,
  );
  const moonFromEarth = scale(
    state.moon.position.direction,
    state.moon.position.distanceKm,
  );
  const sunFromMoon = normalize(subtract(sunFromEarth, moonFromEarth));
  const direction = inertialToMoonFixed(state.moon.orientation, sunFromMoon);

  if (sunDirectionCache.size >= SUN_DIR_CACHE_LIMIT) sunDirectionCache.clear();
  sunDirectionCache.set(key, direction);
  return direction;
}

/**
 * Moon daylight duration at a selenographic point.
 *
 * The Moon's day is a solar day of one synodic month (~708.7 h), not 24 h. The
 * function therefore *integrates* the sign of the solar altitude
 *
 *   h(t) = arcsin(n . s(t))
 *
 * over a complete lunar solar day starting at `timeMs`. `s(t)` comes from the
 * real solar and lunar ephemerides rotated into the moon-fixed frame by the
 * IAU 2000 lunar orientation, so libration and the Moon's axial tilt are
 * included instead of reusing the terrestrial formula.
 */
export function calculateMoonDaylightDuration(
  latDeg: number,
  lonDeg: number,
  timeMs: number,
  samples: number = MOON_DAYLIGHT_SAMPLES,
): MoonDaylightResult {
  const normal = sphericalToVector(lonDeg, latDeg);
  const periodMs = SYNODIC_MONTH_DAYS * DAY_MS;
  const count = Math.max(8, Math.round(samples));

  let lit = 0;
  for (let i = 0; i < count; i += 1) {
    const sampleMs = timeMs + ((i + 0.5) / count) * periodMs;
    if (dot(normal, sunDirectionMoonFixedAt(sampleMs)) >= 0) lit += 1;
  }

  const fraction = lit / count;
  const hours = fraction * LUNAR_SOLAR_DAY_HOURS;
  const kind =
    lit === count ? 'polar-day' : lit === 0 ? 'polar-night' : 'normal';

  return {
    hours,
    fraction,
    periodHours: LUNAR_SOLAR_DAY_HOURS,
    kind,
    hourAngleDeg: null,
    sampleCount: count,
    sampleStepHours: LUNAR_SOLAR_DAY_HOURS / count,
  };
}
