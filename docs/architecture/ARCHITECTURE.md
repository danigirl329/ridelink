# Architecture

The Next.js application is the only deployment unit. Server components render the shared shell and home page. The upload page accepts native file selection or a drop. A dedicated browser worker reads and processes the selected file locally. Only the [Phase 04 loopback launcher](SHARING.md) adds explicitly confirmed publishing. Ordinary Next commands remain preview-only.

GET /api/v1/health returns HTTP 200 and JSON `{"status":"ok"}`. This measures application liveness only. The route and portable fetch client use the same Zod schema. Reject non-success responses and malformed bodies. Use a new API version for breaking changes.

The web layer owns HTTP, configuration and presentation. Portable packages cannot depend on Next.js, server credentials or database clients. Only server code may open PostgreSQL connections. The caller owns shutdown. The Phase 04 launcher requires the sharing migration and a dedicated local database.

Public ingestion is prohibited. Any future public service must enforce limits and validate untrusted XML server-side before use. Disable external entity resolution. Keep immutable original bytes separate from any derived representation. Disclose geometry differences before any export. Decide access, retention, revocation and deletion before accepting real routes. Avoid sensitive request logging.

A future mobile client can use the fetch client and GPX helpers directly. Evaluate wrappers after testing platform file handling.

Phase 02 adds the [standalone GPX engine](GPX_PROCESSING.md) to gpx-core. Phase 03 uses it for [local preview](../decisions/ADR-003-LOCAL-PREVIEW.md). XML dependency tradeoffs are recorded in [ADR 002](../decisions/ADR-002-XML-PARSING.md).
