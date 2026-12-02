import type { GeoPoint } from '../types/coordinates';
import { polylineToPath, type MercatorMap } from '../projection/mercator';

/**
 * Convert the dawn/dusk terminator branches into SVG path data in unit space.
 * Longitudes inside each branch are unwrapped by {@link polylineToPath}, so the
 * curve crosses the +/-180 seam without a spurious horizontal jump.
 */
export function buildTerminatorPaths(
  map: MercatorMap,
  branches: GeoPoint[][],
): string[] {
  return branches
    .filter((branch) => branch.length > 1)
    .map((branch) => polylineToPath(map, branch));
}
