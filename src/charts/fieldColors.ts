/**
 * Colour ramp for altitude fields, drawn from the page's own Morandi palette.
 *
 * Night uses the dusty-blue accent (`--accent: #6f8b96`) darkened towards the
 * ink, the horizon picks up the clay used for the terminator on the maps, and
 * daylight brightens towards the warm paper. Lightness rises monotonically so
 * the map still reads as an altitude scale, not as decoration.
 */
interface ColorStop {
  value: number;
  rgb: [number, number, number];
}

const STOPS: ColorStop[] = [
  { value: -90, rgb: [47, 59, 65] }, // deep slate (night)
  { value: -45, rgb: [70, 90, 99] },
  { value: -15, rgb: [111, 139, 150] }, // --accent
  { value: 0, rgb: [181, 134, 123] }, // --terminator clay (horizon)
  { value: 10, rgb: [194, 150, 124] },
  { value: 30, rgb: [211, 170, 132] }, // --sun
  { value: 60, rgb: [231, 212, 174] },
  { value: 90, rgb: [246, 242, 230] }, // --paper highlight
];

const MIN_VALUE = STOPS[0].value;
const MAX_VALUE = STOPS[STOPS.length - 1].value;

function mix(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export function altitudeColor(value: number): [number, number, number] {
  const clamped = Math.min(Math.max(value, MIN_VALUE), MAX_VALUE);
  for (let i = 1; i < STOPS.length; i += 1) {
    const right = STOPS[i];
    if (clamped <= right.value) {
      const left = STOPS[i - 1];
      const span = right.value - left.value;
      const t = span === 0 ? 0 : (clamped - left.value) / span;
      return mix(left.rgb, right.rgb, t);
    }
  }
  return STOPS[STOPS.length - 1].rgb;
}

export const ALTITUDE_TICKS = [-90, -60, -30, 0, 30, 60, 90];

export const ALTITUDE_GRADIENT = `linear-gradient(90deg, ${STOPS.map((stop) => {
  const percent = ((stop.value - MIN_VALUE) / (MAX_VALUE - MIN_VALUE)) * 100;
  return `rgb(${stop.rgb[0]}, ${stop.rgb[1]}, ${stop.rgb[2]}) ${percent.toFixed(1)}%`;
}).join(', ')})`;
