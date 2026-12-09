import { useMemo, useState } from "react";
import { computeState, MIN, MAX, type Input, type State } from "./model";
import { dayBounds, wall, instant, type Clock } from "./clock";
import { solveTimeForSolarLongitude } from "./astronomy/timeSolve";
import type { Quantity } from "./quantities";
import type { GeoPoint } from "./types/coordinates";
import katex from "katex";
import "katex/dist/katex.min.css";
type Props = {
  input: Input;
  state: State;
  q: Quantity;
  p: GeoPoint;
  clock: Clock;
  change: (i: Input) => void;
};
const right = 278,
  top = 14,
  bottom = 127;
export function Chart({ input, state, q, p, clock, change }: Props) {
  const daily =
    (q.target === "observer" && q.symbol !== "T") ||
    q.symbol === "L☉" ||
    q.symbol === "L☾";
  const [range, setDays] = useState(q.group === "Solar" ? 365 : 30),
    [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const days = daily ? 1 : range;
  const time = input.mode === "time",
    heat = !time && q.symbol === "k",
    track = !!q.point;
  const annualYear =
    time && days === 365 && !track ? new Date(input.t).getUTCFullYear() : null;
  const spring = useMemo(
    () =>
      annualYear === null
        ? null
        : solveTimeForSolarLongitude(0, Date.UTC(annualYear, 2, 20)),
    [annualYear],
  );
  const cycleYear =
    annualYear !== null && spring !== null && time
      ? annualYear - Number(input.t < spring)
      : null;
  const season = useMemo(
    () =>
      cycleYear === null
        ? null
        : [
            solveTimeForSolarLongitude(0, Date.UTC(cycleYear, 2, 20)),
            solveTimeForSolarLongitude(180, Date.UTC(cycleYear, 8, 23)),
            solveTimeForSolarLongitude(0, Date.UTC(cycleYear + 1, 2, 20)),
          ],
    [cycleYear],
  );
  let lo = 0,
    hi = 360;
  if (time) {
    const year = wall(input.t, clock).slice(0, 4);
    const bounds = season
      ? [season[0], season[2]]
      : days === 365
        ? [
            instant(year + "-01-01T00:00", clock),
            instant(Number(year) + 1 + "-01-01T00:00", clock),
          ]
        : dayBounds(input.t, clock, days);
    lo = Math.max(MIN, bounds[0]);
    hi = Math.min(MAX, bounds[1]);
  }
  const axis = q.axis,
    fixed = input.mode === "noon" ? input[axis === "u" ? "lambda" : "u"] : 0;
  const node = input.mode === "noon" ? input.node : 0,
    ref = input.mode === "noon" ? input.ref : 0;
  const at = (x: number, y?: number): Input =>
    time
      ? { mode: "time", t: Math.round(lo + x * (hi - lo)) }
      : {
          mode: "noon",
          u: heat ? (1 - (y ?? 0)) * 360 : axis === "u" ? x * 360 : fixed,
          lambda: heat || axis === "lambda" ? x * 360 : fixed,
          node,
          ref,
        };
  const samples = useMemo(
    () =>
      Array.from({ length: 145 }, (_, i) => {
        const f = i / 144,
          s = computeState(at(f)),
          v = q.value(s, p),
          pt = q.point?.(s);
        return {
          f,
          v,
          x: pt ? (pt.lon + 180) / 360 : f,
          y: pt ? (90 - pt.lat) / 180 : 0,
        };
      }),
    [lo, hi, q, p.lat, p.lon, time, fixed, node, ref],
  );
  const val = q.value(state, p);
  const vals = [...samples.map((sample) => sample.v), val].filter(
    Number.isFinite,
  );
  const min = Math.min(...vals),
    max = Math.max(...vals);
  const constant = vals.length > 0 && max - min <= 1e-10;
  const pad = (max - min) * 0.1;
  const lower = Math.max(q.domain[0], min - pad);
  const upper = Math.min(q.domain[1], max + pad);
  const Y = (v: number) =>
    constant ? (Number.isFinite(v) ? 0.5 : NaN) : (upper - v) / (upper - lower);
  const yTicks =
    track || heat
      ? [0, 0.5, 1]
      : !vals.length
        ? []
        : constant
          ? [0.5]
          : [0, 0.5, 1];
  const decimals =
    track || heat || constant
      ? 2
      : Math.min(
          8,
          Math.max(2, Math.ceil(-Math.log10((upper - lower) / 2)) + 1),
        );
  const yLabels = yTicks.map((f) => {
    const value = track
      ? 90 - f * 180
      : heat
        ? 360 - f * 360
        : upper - f * (upper - lower);
    return {
      f,
      text: value.toLocaleString("en", {
        maximumFractionDigits: decimals,
        useGrouping: false,
      }),
    };
  });
  // Axis numerals use a 9-unit monospace font in SVG viewBox coordinates.
  const left = Math.max(
    34,
    ...yLabels.map((label) => 9 + 6 * label.text.length),
  );
  const cells = useMemo(
    () =>
      heat
        ? Array.from({ length: 36 * 18 }, (_, i) => {
            const x = i % 36,
              y = Math.floor(i / 36),
              k = q.value(computeState(at((x + 0.5) / 36, (y + 0.5) / 18)), p);
            return (
              <rect
                key={i}
                x={left + (x * (right - left)) / 36}
                y={top + (y * (bottom - top)) / 18}
                width={(right - left) / 36 + 0.2}
                height={(bottom - top) / 18 + 0.2}
                fill={color(k)}
              />
            );
          })
        : null,
    [heat, node, ref, q, left],
  );
  const points = samples.map((s) => ({ ...s, y: track ? s.y : Y(s.v) }));
  const path = points
    .map((s, i) => {
      if (!Number.isFinite(s.y)) return "";
      const prev = points[i - 1],
        gap =
          !prev ||
          !Number.isFinite(prev.y) ||
          (track
            ? Math.abs(s.x - prev.x) > 0.5
            : q.unit === "°" && Math.abs(s.v - prev.v) > 180);
      return (
        (gap ? "M" : "L") +
        (left + s.x * (right - left)).toFixed(2) +
        " " +
        (top + s.y * (bottom - top)).toFixed(2)
      );
    })
    .join(" ");
  const coord = q.point?.(state);
  const cx = coord
    ? (coord.lon + 180) / 360
    : time
      ? (input.t - lo) / (hi - lo)
      : input[heat ? "lambda" : axis] / 360;
  const cy = coord
    ? (90 - coord.lat) / 180
    : heat && input.mode === "noon"
      ? 1 - input.u / 360
      : Y(val);
  function sampleAt(cursor: { x: number; y: number }) {
    const nearest = track
      ? points.reduce((a, b) =>
          Math.hypot(a.x - cursor.x, a.y - cursor.y) <
          Math.hypot(b.x - cursor.x, b.y - cursor.y)
            ? a
            : b,
        )
      : null;
    return at(nearest?.f ?? cursor.x, cursor.y);
  }
  function chartPoint(e: React.MouseEvent<SVGSVGElement>) {
    const svg = e.currentTarget;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      svg.getScreenCTM()!.inverse(),
    );
    return {
      x: Math.max(0, Math.min(1, (point.x - left) / (right - left))),
      y: Math.max(0, Math.min(1, (point.y - top) / (bottom - top))),
    };
  }
  const h = hover ? sampleAt(hover) : null;
  const label = (x: number) =>
    time
      ? wall(Math.round(lo + x * (hi - lo)), clock).slice(
          days === 1 ? 11 : 5,
          days === 1 ? 16 : 10,
        )
      : Math.round(x * 360) + "°";
  const seasonalLabels = ["春分", "秋分", "春分"];
  const ticks = season
    ? [lo, ...season.filter((t) => t > lo && t < hi), hi].map((t) => ({
        f: (t - lo) / (hi - lo),
        text: seasonalLabels[season.indexOf(t)] ?? wall(t, clock).slice(5, 10),
      }))
    : [0, 0.5, 1].map((f, i) => ({
        f,
        text: track
          ? -180 + f * 360 + "°"
          : !time && (heat || axis === "lambda")
            ? seasonalLabels[i]
            : label(f),
      }));
  const title = track
    ? "固连系轨迹"
    : heat
      ? "λ☉ × u☾"
      : time
        ? "时间曲线"
        : axis === "u"
          ? "白道轨道角 u☾"
          : "太阳黄经 λ☉";
  return (
    <section className="analysis">
      <div className="metric">
        {Number.isFinite(val) ? val.toFixed(q.unit === "km" ? 0 : 2) : "—"}
        <small>{q.unit}</small>
      </div>
      <div className="chart-head">
        <span>{title}</span>
        {time && daily ? (
          <span>当地日</span>
        ) : time ? (
          <select
            aria-label="分析范围"
            value={days}
            onChange={(e) => setDays(+e.target.value)}
          >
            <option value={1}>当地日</option>
            <option value={30}>30 天</option>
            <option value={365}>{track ? "当地年" : "回归年"}</option>
          </select>
        ) : (
          <span>
            {heat
              ? "0–100%"
              : (axis === "u" ? "λ☉" : "u☾") + " = " + fixed.toFixed(1) + "°"}
          </span>
        )}
      </div>
      <svg
        className="chart"
        tabIndex={0}
        onKeyDown={(e) => {
          if (
            !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
          )
            return;
          e.preventDefault();
          const f = time
            ? (input.t - lo) / (hi - lo)
            : input[heat ? "lambda" : axis] / 360;
          const step =
            e.key === "ArrowLeft"
              ? -1 / 144
              : e.key === "ArrowRight"
                ? 1 / 144
                : 0;
          const y = heat && input.mode === "noon" ? 1 - input.u / 360 : 0;
          change(
            at(
              Math.max(0, Math.min(1, f + step)),
              Math.max(
                0,
                Math.min(
                  1,
                  y +
                    (e.key === "ArrowUp"
                      ? -1 / 36
                      : e.key === "ArrowDown"
                        ? 1 / 36
                        : 0),
                ),
              ),
            ),
          );
        }}
        role="img"
        aria-label={q.name + title}
        viewBox="0 0 290 152"
        onPointerMove={(e) => setHover(chartPoint(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => change(sampleAt(chartPoint(e)))}
      >
        {cells}
        {yLabels.map(({ f, text }) => (
          <g key={f}>
            <line
              x1={left}
              x2={right}
              y1={top + f * (bottom - top)}
              y2={top + f * (bottom - top)}
              className="grid"
            />
            <text
              x={left - 4}
              y={top + f * (bottom - top) + 3}
              textAnchor="end"
            >
              {text}
            </text>
          </g>
        ))}
        {ticks.map(({ f, text }) => (
          <text
            key={f}
            x={left + f * (right - left)}
            y="145"
            textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"}
          >
            {text}
          </text>
        ))}
        {!heat && <path d={path} className="curve" />}
        {Number.isFinite(cy) && (
          <g className="cursor">
            <line
              x1={left + cx * (right - left)}
              x2={left + cx * (right - left)}
              y1={top}
              y2={bottom}
            />
            <circle
              cx={left + cx * (right - left)}
              cy={top + cy * (bottom - top)}
              r="3.5"
            />
          </g>
        )}
        {hover && (
          <path
            className="cross"
            d={`M${left + hover.x * (right - left)} ${top}v${bottom - top} M${left} ${top + hover.y * (bottom - top)}h${right - left}`}
          />
        )}
      </svg>
      {hover && h && (
        <output>
          {h.mode === "time"
            ? wall(h.t, clock).replace("T", " ")
            : "λ " + h.lambda.toFixed(1) + "° · u " + h.u.toFixed(1) + "°"}{" "}
          · {q.value(computeState(h), p).toFixed(2)}
          {q.unit}
        </output>
      )}
      {heat && (
        <div className="scale">
          <span>0%</span>
          {[0, 25, 50, 75, 100].map((k) => (
            <i key={k} style={{ background: color(k) }} />
          ))}
          <span>100%</span>
        </div>
      )}
      <div
        className="formula"
        dangerouslySetInnerHTML={{
          __html: katex.renderToString(q.formula, { throwOnError: false }),
        }}
      />
    </section>
  );
}
function color(k: number) {
  return "hsl(163 14% " + (28 + k * 0.56) + "%)";
}
