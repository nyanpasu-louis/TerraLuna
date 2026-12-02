import type { AstronomicalState } from '../types/astronomy';
import type { DisplaySettings } from '../types/map';
import { GRID_INTERVAL_OPTIONS, LAT_LIMIT_OPTIONS } from '../config';
import type { FunctionDefinition } from '../functions/types';
import { formatAngle360, formatGeo, formatSigned, utcDateString, utcTimeString } from '../utils/format';
import { TimeController, type TimeControllerProps } from './TimeController';

export interface ControlPanelProps
  extends Omit<
    TimeControllerProps,
    'solarLongitudeDeg' | 'phaseAgeDeg' | 'illuminatedFraction'
  > {
  state: AstronomicalState;
  settings: DisplaySettings;
  functionDefinition: FunctionDefinition;
  onSettingsChange: (patch: Partial<DisplaySettings>) => void;
}

export function ControlPanel({
  state,
  settings,
  functionDefinition,
  onSettingsChange,
  ...timeProps
}: ControlPanelProps) {
  return (
    <aside className="control-panel">
      <TimeController
        {...timeProps}
        solarLongitudeDeg={state.solar.apparentLongitudeDeg}
        phaseAgeDeg={state.moon.phaseAgeDeg}
        illuminatedFraction={state.moon.illuminatedFraction}
      />

      <section className="control-group">
        <h2 className="control-group__title">地图控制</h2>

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
      </section>

      <section className="control-group">
        <h2 className="control-group__title">天文参数</h2>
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
      </section>

      <div className="precision-note">
        <p>
          地图采用墨卡托投影，东经为正。太阳高度角 ≥&nbsp;0° 判定为白昼；晨昏过渡区位于日照边界两侧各 6°。
        </p>
        <p>
          太阳位置采用 Meeus 低精度历表；月球星历与姿态基于 IAU 2000 主要周期项，为近似模型。
          太阳黄经以春分点为 0° 向东递增；地球与月球照亮比例按 (1&nbsp;+&nbsp;cos&nbsp;相位角)&nbsp;/&nbsp;2
          计算，结果互补、总和为 100%。
        </p>
        <div className="fn-model">
          <p>{functionDefinition.coordinateSystem}</p>
          <p>{functionDefinition.modelNote}</p>
        </div>
      </div>
    </aside>
  );
}
