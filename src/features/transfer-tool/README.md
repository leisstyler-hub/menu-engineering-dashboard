# Transfer Tool handoff

Shared operating configuration is stored in the validated Supabase record `platformMetadata|operations|current`. Transfer unit/profit-center mappings, approved S4 G/L accounts, the Prepared Foods fallback, S4 export version/line limit, and source contracts resolve from that record with an identical bundled read-outage fallback. Live ordinary menu items and Item + Waste costs continue to come from Supabase recipe metadata; the shared operational record additionally projects the reviewed `Commissary Salad Bar` gallon-costing menu. Saved transfers remain separate `transfer|*` records.

## Scope

The Transfer Tool is explicitly labeled `DRAFT`. It builds shared reference transfers for later manual entry in S4; it does not submit, approve, post, or reconcile S4 transactions. A saved Culinary Platform transfer draft can be deleted through a transfer-scoped API action after one browser confirmation.

## Data authority

- Current menu/item selectors and `trueCost` come from the shared Supabase-backed `/api/recipe-library?scope=all` response. New menus/items and changed MRNs follow that catalog; bundled `transferToolCatalog.json` remains historical/reference test data only. Shared-source failure blocks creation/copy/export rather than offering stale selectable items. Ingredient allocation authority below remains separate.
- `Commissary Salad Bar` selector rows come from validated operational metadata version 12. It carries the complete pre-Nov-16 catalog and the new effective-dated workbook catalog; Transfer Tool selection uses the current workbook MRN, order unit and Item + Waste Cost. The full line cost defaults to its shared G/L and remains chef-overridable.
- `public/resources/Ingredient_Costing_9.19.26.xlsx` is the downloadable pricing resource. `scripts/build-ingredient-costing-lookup.mjs` derives the compact server-side lookup at `api/data/ingredientCosting91926.json`; it is deliberately not bundled into the client.
- The lookup reads direct AP/EP ingredient rows, excludes water and ice, and accepts a canonical `Ingredient:` price only when the recipe title matches the row ingredient identity. Food identity ranks before unit convenience; compatible kitchen/metric units and form-limited density measures are converted only after the source is selected. Equally ranked sources that disagree fail closed as `Unknown / Needs review`. Accepted prices retain source recipe MRN/name, worksheet/row, source unit and conversion arithmetic. When no exact source is available, a substitute must share meaningful food identity, cannot rely on supplier/brand words, and cannot contradict the target's product or preparation type. This prevents failures such as canola inheriting a whole sausage-recipe cost, BBQ brisket inheriting beef-pho broth pricing, or pepperoncini matching cornichons because both say American Roland. A conservative earlier tier can derive one price from repeated, stable residuals of flat ingredient-only source recipes where every other component is canonically priced; ordinary menu-row portion costs are never treated as an ingredient price directly.

- Approved substitutions: Arcadian Classic Mix (MRN `118307`) uses Spring Mesclun Mix (MRN `3753`) everywhere in the Transfer Tool, with an explicit raw leafy-greens conversion of `1 cup = 1 ounce`; Blue Cheese Crumbles (MRN `1614`) uses the explicitly flagged Cheddar reference MRN `1639` until a canonical blue-cheese price is available. Frank's RedHot Buffalo Wing Sauce (MRN `7179`) uses its exact canonical Snapshot price with the registered product-specific conversion `1 fluid ounce = 1 ounce`. The generic words `classic` and `buffalo` cannot select a substitute source.
- Repeated item names stay isolated by menu, MRN, and portion.
- Selecting a menu item loads its priced ingredient allocation through `/api/transfer-breakdown`. Every exported ingredient starts with its mapped S4 category code in both S4 G/L fields, and every mapped row exposes an approved-code dropdown when its compact allocation panel is expanded. A chef override changes only that row's G/L classification; the amount and Item + Waste total do not change. Every soup item—identified by its menu or item name—skips ingredient mapping and defaults its full authoritative Item + Waste Cost to one `4111011 — Prepared Foods` allocation, which remains chef-overridable through the same dropdown. The menu card's current Item + Waste Cost is the absolute per-portion ceiling and visible transfer value. When mapped ingredient cost is above it, every mapped allocation is reduced by the same percentage and the original source allocation remains attached for review. When exactly one recipe component remains unpriced, the authoritative Item + Waste Cost remainder is attributed to that component and its existing recipe-mapped G/L. Any other positive amount without an approved automatic G/L defaults to its own visibly labeled `4111011 — Prepared Foods` fallback row. An explicit 404/no mapping produces one full-cost fallback row. Unresolved source details with no remaining dollars stay visible without creating a zero-dollar row. A finite positive Item + Waste Cost is mandatory, and network, malformed-response, or 5xx failures remain blocked rather than being treated as absent mappings. Client and server enforce the approved G/L allowlist and exact equality with Item + Waste Cost.
- Café profit-center snapshots come from `cafeProfitCenters.js`. All current Platform cafés have a five-digit mapping; a future unmapped receiving café still requires manual entry. The departing profit center remains internal because S4 derives departure from the signed-in unit.

## Persistence

Each transfer is one `Transfer` payload in the existing Supabase `app_records` backbone. The physical tool value remains `rotation` for compatibility with the deployed enum; the logical API scope is `transfers` and filters by `transfer|*` record ids. No schema migration is required.

New records use the `createTransfer` API action. Their record id is derived from a case-insensitive, whitespace-normalized title. The endpoint preflights and performs a create-only insert, so database uniqueness on `record_id` is the authoritative global title guard. Existing records use normal upsert. Saved titles are locked. Copy Transfer clears identity, title, and Event ID, resets the date to today, retains stored ingredient allocations, and requires reselecting a legacy line that predates the automatic allocation flow.

Saved-history cards use an explicit `Include in batch export` checkbox. Selected records can be staged and downloaded as one ZIP. Delete requires one `window.confirm` prompt and calls the transfer-only `deleteTransfer` API action; success removes the saved record from history and any batch selection, and resets the editor if that transfer was open.

## S4 export

- `public/templates/ExpenseTransfer_Between_PC_Template.xlsx` is the exact S4 source template. `scripts/verify-transfer-tool.mjs` guards its SHA-256 hash.
- The export code patches only `xl/worksheets/sheet1.xml` with JSZip. It retains the Template and Guidelines tabs and all other workbook package parts.
- One selected item normally expands into one S4 row per ingredient: its mapped G/L code in both S4 G/L columns, receiving profit center, an automatic item-and-ingredient description capped at 50 characters, item count × ingredient allocation per portion rounded to two decimals, and the transfer Event ID (18 characters). An approved Prepared Foods fallback exports exactly one `4111011` row instead. Per-row cent rounding is reconciled within the item so the exported row sum equals item count × Item + Waste Cost exactly and can never exceed it.
- A row with unavailable or conflicting price/G/L evidence remains in the workbook at zero rather than being invented or omitted. Its description begins `NEEDS REVIEW`, its full row is amber, and Prepared Foods `4111011` is used only as the required G/L fallback.
- Each transfer line shows one compact, collapsed allocation summary by default. Expanding it reveals every ingredient, source MRN, G/L, substitute/residual note, original pre-cap cost, proportional adjustment, unresolved component, and reconciliation total. While a positive remainder needs review, the compact amber G/L selector and reconciliation guidance remain visible. After the chef selects a G/L, those review controls and guidance disappear and every completed mapped allocation row receives a light-green approved treatment.
- One transfer may contain at most 450 exported ingredient lines. Text cells are emitted as inline strings, preventing user-entered text from becoming formulas.
- Saved transfers can be selected and downloaded as a ZIP containing one exact-template workbook per transfer. Staging permits Event ID and G/L overrides for that ZIP but does not save records or refresh stored allocations.

## Verification

- `node scripts/build-transfer-tool-catalog.mjs --check`
- `node scripts/build-ingredient-costing-lookup.mjs --check`
- `node scripts/verify-transfer-tool.mjs`
- `node scripts/run-playwright.mjs tests/browser/transfer-tool.spec.js tests/browser/landing-tool-sections.spec.js`
- `pnpm run verify`

The browser suite mocks storage and pricing requests even against production so verification never creates test transfers.
