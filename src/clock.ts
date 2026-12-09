import { Temporal } from "@js-temporal/polyfill";
import { computeSolarPosition } from "./astronomy/solarPosition";
export type Clock = {
  zone: string;
  reference: "civil" | "mean" | "apparent";
  lon: number;
};
function offset(t: number, c: Clock) {
  const equation =
    c.reference === "apparent"
      ? computeSolarPosition(t / 86400000 + 2440587.5).equationOfTimeMin
      : 0;
  return Math.round((4 * c.lon + equation) * 60000);
}
export function wall(t: number, c: Clock) {
  if (c.reference !== "civil")
    return new Date(t + offset(t, c)).toISOString().slice(0, 19);
  return Temporal.Instant.fromEpochMilliseconds(t)
    .toZonedDateTimeISO(c.zone)
    .toPlainDateTime()
    .toString({ smallestUnit: "second" });
}
export function instant(value: string, c: Clock) {
  const local = Temporal.PlainDateTime.from(value);
  if (c.reference === "civil")
    return local.toZonedDateTime(c.zone, { disambiguation: "reject" })
      .epochMilliseconds;
  const base = local.toZonedDateTime("UTC").epochMilliseconds;
  let t = base;
  for (let n = 0; n < 4; n++) t = base - offset(t, c);
  return t;
}
export function dayBounds(t: number, c: Clock, days: number) {
  const date = Temporal.PlainDate.from(wall(t, c));
  const midnight = (d: typeof date) =>
    c.reference === "civil"
      ? d.toZonedDateTime(c.zone).epochMilliseconds
      : instant(d.toString() + "T00:00", c);
  return [midnight(date), midnight(date.add({ days }))];
}
