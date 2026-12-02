import type { BodyKind } from '../types/map';
import type { AstronomicalState } from '../types/astronomy';
import { computeAstronomicalState } from '../astronomy/time';
import { solveTimeForSolarLongitude } from '../astronomy/timeSolve';
import { normalize180 } from '../astronomy/coordinateTransform';
import {
  earthMoonAltitudeDeg,
  earthSolarAltitudeDeg,
  moonEarthAltitudeDeg,
  moonSolarAltitudeDeg,
} from '../astronomy/altitude';
import type { FunctionId } from './types';

/**
 * Two-variable altitude field.
 *
 * An altitude angle depends on the season *and* on the time of day, so plotting
 * it against a single "date and time" axis is ill-defined: the same solar
 * longitude recurs at every hour of the day. This module therefore keeps the
 * two variables apart:
 *
 *   x = solar apparent ecliptic longitude (0–360 deg, one full year)
 *   y = local true solar time (0–24 h of that body's solar day)
 *
 * For every column the unified ephemeris is solved for the instant at which the
 * Sun reaches that longitude, which fixes the real geometry of that date (the
 * declination, and for the other body its real position). The cell's longitude
 * is then chosen so that the local hour angle of the Sun equals
 * H = (T − 12 h) × 15°, i.e. the observer sees local true solar time T. The
 * altitude is evaluated with the very same function the single-point readouts
 * use, so the map, the globes and the field can never disagree.
 */

const HOUR_MS = 3_600_000;

/** Columns across the solar year: one every 4 deg of solar longitude. */
export const FIELD_X_SAMPLES = 91;
/**
 * The Moon's position relative to the Sun repeats every synodic month, i.e.
 * every ~29 deg of solar longitude. Sampling that pattern at 4 deg would alias,
 * so the Moon-altitude fields use one column per degree instead.
 */
export const MOON_FIELD_X_SAMPLES = 361;
/** Rows across one body solar day: one every 15 min of body solar time. */
export const FIELD_Y_SAMPLES = 97;

/**
 * Column count needed to resolve one function's variation across the year.
 * The two other-body altitudes sweep through the lunar cycle as the date
 * advances (the chosen observation longitude follows the Moon's sub-solar
 * point), so they need the finer grid; the solar altitudes vary only with the
 * slowly changing declination.
 */
export function fieldXSampleCount(id: FunctionId): number {
  return id === 'earthMoonAltitude' || id === 'moonEarthAltitude'
    ? MOON_FIELD_X_SAMPLES
    : FIELD_X_SAMPLES;
}

export const SOLAR_HOURS_PER_DAY = 24;

export interface FieldColumn {
  /** Solar apparent longitude of the column (deg). */
  x: number;
  /** Real instant at which the Sun reaches that longitude. */
  timeMs: number;
  /** Unified astronomical state at that instant. */
  state: AstronomicalState;
  /** Sub-solar latitude / longitude in this body's frame (defines the y axis). */
  subsolarLatDeg: number;
  subsolarLonDeg: number;
}

export interface FieldSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface AltitudeField {
  id: FunctionId;
  body: BodyKind;
  columns: FieldColumn[];
  xs: number[];
  /** Local true solar time rows, 0–24 h (body solar hours). */
  ys: number[];
  /** z[row][column], altitude in degrees. */
  z: number[][];
  /** Iso-0 (horizon) segments in data space. */
  contour: FieldSegment[];
}

function wrap180(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

function subsolar(
  state: AstronomicalState,
  body: BodyKind,
): { latDeg: number; lonDeg: number } {
  if (body === 'earth') {
    return {
      latDeg: state.earth.subsolarLatDeg,
      lonDeg: state.earth.subsolarLonDeg,
    };
  }
  return {
    latDeg: state.moon.subsolarLatDeg,
    lonDeg: state.moon.subsolarLonDeg,
  };
}

/** The single-point evaluators, so the field reuses the readout maths. */
function altitudeAt(
  id: FunctionId,
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): number {
  switch (id) {
    case 'earthSolarAltitude':
      return earthSolarAltitudeDeg(state, latDeg, lonDeg);
    case 'earthMoonAltitude':
      return earthMoonAltitudeDeg(state, latDeg, lonDeg);
    case 'moonSolarAltitude':
      return moonSolarAltitudeDeg(state, latDeg, lonDeg);
    case 'moonEarthAltitude':
      return moonEarthAltitudeDeg(state, latDeg, lonDeg);
    default:
      return NaN;
  }
}

/**
 * Solve the real instants that tile one solar year by solar longitude.
 * This is independent of the observation latitude, so it is cached by the lab
 * and only the altitude grid is rebuilt when the latitude changes.
 */
export function buildFieldColumns(
  body: BodyKind,
  yearAnchorMs: number,
  samples: number = FIELD_X_SAMPLES,
): FieldColumn[] {
  const columns: FieldColumn[] = [];
  let previous = yearAnchorMs;
  for (let i = 0; i < samples; i += 1) {
    const x = (360 * i) / (samples - 1);
    const instant =
      i === 0
        ? solveTimeForSolarLongitude(0, yearAnchorMs)
        : solveTimeForSolarLongitude(x, previous);
    previous = instant;
    const state = computeAstronomicalState(new Date(instant));
    const sub = subsolar(state, body);
    columns.push({
      x,
      timeMs: instant,
      state,
      subsolarLatDeg: sub.latDeg,
      subsolarLonDeg: sub.lonDeg,
    });
  }
  return columns;
}

/** Hour angle implied by a local true solar time (deg, −180…180). */
export function hourAngleForSolarTime(hours: number): number {
  return (hours - 12) * 15;
}

/** Local true solar time (0–24 h of the body's solar day). */
export function localTrueSolarTimeHours(
  state: AstronomicalState,
  body: BodyKind,
  lonDeg: number,
): number {
  const sub = subsolar(state, body);
  const hourAngle = normalize180(lonDeg - sub.lonDeg);
  const hours = 12 + hourAngle / 15;
  return ((hours % SOLAR_HOURS_PER_DAY) + SOLAR_HOURS_PER_DAY) % SOLAR_HOURS_PER_DAY;
}

/** Build the altitude grid for one observation latitude. */
export function buildAltitudeField(
  id: FunctionId,
  body: BodyKind,
  columns: FieldColumn[],
  latDeg: number,
  ySamples: number = FIELD_Y_SAMPLES,
): AltitudeField {
  const xs = columns.map((column) => column.x);
  const ys: number[] = [];
  for (let j = 0; j < ySamples; j += 1) {
    ys.push((SOLAR_HOURS_PER_DAY * j) / (ySamples - 1));
  }

  const z = ys.map((hours) => {
    const hourAngle = hourAngleForSolarTime(hours);
    return columns.map((column) =>
      altitudeAt(
        id,
        column.state,
        latDeg,
        normalize180(column.subsolarLonDeg + hourAngle),
      ),
    );
  });

  return {
    id,
    body,
    columns,
    xs,
    ys,
    z,
    contour: buildZeroContour(xs, ys, z),
  };
}

/**
 * Marching squares through the h = 0 level set, i.e. the horizon / terminator
 * as seen on the (season × solar time) plane. Emitted as independent segments,
 * which is all the renderer needs.
 */
function buildZeroContour(
  xs: number[],
  ys: number[],
  z: number[][],
): FieldSegment[] {
  const segments: FieldSegment[] = [];
  const valueAt = (row: number, col: number): number => z[row][col];

  for (let row = 0; row < ys.length - 1; row += 1) {
    for (let col = 0; col < xs.length - 1; col += 1) {
      const v0 = valueAt(row, col);
      const v1 = valueAt(row, col + 1);
      const v2 = valueAt(row + 1, col + 1);
      const v3 = valueAt(row + 1, col);
      const inside =
        (v0 >= 0 ? 1 : 0) | (v1 >= 0 ? 2 : 0) | (v2 >= 0 ? 4 : 0) | (v3 >= 0 ? 8 : 0);
      if (inside === 0 || inside === 15) continue;

      const px = [xs[col], xs[col + 1], xs[col + 1], xs[col]];
      const py = [ys[row], ys[row], ys[row + 1], ys[row + 1]];
      const pv = [v0, v1, v2, v3];

      const crossing = (a: number, b: number): [number, number] => {
        const denom = pv[a] - pv[b];
        const t = denom === 0 ? 0.5 : pv[a] / denom;
        return [px[a] + t * (px[b] - px[a]), py[a] + t * (py[b] - py[a])];
      };

      const points: [number, number][] = [];
      const edges: [number, number][] = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
      ];
      for (const [a, b] of edges) {
        if (pv[a] >= 0 !== pv[b] >= 0) points.push(crossing(a, b));
      }

      const push = (a: number, b: number) => {
        segments.push({
          x0: points[a][0],
          y0: points[a][1],
          x1: points[b][0],
          y1: points[b][1],
        });
      };

      if (points.length === 2) {
        push(0, 1);
      } else if (points.length === 4) {
        // Saddle cell: pair the crossings that keep the two lit/dark lobes
        // separated according to the cell centre.
        if ((v0 + v1 + v2 + v3) / 4 >= 0) {
          push(0, 1);
          push(2, 3);
        } else {
          push(1, 2);
          push(3, 0);
        }
      }
    }
  }
  return segments;
}

/** Bilinear read of the grid at an arbitrary (solar longitude, hours). */
export function sampleField(
  field: AltitudeField,
  x: number,
  hours: number,
): number {
  const { xs, ys, z } = field;
  const colPos = Math.min(
    Math.max(((x - xs[0]) / (xs[xs.length - 1] - xs[0])) * (xs.length - 1), 0),
    xs.length - 1,
  );
  const rowPos = Math.min(
    Math.max(((hours - ys[0]) / (ys[ys.length - 1] - ys[0])) * (ys.length - 1), 0),
    ys.length - 1,
  );
  const c0 = Math.floor(colPos);
  const r0 = Math.floor(rowPos);
  const c1 = Math.min(c0 + 1, xs.length - 1);
  const r1 = Math.min(r0 + 1, ys.length - 1);
  const tx = colPos - c0;
  const ty = rowPos - r0;
  const top = z[r0][c0] + tx * (z[r0][c1] - z[r0][c0]);
  const bottom = z[r1][c0] + tx * (z[r1][c1] - z[r1][c0]);
  return top + ty * (bottom - top);
}

function columnTimeAt(columns: FieldColumn[], x: number): number {
  if (x <= columns[0].x) return columns[0].timeMs;
  const last = columns[columns.length - 1];
  if (x >= last.x) return last.timeMs;
  for (let i = 1; i < columns.length; i += 1) {
    const right = columns[i];
    if (right.x >= x) {
      const left = columns[i - 1];
      const span = right.x - left.x;
      const t = span === 0 ? 0 : (x - left.x) / span;
      return left.timeMs + t * (right.timeMs - left.timeMs);
    }
  }
  return last.timeMs;
}

/**
 * Instant closest to the clicked cell: keep the date that carries this solar
 * longitude and rotate to the requested local hour angle with a few Newton
 * steps on the body's real rotation.
 */
export function instantAtFieldPoint(
  body: BodyKind,
  columns: FieldColumn[],
  x: number,
  hours: number,
  lonDeg: number,
): number {
  const target = hourAngleForSolarTime(hours);
  let instant = columnTimeAt(columns, x);
  for (let i = 0; i < 4; i += 1) {
    const state = computeAstronomicalState(new Date(instant));
    const current = normalize180(lonDeg - subsolar(state, body).lonDeg);
    const error = wrap180(target - current);
    if (Math.abs(error) < 0.02) break;
    const later = computeAstronomicalState(new Date(instant + HOUR_MS));
    const laterHourAngle = normalize180(lonDeg - subsolar(later, body).lonDeg);
    const rate = wrap180(laterHourAngle - current);
    if (!Number.isFinite(rate) || Math.abs(rate) < 1e-6) break;
    instant += (error / rate) * HOUR_MS;
  }
  return Math.round(instant);
}

/** `HH:MM` label for a body-solar time in hours. */
export function formatSolarHours(hours: number): string {
  const wrapped = ((hours % SOLAR_HOURS_PER_DAY) + SOLAR_HOURS_PER_DAY) % SOLAR_HOURS_PER_DAY;
  let whole = Math.floor(wrapped);
  let minutes = Math.round((wrapped - whole) * 60);
  if (minutes === 60) {
    minutes = 0;
    whole = (whole + 1) % SOLAR_HOURS_PER_DAY;
  }
  return `${String(whole).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}
