import { readFileSync } from "node:fs";
import { it, expect, describe } from "vitest";
import {
  parseGpx,
  analyzeGpx,
  trackDistanceM,
  routeEstimateM,
  bounds,
  endpoints,
  distanceM,
  defaultLimits,
  type Limits,
} from "./index";

function fixture(name: string) {
  return readFileSync(
    new URL(`../../../fixtures/gpx/${name}.gpx`, import.meta.url),
  );
}
function parsed(name: string) {
  const result = parseGpx(fixture(name));
  if (!result.ok) throw new Error(result.error.code);
  return result;
}
function wrap(body: string) {
  return `<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Synthetic">${body}</gpx>`;
}
function failure(input: string | Uint8Array, options?: Partial<Limits>) {
  const result = parseGpx(input, options);
  if (result.ok) throw new Error("Expected rejection");
  expect(result.error.severity).toBe("error");
  expect(result.error.location).toBeTruthy();
  return result.error.code;
}
describe("GPX normalization", () => {
  it.each(["minimal10", "minimal11"])("keeps empty documents %s", (name) => {
    const result = parsed(name);
    expect(result.document.version).toBe(name === "minimal10" ? "1.0" : "1.1");
    expect(result.warnings[0]?.code).toBe("MISSING_GEOMETRY");
    expect(analyzeGpx(result.document)).toMatchObject({
      bounds: null,
      elevation: null,
      trackDistanceM: 0,
      routeEstimateM: 0,
    });
  });
  it("maps legacy header and reports omitted fields", () => {
    const result = parsed("legacy");
    expect(result.document.metadata).toEqual({
      name: "Test",
      author: "Example",
      time: "2001-01-01T00:00:00Z",
    });
    expect(result.warnings.map((w) => w.code)).toEqual([
      "METADATA_OMITTED",
      "INSUFFICIENT_GEOMETRY",
      "EXTENSION_OMITTED",
    ]);
  });
  it("uses namespace URIs, including prefixed names", () => {
    expect(parsed("prefix").document.waypoints).toEqual([
      { lat: 90, lon: -180 },
    ]);
  });
  it("retains distinct geometry and sparse elevations without mutating bytes", () => {
    const bytes = fixture("mixed");
    const original = Uint8Array.from(bytes);
    const result = parsed("mixed");
    expect(parseGpx(bytes)).toEqual(result);
    expect(parseGpx(bytes.toString())).toEqual(result);
    expect(Uint8Array.from(bytes)).toEqual(original);
    expect(result.warnings).toEqual([]);
    const doc = result.document;
    expect(doc.metadata).toEqual({
      name: "A & B",
      description: "Test",
      author: "Example",
      keywords: "test",
    });
    expect(doc.waypoints[0]).toMatchObject({ name: "Marker", symbol: "Flag" });
    expect(doc.routes[0]).toMatchObject({ name: "Plan", number: "2" });
    expect(doc.tracks[0]?.segments[0]?.points[0]?.time).toBe(
      "2001-01-01T00:00:00Z",
    );
    expect(analyzeGpx(doc)).toMatchObject({
      counts: {
        tracks: 1,
        routes: 1,
        segments: 1,
        points: 6,
        trackPoints: 3,
        routePoints: 2,
        waypoints: 1,
      },
      elevation: { minM: -2.5, maxM: 100, samples: 2 },
    });
  });
  it("does not promote nested extension geometry", () => {
    const { document, warnings } = parsed("extensions");
    expect(document.extensions).toMatchObject([
      { namespace: "urn:example", name: "device" },
    ]);
    expect(document.waypoints).toEqual([]);
    expect(warnings[0]).toMatchObject({
      severity: "warning",
      code: "EXTENSION_OMITTED",
    });
  });
  it("isolates foreign namespaces and warns about attributes", () => {
    const result = parseGpx(
      wrap('<wpt xmlns="urn:other"/><wpt lat="-90" lon="180" vendor="x"/>'),
    );
    expect(result).toMatchObject({
      ok: true,
      document: { waypoints: [{ lat: -90, lon: 180 }] },
      warnings: [
        { code: "EXTENSION_OMITTED" },
        { code: "METADATA_OMITTED" },
        { code: "MISSING_GEOMETRY" },
      ],
    });
  });
});
describe("rejection and limits", () => {
  it.each([
    ["invalid", "INVALID_COORDINATE"],
    ["malformed", "INVALID_XML"],
    ["doctype", "PROHIBITED_XML"],
    ["deep", "LIMIT_EXCEEDED"],
  ])("%s", (name, code) => expect(failure(fixture(name))).toBe(code));
  it.each([
    "",
    "NaN",
    "Infinity",
    "-91",
    "90.01",
    "12abc",
    "0x10",
    "1e2",
    "1 2",
    "-",
  ])("rejects latitude %s", (lat) => {
    expect(failure(wrap(`<wpt lat="${lat}" lon="0"/>`))).toBe(
      "INVALID_COORDINATE",
    );
  });
  it.each([
    "",
    "<",
    "<broken>",
    wrap("") + wrap(""),
    wrap("&unknown;"),
    wrap("<u:name/>"),
    wrap('<wpt lat="1" lat="1"/>'),
    wrap("&#0;"),
  ])("rejects malformed XML %#", (input) =>
    expect(failure(input)).toBe("INVALID_XML"),
  );
  it("rejects invalid bytes, declarations and invalid numeric fields", () => {
    expect(failure(new Uint8Array([255]))).toBe("INVALID_XML");
    expect(failure('<!ENTITY test "text">' + wrap(""))).toBe("PROHIBITED_XML");
    expect(failure(wrap('<wpt lon="0"/>'))).toBe("INVALID_COORDINATE");
    expect(failure(wrap('<wpt lat="0" lon="0"><ele>NaN</ele></wpt>'))).toBe(
      "INVALID_ELEVATION",
    );
    expect(failure(wrap("<trkpt/>"))).toBe("INVALID_STRUCTURE");
    expect(failure(wrap("<metadata/><metadata/>"))).toBe("INVALID_STRUCTURE");
  });
  it.each([
    "<gpx/>",
    wrap("").replace("1.1", "1.0"),
    wrap("").replace('version="1.1"', 'version="2.0"'),
    "<other/>",
  ])("rejects unsupported root %#", (input) =>
    expect(failure(input)).toBe("UNSUPPORTED_FORMAT"),
  );
  it("does not leak input into errors", () => {
    expect(JSON.stringify(parseGpx(wrap("<privateName></bad>")))).not.toContain(
      "privateName",
    );
  });
  it.each([
    { bytes: 10 },
    { depth: 2 },
    { points: 1 },
    { elements: 4 },
    { attributesPerElement: 2 },
  ])("bounds work %#", (options) => {
    expect(failure(fixture("track"), options)).toBe("LIMIT_EXCEEDED");
  });
  it("checks UTF-8 bytes, warning budgets and limit configuration", () => {
    const input = wrap("é");
    expect(failure(input, { bytes: input.length })).toBe("LIMIT_EXCEEDED");
    expect(failure(wrap("<unknown/>"), { warnings: 1 })).toBe("LIMIT_EXCEEDED");
    expect(() => parseGpx("", { depth: Infinity })).toThrow(RangeError);
    expect(failure(" ".repeat(defaultLimits.bytes + 1))).toBe("LIMIT_EXCEEDED");
  });
  it("handles long paths up to the configured point ceiling", () => {
    const line = (n: number) =>
      wrap(
        "<trk><trkseg>" +
          '<trkpt lat="0" lon="0"/>'.repeat(n) +
          "</trkseg></trk>",
      );
    expect(parseGpx(line(defaultLimits.points)).ok).toBe(true);
    expect(failure(line(defaultLimits.points + 1))).toBe("LIMIT_EXCEEDED");
  });
});
describe("geometry", () => {
  it("never bridges segments or tracks", () => {
    const doc = parsed("disconnected").document;
    const result = analyzeGpx(doc);
    expect(result.counts).toMatchObject({
      tracks: 2,
      segments: 4,
      trackPoints: 5,
    });
    expect(result.trackDistanceM).toBeCloseTo(222390.16, 1);
    expect(result.tracks[1]?.segments).toEqual([
      { start: null, end: null },
      { start: { lat: 1, lon: 120 }, end: { lat: 1, lon: 120 } },
    ]);
    expect(result.elevation).toBeNull();
  });
  it.each([
    ["circle", [0, 1, 1, 0]],
    ["eight", [0, 1, 1, 0, -1, -1, 0]],
    ["return", [0, 1, 1, 1, 0]],
  ] as const)("keeps ordered %s points", (name, x) => {
    const route = parsed(name).document.routes[0]!;
    expect(route.points.map((p) => p.lon)).toEqual(x);
    const { start, end } = endpoints(route.points);
    expect(start).toEqual(end);
    expect(routeEstimateM(route)).toBeGreaterThan(300000);
  });
  it("keeps repeats and separates estimates from track lengths", () => {
    const track = parsed("duplicate").document.tracks[0]!;
    expect(track.segments[0]?.points).toHaveLength(3);
    expect(trackDistanceM(track)).toBeCloseTo(111195.08, 1);
    expect(analyzeGpx(parsed("track").document).routeEstimateM).toBe(0);
    const route = analyzeGpx(parsed("route").document);
    expect(route.trackDistanceM).toBe(0);
    expect(route.routeEstimateM).toBeCloseTo(111195.08, 1);
    expect(analyzeGpx(parsed("waypoint").document).counts.points).toBe(1);
  });
  it("uses a short arc across the date line and handles antipodes", () => {
    const result = analyzeGpx(parsed("dateline").document);
    expect(result.bounds).toEqual({
      west: 179,
      east: -179,
      north: 0,
      south: 0,
      crossesAntimeridian: true,
    });
    expect(result.trackDistanceM).toBeCloseTo(222390.16, 1);
    expect(distanceM({ lat: 0, lon: 0 }, { lat: 0, lon: 180 })).toBeCloseTo(
      20015114.44,
      1,
    );
    expect(bounds([{ lat: 1, lon: 2 }])).toEqual({
      north: 1,
      south: 1,
      west: 2,
      east: 2,
      crossesAntimeridian: false,
    });
  });
});

it("rejects decimals that round into range or underflow to zero", () => {
  for (const lat of [
    "90.00000000000000001",
    "-090.00000000000000001",
    "0." + "0".repeat(400) + "1",
  ]) {
    expect(failure(wrap(`<wpt lat="${lat}" lon="0"/>`))).toBe(
      "INVALID_COORDINATE",
    );
  }
});
it("rejects invalid strings and bounds namespace expansion", () => {
  expect(failure(wrap("\uD800"))).toBe("INVALID_XML");
  expect(failure(wrap('<x:a xmlns:x="' + "a".repeat(1025) + '"/>'))).toBe(
    "LIMIT_EXCEEDED",
  );
});

it("counts attributes across elements, even in omitted subtrees", () => {
  expect(
    failure(wrap('<extensions><x a="a"/><x b="b"/></extensions>'), {
      attributes: 4,
    }),
  ).toBe("LIMIT_EXCEEDED");
});
it("accepts UTF-8 XML declarations and decodes text without interpreting markup", () => {
  const input =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    wrap("<metadata><name>Trail &#38; <![CDATA[<test>]]></name></metadata>");
  expect(parseGpx(input)).toMatchObject({
    ok: true,
    document: { metadata: { name: "Trail & <test>" } },
  });
  expect(failure(input.replace("UTF-8", "utf-16"))).toBe("UNSUPPORTED_FORMAT");
});
