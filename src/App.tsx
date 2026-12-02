import { useEffect, useMemo, useState } from 'react';
import { computeAstronomicalState } from './astronomy/time';
import type { GeoPoint } from './types/coordinates';
import type { BodyKind, DisplaySettings } from './types/map';
import { DEFAULT_STEP_SECONDS } from './config';
import { useScrolled } from './hooks/useScrolled';
import { Header } from './components/Header';
import { ControlPanel } from './components/ControlPanel';
import { EarthMap } from './components/EarthMap';
import { MoonMap } from './components/MoonMap';
import { GlobePanel } from './components/GlobePanel';
import { FunctionLab } from './charts/FunctionLab';
import { functionDefinition, type FunctionDefinition } from './functions';

const INITIAL_SETTINGS: DisplaySettings = {
  showGraticule: true,
  showTerminator: true,
  showSubBody: true,
  showBodyVisibility: true,
  gridIntervalDeg: 30,
  latLimitDeg: 80,
};

type ColorTheme = 'light' | 'dark';

function localTimeTheme(): ColorTheme {
  const hour = new Date().getHours();
  return hour >= 18 || hour < 6 ? 'dark' : 'light';
}

export default function App() {
  const [simTimeMs, setSimTimeMs] = useState(() => Date.now());
  const [playing, setPlaying] = useState(false);
  const [stepSeconds, setStepSeconds] = useState(DEFAULT_STEP_SECONDS);
  const [theme, setTheme] = useState<ColorTheme>(localTimeTheme);
  const [manualTheme, setManualTheme] = useState(false);
  const [settings, setSettings] = useState<DisplaySettings>(INITIAL_SETTINGS);
  const [activeFunction, setActiveFunction] = useState<FunctionDefinition>(() =>
    functionDefinition('earthDaylight'),
  );
  // A single selection per body, shared by its Mercator map and its 3D globe.
  const [selected, setSelected] = useState<Record<BodyKind, GeoPoint | null>>({
    earth: null,
    moon: null,
  });
  const collapsedHeader = useScrolled(40, 16);

  const date = useMemo(() => new Date(simTimeMs), [simTimeMs]);
  const state = useMemo(() => computeAstronomicalState(date), [date]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    if (manualTheme) return;
    const timer = window.setInterval(() => setTheme(localTimeTheme()), 60_000);
    return () => window.clearInterval(timer);
  }, [manualTheme]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let accumulator = 0;

    const tick = (now: number) => {
      accumulator += now - last;
      last = now;
      // Commit ~20 times per second: smooth enough for the animation while
      // keeping SVG re-rendering cheap.
      if (accumulator >= 50) {
        const simulatedSeconds = (accumulator / 1000) * stepSeconds;
        accumulator = 0;
        setSimTimeMs((value) => value + simulatedSeconds * 1000);
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, stepSeconds]);

  const updateSettings = (patch: Partial<DisplaySettings>) =>
    setSettings((previous) => ({ ...previous, ...patch }));

  const selectPoint = (body: BodyKind, point: GeoPoint | null) =>
    setSelected((previous) => ({ ...previous, [body]: point }));

  return (
    <div className="app">
      <Header
        theme={theme}
        onToggleTheme={() => {
          setManualTheme(true);
          setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
        }}
        collapsed={collapsedHeader}
      />

      <main className="app__main">
        <ControlPanel
          state={state}
          settings={settings}
          functionDefinition={activeFunction}
          onSettingsChange={updateSettings}
          date={date}
          playing={playing}
          stepSeconds={stepSeconds}
          onChange={(next) => setSimTimeMs(next.getTime())}
          onTogglePlay={() => setPlaying((value) => !value)}
          onPause={() => setPlaying(false)}
          onStep={(direction) =>
            setSimTimeMs((value) => value + direction * stepSeconds * 1000)
          }
          onStepSecondsChange={setStepSeconds}
          onNow={() => setSimTimeMs(Date.now())}
        />

        <div className="maps">
          <EarthMap
            state={state}
            settings={settings}
            selected={selected.earth}
            onSelectedChange={(point) => selectPoint('earth', point)}
          />
          <MoonMap
            state={state}
            settings={settings}
            selected={selected.moon}
            onSelectedChange={(point) => selectPoint('moon', point)}
          />
          <GlobePanel state={state} selected={selected} onSelect={selectPoint} />
          <FunctionLab
            state={state}
            simTimeMs={simTimeMs}
            onTimeChange={(next) => setSimTimeMs(next.getTime())}
            selected={selected}
            onSelect={selectPoint}
            onDefinitionChange={setActiveFunction}
          />
        </div>
      </main>

      <footer className="app-footer">
      
      </footer>
    </div>
  );
}
