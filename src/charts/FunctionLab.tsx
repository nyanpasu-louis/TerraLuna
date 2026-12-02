import { useEffect, useMemo, useRef, useState } from 'react';
import type { AstronomicalState } from '../types/astronomy';
import type { GeoPoint } from '../types/coordinates';
import type { BodyKind } from '../types/map';
import { clamp, normalize180, normalize360 } from '../astronomy/coordinateTransform';
import { lunationBounds } from '../astronomy/timeSolve';
import {
  AXIS_SAMPLES,
  buildAltitudeField,
  buildCurveSeries,
  buildFieldColumns,
  buildTimeAxis,
  currentAxisValue,
  evaluateFunction,
  fieldXSampleCount,
  formatSolarHours,
  functionDefinition,
  instantAtFieldPoint,
  localTrueSolarTimeHours,
  timeAtAxisX,
} from '../functions';
import type {
  AxisMode,
  CurveSpec,
  FunctionDefinition,
  FunctionId,
  SeriesPoint,
} from '../functions/types';
import { formatLatitude, formatLongitude, utcDateString, utcTimeString } from '../utils/format';
import { FunctionSelector } from './FunctionSelector';
import { FunctionParameters } from './FunctionParameters';
import { MultiCurveLegend } from './MultiCurveLegend';
import { FunctionChart } from './FunctionChart';
import { FieldChart } from './FieldChart';
import { FormulaPanel } from './FormulaPanel';
import { CURVE_PALETTE, MAX_EXTRA_LATITUDES, PRIMARY_CURVE_COLOR } from './palette';

const DAY_MS = 86_400_000;

const DEFAULT_POSITIONS: Record<BodyKind, GeoPoint> = {
  earth: { lat: 30, lon: 120 },
  moon: { lat: 0, lon: 0 },
};

function samePoint(a: GeoPoint, b: GeoPoint): boolean {
  return (
    Math.abs(a.lat - b.lat) < 1e-6 && Math.abs(normalize180(a.lon - b.lon)) < 1e-6
  );
}

function extrema(points: SeriesPoint[]): {
  max: { x: number; y: number } | null;
  min: { x: number; y: number } | null;
} {
  if (points.length === 0) return { max: null, min: null };
  let max = points[0];
  let min = points[0];
  for (const point of points) {
    if (point.y > max.y) max = point;
    if (point.y < min.y) min = point;
  }
  return { max: { x: max.x, y: max.y }, min: { x: min.x, y: min.y } };
}

export interface FunctionLabProps {
  state: AstronomicalState;
  simTimeMs: number;
  onTimeChange: (date: Date) => void;
  selected: Record<BodyKind, GeoPoint | null>;
  onSelect: (body: BodyKind, point: GeoPoint | null) => void;
  onDefinitionChange: (definition: FunctionDefinition) => void;
}

export function FunctionLab({
  state,
  simTimeMs,
  onTimeChange,
  selected,
  onSelect,
  onDefinitionChange,
}: FunctionLabProps) {
  const [functionId, setFunctionId] = useState<FunctionId>(() =>
    selected.earth
      ? 'earthSolarAltitude'
      : selected.moon
        ? 'moonSolarAltitude'
        : 'earthDaylight',
  );
  const [axisMode, setAxisMode] = useState<AxisMode>('solarLongitude');
  const [positions, setPositions] = useState<Record<BodyKind, GeoPoint>>(() => ({
    earth: selected.earth ? { ...selected.earth } : DEFAULT_POSITIONS.earth,
    moon: selected.moon ? { ...selected.moon } : DEFAULT_POSITIONS.moon,
  }));
  const [extraLats, setExtraLats] = useState<number[]>([]);
  const [timeSpanDays, setTimeSpanDays] = useState(30);
  const [showGrid, setShowGrid] = useState(true);
  const [showZeroLine, setShowZeroLine] = useState(true);
  const [showMaxMin, setShowMaxMin] = useState(true);

  const definition = functionDefinition(functionId);
  const primaryBody = definition.body;
  const primary = positions[primaryBody];
  // Altitudes depend on the season *and* on the time of day, so they are drawn
  // as a two-variable field instead of a single-valued curve.
  const fieldMode = definition.chart === 'field';

  useEffect(() => {
    onDefinitionChange(definition);
  }, [definition, onDefinitionChange]);

  // A selection coming from a map or a 3D globe updates the lab's observation
  // point and focuses the matching solar-altitude function. Selections the lab
  // itself pushed are ignored, so dragging a slider never flips the function.
  const lastPushed = useRef<Record<BodyKind, GeoPoint | null>>({
    earth: null,
    moon: null,
  });
  const lastSelection = useRef<Record<BodyKind, GeoPoint | null>>({
    earth: null,
    moon: null,
  });
  useEffect(() => {
    (['earth', 'moon'] as const).forEach((body) => {
      const selection = selected[body];
      const previous = lastSelection.current[body];
      lastSelection.current[body] = selection ?? null;
      if (!selection) return;
      // Only the body whose selection actually changed may retarget the lab.
      if (previous && samePoint(previous, selection)) return;
      const pushed = lastPushed.current[body];
      if (pushed && samePoint(pushed, selection)) {
        lastPushed.current[body] = null;
        return;
      }
      setPositions((previousPositions) =>
        samePoint(previousPositions[body], selection)
          ? previousPositions
          : {
              ...previousPositions,
              [body]: { lat: selection.lat, lon: normalize180(selection.lon) },
            },
      );
      setFunctionId(body === 'earth' ? 'earthSolarAltitude' : 'moonSolarAltitude');
    });
  }, [selected]);

  const updatePoint = (body: BodyKind, patch: Partial<GeoPoint>) => {
    const previous = positions[body];
    const next: GeoPoint = {
      lat: clamp(patch.lat ?? previous.lat, -90, 90),
      lon: normalize180(patch.lon ?? previous.lon),
    };
    lastPushed.current[body] = next;
    setPositions((value) => ({ ...value, [body]: next }));
    onSelect(body, next);
  };

  // The phase axis spans exactly one lunation so 0–360 deg maps to a continuous
  // physical interval. Track that lunation without recomputing every frame.
  const dayIndex = Math.floor(simTimeMs / DAY_MS);
  const [phaseLunation, setPhaseLunation] = useState(() => lunationBounds(simTimeMs));
  useEffect(() => {
    if (fieldMode || axisMode !== 'phase') return;
    const bounds = lunationBounds(simTimeMs);
    setPhaseLunation((previous) =>
      previous.startMs === bounds.startMs && previous.endMs === bounds.endMs
        ? previous
        : bounds,
    );
    // `dayIndex` throttles this expensive search to once per simulated day.
  }, [fieldMode, axisMode, dayIndex]);

  const [timeCenterMs, setTimeCenterMs] = useState(simTimeMs);
  useEffect(() => {
    if (axisMode !== 'time') return;
    const span = timeSpanDays * DAY_MS;
    if (
      simTimeMs < timeCenterMs - span / 2 ||
      simTimeMs > timeCenterMs + span / 2
    ) {
      setTimeCenterMs(simTimeMs);
    }
  }, [axisMode, simTimeMs, timeSpanDays, timeCenterMs]);

  // Entering the time axis should place the current instant at the window centre.
  const previousAxisMode = useRef(axisMode);
  useEffect(() => {
    if (axisMode === 'time' && previousAxisMode.current !== 'time') {
      setTimeCenterMs(simTimeMs);
    }
    previousAxisMode.current = axisMode;
  }, [axisMode, simTimeMs]);

  const solarYear = new Date(simTimeMs).getUTCFullYear();
  const solarAnchorMs = Date.UTC(solarYear, 0, 1);
  const timeWindowStartMs = timeCenterMs - (timeSpanDays * DAY_MS) / 2;

  const axis = useMemo(() => {
    if (fieldMode) return null;
    const anchorMs =
      axisMode === 'solarLongitude'
        ? solarAnchorMs
        : axisMode === 'phase'
          ? phaseLunation.startMs
          : timeWindowStartMs;
    return buildTimeAxis({
      mode: axisMode,
      anchorMs,
      phaseEndMs: phaseLunation.endMs,
      timeSpanDays,
      samples: AXIS_SAMPLES,
    });
  }, [
    fieldMode,
    axisMode,
    solarAnchorMs,
    phaseLunation,
    timeWindowStartMs,
    timeSpanDays,
  ]);

  // The year-long columns only depend on the solar year, so changing the
  // latitude rebuilds just the cheap altitude grid.
  const fieldXCount = fieldXSampleCount(definition.id);
  const fieldColumns = useMemo(
    () =>
      fieldMode
        ? buildFieldColumns(primaryBody, solarAnchorMs, fieldXCount)
        : [],
    [fieldMode, primaryBody, solarAnchorMs, fieldXCount],
  );
  const field = useMemo(
    () =>
      fieldMode && fieldColumns.length > 0
        ? buildAltitudeField(definition.id, primaryBody, fieldColumns, primary.lat)
        : null,
    [fieldMode, definition.id, primaryBody, fieldColumns, primary.lat],
  );

  const curves = useMemo<CurveSpec[]>(() => {
    const list: CurveSpec[] = [
      {
        id: 'primary',
        latDeg: primary.lat,
        lonDeg: primary.lon,
        label: `当前 φ ${formatLatitude(primary.lat, 1)} · λ ${formatLongitude(primary.lon, 1)}`,
        color: PRIMARY_CURVE_COLOR,
        primary: true,
      },
    ];
    let index = 0;
    for (const lat of extraLats) {
      if (Math.abs(lat - primary.lat) < 0.5) continue;
      list.push({
        id: `lat-${lat}`,
        latDeg: lat,
        lonDeg: primary.lon,
        label: `φ ${formatLatitude(lat, 1)}`,
        color: CURVE_PALETTE[index % CURVE_PALETTE.length],
        primary: false,
      });
      index += 1;
    }
    return list;
  }, [primary.lat, primary.lon, extraLats]);

  const series = useMemo(
    () => (axis ? buildCurveSeries(definition, axis, curves) : []),
    [definition, axis, curves],
  );

  const current = useMemo(
    () => evaluateFunction(functionId, state, primary.lat, primary.lon),
    [functionId, state, primary.lat, primary.lon],
  );

  const currentX = fieldMode
    ? normalize360(state.solar.apparentLongitudeDeg)
    : currentAxisValue(axisMode, state, simTimeMs, timeWindowStartMs);
  const currentHours = fieldMode
    ? localTrueSolarTimeHours(state, primaryBody, primary.lon)
    : 0;

  const primarySeries = series.find((item) => item.primary) ?? series[0];
  const stats = primarySeries
    ? extrema(primarySeries.points)
    : { max: null, min: null };

  const axisXLabel = fieldMode
    ? `λ☉ ${currentX.toFixed(1)}° · T ${formatSolarHours(currentHours)}`
    : axisMode === 'time'
      ? `${utcDateString(new Date(simTimeMs))} ${utcTimeString(new Date(simTimeMs))}`
      : `${currentX.toFixed(2)}°`;

  const formatExtremumX = (x: number): string => {
    if (!axis || axis.domain.mode !== 'time') return `${x.toFixed(0)}°`;
    const ms = timeAtAxisX(axis, x);
    return `${utcDateString(new Date(ms)).slice(5)} ${utcTimeString(new Date(ms)).slice(0, 5)}`;
  };

  const toggleExtraLat = (lat: number) => {
    setExtraLats((previous) =>
      previous.includes(lat)
        ? previous.filter((value) => value !== lat)
        : [...previous, lat].slice(0, MAX_EXTRA_LATITUDES),
    );
  };

  return (
    <section className="function-lab">
      <header className="map-panel__head">
        <h2 className="map-panel__title">函数分析</h2>
      </header>

      <div className="function-lab__controls">
        <FunctionSelector
          definition={definition}
          axisMode={axisMode}
          timeSpanDays={timeSpanDays}
          onFunctionChange={setFunctionId}
          onAxisModeChange={setAxisMode}
          onTimeSpanDaysChange={setTimeSpanDays}
          showGrid={showGrid}
          showZeroLine={showZeroLine}
          showMaxMin={showMaxMin}
          onToggleOption={(key, value) => {
            if (key === 'grid') setShowGrid(value);
            if (key === 'zeroLine') setShowZeroLine(value);
            if (key === 'maxMin') setShowMaxMin(value);
          }}
        />

        <FunctionParameters
          definition={definition}
          latDeg={primary.lat}
          lonDeg={primary.lon}
          onLatChange={(lat) => updatePoint(primaryBody, { lat })}
          onLonChange={(lon) => updatePoint(primaryBody, { lon })}
          extraLats={extraLats}
          onToggleExtraLat={toggleExtraLat}
          onClearExtraLats={() => setExtraLats([])}
        />
      </div>

      {field && fieldColumns.length > 0 ? (
        <FieldChart
          definition={definition}
          field={field}
          currentX={currentX}
          currentHours={currentHours}
          currentValue={current.value}
          onPick={(x, hours) =>
            onTimeChange(
              new Date(
                instantAtFieldPoint(primaryBody, fieldColumns, x, hours, primary.lon),
              ),
            )
          }
          showGrid={showGrid}
          showContour={showZeroLine}
        />
      ) : (
        <>
          <MultiCurveLegend series={series} />
          {axis ? (
            <FunctionChart
              definition={definition}
              domain={axis.domain}
              series={series}
              currentX={currentX}
              currentY={current.value}
              currentNote={current.note}
              onPickX={(x) => onTimeChange(new Date(timeAtAxisX(axis, x)))}
              showGrid={showGrid}
              showZeroLine={showZeroLine}
              showMaxMin={showMaxMin}
            />
          ) : null}
        </>
      )}

      <FormulaPanel
        definition={definition}
        sample={current}
        axisXLabel={axisXLabel}
        max={fieldMode ? null : stats.max}
        min={fieldMode ? null : stats.min}
        formatExtremumX={formatExtremumX}
      />
    </section>
  );
}
