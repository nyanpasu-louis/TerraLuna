export interface HeaderProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  collapsed: boolean;
}

export function Header({ theme, onToggleTheme, collapsed }: HeaderProps) {
  const nextTheme = theme === 'dark' ? 'light' : 'dark';
  const themeLabel = nextTheme === 'dark' ? '深色模式' : '浅色模式';
  return (
    <header className="app-header">
      <div className={`app-header__bar${collapsed ? ' is-collapsed' : ''}`}>
        <div className="app-header__side" />
        <div className="app-header__brand">
          <h1>TerraLuna</h1>
        </div>
        <div className="app-header__side app-header__side--end">
          <button
            className="theme-toggle"
            type="button"
            aria-label={`切换到${themeLabel}`}
            aria-pressed={theme === 'dark'}
            onClick={onToggleTheme}
          >
            <span className="theme-toggle__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                {nextTheme === 'dark' ? (
                  <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
                ) : (
                  <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                  </>
                )}
              </svg>
            </span>
            <span>{themeLabel}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
