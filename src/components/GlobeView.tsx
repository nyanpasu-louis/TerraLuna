import { useEffect, useMemo, useRef, useState } from 'react';
import type { AstronomicalState } from '../types/astronomy';
import type { GeoPoint } from '../types/coordinates';
import type { BodyKind } from '../types/map';
import { oppositeBodyView } from '../astronomy/visibility';
import { GlobeScene, GLOBE_HOME_ZOOM } from '../three/globeScene';
import { buildPointReadout } from '../utils/pointReadout';
import { formatGeo, formatLatitude, formatLongitude, formatSigned } from '../utils/format';
import { CoordinateDisplay } from './CoordinateDisplay';

export interface GlobeViewProps {
  body: BodyKind;
  state: AstronomicalState;
  /** Selected surface point, shared with the Mercator map of this body. */
  selected: GeoPoint | null;
  onSelect: (point: GeoPoint | null) => void;
  /** Only the visible globe animates; the hidden one keeps its state. */
  active: boolean;
  showGraticule: boolean;
  showAxis: boolean;
}

export function GlobeView({
  body,
  state,
  selected,
  onSelect,
  active,
  showGraticule,
  showAxis,
}: GlobeViewProps) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GlobeScene | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const activeRef = useRef(active);
  activeRef.current = active;
  const graticuleRef = useRef(showGraticule);
  graticuleRef.current = showGraticule;
  const axisRef = useRef(showAxis);
  axisRef.current = showAxis;

  const [hover, setHover] = useState<GeoPoint | null>(null);
  const [zoom, setZoom] = useState(GLOBE_HOME_ZOOM);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return;

    // The first frame looks at the sunlit hemisphere of the Earth, and at the
    // familiar near side of the Moon, then never moves on its own again.
    const initial = stateRef.current;
    const initialCenter =
      body === 'earth'
        ? { lon: initial.earth.subsolarLonDeg, lat: initial.earth.subsolarLatDeg }
        : { lon: initial.moon.subEarthLonDeg, lat: initial.moon.subEarthLatDeg };

    let scene: GlobeScene | null = null;
    let observer: ResizeObserver | null = null;
    let retryTimer = 0;
    let cancelled = false;

    const attach = () => {
      if (cancelled) return;
      try {
        scene = new GlobeScene({
          container: holder,
          body,
          initialCenter,
          onHover: setHover,
          onPick: (point) => onSelectRef.current(point),
          onZoom: (value) => setZoom(Math.round(value * 10) / 10),
        });
      } catch (error) {
        // Some browsers are not ready to hand out a GPU context during the
        // first paint; retry briefly before giving up on the 3D view.
        if (attemptsLeft > 1) {
          attemptsLeft -= 1;
          retryTimer = window.setTimeout(attach, 250);
        } else {
          console.error('无法创建 WebGL 三维场景', error);
          setFailed(true);
        }
        return;
      }

      sceneRef.current = scene;
      scene.setSize(holder.clientWidth, holder.clientHeight);
      scene.setState(stateRef.current);
      scene.setSelection(selectedRef.current);
      scene.setGraticuleVisible(graticuleRef.current);
      scene.setAxisVisible(axisRef.current);
      scene.setActive(activeRef.current);

      observer = new ResizeObserver(() => {
        scene?.setSize(holder.clientWidth, holder.clientHeight);
      });
      observer.observe(holder);
      setFailed(false);
    };

    let attemptsLeft = 4;
    attach();

    return () => {
      cancelled = true;
      window.clearTimeout(retryTimer);
      observer?.disconnect();
      scene?.dispose();
      scene = null;
      sceneRef.current = null;
      setHover(null);
      setFailed(false);
      setZoom(GLOBE_HOME_ZOOM);
    };
  }, [body]);

  useEffect(() => {
    sceneRef.current?.setState(state);
  }, [state]);

  useEffect(() => {
    sceneRef.current?.setSelection(selected);
  }, [selected]);

  useEffect(() => {
    sceneRef.current?.setGraticuleVisible(showGraticule);
  }, [showGraticule]);

  useEffect(() => {
    sceneRef.current?.setAxisVisible(showAxis);
  }, [showAxis]);

  useEffect(() => {
    sceneRef.current?.setActive(active);
  }, [active]);

  const readout = useMemo(() => {
    if (!selected) return null;
    return buildPointReadout(selected, state, body, oppositeBodyView(state, body));
  }, [selected, state, body]);

  return (
    <div className={`globe-view${active ? '' : ' is-inactive'}`}>
      <div className="globe-stage" ref={holderRef}>
        {failed && <div className="globe-fallback">此设备不支持 WebGL，无法显示三维模型。</div>}
      </div>

      {readout && (
        <div className="map-card globe-card">
          <div className="map-card__head">
            <span>选中点</span>
            <button
              type="button"
              className="map-card__close"
              onClick={() => onSelect(null)}
              aria-label="关闭"
            >
              ×
            </button>
          </div>
          <dl className="readout">
            <div>
              <dt>经度</dt>
              <dd>{formatLongitude(readout.point.lon)}</dd>
            </div>
            <div>
              <dt>纬度</dt>
              <dd>{formatLatitude(readout.point.lat)}</dd>
            </div>
            <div>
              <dt>太阳高度角</dt>
              <dd>{formatSigned(readout.elevationDeg)}</dd>
            </div>
            <div>
              <dt>光照状态</dt>
              <dd
                className={
                  readout.isTwilight ? 'is-twilight' : readout.isDaylight ? 'is-day' : 'is-night'
                }
              >
                {readout.isTwilight ? '晨昏' : readout.isDaylight ? '白昼' : '黑夜'}
              </dd>
            </div>
            <div>
              <dt>距晨昏线</dt>
              <dd>{readout.terminatorDistanceDeg.toFixed(2)}°</dd>
            </div>
            <div>
              <dt>当地时角 H</dt>
              <dd>{formatSigned(readout.hourAngleDeg)}</dd>
            </div>
            <div>
              <dt>太阳直射点</dt>
              <dd>{formatGeo(readout.subsolar.lat, readout.subsolar.lon)}</dd>
            </div>
          </dl>
        </div>
      )}

      <div className="globe-view__controls">
        <CoordinateDisplay point={hover} />
        <div className="globe-toolbar">
          <button
            type="button"
            onClick={() => sceneRef.current?.zoomBy(1.3)}
            title="缩小"
            aria-label="缩小"
          >
            −
          </button>
          <span className="map-toolbar__zoom">{zoom.toFixed(1)}×</span>
          <button
            type="button"
            onClick={() => sceneRef.current?.zoomBy(1 / 1.3)}
            title="放大"
            aria-label="放大"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => sceneRef.current?.reset()}
            title="重置视角（双击球体同样有效）"
            aria-label="重置视角"
          >
            重置
          </button>
        </div>
      </div>
    </div>
  );
}
