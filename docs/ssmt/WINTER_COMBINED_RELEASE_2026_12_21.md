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

## December 21 follow-through, 17:54 Pacific

Tyler explicitly requested fix and deploy in event `545566b674c8a2e57014b868d55c8fcc8ebd33ab7752e8d280d5973edfee35ca`. Chief repaired only the browser harness and documentation. Application source and all 19 private overlay candidate hashes remain unchanged from the integrated candidate.

The repairs exercise manual Save Order for each selected cafe/week; retain unsaved drafts across prep-board navigation; mock ingredient-service responses; assert saved historical costs; read Roxanne's separate source workbooks inside its ZIP; use Cricket's approved Sunday drop and available Fresh Five item; and assert both contributors to the combined marinade row. Taco now captures the mock write ledger. No test is skipped and no application behavior was changed to satisfy an old expectation.

Fresh full `npm run verify`, including build, exited 0. The complete four-spec browser gate (Commissary Ordering, Winter export, Centric IDs, Transfer Tool) passed 49/49 and exited 0 against a stable local build with two workers. Commands ran on `48386d7bac5d0dfd1169763ef8f8467aa126c31f` plus the browser/documentation diff committed with this entry; these results do not describe the unmodified parent. Chief performed the repair, testing and fresh diff review solo. Earlier independent source-preservation review remains recorded above.

An earlier browser rerun overlapped the verification rebuild and failed during page startup; it was superseded by the complete stable-build run. The automatic preview-server wrapper also stalled on teardown, so the final run used an explicitly managed local preview server and `PLAYWRIGHT_BASE_URL=http://127.0.0.1:4174`.

Shared `main` was refreshed successfully through the documented portable-Git/OpenSSL path and remains `1b56c84c134b5202faec9840c8a7d5ca67961966`. Vercel project read access confirmed the existing READY deployment `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw`. CLI `whoami` returned logged out. Owner device sign-in was requested in the originating thread; no deployment or production write has occurred. After authentication, still assemble and inspect prebuilt server packaging, perform fresh read-only production reconciliation, stage the release, verify it, promote, and perform canonical acceptance. Do not substitute a public Git-only build.

## Production completion - December 21, 2026

Supersedes the earlier blocked/candidate status: source `503debe290b7c376feed26bba6afef769cd61dfc` plus verified private overlay is LIVE at `dpl_3fyzxv6cQrUoTYDrCtCVR26ChEkJ`. Staged and canonical browser suites each passed 49/49 with isolated API fixtures. Canonical asset hashes and exact deployment metadata verified. One settings record, 123 Commissary records and three transfers reconciled unchanged. Six quantity packs load. Rollback remains `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw`; Centric ingestion is still separate IT acceptance. See AI_HANDOFF.md for the current release and shared-source record. Documentation/main-sync follow-up is separate from deployed application source.
