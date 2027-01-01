# Synthetic GPX fixtures

All points are invented. No rider history or network access is required. Run `pnpm test` from the root. Assertions live in `packages/gpx-core/src/processing.test.ts`.

- minimal10 and minimal11 are empty documents. legacy exercises the GPX 1.0 header and losses. prefix uses qualified element names.
- track, route and waypoint isolate each type. mixed combines them with sparse elevation, labels and time. disconnected includes two tracks, widely separated segments, an empty segment and a singleton.
- circle, eight and return revisit locations intentionally. duplicate repeats a point. dateline spans two degrees across the antimeridian.
- extensions hides a point inside an opaque vendor subtree. invalid, malformed, doctype and deep must fail. Never resolve the synthetic external entity.
- Tests generate large inputs at runtime to check ceilings without committing bulky data.

Prefer synthetic additions. Document expected order, losses and provenance. Any non-synthetic data needs authorization and privacy review.

The calimoto-style, rever-static and rever-turn fixtures share an invented four-point dogleg near the equator. Only the latter two have endpoint waypoints. The route uses a Garmin v3 group and a trailing empty group. garmin-mixed exercises alternate prefixes, separate groups, duplicate samples, multiple instructions, a second route and an independent track. garmin-empty, garmin-invalid and garmin-unsupported exercise incomplete detail, rejection and an unknown interruption. embedded.test.ts generates larger inputs at runtime, including 8,155 samples and the shared point ceiling.
