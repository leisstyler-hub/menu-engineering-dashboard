# Release Runbook

## Ownership and authority

Any authorized contributing AI may own a release. Follow GOVERNANCE.md and ADMIN_REGISTRY.md. One task owner handles routine delivery end to end; independent review is required for the documented risk exceptions, not as a standing team gate. Existing scoped authorization remains valid. Protected production actions still require specific approval and recovery safeguards.

Ordinary application work requested by a Release-Authorized Admin is deploy-intended unless explicitly limited. Stop for failed substantive checks, conflicting instructions, widened scope, incomplete source, disputed release ownership or missing access. No identity or repository credential grants human approval authority.

## Current routine release sequence

1. Record requesting admin/authorization, owner, scope, branch, base and exact candidate SHA in a shared record linked from AI_HANDOFF.md. Fetch upstream and inspect other active work. Reuse the prepared worktree for an existing candidate.
2. Confirm complete reproducible source: pushed shareable code plus verified private dependencies with private manifest/provenance. The owner must have all required files. Do not use a Git-only build when a private overlay is required. Inspect client outputs and server packaging for unintended exposure.
3. Complete implementation, required checks, acceptance proof, fresh self-review and risk-appropriate independent review. Reconcile AI_HANDOFF.md and CHANGELOG.md. Never label self-review as independent clearance or bypass an unresolved blocking finding.
4. For overlapping production work, establish one release owner in the shared record. Immediately before publishing/promotion, reread that record, upstream and actual deployed source. Reconcile changed source or conflicting ownership first. An unacknowledged record entry is not a lock. Other contributors may continue non-conflicting builds.
5. Preserve a known-good rollback deployment/source. Use governed publication mechanics with the required private source. When staging a prebuilt production release, verify the staged build before promotion; then confirm READY, exact source/overlay provenance and canonical production behavior. A push, unchanged version string or green build alone does not prove LIVE.
6. Record and report the exact result, checks and limits. On a failed release, preserve evidence and use the authorized rollback path when appropriate. Do not claim completion while required live acceptance is outstanding.

## Verification

- Private prebuilt releases require a real local dependency installation from the unchanged lockfile. After `vercel build --prod`, run `npm run prepare:private-prebuilt`. This materializes only packages already traced into each function, rejects conflicting aliases, and verifies all four Menu Intelligence functions outside the checkout with network and native binaries blocked. Ancestor dependency resolution is not deployment evidence. Staged Linux acceptance remains required.

- Application changes require the full repository verification/build gate (`npm run verify` or the repository's equivalent package-manager command), plus the affected browser/integration suites and actual acceptance workflow. Record the exact HEAD and any working-tree changes that produced each result.
- For user-visible behavior, include a direct automated acceptance test; a text-match check or unrelated suite is insufficient. Run the complete affected package suite. Neighborhood Rotations includes the specs identified in AGENTS.md; other tools require their matching suites/guards.
- Production verification follows ARCHITECTURE_RULES.md. Never test writes against canonical SSMT, real saved menus or orders. Use intercepted APIs or isolated test storage for write workflows; canonical checks remain read-only.
- Documentation-only work uses relevant documentation/link checks, changelog timestamp validation, release-workflow checks and fresh diff review. It needs no application version bump or full app test rerun unless behavior changes. This exception does not prove a new private build or a deployment safe; packaging and live checks remain required when publishing.
- Before pushing a handoff/no-deploy branch, verify its deployment exclusion. Main may trigger production automatically; do not use a main push as a shortcut around staged/private-build requirements.

## Shared records and final report

Use [shared contributor coordination](GOVERNANCE.md#shared-contributor-coordination-approved-2026-12-21). Every meaningful application or governance change gets a concise Culinary Platform CHANGELOG.md entry under docs/governance/CHANGELOG_STANDARD.md. The separate Buzz Changelog is retired.

Report to the requesting admin in the originating thread: exact state (local, committed, pushed, staged, READY, LIVE, blocked or rolled back), source SHA/version and private provenance as appropriate, shared record/repository/app/Vercel links, Supabase link when relevant, checks and acceptance evidence, solo versus independent review, rollback and unresolved limits. Record request/pickup, commit, publish and acceptance times plus elapsed time; use N/A for steps not performed. Never fabricate another agent's clearance.

Deployment commands are documented in docs/DEPLOYMENT.md. Current private-source constraints in AI_HANDOFF.md take precedence over older Git-only shortcuts. Automatic Git deployment from main is disabled in vercel.json while required private dependencies remain outside Git: synchronize shareable source to main, then publish a verified complete prebuilt release through the authorized owner. Do not re-enable source-only builds until a reviewed private-dependency delivery path exists. Keep historical release evidence intact. Superseded staffing policies remain in Git history and are not current release gates.
