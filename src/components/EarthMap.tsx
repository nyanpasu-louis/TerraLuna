import { useMemo } from 'react';
import type { AstronomicalState } from '../types/astronomy';
import type { GeoPoint } from '../types/coordinates';
import type { DisplaySettings } from '../types/map';
import { oppositeBodyView, sunView } from '../astronomy/visibility';
import { MapPanel } from './MapPanel';
import { EarthFillLayer, EarthLineLayer } from './EarthSurface';

export function EarthMap({
  state,
  settings,
  selected,
  onSelectedChange,
}: {
  state: AstronomicalState;
  settings: DisplaySettings;
  selected: GeoPoint | null;
  onSelectedChange: (point: GeoPoint | null) => void;
}) {
  const opposite = useMemo(() => oppositeBodyView(state, 'earth'), [state]);
  const sun = useMemo(() => sunView(state, 'earth'), [state]);

  return (
    <MapPanel
      body="earth"
      title=" 地球视图"
      baseFill="var(--ocean)"
      FillLayer={EarthFillLayer}
      LineLayer={EarthLineLayer}
      state={state}
      settings={settings}
      opposite={opposite}
      sun={sun}
      selected={selected}
      onSelectedChange={onSelectedChange}
    />
  );
}
