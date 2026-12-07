# Dawson SSMT regional menu release evidence — 2026-12-06

## Scope

- Authoritative presentation: `api/neighborhood-rotations/templates/dawson-warehouse-menu-2026-12-07.pptx`
- Source identity: `8b44509e3e7fe486f45d6525ccc2036b7e4c788156161ffcdf40dddcff1f72be`
- Candidate: `2026.12.06.012-dawson-ssmt-regional-menus`
- Enrichment: exact SSMT MRN string only; no item-name or numeric-MRN fallback.
- Pricing areas: North/South/East → SEA, LAX → LAX, SNA3 → SNA.
- Unmatched/ambiguous output: operator-authored item name plus `ENTER DESCRIPTION HERE`, `KCALS`, `PRICE` in the template's existing styled destinations.

## Data authority and safety

- The server loads the shared SSMT workspace through `storedWorkspace()` and never exposes service credentials to the client.
- Selected text is replaced in place; unselected content and non-text presentation XML remain unchanged.
- Shared operational metadata version 56 records the connection and fallback policy.
- No Culinary Tags item profile is added or changed by this release; it reads existing SSMT identities and linked regional pricing only.

## Verification

- Focused exact-MRN/template test: 14/14 passed.
- Operational metadata contract and changelog timestamp checks: passed.
- Full repository verification: passed outside the restricted Windows process sandbox; 111 preverify tests, 146 SSMT/commissary tests, 2 input-performance tests, every scripted data contract, and the production Vite build passed. The initial sandboxed run was blocked by Windows `spawn EPERM` before affected tests executed.
- Required Neighborhood Rotations browser suites: 52 passed and 2 explicitly historical tests skipped. The repository wrapper currently mishandles workspace paths containing spaces on Windows; the same two required specs were run directly against the local production preview and passed.
- Seven-slide rendered packet inspection: passed locally; visible source layout, typography, colors, spacing and peripheral content preserved.
- Production deployment: commit `86862ec`, live version `2026.12.06.012-dawson-ssmt-regional-menus` at `https://project-d8v25.vercel.app`.
- Supabase operational metadata readback: exactly one approved record, `platformMetadata|operations|current`, source `supabase`, metadata version 56.
- Live Dec. 7 packet: HTTP 200, 2,191,697 bytes, seven-slide authoritative template SHA `8b44509e3e7fe486f45d6525ccc2036b7e4c788156161ffcdf40dddcff1f72be`, submitted-rotation source and SEA pricing area.
- Live exact-MRN coverage: 15 matched, 4 unmatched, 1 of the unmatched set ambiguous, and 1 matched row missing SEA price. Safe-placeholder rows visible in the generated packet are Monster Meatloaf, Stuffed Squash, Succotash and Mushroom Pecan Rice Pilaf. Teriyaki Bacon Burger is the matched item without SEA price. No name fallback or guessed value was used.

## Rollback

Restore the preceding deployed commit and operational metadata version 55. The authoritative PowerPoint remains unchanged and reusable. No database schema rollback is required.
