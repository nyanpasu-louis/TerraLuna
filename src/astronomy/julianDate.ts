/**
 * Julian Date helpers.
 *
 * Convention: a JavaScript `Date` is an absolute UTC instant. The Julian Date
 * produced here is therefore a UT-based JD. Dynamical Time (TT) differs from
 * UT by a slowly varying amount (~69 s in the 2020s); that offset is ignored
 * in phase 1 and documented as a known approximation (it moves the subsolar
 * point by less than 0.0003 degrees).
 */

/** Julian Date of 1970-01-01T00:00:00Z. */
export const UNIX_EPOCH_JD = 2440587.5;

/** Julian Date of the J2000.0 epoch (2000-01-01T12:00:00Z). */
export const J2000_JD = 2451545.0;

const MS_PER_DAY = 86_400_000;
const DAYS_PER_CENTURY = 36_525;

export function dateToJulianDate(date: Date): number {
  return UNIX_EPOCH_JD + date.getTime() / MS_PER_DAY;
}

export function julianDateToDate(jd: number): Date {
  return new Date((jd - UNIX_EPOCH_JD) * MS_PER_DAY);
}

export function daysSinceJ2000(jd: number): number {
  return jd - J2000_JD;
}

/** Julian centuries since J2000.0. */
export function julianCenturies(jd: number): number {
  return (jd - J2000_JD) / DAYS_PER_CENTURY;
}
