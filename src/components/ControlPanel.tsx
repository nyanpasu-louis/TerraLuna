import type { AstronomicalState } from '../types/astronomy';
import type { DisplaySettings } from '../types/map';
import { GRID_INTERVAL_OPTIONS, LAT_LIMIT_OPTIONS } from '../config';
import { formatAngle360, formatGeo, formatSigned, utcDateString, utcTimeString } from '../utils/format';
import { TimeController, type TimeControllerProps } from './TimeController';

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
          投影与坐标系：墨卡托投影，东经为正。地球为地固坐标系，太阳方向由 UTC
          时刻的恒星时与太阳赤纬求得；月球为月固（月心）坐标系，太阳方向经 IAU 2000
          月球自转姿态变换到月固系，天平动随姿态模型一并体现。白昼判定为太阳高度角 ≥&nbsp;0°；
          晨昏线两侧各 6° 经度（共 12°，约 0.033 个自转周期）的橘色时段为清晨 / 黄昏。
        </p>
        <p>
          计算说明：太阳位置采用 Meeus 低精度历表；月球姿态采用 IAU 2000
          模型的主要周期项。月球星历为低精度近似，非高精度星历。太阳黄经为地心视黄经，春分点起算
          0°、沿黄道向东递增；地面 / 月面照亮比例均按 (1&nbsp;+&nbsp;cos&nbsp;相位角)&nbsp;/&nbsp;2
          计算，两者的相位角互补，故两者之和为 100%。
        </p>
      </div>
    </aside>
  );
}
