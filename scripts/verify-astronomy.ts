import {
  buildTerminatorBranches,
  computeAstronomicalState,
  solarElevationDeg,
  dayHourAngle,
  isInTwilight,
  TWILIGHT_HALF_WIDTH_DEG,
  oppositeBodyView,
  sunView,
  EARTH_RADIUS_KM,
  MOON_RADIUS_KM,
  rad2deg,
  deg2rad,
  sphericalToVector,
  clampUnit,
  dot,
  vectorToSpherical,
} from '../src/astronomy';
import { dateToJulianDate, julianDateToDate } from '../src/astronomy/julianDate';
import { lunationBounds, solveTimeForPhaseAge, solveTimeForSolarLongitude } from '../src/astronomy/timeSolve';
import {
  LUNAR_SOLAR_DAY_HOURS,
  buildAltitudeField,
  buildCurveSeries,
  buildFieldColumns,
  buildTimeAxis,
  instantAtFieldPoint,
  localTrueSolarTimeHours,
  calculateEarthDaylightDuration,
  calculateEarthMoonAltitude,
  calculateEarthSolarAltitude,
  calculateMoonDaylightDuration,
  calculateMoonEarthAltitude,
  calculateMoonSolarAltitude,
  functionDefinition,
} from '../src/functions';

let failures = 0;
let checks = 0;

function check(name: string, pass: boolean, detail: string) {
  checks += 1;
  if (!pass) failures += 1;
  const tag = pass ? 'PASS' : 'FAIL';
  console.log(`[${tag}] ${name}  ${detail}`);
}

function near(a: number, b: number, tol: number) {
  return Math.abs(a - b) <= tol;
}

function angularNear(a: number, b: number, tol: number) {
  let d = Math.abs((((a - b) % 360) + 540) % 360 - 180);
  return d <= tol;
}

/** Angular distance (deg) between two geographic points. */
function angularDistance(latA: number, lonA: number, latB: number, lonB: number) {
  const phiA = (latA * Math.PI) / 180;
  const phiB = (latB * Math.PI) / 180;
  const cos =
    Math.sin(phiA) * Math.sin(phiB) +
    Math.cos(phiA) * Math.cos(phiB) * Math.cos(((lonB - lonA) * Math.PI) / 180);
  return (Math.acos(clampUnit(cos)) * 180) / Math.PI;
}

function formatPoint(point: { lat: number; lon: number }) {
  return `${point.lat.toFixed(2)} / ${point.lon.toFixed(2)}`;
}

console.log('=== Earth solar geometry ===');
{
  const eq = computeAstronomicalState(new Date('2024-03-20T12:00:00Z'));
  check(
    'Equinox noon declination ~ 0',
    near(eq.earth.subsolarLatDeg, 0, 0.6),
    `lat=${eq.earth.subsolarLatDeg.toFixed(3)}`,
  );
  check(
    'Equinox noon subsolar longitude ~ 0',
    angularNear(eq.earth.subsolarLonDeg, 0, 4),
    `lon=${eq.earth.subsolarLonDeg.toFixed(3)}`,
  );

  const solstice = computeAstronomicalState(new Date('2024-06-20T20:51:00Z'));
  check(
    'June solstice declination ~ +23.44',
    near(solstice.earth.subsolarLatDeg, 23.44, 0.15),
    `lat=${solstice.earth.subsolarLatDeg.toFixed(3)}`,
  );

  const midnight = computeAstronomicalState(new Date('2024-06-21T00:00:00Z'));
  check(
    'Subsolar longitude at 00:00 UTC ~ +/-180',
    angularNear(Math.abs(midnight.earth.subsolarLonDeg), 180, 5),
    `lon=${midnight.earth.subsolarLonDeg.toFixed(3)}`,
  );

  const noon4 = computeAstronomicalState(new Date('2024-06-21T04:00:00Z'));
  check(
    'Subsolar longitude at 04:00 UTC ~ +120 (local noon)',
    angularNear(noon4.earth.subsolarLonDeg, 120, 5),
    `lon=${noon4.earth.subsolarLonDeg.toFixed(3)} (expect ~ +120)`,
  );
}

console.log('\n=== Sunrise / terminator consistency ===');
{
  const state = computeAstronomicalState(new Date('2025-08-01T09:30:00Z'));
  const profile = {
    subsolarLatDeg: state.earth.subsolarLatDeg,
    subsolarLonDeg: state.earth.subsolarLonDeg,
  };
  const branches = buildTerminatorBranches(profile, 85, -85, 0.5);
  let worst = 0;
  for (const branch of branches) {
    for (const p of branch) {
      worst = Math.max(worst, Math.abs(solarElevationDeg(p.lat, p.lon, profile)));
    }
  }
  check(
    'Terminator points have ~0 solar elevation',
    worst < 1e-6,
    `max |elev| = ${worst.toExponential(2)}`,
  );

  const info = dayHourAngle(0, profile.subsolarLatDeg);
  const h0 = info.kind === 'crossing' ? info.hourAngleDeg : NaN;
  check(
    'Equator day arc length = 2*H0 (~ 180 at equinox)',
    Number.isFinite(h0) && h0 > 0 && h0 < 180,
    `H0=${h0.toFixed(2)} deg`,
  );

  check(
    'Polar night detected at +89 lat in northern winter',
    dayHourAngle(89, -20).kind === 'polar-night',
    `kind=${dayHourAngle(89, -20).kind}`,
  );
  check(
    'Polar day detected at +89 lat in northern summer',
    dayHourAngle(89, 20).kind === 'polar-day',
    `kind=${dayHourAngle(89, 20).kind}`,
  );
}

console.log('\n=== Lunar phase vs. selenographic subsolar point ===');
{
  // Locate the instant of minimum phase angle (full moon) near early 2026.
  let best = { jd: 0, phase: 999, lon: 0, lat: 0 };
  const start = dateToJulianDate(new Date('2026-01-01T00:00:00Z'));
  for (let jd = start; jd < start + 40; jd += 0.005) {
    const s = computeAstronomicalState(julianDateToDate(jd));
    if (s.moon.phaseAngleDeg < best.phase) {
      best = {
        jd,
        phase: s.moon.phaseAngleDeg,
        lon: s.moon.subsolarLonDeg,
        lat: s.moon.subsolarLatDeg,
      };
    }
  }
  const fullDate = julianDateToDate(best.jd);
  console.log(
    `  full moon: ${fullDate.toISOString()} phase=${best.phase.toFixed(2)} deg`,
  );
  // At full moon the subsolar point coincides with the sub-Earth point, whose
  // selenographic longitude equals the optical libration (bounded by ~7.9 deg).
  check(
    'Full moon subsolar selenographic longitude ~ 0 (within libration)',
    angularNear(best.lon, 0, 9),
    `lon=${best.lon.toFixed(2)}`,
  );

  let newMoon = { jd: 0, phase: 0, lon: 0 };
  for (let jd = start; jd < start + 40; jd += 0.005) {
    const s = computeAstronomicalState(julianDateToDate(jd));
    if (s.moon.phaseAngleDeg > newMoon.phase) {
      newMoon = { jd, phase: s.moon.phaseAngleDeg, lon: s.moon.subsolarLonDeg };
    }
  }
  const newDate = julianDateToDate(newMoon.jd);
  console.log(
    `  new moon:  ${newDate.toISOString()} phase=${newMoon.phase.toFixed(2)} deg`,
  );
  check(
    'New moon subsolar selenographic longitude ~ +/-180 (within libration)',
    angularNear(Math.abs(newMoon.lon), 180, 9),
    `lon=${newMoon.lon.toFixed(2)}`,
  );

  const fullState = computeAstronomicalState(fullDate);
  check(
    'Full moon illuminated fraction ~ 1',
    fullState.moon.illuminatedFraction > 0.995,
    `fraction=${fullState.moon.illuminatedFraction.toFixed(4)}`,
  );
  const newState = computeAstronomicalState(newDate);
  check(
    'New moon illuminated fraction ~ 0',
    newState.moon.illuminatedFraction < 0.01,
    `fraction=${newState.moon.illuminatedFraction.toFixed(4)}`,
  );

  // The Earth's phase from the Moon is the complement of the Moon's phase from
  // the Earth: a new moon means a fully lit Earth.
  check(
    'Earth illuminated fraction ~ 1 at new moon',
    fullState.earth.illuminatedFraction < 0.01 &&
      newState.earth.illuminatedFraction > 0.99,
    `full-moon=${fullState.earth.illuminatedFraction.toFixed(4)} new-moon=${newState.earth.illuminatedFraction.toFixed(4)}`,
  );
  check(
    'Earth + Moon illuminated fractions sum to ~1',
    Math.abs(
      fullState.earth.illuminatedFraction +
        fullState.moon.illuminatedFraction -
        1,
    ) < 0.01,
    `sum=${(fullState.earth.illuminatedFraction + fullState.moon.illuminatedFraction).toFixed(4)}`,
  );

  // Solar ecliptic longitude: 0..360 deg, 0 at the March equinox.
  const equinox = computeAstronomicalState(new Date('2026-03-20T14:46:00Z'));
  const solarLon = ((equinox.solar.apparentLongitudeDeg % 360) + 360) % 360;
  check(
    'Solar ecliptic longitude ~ 0 at the March equinox',
    solarLon < 0.1 || solarLon > 359.9,
    `lambda=${solarLon.toFixed(4)} deg`,
  );
  let lonRange = { min: 360, max: 0 };
  for (let jd = start; jd < start + 400; jd += 0.5) {
    const s = computeAstronomicalState(julianDateToDate(jd));
    const lon = ((s.solar.apparentLongitudeDeg % 360) + 360) % 360;
    lonRange = { min: Math.min(lonRange.min, lon), max: Math.max(lonRange.max, lon) };
  }
  check(
    'Solar ecliptic longitude spans the full 0..360 deg range',
    lonRange.min < 1 && lonRange.max > 359,
    `min=${lonRange.min.toFixed(3)} max=${lonRange.max.toFixed(3)}`,
  );

  // Subsolar latitude must stay within the ~1.54 deg lunar equator inclination.
  let maxLat = 0;
  for (let jd = start; jd < start + 400; jd += 0.25) {
    const s = computeAstronomicalState(julianDateToDate(jd));
    maxLat = Math.max(maxLat, Math.abs(s.moon.subsolarLatDeg));
  }
  check(
    'Lunar subsolar latitude bounded by lunar equator tilt (~1.6 deg)',
    maxLat < 1.7,
    `max |lat| = ${maxLat.toFixed(3)}`,
  );

  // Sun direction must rotate through a full cycle over a synodic month.
  const a = computeAstronomicalState(new Date('2026-02-01T00:00:00Z'));
  const b = computeAstronomicalState(new Date('2026-03-04T00:00:00Z'));
  const delta = ((b.moon.subsolarLonDeg - a.moon.subsolarLonDeg) % 360 + 360) % 360;
  check(
    'Subsolar longitude advances ~360 deg over one synodic month',
    Math.abs(delta - 360) < 25 || delta < 25,
    `delta=${delta.toFixed(1)} deg over 31 days`,
  );
}

console.log('\n=== Sublunar / sub-Earth points and visibility caps ===');
{
  /**
   * Topocentric elevation of a body whose centre lies along `bodyDir` at
   * `distanceKm`, seen from a sea-level observer on a sphere of `radiusKm`
   * whose zenith is `zenithDir`. All vectors share one frame.
   */
  const elevationDeg = (
    zenithDir: { x: number; y: number; z: number },
    bodyDir: { x: number; y: number; z: number },
    radiusKm: number,
    distanceKm: number,
  ) => {
    const v = {
      x: (bodyDir.x * distanceKm) / radiusKm - zenithDir.x,
      y: (bodyDir.y * distanceKm) / radiusKm - zenithDir.y,
      z: (bodyDir.z * distanceKm) / radiusKm - zenithDir.z,
    };
    const len = Math.hypot(v.x, v.y, v.z);
    return rad2deg(Math.asin(clampUnit(dot(zenithDir, v) / len)));
  };

  /** Point on a sphere at `distDeg` from (lat, lon) along a given bearing. */
  const offsetPoint = (lat: number, lon: number, distDeg: number, bearingDeg: number) => {
    const phi1 = (lat * Math.PI) / 180;
    const theta = (bearingDeg * Math.PI) / 180;
    const delta = (distDeg * Math.PI) / 180;
    const phi2 = Math.asin(
      Math.sin(phi1) * Math.cos(delta) +
        Math.cos(phi1) * Math.sin(delta) * Math.cos(theta),
    );
    const dLon = Math.atan2(
      Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
    );
    return { lat: (phi2 * 180) / Math.PI, lon: ((lon + (dLon * 180) / Math.PI + 540) % 360) - 180 };
  };

  const full = computeAstronomicalState(new Date('2026-11-24T10:50:00Z'));
  const antisolarSeparation = angularDistance(
    full.earth.sublunarLatDeg,
    full.earth.sublunarLonDeg,
    -full.earth.subsolarLatDeg,
    full.earth.subsolarLonDeg + 180,
  );
  check(
    'Near-full moon: sublunar point is the antisolar point within the phase angle',
    Math.abs(antisolarSeparation - full.moon.phaseAngleDeg) < 1,
    `separation=${antisolarSeparation.toFixed(2)} deg vs phase=${full.moon.phaseAngleDeg.toFixed(2)} deg`,
  );
  check(
    'Sublunar latitude equals the lunar declination',
    near(full.earth.sublunarLatDeg, full.moon.position.declinationDeg, 1e-9),
    `lat=${full.earth.sublunarLatDeg.toFixed(3)}`,
  );
  check(
    'Sub-Earth point stays inside the libration envelope (< 9 deg)',
    Math.hypot(full.moon.subEarthLatDeg, full.moon.subEarthLonDeg) < 9,
    `lat=${full.moon.subEarthLatDeg.toFixed(2)} lon=${full.moon.subEarthLonDeg.toFixed(2)}`,
  );

  // Earth view: the Moon's zenith point has the Moon at 90 deg, and the cap
  // edge is exactly on the geometric horizon.
  const earthView = oppositeBodyView(full, 'earth');
  const sublunarDir = sphericalToVector(earthView.overhead.lon, earthView.overhead.lat);
  const moonDir = sphericalToVector(full.earth.sublunarLonDeg, full.earth.sublunarLatDeg);
  const dKm = full.moon.position.distanceKm;
  check(
    'Moon elevation 90 deg at the sublunar point',
    near(elevationDeg(sublunarDir, moonDir, EARTH_RADIUS_KM, dKm), 90, 1e-6),
    `h=${elevationDeg(sublunarDir, moonDir, EARTH_RADIUS_KM, dKm).toFixed(6)}`,
  );
  const edge = offsetPoint(earthView.overhead.lat, earthView.overhead.lon, earthView.capRadiusDeg, 45);
  const edgeDir = sphericalToVector(edge.lon, edge.lat);
  check(
    'Moon elevation ~0 at the visibility cap edge',
    Math.abs(elevationDeg(edgeDir, moonDir, EARTH_RADIUS_KM, dKm)) < 1e-6,
    `h=${elevationDeg(edgeDir, moonDir, EARTH_RADIUS_KM, dKm).toExponential(2)}, cap=${earthView.capRadiusDeg.toFixed(3)} deg`,
  );
  const outside = offsetPoint(earthView.overhead.lat, earthView.overhead.lon, earthView.capRadiusDeg + 1, 45);
  check(
    'Moon below the horizon 1 deg beyond the cap edge',
    elevationDeg(sphericalToVector(outside.lon, outside.lat), moonDir, EARTH_RADIUS_KM, dKm) < 0,
    `h=${elevationDeg(sphericalToVector(outside.lon, outside.lat), moonDir, EARTH_RADIUS_KM, dKm).toFixed(3)} deg`,
  );

  // Moon view: same test for the Earth.
  const moonView = oppositeBodyView(full, 'moon');
  const subEarthDir = sphericalToVector(moonView.overhead.lon, moonView.overhead.lat);
  check(
    'Earth elevation 90 deg at the sub-Earth point',
    near(elevationDeg(sphericalToVector(moonView.overhead.lon, moonView.overhead.lat), subEarthDir, MOON_RADIUS_KM, dKm), 90, 1e-6),
    `h=${elevationDeg(subEarthDir, subEarthDir, MOON_RADIUS_KM, dKm).toFixed(6)}`,
  );
  const moonEdge = offsetPoint(moonView.overhead.lat, moonView.overhead.lon, moonView.capRadiusDeg, 200);
  check(
    'Earth elevation ~0 at the lunar visibility cap edge',
    Math.abs(
      elevationDeg(sphericalToVector(moonEdge.lon, moonEdge.lat), subEarthDir, MOON_RADIUS_KM, dKm),
    ) < 1e-6,
    `h=${elevationDeg(sphericalToVector(moonEdge.lon, moonEdge.lat), subEarthDir, MOON_RADIUS_KM, dKm).toExponential(2)}, cap=${moonView.capRadiusDeg.toFixed(3)} deg`,
  );

  check(
    'Both caps are just under a hemisphere, lunar cap the wider one',
    earthView.capRadiusDeg > 88 &&
      earthView.capRadiusDeg < 90 &&
      moonView.capRadiusDeg > earthView.capRadiusDeg &&
      moonView.capRadiusDeg < 90,
    `earth=${earthView.capRadiusDeg.toFixed(3)} deg, moon=${moonView.capRadiusDeg.toFixed(3)} deg`,
  );

  // The Sun's visible cap is the daylight hemisphere: 90 deg minus a few
  // thousandths for the body's finite radius at 1 AU.
  const earthSun = sunView(full, 'earth');
  const moonSun = sunView(full, 'moon');
  check(
    'Daily region: solar caps within 0.01 deg of a hemisphere',
    earthSun.capRadiusDeg > 89.99 &&
      earthSun.capRadiusDeg < 90 &&
      moonSun.capRadiusDeg > 89.99 &&
      moonSun.capRadiusDeg < 90,
    `earth=${earthSun.capRadiusDeg.toFixed(4)} deg, moon=${moonSun.capRadiusDeg.toFixed(4)} deg`,
  );
  check(
    'Solar caps report the subsolar points of each body',
    near(earthSun.overhead.lat, full.earth.subsolarLatDeg, 1e-9) &&
      near(earthSun.overhead.lon, full.earth.subsolarLonDeg, 1e-9) &&
      near(moonSun.overhead.lat, full.moon.subsolarLatDeg, 1e-9) &&
      near(moonSun.overhead.lon, full.moon.subsolarLonDeg, 1e-9),
    `earth=${formatPoint(earthSun.overhead)}, moon=${formatPoint(moonSun.overhead)}`,
  );
  check(
    'Solar cap radius matches the geometric horizon formula',
    near(
      earthSun.capRadiusDeg,
      rad2deg(Math.acos(EARTH_RADIUS_KM / earthSun.distanceKm)),
      1e-12,
    ),
    `distance=${Math.round(earthSun.distanceKm)} km`,
  );

  // The sub-Earth point must trail the Moon's rotation, i.e. sweep ±~8 deg in
  // longitude over a month; sample a month to make sure it is not constant.
  let lonMin = 999;
  let lonMax = -999;
  const start = dateToJulianDate(new Date('2026-11-01T00:00:00Z'));
  for (let jd = start; jd < start + 30; jd += 0.25) {
    const s = computeAstronomicalState(julianDateToDate(jd));
    lonMin = Math.min(lonMin, s.moon.subEarthLonDeg);
    lonMax = Math.max(lonMax, s.moon.subEarthLonDeg);
  }
  check(
    'Sub-Earth longitude sweeps the optical libration (±6 deg)',
    lonMax - lonMin > 8 && lonMin > -9 && lonMax < 9,
    `range=[${lonMin.toFixed(2)}, ${lonMax.toFixed(2)}] deg`,
  );
}

console.log('\n=== Twilight band ===');
{
  const state = computeAstronomicalState(new Date('2026-12-01T12:36:00Z'));
  const profile = {
    subsolarLatDeg: state.earth.subsolarLatDeg,
    subsolarLonDeg: state.earth.subsolarLonDeg,
  };
  const info = dayHourAngle(0, profile.subsolarLatDeg);
  const h0 = info.kind === 'crossing' ? info.hourAngleDeg : NaN;

  check(
    'Both terminators sit inside the twilight band',
    isInTwilight(0, profile.subsolarLonDeg - h0, profile) &&
      isInTwilight(0, profile.subsolarLonDeg + h0, profile),
    `H0=${h0.toFixed(2)} deg`,
  );
  check(
    'Twilight spans 12 deg of hour angle (1/30 of a rotation)',
    TWILIGHT_HALF_WIDTH_DEG === 6 &&
      isInTwilight(0, profile.subsolarLonDeg + h0 + 5.9, profile) &&
      !isInTwilight(0, profile.subsolarLonDeg + h0 + 6.1, profile),
    `half width=${TWILIGHT_HALF_WIDTH_DEG} deg, period share=${(
      (2 * TWILIGHT_HALF_WIDTH_DEG) /
      360
    ).toFixed(4)}`,
  );
  check(
    'Polar day / night latitudes have no twilight band',
    !isInTwilight(89, 0, { subsolarLatDeg: 24, subsolarLonDeg: 0 }) &&
      !isInTwilight(-89, 0, { subsolarLatDeg: 24, subsolarLonDeg: 0 }),
    `kind(+89)=${dayHourAngle(89, 24).kind}`,
  );
}

console.log('\n=== Julian date round-trip ===');
{
  const dates = [
    '2000-01-01T12:00:00Z',
    '2026-12-01T12:30:00Z',
    '1950-07-04T00:00:00Z',
  ];
  for (const iso of dates) {
    const date = new Date(iso);
    const jd = dateToJulianDate(date);
    const back = julianDateToDate(jd);
    check(
      `JD round-trip ${iso}`,
      Math.abs(back.getTime() - date.getTime()) < 1000,
      `jd=${jd.toFixed(5)}`,
    );
  }
}

console.log('\n=== Slider solvers (solar longitude / lunar phase) ===');
{
  const start = Date.UTC(2026, 11, 1, 12, 0, 0);
  for (const target of [0, 90, 180, 270]) {
    const solved = solveTimeForSolarLongitude(target, start);
    const lon = computeAstronomicalState(new Date(solved)).solar.apparentLongitudeDeg;
    check(
      `Solar longitude solver reaches ${target} deg`,
      angularNear(lon, target, 0.01),
      `${new Date(solved).toISOString()} lon=${lon.toFixed(4)}`,
    );
  }

  const equinoxMs = solveTimeForSolarLongitude(0, start);
  const equinox = new Date(equinoxMs).toISOString().slice(0, 16);
  check(
    'Solar longitude 0 deg lands on the March equinox (2027-03-20)',
    equinox.startsWith('2027-03-20'),
    `solved=${equinox}Z`,
  );

  for (const target of [0, 90, 180, 270]) {
    const solved = solveTimeForPhaseAge(target, start);
    const state = computeAstronomicalState(new Date(solved));
    const age = state.moon.phaseAgeDeg;
    check(
      `Phase-age solver reaches ${target} deg`,
      Math.abs(((age - target + 540) % 360) - 180) <= 0.25,
      `${new Date(solved).toISOString()} age=${age.toFixed(2)}`,
    );
  }

  const newMoonMs = solveTimeForPhaseAge(0, start);
  const newMoonIllum = computeAstronomicalState(new Date(newMoonMs)).moon.illuminatedFraction;
  const fullMoonMs = solveTimeForPhaseAge(180, start);
  const fullMoonIllum = computeAstronomicalState(new Date(fullMoonMs)).moon.illuminatedFraction;
  check(
    'Phase age 0 deg = new moon, 180 deg = full moon',
    newMoonIllum < 0.005 && fullMoonIllum > 0.995,
    `new=${(newMoonIllum * 100).toFixed(2)}% full=${(fullMoonIllum * 100).toFixed(2)}%`,
  );

  // Dragging the phase slider must stay inside one lunation, otherwise the
  // solar longitude (and the date) would leap to another month.
  const ages = [0, 45, 90, 135, 180, 225, 270, 315];
  let previous = Number.NEGATIVE_INFINITY;
  let monotonic = true;
  let maxLonDrift = 0;
  const startLon = computeAstronomicalState(new Date(start)).solar.apparentLongitudeDeg;
  for (const age of ages) {
    const solved = solveTimeForPhaseAge(age, start);
    if (solved <= previous) monotonic = false;
    previous = solved;
    const lon = computeAstronomicalState(new Date(solved)).solar.apparentLongitudeDeg;
    maxLonDrift = Math.max(
      maxLonDrift,
      Math.abs(((lon - startLon + 540) % 360) - 180),
    );
  }
  check(
    'Phase slider stays inside one lunation (monotonic, bounded longitude drift)',
    monotonic && maxLonDrift < 32,
    `max |Δλ| = ${maxLonDrift.toFixed(1)} deg`,
  );
}

console.log('\n=== Phase 3: function lab daylight and altitude ===');
{
  const equinox = computeAstronomicalState(new Date('2026-03-20T14:46:00Z'));
  const june = computeAstronomicalState(new Date('2026-06-21T08:00:00Z'));

  check(
    'Equator equinox daylight = 12 h',
    near(calculateEarthDaylightDuration(0, equinox.solar.declinationDeg).hours, 12, 0.02),
    `D=${calculateEarthDaylightDuration(0, equinox.solar.declinationDeg).hours.toFixed(3)} h`,
  );
  check(
    '70 N at June solstice is polar day',
    calculateEarthDaylightDuration(70, june.solar.declinationDeg).kind === 'polar-day',
    `kind=${calculateEarthDaylightDuration(70, june.solar.declinationDeg).kind}`,
  );
  check(
    '70 N with the opposite declination is polar night',
    calculateEarthDaylightDuration(70, -june.solar.declinationDeg).kind === 'polar-night',
    `kind=${calculateEarthDaylightDuration(70, -june.solar.declinationDeg).kind}`,
  );

  // The analytic day length must equal the time the *altitude* stays positive.
  let worstDaylight = 0;
  for (const lat of [0, 30, 45, 60, -45]) {
    const analytic = calculateEarthDaylightDuration(lat, june.solar.declinationDeg).hours;
    const samples = 720;
    let lit = 0;
    for (let i = 0; i < samples; i += 1) {
      const hourAngle = -180 + (360 * i) / samples;
      const sinH =
        Math.sin(deg2rad(lat)) * Math.sin(deg2rad(june.solar.declinationDeg)) +
        Math.cos(deg2rad(lat)) *
          Math.cos(deg2rad(june.solar.declinationDeg)) *
          Math.cos(deg2rad(hourAngle));
      if (sinH >= 0) lit += 1;
    }
    const numeric = (24 * lit) / samples;
    worstDaylight = Math.max(worstDaylight, Math.abs(analytic - numeric));
  }
  check(
    'Earth daylight equals the integral of solar-altitude sign',
    worstDaylight <= 24 / 720,
    `max difference = ${worstDaylight.toFixed(3)} h`,
  );

  const moonEquator = calculateMoonDaylightDuration(0, 0, june.date.getTime());
  check(
    'Moon equator daylight ~ half a lunar solar day',
    Math.abs(moonEquator.hours - LUNAR_SOLAR_DAY_HOURS / 2) < 12,
    `D=${moonEquator.hours.toFixed(2)} h of ${LUNAR_SOLAR_DAY_HOURS.toFixed(2)} h`,
  );
  const moonSixty = calculateMoonDaylightDuration(60, 0, june.date.getTime());
  const moonPole = calculateMoonDaylightDuration(89, 0, june.date.getTime());
  check(
    'Moon daylight is bounded by the 29.53-day solar day',
    moonEquator.hours > 0 &&
      moonEquator.hours < LUNAR_SOLAR_DAY_HOURS &&
      moonSixty.hours >= 0 &&
      moonSixty.hours <= LUNAR_SOLAR_DAY_HOURS,
    `equator=${moonEquator.hours.toFixed(1)} h, 60N=${moonSixty.hours.toFixed(1)} h`,
  );
  // The Moon's axis is only tilted ~1.5 deg, so mid-latitudes stay near half a
  // solar day; the high-latitude contrast is the decisive check.
  check(
    'Moon daylight differs strongly between the equator and 89 N',
    Math.abs(moonEquator.hours - moonPole.hours) > 100,
    `equator=${moonEquator.hours.toFixed(1)} h, 89N=${moonPole.hours.toFixed(1)} h`,
  );
  check(
    'Moon day length is not a fixed 24 h formula',
    Math.abs(moonEquator.hours - 12) > 100,
    `D=${moonEquator.hours.toFixed(1)} h`,
  );

  const earthSolar = calculateEarthSolarAltitude(
    june,
    june.earth.subsolarLatDeg,
    june.earth.subsolarLonDeg,
  );
  check(
    'Earth solar altitude = 90 deg at the subsolar point',
    near(earthSolar.altitudeDeg, 90, 1e-6),
    `h=${earthSolar.altitudeDeg.toFixed(6)} deg`,
  );
  const earthMoon = calculateEarthMoonAltitude(
    june,
    june.earth.sublunarLatDeg,
    june.earth.sublunarLonDeg,
  );
  check(
    'Earth Moon altitude = 90 deg at the sublunar point',
    near(earthMoon.altitudeDeg, 90, 1e-6),
    `h=${earthMoon.altitudeDeg.toFixed(6)} deg`,
  );
  const earthMoonFar = calculateEarthMoonAltitude(
    june,
    -june.earth.sublunarLatDeg,
    june.earth.sublunarLonDeg + 180,
  );
  check(
    'Earth Moon altitude is below the horizon at the antipode',
    earthMoonFar.altitudeDeg < -80,
    `h=${earthMoonFar.altitudeDeg.toFixed(2)} deg`,
  );
  const moonSolar = calculateMoonSolarAltitude(
    june,
    june.moon.subsolarLatDeg,
    june.moon.subsolarLonDeg,
  );
  check(
    'Moon solar altitude = 90 deg at the selenographic subsolar point',
    near(moonSolar.altitudeDeg, 90, 1e-6),
    `h=${moonSolar.altitudeDeg.toFixed(6)} deg`,
  );
  const moonEarth = calculateMoonEarthAltitude(
    june,
    june.moon.subEarthLatDeg,
    june.moon.subEarthLonDeg,
  );
  check(
    'Moon Earth altitude = 90 deg at the sub-Earth point',
    near(moonEarth.altitudeDeg, 90, 1e-6),
    `h=${moonEarth.altitudeDeg.toFixed(6)} deg`,
  );
  const moonEarthFar = calculateMoonEarthAltitude(
    june,
    0,
    june.moon.subEarthLonDeg + 180,
  );
  check(
    'Moon Earth altitude is below the horizon on the lunar far side',
    moonEarthFar.altitudeDeg < -70,
    `h=${moonEarthFar.altitudeDeg.toFixed(2)} deg`,
  );
  check(
    'Moon Earth apparent radius is about 1 deg',
    near(moonEarth.earthRadiusDeg, 0.95, 0.1),
    `radius=${moonEarth.earthRadiusDeg.toFixed(3)} deg`,
  );

  const solarAxis = buildTimeAxis({
    mode: 'solarLongitude',
    anchorMs: Date.UTC(2026, 0, 1),
    phaseEndMs: 0,
    timeSpanDays: 30,
  });
  let monotonicTimes = true;
  for (let i = 1; i < solarAxis.times.length; i += 1) {
    if (solarAxis.times[i] <= solarAxis.times[i - 1]) monotonicTimes = false;
  }
  check(
    'Solar-longitude axis spans 0-360 deg with monotonic instants',
    solarAxis.xs.length === 121 &&
      solarAxis.xs[120] === 360 &&
      monotonicTimes,
    `points=${solarAxis.xs.length}, last=${new Date(solarAxis.times[120]).toISOString()}`,
  );
  const earthCurve = buildCurveSeries(
    functionDefinition('earthDaylight'),
    solarAxis,
    [{ id: 'p', latDeg: 45, lonDeg: 0, label: '45N', color: '#000', primary: true }],
  );
  const curveMax = Math.max(...earthCurve[0].points.map((point) => point.y));
  const curveMin = Math.min(...earthCurve[0].points.map((point) => point.y));
  check(
    'Earth daylight curve stays within 0-24 h and shows a seasonal swing',
    curveMin >= 0 && curveMax <= 24 && curveMax - curveMin > 4,
    `min=${curveMin.toFixed(2)} h, max=${curveMax.toFixed(2)} h`,
  );

  const bounds = lunationBounds(Date.UTC(2026, 11, 1, 12));
  const phaseAxis = buildTimeAxis({
    mode: 'phase',
    anchorMs: bounds.startMs,
    phaseEndMs: bounds.endMs,
    timeSpanDays: 30,
  });
  check(
    'Phase axis maps 0-360 deg onto exactly one lunation',
    near(phaseAxis.times[0], bounds.startMs, 2 * 60_000) &&
      near(phaseAxis.times[120], bounds.endMs, 1000),
    `start=${new Date(phaseAxis.times[0]).toISOString()} end=${new Date(phaseAxis.times[120]).toISOString()}`,
  );
  let phaseMonotonic = true;
  for (let i = 1; i < phaseAxis.times.length; i += 1) {
    if (phaseAxis.times[i] < phaseAxis.times[i - 1]) phaseMonotonic = false;
  }
  check(
    'Phase axis instants increase monotonically',
    phaseMonotonic,
    `first=${new Date(phaseAxis.times[0]).toISOString()}`,
  );

  // ---- Two-variable solar-altitude field (season × local true solar time) ----
  const fieldColumns = buildFieldColumns('earth', Date.UTC(2026, 0, 1), 73);
  let columnsMonotonic = true;
  for (let i = 1; i < fieldColumns.length; i += 1) {
    if (fieldColumns[i].timeMs <= fieldColumns[i - 1].timeMs) columnsMonotonic = false;
  }
  check(
    'Field columns tile the year by solar longitude',
    fieldColumns.length === 73 &&
      fieldColumns[0].x === 0 &&
      fieldColumns[72].x === 360 &&
      columnsMonotonic,
    `first=${new Date(fieldColumns[0].timeMs).toISOString()} last=${new Date(
      fieldColumns[72].timeMs,
    ).toISOString()}`,
  );

  const field = buildAltitudeField('earthSolarAltitude', 'earth', fieldColumns, 30, 97);
  const solsticeCol = fieldColumns.findIndex((column) => Math.abs(column.x - 90) < 1e-9);
  const noonRow = field.ys.findIndex((hours) => Math.abs(hours - 12) < 1e-9);
  const row15 = field.ys.findIndex((hours) => Math.abs(hours - 15) < 1e-9);
  check(
    'Field grid carries a June-solstice column and a local-noon row',
    solsticeCol >= 0 && noonRow >= 0 && row15 >= 0,
    `column=${solsticeCol} noon=${noonRow} 15h=${row15}`,
  );

  const solsticeNoon = field.z[noonRow][solsticeCol];
  const solsticeExpected = 90 - Math.abs(30 - fieldColumns[solsticeCol].subsolarLatDeg);
  check(
    'Field altitude at local noon equals 90° − |φ − δ|',
    near(solsticeNoon, solsticeExpected, 1e-9),
    `h=${solsticeNoon.toFixed(4)}°, expected ${solsticeExpected.toFixed(4)}°`,
  );

  const probeColumn = fieldColumns[solsticeCol];
  const probeState = computeAstronomicalState(new Date(probeColumn.timeMs));
  const probeLon = probeColumn.subsolarLonDeg + 45;
  const probeDirect = calculateEarthSolarAltitude(probeState, 30, probeLon).altitudeDeg;
  check(
    'Field cell equals the live altitude evaluator at the same hour angle',
    near(field.z[row15][solsticeCol], probeDirect, 1e-9),
    `field=${field.z[row15][solsticeCol].toFixed(6)}°, direct=${probeDirect.toFixed(6)}°`,
  );

  let wrapDifference = 0;
  for (let i = 0; i < field.xs.length; i += 1) {
    wrapDifference = Math.max(
      wrapDifference,
      Math.abs(field.z[0][i] - field.z[field.ys.length - 1][i]),
    );
  }
  check(
    'Field is periodic in local true solar time (0 h ≡ 24 h)',
    wrapDifference < 1e-9,
    `max difference = ${wrapDifference.toExponential(2)}°`,
  );

  const equatorField = buildAltitudeField('earthSolarAltitude', 'earth', fieldColumns, 0, 97);
  check(
    'Equator at the equinox: midnight ≈ −90°, noon ≈ +90°',
    near(equatorField.z[0][0], -90, 0.3) && near(equatorField.z[noonRow][0], 90, 0.3),
    `midnight=${equatorField.z[0][0].toFixed(2)}°, noon=${equatorField.z[noonRow][0].toFixed(2)}°`,
  );

  check(
    'Terminator contour exists at mid-latitudes',
    field.contour.length > 20,
    `segments=${field.contour.length}`,
  );

  const clicked = instantAtFieldPoint('earth', fieldColumns, 90, 15, 120);
  const clickedState = computeAstronomicalState(new Date(clicked));
  const landedHours = localTrueSolarTimeHours(clickedState, 'earth', 120);
  check(
    'Clicking a field cell lands on that local true solar time and date',
    near(landedHours, 15, 0.05) &&
      angularNear(clickedState.solar.apparentLongitudeDeg, 90, 1),
    `T=${landedHours.toFixed(3)} h, λ☉=${clickedState.solar.apparentLongitudeDeg.toFixed(2)}°`,
  );

  const moonColumns = buildFieldColumns('moon', Date.UTC(2026, 0, 1), 73);
  const moonField = buildAltitudeField('moonSolarAltitude', 'moon', moonColumns, 30, 97);
  const moonProbe = moonColumns[solsticeCol];
  const moonProbeState = computeAstronomicalState(new Date(moonProbe.timeMs));
  const moonDirect = calculateMoonSolarAltitude(
    moonProbeState,
    30,
    moonProbe.subsolarLonDeg + 45,
  ).altitudeDeg;
  check(
    'Moon field cell equals the live selenographic evaluator',
    near(moonField.z[row15][solsticeCol], moonDirect, 1e-9),
    `field=${moonField.z[row15][solsticeCol].toFixed(6)}°, direct=${moonDirect.toFixed(6)}°`,
  );
  let moonNoonWorst = 0;
  for (let i = 0; i < moonColumns.length; i += 1) {
    const expected = 90 - Math.abs(30 - moonColumns[i].subsolarLatDeg);
    moonNoonWorst = Math.max(
      moonNoonWorst,
      Math.abs(moonField.z[noonRow][i] - expected),
    );
  }
  check(
    'Moon field follows 90° − |φ − δₘ| at local noon in every column',
    moonNoonWorst < 1e-9,
    `max difference = ${moonNoonWorst.toExponential(2)}°`,
  );

  // The two other-body altitude fields use the same construction; each cell
  // must equal the corresponding single-point evaluator.
  const earthMoonField = buildAltitudeField(
    'earthMoonAltitude',
    'earth',
    fieldColumns,
    30,
    97,
  );
  const earthMoonDirect = calculateEarthMoonAltitude(
    probeState,
    30,
    probeColumn.subsolarLonDeg + 45,
  ).altitudeDeg;
  check(
    'Earth–Moon altitude field cell equals the live topocentric evaluator',
    near(earthMoonField.z[row15][solsticeCol], earthMoonDirect, 1e-9),
    `field=${earthMoonField.z[row15][solsticeCol].toFixed(6)}°, direct=${earthMoonDirect.toFixed(6)}°`,
  );

  const moonEarthField = buildAltitudeField(
    'moonEarthAltitude',
    'moon',
    moonColumns,
    30,
    97,
  );
  const moonEarthDirect = calculateMoonEarthAltitude(
    moonProbeState,
    30,
    moonProbe.subsolarLonDeg + 45,
  ).altitudeDeg;
  check(
    'Moon–Earth altitude field cell equals the live topocentric evaluator',
    near(moonEarthField.z[row15][solsticeCol], moonEarthDirect, 1e-9),
    `field=${moonEarthField.z[row15][solsticeCol].toFixed(6)}°, direct=${moonEarthDirect.toFixed(6)}°`,
  );

  const span = (grid: number[][]) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const row of grid) {
      for (const value of row) {
        lo = Math.min(lo, value);
        hi = Math.max(hi, value);
      }
    }
    return hi - lo;
  };
  check(
    'Other-body altitude fields vary across the day and the year',
    span(earthMoonField.z) > 60 && span(moonEarthField.z) > 60,
    `earth-moon span=${span(earthMoonField.z).toFixed(1)}°, moon-earth span=${span(
      moonEarthField.z,
    ).toFixed(1)}°`,
  );

  const earthMoonHours = (() => {
    let hi = -Infinity;
    let lo = Infinity;
    for (const column of fieldColumns) {
      const state = computeAstronomicalState(new Date(column.timeMs));
      const value = localTrueSolarTimeHours(state, 'earth', 120);
      hi = Math.max(hi, value);
      lo = Math.min(lo, value);
    }
    return { hi, lo };
  })();
  check(
    'Local true solar time stays inside 0–24 h for every column',
    earthMoonHours.lo >= 0 && earthMoonHours.hi < 24,
    `range=[${earthMoonHours.lo.toFixed(2)}, ${earthMoonHours.hi.toFixed(2)}] h`,
  );
}

console.log(`\n${checks - failures}/${checks} checks passed.`);
if (failures > 0) {
  console.error(`${failures} check(s) failed.`);
  process.exit(1);
}
