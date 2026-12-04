import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type {
  AxisDomain,
  CurveSeries,
  FunctionDefinition,
  SeriesPoint,
} from '../functions/types';
import { useElementSize } from '../hooks/useElementSize';
import { COLOR_GRID, COLOR_INK_SOFT } from './chartColors';
import { utcDateString, utcTimeString } from '../utils/format';

const MARGIN = { left: 56, right: 56, top: 20, bottom: 48 };
const MIN_SVG_WIDTH = 320;
const FALLBACK_SVG_HEIGHT = 260;

interface Window2D {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

function clampWindow(
  start: number,
  end: number,
  baseStart: number,
  baseEnd: number,
  minSpan: number,
): [number, number] {
  const baseSpan = baseEnd - baseStart;
  let span = Math.min(Math.max(end - start, Math.min(minSpan, baseSpan)), baseSpan);
  let from = start;
  if (from < baseStart) from = baseStart;
  if (from + span > baseEnd) from = baseEnd - span;
  return [from, from + span];
}

function interpolateY(points: SeriesPoint[], x: number): number | null {
  if (points.length === 0) return null;
  if (x <= points[0].x) return points[0].y;
  const last = points[points.length - 1];
  if (x >= last.x) return last.y;
  for (let i = 1; i < points.length; i += 1) {
    const right = points[i];
    if (right.x >= x) {
      const left = points[i - 1];
      const span = right.x - left.x;
      const t = span === 0 ? 0 : (x - left.x) / span;
      return left.y + t * (right.y - left.y);
    }
  }
  return last.y;
}

function interpolateTime(points: SeriesPoint[], x: number): number | null {
  if (points.length === 0) return null;
  if (x <= points[0].x) return points[0].timeMs;
  const last = points[points.length - 1];
  if (x >= last.x) return last.timeMs;
  for (let i = 1; i < points.length; i += 1) {
    const right = points[i];
    if (right.x >= x) {
      const left = points[i - 1];
      const span = right.x - left.x;
      const t = span === 0 ? 0 : (x - left.x) / span;
      return left.timeMs + t * (right.timeMs - left.timeMs);
    }
  }
  return last.timeMs;
}

interface Extremum {
  x: number;
  y: number;
}

function extrema(points: SeriesPoint[]): { max: Extremum | null; min: Extremum | null } {
  if (points.length === 0) return { max: null, min: null };
  let max = points[0];
  let min = points[0];
  for (const point of points) {
    if (point.y > max.y) max = point;
    if (point.y < min.y) min = point;
  }
  return { max: { x: max.x, y: max.y }, min: { x: min.x, y: min.y } };
}

export interface FunctionChartProps {
  definition: FunctionDefinition;
  domain: AxisDomain;
  series: CurveSeries[];
  currentX: number | null;
  currentY: number | null;
  currentNote?: string;
  onPickX: (x: number) => void;
  showGrid: boolean;
  showZeroLine: boolean;
  showMaxMin: boolean;
}

export function FunctionChart({
  definition,
  domain,
  series,
  currentX,
  currentY,
  currentNote,
  onPickX,
  showGrid,
  showZeroLine,
  showMaxMin,
}: FunctionChartProps) {
  const { ref, size } = useElementSize<HTMLDivElement>();
  const width = size.width || MIN_SVG_WIDTH;
  const height = size.height || FALLBACK_SVG_HEIGHT;
  const plotWidth = Math.max(10, width - MARGIN.left - MARGIN.right);
  const plotHeight = Math.max(10, height - MARGIN.top - MARGIN.bottom);

  const baseView = useMemo<Window2D>(
    () => ({
      x0: domain.min,
      x1: domain.max,
      y0: definition.yMin,
      y1: definition.yMax,
    }),
    [domain.min, domain.max, definition.yMin, definition.yMax],
  );

  const [view, setView] = useState<Window2D>(baseView);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    view: Window2D;
  } | null>(null);
  const movedRef = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setView(baseView);
    setHoverX(null);
  }, [baseView, definition.id, domain.mode]);

  const sx = (x: number) =>
    MARGIN.left + ((x - view.x0) / (view.x1 - view.x0)) * plotWidth;
  const sy = (y: number) =>
    MARGIN.top + (1 - (y - view.y0) / (view.y1 - view.y0)) * plotHeight;
  const invX = (px: number) =>
    view.x0 + ((px - MARGIN.left) / plotWidth) * (view.x1 - view.x0);

  const zoomAt = (px: number, py: number, factor: number) => {
    setView((previous) => {
      const xAt = previous.x0 + ((px - MARGIN.left) / plotWidth) * (previous.x1 - previous.x0);
      const yAt =
        previous.y1 - ((py - MARGIN.top) / plotHeight) * (previous.y1 - previous.y0);
      const [x0, x1] = clampWindow(
        xAt - (xAt - previous.x0) * factor,
        xAt + (previous.x1 - xAt) * factor,
        baseView.x0,
        baseView.x1,
        (baseView.x1 - baseView.x0) * 0.02,
      );
      const [y0, y1] = clampWindow(
        yAt - (yAt - previous.y0) * factor,
        yAt + (previous.y1 - yAt) * factor,
        baseView.y0,
        baseView.y1,
        (baseView.y1 - baseView.y0) * 0.02,
      );
      return { x0, x1, y0, y1 };
    });
  };

  const resetView = () => {
    setView(baseView);
    setHoverX(null);
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const handler = (event: WheelEvent) => {
      const rect = svg.getBoundingClientRect();
      const px = event.clientX - rect.left;
      const py = event.clientY - rect.top;
      if (
        px < MARGIN.left ||
        px > width - MARGIN.right ||
        py < MARGIN.top ||
        py > height - MARGIN.bottom
      ) {
        return;
      }
      event.preventDefault();
      zoomAt(px, py, event.deltaY > 0 ? 1.15 : 0.87);
    };
    svg.addEventListener('wheel', handler, { passive: false });
    return () => svg.removeEventListener('wheel', handler);
  }, [width, height, baseView]);

  const localPoint = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const handlePointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    const { x, y } = localPoint(event);
    if (x < MARGIN.left || x > width - MARGIN.right) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { startX: x, startY: y, view };
    movedRef.current = false;
    setDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const { x, y } = localPoint(event);
    const drag = dragRef.current;
    if (drag) {
      const dx = x - drag.startX;
      const dy = y - drag.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) movedRef.current = true;
      const xRange = drag.view.x1 - drag.view.x0;
      const yRange = drag.view.y1 - drag.view.y0;
      const [x0, x1] = clampWindow(
        drag.view.x0 - (dx / plotWidth) * xRange,
        drag.view.x1 - (dx / plotWidth) * xRange,
        baseView.x0,
        baseView.x1,
        xRange,
      );
      const [y0, y1] = clampWindow(
        drag.view.y0 + (dy / plotHeight) * yRange,
        drag.view.y1 + (dy / plotHeight) * yRange,
        baseView.y0,
        baseView.y1,
        yRange,
      );
      setView({ x0, x1, y0, y1 });
      return;
    }
    if (x < MARGIN.left || x > width - MARGIN.right) {
      setHoverX(null);
      return;
    }
    setHoverX(Math.min(Math.max(invX(x), domain.min), domain.max));
  };

  const handlePointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (!drag) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!movedRef.current) {
      const { x } = localPoint(event);
      if (x >= MARGIN.left && x <= width - MARGIN.right) {
        onPickX(Math.min(Math.max(invX(x), domain.min), domain.max));
      }
    }
  };

  const primary = series.find((item) => item.primary) ?? series[0];
  const stats = useMemo(
    () => (primary ? extrema(primary.points) : { max: null, min: null }),
    [primary],
  );

  const clipId = 'fn-plot-clip';
  const xTicks = domain.ticks.filter(
    (tick) => tick.value >= view.x0 - 1e-6 && tick.value <= view.x1 + 1e-6,
  );
  const yTicks = definition.yTicks.filter(
    (tick) => tick >= view.y0 - 1e-6 && tick <= view.y1 + 1e-6,
  );

  const hoverY =
    hoverX != null && primary ? interpolateY(primary.points, hoverX) : null;
  const displayX = hoverX ?? currentX;
  const displayY = hoverX != null ? hoverY : currentY;

  const formatAxisX = (x: number): string => {
    if (domain.mode === 'time') {
      const ms = primary ? interpolateTime(primary.points, x) : null;
      if (ms == null) return `${x.toFixed(1)} d`;
      return `${utcDateString(new Date(ms))} ${utcTimeString(new Date(ms))}`;
    }
    return `${x.toFixed(1)}°`;
  };

  const readout =
    displayX == null
      ? '移动鼠标或点击曲线查看数值'
      : `${formatAxisX(displayX)}　${definition.symbol} = ${
          displayY == null ? '—' : displayY.toFixed(definition.yDigits)
        } ${definition.yUnit}${hoverX == null && currentNote ? `　${currentNote}` : ''}`;

  const curvePath = (points: SeriesPoint[]): string =>
    points
      .map(
        (point, index) =>
          `${index === 0 ? 'M' : 'L'}${sx(point.x).toFixed(2)},${sy(point.y).toFixed(2)}`,
      )
      .join(' ');

  const hoverScreenX = hoverX != null ? sx(hoverX) : null;
  const showHover =
    hoverX != null &&
    hoverScreenX != null &&
    hoverScreenX >= MARGIN.left - 1 &&
    hoverScreenX <= width - MARGIN.right + 1;

  return (
    <div className="fn-chart">
      <div className="fn-chart__bar">
        <span className="fn-chart__readout">{readout}</span>
        <div className="fn-chart__tools">
          <button
            type="button"
            title="放大"
            aria-label="放大"
            onClick={() => zoomAt(MARGIN.left + plotWidth / 2, MARGIN.top + plotHeight / 2, 0.8)}
          >
            +
          </button>
          <button
            type="button"
            title="缩小"
            aria-label="缩小"
            onClick={() => zoomAt(MARGIN.left + plotWidth / 2, MARGIN.top + plotHeight / 2, 1.25)}
          >
            −
          </button>
          <button type="button" title="重置视图" onClick={resetView}>
            重置
          </button>
        </div>
      </div>

      <div className="fn-chart__stage" ref={ref}>
        <svg
          ref={svgRef}
          className={`fn-chart__svg${dragging ? ' is-dragging' : ''}`}
          width={width}
          height={height}
          role="img"
          aria-label={`${definition.name} 函数曲线`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            if (!dragRef.current) setHoverX(null);
          }}
          onDoubleClick={resetView}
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

          <rect
            x={MARGIN.left}
            y={MARGIN.top}
            width={plotWidth}
            height={plotHeight}
            fill="rgba(var(--paper-rgb), 0.55)"
          />

          {showGrid
            ? xTicks.map((tick) => (
                <line
                  key={`gx-${tick.value}`}
                  x1={sx(tick.value)}
                  x2={sx(tick.value)}
                  y1={MARGIN.top}
                  y2={MARGIN.top + plotHeight}
                  stroke={COLOR_GRID}
                  strokeWidth={0.7}
                  strokeDasharray="3 4"
                />
              ))
            : null}
          {showGrid
            ? yTicks.map((tick) => (
                <line
                  key={`gy-${tick}`}
                  x1={MARGIN.left}
                  x2={MARGIN.left + plotWidth}
                  y1={sy(tick)}
                  y2={sy(tick)}
                  stroke={COLOR_GRID}
                  strokeWidth={0.7}
                  strokeDasharray="3 4"
                />
              ))
            : null}

          <line
            x1={MARGIN.left}
            x2={MARGIN.left}
            y1={MARGIN.top}
            y2={MARGIN.top + plotHeight}
            stroke={COLOR_INK_SOFT}
            strokeWidth={0.9}
          />
          <line
            x1={MARGIN.left}
            x2={MARGIN.left + plotWidth}
            y1={MARGIN.top + plotHeight}
            y2={MARGIN.top + plotHeight}
            stroke={COLOR_INK_SOFT}
            strokeWidth={0.9}
          />

          {xTicks.map((tick) => (
            <g key={`tx-${tick.value}`}>
              <line
                x1={sx(tick.value)}
                x2={sx(tick.value)}
                y1={MARGIN.top + plotHeight}
                y2={MARGIN.top + plotHeight + (tick.major ? 6 : 3)}
                stroke={COLOR_INK_SOFT}
                strokeWidth={0.8}
              />
              {tick.major ? (
                <text
                  x={sx(tick.value)}
                  y={MARGIN.top + plotHeight + 18}
                  textAnchor="middle"
                  className="fn-axis-text"
                >
                  {tick.label}
                </text>
              ) : null}
            </g>
          ))}
          {yTicks.map((tick) => (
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
                {tick.toFixed(0)}
              </text>
            </g>
          ))}

          <text
            x={MARGIN.left + plotWidth}
            y={MARGIN.top + plotHeight + 38}
            textAnchor="end"
            className="fn-axis-label"
          >
            {domain.label}
          </text>
          <text x={MARGIN.left} y={MARGIN.top - 7} className="fn-axis-label">
            {definition.yLabel} / {definition.yUnit}
          </text>

          {showZeroLine && view.y0 <= 0 && view.y1 >= 0 ? (
            <line
              x1={MARGIN.left}
              x2={MARGIN.left + plotWidth}
              y1={sy(0)}
              y2={sy(0)}
              stroke="#b5867b"
              strokeWidth={0.9}
              strokeDasharray="5 4"
              opacity={0.8}
            />
          ) : null}

          <g clipPath={`url(#${clipId})`}>
            {series.map((item) => (
              <path
                key={item.id}
                d={curvePath(item.points)}
                fill="none"
                stroke={item.color}
                strokeWidth={item.primary ? 2 : 1.3}
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={item.primary ? 1 : 0.85}
              />
            ))}

            {showMaxMin && primary && stats.max
              ? (() => {
                  const max = stats.max as Extremum;
                  const min = stats.min as Extremum;
                  return (
                    <g>
                      <circle cx={sx(max.x)} cy={sy(max.y)} r={3} fill={primary.color} />
                      <circle cx={sx(min.x)} cy={sy(min.y)} r={3} fill={primary.color} />
                    </g>
                  );
                })()
              : null}

            {showHover && hoverScreenX != null
              ? series.map((item) => {
                  const y = interpolateY(item.points, hoverX as number);
                  if (y == null || y < view.y0 || y > view.y1) return null;
                  return (
                    <circle
                      key={`h-${item.id}`}
                      cx={hoverScreenX}
                      cy={sy(y)}
                      r={2.6}
                      fill={item.color}
                      stroke="var(--paper)"
                      strokeWidth={1}
                    />
                  );
                })
              : null}
          </g>

          {showMaxMin && primary && stats.max && stats.min ? (
            <g clipPath={`url(#${clipId})`}>
              <text
                x={sx(stats.max.x)}
                y={sy(stats.max.y) - 7}
                textAnchor="middle"
                className="fn-extrema-text"
              >
                max {stats.max.y.toFixed(definition.yDigits)}
              </text>
              <text
                x={sx(stats.min.x)}
                y={sy(stats.min.y) + 14}
                textAnchor="middle"
                className="fn-extrema-text"
              >
                min {stats.min.y.toFixed(definition.yDigits)}
              </text>
            </g>
          ) : null}

          {showHover && hoverScreenX != null ? (
            <line
              x1={hoverScreenX}
              x2={hoverScreenX}
              y1={MARGIN.top}
              y2={MARGIN.top + plotHeight}
              stroke={COLOR_INK_SOFT}
              strokeWidth={0.8}
              strokeDasharray="3 3"
            />
          ) : null}

          {currentX != null &&
          currentX >= view.x0 &&
          currentX <= view.x1 &&
          currentY != null ? (
            <g>
              <line
                x1={sx(currentX)}
                x2={sx(currentX)}
                y1={MARGIN.top}
                y2={MARGIN.top + plotHeight}
                stroke="var(--accent)"
                strokeWidth={1}
                strokeDasharray="4 3"
                opacity={0.7}
              />
              {currentY >= view.y0 && currentY <= view.y1 ? (
                <circle
                  cx={sx(currentX)}
                  cy={sy(currentY)}
                  r={4}
                  fill="var(--accent)"
                  stroke="var(--paper)"
                  strokeWidth={1.4}
                />
              ) : null}
            </g>
          ) : null}
        </svg>
      </div>
    </div>
  );
}
