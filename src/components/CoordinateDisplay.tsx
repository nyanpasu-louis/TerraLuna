import type { GeoPoint } from '../types/coordinates';
import { formatGeo } from '../utils/format';

export function CoordinateDisplay({ point }: { point: GeoPoint | null }) {
  return (
    <div className="coordinate-display">
      <span className="coordinate-display__label">光标</span>
      <span className="coordinate-display__value">
        {point ? formatGeo(point.lat, point.lon) : '移动鼠标查看经纬度'}
      </span>
    </div>
  );
}
