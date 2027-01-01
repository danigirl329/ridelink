# Phase 02 GPX hardening review

## XML dependency recommendation

Retain the pinned saxes 6.0.0 for isolated local development. Require a fresh dependency decision before untrusted public ingestion. The first replacement candidate to qualify is sax in strict XML mode. A switch needs owner approval and evidence that the candidate fails closed on malformed documents, preserves expanded names, order and diagnostics, and matches the same limits. This is a source review of alternatives, not a comparative benchmark.

| Candidate                                                                 | Maintenance and security history                                                                                                                                                                                                         | XML and resource controls                                                                                                                                                                                                                                                                                                     | Portability and footprint                                                                                                                                                          |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [saxes](https://github.com/lddubeau/saxes)                                | Archived December 31, 2025. No upstream fix path to rely on. The [DTD issue history](https://github.com/lddubeau/saxes/issues/19) illustrates why RideLink excludes declarations, without implying that historical bug affects this pin. | Non-validating XML reader with strict well-formedness checks and expanded namespace names. Event callbacks allow aborting before the full tree. The library still reads individual tokens before some callbacks fire.                                                                                                         | ISC, one runtime dependency (xmlchars). Typed JavaScript for Node and browser bundlers. Only Node tested here.                                                                     |
| [sax](https://github.com/isaacs/sax-js/releases)                          | Active releases. [Upstream advisory list](https://github.com/isaacs/sax-js/security/advisories) showed no published advisories when checked. This does not establish safety.                                                             | [Event API](https://github.com/isaacs/sax-js/blob/main/README.md) offers xmlns and strictEntities. Keep DTD rejection and external counters. Strict mode promises limited validation. Retest duplicate expanded attributes, undeclared prefixes, illegal characters, entity handling and early abort timing before migration. | [2.x source](https://github.com/isaacs/sax-js/blob/main/package.json) uses BlueOak-1.0.0. No runtime dependencies. Supports Node and browsers.                                     |
| [fast-xml-parser](https://github.com/NaturalIntelligence/fast-xml-parser) | Active 5.x development with a history of [entity expansion](https://github.com/advisories/GHSA-jmr7-xgp7-cmfj) and [repeated declaration](https://github.com/advisories/GHSA-8r6m-32jq-jx6q) advisories. Recheck any proposed pin.       | Standard [ordered-object API](https://github.com/NaturalIntelligence/fast-xml-parser/blob/master/src/fxp.d.ts) separates validation from parsing. Prefix stripping loses namespace identity. Would need scoped URI resolution, coercion disabled and proof of preallocation limits equivalent to our event counters.          | MIT, Node and browser support. Six direct runtime dependencies in the [5.12.2 manifest reviewed](https://github.com/NaturalIntelligence/fast-xml-parser/blob/master/package.json). |

None is being relied upon for XSD validation. Run a differential malformed-XML and namespace corpus, browser bundle tests, license review and a current advisory scan on the exact candidate lockfile before deciding. See [ADR 002](../decisions/ADR-002-XML-PARSING.md).

## Reproduce

After installing the locked workspace, run from the repository root with Node 24.

```sh
node packages/gpx-core/bench/run.mjs
pnpm test
```

The [runner](../../packages/gpx-core/bench/run.mjs) starts a fresh child process per case with a 30-second harness timeout. Each generates a synthetic UTF-8 buffer, warms up with 100 rich points, then forces GC before each of five timed parses. A mismatched result or wrong limiting counter fails the run. The clock includes decoding, XML parsing and normalization, excluding generation, forced collection and geometry analysis. Median heap change is the immediate difference in V8 heapUsed, subject to in-parse GC. Peak RSS is the process lifetime high-water mark including Node, fixture generation, warm-up and all repetitions. Neither measures isolated retained memory. Single-machine results are observations, not service budgets.

Rich inputs have one waypoint, two segments in one track, elevation and time on every point and one vendor extension. Bare point tests use one segment. Byte tests use whitespace padding. Structural tests use opaque children to isolate counters. Warning tests use one extension per track point. The late case adds 18,000 plain points before 1,001 extension-bearing points.

## Recorded measurements

Node v24.24.0, darwin arm64, Apple M3 Pro. 5 samples per case.

| Case                    |   Bytes | Median ms | Median heap Δ MiB | Peak RSS MiB | Result               |
| ----------------------- | ------: | --------: | ----------------: | -----------: | -------------------- |
| rich 100                |    8480 |      1.01 |              0.85 |         84.7 | ok                   |
| rich 1000               |   83090 |      7.12 |              4.90 |        100.2 | ok                   |
| rich 5000               |  414690 |     31.98 |             12.25 |        157.5 | ok                   |
| rich 10000              |  829190 |     62.11 |             30.04 |        216.4 | ok                   |
| rich 19998              | 1658024 |    129.48 |             50.72 |        242.1 | ok                   |
| rich 20000              | 1658190 |    100.11 |             41.78 |        208.1 | elements             |
| points 20000            |  480135 |     48.16 |             22.11 |        203.3 | ok                   |
| bytes 4194304           | 4194304 |     98.72 |              0.08 |         88.8 | ok                   |
| depth 32                |     324 |      0.17 |              0.09 |         81.9 | ok                   |
| elements 60000          |  240137 |     33.91 |             61.08 |        220.4 | ok                   |
| attributes 100000       |  781367 |     62.89 |              6.35 |        122.4 | ok                   |
| attributesPerElement 32 |     357 |      0.16 |              0.07 |         81.8 | ok                   |
| namespaceLength 1024    |    1146 |      0.16 |              0.05 |         82.0 | ok                   |
| warnings 1000           |   74135 |      6.92 |              4.70 |         98.9 | ok                   |
| points 20001            |  480159 |     39.46 |             17.72 |        140.5 | points               |
| bytes 4194305           | 4194305 |      0.02 |              0.01 |         88.8 | bytes                |
| depth 33                |     331 |      0.14 |              0.08 |         81.9 | depth                |
| elements 60001          |  240141 |     33.98 |             61.05 |        220.6 | elements             |
| attributes 100001       |  781375 |     63.30 |              6.39 |        122.2 | attributes           |
| attributesPerElement 33 |     365 |      0.13 |              0.04 |         82.0 | attributesPerElement |
| namespaceLength 1025    |    1147 |      0.13 |              0.04 |         82.1 | namespaceLength      |
| warnings 1001           |   74209 |      7.96 |              4.70 |         99.0 | warnings             |
| late warnings           |  506209 |     50.86 |             25.30 |        205.5 | warnings             |

## Limit interactions and proposal

Keep [all current local ceilings](../architecture/GPX_PROCESSING.md#security-limits) unchanged. Every exact boundary passed and each one-unit overrun hit its expected limit. A point ceiling alone does not predict acceptance.

- Rich inputs use 3N + 6 elements. At 19,998 points that is exactly 60,000. At 20,000 there are 60,006, even though the file is below 2 MiB. The bare case passes at 20,000. Extra metadata further reduces capacity.
- A 240 KB element-dense case reached 220 MiB peak process RSS. Conversely a 4 MiB padded document spent almost 99 ms parsing with very little net heap growth. Preserve independent byte, element and attribute limits. Depth, namespace and per-element bounds also protect work that point counts miss.
- A warning per vendor sample makes a 1,001-point file fail. Warnings occur after tree allocation. Late rejection reached 205.5 MiB peak RSS. Do not raise the warning cap blindly. Review bounded summaries with counts and representative locations before changing loss reporting.
- For an isolated staging trial, propose 2 MiB, 10,000 points, 35,000 elements, 50,000 attributes, depth 32, 32 attributes per element, 1,024 namespace units and 1,000 warnings. The 10,000 rich case uses 30,006 elements and 20,004 attributes, with a 62 ms median and 216 MiB peak process RSS. This leaves some metadata headroom while reducing tree size. These are proposed ceilings only. Trial one parse per worker with a 512 MiB process budget and one-second external deadline. Those margins are hypotheses, not validated isolation or approved policy. Test adversarial mixtures, concurrency, cold starts and device variability before deployment.

## Security findings

Seven new regression cases failed before fixes. The complete [hardening suite](../../packages/gpx-core/src/hardening.test.ts) adds 17 cases.

- **Geometry integrity.** Rebinding or clearing a point namespace, or hiding points inside an unknown wrapper, could connect the remaining neighbors after a generic omission warning. Reject ambiguous matching point names inside skipped route or segment children with INVALID_STRUCTURE. Explicit GPX extension containers remain opaque. No proprietary geometry is inferred.
- **Encoding consistency.** The UTF-8 decoder and XML layer each removed one BOM. The decoder now leaves BOM handling to XML, so byte and string inputs agree on one BOM and reject two.
- **Numeric syntax.** JavaScript trimming accepted nonbreaking spaces and BOMs around decimals. Latitude, longitude and elevation now accept only XML whitespace around the token. Existing range, finite-value and underflow checks remain.
- **Existing safeguards.** Verified rejection of external and internal DTDs, parameter entity declarations, unknown and invalid character references, unbound prefixes and duplicate expanded attributes. A conservative declaration precheck can reject harmless comment or CDATA text. Exact warning capacity succeeds and the next warning fails without returning a partial document.

Before public ingestion, enforce byte limits before buffering, cap aggregate concurrency and isolate synchronous CPU and memory use externally. A timeout on the same event loop cannot interrupt this parser. Test long individual tokens and mixed worst-case loads in that isolation boundary. Review metadata privacy and retention separately. The model intentionally omits extension payloads and unsupported metadata with warnings. Keep original bytes private and separate if approved. Timestamp syntax, XSD conformance, compatibility and navigation fidelity remain outside these tests.
