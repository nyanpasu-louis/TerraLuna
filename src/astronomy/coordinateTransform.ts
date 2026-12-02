import type { Matrix3, Vector3 } from '../types/coordinates';

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;

export function deg2rad(deg: number): number {
  return deg * DEG2RAD;
}

export function rad2deg(rad: number): number {
  return rad * RAD2DEG;
}

/** Normalise an angle into [0, 360). */
export function normalize360(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

/** Normalise an angle into (-180, 180]. */
export function normalize180(deg: number): number {
  const r = normalize360(deg + 180) - 180;
  // normalize360 maps exactly 180 to 180 via (180 + 180) % 360 = 0 -> -180,
  // so re-map the single case we care about.
  return r === -180 ? 180 : r;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function clampUnit(value: number): number {
  return clamp(value, -1, 1);
}

export function dot(a: Vector3, b: Vector3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function cross(a: Vector3, b: Vector3): Vector3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function scale(a: Vector3, s: number): Vector3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

export function subtract(a: Vector3, b: Vector3): Vector3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function normalize(a: Vector3): Vector3 {
  const len = Math.hypot(a.x, a.y, a.z);
  if (len === 0) return { x: 0, y: 0, z: 0 };
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

/** Build a rotation matrix whose columns are the given (orthonormal) basis vectors. */
export function basisMatrix(xAxis: Vector3, yAxis: Vector3, zAxis: Vector3): Matrix3 {
  return [
    xAxis.x, yAxis.x, zAxis.x,
    xAxis.y, yAxis.y, zAxis.y,
    xAxis.z, yAxis.z, zAxis.z,
  ];
}

export function applyMatrix(m: Matrix3, v: Vector3): Vector3 {
  return {
    x: m[0] * v.x + m[1] * v.y + m[2] * v.z,
    y: m[3] * v.x + m[4] * v.y + m[5] * v.z,
    z: m[6] * v.x + m[7] * v.y + m[8] * v.z,
  };
}

export function transposeMatrix(m: Matrix3): Matrix3 {
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

/** Spherical (RA/Dec or lon/lat) angles to a unit vector. */
export function sphericalToVector(lonDeg: number, latDeg: number): Vector3 {
  const lon = deg2rad(lonDeg);
  const lat = deg2rad(latDeg);
  const c = Math.cos(lat);
  return { x: c * Math.cos(lon), y: c * Math.sin(lon), z: Math.sin(lat) };
}

/** Inverse of {@link sphericalToVector}; longitude in (-180, 180]. */
export function vectorToSpherical(v: Vector3): { lonDeg: number; latDeg: number } {
  return {
    lonDeg: normalize180(rad2deg(Math.atan2(v.y, v.x))),
    latDeg: rad2deg(Math.asin(clampUnit(v.z))),
  };
}

/** Rotate an ecliptic vector (mean equinox of date) into the equatorial frame. */
export function eclipticToEquatorial(v: Vector3, obliquityDeg: number): Vector3 {
  const e = deg2rad(obliquityDeg);
  const cosE = Math.cos(e);
  const sinE = Math.sin(e);
  return {
    x: v.x,
    y: v.y * cosE - v.z * sinE,
    z: v.y * sinE + v.z * cosE,
  };
}
