export interface Position {
  lat: number;
  lon: number;
}
export interface Named {
  name?: string;
  description?: string;
}
export interface Metadata extends Named {
  author?: string;
  time?: string;
  keywords?: string;
}
interface Feature extends Named {
  comment?: string;
  source?: string;
  type?: string;
}
export interface Point extends Position, Feature {
  elevationM?: number;
  time?: string;
  symbol?: string;
}
export interface Segment {
  points: Point[];
}
export interface Track extends Feature {
  number?: string;
  segments: Segment[];
}
export const garminV3 = "http://www.garmin.com/xmlschemas/GpxExtensions/v3";
export interface EmbeddedPath {
  namespace: typeof garminV3;
  points: Position[];
}
export interface RoutePoint extends Point {
  // Independent ordered groups anchored to this instruction, never a track.
  embedded?: EmbeddedPath[];
}
export interface Route extends Feature {
  number?: string;
  points: RoutePoint[];
}
export interface GpxDocument {
  version: "1.0" | "1.1";
  creator?: string;
  metadata: Metadata;
  tracks: Track[];
  routes: Route[];
  waypoints: Point[];
  extensions: { namespace: string; name: string; location: string }[];
}
export type ErrorCode =
  | "INVALID_XML"
  | "PROHIBITED_XML"
  | "UNSUPPORTED_FORMAT"
  | "LIMIT_EXCEEDED"
  | "INVALID_STRUCTURE"
  | "INVALID_COORDINATE"
  | "INVALID_ELEVATION";
export type WarningCode =
  | "METADATA_OMITTED"
  | "EXTENSION_OMITTED"
  | "INCOMPLETE_EMBEDDED"
  | "MISSING_GEOMETRY"
  | "INSUFFICIENT_GEOMETRY"
  | "MISSING_CREATOR";
export interface Issue {
  message: string;
  location: string;
}
export type Warning = Issue & { severity: "warning"; code: WarningCode };
export type Failure = Issue & { severity: "error"; code: ErrorCode };
export type ParseResult =
  | { ok: true; document: GpxDocument; warnings: Warning[] }
  | { ok: false; error: Failure };
