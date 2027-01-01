import type { GpxDocument, Point, Warning } from "./model";
import { garminV3, type RoutePoint, type Position } from "./model.ts";
import { parseGpx } from "./parser.ts";

const sources = new Map([
  ["REVER https://a.rever.co", "REVER"],
  ["calimoto gpx export (https://calimoto.com)", "Calimoto"],
]);
export function identifySource(creator?: string) {
  return sources.get(creator ?? "") ?? "unknown";
}

export function reviewMetadata(doc: GpxDocument, warnings: Warning[]) {
  const issues = new Set<string>();
  for (const warning of warnings) {
    if (warning.code === "METADATA_OMITTED") issues.add(warning.message);
    if (warning.code === "EXTENSION_OMITTED")
      issues.add(
        "Unsupported extensions may contain routing, stop or private information. Sharing is blocked.",
      );
  }
  if (doc.metadata.time) issues.add("Document timestamp.");
  function inspect(p: Point, labels: boolean) {
    if (p.time) issues.add("Point timestamps may describe timing or pauses.");
    if (p.comment || p.description || p.source)
      issues.add("Point notes, directions or source fields.");
    if (labels && (p.name || p.type || p.symbol))
      issues.add(
        "Waypoint and route point names, types and symbols will remain visible.",
      );
    if (!labels && (p.name || p.type || p.symbol))
      issues.add("Track point labels or symbols.");
  }
  for (const track of doc.tracks) {
    if (track.comment || track.description || track.type)
      issues.add("Track annotations.");
    for (const s of track.segments) for (const p of s.points) inspect(p, false);
  }
  for (const route of doc.routes) {
    if (route.comment || route.description || route.type)
      issues.add("Route annotations.");
    for (const p of route.points) inspect(p, true);
  }
  for (const p of doc.waypoints) inspect(p, true);
  return [...issues];
}

function text(tag: string, content?: string) {
  if (content === undefined) return "";
  return (
    "<" +
    tag +
    ">" +
    content
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll("\r", "&#13;") +
    "</" +
    tag +
    ">"
  );
}
// XSD decimal does not allow scientific notation.
function decimal(n: number) {
  const [base, exponent] = Math.abs(n).toString().split("e");
  if (!base || !exponent) return String(n);
  const digits = base.replace(".", "");
  const position = 1 + Number(exponent);
  return (
    (n < 0 ? "-" : "") +
    (position <= 0
      ? "0." + "0".repeat(-position) + digits
      : digits.padEnd(position, "0"))
  );
}
function attrs(p: Position) {
  return `lat="${decimal(p.lat)}" lon="${decimal(p.lon)}"`;
}
function point(tag: "wpt" | "rtept" | "trkpt", p: RoutePoint) {
  const ele =
    p.elevationM === undefined ? "" : text("ele", decimal(p.elevationM));
  const labels =
    tag === "trkpt"
      ? ""
      : text("name", p.name) + text("sym", p.symbol) + text("type", p.type);
  const embedded =
    tag === "rtept" && p.embedded?.length
      ? `<extensions xmlns:g="${garminV3}">${p.embedded.map((group) => `<g:RoutePointExtension>${group.points.map((pt) => `<g:rpt ${attrs(pt)}/>`).join("")}</g:RoutePointExtension>`).join("")}</extensions>`
      : "";
  return `<${tag} ${attrs(p)}>${ele}${labels}${embedded}</${tag}>`;
}
function navigation(doc: GpxDocument) {
  function sample(p: Point) {
    return [p.lat, p.lon, p.elevationM];
  }
  function stop(p: Point) {
    return [...sample(p), p.name, p.symbol, p.type];
  }
  return JSON.stringify([
    doc.waypoints.map(stop),
    doc.routes.map((r) =>
      r.points.map((p) => [
        stop(p),
        p.embedded?.map((path) => [
          path.namespace,
          path.points.map((q) => [q.lat, q.lon]),
        ]),
      ]),
    ),
    doc.tracks.map((t) => t.segments.map((s) => s.points.map(sample))),
  ]);
}

export function sharingCopy(doc: GpxDocument, name: string) {
  if (doc.extensions.length) return null;
  const label = text("name", name);
  const xml = [
    '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="RideLink"><metadata>',
    label,
    "</metadata>",
  ];
  for (const p of doc.waypoints) xml.push(point("wpt", p));
  for (const route of doc.routes) {
    xml.push("<rte>", label);
    for (const p of route.points) xml.push(point("rtept", p));
    xml.push("</rte>");
  }
  for (const track of doc.tracks) {
    xml.push("<trk>", label);
    for (const segment of track.segments) {
      xml.push("<trkseg>");
      for (const p of segment.points) xml.push(point("trkpt", p));
      xml.push("</trkseg>");
    }
    xml.push("</trk>");
  }
  xml.push("</gpx>");
  // GPX 1.1 excludes +180. Never change even equivalent coordinates silently.
  if (
    xml.some((s) => /<(?:wpt|trkpt|rtept|g:rpt) lat="[^"]+" lon="180"/.test(s))
  )
    return null;
  const bytes = new TextEncoder().encode(xml.join(""));
  const roundTrip = parseGpx(bytes);
  if (
    !roundTrip.ok ||
    roundTrip.document.extensions.length ||
    navigation(roundTrip.document) !== navigation(doc)
  )
    return null;
  return bytes;
}
