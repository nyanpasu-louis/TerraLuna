/**
 * Geographic / geometric primitives shared across the app.
 *
 * Angle convention used everywhere unless stated otherwise:
 *  - longitudes are degrees, positive east, range (-180, 180]
 *  - latitudes are degrees, positive north, range [-90, 90]
 */

export interface GeoPoint {
  /** Degrees, positive east. */
  lon: number;
  /** Degrees, positive north. */
  lat: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

/** Row-major 3x3 matrix. */
export type Matrix3 = [
  number, number, number,
  number, number, number,
  number, number, number,
];
