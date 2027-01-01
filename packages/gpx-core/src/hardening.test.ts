import { expect, it } from "vitest";
import { parseGpx, defaultLimits } from "./index";

const wrap = (body: string) =>
  `<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Synthetic">${body}</gpx>`;
const point = '<trkpt lat="1" lon="1"/>';
const path = (middle: string) =>
  wrap(`<trk><trkseg>${point}${middle}<trkpt lat="2" lon="2"/></trkseg></trk>`);

it("handles one BOM consistently and rejects doubled BOMs", () => {
  const xml = wrap("");
  for (const prefix of ["", "\ufeff", "\ufeff\ufeff"]) {
    const input = prefix + xml;
    const result = parseGpx(input);
    expect(result.ok).toBe(prefix.length < 2);
    expect(parseGpx(new TextEncoder().encode(input))).toEqual(result);
  }
});
it.each([
  '<wpt lat="&#160;1" lon="1"/>',
  '<wpt lat="1" lon="2"><ele>1&#xfeff;</ele></wpt>',
])("requires XML whitespace around decimals %#", (body) => {
  expect(parseGpx(wrap(body)).ok).toBe(false);
  expect(parseGpx(wrap('<wpt lat="&#9;1 " lon="2"/>')).ok).toBe(true);
});
it.each([
  '<trkpt xmlns="" lat="1" lon="2"/>',
  '<other:trkpt xmlns:other="urn:test"/>',
  "<unknown>" + point + "</unknown>",
])("refuses to connect across hidden track points %#", (middle) => {
  expect(parseGpx(path(middle))).toMatchObject({
    ok: false,
    error: { code: "INVALID_STRUCTURE" },
  });
});
it("refuses to skip a route point after namespace rebinding", () => {
  expect(parseGpx(wrap('<rte><rtept xmlns="urn:test"/></rte>'))).toMatchObject({
    ok: false,
    error: { code: "INVALID_STRUCTURE" },
  });
});
it("keeps extension payload opaque even inside a path", () => {
  const result = parseGpx(
    path(
      '<extensions><v:x xmlns:v="urn:test">' + point + "</v:x></extensions>",
    ),
  );
  expect(result).toMatchObject({
    ok: true,
    warnings: [{ code: "EXTENSION_OMITTED" }],
  });
  if (result.ok)
    expect(result.document.tracks[0]?.segments[0]?.points).toHaveLength(2);
});
it("caps warnings at exactly the configured limit", () => {
  const xml = (count: number) => path("<x/>".repeat(count));
  const result = parseGpx(xml(defaultLimits.warnings));
  if (!result.ok) throw Error(result.error.code);
  expect(result.warnings).toHaveLength(defaultLimits.warnings);
  expect(parseGpx(xml(defaultLimits.warnings + 1))).toMatchObject({
    ok: false,
    error: { code: "LIMIT_EXCEEDED", message: "Exceeded the warnings limit." },
  });
});
it.each([
  '<!DOCTYPE gpx SYSTEM "urn:test">',
  '<!DOCTYPE gpx [<!ENTITY a "test">]>',
  '<!DOCTYPE gpx [<!ENTITY % a "test">]>',
])("blocks declarations before normalization %#", (prefix) => {
  expect(parseGpx(prefix + wrap(""))).toMatchObject({
    ok: false,
    error: { code: "PROHIBITED_XML" },
  });
});
it.each([
  "&#xD800;",
  "&#x110000;",
  "&undeclared;",
  "<x:a/>",
  '<x xmlns:a="urn:x" xmlns:b="urn:x" a:n="1" b:n="2"/>',
])("rejects malformed references and namespace bindings %#", (body) => {
  expect(parseGpx(wrap(body))).toMatchObject({
    ok: false,
    error: { code: "INVALID_XML" },
  });
});
