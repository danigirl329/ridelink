# Repository guide

| Location               | Responsibility                                                                 |
| ---------------------- | ------------------------------------------------------------------------------ |
| apps/web/app           | App Router pages, layout, design tokens, UI states and versioned HTTP handlers |
| apps/web/tests         | Playwright smoke journeys against the built app                                |
| packages/gpx-core      | Pure GPX-related helpers, currently a filename hint                            |
| packages/api-client    | Portable HTTP client and shared runtime contract                               |
| packages/database      | Server-only PostgreSQL and Drizzle connection factory                          |
| packages/adapters      | Reserved for provider-specific behavior                                        |
| packages/compatibility | Reserved for evidence-backed capability decisions                              |
| fixtures/gpx           | Synthetic test data only                                                       |
| docs/compatibility     | Reproduction records and observed limitations                                  |
| .github                | CI and issue reporting                                                         |

Only directories with executable responsibilities have package manifests. Keep unit tests beside the modules they exercise. Add new packages when there is behavior to test.
