import { useEffect, useState } from 'react';
import type { AstronomicalState } from '../types/astronomy';
import type { DisplaySettings } from '../types/map';
import { GRID_INTERVAL_OPTIONS, LAT_LIMIT_OPTIONS } from '../config';
import { formatAngle360, formatGeo, formatSigned, utcDateString, utcTimeString } from '../utils/format';
import { TimeController, type TimeControllerProps } from './TimeController';

const NARROW_LAYOUT = '(max-width: 720px)';

export interface ControlPanelProps
  extends Omit<
    TimeControllerProps,
    'solarLongitudeDeg' | 'phaseAgeDeg' | 'illuminatedFraction'
  > {
  state: AstronomicalState;
  settings: DisplaySettings;
  onSettingsChange: (patch: Partial<DisplaySettings>) => void;
}

export function ControlPanel({
  state,
  settings,
  onSettingsChange,
  ...timeProps
}: ControlPanelProps) {
  const [narrowLayout, setNarrowLayout] = useState(() => window.matchMedia(NARROW_LAYOUT).matches);

  useEffect(() => {
    const media = window.matchMedia(NARROW_LAYOUT);
    const updateLayout = () => setNarrowLayout(media.matches);
    media.addEventListener('change', updateLayout);
    return () => media.removeEventListener('change', updateLayout);
  }, []);

  return (
    <aside className="control-panel">
      <TimeController
        {...timeProps}
        solarLongitudeDeg={state.solar.apparentLongitudeDeg}
        phaseAgeDeg={state.moon.phaseAgeDeg}
        illuminatedFraction={state.moon.illuminatedFraction}
      />

      <details className="control-group" open={!narrowLayout}>
        <summary className="control-group__title control-group__summary">地图控制</summary>

        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.showGraticule}
            onChange={(event) => onSettingsChange({ showGraticule: event.target.checked })}
          />
          <span>显示经纬网</span>
        </label>

        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.showTerminator}
            onChange={(event) => onSettingsChange({ showTerminator: event.target.checked })}
          />
          <span>显示晨昏线</span>
        </label>

        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.showSubBody}
            onChange={(event) => onSettingsChange({ showSubBody: event.target.checked })}
          />
          <span>显示月下点（对地点）</span>
        </label>

        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.showBodyVisibility}
            onChange={(event) =>
              onSettingsChange({ showBodyVisibility: event.target.checked })
            }
          />
          <span>显示可见月（地）区域</span>
        </label>

        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.showGlobeGraticule}
            onChange={(event) =>
              onSettingsChange({ showGlobeGraticule: event.target.checked })
            }
          />
          <span>显示三维经纬网</span>
        </label>

        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.showGlobeAxis}
            onChange={(event) =>
              onSettingsChange({ showGlobeAxis: event.target.checked })
            }
          />
          <span>显示自转轴 / 自转方向</span>
        </label>

        <label className="field">
          <span className="field__label">经纬网间隔</span>
          <select
            value={settings.gridIntervalDeg}
            onChange={(event) =>
              onSettingsChange({ gridIntervalDeg: Number(event.target.value) })
            }
          >
            {GRID_INTERVAL_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {value}°
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="field__label">投影显示范围（纬度 ±）</span>
          <select
            value={settings.latLimitDeg}
            onChange={(event) =>
              onSettingsChange({ latLimitDeg: Number(event.target.value) })
            }
          >
            {LAT_LIMIT_OPTIONS.map((value) => (
              <option key={value} value={value}>
                ±{value}°
              </option>
            ))}
          </select>
        </label>
      </details>

      <details className="control-group" open={!narrowLayout}>
        <summary className="control-group__title control-group__summary">天文参数</summary>
        <dl className="param-list">
          <div>
            <dt>儒略日 （JD）</dt>
            <dd>{state.julianDate.toFixed(3)}</dd>
          </div>
          <div>
            <dt>格里日（GD）</dt>
            <dd>
              {utcDateString(state.date)} {utcTimeString(state.date)}
            </dd>
          </div>
          <div>
            <dt>太阳赤纬 δ</dt>
            <dd>{formatSigned(state.solar.declinationDeg)}</dd>
          </div>
          <div>
            <dt>太阳黄经 λ</dt>
            <dd>{formatAngle360(state.solar.apparentLongitudeDeg)}</dd>
          </div>
          <div>
            <dt>地球日下点</dt>
            <dd>{formatGeo(state.earth.subsolarLatDeg, state.earth.subsolarLonDeg)}</dd>
          </div>
          <div>
            <dt>月球日下点</dt>
            <dd>{formatGeo(state.moon.subsolarLatDeg, state.moon.subsolarLonDeg)}</dd>
          </div>
          <div>
            <dt>月球相位角</dt>
            <dd>{state.moon.phaseAngleDeg.toFixed(1)}°</dd>
          </div>
          <div>
            <dt>地面照亮比例</dt>
            <dd>{(state.earth.illuminatedFraction * 100).toFixed(1)}%</dd>
          </div>
          <div>
            <dt>月面照亮比例</dt>
            <dd>{(state.moon.illuminatedFraction * 100).toFixed(1)}%</dd>
          </div>
          <div>
            <dt>地日距离</dt>
            <dd>{state.solar.distanceAu.toFixed(4)} AU</dd>
          </div>
          <div>
            <dt>地月距离</dt>
            <dd>{Math.round(state.moon.position.distanceKm).toLocaleString('en-US')} km</dd>
          </div>
        </dl>
      </details>
    </aside>
  );
}
