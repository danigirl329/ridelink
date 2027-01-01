import {
  garminV3,
  type RoutePoint,
  type Position,
  type EmbeddedPath,
} from "./model.ts";
import { SaxesParser } from "saxes";
import type {
  ErrorCode,
  Failure,
  GpxDocument,
  Track,
  Route,
  Metadata,
  ParseResult,
  Point,
  Warning,
  WarningCode,
} from "./model";

export const defaultLimits = Object.freeze({
  bytes: 4194304,
  depth: 32,
  elements: 60000,
  points: 20000,
  attributesPerElement: 32,
  attributes: 100000,
  warnings: 1000,
  namespaceLength: 1024,
});
export type Limits = Record<keyof typeof defaultLimits, number>;

class Rejection {
  readonly error: Failure;
  constructor(error: Failure) {
    this.error = error;
  }
}
function reject(code: ErrorCode, message: string, location = "/"): never {
  throw new Rejection({ code, message, location, severity: "error" });
}
function limit(property: keyof Limits, location = "/"): never {
  reject("LIMIT_EXCEEDED", `Exceeded the ${property} limit.`, location);
}

interface Element {
  name: string;
  namespace: string;
  location: string;
  attributes: Map<string, string>;
  children: Element[];
  text: string;
}
const pointNames = new Set(["trkpt", "rtept", "wpt"]);
const geometryNames = new Set([...pointNames, "trk", "rte", "trkseg", "gpx"]);

// Keep a bounded, ordered intermediate tree. Never pass parser exceptions to callers.
function readXml(input: string | Uint8Array, limits: Limits): Element {
  if (input.length > limits.bytes) limit("bytes");
  let xml: string;
  if (typeof input === "string") {
    if (new TextEncoder().encode(input).length > limits.bytes) limit("bytes");
    xml = input;
  } else {
    try {
      // Let the XML reader consume exactly one BOM for both input types.
      xml = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
        input,
      );
    } catch (error) {
      if (error instanceof TypeError)
        reject("INVALID_XML", "Expected UTF-8 data.");
      throw error;
    }
  }
  if (/[\uD800-\uDFFF]/u.test(xml))
    reject("INVALID_XML", "Invalid Unicode input.");
  if (/<!DOCTYPE|<!ENTITY/i.test(xml))
    reject("PROHIBITED_XML", "DTD and entity declarations are prohibited.");
  const parser = new SaxesParser({ xmlns: true });
  const stack: Element[] = [];
  let elements = 0,
    points = 0,
    totalAttributes = 0,
    attributes = 0;
  let root: Element | undefined;
  const where = () => `line ${parser.line}, column ${parser.column}`;
  parser.on("error", () => reject("INVALID_XML", "Malformed XML.", where()));
  parser.on("doctype", () =>
    reject("PROHIBITED_XML", "DTD is prohibited.", where()),
  );
  parser.on("xmldecl", ({ version, encoding }) => {
    if (version !== "1.0" || (encoding && encoding.toLowerCase() !== "utf-8"))
      reject("UNSUPPORTED_FORMAT", "Expected XML 1.0 and UTF-8.", where());
  });
  parser.on("opentagstart", () => {
    attributes = 0;
    if (++elements > limits.elements) limit("elements", where());
    if (stack.length >= limits.depth) limit("depth", where());
  });
  parser.on("attribute", ({ name, value }) => {
    // A single long namespace binding can be reused by many expanded names.
    if (
      (name === "xmlns" || name.startsWith("xmlns:")) &&
      value.length > limits.namespaceLength
    )
      limit("namespaceLength", where());
    if (++totalAttributes > limits.attributes) limit("attributes", where());
    if (++attributes > limits.attributesPerElement)
      limit("attributesPerElement", where());
  });
  parser.on("opentag", (tag) => {
    const location = where();
    if (
      (pointNames.has(tag.local) || tag.local === "rpt") &&
      ++points > limits.points
    )
      limit("points", location);
    const node: Element = {
      name: tag.local,
      namespace: tag.uri,
      location,
      attributes: new Map(),
      children: [],
      text: "",
    };
    for (const attr of Object.values(tag.attributes)) {
      if (attr.prefix !== "xmlns" && attr.name !== "xmlns")
        node.attributes.set(attr.name, attr.value);
    }
    const parent = stack.at(-1);
    if (parent) parent.children.push(node);
    else root = node;
    stack.push(node);
  });
  function append(text: string) {
    const node = stack.at(-1);
    if (node) node.text += text;
  }
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", () => {
    stack.pop();
  });
  parser.write(xml).close();
  return root ?? reject("INVALID_XML", "Expected an XML document.");
}

function decimal(raw: string | undefined, node: Element, maximum?: number) {
  // JavaScript trim also strips non-XML characters such as NBSP and BOM.
  const value =
    /^[ \t\r\n]*([^ \t\r\n]+)[ \t\r\n]*$/.exec(raw ?? "")?.[1] ?? "";
  const valid = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value);
  const number = valid ? Number(value) : NaN;
  // A decimal just past a pole can round back onto it in binary64.
  const dot = value.indexOf(".");
  const outside =
    maximum !== undefined &&
    (Math.abs(number) > maximum ||
      (dot >= 0 &&
        Math.abs(Number(value.slice(0, dot))) === maximum &&
        /[1-9]/.test(value.slice(dot + 1))));
  if (
    !Number.isFinite(number) ||
    (number === 0 && /[1-9]/.test(value)) ||
    outside
  ) {
    if (maximum === undefined)
      reject(
        "INVALID_ELEVATION",
        "Expected a finite decimal elevation.",
        node.location,
      );
    reject(
      "INVALID_COORDINATE",
      "Expected latitude and longitude in range.",
      node.location,
    );
  }
  return number;
}

function normalize(root: Element, limits: Limits): ParseResult {
  const version = root.attributes.get("version");
  if (
    root.name !== "gpx" ||
    (version !== "1.0" && version !== "1.1") ||
    root.namespace !==
      `http://www.topografix.com/GPX/${version.replace(".", "/")}`
  )
    reject(
      "UNSUPPORTED_FORMAT",
      "Expected GPX 1.0 or 1.1 with its matching namespace.",
      root.location,
    );
  const doc: GpxDocument = {
    version,
    metadata: {},
    tracks: [],
    routes: [],
    waypoints: [],
    extensions: [],
  };
  const warnings: Warning[] = [];
  function warn(node: Element, code: WarningCode, message: string) {
    if (warnings.length >= limits.warnings) limit("warnings", node.location);
    warnings.push({
      severity: "warning",
      code,
      message,
      location: node.location,
    });
  }
  function omitted(node: Element) {
    const detail = [
      "link",
      "url",
      "email",
      "copyright",
      "bounds",
      "speed",
      "course",
      "fix",
      "sat",
    ].includes(node.name)
      ? "Unsupported " + node.name + " field omitted."
      : "Unsupported metadata, text or attributes omitted.";
    warn(node, "METADATA_OMITTED", detail);
  }
  function extension(node: Element) {
    doc.extensions.push({
      location: node.location,
      namespace: node.namespace,
      name: node.name,
    });
    warn(
      node,
      "EXTENSION_OMITTED",
      "Only the extension name and namespace were retained.",
    );
  }
  function checkAttributes(node: Element, allowed: string[] = []) {
    if ([...node.attributes.keys()].some((key) => !allowed.includes(key)))
      omitted(node);
  }
  // Skipping a point between siblings would silently invent a connecting leg.
  // Explicit GPX extension containers are handled separately.
  function guardPath(parent: Element, child: Element) {
    const expected =
      parent.name === "trkseg"
        ? "trkpt"
        : parent.name === "rte"
          ? "rtept"
          : undefined;
    if (!expected) return;
    function containsPoint(node: Element): boolean {
      if (node.name === "extensions" && node.namespace === root.namespace)
        return false;
      return node.name === expected || node.children.some(containsPoint);
    }
    if (containsPoint(child))
      reject(
        "INVALID_STRUCTURE",
        "Ambiguous point in an unsupported path element.",
        child.location,
      );
  }
  function coordinates(node: Element): Position {
    return {
      lat: decimal(node.attributes.get("lat"), node, 90),
      lon: decimal(node.attributes.get("lon"), node, 180),
    };
  }
  function containsSample(node: Element): boolean {
    return (
      node.name === "rpt" ||
      pointNames.has(node.name) ||
      node.children.some(containsSample)
    );
  }
  function readGarmin(block: Element, anchor: RoutePoint) {
    const paths = (anchor.embedded ??= []);
    let run: EmbeddedPath = { namespace: garminV3, points: [] };
    paths.push(run);
    let unsupported: Element | undefined =
      block.attributes.size || block.text.trim() ? block : undefined;
    let gap = false;
    for (const child of block.children) {
      if (child.namespace !== garminV3 || child.name !== "rpt") {
        unsupported ??= child;
        gap = true;
        continue;
      }
      if (gap && run.points.length) {
        run = { namespace: garminV3, points: [] };
        paths.push(run);
      }
      gap = false;
      // A hidden sample could leave an artificial edge between visible siblings.
      if (child.children.some(containsSample))
        reject(
          "INVALID_STRUCTURE",
          "Nested route geometry is ambiguous.",
          child.location,
        );
      run.points.push(coordinates(child));
      if (
        child.children.length ||
        child.text.trim() ||
        child.attributes.size !== 2
      )
        unsupported ??= child.children[0] ?? child;
    }
    // One omission per affected container, even with per-point vendor data.
    if (unsupported) extension(unsupported);
  }
  function containsExtension(node: Element): boolean {
    return (
      node.namespace !== root.namespace ||
      ["extensions", "RoutePointExtension", "rpt"].includes(node.name) ||
      node.children.some(containsExtension)
    );
  }
  // Each handler explicitly defines the permitted direct children of its container.
  type Handlers = Record<string, (child: Element) => void>;
  function visit(
    node: Element,
    handlers: Handlers,
    allowed: string[] = [],
    anchor?: RoutePoint,
  ) {
    checkAttributes(node, allowed);
    if (node.text.trim()) omitted(node);
    const seen = new Set<string>();
    for (const child of node.children) {
      const key = child.name;
      if (child.namespace !== root.namespace) {
        guardPath(node, child);
        extension(child);
        continue;
      }
      if (key === "extensions") {
        if (child.attributes.size || child.text.trim()) extension(child);
        for (const payload of child.children) {
          if (
            anchor &&
            payload.namespace === garminV3 &&
            payload.name === "RoutePointExtension"
          )
            readGarmin(payload, anchor);
          else extension(payload);
        }
        continue;
      }
      if (!Object.hasOwn(handlers, key)) {
        if (geometryNames.has(key))
          reject(
            "INVALID_STRUCTURE",
            "Misplaced geometry element.",
            child.location,
          );
        guardPath(node, child);
        if (containsExtension(child)) extension(child);
        else omitted(child);
        continue;
      }
      if (!geometryNames.has(key) && seen.has(key))
        reject(
          "INVALID_STRUCTURE",
          "Duplicate metadata field.",
          child.location,
        );
      seen.add(key);
      handlers[key]?.(child);
    }
  }
  function scalar(node: Element, trim = true) {
    checkAttributes(node);
    if (node.children.length)
      reject("INVALID_STRUCTURE", "Expected a text field.", node.location);
    return trim ? node.text.trim() : node.text;
  }
  function named(target: Metadata): Handlers {
    return {
      name: (n) => (target.name = scalar(n)),
      desc: (n) => (target.description = scalar(n)),
    };
  }
  function feature(target: Point | Track | Route): Handlers {
    return {
      ...named(target),
      cmt: (n) => (target.comment = scalar(n)),
      src: (n) => (target.source = scalar(n)),
      type: (n) => (target.type = scalar(n)),
    };
  }
  function point(node: Element): RoutePoint {
    const result: RoutePoint = coordinates(node);
    visit(
      node,
      {
        ...feature(result),
        ele: (n) => (result.elevationM = decimal(scalar(n, false), n)),
        time: (n) => (result.time = scalar(n)),
        sym: (n) => (result.symbol = scalar(n)),
      },
      ["lat", "lon"],
      node.name === "rtept" ? result : undefined,
    );
    return result;
  }
  function checkLine(node: Element, points: Point[]) {
    if (points.length < 2)
      warn(
        node,
        "INSUFFICIENT_GEOMETRY",
        "Fewer than two points in this path.",
      );
  }
  const meta = doc.metadata;
  const metadata: Handlers = {
    ...named(meta),
    time: (n) => (meta.time = scalar(n)),
    keywords: (n) => (meta.keywords = scalar(n)),
    author: (n) => {
      if (version === "1.0") meta.author = scalar(n);
      else visit(n, { name: (child) => (meta.author = scalar(child)) });
    },
  };
  const creator = root.attributes.get("creator");
  if (creator?.trim()) doc.creator = creator;
  else warn(root, "MISSING_CREATOR", "No creator supplied.");
  const fields: Handlers =
    version === "1.0" ? metadata : { metadata: (n) => visit(n, metadata) };
  visit(
    root,
    {
      ...fields,
      wpt: (n) => doc.waypoints.push(point(n)),
      rte: (n) => {
        const route: Route = { points: [] };
        visit(n, {
          ...feature(route),
          number: (c) => (route.number = scalar(c)),
          rtept: (c) => route.points.push(point(c)),
        });
        const paths = route.points.flatMap((p) => p.embedded ?? []);
        if (
          paths.length &&
          (!paths.some((p) => p.points.length >= 2) ||
            paths.some((p) => p.points.length === 1) ||
            route.points
              .slice(0, -1)
              .some(
                (anchor) =>
                  !anchor.embedded?.some((group) => group.points.length >= 2),
              ))
        )
          warn(
            n,
            "INCOMPLETE_EMBEDDED",
            "Embedded route detail is empty or insufficient.",
          );
        checkLine(n, route.points);
        doc.routes.push(route);
      },
      trk: (n) => {
        const track: Track = { segments: [] };
        visit(n, {
          ...feature(track),
          number: (c) => (track.number = scalar(c)),
          trkseg: (s) => {
            const points: Point[] = [];
            visit(s, { trkpt: (c) => points.push(point(c)) });
            checkLine(s, points);
            track.segments.push({ points });
          },
        });
        if (!track.segments.length)
          warn(n, "INSUFFICIENT_GEOMETRY", "Track has no segments.");
        doc.tracks.push(track);
      },
    },
    ["version", "creator"],
  );
  if (
    !doc.tracks.some((t) => t.segments.some((s) => s.points.length)) &&
    !doc.routes.some((r) => r.points.length)
  )
    warn(root, "MISSING_GEOMETRY", "No track or route points found.");
  return { ok: true, document: doc, warnings };
}

export function parseGpx(
  input: string | Uint8Array,
  options: Partial<Limits> = {},
): ParseResult {
  const limits = { ...defaultLimits, ...options };
  for (const key of Object.keys(defaultLimits) as (keyof Limits)[]) {
    if (
      !Number.isSafeInteger(limits[key]) ||
      limits[key] < 1 ||
      limits[key] > defaultLimits[key]
    )
      throw new RangeError(`Invalid ${key} limit`);
  }
  try {
    return normalize(readXml(input, limits), limits);
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, error: error.error };
    throw error;
  }
}
