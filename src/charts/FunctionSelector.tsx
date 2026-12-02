import type { AxisMode, FunctionDefinition, FunctionId } from '../functions/types';
import { definitionsForBody } from '../functions/registry';

export const AXIS_MODES: { mode: AxisMode; label: string; hint: string }[] = [
  { mode: 'solarLongitude', label: '黄经', hint: '0°–360° 太阳视黄经' },
  { mode: 'phase', label: '月相', hint: '0°–360° 月相周期' },
  { mode: 'time', label: '时间', hint: '按模拟时刻的连续时间轴' },
];

export const TIME_SPANS = [
  { days: 1, label: '1 天' },
  { days: 7, label: '7 天' },
  { days: 30, label: '1 个月' },
  { days: 92, label: '3 个月' },
  { days: 365, label: '1 年' },
];

export interface FunctionSelectorProps {
  definition: FunctionDefinition;
  axisMode: AxisMode;
  timeSpanDays: number;
  onFunctionChange: (id: FunctionId) => void;
  onAxisModeChange: (mode: AxisMode) => void;
  onTimeSpanDaysChange: (days: number) => void;
  showGrid: boolean;
  showZeroLine: boolean;
  showMaxMin: boolean;
  onToggleOption: (key: 'grid' | 'zeroLine' | 'maxMin', value: boolean) => void;
}

export function FunctionSelector({
  definition,
  axisMode,
  timeSpanDays,
  onFunctionChange,
  onAxisModeChange,
  onTimeSpanDaysChange,
  showGrid,
  showZeroLine,
  showMaxMin,
  onToggleOption,
}: FunctionSelectorProps) {
  const body = definition.body;
  const bodyDefinitions = definitionsForBody(body);
  const axisMeta = AXIS_MODES.find((item) => item.mode === axisMode);
  const isField = definition.chart === 'field';

  return (
    <div className="fn-selector">
      <div className="time-tabs fn-body-tabs" role="tablist" aria-label="计算对象">
        <button
          type="button"
          role="tab"
          aria-selected={body === 'earth'}
          className={`time-tabs__btn${body === 'earth' ? ' is-active' : ''}`}
          onClick={() => {
            if (body !== 'earth') onFunctionChange('earthSolarAltitude');
          }}
        >
          地球
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={body === 'moon'}
          className={`time-tabs__btn${body === 'moon' ? ' is-active' : ''}`}
          onClick={() => {
            if (body !== 'moon') onFunctionChange('moonSolarAltitude');
          }}
        >
          月球
        </button>
      </div>

      <label className="field fn-field">
        <span className="field__label">函数</span>
        <select
          value={definition.id}
          onChange={(event) => onFunctionChange(event.target.value as FunctionId)}
        >
          {bodyDefinitions.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · {item.symbol}
            </option>
          ))}
        </select>
      </label>
      <p className="fn-summary">{definition.summary}</p>

      {isField ? (
        <p className="fn-axis-hint fn-axis-hint--field">
          {body === 'moon'
            ? '二维图谱：横轴为太阳视黄经（覆盖全年，决定季节），纵轴为月球地方真太阳时（覆盖一个月球太阳日）。日期与时刻不再合并为一个变量。'
            : '二维图谱：横轴为太阳视黄经（覆盖全年，决定季节），纵轴为地方真太阳时（覆盖一昼夜）。日期与时刻不再合并为一个变量。'}
        </p>
      ) : (
        <>
          <div className="time-tabs fn-axis-tabs" role="tablist" aria-label="横坐标模式">
            {AXIS_MODES.map((item) => (
              <button
                key={item.mode}
                type="button"
                role="tab"
                aria-selected={axisMode === item.mode}
                className={`time-tabs__btn${axisMode === item.mode ? ' is-active' : ''}`}
                onClick={() => onAxisModeChange(item.mode)}
                title={item.hint}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="fn-axis-hint">横坐标：{axisMeta?.hint}</p>
        </>
      )}

      {!isField && axisMode === 'time' ? (
        <label className="field fn-field">
          <span className="field__label">时间范围</span>
          <select
            value={timeSpanDays}
            onChange={(event) => onTimeSpanDaysChange(Number(event.target.value))}
          >
            {TIME_SPANS.map((item) => (
              <option key={item.days} value={item.days}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <div className="fn-options">
        <label className="mini-toggle">
          <input
            type="checkbox"
            checked={showGrid}
            onChange={(event) => onToggleOption('grid', event.target.checked)}
          />
          <span>网格</span>
        </label>
        <label className="mini-toggle">
          <input
            type="checkbox"
            checked={showZeroLine}
            onChange={(event) => onToggleOption('zeroLine', event.target.checked)}
          />
          <span>{isField ? '零高度线' : '零值线'}</span>
        </label>
        {isField ? null : (
          <label className="mini-toggle">
            <input
              type="checkbox"
              checked={showMaxMin}
              onChange={(event) => onToggleOption('maxMin', event.target.checked)}
            />
            <span>极值点</span>
          </label>
        )}
      </div>
    </div>
  );
}
