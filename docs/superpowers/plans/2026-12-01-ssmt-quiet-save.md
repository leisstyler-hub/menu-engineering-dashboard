# SSMT quiet saving implementation plan

Owner: Chief. Branch: chief/ssmt-save-compression. Base: d9b4de575cbcc45e33b8c2083e7ae458f1cfff4a.

Goal: preserve pending work automatically and safely reconcile concurrent edits with a small truthful status indicator.

Spec: `RESEARCH/SSMT_QUIET_SAVE_RESEARCH_2026_12_01.md` in Buzz workspace; Tyler authorized build in event 5243ca1ec713a1e38d9138b93d68ead301e303060d6ce254e273954b08907956.

Architecture: transactional device drafts and immutable pending commands; server applies guarded field operations to the latest authoritative workspace using existing permission/shape checks and atomic backups. Additive receipt migration commits deduplication and history together. New protocol is disabled until migration and scoped release are approved. Legacy clients retain CAS guards.

Constraints: no production writes, no reseeding, exact string MRNs, no implicit conflict winners, account-bound drafts, preserve two-minute shared timer and immediate manual Save. User-cleared browser data/device loss cannot be guaranteed recoverable while offline.

Review focus: nested row identity/order; shared pricing and modifier dependencies; concurrent edits during acknowledgment; lost response/restart; account changes and storage failures.

- [x] Add failing merge tests, then guarded diff/reconciliation module. Test different menus/fields, deletion/edit, ordering, duplicate IDs, unsafe paths and dependencies.
- [x] Add failing API and isolated database tests, then command endpoint, receipt migration, replay validation and bounded CAS retry. Test permissions, receipt atomicity, duplicates, ambiguity and old clients.
- [x] Add failing journal/controller tests, then IndexedDB durable draft/outbox and account-bound save coordinator. Test restart, immutable retries, quota failure and newer edits.
- [x] Integrate editor recovery, pending-generation status, reconnect reconciliation and narrow conflict resolution. Add browser acceptance at desktop/mobile with synthetic intercepted storage only.
- [x] Run full package verification and applicable browser suites; fresh self-review and independent persistence review. Update handoff/changelog/version and commit with verified runtime attribution. Report exact candidate state; no deployment or migration execution without specific release authorization and recovery safeguards.

Ledger: Existing worktree is isolated and initially clean. Direct git fetch failed with SEC_E_NO_CREDENTIALS; use repository repair helper before concluding upstream unavailable. Implementation will remain gated if migration is not installed.

Resume 2026-12-01: existing implementation recovered at 7ff5781. Acknowledgment/edit race reproduced and fixed with presented-snapshot deltas. Independent risk review found missing server dependency enforcement; required guards are now validated and covered by endpoint/merge regressions. Full package verify passed (74 preverify, 138 package tests plus guards/build); isolated PostgreSQL transaction checks passed. Final quiet browser 9/9 and opening/session 18/18. Broad browser comparison: candidate initially 307 passed/29 failed/7 skipped, baseline 299 passed/28 failed/7 skipped; 28 names match. The additional old false-Saved assertion was corrected to pending status and its entire 18-test suite passed. Documentation and commit remain final steps. No production actions.

Final ledger: implementation, fresh self-review, documentation and checks complete. Source review findings resolved by owner with regressions; no unqualified independent clearance asserted. Candidate remains build-only and gated off. Baseline browser failures remain a release limitation, and production migration/activation requires specific approval and backup safeguards. Dependency added to locked dev dependencies rather than relying on disposable scratch. The current shared node_modules junction was preserved; SQL verification used a test-only module resolution override.
