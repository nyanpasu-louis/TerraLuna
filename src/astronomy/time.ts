import { greenwichMeanSiderealTimeDeg } from "./earthRotation";
import type {
  SolarPosition,
  LunarPosition,
  LunarOrientation,
} from "../types/astronomy";
import type { AstronomicalState } from "../types/astronomy";
import type { GeoPoint } from "../types/coordinates";
import {
  clampUnit,
  dot,
  normalize,
  normalize180,
  normalize360,
  rad2deg,
  scale,
  subtract,
} from "./coordinateTransform";
import { dateToJulianDate, julianCenturies } from "./julianDate";
import { computeLunarPosition } from "./lunarPosition";
import {
  computeLunarOrientation,
  selenographicOfDirection,
} from "./lunarOrientation";
import { computeSolarPosition, solarDirectionVector } from "./solarPosition";
import type { IlluminationProfile } from "./illumination";

export const KM_PER_AU = 149_597_870.7;

/**
 * Unified astronomical state for a simulated instant.
 *
 * This is the single source of truth used by *both* maps. Every map only reads
 * the resulting subsolar point through {@link IlluminationProfile}; no map
 * component performs astronomy of its own.
 */
export function computeAstronomicalState(date: Date): AstronomicalState {
  const julianDate = dateToJulianDate(date);
  // UTC to TT for orbital series. UT1 is approximated by UTC for Earth rotation.
  const leaps = [
    "2006-01-01",
    "2009-01-01",
    "2012-07-01",
    "2015-07-01",
    "2017-01-01",
  ];
  const tt =
    julianDate +
    (64.184 + leaps.filter((d) => date.getTime() >= Date.parse(d)).length) /
      86400;
  const solar = computeSolarPosition(tt);
  solar.gmstDeg = greenwichMeanSiderealTimeDeg(julianDate);
  solar.greenwichHourAngleDeg = normalize360(
    solar.gmstDeg - solar.rightAscensionDeg,
  );
  solar.subsolarLonDeg = normalize180(-solar.greenwichHourAngleDeg);
  return {
    date,
    julianDate,
    julianCenturies: julianCenturies(julianDate),
    ...assembleGeometry(
      solar,
      computeLunarPosition(tt),
      computeLunarOrientation(tt),
    ),
  };
}

export function assembleGeometry(
  solar: SolarPosition,
  moonPosition: LunarPosition,
  orientation: LunarOrientation,
) {
  // Direction from the Moon to the Sun, computed as the vector difference so
  // the ~0.15 deg lunar parallax of the Sun is not ignored.
  const sunFromEarth = scale(solarDirectionVector(solar), solar.distanceAu);
  const moonFromEarth = scale(
    moonPosition.direction,
    moonPosition.distanceKm / KM_PER_AU,
  );
  const sunFromMoon = normalize(subtract(sunFromEarth, moonFromEarth));

  const subsolar = selenographicOfDirection(orientation, sunFromMoon);

  // Phase angle Sun–Moon–Earth, 0 deg at full moon.
  const earthFromMoon = normalize(scale(moonFromEarth, -1));
  const phaseAngle = rad2deg(
    Math.acos(clampUnit(dot(earthFromMoon, sunFromMoon))),
  );

  // The Earth's own phase as seen from the Moon: the Sun–Earth–Moon angle is
  // the Moon's elongation, so a new moon means a fully lit Earth.
  const elongation = rad2deg(
    Math.acos(
      clampUnit(dot(solarDirectionVector(solar), moonPosition.direction)),
    ),
  );
  const earthIlluminatedFraction =
    (1 + Math.cos((elongation * Math.PI) / 180)) / 2;

  // The sub-Earth point is where the Earth is at the zenith, i.e. the direction
  // to the Earth expressed in selenographic coordinates (its offset from
  // (0, 0) is exactly the optical libration).
  const subEarth = selenographicOfDirection(orientation, earthFromMoon);

  // Sublunar point on Earth: a surface point sees the Moon overhead when the
  // Moon's hour angle vanishes, so its longitude is RA − GMST.
  const sublunarLon = normalize180(
    moonPosition.rightAscensionDeg - solar.gmstDeg,
  );

  // Phase age: the Moon's elongation east of the Sun, 0 deg at new moon. The
  // lunar ephemeris is a mean-ecliptic-of-date longitude while the solar one is
  // apparent, but the two differ by < 0.01 deg — far below the slider resolution.
  const phaseAge = normalize360(
    moonPosition.eclipticLongitudeDeg - solar.apparentLongitudeDeg,
  );

  return {
    solar,
    earth: {
      subsolarLatDeg: solar.subsolarLatDeg,
      subsolarLonDeg: solar.subsolarLonDeg,
      sublunarLatDeg: moonPosition.declinationDeg,
      sublunarLonDeg: sublunarLon,
      gmstDeg: solar.gmstDeg,
      greenwichHourAngleDeg: solar.greenwichHourAngleDeg,
      illuminatedFraction: earthIlluminatedFraction,
    },
    moon: {
      position: moonPosition,
      orientation,
      subsolarLatDeg: subsolar.lat,
      subsolarLonDeg: subsolar.lon,
      subEarthLatDeg: subEarth.lat,
      subEarthLonDeg: subEarth.lon,
      phaseAngleDeg: phaseAngle,
      phaseAgeDeg: phaseAge,
      illuminatedFraction: (1 + Math.cos((phaseAngle * Math.PI) / 180)) / 2,
    },
  };
}

export function illuminationProfileFor(
  state: Pick<AstronomicalState, "earth" | "moon" | "solar">,
  body: "earth" | "moon",
): IlluminationProfile {
  const source = body === "earth" ? state.earth : state.moon;
  return {
    subsolarLatDeg: source.subsolarLatDeg,
    subsolarLonDeg: source.subsolarLonDeg,
  };
}

export function subsolarPointFor(
  state: Pick<AstronomicalState, "earth" | "moon" | "solar">,
  body: "earth" | "moon",
): GeoPoint {
  const profile = illuminationProfileFor(state, body);
  return { lon: profile.subsolarLonDeg, lat: profile.subsolarLatDeg };
}
