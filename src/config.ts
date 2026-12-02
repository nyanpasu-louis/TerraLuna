export interface StepOption {
  label: string;
  seconds: number;
}

export const STEP_OPTIONS: StepOption[] = [
  { label: '1 分钟', seconds: 60 },
  { label: '10 分钟', seconds: 600 },
  { label: '1 小时', seconds: 3600 },
  { label: '6 小时', seconds: 21600 },
  { label: '1 天', seconds: 86400 },
  { label: '7 天', seconds: 604800 },
];

export const DEFAULT_STEP_SECONDS = 3600;

export const GRID_INTERVAL_OPTIONS = [15, 30, 45, 60];

export const LAT_LIMIT_OPTIONS = [30, 45, 60, 75, 80, 85];
