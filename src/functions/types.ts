import type { BodyKind } from '../types/map';

/** The six astronomical functions exposed by the analysis lab. */
export type FunctionId =
  | 'earthDaylight'
  | 'moonDaylight'
  | 'earthSolarAltitude'
  | 'earthMoonAltitude'
  | 'moonSolarAltitude'
  | 'moonEarthAltitude';

/** Independent variable shown on the horizontal axis. */
export type AxisMode = 'solarLongitude' | 'phase' | 'time';

/**
 * How a function is drawn.
 *
 * `curve` — a single-valued y(x); the horizontal axis maps to one instant.
 * `field` — a two-variable map (solar longitude × local true solar time) where
 * colour carries the value. Altitudes depend on *both* the season and the time
 * of day, so they cannot be plotted as one curve without mixing the two.
 */
export type ChartKind = 'curve' | 'field';

export interface ParamRow {
  label: string;
  value: string;
}

export interface FunctionVariable {
  symbol: string;
  meaning: string;
}

/**
 * Static description of one function: the mathematics, the physical meaning and
 * the axis conventions. Curves themselves are produced from live astronomy.
 */
export interface FunctionDefinition {
  id: FunctionId;
  body: BodyKind;
  name: string;
  symbol: string;
  group: '日照时长' | '高度角';
  chart: ChartKind;
  summary: string;
  yLabel: string;
  yUnit: string;
  yMin: number;
  yMax: number;
  yTicks: number[];
  yDigits: number;
  /** Day-length functions do not depend on the observation longitude. */
  usesLongitude: boolean;
  formula: string;
  physicalMeaning?: string;
  variables: FunctionVariable[];
  coordinateSystem: string;
  modelNote: string;
}

export interface SeriesPoint {
  x: number;
  y: number;
  timeMs: number;
}

export interface CurveSpec {
  id: string;
  latDeg: number;
  lonDeg: number;
  label: string;
  color: string;
  primary: boolean;
}

export interface CurveSeries extends CurveSpec {
  points: SeriesPoint[];
}

export interface AxisTick {
  value: number;
  label: string;
  major: boolean;
}

export interface AxisDomain {
  mode: AxisMode;
  /** Chart-space x limits (degrees for the angle modes, days for time). */
  min: number;
  max: number;
  ticks: AxisTick[];
  label: string;
  subLabel: string;
}

/** One evaluation of a function at one instant and one surface point. */
export interface FunctionSample {
  value: number;
  params: ParamRow[];
  note?: string;
}

export type DayKind = 'normal' | 'polar-day' | 'polar-night';

export interface DayLengthResult {
  hours: number;
  /** Fraction of the body's solar day that is lit (0..1). */
  fraction: number;
  /** Length of one solar day on the body, in hours. */
  periodHours: number;
  kind: DayKind;
  hourAngleDeg: number | null;
}
