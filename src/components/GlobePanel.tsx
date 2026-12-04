import type { AstronomicalState } from '../types/astronomy';
import type { GeoPoint } from '../types/coordinates';
import type { BodyKind } from '../types/map';
import { GlobeView } from './GlobeView';

export interface GlobePanelProps {
  state: AstronomicalState;
  /** Selected point per body, shared with the corresponding Mercator map. */
  selected: Record<BodyKind, GeoPoint | null>;
  onSelect: (body: BodyKind, point: GeoPoint | null) => void;
  showGraticule: boolean;
  showAxis: boolean;
}

/**
 * Keep both globes visible so their illuminated hemispheres can be compared.
 */
export function GlobePanel({
  state,
  selected,
  onSelect,
  showGraticule,
  showAxis,
}: GlobePanelProps) {
  return (
    <section className="globe-panel">
      <header className="map-panel__head">
        <h2 className="map-panel__title">三维受光半球</h2>
      </header>

      <div className="globe-blocks">
        <div className="globe-block">
          <h3 className="globe-block__title">地球</h3>
          <GlobeView
            body="earth"
            state={state}
            selected={selected.earth}
            onSelect={(point) => onSelect('earth', point)}
            active
            showGraticule={showGraticule}
            showAxis={showAxis}
          />
        </div>

        <div className="globe-block">
          <h3 className="globe-block__title">月球</h3>
          <GlobeView
            body="moon"
            state={state}
            selected={selected.moon}
            onSelect={(point) => onSelect('moon', point)}
            active
            showGraticule={showGraticule}
            showAxis={showAxis}
          />
        </div>
      </div>
    </section>
  );
}
