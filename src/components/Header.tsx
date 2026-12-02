export type ThemePreference = 'light' | 'dark' | 'system';

export interface HeaderProps {
  themePreference: ThemePreference;
  onThemePreferenceChange: (preference: ThemePreference) => void;
  collapsed: boolean;
}

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随浏览器' },
];

export function Header({
  themePreference,
  onThemePreferenceChange,
  collapsed,
}: HeaderProps) {
  return (
    <header className="app-header">
      <div className={`app-header__bar${collapsed ? ' is-collapsed' : ''}`}>
        <div className="app-header__side" />
        <div className="app-header__brand">
          <h1>TerraLuna</h1>
        </div>
        <div className="app-header__side app-header__side--end">
          <div className="theme-selector" role="group" aria-label="颜色模式">
            {THEME_OPTIONS.map(({ value, label }) => (
              <button
                key={value}
                className={`theme-selector__option${themePreference === value ? ' is-selected' : ''}`}
                type="button"
                aria-pressed={themePreference === value}
                onClick={() => onThemePreferenceChange(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}
