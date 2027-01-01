# Source observation and touring load

Owner report from one Calimoto GPX 1.1 export. RideLink preview succeeded for one track, one segment, 8,155 track points, zero routes and zero waypoints. Reported distance was 89.40 miles and elevation ranged from 620 to 1,217 feet. One metadata omission warning appeared. Document and track names, author information, an application link and a timezone-offset metadata timestamp were present. No source file, personal labels or real coordinates are reproduced here.

The centralized source registry also recognizes [REVER](EXPORT_PROFILES.md) alongside the exact creator string `calimoto gpx export (https://calimoto.com)`. This is self-reported text. Missing or different values are unknown. The private artifact row retains the parsed creator and original bytes preserve the XML spelling. Import behavior, destination support and real-world navigation fidelity are unknown. This observation is not a specification of every export.

## Synthetic publication benchmark

Run `node apps/web/local/benchmark.ts` with Node 24 from the root. Three fresh child processes per case on Node 24.24.0, macOS arm64, Apple M3 Pro. Times include launch, IPC, parsing, analysis, serialization and validation when possible. They exclude HTTP, PostgreSQL and filesystem publication. Synthetic points use one track with elevation and time except the bare last case.

| Points | Input bytes | Median ms | Outcome           |
| -----: | ----------: | --------: | ----------------- |
|  8,155 |     685,168 |       182 | Validated         |
| 15,000 |   1,260,148 |       265 | Validated         |
| 19,998 |   1,679,980 |       305 | Validated         |
| 20,000 |   1,680,148 |       175 | Input element cap |
| 20,001 |     740,185 |       125 | Input point cap   |

Denser touring exports can exceed a limit even well below 4 MiB. Generated labels can also exhaust the output element budget. Preserve the existing ceilings pending broader representative testing and approval. See [hardening findings](GPX_HARDENING.md).
