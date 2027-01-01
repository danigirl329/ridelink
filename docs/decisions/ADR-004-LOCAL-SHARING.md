# ADR 004 — Unlisted sharing on one development machine

## Owner decisions

Phase 04 authorizes a private local prototype. Publish a required friendly ride name, optional description and expiration within 90 days. Recipients need only the unlisted link. Anyone holding it can forward it. Offer a cleaned copy and keep original access off unless explicitly authorized. Replacement preserves the URL and expiration. Deletion revokes immediately. Expiration cuts off access immediately, followed by a 30-day retention window. Downloaded copies cannot be revoked.

Use PostgreSQL, Drizzle and local file storage. Continue the geometry-only preview. No account system, public hosting, QR codes, billing, destination adapters or tracking of recipient identity. Future publisher registration is required for abuse control. Future management needs authenticated ownership. The business hypothesis counts one recipient per ride across reasonable retries and app changes. Notify over-allowance publishers without unexpectedly blocking riders during an event. Request counts cannot implement that policy.

## Implementation choices

Use a separate **launch command** for the same web application. A [Next custom server](https://nextjs.org/docs/app/guides/custom-server) gives access to the socket peer, incoming byte stream and HTTP finish event. It runs the compiled web build for local testing. The ordinary Next router has no publishing handler. The launcher requires explicit local opt-in, rejects production environment mode and binds only 127.0.0.1 port 3100. Management runs in local CLI processes only. Do not forward, tunnel or deploy this service. Local programs and users with access to the machine are trusted. Host checks and CSRF controls are not authentication.

Use a random 192-bit bearer identifier separate from internal UUIDs. A single local operator represents the owner boundary. Treat CLI and database access as privileged. Publishing a file does not mint a management credential. Use a UTC calendar date, midnight exclusive, defaulting to the date 30 days ahead. No extension or recovery API.

Stage complete, immutable file pairs under generated keys. Atomically switch the active pair in PostgreSQL and reconcile unused files under the same application lock. This serializes local operations and avoids a second durable job system. A filesystem and database cannot commit atomically. Cleanup is mandatory after crashes. See the [runbook](../architecture/SHARING.md).

A child Node process reuses gpx-core for server validation. An allowlist serializer produces GPX 1.1. Metadata can encode intended stops, cues or timing. Require a separate decision for potentially meaningful omissions. Hard failures never silently fall back to distributing the original. No parser limits changed. The archived dependency, isolation, operational controls, privacy and commercial decisions still prevent public ingestion.
