import type { MercatorMap } from '../projection/mercator';
import type { ViewTransform } from '../types/map';
import { deg2rad, rad2deg } from '../astronomy/coordinateTransform';

export interface VisibilityRenderParams {
  canvas: HTMLCanvasElement;
  map: MercatorMap;
  /** Point where the other body is at the zenith (body-fixed degrees). */
  centerLatDeg: number;
  centerLonDeg: number;
  /** Angular radius of the region that can see the other body (deg). */
  capRadiusDeg: number;
  view: ViewTransform;
  dpr: number;
  cssWidth: number;
  cssHeight: number;
  fill: string;
  line: string;
}

type RowSpan =
  | { kind: 'full' }
  | { kind: 'none' }
  | { kind: 'cross'; halfAngleDeg: number };

type Point = { x: number; y: number };

/**
 * Latitude span of the visible cap on one row.
 *
 * A point is inside the cap when its angular distance to the overhead point is
 * at most `capRadiusDeg`, i.e.
 *
 *   sin(phi) sin(delta) + cos(phi) cos(delta) cos(H) >= cos(capRadius)
 *
 * which has the same shape as the terminator equation, only with a threshold
 * other than zero. Solving for the hour angle H gives the east/west edges.
 */
function rowSpan(latDeg: number, centerLatDeg: number, cosCap: number): RowSpan {
  const phi = deg2rad(latDeg);
  const delta = deg2rad(centerLatDeg);
  const base = Math.sin(phi) * Math.sin(delta);
  const denom = Math.cos(phi) * Math.cos(delta);

  if (Math.abs(denom) < 1e-9) {
    return base >= cosCap ? { kind: 'full' } : { kind: 'none' };
  }
  const limit = (cosCap - base) / denom;
  if (limit <= -1) return { kind: 'full' };
  if (limit >= 1) return { kind: 'none' };
  return { kind: 'cross', halfAngleDeg: rad2deg(Math.acos(limit)) };
}

/**
 * Paint the region from which the other body is above the geometric horizon.
 *
 * The cap is filled row by row (as the daylight layer does, which makes polar
 * caps and the antimeridian trivial) and bounded by the analytic east/west
 * edges so the outline stays smooth at any zoom. Each of the three wrap copies
 * of the map keeps its own runs, so the outline never jumps across the seam.
 */
export function renderVisibility({
  canvas,
  map,
  centerLatDeg,
  centerLonDeg,
  capRadiusDeg,
  view,
  dpr,
  cssWidth,
  cssHeight,
  fill,
  line,
}: VisibilityRenderParams): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const deviceWidth = Math.max(1, Math.round(cssWidth * dpr));
  const deviceHeight = Math.max(1, Math.round(cssHeight * dpr));
  if (canvas.width !== deviceWidth) canvas.width = deviceWidth;
  if (canvas.height !== deviceHeight) canvas.height = deviceHeight;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, deviceWidth, deviceHeight);

  const { zoom, offsetX, offsetY } = view;
  const mapWidthDevice = dpr * zoom * map.width;
  const xForLon = (lon: number) => dpr * (offsetX + zoom * map.xForLon(lon));

  const bandTop = Math.max(0, Math.floor(dpr * offsetY));
  const bandBottom = Math.min(
    deviceHeight,
    Math.ceil(dpr * (offsetY + zoom * map.height)),
  );
  if (bandBottom <= bandTop) return;

  const cosCap = Math.cos(deg2rad(capRadiusDeg));
  const wraps = [-1, 0, 1];

  const westRuns: Point[][][] = wraps.map(() => [[]]);
  const eastRuns: Point[][][] = wraps.map(() => [[]]);
  let crossing = false;

  const breakRuns = () => {
    if (!crossing) return;
    crossing = false;
    for (let w = 0; w < wraps.length; w += 1) {
      westRuns[w].push([]);
      eastRuns[w].push([]);
    }
  };

  ctx.fillStyle = fill;
  for (let py = bandTop; py < bandBottom; py += 1) {
    const yUnit = (py / dpr - offsetY) / zoom;
    if (yUnit < 0 || yUnit > map.height) {
      breakRuns();
      continue;
    }
    const span = rowSpan(map.latForY(yUnit), centerLatDeg, cosCap);

    if (span.kind === 'full') {
      ctx.fillRect(0, py, deviceWidth, 1);
      breakRuns();
      continue;
    }
    if (span.kind === 'none') {
      breakRuns();
      continue;
    }

    crossing = true;
    const westLon = centerLonDeg - span.halfAngleDeg;
    const eastLon = centerLonDeg + span.halfAngleDeg;
    for (let w = 0; w < wraps.length; w += 1) {
      const x1 = xForLon(westLon) + wraps[w] * mapWidthDevice;
      const x2 = xForLon(eastLon) + wraps[w] * mapWidthDevice;
      if (x2 < 0 || x1 > deviceWidth) continue;
      ctx.fillRect(x1, py, x2 - x1, 1);
      westRuns[w][westRuns[w].length - 1].push({ x: x1, y: py + 0.5 });
      eastRuns[w][eastRuns[w].length - 1].push({ x: x2, y: py + 0.5 });
    }
  }

  ctx.strokeStyle = line;
  ctx.lineWidth = Math.max(1, dpr * 1.1);
  ctx.lineJoin = 'round';
  ctx.setLineDash([dpr * 5, dpr * 4]);
  for (const group of [...westRuns, ...eastRuns]) {
    for (const run of group) {
      if (run.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(run[0].x, run[0].y);
      for (let i = 1; i < run.length; i += 1) ctx.lineTo(run[i].x, run[i].y);
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
}
