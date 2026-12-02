import { normalize180 } from '../astronomy/coordinateTransform';

export function formatLatitude(latDeg: number, digits = 2): string {
  return `${Math.abs(latDeg).toFixed(digits)}°${latDeg >= 0 ? 'N' : 'S'}`;
}

export function formatLongitude(lonDeg: number, digits = 2): string {
  const lon = normalize180(lonDeg);
  return `${Math.abs(lon).toFixed(digits)}°${lon >= 0 ? 'E' : 'W'}`;
}

export function formatGeo(latDeg: number, lonDeg: number): string {
  return `${formatLatitude(latDeg)} , ${formatLongitude(lonDeg)}`;
}

export function formatSigned(value: number, digits = 2, unit = '°'): string {
  const sign = value >= 0 ? '+' : '−';
  return `${sign}${Math.abs(value).toFixed(digits)}${unit}`;
}

/**
 * Angle formatted in [0, 360). Rounding is applied before the wrap so
 * 359.999 reads as 0.00° instead of 360.00°.
 */
export function formatAngle360(deg: number, digits = 2, unit = '°'): string {
  const wrapped = ((deg % 360) + 360) % 360;
  const value = Number(wrapped.toFixed(digits)) % 360;
  return `${value.toFixed(digits)}${unit}`;
}

export function utcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function utcTimeString(date: Date): string {
  return date.toISOString().slice(11, 19);
}
