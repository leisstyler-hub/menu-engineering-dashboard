# Governance

## Current policy: solo delivery (approved 2026-10-24)

One task owner carries routine work through investigation, implementation, tests, fresh self-review, documentation and authorized release/production verification. Any authorized AI used by Tyler or Alex may perform this role, regardless of name, model, provider or machine. No standing AI teams, fixed worker roster or mandatory handoffs between named agents are required.

Authority: GOV-2026-10-24, Tyler approval `7504a1f092ceedc3f1ceeb1d1c697833674d807be7398e09e181e75ef6e8d049`; provider-independent collaboration and obsolete-team removal approved December 21, 2026, events `24e344a8523d6571d9fe409c7c101833b010ab2a5e14e6125bc7b7e969d64651` and `dd08e27c74507a1b6176b54eede60454ea2a771ae0e77da58e53fe3a59e5eb39`. Superseded team policies remain in Git history, not the active onboarding path. No actual agent identities are archived or modified by this documentation change.

- **Risk review:** large overhauls or concrete authentication/security, shared operational data, schema, import/integration, source-authority or destructive-action risks require independent review appropriate to that risk. Routine work uses fresh self-review. An unresolved blocking finding remains a stop condition; self-review is never independent clearance.
- **Authority:** ADMIN_REGISTRY.md controls human authority. Existing valid approval persists within its scope. Production publication requires scoped authorization; protected data/schema/destructive actions retain specific per-action approval and recovery safeguards. No-deploy/local/investigation-only instructions remain binding.
- **Evidence:** record exact source, actual checks, acceptance proof, current state and rollback. A pushed commit is not LIVE. Follow RELEASE_RUNBOOK.md and report directly to the requesting admin.
- **Protection:** ARCHITECTURE_RULES.md, approved product decisions, exact MRNs, historical records, recipe privacy and isolated production tests remain binding. No operational data write is authorized by a process update.
- **Documentation:** the task owner maintains the affected instructions and handoff records. Follow [CHANGELOG_STANDARD.md](docs/governance/CHANGELOG_STANDARD.md) for every meaningful application or governance change; the separate Buzz Changelog is retired. Follow [the culinary Tags standard](docs/governance/WP_CULINARY_PROFILE_STANDARD.md) on shared item additions/updates, preserving reviewed classifications and identity links.

## Shared contributor coordination (approved 2026-12-21)

Authority: Tyler's authenticated instructions `c4efa52920af21f33299b769b634c1327637ad4c680faef86270983148e705f4`, `24e344a8523d6571d9fe409c7c101833b010ab2a5e14e6125bc7b7e969d64651` and documentation request `5e00888b96ee2075c64c2c44be3e83fb846018fd7565e0e7c9b90ab88eb14a39`. This extends current solo delivery to any authorized contributing AI, independent of agent name, model, provider or machine. It does not change ADMIN_REGISTRY.md, release authorization, required risk review or protected data rules.

- **Implementing owner:** any authorized contributor may investigate, build, test, document and complete scoped authorized releases. Record the actual owner per task; Chief is not a permanent release bottleneck. Existing valid authorization persists within its scope; do not request duplicate approval. New protected actions retain their specific approval requirements.
- **Shared record:** use a shared repository PR or committed handoff record, linked from AI_HANDOFF.md. Include requesting admin/authorization reference, scope, owner, branch, base and candidate SHA, changed files, checks actually run, blockers, private dependencies and release state. Never put secrets or private recipe content in a public record. Fetch and inspect current shared records at task start, before integration and before release; do not assume local main matches production.
- **Parallel work:** use separate work branches/worktrees, preserve other contributors' work and retrieve available commits directly. Tyler and Alex should not routinely relay details already available in the repository. The receiver records exact-commit and required-private-file verification before declaring a handoff complete. This receipt is not an additional independent-review gate for every routine solo task.
- **Release coordination:** name one release owner for overlapping production work in the shared record. Either contributor may own an authorized release. Before publishing, the owner rereads the record, upstream and actual deployed source; reconcile changes or conflicting ownership before proceeding. An unacknowledged ownership claim is not a lock. Other contributors continue non-conflicting implementation. Current assignments belong in AI_HANDOFF.md, not permanent policy.
- **Reproducible source:** before deployment, push intended shareable source and identify required private dependencies through a verified manifest of relative paths, source provenance and SHA-256 checksums. Keep sensitive manifest details and source archives in approved private storage; public records contain only safe references/status. Transfer missing private files through an approved private route. No source-incomplete deployment or silent substitution of old files. Record exact source plus overlay provenance, deployment ID/URL, acceptance evidence and rollback after release.
- **Access and escalation:** verify the shared record is readable by both sides. Do not claim direct messaging, background monitoring, automatic notifications or shared private access until demonstrated. Escalate only unavailable access, private transfers lacking an approved shared route, unresolved product decisions or actions outside existing approval. No AI inherits credentials or human authority from its display name or owner.
- **Protection:** retain ARCHITECTURE_RULES.md, exact MRNs, historical records, recipe privacy and required independent risk review. Never test writes against canonical SSMT or real saved menus/orders. This procedure authorizes no operational data change.

## Parallel delivery and task-specific review direction - December 25, 2026

Tyler directed Chief to review the Eastside Deli withdrawal itself and fix coordination so agents can build together without losing data (Buzz events `d94e916452b89949d724af7d7895615de9cc233a1f69442085b831c4e108ba1f` and `80b6c5c7c618ac2eed5ebc03856972589f66a7e8663a927633ce6267da5addfd`). That is a task-specific direction; report the actual self-review and do not describe it as independent review. Preserve specific production-data authorization, fresh backups, guarded writes, tests and rollback.

An unrelated isolated test build is not a general hold on another contributor's authorized release. Record each owner, source, scope, active hold and rollback in the shared handoff, and check current main and canonical deployment before treating a historical hold as current. Keep separately approved changes and production-data corrections separate. Contributors may continue non-conflicting work; reconcile overlapping release sources and private dependencies before publication. Do not ask a human to repeat existing scoped authorization or to relay information that contributors can retrieve from the shared record.

## Admin Roles

Roles, not individuals. ADMIN_REGISTRY.md defines current human authority; no agent instruction may designate one person as the sole authority by assumption.

- **Registered Admin** — a human authorized to approve product/business decisions (e.g., new culinary rules, new data-source authority) that agents cannot approve on their own.
- **Requesting Admin** — whoever originates a mission request to Chief. Recorded per-mission in the `REQUESTING ADMIN` field of [MISSION_TEMPLATE.md](MISSION_TEMPLATE.md).
- **Admin of Record** — whoever explicitly approved a mission's scope in-thread. Recorded per-mission in the `ADMIN OF RECORD` field. A mission may not proceed past scoping without one.
- **Release-Authorized Admin** — a human designated as `Release-Authorized = Yes` in [ADMIN_REGISTRY.md](ADMIN_REGISTRY.md). A merge or deployment requires explicit approval from one of these individuals. GitHub permissions, repository ownership, and Buzz channel roles do not satisfy this requirement. Approval must explicitly authorize the specific merge or deployment; The release owner will not infer approval from casual phrasing such as "fix it" or "make it happen."

Who currently holds each role is recorded in [ADMIN_REGISTRY.md](ADMIN_REGISTRY.md), not here — this file defines the roles and what they authorize; the registry defines who holds them, and changes independently of this document.

## Default Deployment Intent

For ordinary app changes requested by a **Release-Authorized Admin**, the request is deploy-intended by default. The task owner plans one continuous path from scoped implementation through review, verification, authorized production deployment, live verification and final reporting without asking for a second `deploy` message after development is complete.

This default exists to reduce handoff stalls and usage dead-ends. It applies only when the Requesting Admin is also Release-Authorized and the request is an ordinary app fix or feature. It does not apply when the admin explicitly says `do not deploy`, `local only`, or `investigate only`.

The release owner must still stop before merge/deploy when there is a real safety blocker: failed review or verification, dirty or widened scope, missing credentials or tooling failure, conflicting admin instruction, data/schema/destructive production risk, source-authority change, or production-data change. High-risk production data/schema/destructive actions require explicit per-action approval even when the requester is Release-Authorized.


## Small changes

Use a short record of objective, owner/branch, scope, acceptance checks and release intent. Do not create extra staffing or signoff gates for a documentation correction or narrow routine fix. Risk exceptions still require appropriate independent review. Preserve existing valid evidence, resolve substantive failures and follow the release runbook.

## Entry point

Every contributor starts at [AGENTS.md](AGENTS.md). Current task and release assignments are recorded in [AI_HANDOFF.md](AI_HANDOFF.md) and linked shared records; they are not permanent agent roles.
