import type { MercatorMap } from '../projection/mercator';

export interface GraticuleLabel {
  x: number;
  y: number;
  text: string;
  anchor: 'start' | 'middle' | 'end';
}

export interface Graticule {
  meridians: string[];
  parallels: string[];
  longitudeLabels: GraticuleLabel[];
  latitudeLabels: GraticuleLabel[];
}

export function formatLongitudeLabel(lonDeg: number): string {
  if (lonDeg === 0) return '0°';
  const abs = Math.abs(lonDeg);
  return `${abs}°${lonDeg > 0 ? 'E' : 'W'}`;
}

export function formatLatitudeLabel(latDeg: number): string {
  if (latDeg === 0) return '0°';
  const abs = Math.abs(latDeg);
  return `${abs}°${latDeg > 0 ? 'N' : 'S'}`;
}

/**
 * Build the coordinate grid (meridians, parallels and their edge labels) in
 * unit space. Meridians are drawn over the full latitude band; parallels only
 * within it.
 */
export function buildGraticule(
  map: MercatorMap,
  intervalDeg: number,
): Graticule {
  const meridians: string[] = [];
  const parallels: string[] = [];
  const longitudeLabels: GraticuleLabel[] = [];
  const latitudeLabels: GraticuleLabel[] = [];

  const step = Math.max(1, intervalDeg);

  for (let lon = -180; lon < 180; lon += step) {
    const x = map.xForLon(lon);
    meridians.push(`M${x.toFixed(2)} 0L${x.toFixed(2)} ${map.height.toFixed(2)}`);
    // The antimeridian is a single line: label it once at the left edge.
    const isAntimeridian = lon === -180;
    longitudeLabels.push({
      x,
      y: 12,
      text: isAntimeridian ? '180°' : formatLongitudeLabel(lon),
      anchor: isAntimeridian ? 'start' : 'middle',
    });
  }
  longitudeLabels.push({
    x: map.width,
    y: 12,
    text: '180°',
    anchor: 'end',
  });

  const startLat = Math.ceil(map.minLat / step) * step;
  for (let lat = startLat; lat <= map.maxLat; lat += step) {
    const y = map.yForLat(lat);
    parallels.push(`M0 ${y.toFixed(2)}L${map.width.toFixed(2)} ${y.toFixed(2)}`);
    latitudeLabels.push({
      x: 4,
      y: y + 3,
      text: formatLatitudeLabel(lat),
      anchor: 'start',
    });
  }

  return { meridians, parallels, longitudeLabels, latitudeLabels };
}
