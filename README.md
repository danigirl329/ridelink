# RideLink

RideLink previews motorcycle GPX files locally. Choose or drop a .gpx file on [Preview GPX](http://localhost:3000/upload). Try [mixed.gpx](fixtures/gpx/mixed.gpx) for tracks, route hints and a waypoint or [disconnected.gpx](fixtures/gpx/disconnected.gpx) for gaps. Pan, zoom and switch between kilometres and miles. The preview uses a geometry-only grid with no road tiles. Selecting a file never uploads it. Explicit publication is available only through the [localhost sharing prototype](docs/architecture/SHARING.md). No destination support is verified.

Read the [local preview decision](docs/decisions/ADR-003-LOCAL-PREVIEW.md) and [GPX processing profile](docs/architecture/GPX_PROCESSING.md) for limits, privacy and browser requirements.

## Run locally

Use Node 24 LTS and pnpm 12.31.0. With nvm and Corepack available, run from this directory.

```sh
nvm install
nvm use
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

The first install needs registry access. If Corepack is unavailable, install pnpm 12.31.0 directly. Use `pnpm install --frozen-lockfile` to reproduce the locked workspace.

Open [Home](http://localhost:3000) and [Preview GPX](http://localhost:3000/upload). Run `curl -fsS http://localhost:3000/api/v1/health` to check for `{"status":"ok"}`.

Preview requires no database. For local sharing, follow the [PostgreSQL setup, migration and management commands](docs/architecture/SHARING.md#local-setup). Use the compiled application with RIDELINK_LOCAL=1, a dedicated local DATABASE_URL and `pnpm local`. Only this launcher enables publication at http://127.0.0.1:3100. Keep secrets out of source control. Run `pnpm rides cleanup` regularly while the local environment is configured.

## Validate

Stop the development server before building. Run from the workspace root.

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium firefox webkit
pnpm test:e2e
```

Use `pnpm format` to apply Prettier. Playwright starts the production build on loopback port 3100. Use `pnpm start` for manual production checks on port 3000. CI runs on pushes and pull requests.

See the [vision](docs/product/PRODUCT_VISION.md), [architecture](docs/architecture/ARCHITECTURE.md), [repository guide](docs/architecture/PROJECT_STRUCTURE.md), [stack decision](docs/decisions/ADR-001-TECHNOLOGY-STACK.md), [research questions](docs/research/ASSUMPTIONS.md) and [roadmap](docs/ROADMAP.md).

### Repeat the REVER preview comparison

Run `pnpm dev` and open <http://127.0.0.1:3000/upload>. Choose Static Track, then replace it with Turn-by-Turn. Keep private exports outside Git and use preview only. Expect one track for Static and zero for Turn-by-Turn, with two waypoints in each. For the [observed pair](docs/research/EXPORT_PROFILES.md), compare the 8,155 track points against 8,155 embedded samples and two route points. Look for about 143.92 km in both detailed paths. The separate 13.22 km estimate only joins instructions. Toggle miles and inspect bends. Unsupported payloads may prevent sharing even when the path is visible. See [ADR 005](docs/decisions/ADR-005-EMBEDDED-GEOMETRY.md).
