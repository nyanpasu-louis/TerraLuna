import type { GeoPoint } from './coordinates';

export type BodyKind = 'earth' | 'moon';

export interface DisplaySettings {
  showGraticule: boolean;
  showTerminator: boolean;
  /** Marker where the other body stands at the zenith (sublunar / sub-Earth). */
  showSubBody: boolean;
  /** Region from which the other body is above the horizon. */
  showBodyVisibility: boolean;
  showGlobeGraticule: boolean;
  showGlobeAxis: boolean;
  /** Degrees between graticule lines. */
  gridIntervalDeg: number;
  /** Absolute latitude limit of the Mercator window (e.g. 85). */
  latLimitDeg: number;
}

export interface ViewTransform {
  /** Unit-space (CSS px at zoom 1) to screen scale factor. */
  zoom: number;
  /** Screen offset in CSS px. */
  offsetX: number;
  offsetY: number;
}

export interface PointReadout {
  point: GeoPoint;
  /** Solar elevation at the point (deg). */
  elevationDeg: number;
  isDaylight: boolean;
  /** Inside the ±6 deg twilight band around the terminator. */
  isTwilight: boolean;
  /** Angular distance to the nearest terminator (deg) == |elevation|. */
  terminatorDistanceDeg: number;
  /** Local solar hour angle (deg). */
  hourAngleDeg: number;
  subsolar: GeoPoint;
  /** Angular distance to the other body's overhead point (deg). */
  otherBodyDistanceDeg: number;
  /** Whether the other body is above the geometric horizon there. */
  seesOtherBody: boolean;
}

/** Details of a click that landed on (or near) the zero-elevation line. */
export interface TerminatorInspection {
  body: BodyKind;
  point: GeoPoint;
  subsolar: GeoPoint;
  hourAngleDeg: number;
  elevationDeg: number;
  solarDeclinationDeg: number;
  greenwichHourAngleDeg: number;
}

export interface TerminatorReadout {
  solarDeclinationDeg: number;
  greenwichHourAngleDeg: number;
  subsolar: GeoPoint;
  /** Sample point used in the explanation card. */
  sample: GeoPoint;
  sampleElevationDeg: number;
}
