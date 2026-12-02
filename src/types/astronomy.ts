import type { Matrix3, Vector3 } from './coordinates';

export interface SolarPosition {
  /** Geocentric apparent longitude, mean equinox of date (deg). */
  apparentLongitudeDeg: number;
  /** Solar declination, mean equinox of date (deg). */
  declinationDeg: number;
  /** Solar right ascension, mean equinox of date (deg). */
  rightAscensionDeg: number;
  /** True obliquity of the ecliptic (deg). */
  obliquityDeg: number;
  /** Greenwich mean sidereal time (deg). */
  gmstDeg: number;
  /** Greenwich hour angle of the Sun (deg). */
  greenwichHourAngleDeg: number;
  /** Subsolar point latitude == solar declination (deg). */
  subsolarLatDeg: number;
  /** Subsolar point longitude (deg, east positive). NOT the sky position. */
  subsolarLonDeg: number;
  /** Earth–Sun distance (AU). */
  distanceAu: number;
  /** Equation of time (minutes). */
  equationOfTimeMin: number;
}

export interface LunarPosition {
  eclipticLongitudeDeg: number;
  eclipticLatitudeDeg: number;
  /** Earth–Moon distance (km). */
  distanceKm: number;
  rightAscensionDeg: number;
  declinationDeg: number;
  /** Unit vector, mean equator/equinox of date. */
  direction: Vector3;
}

export interface LunarOrientation {
  /** IAU 2000 model pole right ascension (deg, of date). */
  poleRaDeg: number;
  /** IAU 2000 model pole declination (deg, of date). */
  poleDecDeg: number;
  /** IAU prime meridian angle W (deg). */
  primeMeridianDeg: number;
  /** Rotates a moon-fixed vector into the inertial frame. */
  bodyToInertial: Matrix3;
  /** Rotates an inertial vector into the moon-fixed (selenographic) frame. */
  inertialToBody: Matrix3;
}

export interface EarthState {
  /** Subsolar latitude in the Earth-fixed frame (deg). */
  subsolarLatDeg: number;
  /** Subsolar longitude in the Earth-fixed frame (deg, east positive). */
  subsolarLonDeg: number;
  /** Sublunar latitude: where the Moon stands at the zenith (deg). */
  sublunarLatDeg: number;
  /** Sublunar longitude: where the Moon stands at the zenith (deg, east +). */
  sublunarLonDeg: number;
  gmstDeg: number;
  greenwichHourAngleDeg: number;
  /**
   * Illuminated fraction of the terrestrial disc as seen from the Moon (0..1),
   * i.e. the Earth's "phase" from the Moon's point of view.
   */
  illuminatedFraction: number;
}

export interface MoonState {
  position: LunarPosition;
  orientation: LunarOrientation;
  /** Subsolar latitude in the selenographic frame (deg). */
  subsolarLatDeg: number;
  /** Subsolar longitude in the selenographic frame (deg, east positive). */
  subsolarLonDeg: number;
  /** Sub-Earth latitude: where the Earth stands at the zenith (deg). */
  subEarthLatDeg: number;
  /** Sub-Earth longitude: where the Earth stands at the zenith (deg, east +). */
  subEarthLonDeg: number;
  /** Sun–Moon–Earth phase angle (deg), 0 = full moon. */
  phaseAngleDeg: number;
  /**
   * Phase age: the Moon's elongation east of the Sun (deg, 0..360).
   * 0 = new moon, 90 = first quarter, 180 = full moon, 270 = last quarter.
   */
  phaseAgeDeg: number;
  /** Illuminated fraction of the lunar disc, 0..1. */
  illuminatedFraction: number;
}

export interface AstronomicalState {
  date: Date;
  julianDate: number;
  /** Julian centuries since J2000.0. */
  julianCenturies: number;
  solar: SolarPosition;
  earth: EarthState;
  moon: MoonState;
}
