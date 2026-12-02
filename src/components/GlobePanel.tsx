import { useState } from 'react';
import type { AstronomicalState } from '../types/astronomy';
import type { GeoPoint } from '../types/coordinates';
import type { BodyKind } from '../types/map';
import { GlobeView } from './GlobeView';

export interface GlobePanelProps {
  state: AstronomicalState;
  /** Selected point per body, shared with the corresponding Mercator map. */
  selected: Record<BodyKind, GeoPoint | null>;
  onSelect: (body: BodyKind, point: GeoPoint | null) => void;
}

/**
 * The two light-half globes are shown one below the other: Earth on top, Moon
 * underneath, so both can be inspected at the same time without switching tabs.
 */
export function GlobePanel({ state, selected, onSelect }: GlobePanelProps) {
  const [showGraticule, setShowGraticule] = useState(true);
  const [showAxis, setShowAxis] = useState(true);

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

      <footer className="map-panel__foot globe-panel__foot">
        <div className="globe-panel__toggles">
          <label className="mini-toggle">
            <input
              type="checkbox"
              checked={showGraticule}
              onChange={(event) => setShowGraticule(event.target.checked)}
            />
            <span>经纬网</span>
          </label>
          <label className="mini-toggle">
            <input
              type="checkbox"
              checked={showAxis}
              onChange={(event) => setShowAxis(event.target.checked)}
            />
            <span>自转轴 / 自转方向</span>
          </label>
        </div>
        <span className="map-panel__foot-line">
          拖动旋转 · 滚轮缩放 · 双击复位 · 点击球面取点（与二维地图联动）
        </span>
      </footer>
    </section>
  );
}
