import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import {
  analyzeGpx,
  parseGpx,
  sharingCopy,
  identifySource,
  garminV3,
  embeddedPaths,
} from "./index";
const fixture = (name: string) =>
  readFileSync(
    new URL(`../../../fixtures/gpx/${name}.gpx`, import.meta.url),
    "utf8",
  );
const turn = fixture("rever-turn");
function read(input: string | Uint8Array) {
  const r = parseGpx(input);
  if (!r.ok) throw Error(r.error.code);
  return r.document;
}
it("measures the synthetic path independently from standard instructions", () => {
  const doc = read(turn);
  const stats = analyzeGpx(doc);
  expect(identifySource(doc.creator)).toBe("REVER");
  expect(identifySource(doc.creator + " ")).toBe("unknown");
  expect(identifySource(read(fixture("calimoto-style")).creator)).toBe(
    "Calimoto",
  );
  expect(stats.counts).toMatchObject({
    tracks: 0,
    routePoints: 2,
    waypoints: 2,
    points: 4,
    embeddedPoints: 4,
  });
  expect(stats.embeddedDistanceM).toBeCloseTo(143920, -1);
  expect(stats.routeEstimateM).toBeCloseTo(13220, -1);
  for (const name of ["calimoto-style", "rever-static"])
    expect(analyzeGpx(read(fixture(name))).trackDistanceM).toBe(
      stats.embeddedDistanceM,
    );
  expect(doc.routes[0]?.points[0]?.embedded).toEqual([
    {
      namespace: garminV3,
      points: read(fixture("rever-static")).tracks[0]?.segments[0]?.points,
    },
  ]);
});
it.each(["garmin-mixed", "rever-turn", "garmin-empty"])(
  "preserves path membership, duplicates and provenance through cleaning %s",
  (name) => {
    const doc = read(fixture(name));
    const copy = sharingCopy(doc, "A & B");
    if (!copy) throw Error();
    const clean = read(copy);
    expect(clean.routes.map((r) => r.points)).toEqual(
      doc.routes.map((r) => r.points),
    );
    expect(analyzeGpx(clean)).toEqual(analyzeGpx(doc));
    if (name === "garmin-mixed") {
      expect(
        doc.routes.map((r) =>
          r.points.map((p) => p.embedded?.map((g) => g.points.length)),
        ),
      ).toEqual([[[3, 2], [2]], [[2]]]);
      expect(analyzeGpx(doc).embeddedDistanceM).toBeCloseTo(
        65350 + 3 * 111195.08,
        0,
      );
    }
  },
);
it.each(["91", "NaN", "Infinity", "1e1", ""])(
  "rejects invalid rpt latitude %s",
  (value) => {
    expect(
      parseGpx(fixture("garmin-invalid").replace("91", value)),
    ).toMatchObject({ ok: false, error: { code: "INVALID_COORDINATE" } });
  },
);
it("refuses spoofed, nested or unknown payloads and breaks paths across gaps", () => {
  for (const xml of [
    turn.replace(garminV3, "urn:other"),
    turn.replace("<a:rpt", '<a:rpt xmlns:a="urn:other"'),
    turn.replace(
      "/></a:RoutePointExtension>",
      "/><a:Subclass>private</a:Subclass></a:RoutePointExtension>",
    ),
    fixture("garmin-unsupported"),
    turn.replace("<a:rpt ", '<a:rpt a:private="data" '),
  ]) {
    const r = parseGpx(xml);
    if (!r.ok) throw Error();
    expect(r.warnings.map((w) => w.code)).toContain("EXTENSION_OMITTED");
    expect(sharingCopy(r.document, "Ride")).toBeNull();
  }
  expect(
    read(turn.replace(garminV3, "urn:other")).routes.flatMap(embeddedPaths),
  ).toEqual([]);
});
function dense(count: number) {
  return turn.replace(
    /<a:rpt .*?<\/a:RoutePointExtension>/,
    Array.from(
      { length: count },
      (_, i) => `<a:rpt lat="0" lon="${(i / 100000).toFixed(5)}"/>`,
    ).join("") + "</a:RoutePointExtension>",
  );
}
it("shares the standard point budget with embedded geometry", () => {
  const doc = read(dense(8155));
  expect(analyzeGpx(doc).counts.embeddedPoints).toBe(8155);
  expect(sharingCopy(doc, "Long ride") !== null).toBe(true);
  expect(analyzeGpx(read(dense(19996))).counts.embeddedPoints).toBe(19996);
  expect(parseGpx(dense(19997))).toMatchObject({
    ok: false,
    error: { code: "LIMIT_EXCEEDED" },
  });
  for (const limits of [
    { points: 7 },
    { depth: 5 },
    { elements: 10 },
    { attributes: 18 },
    { bytes: turn.length - 1 },
  ])
    expect(parseGpx(turn, limits)).toMatchObject({
      ok: false,
      error: { code: "LIMIT_EXCEEDED" },
    });
});
it("rejects hidden nested samples and requires unqualified longitude", () => {
  expect(
    parseGpx(
      turn.replace("/><a:rpt", '><a:rpt lat="3" lon="2"/></a:rpt><a:rpt'),
    ),
  ).toMatchObject({ ok: false, error: { code: "INVALID_STRUCTURE" } });
  expect(
    parseGpx(turn.replace('<a:rpt lat="0" lon=', '<a:rpt lat="0" a:lon=')),
  ).toMatchObject({ ok: false, error: { code: "INVALID_COORDINATE" } });
});
