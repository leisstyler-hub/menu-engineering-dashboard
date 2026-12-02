# Quiet SSMT saving candidate

Owner: Chief. Branch: `chief/ssmt-save-compression`. Build authorization: Tyler `5243ca1ec713a1e38d9138b93d68ead301e303060d6ce254e273954b08907956`, continued by `2bc618afe0c84b9d8407a69a365361d2fe4772958f09aed6bbaa73b81932e43b`.

The candidate protects pending edits in account-bound IndexedDB journals, preserves immutable request identities across ambiguous failures, and applies guarded field changes to the latest Supabase workspace. The existing two-minute shared-save cadence and immediate manual Save remain. Different menus and independent fields reconcile automatically; genuine competing values require a focused choice. Linked pricing, modifier, workflow and ordering conflicts retain both versions for review. No automatic winner is inferred.

## Authority and compatibility

`ssmt|workspace|current` remains the only authoritative workspace. Device journals are private recovery copies, not another shared database. MRNs remain exact strings. Server receipts, workspace changes, backup and audit commit atomically through `ssmt_commit_command`, which wraps the existing CAS-protected RPC. Existing clients retain revision protection. Required dependency guards are validated server-side before accepting new commands; clients cannot omit those checks. Authentication, membership, role/admin, complete shape and opening/Experience validators still apply.

`SSMT_QUIET_SAVE_ENABLED` defaults off. Preparing this code and SQL does not execute the migration or authorize production activation. Existing behavior continues while disabled. Recovery requires a browser with IndexedDB and Web Locks. Device loss, browser data clearing and operating-system failure before a draft transaction commits cannot be guaranteed recoverable. If protection fails, the editor keeps the current draft visible, blocks sending an unprotected command and presents an actionable notice.

## Verification

- `npm run verify`: full repository checks and build.
- `node scripts/run-playwright.mjs tests/browser/ssmt-quiet-save.spec.js --workers=1`: synthetic intercepted APIs only; two users, same-value conflict choices, restart, lost responses, offline restart/reconnect, account separation and quota failure.
- `npm run verify:ssmt-database`: in-process PostgreSQL engine with synthetic data and no network client. Verifies replay, membership, CAS, receipt failure rollback, backup/audit counts and grants. Install locked development dependencies first. For a workspace using shared dependency junctions, `SSMT_TEST_DEPENDENCIES` may name an absolute module-resolution file under a separate installed test dependency directory; normal clean installs need no override.
- `tests/ssmt/quiet-*.test.mjs`: exact identifiers, duplicate IDs, ordering/deletion, field/dependency conflicts, immutable retry, acknowledgment/edit interleaving and recovery.

Independent review identified a stale-editor acknowledgment race and optional caller guards. Both were reproduced with failing tests and corrected. This statement records the findings and fixes, not an unqualified independent approval. Final check counts and baseline comparison belong in workspace `WORK_LOGS/SSMT_QUIET_SAVE_BUILD_2026_12_01.md`.

## Proposed production sequence, not executed

1. Recheck upstream, source review and all acceptance evidence. Pin approved app SHA and current deployment/rollback SHA.
2. Obtain specific authenticated Release-Authorized Admin approval for this additive migration and activation. Immediately before any canonical write, verify a fresh backup, exact canonical revision and a rehearsed revision-guarded recovery path. No production test saves are permitted.
3. Apply only `supabase/ssmt-quiet-save.sql`. It adds two protected tables and a service-only RPC; it does not rewrite existing workspace data. Verify grants/RLS and RPC installation with read-only inspection.
4. Publish the approved app with the flag off. Confirm exact deployment READY, assets and isolated browser acceptance.
5. Activate only under the approved scope after migration verification. Confirm real save receipts through actual authorized work, without synthetic production records. Preserve older-client CAS checks.
6. Monitor conflicts, receipt replay and draft-protection failures without logging workspace or recipe content.

## Rollback and retention

Disable activation to stop advertising the new protocol to newly opened editors. Already open quiet-save editors will retain their pending commands and surface pending status if the endpoint is disabled. Keep receipt/conflict tables and backups; dropping them would destroy deduplication/recovery evidence. Restore the pinned prior app only after pending device drafts are accounted for and a recovery-capable path is retained. Turning the flag off alone is not proof that every device queue has drained. Do not clear device journals, delete receipts, reseed data or force a stale workspace snapshot.

The isolated activation-pause rehearsal checks a committed command whose response was lost, later device edits, disabled command submission, tab closure, journal retention, reactivation and receipt replay. The corrected candidate inspects existing account-bound journals even while activation is off: pending work opens in its protected session with pending status instead of silently entering the legacy editor. Fresh legacy users do not create a draft database during inspection. Keep the recovery-capable app and additive schema installed during a pause; restore activation through the approved recovery process to reconcile pending drafts before considering an older app. Do not interpret an older app's saved status as confirmation that device journals are drained. This rehearsal does not establish fully disconnected page loading: the offline scenarios keep application assets and authentication fixtures available while workspace/save requests fail.

Receipts contain compressed workspace snapshots and conflict rows contain private edit evidence. Retention and storage sizing need an approved policy before any cleanup; deleting a receipt while an offline client can replay it would break idempotency. No retention cleanup is included in this change.

## Neighborhood declaration comparison

Tyler identified the prior multi-user declaration and redundant-mapping issues in `bd26864bf23cd710fe210a1812ef24d0caacb0590181aaf201b0b0410f812408` and `ccc9926cbf3266d6642d15d9f8d4b819f608579ddbfdfd59f4373b89a200c29d`. Current Neighborhood code serializes one declaration into a parent/child record family and mirrors writes through Supabase/Smartsheet. Its July fixes establish shared-data authority over stale browser cache and deterministic header/child precedence. Those lessons support one SSMT authority, stable row identity, protected pending edits and save-ID deduplication. They do not prove an identical root cause or authorize changes to Neighborhood declarations. No Neighborhood code changes are included.
