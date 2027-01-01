# GPX processing in Phase 02

The portable `@ridelink/gpx-core` package accepts already bounded content. No browser, database, network, filesystem, provider or map dependency is required at runtime. The [Phase 03 browser worker](../decisions/ADR-003-LOCAL-PREVIEW.md) calls this package after the picker checks file size and suffix.

```ts
import { analyzeGpx, parseGpx } from "@ridelink/gpx-core";

export function inspect(bytes: Uint8Array) {
  const result = parseGpx(bytes, { points: 5000 });
  if (!result.ok) return result.error;
  return { warnings: result.warnings, stats: analyzeGpx(result.document) };
}
```

The input is never changed. The caller must keep the original bytes separately if storage is approved. Never serialize the normalized document as a replacement for the original. Keep results private, including computed bounds, extension identifiers and metadata.

## Format references and supported subset

See Topografix’s [GPX 1.0 developer manual](https://www.topografix.com/gpx_manual.asp), [1.0 schema](https://www.topografix.com/GPX/1/0/gpx.xsd), [GPX 1.1 schema documentation](https://www.topografix.com/GPX/1/1/) and [1.1 schema](https://www.topografix.com/GPX/1/1/gpx.xsd). The parser never retrieves schemas.

| XML                  | GPX 1.0                                       | GPX 1.1                                      | Canonical representation                                                                                                                 |
| -------------------- | --------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| gpx                  | http://www.topografix.com/GPX/1/0             | http://www.topografix.com/GPX/1/1            | Required matching version and namespace, optional creator with warning if absent                                                         |
| Document fields      | Directly under gpx, scalar author             | Under metadata, author/name                  | metadata with optional name, description from desc, author, keywords and time                                                            |
| trk / trkseg / trkpt | Ordered segment lists                         | Same hierarchy, segment extensions available | tracks[].segments[].points[] including empty segments                                                                                    |
| rte / rtept          | Ordered instructions                          | Same, shared point type with trkpt and wpt   | routes[].points[], never promoted to track geometry                                                                                      |
| wpt                  | Standalone location                           | Standalone location                          | waypoints[], no inferred stops                                                                                                           |
| Point fields         | lat, lon, optional ele and time               | Same                                         | WGS84 degrees, elevationM in metres, time as supplied text                                                                               |
| Feature labels       | Legacy URL fields                             | Structured links                             | name, desc → description, cmt → comment, src → source and type when present. Point sym → symbol. Route and track number retained as text |
| Extensions           | Foreign elements at permitted extension sites | Foreign elements under extensions            | Garmin v3 route detail on parent instructions. Unsupported extension identifiers and locations in extensions[]                           |

Within each collection, preserve document order, repeats, direction, gaps and loops. Different collections have no shared ordering or preference. Text is XML-decoded and trimmed. Optional fields are absent when missing. An explicit empty text field becomes an empty string. Timestamps are not validated, converted to dates or assigned a timezone. Numbers use JavaScript binary64 precision. No elevation interpolation.

Unsupported subtrees (including legacy course/speed, GPS quality fields, bounds, links, email and copyright) and extra attributes cause warnings. An unsupported subtree is opaque. Only its outer omission is reported. Foreign elements are handled as extension roots even outside a wrapper. Only the coordinate profile in [ADR 005](../decisions/ADR-005-EMBEDDED-GEOMETRY.md) is interpreted. Comments, processing instructions and namespace declarations have no canonical representation.

### Validation contract

This is an application profile, not XSD validation. Either default or prefixed namespaces work. Unqualified roots fail. Child sequence constraints, required creator, timestamp syntax and all schema cardinalities are not enforced. RideLink accepts both longitude endpoints, including +180, which the [1.1 longitude type](https://www.topografix.com/GPX/1/1/#type_longitudeType) excludes. Coordinates require unqualified lat and lon, finite signed decimal syntax, latitude within ±90 and longitude within ±180. Exponents, partial numbers, underflow to zero and out-of-range decimals are rejected. Supplied elevations must be finite decimals.

`parseGpx(string | Uint8Array, options?)` returns a discriminated `ParseResult`. Success includes document and warnings. Failure returns the first fatal error without partial data. Issues have severity, code, fixed human-readable message and location (line and column at the XML event, or / for document-wide errors). Branch on codes.

| Severity | Codes and meaning                                                                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Error    | INVALID_XML for malformed input or invalid UTF-8, PROHIBITED_XML for DTD/entity declarations, UNSUPPORTED_FORMAT for encoding, version or namespace                |
| Error    | INVALID_STRUCTURE for misplaced geometry in recognized containers, repeated supported singleton fields or nested scalar content                                    |
| Error    | INVALID_COORDINATE or INVALID_ELEVATION for invalid numeric fields, LIMIT_EXCEEDED for exhausted budgets                                                           |
| Warning  | MISSING_CREATOR, METADATA_OMITTED or EXTENSION_OMITTED indicate incomplete metadata or payload loss                                                                |
| Warning  | MISSING_GEOMETRY means no track or route points, even with waypoints. INSUFFICIENT_GEOMETRY means no track segments or fewer than two points in a segment or route |

### Security limits

Apply byte limits before decoding bytes or parsing strings. XML 1.0 and UTF-8 only. Reject literal DTD/entity declaration markers conservatively, even inside comments or CDATA. Allow only XML predefined and numeric references. No external resolution. XML events bound the intermediate tree before normalization, including ignored subtrees. No raw parser messages or content are logged.

| defaultLimits key    |                                   Provisional maximum |
| -------------------- | ----------------------------------------------------: |
| bytes                |                                 4,194,304 UTF-8 bytes |
| depth                |                                     32 including root |
| elements             |                                                60,000 |
| points               | 20,000 combined wpt, trkpt, rtept and rpt local names |
| attributes           |                                  100,000 per document |
| attributesPerElement |                   32 including namespace declarations |
| namespaceLength      |              1,024 UTF-16 units per namespace binding |
| warnings             |                                                 1,000 |

Only positive safe integer overrides up to these ceilings are accepted. Bad configuration throws RangeError. These deterministic work limits constrain memory and CPU indirectly. The synchronous parser holds input, an ordered tree and output in memory and cannot interrupt a running token. Before public ingestion, benchmark peak memory and latency, obtain owner approval for limits, enforce transport limits and isolate parsing with external memory and time budgets. Review the [XML dependency decision](../decisions/ADR-002-XML-PARSING.md) first.

## Geometry

Use validated canonical points. `distanceM` computes spherical haversine distance with mean radius 6,371,008.8 m. `trackDistanceM` sums adjacent samples within each segment independently. `routeEstimateM` sums great-circle distances between consecutive routing hints. Neither models terrain or roads. Route estimates are not driving distances. Empty and singleton paths contribute zero. No implicit closing edge is added.

`endpoints` returns first and last positions or nulls. `bounds` uses latitude extrema and the complement of the largest circular longitude gap, sorting a copy in O(n log n). +180 maps to −180 for bounds. West greater than east indicates wrapping. Equal gaps favor the initial wrap gap then the first widest sorted gap. Bounds describe samples only. `elevationStats` reports sample count and extrema even for one reading. Both utilities return null without applicable samples.

`analyzeGpx` returns counts by kind, all-point bounds and elevation, independent track and route totals and endpoints per segment and route. Waypoints affect counts and extrema only. There is no document-wide start or preferred path.

`RoutePoint.embedded?: EmbeddedPath[]` stores ordered groups with namespace and lat/lon positions in degrees. `embeddedPaths(route)` lists groups in order. `embeddedDistanceM(route)` and the document field of the same name sum within groups only. Bounds include embedded samples. `counts.points` remains the standard total and `counts.embeddedPoints` counts additional samples. INCOMPLETE_EMBEDDED warns about limited detail. EXTENSION_OMITTED signals unsupported content and blocks sharing.

Run `pnpm test` for [synthetic cases](../../fixtures/gpx/README.md). Equatorial reference checks allow 0.05 m against the spherical formula, not real-world accuracy. Parsing correctness cannot establish destination acceptance, retained geometry after import or actual navigation fidelity. These require distinct evidence. Open questions include production budgets, handling namespace-less exports, proprietary metadata requirements and evidence for real-device behavior.

## Review and regression coverage

The [hardening review and benchmark](../research/GPX_HARDENING.md) record measured limits, alternatives and unresolved ingestion risks. Run `node packages/gpx-core/bench/run.mjs` with Node 24. Only one leading UTF-8 BOM is accepted. Numeric fields allow surrounding XML whitespace only. An unsupported child of a segment or route that hides the corresponding point type outside a GPX extensions wrapper fails with INVALID_STRUCTURE to avoid inventing a connection.
