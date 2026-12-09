import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { computeState, MIN, MAX, type Input } from "./model";
import { instant, wall, type Clock } from "./clock";
import { MapView } from "./components/MapView";
import { EarthFillLayer, EarthLineLayer } from "./components/EarthSurface";
import { MoonFillLayer, MoonLineLayer } from "./components/MoonSurface";
import { oppositeBodyView } from "./astronomy/visibility";
import { Globe } from "./Globe";
import { quantities, type Group } from "./quantities";
import { Chart } from "./Chart";
import type { GeoPoint } from "./types/coordinates";
import "../styles/style.css";
const TIME_STEP_MS = 60 * 60 * 1000;
const DEFAULT_OBSERVER: GeoPoint = { lat: 0, lon: 0 };
const gmtOffsets = Array.from({ length: 24 }, (_, index) => {
  const hour = index - 11;
  const sign = hour < 0 ? "-" : "+";
  return sign + String(Math.abs(hour)).padStart(2, "0") + ":00";
});
const settings = {
  showGraticule: true,
  showTerminator: true,
  showSubBody: true,
  showBodyVisibility: false,
  showGlobeGraticule: true,
  showGlobeAxis: true,
  gridIntervalDeg: 30,
  latLimitDeg: 80,
};
const geo = (lat: number, lon: number) =>
  Math.abs(lat).toFixed(2) +
  "°" +
  (lat < 0 ? "S" : "N") +
  "  " +
  Math.abs(lon).toFixed(2) +
  "°" +
  (lon < 0 ? "W" : "E");
function App() {
  const [orientation] = useState(() =>
    window.matchMedia("(orientation: portrait)"),
  );
  const [portrait, setPortrait] = useState(orientation.matches);
  useEffect(() => {
    const sync = () => setPortrait(orientation.matches);
    orientation.addEventListener("change", sync);
    sync();
    return () => orientation.removeEventListener("change", sync);
  }, [orientation]);
  const [t, setT] = useState(() => Math.min(MAX, Math.max(MIN, Date.now()))),
    [noon, setNoon] = useState<Extract<Input, { mode: "noon" }> | null>(null);
  const [clock, setClock] = useState<Clock>({
      zone: "+08:00",
      reference: "civil",
      lon: 0,
    }),
    [play, setPlay] = useState(false),
    [speed, setSpeed] = useState(3600);
  const [dark, setDark] = useState(false),
    [advanced, setAdvanced] = useState(false),
    [info, setInfo] = useState(false),
    [error, setError] = useState("");
  const [q, setQ] = useState(quantities[0]),
    [hot, setHot] = useState<typeof q | null>(null);
  const [earthPick, setEarthPick] = useState<GeoPoint | null>(null),
    [lunarPick, setLunarPick] = useState<GeoPoint | null>(null);
  const p = earthPick ?? DEFAULT_OBSERVER;
  const input: Input = useMemo(() => noon ?? { mode: "time", t }, [noon, t]),
    state = useMemo(() => computeState(input), [input]);
  const active = hot ?? q;
  const now = wall(t, clock);
  function change(i: Input) {
    setPlay(false);
    setError("");
    if (i.mode === "time") {
      setNoon(null);
      setT(Math.max(MIN, Math.min(MAX, i.t)));
    } else setNoon(i);
  }
  function mode(n: boolean) {
    if (n && !noon) {
      change({
        mode: "noon",
        lambda: state.solar.apparentLongitudeDeg,
        u: state.u,
        node: state.node,
        ref: clock.lon,
      });
    } else if (!n) change({ mode: "time", t });
  }
  function edit(value: string) {
    try {
      const next = instant(value, clock);
      if (next < MIN || next > MAX) throw Error();
      change({ mode: "time", t: next });
    } catch {
      setError("请输入有效日期和时刻，换算到 GMT 后须在 2000–2035 年内。");
    }
  }
  useEffect(() => {
    if (!play || noon) return;
    let before = performance.now();
    const id = setInterval(() => {
      const n = performance.now(),
        dt = n - before;
      before = n;
      if (!document.hidden)
        setT((v) => Math.min(MAX, v + Math.round(dt * speed)));
    }, 160);
    return () => clearInterval(id);
  }, [play, noon, speed]);
  useEffect(() => {
    if (t >= MAX) setPlay(false);
  }, [t]);
  function pick(body: "earth" | "moon", point: GeoPoint | null) {
    if (!point) return;
    if (body === "earth") setEarthPick(point);
    else setLunarPick(point);
  }
  function reference(v: number) {
    setClock({ ...clock, lon: v });
    if (noon) setNoon({ ...noon, ref: v });
  }
  const brand = (
    <header className="brand">
      <h1>TerraLuna</h1>
      <button
        aria-label="切换夜间主题"
        aria-pressed={dark}
        onClick={() => setDark(!dark)}
      >
        {dark ? "☼" : "◐"}
      </button>
    </header>
  );
  return (
    <main data-theme={dark ? "night" : "day"}>
      {portrait && brand}
      <div className="workspace">
        <div className="maps">
          {(["earth", "moon"] as const).map((body, i) => {
            const b = state[body],
              earth = !i;
            return (
              <section
                key={body}
                className={
                  "map-panel " +
                  (earth ? "earth" : "moon") +
                  " target-" +
                  active.target
                }
              >
                <div className="projection">
                  <MapView
                    body={body}
                    state={state}
                    settings={settings}
                    baseFill={earth ? "var(--ocean)" : "#cecec6"}
                    FillLayer={earth ? EarthFillLayer : MoonFillLayer}
                    LineLayer={earth ? EarthLineLayer : MoonLineLayer}
                    opposite={oppositeBodyView(state, body)}
                    selection={
                      earth
                        ? active.target === "observer"
                          ? p
                          : earthPick
                        : lunarPick
                    }
                    onSelect={(pt) => pick(body, pt)}
                  />
                </div>
                <div className="map-readouts">
                  <div className="map-caption">
                    太阳直射点 <b>{geo(b.subsolarLatDeg, b.subsolarLonDeg)}</b>
                  </div>
                  <div className="map-caption">
                    {earth ? "月下点" : "地球直下点"}{" "}
                    <b>
                      {earth
                        ? geo(
                            state.earth.sublunarLatDeg,
                            state.earth.sublunarLonDeg,
                          )
                        : geo(
                            state.moon.subEarthLatDeg,
                            state.moon.subEarthLonDeg,
                          )}
                    </b>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
        <div className="lower">
          {(["earth", "moon"] as const).map((body, i) => (
            <section className="sphere" key={body}>
              <header>
                <h3>{i ? "月球光球" : "地球光球"}</h3>
              </header>
              <Globe
                body={body}
                state={state}
                mark={
                  i
                    ? (lunarPick ?? {
                        lat: state.moon.subEarthLatDeg,
                        lon: state.moon.subEarthLonDeg,
                      })
                    : active.target === "observer"
                      ? p
                      : active.target === "moon"
                        ? {
                            lat: state.earth.sublunarLatDeg,
                            lon: state.earth.sublunarLonDeg,
                          }
                        : earthPick
                }
                onPick={(pt) => pick(body, pt)}
              />
            </section>
          ))}
          <section className="controls">
            <div className="tabs">
              <button aria-pressed={!noon} onClick={() => mode(false)}>
                时间
              </button>
              <button aria-pressed={!!noon} onClick={() => mode(true)}>
                正午
              </button>
            </div>
            <div className="mode-controls">
              {noon ? (
                <>
                  {(["lambda", "u"] as const).map((key, i) => (
                    <div className="slider" key={key}>
                      <label>
                        {i ? "白道轨道角 u☾" : "太阳黄经 λ☉"}
                        <input
                          aria-label={key}
                          type="number"
                          min={0}
                          max={360}
                          step=".01"
                          value={+noon[key].toFixed(2)}
                          onChange={(e) =>
                            setNoon({
                              ...noon,
                              [key]: Math.max(
                                0,
                                Math.min(360, +e.target.value),
                              ),
                            })
                          }
                        />
                      </label>
                      <input
                        aria-label={key + " 滑块"}
                        type="range"
                        min="0"
                        max="360"
                        step=".1"
                        value={noon[key]}
                        onChange={(e) =>
                          setNoon({ ...noon, [key]: +e.target.value })
                        }
                      />
                    </div>
                  ))}
                  <div className="line">
                    参考经线时角 <b>H☉ = 0.00°</b>
                  </div>
                </>
              ) : (
                <>
                  <label className="line">
                    日期
                    <input
                      aria-label="日期"
                      type="date"
                      value={now.slice(0, 10)}
                      onChange={(e) =>
                        edit(e.target.value + "T" + now.slice(11))
                      }
                    />
                  </label>
                  <label className="line">
                    时刻
                    <input
                      aria-label="时刻"
                      type="time"
                      step="1"
                      value={now.slice(11)}
                      onChange={(e) => edit(now.slice(0, 11) + e.target.value)}
                    />
                  </label>
                  {clock.reference === "civil" ? (
                    <label className="line">
                      时区
                      <select
                        aria-label="时区"
                        value={clock.zone}
                        onChange={(e) =>
                          setClock({ ...clock, zone: e.target.value })
                        }
                      >
                        {gmtOffsets.map((offset) => (
                          <option key={offset} value={offset}>
                            GMT{offset}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <div className="line">
                      {clock.reference === "mean"
                        ? "地方平太阳时"
                        : "地方真太阳时"}{" "}
                      <b>{clock.lon}°E</b>
                    </div>
                  )}
                  <div className="transport">
                    <button
                      onClick={() => change({ mode: "time", t: Date.now() })}
                    >
                      现在
                    </button>
                    <button
                      aria-label="后退一步"
                      title="后退一小时"
                      onClick={() =>
                        change({ mode: "time", t: t - TIME_STEP_MS })
                      }
                    >
                      快退
                    </button>
                    <button
                      className="transport-play"
                      onClick={() => setPlay(!play)}
                    >
                      {play ? "暂停" : "播放"}
                    </button>
                    <button
                      aria-label="前进一步"
                      title="前进一小时"
                      onClick={() =>
                        change({ mode: "time", t: t + TIME_STEP_MS })
                      }
                    >
                      快进
                    </button>
                    <span className="transport-speed">
                      <select
                        aria-label="播放速度"
                        value={speed}
                        onChange={(e) => setSpeed(+e.target.value)}
                      >
                        {[1, 60, 3600, 86400].map((v) => (
                          <option key={v} value={v}>
                            {v}×
                          </option>
                        ))}
                      </select>
                    </span>
                  </div>
                </>
              )}
              {error && <output role="alert">{error}</output>}
            </div>
            <div className="advanced-settings">
              <button
                aria-expanded={advanced}
                aria-controls="advanced-settings-panel"
                onClick={() => setAdvanced(!advanced)}
              >
                高级设置
              </button>
              <div
                id="advanced-settings-panel"
                className="advanced-settings-panel"
                hidden={!advanced}
              >
                {!noon && (
                  <label className="line">
                    时间参考
                    <select
                      value={clock.reference}
                      onChange={(e) =>
                        setClock({
                          ...clock,
                          reference: e.target.value as Clock["reference"],
                        })
                      }
                    >
                      <option value="civil">民用时间</option>
                      <option value="mean">地方平太阳时</option>
                      <option value="apparent">地方真太阳时</option>
                    </select>
                  </label>
                )}
                <label className="line">
                  参考经度 °E
                  <input
                    type="number"
                    min="-180"
                    max="180"
                    value={clock.lon}
                    onChange={(e) =>
                      reference(Math.max(-180, Math.min(180, +e.target.value)))
                    }
                  />
                </label>
                {(["lat", "lon"] as const).map((key) => (
                  <label key={key} className="line">
                    {key === "lat" ? "观测纬度 °N" : "观测经度 °E"}
                    <input
                      type="number"
                      min={key === "lat" ? -90 : -180}
                      max={key === "lat" ? 90 : 180}
                      value={+p[key].toFixed(3)}
                      onChange={(e) => {
                        const limit = key === "lat" ? 90 : 180;
                        setEarthPick({
                          ...p,
                          [key]: Math.max(
                            -limit,
                            Math.min(limit, +e.target.value),
                          ),
                        });
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
      <aside>
        {!portrait && brand}
        <div className="inspector">
          <div className="tabs categories">
            {(["Solar", "Lunar", "Geometry"] as Group[]).map((g) => (
              <button
                key={g}
                aria-pressed={q.group === g}
                onClick={() => setQ(quantities.find((v) => v.group === g)!)}
              >
                {g}
              </button>
            ))}
          </div>
          {quantities
            .filter((v) => v.group === q.group)
            .map((v) => (
              <button
                className="quantity"
                key={v.name}
                aria-pressed={v === q}
                onPointerEnter={() => setHot(v)}
                onPointerLeave={() => setHot(null)}
                onClick={() => setQ(v)}
              >
                <i>{v.symbol}</i>
                <span>{v.name}</span>
                <b>
                  {Number.isFinite(v.value(state, p))
                    ? v.value(state, p).toFixed(v.unit === "km" ? 0 : 2)
                    : "—"}
                  {v.unit}
                </b>
              </button>
            ))}
          {q.target === "observer" && (
            <small>观测点 {geo(p.lat, p.lon)} · 点击地球选点</small>
          )}
          <Chart
            key={q.name}
            q={q}
            state={state}
            input={input}
            p={p}
            clock={clock}
            change={change}
          />
        </div>
        <div className="model">
          <button onClick={() => setInfo(!info)} aria-expanded={info}>
            {noon ? "Github @nyampasu-louis" : "Github @nyampasu-louis"} <span>ⓘ</span>
          </button>
          {info && (
            <p>
              {noon
                ? "圆轨道，同步自转。黄赤交角 23.44°，黄白交角 5.145°。参考经线的地方真太阳时固定为 12:00。"
                : "太阳采用 Meeus 低精度模型，月球采用截断级数与 IAU 2000 姿态。适用时段 2000–2035。"}{" "}
              地球底图源自 Natural Earth，月海与撞击坑源自 USGS 衍生数据。
            </p>
          )}
        </div>
      </aside>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
