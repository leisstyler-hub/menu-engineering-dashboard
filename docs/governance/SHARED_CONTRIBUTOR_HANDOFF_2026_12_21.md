# Shared contributor handoff - December 21, 2026

## Documentation task

- Requesting/admin authority: Tyler, Buzz event `5e00888b96ee2075c64c2c44be3e83fb846018fd7565e0e7c9b90ab88eb14a39`; provider-independent scope clarified in `24e344a8523d6571d9fe409c7c101833b010ab2a5e14e6125bc7b7e969d64651`.
- Owner: Chief. Branch: `chief/shared-ai-procedure`.
- Base: `40fc84d17a574d2068aa523f85a346e70c567746` from `chief/ssmt-winter-export`. Candidate SHA: resolve the remote branch tip and record that exact SHA in the receiving verification receipt; this file cannot contain its own commit hash.
- Scope: AGENTS.md entry point; GOVERNANCE.md role-based procedure; RELEASE_RUNBOOK.md shared-source checks; AI_HANDOFF.md current-state pointer; this record; CHANGELOG.md process entry; PRODUCT_DECISIONS.md approval record; MISSION_TEMPLATE.md role-based task record; maintenance wording in ADMIN_REGISTRY.md and ARCHITECTURE_RULES.md. Obsolete teams and staffing gates are removed from active instructions and retained in Git history. Admin registry rows are unchanged. The only configuration change disables automatic deployment for this exact documentation branch in vercel.json.
- Publication scope: Tyler requested deployment in event `1a3bef3cdb43311566196d960900bbee955b89a199b1ec1f0ebadc450f4cb020`. Branch publication is the first step; merging/deployment remain pending authenticated private-build packaging and live acceptance. Do not push incomplete public source to main as a deployment shortcut. No application behavior, human permission, private source or operational data change. No private overlay is needed to review these docs.
- Validation: see Chief's exact-commit delivery receipt for actual command results. Do not infer test passes from this planned record. Required narrow checks are changelog timestamp validation, release-workflow verification, diff whitespace and fresh content/link review.
- Receiver action: fetch this branch, inspect its exact diff against the base and record receipt/adoption through a shared PR or committed handoff update. Merge and adoption remain separate states. Do not create a competing permanent procedure.
- Rollback: abandon the unmerged branch; if later integrated, revert the exact documentation commit through the governed release process.

## Separate Winter release

- Owner: Chief. Candidate: `40fc84d17a574d2068aa523f85a346e70c567746`, `chief/ssmt-winter-export`.
- Previously recorded checks: full verification/build and 49 browser checks passed; 19 private overlay files verified. These checks were not rerun for this documentation task.
- Last recorded blocker: private publishing CLI authentication, followed by package inspection, staged acceptance and canonical live verification. Recheck access and production before resuming; this record is not live-state evidence.
- Recorded live rollback: `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw`. Winter ownership remains unchanged; existing release authorization persists. This record is not evidence of a deployment.

## Coordination evidence and remaining limits

Chief fetched and verified `dot/chief-handoff-doc-test-20261221` at `7252b2d263740f3801e18a75248ed6183a8cbf47`: the requested changelog entry plus an exact test-branch deployment exclusion. Its merge base is the Winter candidate above. This proves repository source transfer, not automatic coordination.

Direct AI messaging, automatic notifications and shared private-file access are not verified. At minimum, contributors fetch/read the shared records at the required work boundaries. Private transfers may still require a human until an approved mutually accessible route exists. Do not publish private manifests, recipe content or credentials here. Neither Tyler nor Alex should routinely relay records already accessible through Git.
