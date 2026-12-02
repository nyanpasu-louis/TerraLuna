import type { FunctionDefinition, FunctionSample } from '../functions/types';

export interface ExtremumValue {
  x: number;
  y: number;
}

export interface FormulaPanelProps {
  definition: FunctionDefinition;
  sample: FunctionSample;
  axisXLabel: string;
  max: ExtremumValue | null;
  min: ExtremumValue | null;
  formatExtremumX: (x: number) => string;
}

export function FormulaPanel({
  definition,
  sample,
  axisXLabel,
  max,
  min,
  formatExtremumX,
}: FormulaPanelProps) {
  return (
    <div className="formula-panel">
      <div className="formula-panel__head">
        <h3 className="formula-panel__title">
          {definition.name}
          <span className="formula-panel__symbol">{definition.symbol}</span>
        </h3>
        <span className="formula-panel__unit">
          纵轴 {definition.yLabel} / {definition.yUnit}
        </span>
      </div>

      <p className="formula formula--block">{definition.formula}</p>

      <p className="fn-meaning">{definition.physicalMeaning}</p>

      <dl className="fn-vars">
        {definition.variables.map((variable) => (
          <div key={variable.symbol}>
            <dt>{variable.symbol}</dt>
            <dd>{variable.meaning}</dd>
          </div>
        ))}
      </dl>

      <div className="fn-result">
        <div className="fn-result__value">
          {sample.value.toFixed(definition.yDigits)}
          <span>{definition.yUnit}</span>
        </div>
        <div className="fn-result__meta">
          <span>当前坐标 {axisXLabel}</span>
          {sample.note ? <span className="fn-result__note">{sample.note}</span> : null}
        </div>
      </div>

      {max && min ? (
        <p className="fn-extrema">
          本曲线极值：最大 <strong>{max.y.toFixed(definition.yDigits)}</strong> {definition.yUnit}
          （{formatExtremumX(max.x)}） · 最小{' '}
          <strong>{min.y.toFixed(definition.yDigits)}</strong> {definition.yUnit}
          （{formatExtremumX(min.x)}）
        </p>
      ) : null}

      <dl className="fn-params">
        {sample.params.map((row) => (
          <div key={row.label}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>

      <div className="fn-model">
        <p>
          <span className="fn-model__tag">坐标系统</span>
          {definition.coordinateSystem}
        </p>
        <p>
          <span className="fn-model__tag">模型精度</span>
          {definition.modelNote}
        </p>
      </div>
    </div>
  );
}
