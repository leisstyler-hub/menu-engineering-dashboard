# W&P workbench refinement implementation plan

Owner: Chief. Branch: chief/weigh-pay. Base: d0ed03d43504b267218ace07bb67e7e7743d836d.
Request/admin/release intent: Tyler, Buzz 9cc9024d3fea5429fb3c665d67aeca652b553bd33b9b64f824427b98abacd406; ordinary application release under current governance.

Design: retain the existing session planner, dietary priority and source authority. Dock capacity below the viewport once the selector has scrolled away; compact horizontal temperature groups, upward capacity editor, smaller TACT wheel. Each item contributes one dominant shade; name-based shade refinements remain proposed and never override reviewed or chef-selected color families. Pan drag moves/swaps must fit and preserve temperatures; bay order starts locked and unlock mode preserves whole bay contents. Staff workbook leads with item, pan, count, exact MRN, source serving and placement. Lightning LTO uses whole launch hours 11 AM through 2 PM and a validated off-display replacement. No new dependencies, operational writes, profile persistence or source imports.

- [x] Add failing acceptance coverage for compact dock, shade precedence, drag fit, backup capacity and staff workbook.
- [x] Refine WpCapacity and CSS; remove season preference state and keep dietary priority.
- [x] Refine shade selection, planogram move validation, bay controls and LTO replacement eligibility.
- [x] Format staff workbook and exercise download with the historical missing export chunk blocked.
- [x] Run full repository verify/build and affected W&P browser suite; fresh solo review.
- [x] Update changelog/version/handoff, recheck upstream and release ownership, verify private overlay and prebuilt packaging, stage/verify/promote only with complete evidence.

Rollback: preserve current READY deployment dpl_3fyzxv6cQrUoTYDrCtCVR26ChEkJ; revalidate before promotion. No saved record migration.

## Verification and review

2026-12-22 05:13 UTC: 44 focused logic checks passed. Full repository verify/build passed on base d0ed03d plus candidate edits. All W&P browser suites: 47 passed, five existing actual-catalog/optional tests skipped. Tests intercept all API calls; no canonical-data writes. Direct acceptance covers 390px and 1440px: compact dock with expanded editor above, inherited bay counts, real native pan drag/swap, whole-bay reorder, print HTML, LTO off-display backup and downloaded XLSX while standalone historical export chunk requests are blocked. Workbook exact MRNs and source portions verified. Earlier full gate exposed stale 7px border and pre-portioned-salad test assumptions from prior UI releases; tests now follow the existing 4px style and explicitly opt into served portions.

Fresh solo review traced callers, quantity validation, source/profile boundaries and export layout. Reviewed color families are preserved; rejected pan moves keep the current arrangement. No added dependencies. Existing manual pan position controls retain collision warnings; dragging rejects collisions. Touch users retain position selectors and bay reorder buttons. No independent clearance claimed. Final exact-commit gate, private prebuilt audit and deployment acceptance are still required.

Maximum-capacity acceptance: 40 Ambient slots remain on one horizontal scroll row; compact dock bounds pass at 390px and 1440px. Branch automatic Git builds are excluded because the private overlay is required.

## Released result

2026-12-22T05:25:16.743463+00:00: LIVE application/source `468da00aaf2560942de8ac187b9cef0161b69c23`, version `2026.12.21.002-wp-workbench`, READY deployment `dpl_4TbU5B2FdRoaTvDz2AWcg3WXKqUz`, canonical https://project-d8v25.vercel.app/. Exact full verify/build exit 0; stage and canonical each 96 passed / five optional skipped. Fresh actual-catalog station export passed with exact MRN and source portion on desktop/phone. Settings/order/transfer hashes unchanged (1/123/3). Six quantity packs available; index/main asset hashes match private prebuilt audit. Complete private source archive SHA-256 `bb4e4fdfa51bcfe9741338049eb8ab420b2dd75b60c8fd1a6100e7d7c3a1151a`, 19-file verified overlay. Runtime packaging verified 13 private files with no raw public private files or sensitive placeholders; no standalone station-export chunk. No operational writes. Solo delivery and fresh self-review; no independent clearance claimed. Rollback `dpl_3fyzxv6cQrUoTYDrCtCVR26ChEkJ`. This release record update is documentation only; live application SHA remains 468da00.
