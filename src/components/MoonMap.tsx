import { useMemo } from 'react';
import type { AstronomicalState } from '../types/astronomy';
import type { GeoPoint } from '../types/coordinates';
import type { DisplaySettings } from '../types/map';
import { oppositeBodyView, sunView } from '../astronomy/visibility';
import { MapPanel } from './MapPanel';
import { MoonFillLayer, MoonLineLayer } from './MoonSurface';

export function MoonMap({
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
  const opposite = useMemo(() => oppositeBodyView(state, 'moon'), [state]);
  const sun = useMemo(() => sunView(state, 'moon'), [state]);

  return (
    <MapPanel
      body="moon"
      title=" 月球视图"
      baseFill="var(--moon-base)"
      FillLayer={MoonFillLayer}
      LineLayer={MoonLineLayer}
      state={state}
      settings={settings}
      opposite={opposite}
      sun={sun}
      selected={selected}
      onSelectedChange={onSelectedChange}
    />
  );
}
