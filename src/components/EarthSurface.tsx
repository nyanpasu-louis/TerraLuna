import { memo, useMemo } from 'react';
import type { MercatorMap } from '../projection/mercator';
import { buildLakePath, buildLandPath } from '../rendering/earthSurface';

export const EarthFillLayer = memo(function EarthFillLayer({
  map,
}: {
  map: MercatorMap;
}) {
  const land = useMemo(() => buildLandPath(map), [map]);
  const lakes = useMemo(() => buildLakePath(map), [map]);
  return (
    <>
      <path d={land} fill="var(--land)" fillRule="nonzero" stroke="none" />
      <path d={lakes} fill="var(--ocean)" stroke="none" />
    </>
  );
});

export const EarthLineLayer = memo(function EarthLineLayer({
  map,
}: {
  map: MercatorMap;
}) {
  const land = useMemo(() => buildLandPath(map), [map]);
  const lakes = useMemo(() => buildLakePath(map), [map]);
  return (
    <>
      <path
        d={land}
        fill="none"
        stroke="var(--coast)"
        strokeWidth={1}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d={lakes}
        fill="none"
        stroke="var(--coast)"
        strokeWidth={0.8}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity={0.7}
      />
    </>
  );
});
