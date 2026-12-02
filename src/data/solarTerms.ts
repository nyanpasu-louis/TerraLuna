export interface SolarTerm {
  name: string;
  /** Apparent geocentric solar longitude at which the term begins (deg). */
  longitudeDeg: number;
}

/**
 * The 24 solar terms, in the order the Sun reaches them after the March
 * equinox. Each term starts at a multiple of 15 deg of solar longitude.
 */
export const SOLAR_TERMS: SolarTerm[] = [
  { name: '春分', longitudeDeg: 0 },
  { name: '清明', longitudeDeg: 15 },
  { name: '谷雨', longitudeDeg: 30 },
  { name: '立夏', longitudeDeg: 45 },
  { name: '小满', longitudeDeg: 60 },
  { name: '芒种', longitudeDeg: 75 },
  { name: '夏至', longitudeDeg: 90 },
  { name: '小暑', longitudeDeg: 105 },
  { name: '大暑', longitudeDeg: 120 },
  { name: '立秋', longitudeDeg: 135 },
  { name: '处暑', longitudeDeg: 150 },
  { name: '白露', longitudeDeg: 165 },
  { name: '秋分', longitudeDeg: 180 },
  { name: '寒露', longitudeDeg: 195 },
  { name: '霜降', longitudeDeg: 210 },
  { name: '立冬', longitudeDeg: 225 },
  { name: '小雪', longitudeDeg: 240 },
  { name: '大雪', longitudeDeg: 255 },
  { name: '冬至', longitudeDeg: 270 },
  { name: '小寒', longitudeDeg: 285 },
  { name: '大寒', longitudeDeg: 300 },
  { name: '立春', longitudeDeg: 315 },
  { name: '雨水', longitudeDeg: 330 },
  { name: '惊蛰', longitudeDeg: 345 },
];

/** Solar term that the given solar longitude falls into (deg, 0..360). */
export function solarTermFor(longitudeDeg: number): SolarTerm {
  const lon = ((longitudeDeg % 360) + 360) % 360;
  const index = Math.floor(lon / 15) % 24;
  return SOLAR_TERMS[index];
}

/** The four seasons' pivots, used for the slider's major tick labels. */
export const SOLAR_TERM_MAJOR_TICKS = SOLAR_TERMS.filter(
  (term) => term.longitudeDeg % 90 === 0,
);
