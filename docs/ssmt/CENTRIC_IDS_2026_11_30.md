# SSMT Centric ID round trip — 2026-11-30

Approved design: Tyler event ab0020822a7bf67b02c252a46862f5d666940ecdb62a985ce1ce12b829371146, following 6fa1798d and 0d058d62 in SSMT Work.
Owner: Chief. Branch chief/ssmt-centric-ids. Base e950b296ebcda102521bf29ba94ba57e911082ba.

## User path

SSMT → Menu Selector / New Menu → select menu → Import Centric IDs → choose the Centric .xlsx → inspect matched identities, missing records and conflicts → Apply matched IDs → Save SSMT workspace.
Items, groups and modifier choices show check/cross ID presence. Hover provides identity detail; the import preview displays full IDs for phone/desktop inspection. ID presence is not proof of Centric acceptance.

Import attaches identity metadata only, scoped to the local destination menu. It preserves separate Centric id, posid and unique_id strings, exact MRNs, current prices, history and existing assignments. Parent relationships constrain matching. Items require exact nonblank MRNs and corroborating names. Conflicting MRNs/IDs, multiple candidate identities, stale previews and unsupported multi-menu/station hierarchy block attachment. The initial importer accepts one Centric brand/menu without SSMT submenu memberships; other menu exports retain their existing submenu hierarchy.

The saved Centric ticket name can be an older alias: source menu may match either that field or the exact SSMT menu name; the brand must still match. No name field is rewritten. Divider IDs anchor category identities across renames. Identity maps are bound to destination menu ID and local item/group/choice IDs, so new independent copies cannot inherit valid destination identities.

Export uses the eight reference sheets, fixed regional column order, reference glossary/styles/widths, numeric prices/flags, exact MRN text, destination IDs and relationship endpoints. Unknown N/A calories export blank. Unresolved references, ambiguous names, contradictory values or names for one destination ID and changed attached MRNs block export rather than producing guessed mappings. Optional properties absent from SSMT stay blank. Attached records leave unsupported active/featured/incremental flags and modifier quantity-surcharge defaults blank, so a price update does not reset existing Centric settings. Layout template was reused from the earlier aa161871 candidate, not its application state.

## Evidence and limits

Baseline full npm run verify passed at e950b29. Updated SSMT suite 106/106; isolated desktop/390px upload/apply/save/reload/export and account/reuse/modifier suite 54/54 before final doc/version changes. Full final verification and committed release evidence are recorded in the workspace work log.

A source-derived isolated projection of the supplied BladeRunnerfinal.xlsx produced 103 local identity references, zero missing/conflicting matches, exact entity ID sets (1 brand, 1 menu, 5 categories, 7 items, 14 groups, 42 modifiers), all 102 relationship ID pairs and header parity. This proves workbook round-trip behavior, not matching against the saved menu or acceptance by Centric.

Independent review found three concrete issues: item MRN fallback, conflicting names for one shared modifier ID and ambiguity on a reused group's later parent. Each has a RED→GREEN regression test and was fixed; Chief verified the full SSMT suite afterwards. No second independent clearance is claimed.

## Actual saved Blade Runner reconciliation

GET-only snapshot revision a4f9620fe553a149257e8aa831d45b8ac2c4d19a1b0ac90a88be10a26ffd0126 was saved locally with exclusive creation and JSON readback verification. Source-backed match preview finds 99 local identity references, 13 missing local mappings and zero unmatched distinct source entities. Missing local references include Add Side (Deli), Toasted and their choices under different parent items. These remain explicit; SSMT relationships are not rewritten.

Blocking MRN conflict: add avocado (vn) is MRN 16043 in Centric; four saved choices use MRN 277 (Sunshine Noir Burger Make It Better / Make It Mine and Precinct Po'Boy Make It Better / Make It Mine). Two other saved avocado choices already use 16043. No MRN correction or production attachment is authorized by this evidence.

No production workspace writes occurred. Before direct attachment: resolve the exact MRN/parent differences with Tyler, regenerate a current preview, retain a verified backup and use immediate scoped approval plus revision-guarded update. Application rollback is e950b29 / Vercel dpl_4bfEUaCwm4XCedc2vfHDKb9ooCk6. Actual Centric import acceptance requires IT to perform a controlled import.
