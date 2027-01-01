# RideLink — Engineering Instructions

## 1. Product and scope

RideLink is a web-first GPX route interoperability and distribution tool for motorcycle riders and event organizers. Publishers upload a GPX file and share a link; recipients choose their navigation app, obtain a compatible file or verified direct-import action, and get import instructions and subscription notices. Recipients should not need a RideLink account or app.

**Working promise:** One route. Any app. Every rider. This is an aspiration, not a guarantee of universal compatibility or navigation fidelity. RideLink is a working name; public brand clearance is pending.

RideLink is not a navigation engine, route planner, route editor, public route directory, social network, or standalone route library. Prioritize the sharing workflow over ancillary features.

## 2. How to work in this repository

- Read this file, applicable nested `AGENTS.md` files, the README, relevant documentation, and existing tests before editing. Inspect the current implementation and working tree; do not assume the proposed architecture is already implemented.
- Follow the assigned issue or phase. For nontrivial changes, provide a short plan, identify affected modules and tests, and note related unresolved questions. Do not automatically advance to another phase.
- Make reversible, low-risk implementation decisions independently. Document meaningful assumptions. Stop and ask the owner before changes to product scope, public compatibility claims, primary architecture, persistence contracts, security/privacy policy, pricing, or irreversible infrastructure actions.
- Discovery and development can proceed in parallel. Do not let unrelated unanswered research questions block work; do not implement an integration that depends on an unresolved blocking capability.
- Preserve existing user changes, research, and decisions. Do not discard work, rewrite Git history, force-push, publish packages, provision paid resources, or deploy without explicit authorization.
- Keep changes focused and reviewable. Avoid unrelated refactors, unnecessary dependencies, speculative abstractions, and duplicate sources of truth. Prefer existing patterns unless there is a clear reason to change them.

## 3. Technical direction and boundaries

The selected direction is TypeScript on Node.js, a responsive Next.js/React web application, and a modular monolith. The proposed foundation includes pnpm workspaces, strict TypeScript, Tailwind CSS, PostgreSQL/Drizzle when persistence is needed, Zod, Vitest, Playwright, lint/format tooling, and CI. Follow the versions and commands actually pinned in the repository; introduce tools only when needed for the assigned work.

- Keep GPX parsing, normalization, geometry analysis, and conversion independent of Next.js, React, databases, and network I/O. Favor deterministic, pure domain functions with explicit inputs and outputs.
- Isolate provider-specific behavior in adapters. Maintain one structured compatibility registry for app capabilities, rules, instructions, and evidence. Do not scatter provider conditionals throughout the UI or backend.
- Keep HTTP contracts and validation at application boundaries, and version public API contracts when introduced. Separate UI, orchestration, domain processing, and persistence.
- Design for mobile web first. Future iOS/Android wrappers (e.g. Capacitor) are a possibility, not a current deliverable. Avoid unnecessary server coupling in reusable UI and API clients; do not duplicate conversion logic on mobile.
- Do not introduce microservices, queues, Redis, PostGIS, or cloud services simply for hypothetical scale. Measure a need first.
- Prefer readable, idiomatic TypeScript, strict types, explicit units, descriptive names, and straightforward control flow. Avoid `any`, unexplained assertions, blanket lint suppression, and catch-all error handling. Validate external data at runtime. Use dependency lockfiles and document changes to tooling.

## 4. GPX and route fidelity — core invariants

- Treat the original upload as immutable. When persistence is introduced, retain its original bytes separately from normalized and generated artifacts, subject to the eventually approved privacy/retention policy.
- Model GPX track segments, ordered route points, waypoints, and relevant metadata explicitly. Distinguish recorded geometry from routing hints and meaningful stops; do not infer missing geometry or intent silently.
- Preserve point/segment order, direction, intentional detours, loops, and gaps unless an explicitly selected, documented conversion requires a change. Never invent roads, connect disconnected segments, or silently discard meaningful information.
- Keep conversion deterministic for the same input, adapter version, and options. Track provenance of generated artifacts, adapter versions, warnings, and known losses.
- Distinguish three evidence levels: (1) file compatibility — the destination accepts the file; (2) geometry preservation — the intended geometry is retained in the output; (3) navigation fidelity — the destination actually follows the intended route. Passing one level does not establish another.
- Report unsupported elements, point-limit constraints, recalculation risk, and any meaningful loss. Fail clearly when a useful conversion is not possible; do not label an unverified fallback as optimized for a destination.
- Test round trips, malformed input, multi-track/multi-segment files, loops, out-and-back routes, crossings, long tracks, waypoint retention, and missing geometry as relevant. Use synthetic or authorized, privacy-reviewed fixtures; never commit a rider's private location history without consent.

## 5. Third-party integrations and research integrity

The initial candidates include REVER, onX, calimoto, Cardo, Garmin, and other GPX-compatible tools. This list is not a claim of support.

- Never invent a deep link, API, import format, subscription tier, or app capability. Do not bypass subscriptions, unofficial access restrictions, or authentication.
- Record capabilities as unknown, documented, experimentally verified, or unsupported, with relevant platform/app version, source URLs, verification dates, limitations, and test evidence. Distinguish official documentation from observations and assumptions.
- A link that merely opens an app is not a direct route import. Provide documented import instructions and a download fallback where appropriate. Do not claim a paid plan is required (or unnecessary) until verified.
- Treat third-party behavior as outside our control. Automated GPX tests are not substitutes for real-device import/navigation tests. Make the evidence level and limitations visible to recipients.
- Capture unresolved questions and research results in version-controlled documentation. When available, reference the related Notion discovery question and GitHub issue; do not mark a product decision approved without owner approval.

## 6. Security, privacy, and reliability

- Treat uploads, XML, filenames, metadata, identifiers, and third-party responses as untrusted. Use safe XML parsing; disallow DTD/external entity processing and bound file size, depth, nodes/points, processing time, and memory. Require finite coordinates in valid geographic ranges. Test invalid and hostile inputs.
- Never trust client-side validation alone. Use secure defaults for authorization, storage, file serving, and rate limits. Use unpredictable share identifiers, not sequential or enumerable IDs. Do not expose private storage keys or original uploads by default. Design revocation and expiry when publishing is implemented.
- GPX data may reveal homes, travel history, timestamps, or personal identifiers. Minimize collection; do not log raw GPX, secrets, sensitive coordinates, tokens, or personally identifying metadata. Review retention, deletion, metadata handling, and privacy implications before releasing persistent sharing publicly.
- Keep secrets out of source control, fixtures, logs, and client bundles. Provide an example environment file with placeholders only. Avoid production data in local tests.
- Use accessible, actionable error messages; distinguish validation errors, unsupported conversions, user-visible service failures, and internal errors. Do not misrepresent successful processing or verified navigation.

## 7. UX and accessibility

- Prioritize the shortest understandable flow: upload → validate → preview → share → choose navigation app → download/import.
- Make public recipient pages accessible on mobile browsers without requiring sign-in or installation. Use semantic controls, keyboard interaction, visible focus, sufficient contrast, and clear names and states. Provide loading, empty, success, and failure states.
- Make compatibility warnings and subscription requirements visible near the relevant action. Explain what the user can do next. Do not use fake working controls or claim a placeholder feature is functional.
- Use provisional, understated cartographic/outdoor styling and reusable design tokens. Do not copy another product's interface. Keep text helpful and concise.

## 8. Tests, documentation, and definition of done

- Add or update tests for changed behavior. Use unit tests for GPX invariants and provider adapters, integration tests for API/storage boundaries as introduced, and end-to-end tests for critical browser paths. Include relevant failure cases, not just happy paths.
- Follow repository scripts and CI configuration. Before completion, run applicable formatting/lint, type checks, unit/integration tests, production build, and end-to-end smoke tests. Verify UI changes at mobile and desktop sizes where feasible.
- Never weaken or delete meaningful tests to make a failed build pass. If a check cannot run, identify exactly which check, why, and what remains unverified. Do not report a passing test that was not run.
- Update README, API contracts, architecture decisions, compatibility evidence, or fixture documentation when the change affects them. Keep docs factual and aligned with the implementation. Use ADRs for durable architecture decisions; label proposals and assumptions clearly.
- Before reporting completion, inspect the diff for scope, secrets, accidental files, regressions, and clarity. Briefly report what changed, validation commands and outcomes, known limitations, assumptions/decisions, outstanding blockers, and the recommended next step. No claim of production readiness without supporting evidence.

## 9. Phase boundaries

Initial proof-of-concept direction: project foundation → GPX parser and canonical model → upload/preview → share links → destination adapters and instructions → real-world compatibility validation → private beta.

Authentication, billing, download allowances, analytics, event administration, public launch infrastructure, and native mobile wrappers are deferred until individually approved. Treat publisher accounts, pricing, retention/expiry policy, map provider, hosting, and the initial supported navigation apps as open decisions unless an approved ADR or issue says otherwise. Do not create speculative implementations for them.

## 10. Repository conventions and commands

These local notes supplement sections 1–9. Follow the owner-approved scope and working promise above if older project materials differ. Phase 01 covers the web foundation and local filename selection only. Phase 02 covers the standalone GPX engine. Phase 03 permits local browser processing and geometry preview only. Phase 04 adds owner-approved, opt-in local unlisted sharing. See ADR 004 and the sharing runbook. Keep all publishing and management local. Obtain explicit owner approval before starting Phase 05.

- Read `docs/ROADMAP.md`, relevant ADRs in `docs/decisions/`, and research in `docs/research/`. Keep the roadmap and assumptions current when scope or evidence changes.
- Keep Next.js in `apps/web`. Import shared packages through their `@ridelink/*` workspace names. Use `packages/gpx-core` for pure GPX logic, `packages/api-client` for portable contracts and HTTP clients, and `packages/database` for server-only database access. The adapter and compatibility directories are reserved for future work.
- Default to synthetic fixtures in `fixtures/gpx/`. Never log filenames, coordinates, file contents, tokens, or private links. Keep credentials server-side.
- Colocate Vitest tests with package code as `*.test.ts`. Put Playwright journeys in `apps/web/tests/*.spec.ts`. Check keyboard use, focus, status announcements, and narrow screens.
- Run commands from the workspace root using Node 24 (`.nvmrc`) and pnpm 12.31.0 (`package.json`). Use `pnpm install --frozen-lockfile` with a committed lockfile. If bootstrapping without one, run `pnpm install`, review the generated lockfile, and commit it. Include lockfile updates with dependency changes.
- Start development with `pnpm dev`. Check liveness with `curl -fsS http://localhost:3000/api/v1/health`. Phase 01 requires no database or environment variables.
- Use `pnpm format` to apply formatting where appropriate. Stop the dev server before building. Playwright starts the production build on loopback port 3100. Use `pnpm start` for manual production checks.

Run the applicable checks in README order. Install Chromium, Firefox and WebKit before the first browser run.

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e
```
