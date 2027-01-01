import {
  analyzeGpx,
  embeddedPaths,
  parseGpx,
  identifySource,
  reviewMetadata,
  type ParseResult,
  type Position,
  type WarningCode,
  type ErrorCode,
} from "@ridelink/gpx-core";

export type XY = { x: number; y: number };
export type Line = { kind: "track" | "route" | "embedded"; points: XY[] };

const errors: Record<ErrorCode, string> = {
  INVALID_XML: "Invalid GPX. Choose a well-formed UTF-8 XML file.",
  PROHIBITED_XML:
    "This file contains prohibited XML declarations. Choose a different export.",
  UNSUPPORTED_FORMAT:
    "Unsupported format. Choose GPX 1.0 or 1.1 with its matching namespace.",
  INVALID_STRUCTURE:
    "Invalid GPX structure. Check the placement of points and metadata.",
  INVALID_COORDINATE:
    "Invalid position. Check the latitude and longitude of each point.",
  INVALID_ELEVATION: "Invalid elevation. Check for non-numeric values.",
  LIMIT_EXCEEDED:
    "This file exceeds a local processing limit. Choose a smaller or less complex export.",
};
export const warningLabels: Record<WarningCode, string> = {
  MISSING_CREATOR: "Missing metadata · No creator was supplied.",
  METADATA_OMITTED: "Preview metadata · Some file details are not displayed.",
  EXTENSION_OMITTED:
    "Unsupported content · The preview may be incomplete. Some navigation details could not be verified.",
  INCOMPLETE_EMBEDDED:
    "Incomplete geometry · Some route detail is missing or limited to one point. Straight lines only estimate the distance between instructions.",
  MISSING_GEOMETRY: "Missing geometry · No track or route points were found.",
  INSUFFICIENT_GEOMETRY:
    "Limited geometry · A track has no segments or a path has fewer than two points.",
};

// Local equirectangular view. Unwrap each path independently, using the
// shortest longitude step even when the whole document spans over 180°.
export function preparePreview(bytes: Uint8Array) {
  const result = parseGpx(bytes);
  if (!result.ok) {
    const { code, location, message } = result.error;
    return {
      error: [
        errors[code],
        code === "LIMIT_EXCEEDED" ? message : "",
        location === "/" ? "" : location,
      ]
        .filter(Boolean)
        .join(" "),
    } as const;
  }
  return {
    preview: projectDocument(result),
    review: reviewMetadata(result.document, result.warnings),
    source: identifySource(result.document.creator),
  } as const;
}
export function projectDocument(result: Extract<ParseResult, { ok: true }>) {
  const { document: doc, warnings } = result;
  const {
    bounds,
    counts,
    elevation,
    trackDistanceM,
    embeddedDistanceM,
    routeEstimateM,
  } = analyzeGpx(doc);
  const groups = new Map<WarningCode, number>();
  for (const { code } of warnings)
    groups.set(code, (groups.get(code) ?? 0) + 1);
  const lines: Line[] = [];
  const markers: XY[] = [];
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  if (bounds) {
    const west = bounds.west;
    const factor = Math.max(
      1e-6,
      Math.cos(((bounds.north + bounds.south) * Math.PI) / 360),
    );
    function project(p: Position, previous?: number) {
      let lon = p.lon === 180 ? -180 : p.lon;
      if (previous === undefined) {
        if (lon < west) lon += 360;
      } else lon += 360 * Math.round((previous - lon) / 360);
      const x = lon * factor,
        y = -p.lat;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      return { xy: { x, y }, lon };
    }
    function add(kind: Line["kind"], points: Position[]) {
      if (!points.length) return;
      let previous: number | undefined;
      lines.push({
        kind,
        points: points.map((p) => {
          const { xy, lon } = project(p, previous);
          previous = lon;
          return xy;
        }),
      });
    }
    for (const track of doc.tracks)
      for (const segment of track.segments) add("track", segment.points);
    for (const route of doc.routes) {
      const paths = embeddedPaths(route);
      if (paths.some((path) => path.points.length)) {
        for (const path of paths) add("embedded", path.points);
      } else add("route", route.points);
    }
    for (const point of doc.waypoints) markers.push(project(point).xy);
  }
  return {
    version: doc.version,
    counts,
    elevation,
    trackDistanceM,
    embeddedDistanceM,
    routeEstimateM,
    warnings: Array.from(groups),
    geometry: bounds ? { lines, markers, left, right, top, bottom } : null,
  } as const;
}
export type Reply = ReturnType<typeof preparePreview>;
export type Preview = NonNullable<Reply["preview"]>;
export type Geometry = NonNullable<Preview["geometry"]>;
export function distance(m: number, miles: boolean) {
  return (m / (miles ? 1609.344 : 1000)).toFixed(2) + (miles ? " mi" : " km");
}
export function height(m: number, miles: boolean) {
  return miles ? Math.round(m / 0.3048) + " ft" : Math.round(m) + " m";
}
