/**
 * The day / night / twilight tints and the terminator line colour.
 *
 * These are the single source of truth for both renderers: the 2D maps paint
 * them as translucent canvas fills over the base surface, and the 3D globes
 * composite the same tints per pixel in the globe shader. Keeping the numbers
 * here is what makes the flat map and the globe read as the same artwork.
 */
export interface Overlay {
  /** 0–255 channel values. */
  r: number;
  g: number;
  b: number;
  /** Compositing alpha (0–1). */
  alpha: number;
}

export const DAY_OVERLAY: Overlay = { r: 245, g: 231, b: 209, alpha: 0.55 };
export const NIGHT_OVERLAY: Overlay = { r: 76, g: 86, b: 95, alpha: 0.52 };
export const TWILIGHT_OVERLAY: Overlay = { r: 216, g: 141, b: 84, alpha: 0.45 };

/** Stroke colour of the zero-elevation line (`--terminator`). */
export const TERMINATOR_COLOR = '#b5867b';

export function overlayCss(overlay: Overlay): string {
  return `rgba(${overlay.r}, ${overlay.g}, ${overlay.b}, ${overlay.alpha})`;
}
