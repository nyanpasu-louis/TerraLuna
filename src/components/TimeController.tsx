import { useState } from 'react';
import { STEP_OPTIONS } from '../config';
import { utcDateString, utcTimeString } from '../utils/format';
import { SliderControl } from './SliderControl';

export interface TimeControllerProps {
  date: Date;
  playing: boolean;
  stepSeconds: number;
  /** Apparent geocentric solar longitude (deg), for the slider tab. */
  solarLongitudeDeg: number;
  /** Lunar phase age (deg, 0 = new moon), for the slider tab. */
  phaseAgeDeg: number;
  /** Illuminated fraction of the lunar disc (0..1), for the slider tab. */
  illuminatedFraction: number;
  onChange: (date: Date) => void;
  onTogglePlay: () => void;
  onPause: () => void;
  onStep: (direction: 1 | -1) => void;
  onStepSecondsChange: (seconds: number) => void;
  onNow: () => void;
}

function replaceDate(date: Date, value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(
    Date.UTC(year, month - 1, day, date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()),
  );
}

function replaceTime(date: Date, value: string): Date {
  const [hours = 0, minutes = 0, seconds = 0] = value.split(':').map(Number);
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hours, minutes, seconds),
  );
}

export function TimeController({
  date,
  playing,
  stepSeconds,
  solarLongitudeDeg,
  phaseAgeDeg,
  illuminatedFraction,
  onChange,
  onTogglePlay,
  onPause,
  onStep,
  onStepSecondsChange,
  onNow,
}: TimeControllerProps) {
  const [mode, setMode] = useState<'clock' | 'slider'>('clock');

  const switchMode = (next: 'clock' | 'slider') => {
    setMode(next);
    // Slider input is meaningless while the clock keeps running.
    if (next === 'slider' && playing) onPause();
  };

  return (
    <section className="control-group">
      <h2 className="control-group__title">时间控制</h2>

      <div className="time-tabs" role="tablist" aria-label="时间控制方式">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'clock'}
          className={`time-tabs__btn${mode === 'clock' ? ' is-active' : ''}`}
          onClick={() => switchMode('clock')}
        >
          时钟控制
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'slider'}
          className={`time-tabs__btn${mode === 'slider' ? ' is-active' : ''}`}
          onClick={() => switchMode('slider')}
        >
          滑块控制
        </button>
      </div>

      {mode === 'clock' ? (
        <>
          <div className="clock-fields">
            <label className="field">
              <span className="field__label">日期（UTC）</span>
              <input
                type="date"
                value={utcDateString(date)}
                onChange={(event) => onChange(replaceDate(date, event.target.value))}
              />
            </label>

            <label className="field">
              <span className="field__label">时间（UTC）</span>
              <input
                type="time"
                step={1}
                value={utcTimeString(date)}
                onChange={(event) => onChange(replaceTime(date, event.target.value))}
              />
            </label>
          </div>

          <div className="transport">
            <button
              type="button"
              className="transport__btn"
              onClick={() => onStep(-1)}
              title="后退一个步长"
            >
              ‹‹
            </button>
            <button
              type="button"
              className="transport__btn transport__btn--play"
              onClick={onTogglePlay}
            >
              <span className="playback-label">{playing ? '暂停' : '播放'}</span>
            </button>
            <button
              type="button"
              className="transport__btn"
              onClick={() => onStep(1)}
              title="前进一个步长"
            >
              ››
            </button>
          </div>

          <label className="field">
            <span className="field__label">时间步长 / 播放速度</span>
            <select
              value={stepSeconds}
              onChange={(event) => onStepSecondsChange(Number(event.target.value))}
            >
              {STEP_OPTIONS.map((option) => (
                <option key={option.seconds} value={option.seconds}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <button type="button" className="ghost-button" onClick={onNow}>
            回到当前时刻
          </button>
        </>
      ) : (
        <SliderControl
          date={date}
          playing={playing}
          solarLongitudeDeg={solarLongitudeDeg}
          phaseAgeDeg={phaseAgeDeg}
          illuminatedFraction={illuminatedFraction}
          onChange={onChange}
          onTogglePlay={onTogglePlay}
        />
      )}
    </section>
  );
}
