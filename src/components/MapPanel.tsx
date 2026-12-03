import { useEffect, useState } from 'react';
import type { AstronomicalState } from '../types/astronomy';
import type { BodyKind, DisplaySettings, TerminatorInspection } from '../types/map';
import type { GeoPoint } from '../types/coordinates';
import type { OppositeBodyView } from '../astronomy/visibility';
import { MapView, type MapLayerComponent } from './MapView';
import { formatGeo, formatSigned } from '../utils/format';

export interface MapPanelProps {
  body: BodyKind;
  title: string;
  baseFill: string;
  FillLayer: MapLayerComponent;
  LineLayer: MapLayerComponent;
  state: AstronomicalState;
  settings: DisplaySettings;
  /** The other body's overhead point and visible cap. */
  opposite: OppositeBodyView;
  /** The Sun's overhead point and visible cap. */
  sun: OppositeBodyView;
  /** Selected surface point, shared with the 3D globe of this body. */
  selected: GeoPoint | null;
  onSelectedChange: (point: GeoPoint | null) => void;
}

export function MapPanel({
  body,
  title,
  baseFill,
  FillLayer,
  LineLayer,
  state,
  settings,
  opposite,
  sun,
  selected,
  onSelectedChange,
}: MapPanelProps) {
  const [inspection, setInspection] = useState<TerminatorInspection | null>(null);
  const [toolbarHost, setToolbarHost] = useState<HTMLDivElement | null>(null);

  // A selection arriving from the 3D globe replaces any terminator card.
  useEffect(() => {
    if (selected) setInspection(null);
  }, [selected]);

  const select = (point: GeoPoint | null) => {
    if (point) setInspection(null);
    onSelectedChange(point);
  };

  const inspect = (value: TerminatorInspection | null) => {
    setInspection(value);
  };

  const oppositeName = body === 'earth' ? '月球' : '地球';
  // The Sun is always shown on this map, so its geometry is always reported.
  const sunSummary = [
    `太阳直射点 ${formatGeo(sun.overhead.lat, sun.overhead.lon)}`,
    `可见太阳区域半径 ${sun.capRadiusDeg.toFixed(3)}°`,
  ];

  // The other body's geometry follows the "对天视点" switches.
  const oppositeSummary = [
    ...(settings.showSubBody
      ? [`${oppositeName}直射点 ${formatGeo(opposite.overhead.lat, opposite.overhead.lon)}`]
      : []),
    ...(settings.showBodyVisibility
      ? [`可见${oppositeName}区域半径 ${opposite.capRadiusDeg.toFixed(3)}°`]
      : []),
  ];

  return (
    <section className="map-panel">
      <header className="map-panel__head">
        <h2 className="map-panel__title">{title}</h2>
        <div className="map-panel__actions" ref={setToolbarHost} />
      </header>

      <MapView
        body={body}
        state={state}
        settings={settings}
        baseFill={baseFill}
        FillLayer={FillLayer}
        LineLayer={LineLayer}
        opposite={opposite}
        toolbarHost={toolbarHost}
        selection={selected}
        onSelect={select}
        onInspect={inspect}
      />

      {inspection && (
        <div className="map-details">
          <div className="map-card map-card--terminator">
            <div className="map-card__head">
              <span>晨昏线</span>
              <button
                type="button"
                className="map-card__close"
                onClick={() => setInspection(null)}
                aria-label="关闭"
              >
                ×
              </button>
            </div>
            <p className="formula">sinφ·sinδ + cosφ·cosδ·cosH = 0</p>
            <dl className="readout">
              <div>
                <dt>太阳赤纬 δ</dt>
                <dd>{formatSigned(inspection.solarDeclinationDeg)}</dd>
              </div>
              <div>
                <dt>当地时角 H</dt>
                <dd>{formatSigned(inspection.hourAngleDeg)}</dd>
              </div>
              {inspection.body === 'earth' && (
                <div>
                  <dt>格林尼治时角</dt>
                  <dd>{inspection.greenwichHourAngleDeg.toFixed(2)}°</dd>
                </div>
              )}
              <div>
                <dt>地理坐标</dt>
                <dd>{formatGeo(inspection.point.lat, inspection.point.lon)}</dd>
              </div>
              <div>
                <dt>太阳高度角</dt>
                <dd>{formatSigned(inspection.elevationDeg)}</dd>
              </div>
            </dl>
          </div>
        </div>
      )}

      <footer className="map-panel__foot">
        {sunSummary.map((summary) => (
          <span key={summary} className="map-panel__foot-line">
            {summary}
          </span>
        ))}
        {oppositeSummary.map((summary) => (
          <span key={summary} className="map-panel__foot-line">
            {summary}
          </span>
        ))}
      </footer>
    </section>
  );
}
