import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { computeState } from "../src/model";
import { instant, wall, dayBounds, type Clock } from "../src/clock";
import { normalize180 } from "../src/astronomy/coordinateTransform";
const astro = createRequire(import.meta.url)(
  "astronomy-engine",
) as typeof import("astronomy-engine");
const peak = [0, 0, 0, 0];
for (let year = 2000; year <= 2035; year++)
  for (let month = 0; month < 12; month++) {
    const date = new Date(Date.UTC(year, month, 15, 12)),
      s = computeState({ mode: "time", t: +date });
    const moon = astro.EclipticGeoMoon(date);
    const delta = [
      Math.abs(
        normalize180(
          s.solar.apparentLongitudeDeg - astro.SunPosition(date).elon,
        ),
      ),
      Math.abs(normalize180(s.moon.position.eclipticLongitudeDeg - moon.lon)),
      Math.abs(s.moon.position.eclipticLatitudeDeg - moon.lat),
      Math.abs(
        s.moon.illuminatedFraction -
          astro.Illumination(astro.Body.Moon, date).phase_fraction,
      ),
    ];
    delta.forEach((v, i) => (peak[i] = Math.max(v, peak[i])));
  }
console.log(
  "432 independent comparisons; maximum deviations (solar longitude °, lunar longitude °, lunar latitude °, phase fraction):",
  peak,
);
peak.forEach((v, i) => assert.ok(v < [0.03, 0.55, 0.3, 0.01][i]));
for (const ref of [-175, 0, 120])
  for (const lambda of [0, 90, 180, 270])
    for (const u of [0, 90, 180, 270]) {
      const s = computeState({ mode: "noon", ref, lambda, u, node: 72 });
      assert.ok(
        Math.abs(
          normalize180(s.earth.gmstDeg + ref - s.solar.rightAscensionDeg),
        ) < 1e-8,
      );
      assert.ok(
        Math.abs(s.moon.subEarthLonDeg) + Math.abs(s.moon.subEarthLatDeg) <
          1e-7,
      );
      assert.ok(
        Math.abs(
          s.moon.position.eclipticLatitudeDeg -
            5.145 * Math.sin((u * Math.PI) / 180),
        ) < 1e-7,
      );
      assert.ok(
        Math.abs(
          s.solar.declinationDeg - 23.44 * Math.sin((lambda * Math.PI) / 180),
        ) < 1e-7,
      );
    }
const c: Clock = { reference: "civil", zone: "America/New_York", lon: 0 };
for (const date of ["2024-03-10T02:30", "2024-11-03T01:30"])
  assert.throws(() => instant(date, c));
for (const [d, h] of [
  ["2024-03-10", 23],
  ["2024-11-03", 25],
] as const) {
  const [a, b] = dayBounds(instant(d + "T12:00", c), c, 1);
  assert.equal((b - a) / 3600000, h);
}
for (const reference of ["civil", "mean", "apparent"] as const) {
  const clock = { ...c, lon: 121, reference },
    v = "2025-01-01T00:10:00";
  assert.equal(wall(instant(v, clock), clock), v);
}
console.log(
  "Noon geometry, time references, DST gaps, folds and day lengths passed.",
);
