import type { LunarOrientation } from "../types/astronomy";
import type { GeoPoint, Matrix3, Vector3 } from "../types/coordinates";
import {
  basisMatrix,
  cross,
  deg2rad,
  normalize360,
  transposeMatrix,
  vectorToSpherical,
} from "./coordinateTransform";

/**
 * Lunar orientation: IAU 2000 (Report of the IAU WG on Cartographic Coordinates
 * and Rotational Elements, values as published in the NAIF `pck00010.tpc`
 * kernel) rotation model of the Moon's Mean Earth / Polar Axis frame.
 *
 *   alpha0 = 269.9949 + 0.0031 T + sum(RA_i  sin E_i)
 *   delta0 =  66.5392 + 0.0130 T + sum(DEC_i sin E_i)
 *   W      =  38.3213 + 13.17635815 d - 1.4e-12 d^2 + sum(PM_i sin E_i)
 *
 * Precision: the model reproduces the Moon's orientation to roughly 0.01 deg
 * for the retained terms, with physical librations beyond this series not
 * modelled (they are < 0.04 deg). All arguments are in the mean equator and
 * equinox of date, matching the solar ephemeris used for the Sun vector.
 */

type NutationArg = readonly [constantDeg: number, rateDegPerCentury: number];

const NUTATION_ARGS: readonly NutationArg[] = [
  [125.045, -1935.5364525],
  [250.089, -3871.072905],
  [260.008, 475263.3328725],
  [176.625, 487269.629985],
  [357.529, 35999.0509575],
  [311.589, 964468.49931],
  [134.963, 477198.869325],
  [276.617, 12006.300765],
  [34.226, 63863.5132425],
  [15.134, -5806.609357],
  [119.743, 131.84064],
  [239.961, 6003.1503825],
  [25.053, 473327.79642],
];

const NUT_PREC_RA = [
  -3.8787, -0.1204, 0.07, -0.0172, 0, 0.0072, 0, 0, 0, -0.0052, 0, 0, 0.0043,
];
const NUT_PREC_DEC = [
  1.5419, 0.0239, -0.0278, 0.0068, 0, -0.0029, 0.0009, 0, 0, 0.0008, 0, 0,
  -0.0009,
];
const NUT_PREC_PM = [
  3.561, 0.1208, -0.0642, 0.0158, 0.0252, -0.0066, -0.0047, -0.0046, 0.0028,
  0.0052, 0.004, 0.0019, -0.0044,
];

function sumSines(
  coefficients: readonly number[],
  argumentsRad: number[],
): number {
  let total = 0;
  for (let i = 0; i < coefficients.length; i += 1) {
    total += coefficients[i] * Math.sin(argumentsRad[i]);
  }
  return total;
}

export function computeLunarOrientation(jd: number): LunarOrientation {
  const d = jd - 2451545.0;
  const T = d / 36525.0;

  const argsRad = NUTATION_ARGS.map(([constant, rate]) =>
    deg2rad(normalize360(constant + rate * T)),
  );

  const poleRaDeg = 269.9949 + 0.0031 * T + sumSines(NUT_PREC_RA, argsRad);
  const poleDecDeg = 66.5392 + 0.013 * T + sumSines(NUT_PREC_DEC, argsRad);
  const primeMeridianDeg = normalize360(
    38.3213 +
      13.17635815 * d -
      1.4e-12 * d * d +
      sumSines(NUT_PREC_PM, argsRad),
  );

  const ra0 = deg2rad(poleRaDeg);
  const dec0 = deg2rad(poleDecDeg);
  const W = deg2rad(primeMeridianDeg);

  // Body +Z axis points to the pole of rotation.
  const pole: Vector3 = {
    x: Math.cos(dec0) * Math.cos(ra0),
    y: Math.cos(dec0) * Math.sin(ra0),
    z: Math.sin(dec0),
  };
  // Ascending node of the body equator on the ICRF equator: RA = alpha0 + 90.
  const node: Vector3 = {
    x: Math.cos(ra0 + Math.PI / 2),
    y: Math.sin(ra0 + Math.PI / 2),
    z: 0,
  };
  const perpendicular = cross(pole, node);

  // Prime meridian (body +X) measured W eastward from the node.
  const cosW = Math.cos(W);
  const sinW = Math.sin(W);
  const xAxis: Vector3 = {
    x: cosW * node.x + sinW * perpendicular.x,
    y: cosW * node.y + sinW * perpendicular.y,
    z: cosW * node.z + sinW * perpendicular.z,
  };
  const yAxis: Vector3 = {
    x: -sinW * node.x + cosW * perpendicular.x,
    y: -sinW * node.y + cosW * perpendicular.y,
    z: -sinW * node.z + cosW * perpendicular.z,
  };

  // IAU pole and W are referred to J2000. Rotate the entire triad into
  // the mean equator/equinox of date used by both orbital series.
  const zeta = deg2rad(
    (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) / 3600,
  );
  const theta = deg2rad(
    (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) / 3600,
  );
  const z = deg2rad(
    (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) / 3600,
  );
  function ofDate(v: Vector3): Vector3 {
    const x = Math.cos(zeta) * v.x - Math.sin(zeta) * v.y;
    const y = Math.sin(zeta) * v.x + Math.cos(zeta) * v.y;
    const b = Math.cos(theta) * x - Math.sin(theta) * v.z;
    return {
      x: Math.cos(z) * b - Math.sin(z) * y,
      y: Math.sin(z) * b + Math.cos(z) * y,
      z: Math.sin(theta) * x + Math.cos(theta) * v.z,
    };
  }
  const poleDate = ofDate(pole),
    angles = vectorToSpherical(poleDate);
  const bodyToInertial: Matrix3 = basisMatrix(
    ofDate(xAxis),
    ofDate(yAxis),
    poleDate,
  );

  return {
    poleRaDeg: normalize360(angles.lonDeg),
    poleDecDeg: angles.latDeg,
    primeMeridianDeg,
    bodyToInertial,
    inertialToBody: transposeMatrix(bodyToInertial),
  };
}

/** Rotate an inertial (mean equator of date) vector into the moon-fixed frame. */
export function inertialToMoonFixed(
  orientation: LunarOrientation,
  inertial: Vector3,
): Vector3 {
  const m = orientation.inertialToBody;
  return {
    x: m[0] * inertial.x + m[1] * inertial.y + m[2] * inertial.z,
    y: m[3] * inertial.x + m[4] * inertial.y + m[5] * inertial.z,
    z: m[6] * inertial.x + m[7] * inertial.y + m[8] * inertial.z,
  };
}

/** Selenographic (moon-fixed) coordinate of a direction vector. */
export function selenographicOfDirection(
  orientation: LunarOrientation,
  inertial: Vector3,
): GeoPoint {
  const fixed = inertialToMoonFixed(orientation, inertial);
  const { lonDeg, latDeg } = vectorToSpherical(fixed);
  return { lon: lonDeg, lat: latDeg };
}
