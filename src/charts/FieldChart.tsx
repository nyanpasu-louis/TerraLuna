import { useId, useMemo, useState, type MouseEvent as ReactMouseEvent } from 'react';
import type { FunctionDefinition } from '../functions/types';
import type { AltitudeField } from '../functions/field';
import { formatSolarHours, sampleField } from '../functions/field';
import { useElementSize } from '../hooks/useElementSize';
import { COLOR_GRID, COLOR_INK_SOFT } from './chartColors';
import { ALTITUDE_GRADIENT, ALTITUDE_TICKS, altitudeColor } from './fieldColors';

const MARGIN = { left: 56, right: 16, top: 20, bottom: 62 };
const MIN_SVG_WIDTH = 320;
const MIN_SVG_HEIGHT = 280;
const X_MAX = 360;
const Y_MAX = 24;

const X_TICKS = [0, 45, 90, 135, 180, 225, 270, 315, 360].map((value) => ({
  value,
  major: value % 90 === 0,
}));
const SEASON_MARKS: Record<number, string> = {
  0: '春分',
  90: '夏至',
  180: '秋分',
  270: '冬至',
};
const Y_TICKS = [0, 4, 8, 12, 16, 20, 24];

function renderFieldImage(field: AltitudeField): string {
  const cols = field.xs.length;
  const rows = field.ys.length;
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const context = canvas.getContext('2d');
  if (!context) return '';
  const image = context.createImageData(cols, rows);
  for (let row = 0; row < rows; row += 1) {
    // Canvas row 0 is the top, which is the largest solar time.
    const values = field.z[rows - 1 - row];
    for (let col = 0; col < cols; col += 1) {
      const [r, g, b] = altitudeColor(values[col]);
      const index = (row * cols + col) * 4;
      image.data[index] = r;
      image.data[index + 1] = g;
      image.data[index + 2] = b;
      image.data[index + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

export interface FieldChartProps {
  definition: FunctionDefinition;
  field: AltitudeField;
  currentX: number;
  currentHours: number;
  currentValue: number;
  onPick: (x: number, hours: number) => void;
  showGrid: boolean;
  showContour: boolean;
}

export function FieldChart({
  definition,
  field,
  currentX,
  currentHours,
  currentValue,
  onPick,
  showGrid,
  showContour,
}: FieldChartProps) {
  const { ref, size } = useElementSize<HTMLDivElement>();
  const width = Math.max(size.width, MIN_SVG_WIDTH);
  const height = Math.max(size.height, MIN_SVG_HEIGHT);
  const plotWidth = Math.max(10, width - MARGIN.left - MARGIN.right);
  const plotHeight = Math.max(10, height - MARGIN.top - MARGIN.bottom);
  const clipId = useId();

  const [hover, setHover] = useState<{ x: number; hours: number } | null>(null);

  const imageUrl = useMemo(() => renderFieldImage(field), [field]);

  const sx = (x: number) => MARGIN.left + (x / X_MAX) * plotWidth;
  const sy = (hours: number) =>
    MARGIN.top + (1 - hours / Y_MAX) * plotHeight;

  const pointerData = (event: ReactMouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    if (
      px < MARGIN.left ||
      px > MARGIN.left + plotWidth ||
      py < MARGIN.top ||
      py > MARGIN.top + plotHeight
    ) {
      return null;
    }
    return {
      x: Math.min(Math.max(((px - MARGIN.left) / plotWidth) * X_MAX, 0), X_MAX),
      hours: Math.min(
        Math.max((1 - (py - MARGIN.top) / plotHeight) * Y_MAX, 0),
        Y_MAX,
      ),
    };
  };

  const handleMove = (event: ReactMouseEvent<SVGSVGElement>) => {
    setHover(pointerData(event));
  };

  const hoverValue = hover ? sampleField(field, hover.x, hover.hours) : null;

  const readout = hover
    ? `λ☉ ${hover.x.toFixed(1)}° · T ${formatSolarHours(hover.hours)} · h = ${
        hoverValue == null ? '—' : hoverValue.toFixed(definition.yDigits)
      } ${definition.yUnit}`
    : `当前 λ☉ ${currentX.toFixed(1)}° · T ${formatSolarHours(currentHours)} · h = ${currentValue.toFixed(
        definition.yDigits,
      )} ${definition.yUnit}`;

  const contourPath = useMemo(
    () =>
      field.contour
        .map(
          (segment) =>
            `M${segment.x0.toFixed(2)},${segment.y0.toFixed(2)}L${segment.x1.toFixed(
              2,
            )},${segment.y1.toFixed(2)}`,
        )
        .join(' '),
    [field.contour],
  );

  const timeAxisLabel =
    definition.body === 'moon'
      ? '月球地方真太阳时 / 月球时'
      : '地方真太阳时 / h';

  const hoverPoint = hover
    ? { px: sx(hover.x), py: sy(hover.hours) }
    : null;

  return (
    <div className="fn-chart fn-chart--field">
      <div className="fn-chart__bar">
        <span className="fn-chart__readout">{readout}</span>
        <span className="fn-fieldchart__hint">点击图谱跳转日期与时刻</span>
      </div>

      <div className="fn-chart__stage" ref={ref}>
        <svg
          className="fn-chart__svg fn-fieldchart__svg"
          width={width}
          height={height}
          role="img"
          aria-label={`${definition.name} 二维图谱：横轴太阳视黄经，纵轴地方真太阳时`}
          onPointerMove={handleMove}
          onPointerLeave={() => setHover(null)}
          onClick={(event) => {
            const point = pointerData(event);
            if (point) onPick(point.x, point.hours);
          }}
        >
          <defs>
            <clipPath id={clipId}>
              <rect
                x={MARGIN.left}
                y={MARGIN.top}
                width={plotWidth}
                height={plotHeight}
              />
            </clipPath>
          </defs>

          <g clipPath={`url(#${clipId})`}>
            <image
              href={imageUrl}
              x={MARGIN.left}
              y={MARGIN.top}
              width={plotWidth}
              height={plotHeight}
              preserveAspectRatio="none"
            />
          </g>

          {showGrid
            ? X_TICKS.map((tick) => (
                <line
                  key={`gx-${tick.value}`}
                  x1={sx(tick.value)}
                  x2={sx(tick.value)}
                  y1={MARGIN.top}
                  y2={MARGIN.top + plotHeight}
                  stroke={COLOR_GRID}
                  strokeWidth={0.6}
                  strokeDasharray="3 4"
                  opacity={0.7}
                />
              ))
            : null}
          {showGrid
            ? Y_TICKS.map((tick) => (
                <line
                  key={`gy-${tick}`}
                  x1={MARGIN.left}
                  x2={MARGIN.left + plotWidth}
                  y1={sy(tick)}
                  y2={sy(tick)}
                  stroke={COLOR_GRID}
                  strokeWidth={0.6}
                  strokeDasharray="3 4"
                  opacity={0.7}
                />
              ))
            : null}

          {showContour && contourPath ? (
            <g clipPath={`url(#${clipId})`} pointerEvents="none">
              <path
                d={contourPath}
                fill="none"
                stroke="rgba(var(--paper-rgb), 0.9)"
                strokeWidth={2.4}
              />
              <path
                d={contourPath}
                fill="none"
                stroke="rgba(var(--ink-rgb), 0.8)"
                strokeWidth={1}
                strokeDasharray="5 4"
              />
            </g>
          ) : null}

          <rect
            x={MARGIN.left}
            y={MARGIN.top}
            width={plotWidth}
            height={plotHeight}
            fill="none"
            stroke={COLOR_INK_SOFT}
            strokeWidth={0.9}
          />

          {X_TICKS.map((tick) => (
            <g key={`tx-${tick.value}`}>
              <line
                x1={sx(tick.value)}
                x2={sx(tick.value)}
                y1={MARGIN.top + plotHeight}
                y2={MARGIN.top + plotHeight + (tick.major ? 5 : 3)}
                stroke={COLOR_INK_SOFT}
                strokeWidth={0.8}
              />
              {tick.major ? (
                <text
                  x={sx(tick.value)}
                  y={MARGIN.top + plotHeight + 17}
                  textAnchor="middle"
                  className="fn-axis-text"
                >
                  {`${tick.value}°`}
                </text>
              ) : null}
              {SEASON_MARKS[tick.value] ? (
                <text
                  x={sx(tick.value)}
                  y={MARGIN.top + plotHeight + 31}
                  textAnchor="middle"
                  className="fn-axis-text fn-axis-text--soft"
                >
                  {SEASON_MARKS[tick.value]}
                </text>
              ) : null}
            </g>
          ))}
          {Y_TICKS.map((tick) => (
            <g key={`ty-${tick}`}>
              <line
                x1={MARGIN.left - 5}
                x2={MARGIN.left}
                y1={sy(tick)}
                y2={sy(tick)}
                stroke={COLOR_INK_SOFT}
                strokeWidth={0.8}
              />
              <text
                x={MARGIN.left - 8}
                y={sy(tick) + 3.5}
                textAnchor="end"
                className="fn-axis-text"
              >
                {tick}
              </text>
            </g>
          ))}

          <text
            x={MARGIN.left + plotWidth}
            y={MARGIN.top + plotHeight + 48}
            textAnchor="end"
            className="fn-axis-label"
          >
            太阳视黄经 λ☉
          </text>
          <text x={MARGIN.left} y={MARGIN.top - 7} className="fn-axis-label">
            {timeAxisLabel}
          </text>

          {currentX >= 0 && currentX <= X_MAX ? (
            <g pointerEvents="none">
              <line
                x1={sx(currentX)}
                x2={sx(currentX)}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
                stroke="rgba(var(--paper-rgb), 0.75)"
                strokeWidth={2.6}
              />
              <line
                x1={sx(currentX)}
                x2={sx(currentX)}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
                stroke="rgba(var(--ink-rgb), 0.85)"
                strokeWidth={1}
                strokeDasharray="4 3"
              />
              <line
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={sy(currentHours)}
                y2={sy(currentHours)}
                stroke="rgba(var(--paper-rgb), 0.75)"
                strokeWidth={2.6}
              />
              <line
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={sy(currentHours)}
                y2={sy(currentHours)}
                stroke="rgba(var(--ink-rgb), 0.85)"
                strokeWidth={1}
                strokeDasharray="4 3"
              />
              <circle
                cx={sx(currentX)}
                cy={sy(currentHours)}
                r={4}
                fill="var(--paper)"
                stroke="var(--ink)"
                strokeWidth={1.4}
              />
            </g>
          ) : null}

          {hoverPoint ? (
            <g pointerEvents="none">
              <line
                x1={hoverPoint.px}
                x2={hoverPoint.px}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
                stroke="rgba(var(--paper-rgb), 0.8)"
                strokeWidth={2}
              />
              <line
                x1={hoverPoint.px}
                x2={hoverPoint.px}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
                stroke="rgba(var(--ink-rgb), 0.6)"
                strokeWidth={0.9}
                strokeDasharray="3 3"
              />
              <line
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={hoverPoint.py}
                y2={hoverPoint.py}
                stroke="rgba(var(--paper-rgb), 0.8)"
                strokeWidth={2}
              />
              <line
                x1={MARGIN.left}
                x2={MARGIN.left + plotWidth}
                y1={hoverPoint.py}
                y2={hoverPoint.py}
                stroke="rgba(var(--ink-rgb), 0.6)"
                strokeWidth={0.9}
                strokeDasharray="3 3"
              />
              <circle
                cx={hoverPoint.px}
                cy={hoverPoint.py}
                r={3.4}
                fill="none"
                stroke="var(--paper)"
                strokeWidth={2.4}
              />
              <circle
                cx={hoverPoint.px}
                cy={hoverPoint.py}
                r={3.4}
                fill="none"
                stroke="var(--ink)"
                strokeWidth={0.9}
              />
            </g>
          ) : null}
        </svg>
      </div>

      <div className="field-legend">
        <span className="field-legend__label">{definition.yLabel}</span>
        <div className="field-legend__scale">
          <div
            className="field-legend__bar"
            style={{ background: ALTITUDE_GRADIENT }}
          />
          <div className="field-legend__ticks">
            {ALTITUDE_TICKS.map((tick) => (
              <span key={tick}>{tick}°</span>
            ))}
          </div>
        </div>
        <span className="field-legend__key">
          <i className="field-legend__line" />
          {definition.id === 'earthSolarAltitude' || definition.id === 'moonSolarAltitude'
            ? '晨昏线 h = 0°'
            : '地平线 h = 0°'}
        </span>
        {definition.body === 'moon' ? (
          <span className="field-legend__note">
            1 月球时 ≈ 1.23 个地球小时（月球太阳日的 1/24）
          </span>
        ) : null}
      </div>
    </div>
  );
}
