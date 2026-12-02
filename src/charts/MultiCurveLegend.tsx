import type { CurveSeries } from '../functions/types';

export function MultiCurveLegend({ series }: { series: CurveSeries[] }) {
  if (series.length === 0) return null;
  return (
    <ul className="curve-legend" aria-label="曲线图例">
      {series.map((item) => (
        <li key={item.id} className="curve-legend__item">
          <span
            className="curve-legend__swatch"
            style={{ background: item.color }}
          />
          <span className="curve-legend__label">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
