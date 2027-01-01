# Roadmap

1. **Foundation** — local selection preview, shared contracts and automated checks. Exit after a clean install, committed lockfile, green validation and responsive review.
2. **GPX processing** — standalone parser, canonical model, bounded validation, statistics and synthetic fixtures. Production thresholds remain open.
3. **Local selection and preview** — browser worker, geometry-only interactive map and session statistics. Browser/device review remains open.
4. **Sharing** — opt-in localhost publishing and unlisted downloads. See [ADR 004](decisions/ADR-004-LOCAL-SHARING.md). PostgreSQL and browser validation remain outstanding in the restricted environment.
   The [Garmin v3 correction](decisions/ADR-005-EMBEDDED-GEOMETRY.md) is part of Phase 04. Repeat private imports and verify sharing restrictions before advancing.

## Phase 05 proposals pending validation and owner approval

- **05A — Extended GPX normalization.** Investigate further extensions and unusual structures using verified samples.
- **05B — Fidelity comparison.** Measure ordered deviation, distance delta, preserved endpoints and omitted paths.
- **05C — Capability research.** Verify [platform and subscription questions](research/EXPORT_PROFILES.md), profiles, point limits, navigation modes and instructions.
- **05D — Destination conversion.** Use the minimum verified transformation per profile. Evaluate track-to-route, shaping points and necessary extensions.
- **05E — Recipient selection.** Offer appropriate files, instructions, warnings and tier requirements by app or device.
- **05F — Handoff.** Verify direct import, deep links, opening apps, native sharing and download fallback.

Organizer interviews and compatibility research can proceed in parallel. No provider or release date is committed.
