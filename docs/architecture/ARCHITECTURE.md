# Architecture

The Next.js application is the only deployment unit. Server components render the shared shell and home page. The upload component uses browser state and a native input. It checks the final filename extension for feedback only. It never reads bytes or submits a form.

GET /api/v1/health returns HTTP 200 and JSON `{"status":"ok"}`. This measures application liveness only. The route and portable fetch client use the same Zod schema. Reject non-success responses and malformed bodies. Use a new API version for breaking changes.

The web layer owns HTTP, configuration and presentation. Portable packages cannot depend on Next.js, server credentials or database clients. Only server code may open PostgreSQL connections. The caller owns shutdown. There is no schema, migration or connection at startup.

Future ingestion must enforce limits and validate untrusted XML server-side before use. Disable external entity resolution. Keep immutable original bytes separate from any derived representation. Disclose geometry differences before any export. Decide access, retention, revocation and deletion before accepting real routes. Avoid sensitive request logging.

A future mobile client can use the fetch client and GPX helpers directly. Evaluate wrappers after testing platform file handling.
