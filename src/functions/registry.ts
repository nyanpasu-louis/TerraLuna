import type { AstronomicalState } from '../types/astronomy';
import type { BodyKind } from '../types/map';
import { normalize360 } from '../astronomy/coordinateTransform';
import { formatGeo, formatSigned } from '../utils/format';
import { calculateEarthDaylightDuration } from './earthDaylight';
import { calculateEarthMoonAltitude } from './earthMoonAltitude';
import { calculateEarthSolarAltitude } from './earthSolarAltitude';
import { calculateMoonDaylightDuration } from './moonDaylight';
import { calculateMoonEarthAltitude } from './moonEarthAltitude';
import { calculateMoonSolarAltitude } from './moonSolarAltitude';
import type {
  FunctionDefinition,
  FunctionId,
  FunctionSample,
  ParamRow,
} from './types';

export const FUNCTION_LIST: FunctionDefinition[] = [
  {
    id: 'earthDaylight',
    body: 'earth',
    name: '地球日照时长',
    symbol: 'Dₑ',
    group: '日照时长',
    chart: 'curve',
    summary: '不同纬度在一个昼夜内的日照时长随太阳赤纬（黄经）的变化',
    yLabel: '日照时长',
    yUnit: 'h',
    yMin: 0,
    yMax: 24,
    yTicks: [0, 6, 12, 18, 24],
    yDigits: 2,
    usesLongitude: false,
    formula: 'cos H₀ = −tan φ · tan δ        Dₑ = 24 · H₀ / π',
    physicalMeaning:
      '观测点一天中太阳中心位于当地几何地平线以上的时长。cos H₀ ≤ −1 时为极昼（24 h），cos H₀ ≥ 1 时为极夜（0 h）。',
    variables: [
      { symbol: 'φ', meaning: '地理纬度（−90°…+90°）' },
      { symbol: 'δ', meaning: '太阳赤纬，由统一太阳历表按时刻求得' },
      { symbol: 'H₀', meaning: '日出 / 日落时角（弧度，0…π）' },
    ],
    coordinateSystem: '地球地固坐标系；高度角相对当地几何地平面。',
    modelNote:
      '几何地平：忽略大气折射与太阳视半径。与太阳高度角曲线共用同一太阳赤纬，二者严格同源。',
  },
  {
    id: 'moonDaylight',
    body: 'moon',
    name: '月球日照时长',
    symbol: 'Dₘ',
    group: '日照时长',
    chart: 'curve',
    summary: '一个月球太阳日（≈29.53 地球日）内月面各纬度的累计受光时长',
    yLabel: '日照时长',
    yUnit: 'h',
    yMin: 0,
    yMax: 720,
    yTicks: [0, 120, 240, 360, 480, 600, 720],
    yDigits: 1,
    usesLongitude: true,
    formula: 'hₘ(t) = arcsin(nₘ · sₘ(t))        Dₘ = P☾ · (1/T) ∫ [hₘ ≥ 0] dt',
    physicalMeaning:
      '在一个月球太阳日内，月面观测点的太阳高度角大于等于 0 的累计时长。月球赤道接近半个太阳日，极高纬地区可长期受光或长期处于阴影。',
    variables: [
      { symbol: 'nₘ', meaning: '月面观测点的单位法向量（月固系）' },
      { symbol: 'sₘ', meaning: '月固坐标系中的太阳方向单位向量' },
      { symbol: 'P☾', meaning: '月球太阳日 ≈ 708.7 h（一个朔望月）' },
      { symbol: 'T', meaning: '积分周期，取完整月球太阳日' },
    ],
    coordinateSystem:
      '月球固连（月心）坐标系；太阳方向经 IAU 2000 月球姿态与天平动变换。',
    modelNote:
      '不做经验拟合：对完整月球太阳日按太阳高度角符号数值积分（120 个采样，步长约 5.9 h）。未套用地球 24 h 日照公式。',
  },
  {
    id: 'earthSolarAltitude',
    body: 'earth',
    name: '地球太阳高度角',
    symbol: 'hₑ☉',
    group: '高度角',
    chart: 'field',
    summary: '全年每一天、每一时刻的太阳高度角：横轴黄经（季节），纵轴地方真太阳时（昼夜）',
    yLabel: '太阳高度角',
    yUnit: '°',
    yMin: -90,
    yMax: 90,
    yTicks: [-90, -60, -30, 0, 30, 60, 90],
    yDigits: 2,
    usesLongitude: true,
    formula: 'sin h = sin φ · sin δ + cos φ · cos δ · cos H      H = (T − 12 h) × 15°',
    physicalMeaning:
      '把日期与时刻拆成两个独立自变量：太阳黄经决定太阳赤纬 δ（季节），地方真太阳时 T 决定当地时角 H（昼夜）。图谱中每个点都对应一个真实可到达的“日期 + 地方真太阳时”组合。',
    variables: [
      { symbol: 'φ', meaning: '观测点地理纬度' },
      { symbol: 'λ☉', meaning: '太阳视黄经，决定太阳赤纬 δ' },
      { symbol: 'T', meaning: '地方真太阳时（0–24 h，12 h 为当地正午）' },
      { symbol: 'H', meaning: '当地时角 = (T − 12 h) × 15°' },
    ],
    coordinateSystem: '地球地固坐标系；以当地几何地平面为基准。',
    modelNote:
      '横轴每一列先用统一太阳历表解出该黄经对应的真实赤纬，纵轴再按地方真太阳时构造时角，最后用同一高度角公式求值；日期与时刻不再压缩到一根横轴上。',
  },
  {
    id: 'earthMoonAltitude',
    body: 'earth',
    name: '地球月亮高度角',
    symbol: 'hₑₘ',
    group: '高度角',
    chart: 'field',
    summary: '全年每一天、每一时刻看到的月亮高度角：横轴黄经（季节），纵轴地方真太阳时（昼夜）',
    yLabel: '月亮高度角',
    yUnit: '°',
    yMin: -90,
    yMax: 90,
    yTicks: [-90, -60, -30, 0, 30, 60, 90],
    yDigits: 2,
    usesLongitude: true,
    formula: 'h = arcsin( n · u )      u = (d · e − R♁ · n) / |d · e − R♁ · n|',
    physicalMeaning:
      '把日期与时刻拆成两个独立自变量：太阳黄经决定当天的月球位置与相位（季节），地方真太阳时决定观测点的经度与时角（昼夜）。全年月出、月落时刻的变化因此一目了然。',
    variables: [
      { symbol: 'n', meaning: '观测点天顶方向单位向量（地固系）' },
      { symbol: 'e', meaning: '地固系中的月心方向（由月下点给出）' },
      { symbol: 'd', meaning: '实时地月距离' },
      { symbol: 'R♁', meaning: '地球平均半径 6371 km' },
      { symbol: 'T', meaning: '地方真太阳时（0–24 h，12 h 为当地正午）' },
    ],
    coordinateSystem: '地球地固坐标系；以地表当地几何地平面为基准。',
    modelNote:
      '每一列取该黄经对应时刻的真实月球位置，纵轴按地方真太阳时选定观测经度，再用与单点读数相同的站心高度角公式求值；含约 1° 地平视差。',
  },
  {
    id: 'moonSolarAltitude',
    body: 'moon',
    name: '月球太阳高度角',
    symbol: 'hₘ☉',
    group: '高度角',
    chart: 'field',
    summary: '全年每一日期、每一个月球太阳时刻的月面太阳高度角',
    yLabel: '太阳高度角',
    yUnit: '°',
    yMin: -90,
    yMax: 90,
    yTicks: [-90, -60, -30, 0, 30, 60, 90],
    yDigits: 2,
    usesLongitude: true,
    formula: 'sin h = sin φₘ · sin δₘ + cos φₘ · cos δₘ · cos Hₘ',
    physicalMeaning:
      '太阳黄经决定月面日下点的纬度 δₘ（季节），月球地方真太阳时 Tₘ 决定月面时角 Hₘ（月昼）。月球自转与公转同步，因此一个“月球时”约为 1.23 个地球小时，12 月球时为当地正午。',
    variables: [
      { symbol: 'φₘ', meaning: '月面纬度' },
      { symbol: 'λ☉', meaning: '太阳视黄经，决定月面日下点纬度' },
      { symbol: 'Tₘ', meaning: '月球地方真太阳时（0–24 月球时）' },
      { symbol: 'Hₘ', meaning: '月面时角 = (Tₘ − 12) × 15°' },
    ],
    coordinateSystem:
      '月球固连坐标系；太阳方向由统一太阳历表与 IAU 2000 月球姿态求得。',
    modelNote:
      '每一列由该黄经对应的真实时刻求出月面日下点（含天平动），纵轴再按月球真太阳时构造时角；模型精度约 0.01°（未含 < 0.04° 的物理天平动）。',
  },
  {
    id: 'moonEarthAltitude',
    body: 'moon',
    name: '月球地球高度角',
    symbol: 'hₘₑ',
    group: '高度角',
    chart: 'field',
    summary: '全年每一日期、每一个月球太阳时刻看到的月面地球高度角',
    yLabel: '地球高度角',
    yUnit: '°',
    yMin: -90,
    yMax: 90,
    yTicks: [-90, -60, -30, 0, 30, 60, 90],
    yDigits: 2,
    usesLongitude: true,
    formula: 'h = arcsin( nₘ · eₘ )',
    physicalMeaning:
      '太阳黄经决定当天的地月几何（地球在月面天空中的位置），月球地方真太阳时决定月面观测点的经度与时角（月昼）。地球在月面上几乎固定，因此图谱呈现缓慢变化的地平高度带。',
    variables: [
      { symbol: 'nₘ', meaning: '月面观测点单位法向量' },
      { symbol: 'eₘ', meaning: '从月面观测点指向地心的单位向量' },
      { symbol: 'Tₘ', meaning: '月球地方真太阳时（0–24 月球时）' },
    ],
    coordinateSystem:
      '月球固连坐标系；地球方向由真实地月几何变换到月固系得到。',
    modelNote:
      '每一列取该黄经对应时刻的真实地月几何，纵轴按月球地方真太阳时选定月面经度，再用与单点读数相同的站心公式求值；含月面视差，地球视半径约 1°。',
  },
];

export const FUNCTION_DEFINITIONS: Record<FunctionId, FunctionDefinition> =
  FUNCTION_LIST.reduce(
    (accumulator, definition) => {
      accumulator[definition.id] = definition;
      return accumulator;
    },
    {} as Record<FunctionId, FunctionDefinition>,
  );

export function functionDefinition(id: FunctionId): FunctionDefinition {
  return FUNCTION_DEFINITIONS[id];
}

export function definitionsForBody(body: BodyKind): FunctionDefinition[] {
  return FUNCTION_LIST.filter((definition) => definition.body === body);
}

const signed = (value: number, digits = 2) => formatSigned(value, digits);

function noteFor(kind: string): string | undefined {
  if (kind === 'polar-day') return '极昼：太阳整日不落';
  if (kind === 'polar-night') return '极夜：太阳整日不升';
  return undefined;
}

/** Evaluate a function at one instant and one surface point. */
export function evaluateFunction(
  id: FunctionId,
  state: AstronomicalState,
  latDeg: number,
  lonDeg: number,
): FunctionSample {
  switch (id) {
    case 'earthDaylight': {
      const result = calculateEarthDaylightDuration(
        latDeg,
        state.solar.declinationDeg,
      );
      const params: ParamRow[] = [
        { label: '纬度 φ', value: signed(latDeg) },
        { label: '太阳赤纬 δ', value: signed(state.solar.declinationDeg) },
        {
          label: '日出 / 日落时角 H₀',
          value:
            result.kind === 'normal' && result.hourAngleDeg !== null
              ? `${result.hourAngleDeg.toFixed(2)}°`
              : '—',
        },
        { label: '日照比例', value: `${(result.fraction * 100).toFixed(1)}%` },
      ];
      return {
        value: result.hours,
        params,
        note: noteFor(result.kind),
      };
    }

    case 'moonDaylight': {
      const result = calculateMoonDaylightDuration(
        latDeg,
        lonDeg,
        state.date.getTime(),
      );
      const params: ParamRow[] = [
        { label: '月面纬度 φₘ', value: signed(latDeg) },
        { label: '月面经度 λₘ', value: signed(lonDeg) },
        { label: '当前日下点月纬 δₘ', value: signed(state.moon.subsolarLatDeg) },
        { label: '月球太阳日', value: `${result.periodHours.toFixed(1)} h` },
        {
          label: '积分采样',
          value: `${result.sampleCount} 点 · ${result.sampleStepHours.toFixed(1)} h`,
        },
        { label: '日照比例', value: `${(result.fraction * 100).toFixed(1)}%` },
      ];
      return {
        value: result.hours,
        params,
        note: noteFor(result.kind),
      };
    }

    case 'earthSolarAltitude': {
      const result = calculateEarthSolarAltitude(state, latDeg, lonDeg);
      return {
        value: result.altitudeDeg,
        params: [
          { label: '纬度 φ', value: signed(latDeg) },
          { label: '经度 λ', value: signed(lonDeg) },
          { label: '太阳赤纬 δ', value: signed(result.solarDeclinationDeg) },
          { label: '当地时角 H', value: signed(result.hourAngleDeg) },
          {
            label: '地球日下点',
            value: formatGeo(result.subsolarLatDeg, result.subsolarLonDeg),
          },
        ],
        note:
          result.altitudeDeg < 0
            ? '太阳在地平线以下（黑夜 / 晨昏前）'
            : '太阳在地平线以上（白昼）',
      };
    }

    case 'earthMoonAltitude': {
      const result = calculateEarthMoonAltitude(state, latDeg, lonDeg);
      return {
        value: result.altitudeDeg,
        params: [
          { label: '纬度 φ', value: signed(latDeg) },
          { label: '经度 λ', value: signed(lonDeg) },
          {
            label: '地月距离',
            value: `${Math.round(result.moonDistanceKm).toLocaleString('en-US')} km`,
          },
          {
            label: '地球月下点',
            value: formatGeo(result.sublunarLatDeg, result.sublunarLonDeg),
          },
          {
            label: '月亮视半径',
            value: `${result.moonRadiusDeg.toFixed(3)}°`,
          },
          {
            label: '地平视差上限',
            value: `${result.horizontalParallaxDeg.toFixed(2)}°`,
          },
        ],
        note:
          result.altitudeDeg < 0
            ? '月亮中心在地平线以下'
            : '月亮中心在地平线以上',
      };
    }

    case 'moonSolarAltitude': {
      const result = calculateMoonSolarAltitude(state, latDeg, lonDeg);
      return {
        value: result.altitudeDeg,
        params: [
          { label: '月面纬度 φₘ', value: signed(latDeg) },
          { label: '月面经度 λₘ', value: signed(lonDeg) },
          {
            label: '月面日下点',
            value: formatGeo(result.subsolarLatDeg, result.subsolarLonDeg),
          },
          { label: '月面时角 Hₘ', value: signed(result.hourAngleDeg) },
        ],
        note:
          result.altitudeDeg < 0
            ? '月面观测点处于黑夜'
            : '月面观测点处于白昼',
      };
    }

    case 'moonEarthAltitude': {
      const result = calculateMoonEarthAltitude(state, latDeg, lonDeg);
      const partiallyVisible =
        result.altitudeDeg < 0 &&
        result.altitudeDeg + result.earthRadiusDeg > 0;
      return {
        value: result.altitudeDeg,
        params: [
          { label: '月面纬度 φₘ', value: signed(latDeg) },
          { label: '月面经度 λₘ', value: signed(lonDeg) },
          {
            label: '月球地对点',
            value: formatGeo(result.subEarthLatDeg, result.subEarthLonDeg),
          },
          {
            label: '地月距离',
            value: `${Math.round(result.moonDistanceKm).toLocaleString('en-US')} km`,
          },
          {
            label: '地球视半径',
            value: `${result.earthRadiusDeg.toFixed(3)}°`,
          },
          {
            label: '地平视差上限',
            value: `${result.horizontalParallaxDeg.toFixed(2)}°`,
          },
        ],
        note: partiallyVisible
          ? '地球中心在地平线下，但视圆盘部分可见'
          : result.altitudeDeg < 0
            ? '地球在地平线以下'
            : '地球在地平线以上',
      };
    }

    default:
      return { value: 0, params: [] };
  }
}

/** Chart-space x value of the current instant. */
export function currentAxisValue(
  mode: 'solarLongitude' | 'phase' | 'time',
  state: AstronomicalState,
  timeMs: number,
  windowStartMs: number,
): number {
  if (mode === 'solarLongitude') {
    return normalize360(state.solar.apparentLongitudeDeg);
  }
  if (mode === 'phase') {
    return ((state.moon.phaseAgeDeg % 360) + 360) % 360;
  }
  return (timeMs - windowStartMs) / 86_400_000;
}
