import { useEffect, useRef, useState } from "react";
import { GlobeScene } from "./three/globeScene";
import type { State } from "./model";
import type { GeoPoint } from "./types/coordinates";
export function Globe({
  body,
  state,
  mark,
  onPick,
}: {
  body: "earth" | "moon";
  state: State;
  mark: GeoPoint | null;
  onPick: (p: GeoPoint) => void;
}) {
  const holder = useRef<HTMLDivElement>(null),
    scene = useRef<GlobeScene | null>(null),
    latest = useRef({ state, onPick });
  latest.current = { state, onPick };
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const el = holder.current!;
    let view: GlobeScene;
    try {
      view = new GlobeScene({
        container: el,
        body,
        initialCenter:
          body === "earth"
            ? { lon: latest.current.state.earth.subsolarLonDeg + 40, lat: 22 }
            : { lon: 15, lat: 12 },
        onHover: () => {},
        onPick: (p) => {
          if (p) latest.current.onPick(p);
        },
      });
    } catch {
      setFailed(true);
      return;
    }
    scene.current = view;
    const resize = new ResizeObserver(() =>
      view.setSize(el.clientWidth, el.clientHeight),
    );
    resize.observe(el);
    const visible = () => view.setActive(!document.hidden);
    visible();
    document.addEventListener("visibilitychange", visible);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      resize.disconnect();
      view.dispose();
      scene.current = null;
    };
  }, [body]);
  useEffect(() => {
    scene.current?.setState(state);
    scene.current?.setSelection(mark);
  }, [state, mark]);
  return (
    <div
      className="globe"
      ref={holder}
      aria-label={body === "earth" ? "地球正交光球" : "月球正交光球"}
    >
      {failed && "此设备无法创建 WebGL 场景。"}
    </div>
  );
}
