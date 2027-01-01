# Local sharing runbook

Read [ADR 004](../decisions/ADR-004-LOCAL-SHARING.md) for authority and scope. Use only synthetic or approved GPX in this prototype.

## Local setup

From the repository root use Node 24 and pnpm 12.31.0. The example uses Postgres.app 16 and the current non-root OS user. On other systems put PostgreSQL 16 executables on PATH. Use a fresh cluster on an unused port. Keep this shell open. The password prompt creates a local password, not a repository secret. Configure a private PostgreSQL password file or supply PGPASSWORD through the shell as below. Never commit it.

```sh
nvm use
corepack enable
pnpm install --frozen-lockfile
export PATH="/Applications/Postgres.app/Contents/Versions/16/bin:$PATH"
mkdir -p .ridelink
chmod 700 .ridelink
initdb -D "$PWD/.ridelink/pg" --auth-local=trust --auth-host=scram-sha-256 -W --encoding=UTF8 --locale=C
pg_ctl -D "$PWD/.ridelink/pg" -l "$PWD/.ridelink/pg.log" -o "-h 127.0.0.1 -p 54963 -k $PWD/.ridelink" start
read -rs PGPASSWORD
export PGPASSWORD
createdb -h 127.0.0.1 -p 54963 ridelink_dev
export DATABASE_URL=postgresql://127.0.0.1:54963/ridelink_dev
export RIDELINK_LOCAL=1
pnpm rides migrate
pnpm --filter @ridelink/web exec next build --webpack
pnpm local
```

Enter the same password at the silent read prompt. Run initialization and database creation once. For subsequent sessions start the cluster, set the environment again and rebuild when code changes. Use the exact URL [http://127.0.0.1:3100/upload](http://127.0.0.1:3100/upload). The standard build is `pnpm build`. The example uses the validated Webpack alternative. Stop with Ctrl+C, then `pg_ctl -D "$PWD/.ridelink/pg" stop` and `unset PGPASSWORD RIDELINK_LOCAL DATABASE_URL`. The launcher and CLI read exported variables, not .env files.

## Workflow and operations

Choose a file locally. Selection triggers worker processing and a capability check only. Enter public text, review disclosures, set the exclusive UTC expiration, choose original access and confirm sending the bytes. Copy and save the link. A second private browser window on the **same machine** can open it. The link does not reach another device. Clearing the picker does not revoke it.

Use a trusted terminal with the same exported environment, from the root. Read the final 48 hex characters of the URL into a shell variable to avoid recording the link in command history. Command arguments can be visible to local processes. The CLI prints only suffixes for expired records.

```sh
read -rs SHARE_ID
node apps/web/local/cli.ts replace "$SHARE_ID" fixtures/gpx/track.gpx
node apps/web/local/cli.ts expired
node apps/web/local/cli.ts cleanup
```

If replacement reports possible losses, inspect the new file and append `--accept-loss` only if appropriate. The previous pair stays active on validation or transaction failure. Every replacement disables original download permission. There is no operation to turn that back on for an existing ride. No replacement after expiration.

**Irreversible deletion** uses `node apps/web/local/cli.ts delete "$SHARE_ID" --confirm`. This commits revocation and cascades database deletion before unlinking files. An incomplete cleanup returns nonzero. Repair permissions or disk availability and run `pnpm rides cleanup` again. Do not retry the replacement simply to clear a cleanup error. If the database was unavailable, verify the operation after recovery. A response already authorized or a saved copy cannot be recalled. A previously open tab can display old data until refresh. New requests recheck the active pair.

Run cleanup regularly and after failures. There is no embedded scheduler. Expired rides cannot be fetched even if cleanup never runs. Physical deletion occurs on the first successful cleanup at or beyond expiration plus 720 hours. This is logical row removal and file unlinking, not secure erasure of disks, database WAL, backups, browser history or snapshots.

## Persistence and failure model

The [migration](../../packages/database/migrations/001-sharing.sql) runs as one transaction via `pnpm rides migrate`. The initial DDL is re-runnable. Keep it immutable after rollout and introduce numbered migrations for schema evolution. It cannot repair schema drift. Use a dedicated database and one checkout per installation. Back up or restore database and file directory together.

- rl_installation binds the database to one generated filesystem namespace. Never run a clone or restored database against another installation’s live file directory.
- rl_rides stores internal UUID, unique share token, owner key, idempotency UUID and digest, public text, creation, publication and indexed expiration. State is derived from time or row absence. The local operator is the only valid owner.
- rl_artifacts has a single active row per ride. Its unique object UUID identifies two separately stored byte streams. The row holds permission, private self-reported creator and source, server-calculated projection and statistics, warning summaries and content digests. No original filename is stored.
- rl_downloads stores ride reference, kind and completion time only. Both dependent tables cascade on ride deletion.

Files live in `.ridelink/<installation UUID>/` outside public assets. Directories are private, files use exclusive creation and mode 0600. Reads validate generated names, reject symlinks and check the digest. The storage interface has put, get, remove and list. Local administrators must protect the directory from tampering.

All normal writes, lookups and sweeps take a shared application-wide PostgreSQL advisory transaction lock in exclusive mode. Parsing happens before locking. New files are synced before commit. Cleanup compares recognized generated filenames against active artifact IDs, including expired retained rows. It ignores unrelated names. This compensates for rollback, interrupted staging and failed unlink without deleting a live object after ambiguous commit acknowledgment. A complete outage can defer cleanup. Do not manipulate tables or files concurrently outside the tooling. Keep operational logs private and disable SQL parameter and request URL logging.

## Local API v1

The launcher rejects non-loopback peers, unexpected Host values and forwarding headers. Publishing requires the exact origin above, same-origin Fetch Metadata when present, a non-simple custom header and binary content type. No CORS grants. No public delete, listing or replacement routes. API responses use private no-store and noindex. Recipient HTML is a dynamic noindex shell. Geometry is fetched separately without caching. Unlisted URLs remain bearer capabilities.

| Request                                        | Contract                                                                                                                                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET /api/v1/sharing                            | Boolean enabled flag. False in the ordinary web application.                                                                                                                                    |
| POST /api/v1/rides                             | X-RideLink-Publish set to 1 and application/octet-stream. Four-byte big-endian unsigned JSON byte length, UTF-8 JSON up to 8,192 bytes, then unmodified GPX up to 4 MiB. No multipart filename. |
| GET /api/v1/rides/{shareId}                    | Public name, description, expiration, permission, preview statistics and geometry, grouped validation warnings and disclosure categories.                                                       |
| GET /api/v1/rides/{shareId}/clean or /original | Authorized GPX attachment with a sanitized name. No original by default.                                                                                                                        |

The POST header contains name (1–100 characters), description (up to 1,000), expires (YYYY-MM-DD), requestId (UUID v4), allowOriginal, acceptLoss and confirm (must be true). A repeated identical request with the same ID returns the same 201 URL while the row exists. A changed payload cannot reuse the key. Editing or reloading the form can create a new request. Statuses include 403 for blocked requests, 404 for inaccessible resources, 413 for oversized input, 422 for validation, 429 for an occupied processor and 503 for internal failures.

The download event is best effort after Node emits finish on a successful, authorized GET. This means bytes were handed to the local HTTP stack. No evidence of saving, import or navigation. HEAD, recognized prefetch/prerender, authorization failures, storage failures and page views do not count. Client disconnects after handoff are not always observable. An event can be lost after a database failure or concurrent deletion. No recipient IDs, IP addresses, device information, quotas or deduplication.

## File fidelity and privacy

The local preview and cleaned export are different operations. Preview omissions never change the original. Server-side parsing validates the received bytes independently. The cleaned GPX 1.1 allowlist replaces creator with RideLink and document, track and route names with the chosen ride name. It keeps ordered tracks, segments, routes, standalone waypoints, coordinates, elevations and route point/waypoint names, symbols and types. No new geometry or inferred stops. Names on points can identify people or places. Point descriptions, comments, timestamps, links, author/contact information, and track point labels are excluded. [ADR 005](../decisions/ADR-005-EMBEDDED-GEOMETRY.md) requires preserving Garmin v3 coordinate groups and comparing them after reparsing. Unknown extension data blocks sharing and replacement, even with consent. Stored previews with EXTENSION_OMITTED are withheld. Use a validated replacement from a trusted private source. Timed pauses and instructions may be lost. A publisher must explicitly acknowledge flagged omissions or retained labels before proceeding. Cancel if those changes are unsafe. Original opt-in is independent and exposes all original metadata.

Text is escaped, numbers serialized in decimal, generated files reparsed and compared against canonical coordinates, ordering, segment structure, elevations and retained point fields. No XSD certification. Files that cannot safely round-trip, exceed output limits or have longitude +180 (excluded by GPX 1.1) cannot be published. The generator cannot recover lexical precision absent from JavaScript numbers. Only the private original is byte exact. Metadata cleanup does not conceal geography, including homes and start/end points.

## Capacity and validation

One HTTP publication at a time per process, a bounded frame buffer, 30-second HTTP request/inactivity settings and a separate Node child with a 256 MiB V8 old-space setting and 10-second parent kill deadline. This is process interruption, not an in-parser timer. Heap settings do not bound native memory or whole-machine use. Other CLI processes can run concurrently. The [GPX limits](GPX_PROCESSING.md) are unchanged. Production needs real isolation, maintained XML review, trusted ingress, authentication, abuse prevention, rate controls and privacy/retention review.

With the development listener stopped, create the disposable test database once. Never point tests at development data.

```sh
createdb -h 127.0.0.1 -p 54963 ridelink_test
export RIDELINK_TEST_URL=postgresql://127.0.0.1:54963/ridelink_test
RIDELINK_LOCAL=1 DATABASE_URL="$RIDELINK_TEST_URL" pnpm rides migrate
pnpm test
pnpm exec playwright install chromium firefox webkit
RIDELINK_LOCAL=1 DATABASE_URL="$RIDELINK_TEST_URL" pnpm test:e2e
node apps/web/local/benchmark.ts
```

Without the isolated test URL the PostgreSQL test skips. Sharing browser tests require the enabled matching test URL and a compiled app. Test files use a separate storage namespace. CI creates an ephemeral loopback cluster. The ordinary local browser suite remains available with publishing disabled.

### Phase 04 validation record

On the restricted macOS development host, formatting, lint, strict type checking and the Webpack production build passed. Vitest passed 110 tests including the existing 86. One PostgreSQL integration test skipped by default. Explicit execution could not connect (EPERM). PostgreSQL 16 initdb could not allocate shared memory, so the migration has not been validated against a live server here. The HTTP tests exercise the handler with synthetic streams, a test repository and temporary files. They do not establish PostgreSQL transaction behavior.

Playwright discovered 28 cases across four configurations. The sandbox denied the ordinary server port and the sharing launcher could not reach its test database. No browser cases ran. The default Turbopack CSS worker also could not bind a port. Dependencies were already present except the new local workspace link, which was linked manually. Frozen offline verification lacked saxes metadata. Rerun all checks with registry access, PostgreSQL and loopback enabled before accepting the prototype. [Synthetic measurements](../research/CALIMOTO_EXPORT.md) cover the processor separately.

### Manual acceptance

1. Select mixed.gpx. Inspect network activity for the absence of a publication POST. Verify the track, routing hints, waypoint and privacy disclosures.
2. Check required inputs, the 30-day default and rejection beyond 90 days. Publish with a friendly name, explicit acknowledgments and original access off. Copy the link.
3. Open the link in an independent private window. Check the name, expiry, layout, keyboard controls and cleaned download. Confirm the original endpoint is unavailable. Verify a completed download event in rl_downloads.
4. Publish a separate ride with original access enabled. Compare the downloaded bytes with the synthetic input. Replace that ride through the CLI. Reload the same URL and confirm new geometry, unchanged expiration and disabled original access.
5. Try an invalid replacement and confirm the previous version survives. Delete the test ride, reload and verify both download URLs are unavailable. Run cleanup twice. Use the clock-controlled lifecycle tests for the expiration and retention boundaries.
