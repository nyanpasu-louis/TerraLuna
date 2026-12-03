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
 * The two light-half globes are shown one below the other: Earth on top, Moon
 * underneath, so both can be inspected at the same time without switching tabs.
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
          <h3 className="globe-block__title">地球 3D</h3>
          <div className="globe-stage">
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
        </div>

        <div className="globe-block">
          <h3 className="globe-block__title">月球 3D</h3>
          <div className="globe-stage">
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
      </div>

    </section>
  );
}
