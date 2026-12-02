import type { AstronomicalState } from '../types/astronomy';
import { computeAstronomicalState } from '../astronomy/time';
import { solveTimeForSolarLongitude } from '../astronomy/timeSolve';
import { utcDateString } from '../utils/format';
import { evaluateFunction } from './registry';
import type {
  AxisDomain,
  AxisMode,
  AxisTick,
  CurveSeries,
  CurveSpec,
  FunctionDefinition,
} from './types';

const DAY_MS = 86_400_000;

/** Number of intervals sampled across the horizontal axis. */
export const AXIS_SAMPLES = 120;

export interface TimeAxis {
  xs: number[];
  times: number[];
  states: AstronomicalState[];
  domain: AxisDomain;
}

export interface TimeAxisParams {
  mode: AxisMode;
  /** Solar mode: 1 January of the target year. Phase: new moon that opens the lunation. */
  anchorMs: number;
  /** Phase mode: the next new moon, i.e. the right edge of the 0–360 deg cycle. */
  phaseEndMs: number;
  timeSpanDays: number;
  samples?: number;
}

function angleTicks(): AxisTick[] {
  const ticks: AxisTick[] = [];
  for (let value = 0; value <= 360; value += 45) {
    ticks.push({ value, label: `${value}°`, major: value % 90 === 0 });
  }
  return ticks;
}

function timeTicks(startMs: number, spanDays: number): AxisTick[] {
  const ticks: AxisTick[] = [];
  const count = 4;
  for (let i = 0; i <= count; i += 1) {
    const value = (spanDays * i) / count;
    ticks.push({
      value,
      label: utcDateString(new Date(startMs + value * DAY_MS)).slice(5),
      major: true,
    });
  }
  return ticks;
}

function wrap180(deg: number): number {
  return ((((deg + 180) % 360) + 360) % 360) - 180;
}

function phaseAgeAt(ms: number): number {
  return computeAstronomicalState(new Date(ms)).moon.phaseAgeDeg;
}

/**
 * Newton solution of "phase age = target" inside one lunation.
 *
 * The age advances ~12.19 deg/day, so a handful of steps land within seconds.
 * Staying inside the lunation keeps the x axis monotonic and avoids leaping to
 * another month.
 */
function solvePhaseTime(targetDeg: number, startMs: number, endMs: number): number {
  const spanMs = Math.max(endMs - startMs, DAY_MS);
  let ms = startMs + (targetDeg / 360) * spanMs;
  for (let i = 0; i < 8; i += 1) {
    const age = phaseAgeAt(ms);
    const error = wrap180(targetDeg - age);
    if (Math.abs(error) < 1e-6) break;
    const rate = wrap180(phaseAgeAt(ms + DAY_MS) - age);
    if (!Number.isFinite(rate) || Math.abs(rate) < 1e-6) break;
    ms += (error / rate) * DAY_MS;
    if (ms < startMs) ms = startMs;
    if (ms > endMs) ms = endMs;
  }
  return ms;
}

/**
 * Map the horizontal axis to real instants and to the unified astronomical
 * state at each instant. This is the only place where an angle becomes a date:
 * every curve point is a physically reachable moment produced by the same
 * ephemeris used by the maps and the globes.
 */
export function buildTimeAxis(params: TimeAxisParams): TimeAxis {
  const samples = Math.max(12, params.samples ?? AXIS_SAMPLES);
  const xs: number[] = [];
  const times: number[] = [];

  if (params.mode === 'time') {
    const spanMs = params.timeSpanDays * DAY_MS;
    for (let i = 0; i <= samples; i += 1) {
      xs.push((params.timeSpanDays * i) / samples);
      times.push(params.anchorMs + (spanMs * i) / samples);
    }
  } else if (params.mode === 'solarLongitude') {
    let previous = params.anchorMs;
    for (let i = 0; i <= samples; i += 1) {
      const x = (360 * i) / samples;
      xs.push(x);
      const instant =
        i === 0
          ? solveTimeForSolarLongitude(x, params.anchorMs)
          : solveTimeForSolarLongitude(x, previous);
      times.push(instant);
      previous = instant;
    }
  } else {
    for (let i = 0; i <= samples; i += 1) {
      const x = (360 * i) / samples;
      xs.push(x);
      times.push(
        x >= 360 - 1e-9
          ? params.phaseEndMs
          : solvePhaseTime(x, params.anchorMs, params.phaseEndMs),
      );
    }
  }

  const states = times.map((ms) => computeAstronomicalState(new Date(ms)));

  const domain = buildDomain(params, xs, times);

  return { xs, times, states, domain };
}

function buildDomain(
  params: TimeAxisParams,
  xs: number[],
  times: number[],
): AxisDomain {
  if (params.mode === 'solarLongitude') {
    return {
      mode: 'solarLongitude',
      min: 0,
      max: 360,
      ticks: angleTicks(),
      label: '太阳视黄经 λ☉',
      subLabel: '0° 春分 · 90° 夏至 · 180° 秋分 · 270° 冬至 · 360° 春分',
    };
  }
  if (params.mode === 'phase') {
    return {
      mode: 'phase',
      min: 0,
      max: 360,
      ticks: angleTicks(),
      label: '月相周期 P',
      subLabel: '0° 新月 · 90° 上弦 · 180° 望 · 270° 下弦 · 360° 新月',
    };
  }

  const startMs = times[0];
  const endMs = times[times.length - 1];
  return {
    mode: 'time',
    min: xs[0],
    max: xs[xs.length - 1],
    ticks: timeTicks(startMs, params.timeSpanDays),
    label: '模拟时间（UTC）',
    subLabel: `${utcDateString(new Date(startMs))} → ${utcDateString(new Date(endMs))}`,
  };
}

/** Build one polyline per observation point from the sampled states. */
export function buildCurveSeries(
  definition: FunctionDefinition,
  axis: TimeAxis,
  curves: CurveSpec[],
): CurveSeries[] {
  return curves.map((curve) => ({
    ...curve,
    points: axis.xs.map((x, index) => ({
      x,
      timeMs: axis.times[index],
      y: evaluateFunction(
        definition.id,
        axis.states[index],
        curve.latDeg,
        curve.lonDeg,
      ).value,
    })),
  }));
}

/** Interpolate the simulated instant represented by an arbitrary chart x. */
export function timeAtAxisX(axis: TimeAxis, x: number): number {
  const { xs, times } = axis;
  if (x <= xs[0]) return times[0];
  if (x >= xs[xs.length - 1]) return times[times.length - 1];

  let low = 0;
  let high = xs.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (xs[mid] <= x) low = mid;
    else high = mid;
  }
  const span = xs[high] - xs[low];
  const t = span === 0 ? 0 : (x - xs[low]) / span;
  return times[low] + t * (times[high] - times[low]);
}
