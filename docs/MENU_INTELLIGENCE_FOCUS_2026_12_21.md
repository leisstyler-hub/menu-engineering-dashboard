# Menu Intelligence focus implementation plan

Owner Chief; branch `chief/menu-intelligence-focus`, base `f678b47455e47d585636c0a78ae6c6e1baf288d7`. Tyler approved the assessment/design in event `1199bfe2cd8046fdcd3d8516d9abb565136cdb953c00685d94a6e1903e3634bd`. Routine UI release intent applies. Existing isolated worktree and verified private overlay are reused.

Goal: Pairwise leads menu decisions; full market history has one destination. Preserve exact ingredient overlap, source distinctions, source dates, original observations, recipe privacy and operational records.

Approved design: overview retains menu cards/statistics/reuse rankings with compact category movement; Pairwise details lead with ingredient evidence and contextual history links; Market Trends holds the full chart/time controls/ERS outlook. Keep essential qualifications visible, move technical diagnostics into details. Category/pair navigation carries scope and offers a return to the original comparison. Changing source/RA scope invalidates prior pair navigation. Commodity portfolio also currently repeats full history; remove that repeated panel while retaining its distinct ingredient-distribution controls and links to Market Trends.

Implementation uses existing React components and local navigation state, with no new dependency, API, schema, collector, source-authority or shared-data change. One owner performs implementation and fresh self-review; independent review is not required for this scoped presentation change. Rollback is live daily-update source `835d528a4ad5081f9c04fabfc4df3e29d41462a8`, deployment `dpl_DbrF5U8meVfYjdFZJRzx1XRo8QZB`.

- [x] Add desktop/phone acceptance proving no default history chart, contextual category navigation, return-to-pair and scope reset; observe red.
- [x] Update overview, Pairwise/portfolio links and Market Trends, preserving full-history exploration and source evidence.
- [x] Update affected browser expectations and run the complete Menu Intelligence/Pairwise package browser suite. Update version/changelog/shared handoff and approved product decision.
- [ ] Fresh diff review, exact committed full repository verify/private build, isolated artifact preparation and overlay audit. Recheck upstream and production, push source, stage verified complete output, then canonical read-only acceptance and record reconciliation.
- [ ] Publish actual source, checks, solo status, live evidence, rollback and remaining scheduler limits to Tyler.

Status: implementation complete; 57 local browser checks passed using the final local production build. Desktop/phone screenshots inspected. One focused external code review found a return-metric bug, now fixed and covered by observed red-to-green acceptance; no remaining concrete source blocker. Exact committed full verification/private build and staged/live acceptance remain pending; no release claimed.

Review ruling: contextual links resolve the full current pair record before navigation; names alone would lose overlap/shared-count fields on return. Desktop/phone acceptance now asserts exact 33% and shared-count preservation. Pantry/source coverage qualifications remain visible; only release identifiers and grouping explanation are collapsed. These are correctness/authority safeguards within the approved design.
