# RideLink

A motorcycle route sharing proof of concept. Phase 01 previews the landing page and local GPX selection. Files stay on the device. There is no route processing, storage, sharing or verified app support.

## Run locally

Use Node 24 LTS and pnpm 10.28.2. With nvm and Corepack available, run from this directory.

```sh
nvm install
nvm use
corepack enable
pnpm install
pnpm dev
```

The first install needs registry access. If Corepack is unavailable, install pnpm 10.28.2 directly. Review and commit the generated pnpm-lock.yaml after the first successful install. Use `pnpm install --frozen-lockfile` thereafter.

Open [Home](http://localhost:3000) and [Upload](http://localhost:3000/upload). Run `curl -fsS http://localhost:3000/api/v1/health` to check for `{"status":"ok"}`.

No environment variables or database are required. A future server caller can supply a private PostgreSQL connection string from DATABASE_URL to openDatabase. Nothing reads it today. Keep credentials out of client code and version control.

## Validate

Stop the development server before building. Run from the workspace root.

```sh
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Use `pnpm format` to apply Prettier. Playwright starts the production build on loopback port 3100. Use `pnpm start` for manual production checks on port 3000. CI runs on pushes and pull requests.

See the [vision](docs/product/PRODUCT_VISION.md), [architecture](docs/architecture/ARCHITECTURE.md), [repository guide](docs/architecture/PROJECT_STRUCTURE.md), [stack decision](docs/decisions/ADR-001-TECHNOLOGY-STACK.md), [research questions](docs/research/ASSUMPTIONS.md) and [roadmap](docs/ROADMAP.md).
