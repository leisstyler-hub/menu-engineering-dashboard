# Combined Winter export release candidate

Owner: Chief. Branch: `chief/ssmt-winter-export`. Release authorization: Tyler Buzz event `9f4a65ec0fb0e9d1e8279a33d60d84552f2ed4e6cf9f867e3373bdcdf27c43ad`. Status: LOCAL CANDIDATE; NOT DEPLOYED.

## Source and private inputs

Combines Winter commit `a133e2528cebc397f8fd45ef6bd416b9a03c50a4` and public recovery `01a6fa6e4bda8d6699c8209bc8bff1ebf6313011`. Recovery represents private live source `29d724f09f6a1f6f67894fadd196c7270852551e`; do not claim the public commit alone reconstructs production.

Tyler supplied the private overlay in Buzz event `dade2db268946eeea5c194ec8be03ed9ab74d6cb906942cb092057498db6547f`. Archive SHA-256: `218c96cd1939a0fad4411fa672d9915f0dc647ca50473dc0e106eb0a33c717d7`. Verified exact 19-file allowlist, byte lengths, SHA-256 and Git blob identities against both manifest and recovery record. Original archive/overlay preserved privately on Chief's machine. No credentials or environment files were requested or restored.

Private inputs stay ignored and outside public Git. Eighteen remain byte-identical; only the private shared-resource discovery test changes its five-pack expectation to the six packs in the actual source. The original and candidate manifests retain the exact old/new identities. The public rotation guard now checks the recovered picker expression behavior rather than matching obsolete source text. Independent review approved source preservation and this guard change; it did not independently execute tests.

## Verification

Full `npm run verify`, including build, passed on the combined working tree based on HEAD `a133e2528cebc397f8fd45ef6bd416b9a03c50a4`; do not attribute it to that unmodified commit. Transfer recipe tests: 66 passed after the expectation correction. Winter export and Centric ID save/reload tests passed on desktop and phone using intercepted APIs. Broader Commissary browser gate has failures under investigation; release is blocked until disposition is supported by evidence.

The initial shell-based browser runner unexpectedly launched 462 tests, producing failures under 16 workers; it was stopped. The explicit Node Playwright CLI runs the intended suites with two workers. No canonical production writes were made by these local tests.

## Release boundary

Public recovery and integration branch auto-deployments are disabled. Never push the overlay or use an ordinary Git-only deployment: it lacks required files. Assemble a private build from the exact public commit plus verified overlay, inspect client output and server dependency packaging, preserve the complete candidate privately, then use a prebuilt release.

Vercel MCP confirmed canonical production still READY at `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw`. Keep that deployment as rollback; public main `1b56c84` is older than current live behavior. The available local Vercel CLI has no authenticated login; its automatic device-login attempt was stopped. No new deployment or main push occurred. Actual Centric ingestion remains an IT acceptance limit.

## Browser gate disposition

The explicit four-file run executed 49 test bodies: 39 passed and 10 failed, all failures in `tests/browser/commissary-ordering.spec.js`. The process was interrupted after bodies finished because teardown did not exit; this is not a green suite. The Winter and Centric desktop/phone cases and all Transfer cases passed. A separate recovered-backend run passed 20/20 tests covering receipts, weekly digest, cutoff, Balti Pilot and migration guards.

Independent diagnosis found missing transfer-breakdown fixtures (separate-delivery and locked Dawson), stale automatic-save expectations (Roxanne, Fresh Five and fixed weekday plates), a historical-cost assertion expecting current catalog cost instead of saved cost, an undefined `writes` test variable in Taco, and a Roxanne station assertion predating its approved Salad Bar. Grill prep output still requires investigation. These diagnoses do not waive failures; fix/retest the harness without changing approved application behavior before publication.

Private input provenance and browser/backend/full-gate logs are retained in the workspace work log. Vercel CLI authentication and a verified prebuilt packaging path remain separate release requirements. Existing deployment approval remains recorded; no new approval is needed for the same scoped release.
