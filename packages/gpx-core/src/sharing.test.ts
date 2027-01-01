import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  identifySource,
  sharingCopy,
  parseGpx,
  reviewMetadata,
  analyzeGpx,
} from "./index";
const signature = "calimoto gpx export (https://calimoto.com)";
const raw = `<gpx creator="${signature}" version="1.1" xmlns="http://www.topografix.com/GPX/1/1" xmlns:x="urn:test">
<metadata><name>private</name><author><name>private</name></author><link href="https://example.invalid"/><time>2020-01-01T10:00:00-04:00</time></metadata>
<wpt lat="1" lon="1"><name>A &amp; B</name><sym>Flag</sym><type>Stop</type></wpt>
<rte><name>private</name><rtept lat="0" lon="0"><name>Turn</name><desc>private</desc></rtept></rte>
<trk><name>private</name><trkseg><trkpt lat="0.00000001" lon="2"><ele>12</ele><time>private</time><extensions><x:label>private</x:label></extensions></trkpt></trkseg></trk>
</gpx>`;
const supported = raw.replace(
  "<extensions><x:label>private</x:label></extensions>",
  "",
);
function parse(xml: string | Uint8Array) {
  const r = parseGpx(xml);
  if (!r.ok) throw Error(r.error.code);
  return r;
}
it("matches only the observed creator, preserving self-reported text", () => {
  expect(identifySource(parse(raw).document.creator)).toBe("Calimoto");
  for (const creator of [undefined, "", signature + " ", "calimoto", "Other"])
    expect(identifySource(creator)).toBe("unknown");
  expect(parse(raw.replace(signature, " Other ")).document.creator).toBe(
    " Other ",
  );
});
it("escapes public labels, keeps stop fields and strips private metadata", () => {
  const { document, warnings } = parse(raw);
  const review = reviewMetadata(document, warnings).join(" ");
  for (const item of [
    "link",
    "extensions",
    "timing",
    "remain visible",
    "notes",
  ])
    expect(review).toContain(item);
  const name = 'Weekend & <test> "ride"';
  expect(sharingCopy(document, name)).toBeNull();
  const copy = sharingCopy(parse(supported).document, name);
  if (!copy) throw Error();
  const xml = new TextDecoder().decode(copy);
  expect(xml).not.toMatch(
    /private|calimoto|example.invalid|time>|author|extensions|2020-01-01/,
  );
  expect(xml).toContain("Weekend &amp; &lt;test&gt;");
  const clean = parse(copy).document;
  expect(clean.creator).toBe("RideLink");
  expect(clean.metadata.name).toBe(name);
  expect(clean.routes[0]?.points[0]?.name).toBe("Turn");
  expect(clean.tracks[0]?.name).toBe(name);
  expect(clean.waypoints).toEqual(document.waypoints);
  expect(analyzeGpx(clean)).toEqual(analyzeGpx(document));
});
it.each([
  "mixed",
  "disconnected",
  "duplicate",
  "eight",
  "dateline",
  "legacy",
  "return",
])("round-trips %s without mutating bytes", (name) => {
  const bytes = readFileSync(
    new URL(`../../../fixtures/gpx/${name}.gpx`, import.meta.url),
  );
  const original = Buffer.from(bytes);
  if (name === "legacy")
    expect(sharingCopy(parse(bytes).document, "Ride")).toBeNull();
  const { document } = parse(
    name === "legacy" ? bytes.toString().replace("<x:flag/>", "") : bytes,
  );
  const copy = sharingCopy(document, "Ride");
  if (!copy) throw Error();
  expect(analyzeGpx(parse(copy).document)).toEqual(analyzeGpx(document));
  expect(bytes.equals(original)).toBe(true);
});
it("refuses an unrepresentable +180 longitude without altering the original", () => {
  expect(
    sharingCopy(
      parse(supported.replace('lon="1"', 'lon="180"')).document,
      "Ride",
    ),
  ).toBeNull();
});
