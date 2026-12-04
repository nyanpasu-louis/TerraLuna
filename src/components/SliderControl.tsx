import type { CSSProperties } from 'react';
import { normalize360 } from '../astronomy/coordinateTransform';
import { solveTimeForPhaseAge, solveTimeForSolarLongitude } from '../astronomy/timeSolve';
import { PHASE_TICKS, phaseNameForAge } from '../data/lunarPhases';
import { SOLAR_TERM_MAJOR_TICKS, SOLAR_TERMS, solarTermFor } from '../data/solarTerms';

const SOLAR_SLIDER_ENDPOINT = { ...solarTermFor(0), longitudeDeg: 360 };

export interface SliderControlProps {
  date: Date;
  playing: boolean;
  /** Apparent geocentric solar longitude (deg). */
  solarLongitudeDeg: number;
  /** Phase age (deg, 0 = new moon, 180 = full moon). */
  phaseAgeDeg: number;
  /** Illuminated fraction of the lunar disc, 0..1. */
  illuminatedFraction: number;
  onChange: (date: Date) => void;
  onTogglePlay: () => void;
}

/** Labels at 0 % and 100 % must not spill outside the track. */
function tickShift(percent: number): string {
  if (percent <= 0) return 'none';
  if (percent >= 100) return 'translateX(-100%)';
  return 'translateX(-50%)';
}

/** Share of the rounded track that is filled with the accent colour. */
function fillStyle(value: number, min: number, max: number): CSSProperties {
  const percent = ((value - min) / (max - min)) * 100;
  return { '--fill': `${Math.min(Math.max(percent, 0), 100).toFixed(2)}%` } as CSSProperties;
}

export function SliderControl({
  date,
  playing,
  solarLongitudeDeg,
  phaseAgeDeg,
  illuminatedFraction,
  onChange,
  onTogglePlay,
}: SliderControlProps) {
  const ms = date.getTime();
  // Snap to the slider grid, then wrap: 359.996..360 would otherwise read as
  // "360.00°" and fall into the last solar term instead of 春分.
  const longitude = Number(normalize360(solarLongitudeDeg).toFixed(2)) % 360;
  const term = solarTermFor(longitude);
  const termEnd = (term.longitudeDeg + 15) % 360;
  const age = Number(normalize360(phaseAgeDeg).toFixed(1)) % 360;
  const phase = phaseNameForAge(age);
  const illuminated = illuminatedFraction * 100;

  return (
    <div className="slider-panel">
      <div className="slider-status">
        <span className="slider-status__text">{playing ? '时间播放中' : '时间已暂停'}</span>
        <button type="button" className="slider-status__btn" onClick={onTogglePlay}>
          <span className="playback-label">{playing ? '暂停' : '⏵ 继续'}</span>
        </button>
      </div>

      <label className="slider-field">
        <span className="slider-field__head">
          <span>太阳黄经 λ</span>
          <span className="slider-field__value">{longitude.toFixed(2)}°</span>
        </span>
        <input
          type="range"
          className="slider-range"
          min={0}
          max={360}
          step={0.5}
          value={Math.round(longitude * 2) / 2 % 360}
          style={fillStyle(Math.round(longitude * 2) / 2 % 360, 0, 360)}
          onChange={(event) =>
            onChange(new Date(solveTimeForSolarLongitude(Number(event.target.value), ms)))
          }
        />
        <span className="slider-ticks">
          {[...SOLAR_TERMS, SOLAR_SLIDER_ENDPOINT].map((item) => (
            <span
              key={item.longitudeDeg}
              className={`slider-ticks__mark${item.longitudeDeg % 90 === 0 ? ' is-major' : ''}`}
              style={{ left: `${(item.longitudeDeg / 360) * 100}%` }}
            />
          ))}
          {[...SOLAR_TERM_MAJOR_TICKS, SOLAR_SLIDER_ENDPOINT].map((item) => {
            const percent = (item.longitudeDeg / 360) * 100;
            return (
              <span
                key={`label-${item.longitudeDeg}`}
                className="slider-ticks__label"
                style={{ left: `${percent}%`, transform: tickShift(percent) }}
              >
                {item.name}
              </span>
            );
          })}
        </span>
        <span className="slider-field__hint">
          当前节气 {term.name}（λ {term.longitudeDeg.toFixed(0)}°–{termEnd.toFixed(0)}°）
        </span>
      </label>

      <label className="slider-field">
        <span className="slider-field__head">
          <span>月相周期</span>
          <span className="slider-field__value">{age.toFixed(1)}°</span>
        </span>
        <input
          type="range"
          className="slider-range"
          min={0}
          max={360}
          step={0.5}
          value={Math.round(age * 2) / 2 % 360}
          style={fillStyle(Math.round(age * 2) / 2 % 360, 0, 360)}
          onChange={(event) =>
            onChange(new Date(solveTimeForPhaseAge(Number(event.target.value), ms)))
          }
        />
        <span className="slider-ticks">
          {PHASE_TICKS.map((tick) => (
            <span
              key={tick.ageDeg}
              className="slider-ticks__mark is-major"
              style={{ left: `${(tick.ageDeg / 360) * 100}%` }}
            />
          ))}
          {PHASE_TICKS.map((tick) => {
            const percent = (tick.ageDeg / 360) * 100;
            return (
              <span
                key={`label-${tick.ageDeg}`}
                className="slider-ticks__label"
                style={{ left: `${percent}%`, transform: tickShift(percent) }}
              >
                {tick.label}
              </span>
            );
          })}
        </span>
        <span className="slider-field__hint">
          当前月相 {phase}　照亮 {illuminated.toFixed(1)}%
        </span>
      </label>
    </div>
  );
}
