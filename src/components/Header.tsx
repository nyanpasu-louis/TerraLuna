import { STEP_OPTIONS } from '../config';

export interface HeaderProps {
  playing: boolean;
  stepSeconds: number;
  collapsed: boolean;
}

function stepLabel(stepSeconds: number): string {
  return STEP_OPTIONS.find((option) => option.seconds === stepSeconds)?.label ?? '自定义';
}

export function Header({ playing, stepSeconds, collapsed }: HeaderProps) {
  return (
    <header className="app-header">
      <div className={`app-header__bar${collapsed ? ' is-collapsed' : ''}`}>
        <div className="app-header__side" />
        <div className="app-header__brand">
          <h1>TerraLuna</h1>
        </div>
        <div className="app-header__side app-header__side--end">
          <span className={`status-pill${playing ? ' is-playing' : ''}`}>
            <span className="status-dot" />
            <span>{playing ? '播放中' : '已暂停'}</span>
            <span className="status-pill__sep">·</span>
            <span>{stepLabel(stepSeconds)}</span>
          </span>
        </div>
      </div>
    </header>
  );
}
