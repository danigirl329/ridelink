# ADR 002 — XML parsing for the local GPX engine

Phase 02 implementation decision. Reassess before exposing an upload boundary.

Use [saxes 6.0.0](https://www.npmjs.com/package/saxes) (ISC, bundled TypeScript declarations) and its single runtime dependency xmlchars 2.2.0. Namespace-aware events preserve order and enable early counting. The parser does no network I/O. A small internal tree separates XML handling from GPX rules and costs memory proportional to the bounded input. The CommonJS library works in Node and is a candidate for browser bundling, which remains untested.

The [upstream repository](https://github.com/lddubeau/saxes) is archived. This is a maintenance risk. Pin the version for reproducible local testing, reject DTDs before parsing, fail on XML errors and keep adversarial regression tests. Review maintained replacements and advisories before handling public uploads.

[fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser) (MIT, active releases, TypeScript support, Node and browser) offers ordered output. Its object-oriented parsing path would require extra namespace resolution and work to enforce our limits before building the result. Browser DOMParser would require another implementation for Node and materializes the entire DOM before application checks. No comparative throughput benchmark has been run. No GIS framework is needed for spherical measurements.

[Phase 02 hardening review](../research/GPX_HARDENING.md) compares maintained alternatives and recommends retaining the local pin pending a separate pre-ingestion decision. No dependency change was authorized.
