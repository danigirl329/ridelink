# ADR 005 — Keep recognized route detail on its parent instruction

Accepted for local Phase 04. This updates the extension treatment in ADRs 002–004.

## Evidence and scope

The [owner comparison](../research/EXPORT_PROFILES.md) showed that discarding all extensions could replace a ride with a short chord. The old parser retained only extension identifiers. The renderer joined standard instructions and the cleaner could pass its own standard-only comparison after losing the detailed path.

Reviewed 2026-12-31. The [Garmin schema URL](https://www8.garmin.com/xmlschemas/GpxExtensionsv3.xsd) was inaccessible directly. A [schema mirror](https://github.com/Rasbats/opencpn_schema/blob/main/GpxExtensionsv3.xsd) and [independent generated binding](https://bremersee.github.io/garmin-model/apidocs/org/bremersee/garmin/gpx/v3/model/ext/RoutePointExtension.html) describe optional Subclass, zero or more rpt elements and optional Extensions. Autoroute points carry unqualified WGS84 lat and lon and may carry Subclass. This establishes structure only. Using each ordered group as an independent path is a conservative preview interpretation informed by the REVER sample. No guarantee covers connections to parent instructions, completeness, timing, device behavior or routing decisions.

## Decision

Only match direct GPX rte/rtept/extensions children named RoutePointExtension and their direct rpt children in the exact namespace `http://www.garmin.com/xmlschemas/GpxExtensions/v3`. Prefixes and creator strings are irrelevant. Keep each group, even empty, in RoutePoint.embedded with namespace provenance and ordered coordinates. Never add a track or infer connecting edges between groups, instructions or routes. Preserve duplicate points. Include samples in bounds and sum haversine distances within each group. Render each run separately in blue. Hide the dashed chord for that route when detail exists. Show other routes independently and retain the numeric instruction estimate.

All XML budgets still apply. All local rpt names consume the shared point budget even in unsupported subtrees. Recognized coordinates use standard validation. Reject ambiguous samples nested inside a recognized sample. Unknown intervening children break the run. Report an omission per affected Garmin container to bound warnings, including unknown attributes, Subclass or nested payloads. An empty final group is possible. Missing intermediate detail, singletons and wholly empty detail prompt a warning. Neither an empty group nor a successful preview proves a complete route.

Generate only the known coordinate structure in the GPX 1.1 sharing copy. Reparse and compare parent association, namespace, group boundaries and ordered coordinates alongside standard navigation fields. Refuse unsupported extension content, even after loss acceptance or original opt-in. Never copy opaque XML. Earlier stored previews flagged EXTENSION_OMITTED are unavailable for viewing or download until validated replacement or deletion. No automatic rewrite of stored originals. Existing standard-only previews need no migration. Retain original distribution consent separately.

Public ingestion remains disabled. XML maintenance, isolation, production budgets, potential private locations and unverified routing semantics remain open.
