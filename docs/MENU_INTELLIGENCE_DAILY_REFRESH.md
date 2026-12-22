# Menu Intelligence daily refresh - local release candidate

Current status December 21, 2026: the unchanged approved reference-cache schema and daily flag are activated. First manual official-source collection succeeded with nine BLS series and 32 ERS outlook rows; concurrent calls permitted exactly one collection. Application source `835d528a4ad5081f9c04fabfc4df3e29d41462a8` is LIVE. Scheduled invocation acceptance remains open. See [current release evidence](MENU_INTELLIGENCE_AUTOMATIC_UPDATES_2026_12_21.md). Historical preparation and safeguards below are retained.

Release authorization: Tyler event e73d477616985c97495f1f847672a6225d722c97465b947102de65691c8baed7 approves the proposed deployment, additive cache migration and daily activation. Read-only production schema preflight returned HTTP 401 using the configured Supabase management credential. No migration was applied. The application can publish with its dated bundled snapshot, while daily refresh remains disabled until SQL access and the recovery/privilege gates below are satisfied. Retain this approval for the unchanged scope.

Candidate: 2026.12.05.010-menu-intelligence. Owner: Chief. Base: e9ae3370b02bd0a3eb9f99bf272d8a7eb1a9a32c. This runbook does not authorize production actions.

## Prepared scope

Apply supabase/menu-intelligence-reference-cache.sql only after specific approval. It adds one public-reference singleton table, RLS, service-role-only read/claim/finish RPCs, and no operational-data migration. It has passed isolated PGlite privilege/claim/retention/idempotence tests; deployed PostgreSQL ownership and competing transactions still require validation.

Before applying, verify target project and record a recoverable schema snapshot and current application deployment. Inspect existing object-name collisions and privileges. Apply the reviewed migration as a single transaction. Check anon/authenticated table and RPC access is denied, service access succeeds, and competing service-role claims allow exactly one collector. Keep the feature flag disabled during validation.

After authorized deployment, securely configure CRON_SECRET and MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED=true server-side. Existing Supabase service-role configuration is required; no keys belong in this file or browser. Vercel invokes /api/market-trends-refresh at 14:00 UTC daily (6 AM Pacific standard time / 7 AM daylight time). No new paid service is authorized. Confirm actual plan supports the existing cron schedule plus this job before activation.

Verify wrong/missing cron authorization is denied, one authorized daily claim collects only official public BLS/ERS data, repeat calls do not collect again, and /api/market-trends reports the actual attempt/success timestamps. Source cadence remains monthly/annual; daily checks do not create daily prices. Failed collection retains the last validated public snapshot. A crash after claim consumes that UTC day's attempt; the next day can retry. Browser GETs never collect upstream.

## Rollback

Disable MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED, remove/disable the new cron and restore the prior application deployment. Preserve the additive reference-cache table and observations; no destructive rollback is needed. The app falls back to its validated bundled public snapshot with original collection date. Retain logs and do not claim rollback verified until exercised in the approved environment.

## Authority and limits

GOVERNANCE.md line 15: High-risk data/schema/destructive actions require specific per-action approval and recovery safeguards. Tyler's build and once-daily instructions establish product intent; production schema application and publication remain separate scoped actions. No production SQL, flags, deployment, supplier connection or operational writes occurred during implementation.
