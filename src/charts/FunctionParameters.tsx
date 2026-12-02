import type { CSSProperties } from 'react';
import type { FunctionDefinition } from '../functions/types';
import { formatLatitude, formatLongitude } from '../utils/format';

const LAT_PRESETS = [0, 30, 45, 60, 89, -30, -45, -60, -89];
const LON_PRESETS = [-180, -120, -60, 0, 60, 120, 180];

function fillStyle(value: number, min: number, max: number): CSSProperties {
  const percent = ((value - min) / (max - min)) * 100;
  return {
    '--fill': `${Math.min(Math.max(percent, 0), 100).toFixed(2)}%`,
  } as CSSProperties;
}

function latLabel(value: number): string {
  if (Math.abs(value) < 0.05) return '0°';
  return `${Math.abs(value).toFixed(0)}°${value > 0 ? 'N' : 'S'}`;
}

function lonLabel(value: number): string {
  if (Math.abs(value) < 0.05) return '0°';
  if (Math.abs(value) >= 180) return '180°';
  return `${Math.abs(value).toFixed(0)}°${value > 0 ? 'E' : 'W'}`;
}

interface AngleRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  presets: number[];
  presetLabel: (value: number) => string;
  disabled?: boolean;
  disabledHint?: string;
  hint?: string;
  onChange: (value: number) => void;
}

function AngleRow({
  label,
  value,
  min,
  max,
  step,
  display,
  presets,
  presetLabel,
  disabled,
  disabledHint,
  hint,
  onChange,
}: AngleRowProps) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next));
  return (
    <div className={`fn-angle${disabled ? ' is-disabled' : ''}`}>
      <div className="fn-angle__head">
        <span className="fn-angle__label">{label}</span>
        <input
          className="fn-angle__number"
          type="number"
          min={min}
          max={max}
          step={step}
          value={Number(value.toFixed(1))}
          disabled={disabled}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(clamp(next));
          }}
          aria-label={label}
        />
        <span className="fn-angle__value">{display}</span>
      </div>
      <input
        type="range"
        className="slider-range"
        min={min}
        max={max}
        step={step}
        value={clamp(value)}
        style={fillStyle(value, min, max)}
        disabled={disabled}
        onChange={(event) => onChange(clamp(Number(event.target.value)))}
      />
      {disabled && disabledHint ? (
        <p className="fn-angle__hint">{disabledHint}</p>
      ) : null}
      {hint ? <p className="fn-angle__hint">{hint}</p> : null}
      <div className="fn-presets">
        {presets.map((preset) => (
          <button
            key={preset}
            type="button"
            className={`fn-chip${Math.abs(preset - value) < 0.5 ? ' is-active' : ''}`}
            disabled={disabled}
            onClick={() => onChange(preset)}
          >
            {presetLabel(preset)}
          </button>
        ))}
      </div>
    </div>
  );
}

export interface FunctionParametersProps {
  definition: FunctionDefinition;
  latDeg: number;
  lonDeg: number;
  onLatChange: (lat: number) => void;
  onLonChange: (lon: number) => void;
  extraLats: number[];
  onToggleExtraLat: (lat: number) => void;
  onClearExtraLats: () => void;
}

export function FunctionParameters({
  definition,
  latDeg,
  lonDeg,
  onLatChange,
  onLonChange,
  extraLats,
  onToggleExtraLat,
  onClearExtraLats,
}: FunctionParametersProps) {
  const isMoon = definition.body === 'moon';
  const isField = definition.chart === 'field';
  return (
    <div className="fn-parameters">
      <AngleRow
        label={isMoon ? '月面纬度 φₘ' : '地理纬度 φ'}
        value={latDeg}
        min={-90}
        max={90}
        step={1}
        display={formatLatitude(latDeg, 1)}
        presets={LAT_PRESETS}
        presetLabel={latLabel}
        onChange={onLatChange}
      />

      <AngleRow
        label={isMoon ? '月面经度 λₘ' : '地理经度 λ'}
        value={lonDeg}
        min={-180}
        max={180}
        step={1}
        display={formatLongitude(lonDeg, 1)}
        presets={LON_PRESETS}
        presetLabel={lonLabel}
        disabled={!definition.usesLongitude}
        disabledHint="本函数（球面日照时长）与经度无关，经度只影响高度角函数。"
        hint={
          isField
            ? '二维图谱中经度只决定当前标记的纵坐标（地方真太阳时），不改变图谱数值。'
            : undefined
        }
        onChange={onLonChange}
      />

      {isField ? null : (
        <div className="fn-compare">
          <div className="fn-compare__head">
            <span>对比纬度</span>
            {extraLats.length > 0 ? (
              <button type="button" className="fn-link" onClick={onClearExtraLats}>
                清除
              </button>
            ) : null}
          </div>
          <div className="fn-presets fn-presets--compare">
            {LAT_PRESETS.filter((lat) => Math.abs(lat - latDeg) >= 0.5).map((lat) => (
              <button
                key={lat}
                type="button"
                className={`fn-chip${extraLats.includes(lat) ? ' is-active' : ''}`}
                onClick={() => onToggleExtraLat(lat)}
              >
                {latLabel(lat)}
              </button>
            ))}
          </div>
          <p className="fn-compare__hint">
            点选纬度可在同一张图上叠加多条曲线；当前纬度始终作为主曲线。
          </p>
        </div>
      )}
    </div>
  );
}
