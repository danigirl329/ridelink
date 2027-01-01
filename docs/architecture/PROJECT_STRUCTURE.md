# Repository guide

| Location               | Responsibility                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------- |
| apps/web/app           | App Router pages, layout, design tokens, UI states and versioned HTTP handlers          |
| apps/web/app/upload    | Selection lifecycle, local processing worker, projection and interactive Canvas preview |
| apps/web/local         | Opt-in Node listener, isolation, storage, ride lifecycle, CLI and integration tests     |
| apps/web/tests         | Playwright smoke journeys against the built app                                         |
| packages/gpx-core      | Bounded GPX parsing, canonical model, analysis and filename hint                        |
| packages/api-client    | Portable HTTP client and shared runtime contract                                        |
| packages/database      | PostgreSQL connection, sharing schema, migration and transactional repository           |
| packages/adapters      | Reserved for provider-specific behavior                                                 |
| packages/compatibility | Reserved for evidence-backed capability decisions                                       |
| fixtures/gpx           | Synthetic test data only                                                                |
| docs/compatibility     | Reproduction records and observed limitations                                           |
| .github                | CI and issue reporting                                                                  |

Only directories with executable responsibilities have package manifests. Keep unit tests beside the modules they exercise. Add new packages when there is behavior to test.
