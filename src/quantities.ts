import type { State } from "./model";
import type { GeoPoint } from "./types/coordinates";
import {
  clampUnit,
  deg2rad,
  dot,
  normalize180,
  normalize360,
  rad2deg,
} from "./astronomy/coordinateTransform";
import { solarDirectionVector } from "./astronomy/solarPosition";
import { solarElevationDeg } from "./astronomy/illumination";
export type Group = "Solar" | "Lunar" | "Geometry";
export type Quantity = {
  name: string;
  symbol: string;
  unit: string;
  domain: readonly [number, number];
  group: Group;
  axis: "lambda" | "u";
  formula: string;
  value: (s: State, p: GeoPoint) => number;
  target: "sun" | "moon" | "observer";
  point?: (s: State) => GeoPoint;
};
const earthSun = (s: State) => ({
  lon: s.earth.subsolarLonDeg,
  lat: s.earth.subsolarLatDeg,
});
const moonSun = (s: State) => ({
  lon: s.moon.subsolarLonDeg,
  lat: s.moon.subsolarLatDeg,
});
const hour = (s: State, p: GeoPoint) =>
  normalize180(p.lon - s.earth.subsolarLonDeg);
const sep = (s: State) =>
  rad2deg(
    Math.acos(
      clampUnit(dot(solarDirectionVector(s.solar), s.moon.position.direction)),
    ),
  );
function row(
  group: Group,
  name: string,
  symbol: string,
  domain: Quantity["domain"],
  formula: string,
  value: Quantity["value"],
  opts: Partial<Quantity> = {},
): Quantity {
  return {
    group,
    name,
    symbol,
    domain,
    formula,
    value,
    unit: "°",
    axis: group === "Solar" ? "lambda" : "u",
    target: group === "Solar" ? "sun" : "moon",
    ...opts,
  };
}
export const quantities = [
  row(
    "Solar",
    "太阳赤纬",
    "δ☉",
    [-23.45, 23.45],
    String.raw`\delta_\odot=\arcsin(\sin\varepsilon\sin\lambda_\odot)`,
    (s) => s.solar.declinationDeg,
  ),
  row(
    "Solar",
    "太阳黄经",
    "λ☉",
    [0, 360],
    String.raw`\lambda=\operatorname{atan2}(y_e,x_e)`,
    (s) => s.solar.apparentLongitudeDeg,
  ),
  row(
    "Solar",
    "太阳赤经",
    "α☉",
    [0, 360],
    String.raw`\alpha=\operatorname{atan2}(\cos\varepsilon\sin\lambda,\cos\lambda)`,
    (s) => s.solar.rightAscensionDeg,
  ),
  row("Solar", "太阳时角", "H☉", [-180, 180], String.raw`H=L-L_\odot`, hour, {
    target: "observer",
  }),
  row(
    "Solar",
    "太阳高度角",
    "h☉",
    [-90, 90],
    String.raw`h=\arcsin(\mathbf n\cdot\mathbf s)`,
    (s, p) => solarElevationDeg(p.lat, p.lon, s.earth),
    { target: "observer" },
  ),
  row(
    "Solar",
    "太阳方位角",
    "A☉",
    [0, 360],
    String.raw`A=\operatorname{atan2}(s_E,s_N)`,
    (s, p) => {
      const H = deg2rad(hour(s, p)),
        lat = deg2rad(p.lat),
        dec = deg2rad(s.solar.declinationDeg);
      const east = -Math.cos(dec) * Math.sin(H),
        north =
          Math.sin(dec) * Math.cos(lat) -
          Math.cos(dec) * Math.sin(lat) * Math.cos(H);
      return Math.hypot(east, north) < 1e-10
        ? NaN
        : normalize360(rad2deg(Math.atan2(east, north)));
    },
    { target: "observer" },
  ),
  row(
    "Solar",
    "几何昼长",
    "T",
    [0, 24],
    String.raw`T=\frac{24}{\pi}\arccos(-\tan\varphi\tan\delta)`,
    (s, p) =>
      (24 / Math.PI) *
      Math.acos(
        clampUnit(
          -Math.tan(deg2rad(p.lat)) * Math.tan(deg2rad(s.solar.declinationDeg)),
        ),
      ),
    { unit: "h", target: "observer" },
  ),
  row(
    "Solar",
    "日下点经度",
    "L☉",
    [-180, 180],
    String.raw`L_\odot=\alpha_\odot-\theta_G`,
    (s) => s.earth.subsolarLonDeg,
    { point: earthSun },
  ),
  row(
    "Lunar",
    "月球黄经",
    "λ☾",
    [0, 360],
    String.raw`\lambda=\operatorname{atan2}(y_e,x_e)`,
    (s) => normalize360(s.moon.position.eclipticLongitudeDeg),
  ),
  row(
    "Lunar",
    "月球黄纬",
    "β☾",
    [-6, 6],
    String.raw`\beta=\arcsin(z_e/r)`,
    (s) => s.moon.position.eclipticLatitudeDeg,
  ),
  row(
    "Lunar",
    "月球赤经",
    "α☾",
    [0, 360],
    String.raw`\alpha=\operatorname{atan2}(y_q,x_q)`,
    (s) => s.moon.position.rightAscensionDeg,
  ),
  row(
    "Lunar",
    "月球赤纬",
    "δ☾",
    [-30, 30],
    String.raw`\delta=\arcsin(z_q/r)`,
    (s) => s.moon.position.declinationDeg,
  ),
  row(
    "Lunar",
    "白道轨道角",
    "u☾",
    [0, 360],
    String.raw`u=\operatorname{atan2}(\mathbf r\cdot\mathbf b,\mathbf r\cdot\mathbf a)`,
    (s) => s.u,
  ),
  row(
    "Lunar",
    "月球相位角",
    "α",
    [0, 180],
    String.raw`\alpha=\arccos(\hat{\mathbf e}_m\cdot\hat{\mathbf s}_m)`,
    (s) => s.moon.phaseAngleDeg,
  ),
  row(
    "Lunar",
    "月面照亮比例",
    "k",
    [0, 100],
    String.raw`k=(1+\cos\alpha)/2`,
    (s) => 100 * s.moon.illuminatedFraction,
    { unit: "%" },
  ),
  row(
    "Lunar",
    "月面日下点经度",
    "L☉ₘ",
    [-180, 180],
    String.raw`L=\operatorname{atan2}(s_y,s_x)`,
    (s) => s.moon.subsolarLonDeg,
    { point: moonSun },
  ),
  row(
    "Geometry",
    "地月距离",
    "r",
    [0, Infinity],
    String.raw`r=\lVert\mathbf r_{\mathrm{Moon}}-\mathbf r_\oplus\rVert`,
    (s) => s.moon.position.distanceKm,
    { unit: "km" },
  ),
  row(
    "Geometry",
    "日月距角",
    "D",
    [0, 180],
    String.raw`D=\arccos(\hat{\mathbf s}\cdot\hat{\mathbf m})`,
    sep,
  ),
  row(
    "Geometry",
    "黄赤交角",
    "ε",
    [0, 90],
    String.raw`\varepsilon=\angle(\mathbf n_e,\mathbf n_q)`,
    (s) => s.solar.obliquityDeg,
  ),
  row(
    "Geometry",
    "升交点黄经",
    "Ω",
    [0, 360],
    String.raw`\Omega=\operatorname{atan2}(a_y,a_x)`,
    (s) => s.node,
  ),
  row(
    "Geometry",
    "月下点经度",
    "L☾",
    [-180, 180],
    String.raw`L=\alpha_{\mathrm{Moon}}-\theta_G`,
    (s) => s.earth.sublunarLonDeg,
    {
      point: (s) => ({
        lat: s.earth.sublunarLatDeg,
        lon: s.earth.sublunarLonDeg,
      }),
    },
  ),
  row(
    "Geometry",
    "月面地球直下点经度",
    "L⊕",
    [-180, 180],
    String.raw`L=\operatorname{atan2}(e_y,e_x)`,
    (s) => s.moon.subEarthLonDeg,
    {
      point: (s) => ({
        lat: s.moon.subEarthLatDeg,
        lon: s.moon.subEarthLonDeg,
      }),
    },
  ),
];
