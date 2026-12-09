import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
} from "react";

import type { AstronomicalState } from "../types/astronomy";
import type { GeoPoint } from "../types/coordinates";
import type { BodyKind, DisplaySettings, ViewTransform } from "../types/map";
import type { OppositeBodyView } from "../astronomy/visibility";
import {
  clampUnit,
  dot,
  eclipticToEquatorial,
  rad2deg,
  sphericalToVector,
} from "../astronomy/coordinateTransform";
import { illuminationProfileFor } from "../astronomy/time";
import {
  buildTerminatorBranches,
  solarElevationDeg,
} from "../astronomy/illumination";

import {
  createMercatorMap,
  inverseMercatorY,
  type MercatorMap,
} from "../projection/mercator";
import { buildGraticule } from "../rendering/mapRenderer";
import { buildTerminatorPaths } from "../rendering/terminatorRenderer";
import { renderDaylight } from "../rendering/daylightRenderer";
import { renderVisibility } from "../rendering/visibilityRenderer";
import {
  DAY_OVERLAY,
  NIGHT_OVERLAY,
  TWILIGHT_OVERLAY,
  overlayCss,
} from "../rendering/illuminationPalette";
import { useElementSize } from "../hooks/useElementSize";

const DAY_COLOR = overlayCss(DAY_OVERLAY);
const NIGHT_COLOR = overlayCss(NIGHT_OVERLAY);
const TWILIGHT_COLOR = overlayCss(TWILIGHT_OVERLAY);
const VISIBILITY_FILL = "rgba(126, 152, 141, 0.2)";
const VISIBILITY_LINE = "rgba(95, 122, 112, 0.95)";

export type MapLayerComponent = ComponentType<{ map: MercatorMap }>;

export interface MapViewProps {
  body: BodyKind;
  state: Pick<AstronomicalState, "earth" | "moon" | "solar">;
  settings: DisplaySettings;
  baseFill: string;
  FillLayer: MapLayerComponent;
  LineLayer: MapLayerComponent;
  /** Where the other body is overhead and how much of this body can see it. */
  opposite: OppositeBodyView;
  /** Selected surface point, shared with the 3D globe of the same body. */
  selection: GeoPoint | null;
  onSelect: (point: GeoPoint | null) => void;
}

function tropicLatitude(body: BodyKind, state: MapViewProps["state"]) {
  const tilt = state.solar.obliquityDeg;
  if (body === "earth") return tilt;
  const orientation = state.moon.orientation;
  const lunarPole = sphericalToVector(
    orientation.poleRaDeg,
    orientation.poleDecDeg,
  );
  const eclipticPole = eclipticToEquatorial({ x: 0, y: 0, z: 1 }, tilt);
  return rad2deg(Math.acos(clampUnit(dot(lunarPole, eclipticPole))));
}

export function MapView({
  body,
  state,
  settings,
  baseFill,
  FillLayer,
  LineLayer,
  opposite,

  selection,
  onSelect,
}: MapViewProps) {
  const { ref: containerRef, size } = useElementSize<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const visibilityRef = useRef<HTMLCanvasElement | null>(null);
  const view = useMemo<ViewTransform>(
    () => ({ zoom: 1, offsetX: 0, offsetY: 0 }),
    [],
  );
  const [hover, setHover] = useState<GeoPoint | null>(null);

  const map = useMemo(() => {
    const width = Math.max(1, size.width),
      height = Math.max(1, size.height);
    // Fit all longitudes at one isotropic Mercator scale.
    const limit = inverseMercatorY((Math.PI * height) / width);
    return createMercatorMap(width, height, -limit, limit);
  }, [size.width, size.height]);

  const tropic = tropicLatitude(body, state);
  const referenceParallels = [
    { latitude: tropic, name: "北回归线", dash: "6 3" },
    { latitude: -tropic, name: "南回归线", dash: "6 3" },
  ];
  if (body === "earth") {
    const polarLatitude = 90 - state.solar.obliquityDeg;
    referenceParallels.push(
      { latitude: polarLatitude, name: "北极圈", dash: "2 3" },
      { latitude: -polarLatitude, name: "南极圈", dash: "2 3" },
    );
  }
  const profile = useMemo(
    () => illuminationProfileFor(state, body),
    [state, body],
  );
  const subsolarLat = profile.subsolarLatDeg;
  const subsolarLon = profile.subsolarLonDeg;

  const fillElement = useMemo(() => <FillLayer map={map} />, [FillLayer, map]);
  const lineElement = useMemo(() => <LineLayer map={map} />, [LineLayer, map]);

  const graticule = useMemo(
    () => buildGraticule(map, settings.gridIntervalDeg),
    [map, settings.gridIntervalDeg],
  );

  const terminatorPaths = useMemo(() => {
    if (!settings.showTerminator) return [] as string[];
    const branches = buildTerminatorBranches(
      { subsolarLatDeg: subsolarLat, subsolarLonDeg: subsolarLon },
      map.maxLat,
      map.minLat,
      0.75,
    );
    return buildTerminatorPaths(map, branches);
  }, [map, subsolarLat, subsolarLon, settings.showTerminator]);

  // Daylight canvas.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0 || size.height === 0) return;
    renderDaylight({
      canvas,
      map,
      profile: { subsolarLatDeg: subsolarLat, subsolarLonDeg: subsolarLon },
      view,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      cssWidth: size.width,
      cssHeight: size.height,
      colors: { day: DAY_COLOR, night: NIGHT_COLOR, twilight: TWILIGHT_COLOR },
    });
  }, [map, subsolarLat, subsolarLon, view, size.width, size.height]);

  // Region from which the other body is above the horizon.
  useEffect(() => {
    const canvas = visibilityRef.current;
    if (!canvas) return;
    if (!settings.showBodyVisibility || size.width === 0 || size.height === 0) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    renderVisibility({
      canvas,
      map,
      centerLatDeg: opposite.overhead.lat,
      centerLonDeg: opposite.overhead.lon,
      capRadiusDeg: opposite.capRadiusDeg,
      view,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      cssWidth: size.width,
      cssHeight: size.height,
      fill: VISIBILITY_FILL,
      line: VISIBILITY_LINE,
    });
  }, [
    map,
    opposite,
    settings.showBodyVisibility,
    view,
    size.width,
    size.height,
  ]);

  function point(e: ReactPointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    return map.unproject(e.clientX - rect.left, e.clientY - rect.top);
  }
  const viewBox = `${-view.offsetX / view.zoom} ${-view.offsetY / view.zoom} ${
    Math.max(1, size.width) / view.zoom
  } ${Math.max(1, size.height) / view.zoom}`;
  const copies = [-map.width, 0, map.width];
  const markerScale = 1 / view.zoom;
  // Thin longitude labels around 0° when there is too little room between meridians.
  const longitudeStepPx =
    (map.width * view.zoom * settings.gridIntervalDeg) / 360;
  const longitudeLabelStride = Math.ceil(32 / longitudeStepPx);
  const primeMeridianIndex = Math.round(180 / settings.gridIntervalDeg);
  const longitudeLabels = graticule.longitudeLabels.filter(
    ({ x, anchor }, index) =>
      anchor !== "middle" ||
      ((index - primeMeridianIndex) % longitudeLabelStride === 0 &&
        Math.min(x, map.width - x) * view.zoom >= 36),
  );

  const subsolarXY = map.project({
    lon: profile.subsolarLonDeg,
    lat: profile.subsolarLatDeg,
  });
  const oppositeXY = map.project({
    lon: opposite.overhead.lon,
    lat: opposite.overhead.lat,
  });

  return (
    <div
      ref={containerRef}
      className="map-view"
      onPointerMove={(e) => setHover(point(e))}
      onPointerUp={(e) => onSelect(point(e))}
      onPointerLeave={() => setHover(null)}
      role="application"
      aria-label={body === "earth" ? "地球墨卡托地图" : "月球墨卡托地图"}
    >
      {/* The base surface is a single copy: Natural Earth and the lunar data
          are split at +-180 already, and panning is clamped to the map, so no
          wrap copies are needed (and this keeps the heavy paths cheap). */}
      <svg
        className="map-layer map-base"
        viewBox={viewBox}
        preserveAspectRatio="none"
      >
        <rect
          x={0}
          y={0}
          width={map.width}
          height={map.height}
          fill={baseFill}
        />
        {fillElement}
      </svg>

      <canvas ref={canvasRef} className="map-canvas" />
      <canvas
        ref={visibilityRef}
        className="map-canvas map-canvas--visibility"
      />

      <svg
        className="map-layer map-lines"
        viewBox={viewBox}
        preserveAspectRatio="none"
      >
        {settings.showGraticule &&
          copies.map((offset) => (
            <g
              key={`grat-${offset}`}
              className="graticule"
              transform={`translate(${offset} 0)`}
            >
              {graticule.meridians.map((d, index) => (
                <path
                  key={`m-${index}`}
                  d={d}
                  stroke="var(--graticule)"
                  strokeWidth={0.7}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {graticule.parallels.map((d, index) => (
                <path
                  key={`p-${index}`}
                  d={d}
                  stroke="var(--graticule)"
                  strokeWidth={0.7}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path
                d={`M0 ${map.yForLat(0).toFixed(2)}L${map.width.toFixed(2)} ${map.yForLat(0).toFixed(2)}`}
                stroke="var(--equator)"
                strokeWidth={1}
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}

        {/* Coastlines / lunar features are drawn once (see note on the base layer). */}
        {lineElement}
        {referenceParallels.map(({ latitude, name, dash }) => (
          <line
            key={name}
            x1={0}
            x2={map.width}
            y1={map.yForLat(latitude)}
            y2={map.yForLat(latitude)}
            stroke="var(--accent)"
            strokeWidth={1.25}
            strokeDasharray={dash}
            vectorEffect="non-scaling-stroke"
            aria-label={name}
          />
        ))}

        {copies.map((offset) => (
          <g key={`dyn-${offset}`} transform={`translate(${offset} 0)`}>
            {settings.showTerminator &&
              terminatorPaths.map((d, index) => (
                <path
                  key={`term-${index}`}
                  d={d}
                  fill="none"
                  stroke="var(--terminator)"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}

            {settings.showGraticule && selection && (
              <g className="crosshair">
                <path
                  d={`M0 ${map.yForLat(selection.lat).toFixed(2)}L${map.width.toFixed(2)} ${map.yForLat(selection.lat).toFixed(2)}`}
                  stroke="var(--grid-dashed)"
                  strokeWidth={1}
                  strokeDasharray={`${4 * markerScale} ${4 * markerScale}`}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={`M${map.xForLon(selection.lon).toFixed(2)} 0L${map.xForLon(selection.lon).toFixed(2)} ${map.height.toFixed(2)}`}
                  stroke="var(--grid-dashed)"
                  strokeWidth={1}
                  strokeDasharray={`${4 * markerScale} ${4 * markerScale}`}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )}

            <SunMarker x={subsolarXY.x} y={subsolarXY.y} scale={markerScale} />

            {settings.showSubBody && (
              <OppositeBodyMarker
                kind={body === "earth" ? "moon" : "earth"}
                x={oppositeXY.x}
                y={oppositeXY.y}
                scale={markerScale}
              />
            )}

            {selection && (
              <SelectedMarker
                x={map.xForLon(selection.lon)}
                y={map.yForLat(selection.lat)}
                scale={markerScale}
              />
            )}
          </g>
        ))}
      </svg>

      {settings.showGraticule && (
        <svg
          className="map-layer map-labels"
          viewBox={viewBox}
          preserveAspectRatio="none"
        >
          {longitudeLabels.map((label) => (
            <text
              key={`ll-${label.x}`}
              x={label.x}
              y={label.y}
              textAnchor={label.anchor}
              className="graticule-label"
              style={{ fontSize: `${9 * markerScale}px` }}
            >
              {label.text}
            </text>
          ))}
          {graticule.latitudeLabels.map((label, index) => (
            <text
              key={`la-${index}`}
              x={label.x}
              y={label.y}
              textAnchor={label.anchor}
              className="graticule-label"
              style={{ fontSize: `${9 * markerScale}px` }}
            >
              {label.text}
            </text>
          ))}
        </svg>
      )}
      {hover && (
        <output className="map-tip">
          {hover.lon.toFixed(1)}°E · {hover.lat.toFixed(1)}°N · h☉{" "}
          {solarElevationDeg(hover.lat, hover.lon, profile).toFixed(1)}°
        </output>
      )}
    </div>
  );
}

function SunMarker({ x, y, scale }: { x: number; y: number; scale: number }) {
  const rays = Array.from({ length: 8 }, (_, index) => (index * Math.PI) / 4);
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      className="sun-marker"
    >
      <circle
        r={4.2}
        fill="var(--sun)"
        stroke="var(--sun-deep)"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
      {rays.map((angle, index) => {
        const inner = 6;
        const outer = 9.5;
        return (
          <line
            key={index}
            x1={Math.cos(angle) * inner}
            y1={Math.sin(angle) * inner}
            x2={Math.cos(angle) * outer}
            y2={Math.sin(angle) * outer}
            stroke="var(--sun)"
            strokeWidth={1.2}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </g>
  );
}

/**
 * Crescent for the moon glyph: the part of a circle of radius 5.8 that lies
 * outside a circle of radius 4.9 centred at (3.2, -1.0). The arcs meet at the
 * two computed intersection points, so the outer edge is the long arc round the
 * far side (large-arc + sweep) and the concave edge is the short arc back.
 */
const MOON_CRESCENT_PATH =
  "M4.43 3.74A5.8 5.8 0 1 1 1.51 -5.6A4.9 4.9 0 0 0 4.43 3.74Z";

/**
 * Glyph scale so both icons span the same footprint as the sun marker's rays
 * (radius 9.5): the crescent is drawn at radius 5.8, the globe at 4.7.
 */
const OPPOSITE_GLYPH_SCALE = { moon: 7.7 / 5.8, earth: 7.0 / 4.7 } as const;

function OppositeBodyMarker({
  kind,
  x,
  y,
  scale,
}: {
  kind: "earth" | "moon";
  x: number;
  y: number;
  scale: number;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      className={`opposite-marker is-${kind}`}
    >
      <g transform={`scale(${OPPOSITE_GLYPH_SCALE[kind]})`}>
        {kind === "moon" ? (
          <path
            d={MOON_CRESCENT_PATH}
            fill="var(--moon-mark)"
            stroke="var(--moon-mark-line)"
            strokeWidth={1.1}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : (
          <>
            <circle r={4.7} fill="var(--earth-mark)" />
            <ellipse
              rx={2.1}
              ry={4.7}
              fill="none"
              stroke="rgba(247, 250, 247, 0.85)"
              strokeWidth={0.75}
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1={-4.7}
              y1={0}
              x2={4.7}
              y2={0}
              stroke="rgba(247, 250, 247, 0.85)"
              strokeWidth={0.75}
              vectorEffect="non-scaling-stroke"
            />
            <circle
              r={4.7}
              fill="none"
              stroke="var(--earth-mark-line)"
              strokeWidth={1.2}
              vectorEffect="non-scaling-stroke"
            />
          </>
        )}
      </g>
    </g>
  );
}

function SelectedMarker({
  x,
  y,
  scale,
}: {
  x: number;
  y: number;
  scale: number;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      className="selected-marker"
    >
      <circle
        r={5.5}
        fill="none"
        stroke="var(--selected)"
        strokeWidth={1.6}
        vectorEffect="non-scaling-stroke"
      />
      <circle r={2.2} fill="var(--selected)" />
    </g>
  );
}
