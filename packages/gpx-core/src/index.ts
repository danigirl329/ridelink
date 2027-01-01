// A selection hint only. This says nothing about the file contents.
export function hasGpxExtension(name: string) {
  return name.length > 4 && name.toLowerCase().endsWith(".gpx");
}

export * from "./model.ts";
export * from "./geometry.ts";
export { parseGpx, defaultLimits, type Limits } from "./parser.ts";

export * from "./sharing.ts";
