export interface MapToolbarProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
}

export function MapToolbar({ zoom, onZoomIn, onZoomOut, onReset }: MapToolbarProps) {
  return (
    <div
      className="map-toolbar"
      // Rendered through a portal into the panel header, so React events still
      // bubble through the map view; keep them off the pan/click handlers.
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <button type="button" onClick={onZoomOut} title="缩小" aria-label="缩小">
        −
      </button>
      <span className="map-toolbar__zoom">{zoom.toFixed(1)}×</span>
      <button type="button" onClick={onZoomIn} title="放大" aria-label="放大">
        +
      </button>
      <button type="button" onClick={onReset} title="重置视图" aria-label="重置视图">
        重置
      </button>
    </div>
  );
}
