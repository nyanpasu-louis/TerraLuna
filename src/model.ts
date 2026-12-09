import { assembleGeometry, computeAstronomicalState } from "./astronomy/time";
import {
  basisMatrix,
  cross,
  deg2rad,
  dot,
  eclipticToEquatorial,
  normalize180,
  normalize360,
  rad2deg,
  scale,
  sphericalToVector,
  transposeMatrix,
  vectorToSpherical,
} from "./astronomy/coordinateTransform";

export type Input =
  | { mode: "time"; t: number }
  | { mode: "noon"; lambda: number; u: number; node: number; ref: number };
export type Geometry = ReturnType<typeof assembleGeometry>;
export const MIN = Date.UTC(2000, 0, 1),
  MAX = Date.UTC(2036, 0, 1) - 1;
const inclination = 5.145,
  epsilon = 23.44;
function orbitalBasis(node: number) {
  const a = sphericalToVector(node, 0),
    b = sphericalToVector(node + 90, inclination);
  return { a, b, pole: cross(a, b) };
}
export function computeState(input: Input) {
  if (input.mode === "time") {
    const s = computeAstronomicalState(new Date(input.t));
    const node = normalize360(125.04452 - 1934.136261 * s.julianCenturies);
    const { a, b } = orbitalBasis(node);
    const p = sphericalToVector(
      s.moon.position.eclipticLongitudeDeg,
      s.moon.position.eclipticLatitudeDeg,
    );
    return {
      ...s,
      node,
      u: normalize360(rad2deg(Math.atan2(dot(p, b), dot(p, a)))),
    };
  }
  const { lambda, u, node, ref } = input;
  const { a, b, pole } = orbitalBasis(node);
  const c = Math.cos(deg2rad(u)),
    d = Math.sin(deg2rad(u));
  const orbit = {
    x: a.x * c + b.x * d,
    y: a.y * c + b.y * d,
    z: a.z * c + b.z * d,
  };
  const eq = (v: typeof orbit) => eclipticToEquatorial(v, epsilon);
  const direction = eq(orbit),
    ecliptic = vectorToSpherical(orbit),
    moon = vectorToSpherical(direction);
  const sun = vectorToSpherical(eq(sphericalToVector(lambda, 0)));
  const solar = {
    apparentLongitudeDeg: lambda,
    rightAscensionDeg: normalize360(sun.lonDeg),
    declinationDeg: sun.latDeg,
    gmstDeg: normalize360(sun.lonDeg - ref),
    greenwichHourAngleDeg: normalize360(-ref),
    obliquityDeg: epsilon,
    subsolarLatDeg: sun.latDeg,
    subsolarLonDeg: normalize180(ref),
    distanceAu: 1,
    equationOfTimeMin: 0,
  };
  const position = {
    direction,
    distanceKm: 384400,
    rightAscensionDeg: normalize360(moon.lonDeg),
    declinationDeg: moon.latDeg,
    eclipticLongitudeDeg: ecliptic.lonDeg,
    eclipticLatitudeDeg: ecliptic.latDeg,
  };
  const x = scale(direction, -1),
    z = eq(pole),
    frame = basisMatrix(x, cross(z, x), z);
  const poleAngles = vectorToSpherical(z);
  const origin = sphericalToVector(poleAngles.lonDeg + 90, 0);
  const orientation = {
    poleRaDeg: poleAngles.lonDeg,
    poleDecDeg: poleAngles.latDeg,
    primeMeridianDeg: normalize360(
      rad2deg(Math.atan2(dot(x, cross(z, origin)), dot(x, origin))),
    ),
    bodyToInertial: frame,
    inertialToBody: transposeMatrix(frame),
  };
  return { ...assembleGeometry(solar, position, orientation), node, u };
}
export type State = ReturnType<typeof computeState>;
