# Blocked device draft recovery

## Release instruction after timing report

Pre-publication recheck found newer READY Tuscan release `7aec0dc04e62dd06d356a33fd5fe4c888ef4d40c` / `dpl_6DZm3Twh2nfaPMLBRpo7yBMd9oQQ`. Preserve it by merging its source and records; final recovery version is `2026.12.22.003-ssmt-draft-recovery`. The reviewed SSMT implementation is unchanged. Rebuild/audit at the integrated source, which supersedes the earlier candidate SHA for publication. This latest deployment is the rollback baseline.

Tyler explicitly instructed **push live** in authenticated event `e51f397622d58e5e5b377279a9d202ec3f29b53b92f698f24b0866d0d9723674`, after receiving the full timing-failure report. Proceed with this specific candidate, retaining the failed timing results as a scoped release exception. This supersedes the earlier timing-only hold below; it does not change test thresholds, claim full verification passed, waive data-safety review or authorize production workspace writes. Chief owns staged acceptance, promotion, canonical verification and rollback. Application source remains `fb85f266ae47b0b1b3a3969a84fcf757acdd93e6` with verified private inputs; later commits contain records and an additional role-path test only.

Tyler request `50a756f62cdc1b0de6a167c22a19b6ad82c3a56bf066a3eff54fa27e1e4835e8` authorizes an ordinary app recovery path. Chief owns `chief/ssmt-blocked-draft-recovery`, base `3e590fa587c5fd8e0f82cac31b2c8ec35e4568e1`. Release intended under GOVERNANCE; no remote deletion or production data mutation is authorized.

The device journal deliberately rejects malformed, incomplete or incompatible units. The missing behavior is a safe escape from that rejection. Do not relax validation or presume Alex's/Tamara's exact failed check from a generic error.

Design: after a journal validation failure, offer raw private backup and explicit confirmed set-aside. Hold the existing per-parent Web Locks, require complete same-account units and unchanged raw records, then atomically add an archive wrapper and remove only its captured active records. The wrapper has ownerKey rather than identityKey, preserving originals without reopening them as active drafts. No database upgrade. Other accounts, active tabs, shared data and ambiguous saves already being replayed are excluded from the action. Storage failure leaves the block and originals intact. Archives remain privately downloadable in Drafts & recovery after reload.

Plan:
1. Add isolated browser regressions for malformed drafts, backup fidelity, cancel/confirm, reload persistence, identity/lock isolation and atomic failure.
2. Implement narrowly scoped archive API and recovery dialog; tag journal validation failures and avoid redundant offline reopening.
3. Run complete SSMT and affected browser suites, full repository verification, fresh self-review and independent local-data safety review.
4. Reconcile upstream/live source, verify complete private build, stage and test with intercepted writes, then promote and verify canonical behavior. Record exact source, rollback and limits.

State: implemented and release blocked. Root cause of the individual device corruption remains unverified; no access to those private browser records.

Application candidate `fb85f266ae47b0b1b3a3969a84fcf757acdd93e6`, version `2026.12.22.002-ssmt-draft-recovery`. Integrated the newer deployed Balti source `57c0bd31f981ed616ea987567d111ce64a8d634d`, preserving its original authorship. The regenerated private catalog and all 13 runtime private files match deployed function bytes; all 19 private inputs are verified and excluded from public Git. Recovery implementation is unchanged by this integration. Follow-up records/tests are separate from the build source.

Independent local-data source review identified two issues: JSON arrays can carry extra private properties, and malformed delta contents can throw an untagged error. Both were corrected with direct regressions; re-review found no remaining concrete source safety blocker. The reviewer did not independently run browsers.

Checks at the candidate source: private production build passed; private preparation and all four isolated Menu Intelligence artifact checks passed. Full verify reached 196 passing SSMT/Commissary-cutoff tests, then failed its existing 16 ms synchronous-edit budget (47.1 ms median). All remaining 45 verification commands passed separately; this does not make full verify green. A clean control copied from current live source also failed that budget locally. The control's test/session/merge/dependency files match candidate content after line-ending normalization. No thresholds or tested edit logic were changed.

The original 48-browser run passed 45 and failed three timing assertions; a serial quiet-save rerun retained those failures (desktop/phone frame medians around 18 ms against 10 ms, native edit 6.6 ms against 5 ms). At exact application candidate source, all 45 non-timing browser checks passed; excluded timing checks remain blockers. One added Chef/Admin regression also passed, with desktop/phone screenshots inspected, private backup fidelity, retained archive and zero shared writes verified. Its test-only follow-up does not change application code.

No staging or promotion was attempted. Vercel sign-in is restored; credentials are no longer the blocker. Current live/rollback remains `dpl_Cb3tER4Pw6sMn3UDL8TeV9xn4GDV`, source `57c0bd31f981ed616ea987567d111ce64a8d634d`. Shareable recovery branch only; do not advance main or call the controls live until the failed timing gates are resolved and staged/canonical acceptance passes. This task has not cleared any real user's draft or written canonical SSMT.

Read-only operational checks: one settings record and four transfers retained hashes. There were 125 Commissary records before/after, with intervening record changes observed during work; no unchanged-order claim or actor attribution is made. All browser write workflows intercepted APIs. Evidence retained privately under workspace `WORK_LOGS/SSMT_DRAFT_PRIVATE_RELEASE_2026_12_22/` and `WORK_LOGS/SSMT_BLOCKED_DRAFT_RECOVERY_2026_12_22.md`, including exact build, functional browser, failed full verification and baseline-control logs. Preserve both deployed caches and real browser storage.

Next: resolve the timing gates, recheck upstream and live source, complete exact verification, stage with the verified private overlay, run no-write acceptance, promote and verify canonical behavior. No further feature or deployment approval is needed within this scope; a release gate remains unmet.
