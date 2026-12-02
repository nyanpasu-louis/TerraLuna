import { memo, useMemo } from 'react';
import type { MercatorMap } from '../projection/mercator';
import {
  buildCraterPaths,
  buildCraterRayPath,
  buildMareOutlinePath,
  buildMarePath,
} from '../rendering/moonSurface';

export const MoonFillLayer = memo(function MoonFillLayer({ map }: { map: MercatorMap }) {
  const mare = useMemo(() => buildMarePath(map), [map]);
  return <path d={mare} fill="var(--mare)" stroke="none" />;
});

export const MoonLineLayer = memo(function MoonLineLayer({ map }: { map: MercatorMap }) {
  const mare = useMemo(() => buildMareOutlinePath(map), [map]);
  const craters = useMemo(() => buildCraterPaths(map), [map]);
  const rays = useMemo(() => buildCraterRayPath(map), [map]);
  return (
    <>
      <path
        d={mare}
        fill="none"
        stroke="var(--mare-line)"
        strokeWidth={0.85}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        opacity={0.85}
      />
      <path
        d={craters.faint}
        fill="none"
        stroke="var(--crater-line)"
        strokeWidth={0.3}
        vectorEffect="non-scaling-stroke"
        opacity={0.28}
      />
      <path
        d={craters.minor}
        fill="none"
        stroke="var(--crater-line)"
        strokeWidth={0.5}
        vectorEffect="non-scaling-stroke"
        opacity={0.45}
      />
      <path
        d={craters.major}
        fill="none"
        stroke="var(--crater-line)"
        strokeWidth={0.8}
        vectorEffect="non-scaling-stroke"
        opacity={0.7}
      />
      <path
        d={rays}
        fill="none"
        stroke="var(--crater-line)"
        strokeWidth={0.45}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        opacity={0.22}
      />
    </>
  );
});
