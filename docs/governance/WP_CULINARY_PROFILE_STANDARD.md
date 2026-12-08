# Culinary Tags standard

## Food color requires a hue - December 5, 2026

Tyler instruction `46617f20245541ee4896b245d8d4889932a5de0062d56fffd26adfcbb42e4578`: Bright and Muted modify a named food color; neither is a complete color profile alone. Preserve one displayed shade per food. Pho and Andes companion corrections use the existing exact-MRN audit descriptions and retain brightness modifiers. New inferred hues remain Chief Planning, without claiming human tasting or shared Supabase persistence. Valid reviewed shared colors retain precedence. Incomplete brightness-only shared colors use an exact companion correction when available, otherwise remain Needs review; never invent a hue from brightness alone.

Authority: Tyler, Buzz event e3be88ea82f08707037255b28858011fb27a04ba2887cfcee611379262f17461, October 30, 2026. Applies to Chief, Donnie and anyone adding or updating shared Supabase menu items.

## Required on every addition or update

Include the item's culinary profile in the change review and import dry run. Complete every field with supported values or an explicit Unknown / Needs review status. Do not invent classifications to pass a completeness check. Do not call an item import complete while its profile is silently absent. Existing reviewed values are preserved unless specific evidence supports a reviewed change.

| Field | Controlled values / rule |
|---|---|
| Profile version | `1` legacy; `2` TACT companion/application profile, as defined below |
| Identity | Existing item key plus exact text MRN and compatible portion; preserve menu memberships |
| Service placement | Hot, Cold, Ambient; multiple allowed when reviewed; otherwise Unknown |
| Cuisine Tag | Approved cuisine/pillar vocabulary; specific cuisine only with evidence; Unknown if unresolved |
| Culinary role | Proteins, Starches / grains, Vegetables, Sauces / dressings, Toppings / garnishes; Unknown for unresolved classifications |
| Seasonality | Spring, Summer, Fall, Winter, Year-round; multiple allowed; Unknown is distinct from Year-round |
| Flavor | Bright, Savory, Spicy, Rich, Herbal; multiple allowed; Unknown if unsupported |
| Texture | Crunchy, Creamy, Fresh; multiple allowed; Unknown if unsupported; expand vocabulary through a recorded revision |
| Premium highlight | Yes, No, Unknown; a culinary merchandising designation, not proof of demand |
| Review status | Proposed, Reviewed, Needs review |
| Provenance | Source file/hash or source record/version; proposed derivation; reviewer and date for Reviewed values |

Preparation area alone never certifies service temperature or safe ambient display. Name-based inference remains Proposed. No dietary taxonomy expansion is required. Recipe documents and methods remain private. Pan estimates may use food-specific source portion volume paired with source weight/cost and documented pan capacity/fill assumptions, per Tyler November 2 approval. Label these estimates; measured pan yields remain separate. No generic volume-to-mass assumptions.

## Persistence and compatibility

Approved profiles belong in a versioned Supabase-backed domain linked to existing identities, with a defined import round-trip. Do not put business metadata into arbitrary source fields, rename item keys, regenerate MRNs or overwrite historical data. The current smart builder's bundled candidate evidence and session proposals do not establish that profiles have been persisted or reviewed in Supabase.

Until the shared profile storage/API contract is approved and deployed, item updates must carry a companion profile manifest and explicit persistence status. Record unresolved profiles as a follow-up; never imply that the candidate layer is canonical shared metadata. Any shared-schema or production-data change needs the specific approval, independent review and recovery safeguards required by GOVERNANCE.md and ARCHITECTURE_RULES.md.

## Required checks

Before an item update is published, check profile field coverage, allowed vocabulary, exact identity/portion links, conflicts, preserved reviewed values and source provenance. Verify library cards, menu membership, W&P and relevant downstream selectors against isolated data. Diff operational and profile changes separately; report all unresolved fields. Never hide or remove existing records merely because they are absent from a file. Never verify by writing canonical SSMT.

After approved production application, read back the affected item/profile records and record counts, exceptions and relationship checks. A dry run or app deployment alone does not prove a successful Supabase import.


## W&P planning extension - Tyler November 3, 2026

Authority: original request `206635fcaa07a294b17554b80cf9d49f1f0f851aec58279e62df5d2edc04b7ed`, support `54ac413a0eb4a2199cdfef762016c916f5344f012093a5d9101784f8312a8b52`, reference-range extension `4f0cb50c24b0cd0d439799cb221db9ce13bd533fefb5752b157db3c79785b4db`, and build authorization `666d1d9e93383309d0db4242b48e7738f1d14b84542bbaecfae6725df223a8a4`.

Track temperature-control requirements separately from service placement. Ingredient/cooking/texture keywords do not certify ambient holding; salads default to Proposed Cold unless exact recipe service evidence supports Hot. Ambiguous warm-salad names remain unresolved. Surface conflicts with Reviewed classifications without rewriting stored source values. Add proposed food type, protein family and service format to planner-derived metadata. These fields do not change the existing shared profile schema or establish shared persistence.

Explicit source volume can support labeled pan-serving estimates without mass. Compatible serving cost can support cost totals; missing mass leaves weight-dependent sales/food-cost fractions incomplete. Chef quantity forecasts support portions and source-compatible cups. Individual fixed-price foods retain their original qualification boundary.

Tyler's chef-reported Butter Chicken full 4-inch pan range is 21 lb 3 oz to 24 lb 12 oz. It may serve as an optional, adjustable planning reference for comparable sauced dishes. Label Estimated using Butter Chicken reference, retain a range, and never relabel it measured for another food or extrapolate it to dry foods, rice, salads, noodles or different pans automatically. Exact food-specific measurements take priority. This is a scenario override, not a source mass conversion or shared source correction.


## TACT foundation - Tyler November 6, 2026

Authority: build request `d2907b86740abccbc8f6b6060d4c8cd94258dd03acc9221c52ea2465d54fe24d`. Existing foods and incoming menus use the same versioned vocabulary and evidence/review requirements. Profile version 2 adds `tact` with vocabulary `version: 1`; legacy profile version 1 remains readable. This is an application/companion-manifest contract, not a deployed Supabase schema.

| Dimension | Controlled values |
|---|---|
| Taste | Sweet, Sour/Acidic, Salty, Bitter, Umami |
| Aroma | Herbal, Citrus, Floral, Toasted, Roasted, Smoky, Warm Spice |
| Color | Green, Red, Orange, Yellow, Purple, Brown, White/Cream |
| Texture | Crisp/Crunchy, Creamy, Tender, Chewy, Firm, Soft, Juicy |

Each dimension carries `values`, `status`, `evidence`, and `issues`. Proposed classifications derive from bounded words in available item names, descriptions and ingredient names; the finished dish requires confirmation. Color proposals require explicit color language; an ingredient does not establish the finished dish color. Empty evidence yields Needs review, never proof of sensory absence. Reviewed dimensions require reviewer/date, including intentionally empty lists; preserve unsupported reviewed values and flag vocabulary/provenance issues. Legacy profile review never certifies a new TACT dimension. Existing Flavor and Texture remain unchanged for compatibility; Bright, Rich, Spicy and Fresh are not silently converted into reviewed TACT. Heat/richness remain represented by legacy Flavor.

For every incoming menu, run `node scripts/prepare-wp-profile-manifest.mjs current-catalog.json NEW_OUTPUT.json incoming-menu-rows.json`. Incoming JSON is an array or `{rows:[...]}` with menu, exact text MRN, portion, item/name and available description/ingredients. Omit the third argument to prepare every current catalog row, rather than only bundled evidence. Outputs must be new paths. Review all profile/identity gaps and preserve the companion with the import dry run. Exact current matches retain current profiles; conflicting incoming profiles are flagged, duplicate/incomplete identities stay unresolved. Do not merge rows by MRN alone. Canonical persistence still needs its approved storage/API, recovery and protected-action review; this command performs no writes.

New items automatically receive the same proposal rules when displayed in W&P. This does not guarantee complete sensory facts from a name-only import, or claim that reviewed profiles have been stored centrally. The complete visual bar guide remains a later delivery section.

### W&P name-modeled planning colors (Tyler, 2026-12-08)

Tyler explicitly requested modeled color coverage for all menus in Buzz events `a9e11d739ce0edc1cf7f3674d6ae1646cca1933dec19c1d381591204cb826b2a` and `65daf53144fd42b857e67b3705ffd57cfd076feb4829f3d5c0c54e728411a043`. As a limited exception for the W&P visualization, when no Reviewed or exact-identity Planning color or explicit color language is available, the wheel may show one name-modeled hue with status `Proposed`. Its evidence and basis must identify it as an uncertain planning estimate from the food name, never an observed finished-food color or culinary review. Ambiguous names remain Unknown/gray. These estimates stay out of general profile manifests, exports and shared Reviewed profiles; they are not source-backed color evidence. Reviewed colors and exact-identity planning proposals retain precedence. This does not change recipe/source authority or authorize operational data writes.

Tyler's follow-up (`36ae1bf51dee4da7a8b5df0179a482ec15ce90ffcf37548e76a01ffdb7e116e3`, December 8) asks to resolve the 267 remaining gray rows with available resources. For those *existing exact menu/MRN/portion identities only*, W&P may choose a single **representative planning accent** from the current catalog item name, description and ingredient context, including mixed dishes. The accent is low-confidence and does not assert a visually dominant or observed finished-food color. Keep the exact source version and item identity in the candidate record; never reuse an accent by item name alone or for a new identity. New ambiguous items without such a scoped candidate remain Unknown/gray. These candidates remain visualization-only Proposed values and cannot enter exports, general manifests, shared profiles or suggestion ranking.
