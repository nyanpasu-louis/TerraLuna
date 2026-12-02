/**
 * Lunar phase naming by phase age: the Moon's elongation east of the Sun in
 * degrees, 0 = new moon, 90 = first quarter, 180 = full moon, 270 = last
 * quarter.
 */
export interface PhaseTick {
  /** Phase age of the tick (deg). */
  ageDeg: number;
  label: string;
}

/** Tick labels drawn under the phase slider. */
export const PHASE_TICKS: PhaseTick[] = [
  { ageDeg: 0, label: '朔' },
  { ageDeg: 90, label: '上弦' },
  { ageDeg: 180, label: '望' },
  { ageDeg: 270, label: '下弦' },
  { ageDeg: 360, label: '朔' },
];

/** Bands are delimited by the 11.25 / 78.75 / 101.25 / ... deg boundaries. */
export function phaseNameForAge(ageDeg: number): string {
  const age = ((ageDeg % 360) + 360) % 360;
  if (age < 11.25 || age >= 348.75) return '新月（朔）';
  if (age < 78.75) return '娥眉月';
  if (age < 101.25) return '上弦月';
  if (age < 168.75) return '盈凸月';
  if (age < 191.25) return '满月（望）';
  if (age < 258.75) return '亏凸月';
  if (age < 281.25) return '下弦月';
  return '残月';
}
