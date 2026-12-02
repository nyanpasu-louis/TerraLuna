import { dayHourAngle, TWILIGHT_HALF_WIDTH_DEG, type IlluminationProfile } from '../astronomy/illumination';
import type { MercatorMap } from '../projection/mercator';
import type { ViewTransform } from '../types/map';

export interface DaylightColors {
  day: string;
  night: string;
  /** Band around the terminator, spanning ±TWILIGHT_HALF_WIDTH_DEG. */
  twilight: string;
}

export interface DaylightRenderParams {
  canvas: HTMLCanvasElement;
  map: MercatorMap;
  profile: IlluminationProfile;
  view: ViewTransform;
  dpr: number;
  cssWidth: number;
  cssHeight: number;
  colors: DaylightColors;
}

/**
 * Paint the day/night shading into a pixel-space canvas.
 *
 * Rather than sampling every pixel, each device row corresponds to a single
 * latitude, and for that latitude the daylight longitudes form one analytic
 * band (bounded by the terminator hour angle). This is exact, matches the SVG
 * terminator to sub-pixel accuracy, and stays fast during animation.
 */
export function renderDaylight({
  canvas,
  map,
  profile,
  view,
  dpr,
  cssWidth,
  cssHeight,
  colors,
}: DaylightRenderParams): void {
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

  const deviceXForLon = (lon: number) =>
    dpr * (offsetX + zoom * map.xForLon(lon));

  // Vertical extent of the valid latitude band in device pixels.
  const bandTop = Math.max(0, Math.floor(dpr * offsetY));
  const bandBottom = Math.min(
    deviceHeight,
    Math.ceil(dpr * (offsetY + zoom * map.height)),
  );
  if (bandBottom <= bandTop) return;

  // Night is the base fill across the whole visible latitude band.
  ctx.fillStyle = colors.night;
  ctx.fillRect(0, bandTop, deviceWidth, bandBottom - bandTop);

  const dayPath = new Path2D();
  let fullDayTop = Number.POSITIVE_INFINITY;
  let fullDayBottom = Number.NEGATIVE_INFINITY;

  for (let py = bandTop; py < bandBottom; py += 1) {
    const yUnit = (py / dpr - offsetY) / zoom;
    if (yUnit < 0 || yUnit > map.height) continue;
    const lat = map.latForY(yUnit);
    const info = dayHourAngle(lat, profile.subsolarLatDeg);

    if (info.kind === 'polar-day') {
      fullDayTop = Math.min(fullDayTop, py);
      fullDayBottom = Math.max(fullDayBottom, py + 1);
      continue;
    }
    if (info.kind === 'polar-night') continue;

    const lonStart = profile.subsolarLonDeg - info.hourAngleDeg;
    const lonEnd = profile.subsolarLonDeg + info.hourAngleDeg;

    for (let wrap = -1; wrap <= 1; wrap += 1) {
      const x1 = deviceXForLon(lonStart) + wrap * mapWidthDevice;
      const x2 = deviceXForLon(lonEnd) + wrap * mapWidthDevice;
      if (x2 < 0 || x1 > deviceWidth) continue;
      dayPath.rect(x1, py, x2 - x1, 1);
    }
  }

  // The night tint was painted across the whole band. Punch the daylight area
  // out of it before tinting, otherwise the translucent day colour would be
  // composited on top of the night colour and come out muddy.
  const hasFullDay = fullDayBottom > fullDayTop;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  ctx.fill(dayPath);
  if (hasFullDay) {
    ctx.fillRect(0, fullDayTop, deviceWidth, fullDayBottom - fullDayTop);
  }
  ctx.restore();

  ctx.fillStyle = colors.day;
  ctx.fill(dayPath);
  if (hasFullDay) {
    ctx.fillRect(0, fullDayTop, deviceWidth, fullDayBottom - fullDayTop);
  }

  // Twilight band: ±6 deg of hour angle around the terminator, i.e. 12 deg of
  // longitude (1/30 of a rotation). Rows where the two edges come within the
  // band width get a single span so the orange is never painted twice.
  ctx.fillStyle = colors.twilight;
  for (let py = bandTop; py < bandBottom; py += 1) {
    const yUnit = (py / dpr - offsetY) / zoom;
    if (yUnit < 0 || yUnit > map.height) continue;
    const info = dayHourAngle(map.latForY(yUnit), profile.subsolarLatDeg);
    if (info.kind !== 'crossing') continue;

    const west = profile.subsolarLonDeg - info.hourAngleDeg;
    const east = profile.subsolarLonDeg + info.hourAngleDeg;
    const spans: Array<[number, number]> =
      east - west <= 2 * TWILIGHT_HALF_WIDTH_DEG
        ? [
            [
              west - TWILIGHT_HALF_WIDTH_DEG,
              east + TWILIGHT_HALF_WIDTH_DEG,
            ],
          ]
        : [
            [west - TWILIGHT_HALF_WIDTH_DEG, west + TWILIGHT_HALF_WIDTH_DEG],
            [east - TWILIGHT_HALF_WIDTH_DEG, east + TWILIGHT_HALF_WIDTH_DEG],
          ];

    for (const [lonStart, lonEnd] of spans) {
      for (let wrap = -1; wrap <= 1; wrap += 1) {
        const x1 = deviceXForLon(lonStart) + wrap * mapWidthDevice;
        const x2 = deviceXForLon(lonEnd) + wrap * mapWidthDevice;
        if (x2 < 0 || x1 > deviceWidth) continue;
        ctx.fillRect(x1, py, x2 - x1, 1);
      }
    }
  }
}
