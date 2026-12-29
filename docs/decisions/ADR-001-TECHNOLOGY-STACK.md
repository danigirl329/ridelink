# ADR 001 — Technology stack

Accepted for the proof of concept. Dependency resolution still needs a connected validation run.

We need a web-first prototype with reusable route logic and a small operating footprint. Use a pnpm workspace, Node 24 LTS, strict TypeScript, Next.js App Router and React. A modular monolith keeps deployment simple while explicit imports expose coupling.

Tailwind tokens and native HTML cover current controls. Consider shadcn/ui when richer accessible interactions warrant it. Zod checks contracts at runtime. PostgreSQL and Drizzle are selected for future relational metadata. File storage is undecided.

Use Vitest for fast portable tests and Playwright for production browser journeys. ESLint, Prettier and GitHub Actions enforce consistency. Source packages rely on a TypeScript-aware consumer. Publishing standalone JavaScript or adding native build tooling is deferred.
