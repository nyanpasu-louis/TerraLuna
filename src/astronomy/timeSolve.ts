import { computeAstronomicalState } from './time';

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

/** Signed shortest angular difference in (-180, 180]. */
function wrap180(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

function wrap360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function solarLongitudeDeg(ms: number): number {
  return computeAstronomicalState(new Date(ms)).solar.apparentLongitudeDeg;
}

function phaseAgeDeg(ms: number): number {
  return computeAstronomicalState(new Date(ms)).moon.phaseAgeDeg;
}

/**
 * Instant (ms) at which the solar longitude equals `targetDeg`, choosing the
 * occurrence nearest to `fromMs`.
 *
 * The longitude advances monotonically (~0.9856 deg/day), so a few Newton
 * steps on the 1-day finite difference converge to well under a minute.
 */
export function solveTimeForSolarLongitude(targetDeg: number, fromMs: number): number {
  let ms = fromMs;
  for (let i = 0; i < 8; i += 1) {
    const current = solarLongitudeDeg(ms);
    const error = wrap180(targetDeg - current);
    if (Math.abs(error) < 1e-6) break;
    const rate = wrap180(solarLongitudeDeg(ms + DAY_MS) - current);
    if (!Number.isFinite(rate) || Math.abs(rate) < 1e-6) break;
    ms += (error / rate) * DAY_MS;
  }
  return Math.round(ms);
}

/**
 * Phase age folded into (-180, 180]: monotonic across a new-moon wrap, which
 * makes the wrap easy to bracket and bisect.
 */
function foldedAge(ms: number): number {
  const age = phaseAgeDeg(ms);
  return age > 180 ? age - 360 : age;
}

/** New moon that opens the lunation containing `ms` (phase age 0). */
function lunationStart(ms: number): number {
  let sample = ms;
  let age = phaseAgeDeg(sample);
  for (let i = 0; i < 40; i += 1) {
    const earlier = sample - DAY_MS;
    const earlierAge = phaseAgeDeg(earlier);
    // Going back in time the age falls; a jump upwards means we stepped over a
    // new moon (age ~355 just before it, ~5 just after).
    if (earlierAge > age) {
      let lo = earlier;
      let hi = sample;
      while (hi - lo > MINUTE_MS) {
        const mid = (lo + hi) / 2;
        if (foldedAge(mid) < 0) lo = mid;
        else hi = mid;
      }
      return Math.round((lo + hi) / 2);
    }
    sample = earlier;
    age = earlierAge;
  }
  return Math.round(sample);
}

/** New moon that closes the lunation containing `ms`. */
function lunationEnd(ms: number): number {
  let sample = ms;
  let age = phaseAgeDeg(sample);
  for (let i = 0; i < 40; i += 1) {
    const later = sample + DAY_MS;
    const laterAge = phaseAgeDeg(later);
    // Forwards the age grows; a drop means we stepped over the next new moon.
    if (laterAge < age) {
      let lo = sample;
      let hi = later;
      while (hi - lo > MINUTE_MS) {
        const mid = (lo + hi) / 2;
        if (foldedAge(mid) < 0) lo = mid;
        else hi = mid;
      }
      return Math.round((lo + hi) / 2);
    }
    sample = later;
    age = laterAge;
  }
  return Math.round(sample);
}

/**
 * New-moon boundaries of the lunation that contains `ms`. The chart's phase
 * axis spans exactly one such lunation so the 0–360 deg phase cycle maps to a
 * continuous physical interval.
 */
export function lunationBounds(ms: number): { startMs: number; endMs: number } {
  return { startMs: lunationStart(ms), endMs: lunationEnd(ms) };
}

/**
 * Instant (ms) at which the phase age equals `targetDeg`, always inside the
 * lunation that contains `fromMs`.
 *
 * Staying inside one lunation keeps the slider monotonic: dragging it never
 * jumps to another month, so the solar longitude moves smoothly (by at most the
 * length of that lunation) instead of leaping around.
 */
export function solveTimeForPhaseAge(targetDeg: number, fromMs: number): number {
  const target = wrap360(targetDeg);
  const start = lunationStart(fromMs);
  const end = lunationEnd(fromMs);

  // The age grows monotonically 0 -> 360 across the lunation, so a plain
  // bisection applies. Stay just inside the boundaries: the age wraps there.
  let lo = start + MINUTE_MS;
  let hi = Math.max(end - MINUTE_MS, lo + MINUTE_MS);
  for (let i = 0; i < 60 && hi - lo > MINUTE_MS; i += 1) {
    const mid = (lo + hi) / 2;
    if (phaseAgeDeg(mid) < target) lo = mid;
    else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}
