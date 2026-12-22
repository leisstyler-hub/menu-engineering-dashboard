# Production source recovery: December 21, 2026

**Status: recovery only. Do not merge or deploy this branch.** Alex Neuse, Registered and Release-Authorized Admin, requested a dedicated source recovery branch with no production action. Chief remains the integration and release owner for Winter export.

## Source to deployment

| Role | Exact local source commit | Vercel deployment |
| --- | --- | --- |
| App cited in the request; prior known-good | `8a8afe5c50f46695a8522646c82fdfff0d041000` | [`dpl_y3kHe6DLS8hKxEcqF3TyaxqbAt3v`](https://vercel.com/tylerl-s-projects/project-d8v25/y3kHe6DLS8hKxEcqF3TyaxqbAt3v) |
| Canonical production at recovery | `29d724f09f6a1f6f67894fadd196c7270852551e` | [`dpl_7gYRtcG51v4xguF92P6y74fG5Tqw`](https://vercel.com/tylerl-s-projects/project-d8v25/7gYRtcG51v4xguF92P6y74fG5Tqw) |

GitHub main was `1b56c84c134b5202faec9840c8a7d5ca67961966` after fetching. Chief's untouched branch `chief/ssmt-winter-export` was `a133e2528cebc397f8fd45ef6bd416b9a03c50a4`. Both Vercel deployments reported READY; the API exposed no Git-source SHA for either direct prebuilt deployment. The visible version string is unchanged across them and is not proof of source. The named isolated build directories were produced from Git archives of the respective commits. For each deployment, five returned Vercel content IDs matched the corresponding archived build files byte for byte at the content-hash level. The API file manifest was partial. This does not assert that every build artifact or environment setting was independently compared. A rejected intermediate Pilot deployment is not part of the recovery target.

| Deployment | Compared build file | Local SHA-256 |
| --- | --- | --- |
| `dpl_y3kHe6DLS8hKxEcqF3TyaxqbAt3v` | `transfer-breakdown.js` | `43840138ccb64afd202af9878a5c745ffda90fdd5e7e2d7626b542d5f0a18b32` |
| `dpl_y3kHe6DLS8hKxEcqF3TyaxqbAt3v` | `CommissaryOrderingTool-CnoJgAqL.js` | `5a173dc5ccbc80ad85629b00a16533eab541afdaa97450c4de2de292e38d5e61` |
| `dpl_y3kHe6DLS8hKxEcqF3TyaxqbAt3v` | `NeighborhoodRotations-BHOqH7Uj.js` | `bcfa1c1839405ae4ca09ebfa9d7443ad4d90cf207b76c7caea96f591811b01a1` |
| `dpl_y3kHe6DLS8hKxEcqF3TyaxqbAt3v` | `index-C8nfpYP_.js` | `441e6686d9e54f25ab79082d0c790a0f87cd46293c8ce12193bd8e6d7b254901` |
| `dpl_y3kHe6DLS8hKxEcqF3TyaxqbAt3v` | `index.html` | `1c265234af9e968479f9bc492a0ffc9ccab45df1d7e48e61e466cc1ae39be92c` |
| `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw` | `transfer-breakdown.js` | `43840138ccb64afd202af9878a5c745ffda90fdd5e7e2d7626b542d5f0a18b32` |
| `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw` | `CommissaryOrderingTool-DAHlYFJn.js` | `f1a1df3507c99080b67d4c57131e7b3051a3f02acf9cdc16a4c68d4577d30243` |
| `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw` | `NeighborhoodRotations-B85FifvW.js` | `34eb5b80a2f349bc10fc9091fab42dd3ef0e72427abbfea893901c55878e374b` |
| `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw` | `index-cLMYBTTX.js` | `2ad7c775fa775ef80a3ff9ba1a57e32b75394c80f42928e50a788933ac947a3d` |
| `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw` | `index.html` | `f25f30bfe3fd716377630b7a1023fb49dfd5392c4c3f00b8bd229e220094f780` |

## Contents and limits

Recovered code includes ordered ingredient transfers and workbook export, scoped recipe selection and review handling, Gemini composed-plate costing, Cricket Grill onion and finished coleslaw handling, manual-save receipts, protected weekly recap and drafts, the Dawson cutoff exception, and Balti Pilot visibility and Cricket-only routing. Standing order storage and production data were not changed during this recovery. Existing dirty worktrees and untracked assets were not reset, stashed, or added to this branch. Chief's Winter export files were not integrated.

The GitHub repository is public. The branch starts at the fetched public main, **not** at either private release commit. It contains source copied from the verified live source tree where safe, fresh sanitized handoff/changelog notes, and a branch-specific automatic-deploy disable rule. It intentionally omits private data-bearing files and tests. Restoring these requires an already authorized copy of the exact local source or an approved private delivery channel. Never fill the omissions with fake production fixtures, commit the private inputs here, or infer that this branch is the same as either deployment.

## Private overlay manifest

These are Git object IDs from the current private source. On Carlton, the exact trees are pinned in local-only refs `dot/local-only-verified-balti-pilot-20261221` and `dot/local-only-prior-catalog-build-20261221`. Do not push those refs. No raw inputs, backup order records, workbook, PDF, environment file, credentials or private attachment were pushed.

| Relative path | Reason withheld | Git blob ID |
| --- | --- | --- |
| `api/data/baltiPilotQuantityPack.json` | Recipe pack | `7a628a2b10ac88f1a40be1884a4febc220c4d0d1` |
| `api/data/coreRecipeQuantityPack.json` | Recipe pack | `7e9405a0bffd3a6f2b6c77add96e462d3be38454` |
| `api/data/eastSideRecipeQuantityPack.json` | Recipe pack | `788cff5890347037a87e8762f09a900e1dde3095` |
| `api/data/globalRecipeQuantityPack.json` | Recipe pack | `af3bf06661bd0ca49fc1c344f0ff27899a62aec5` |
| `api/data/ingredientMappingMaster.json` | Ingredient costing and recipe references | `f49fad9b18a4e2f23ca1cf597297452dafde9f27` |
| `api/data/peripheryRecipeQuantityPack.json` | Recipe pack | `95c6ea293e1f45fe4330cee5bf83cbc4f370de44` |
| `api/data/targetRecipeQuantityPack.json` | Recipe pack | `44489b2649966cb85e6ab1150640e81e542b7e28` |
| `api/data/targetSaladBarIngredientLinks.json` | Private source mapping | `5e531581928d06f01e5d5e97022f15bb841c09ff` |
| `api/_lib/baltiPilotCostEvidence.js` | Inline source-backed ingredient rates | `f099cb1e6566b51ee360c7980035362cfc304937` |
| `api/_lib/cypressTransferSpec.js` | Inline recipe quantities from private captures | `e8ed65800c61728bbe3610c22a0a7f00fac9b124` |
| `api/_lib/reviewedTransferRecipeEvidence.js` | Inline full recipe breakdowns | `b9b763be77d8a812926772c915f1bffdfbd6e797` |
| `lib/commissaryWeeklyDigest.js` | Private delivery configuration | `da88569184dea56a2febdf730f5b291a871d2332` |
| `src/features/commissary-ordering/baltiPilotCatalog.js` | Generated recipe portion and costing evidence | `df6d22085038fa871291b342322c722bb60f0353` |
| `tests/balti-pilot-cost-evidence.test.mjs` | Private cost fixtures | `52b448bf9de04965c947c2ca2cb5001870efee21` |
| `tests/commissary-weekly-digest.test.mjs` | Private delivery fixture | `359f5eb15b101663c99477006fa0de50f05f0f4d` |
| `tests/global-recipe-quantity-pack.test.mjs` | Private recipe fixture | `fbcef3633f2ece4c86c030977495e3764c213c85` |
| `tests/ingredient-transfer-reference.test.mjs` | Private price and recipe fixtures | `2e2e558d73535e288064fc9dfcdda32d7ff6ce9d` |
| `tests/shared-recipe-quantity-packs.test.mjs` | Private recipe fixture | `0775c31c12df14f3fdd7c45ba3a6359ef8643f27` |
| `tests/transfer-recipe-drilldown.test.mjs` | Private recipe fixture | `d48eee4c1879045c318c0bc52f5fb3958bf5c99a` |

## Next release

1. Fetch shared main and confirm the live deployment and active owner again. Chief should integrate the Winter change separately and review overlap on a private candidate with the exact overlay present.
2. Verify the combined candidate using isolated fixtures and a fresh read-only settings/order check. Do not execute production data migration or canonical SSMT writes as a test.
3. Assign the current shared version sequence and update the Changelog and handoff; push the exact safe release source to the authorized shared destination before deployment. Use private build inputs only through a reviewed delivery mechanism and record their hashes. If the exact complete source cannot be shared privately, do not replace production.
4. Build from the identified commit and record the source SHA, build fingerprint, deployment ID, actual workflow verification and rollback. The production build at recovery was `dpl_7gYRtcG51v4xguF92P6y74fG5Tqw`; the preceding known-good deployment was `dpl_y3kHe6DLS8hKxEcqF3TyaxqbAt3v`. Neither was changed for recovery.

## Checks actually run

- On the exact current live source, ran the repository's full `pnpm run verify` command in an isolated archive. It stopped at the focused transfer suite: **65 passed, 1 failed**. The discovery test still expects five quantity packs; the live resolver now reports six, including Balti Pilot. Later release gates did not run as part of that command. Update the private fixture expectation and rerun the full gate before any integration release.
- During the earlier live release, separately ran 59 focused transfer and receipt tests, the Commissary model verification script, a simulated mobile Save Order test, and read-only live transfer checks. These are historical release evidence, not a full green recovery gate.
- The public recovery branch passes changelog timestamp verification, a source-manifest check, and a scoped staged whitespace check. The only default whitespace warning is an inherited extra blank line at EOF in the byte-identical cutoff schedule. Exact application verification requires the private overlay; do not publish this branch.
- Read-only canonical check: the live app serves `index-cLMYBTTX.js` and `CommissaryOrderingTool-DAHlYFJn.js`; approved Commissary settings are readable. No canonical mutations or new deployments were made during recovery.
