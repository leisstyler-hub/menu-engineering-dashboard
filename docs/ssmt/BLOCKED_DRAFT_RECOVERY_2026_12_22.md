# Blocked device draft recovery

Tyler request `50a756f62cdc1b0de6a167c22a19b6ad82c3a56bf066a3eff54fa27e1e4835e8` authorizes an ordinary app recovery path. Chief owns `chief/ssmt-blocked-draft-recovery`, base `3e590fa587c5fd8e0f82cac31b2c8ec35e4568e1`. Release intended under GOVERNANCE; no remote deletion or production data mutation is authorized.

The device journal deliberately rejects malformed, incomplete or incompatible units. The missing behavior is a safe escape from that rejection. Do not relax validation or presume Alex's/Tamara's exact failed check from a generic error.

Design: after a journal validation failure, offer raw private backup and explicit confirmed set-aside. Hold the existing per-parent Web Locks, require complete same-account units and unchanged raw records, then atomically add an archive wrapper and remove only its captured active records. The wrapper has ownerKey rather than identityKey, preserving originals without reopening them as active drafts. No database upgrade. Other accounts, active tabs, shared data and ambiguous saves already being replayed are excluded from the action. Storage failure leaves the block and originals intact. Archives remain privately downloadable in Drafts & recovery after reload.

Plan:
1. Add isolated browser regressions for malformed drafts, backup fidelity, cancel/confirm, reload persistence, identity/lock isolation and atomic failure.
2. Implement narrowly scoped archive API and recovery dialog; tag journal validation failures and avoid redundant offline reopening.
3. Run complete SSMT and affected browser suites, full repository verification, fresh self-review and independent local-data safety review.
4. Reconcile upstream/live source, verify complete private build, stage and test with intercepted writes, then promote and verify canonical behavior. Record exact source, rollback and limits.

State: implementing. Root cause of the individual device corruption remains unverified; no access to those private browser records.
