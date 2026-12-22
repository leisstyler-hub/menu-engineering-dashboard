# Agent Instructions

These instructions apply to every authorized AI contributing to Culinary Tools for Tyler or Alex, regardless of name, model, provider or computer. Use repository instructions as the common source; local tool instructions should point here rather than maintain a conflicting copy. Access and credentials must be configured separately.

## Read before work

1. [ADMIN_REGISTRY.md](ADMIN_REGISTRY.md): human authority.
2. [GOVERNANCE.md](GOVERNANCE.md): solo ownership, shared contributor coordination and risk review.
3. [ARCHITECTURE_RULES.md](ARCHITECTURE_RULES.md): technical and data protections.
4. [PRODUCT_DECISIONS.md](PRODUCT_DECISIONS.md): approved behavior and rejected alternatives.
5. [MISSION_TEMPLATE.md](MISSION_TEMPLATE.md): concise task record.
6. [RELEASE_RUNBOOK.md](RELEASE_RUNBOOK.md): source, checks, publication and rollback.
7. [AI_HANDOFF.md](AI_HANDOFF.md) and its current shared records: owners, branches, release state and blockers.
8. [CHANGELOG.md](CHANGELOG.md) and [CHANGELOG_STANDARD.md](docs/governance/CHANGELOG_STANDARD.md): change history and reporting.

Fetch current shared work at task start, before integration and before release. Never assume local main equals production. Apply [shared contributor coordination](GOVERNANCE.md#shared-contributor-coordination-approved-2026-12-21). Neither Tyler nor Alex should routinely relay records already available in the repository. Do not claim automatic coordination or private access until verified.

## Deliver the task

One owner investigates, implements, tests, self-reviews, documents and completes authorized release verification. There are no required standing AI teams or named-agent handoffs. Obtain independent review for the concrete risks listed in GOVERNANCE.md. Keep actual task/release ownership in AI_HANDOFF.md or its linked record.

Work in an isolated branch/worktree; preserve unrelated work. Do not infer Git authorship, co-authorship or signing identity from the requester; follow runtime identity and applicable attribution rules. Never invent approvals or evidence. Never test writes against canonical SSMT or real saved menus/orders. Supabase remains primary shared storage; browser localStorage is not operational authority.

Update AI_HANDOFF.md and CHANGELOG.md after meaningful changes. Update GOVERNANCE.md and/or PRODUCT_DECISIONS.md for process or product decisions. Change src/shared/appConfig.js when live app behavior, UI, data flow or user-facing version changes; documentation-only work does not require a version bump. Apply the culinary Tags standard in docs/governance/WP_CULINARY_PROFILE_STANDARD.md to shared item additions/updates.

Run the required checks in RELEASE_RUNBOOK.md. Neighborhood Rotations changes include `node scripts/run-playwright.mjs neighborhood-rotations` and `node scripts/run-playwright.mjs reinvent-submit-recall`, with production writes blocked as required by ARCHITECTURE_RULES.md.

Deployment mechanics are in docs/DEPLOYMENT.md, subject to current source/overlay constraints in AI_HANDOFF.md. OTHER_CODEX_MASTER_PROMPT.md and historical team rosters are not onboarding instructions. Superseded policy remains in Git history.
