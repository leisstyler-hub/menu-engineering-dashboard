import { sharedTransferQuantityResources } from "./_lib/globalRecipeQuantities.js";
import { readTransferMenuRecipeIdentity } from "./recipe-library.js";
import LOOKUP from "./data/ingredientCosting91926.json" with { type: "json" };
import { resolveIngredientRecipe } from "./_lib/ingredientMappingMaster.js";
import { INGREDIENT_TRANSFER_CONTRACT } from "../src/features/transfer-tool/ingredientTransferContract.js";

const cleanMrn = (value) => String(value ?? "").trim().replace(/^'/, "");
const text = (value) => String(value ?? "").trim();

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, message: "Method not allowed." });
  }
  if (req.query?.quantityResources === "1") return res.status(200).json({ok:true,resources:sharedTransferQuantityResources()});
  const recipeMrn = cleanMrn(req.query?.mrn);
  if (!recipeMrn) return res.status(400).json({ ok: false, message: "A menu-item MRN is required." });
  if (req.query?.contract === INGREDIENT_TRANSFER_CONTRACT) {
    const quantity = Number(req.query?.quantity || 1);
    if (!Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ ok: false, message: "A positive transfer quantity is required." });
    const useWorkbook = req.query?.recipeSource === "menu-library-drilldown";
    const identity = useWorkbook ? await readTransferMenuRecipeIdentity(recipeMrn) : null;
    const preferences = { "global-pack-2026-12-18":"global", "core-pack-2026-12-18":"core", "periphery-pack-2026-12-18":"periphery", "target-pack-2026-12-19":"target", "shared-recipe-packs":"auto", "gemini-teriyaki-garnish":"gemini-teriyaki-garnish" };
    const quantityPackPreference = useWorkbook ? Object.hasOwn(preferences,req.query?.quantitySource) ? preferences[req.query.quantitySource] : "" : "";
    const result = resolveIngredientRecipe(recipeMrn, text(req.query?.portion), { quantity, useWorkbook, quantityPackPreference, libraryRows:identity?.rows, libraryStatus:identity?.status, menu:text(req.query?.menu) });
    return res.status(200).json({ ok: true, recipeMrn, transferContract: INGREDIENT_TRANSFER_CONTRACT, ...result, unpricedComponents: [], pricingComplete: result.components.every(row => !row.requiresVerification) });
  }
  const recipe = LOOKUP.recipes[recipeMrn];
  if (!recipe || (!recipe.components?.length && !recipe.unpricedComponents?.length)) return res.status(404).json({ ok: false, message: "No ingredient mapping is available for this menu item." });
  const components = recipe.components.map((component) => ({ ...component, allocationPerPortion: Number(component.allocationPerPortion) }));
  const unpricedComponents = (recipe.unpricedComponents || []).map((component) => ({ ...component, allocationPerPortion: null }));
  return res.status(200).json({
    ok: true,
    recipeMrn,
    recipeName: recipe.recipeName,
    resource: LOOKUP.resource,
    components,
    unpricedComponents,
    pricingComplete: unpricedComponents.length === 0 && components.length > 0,
    allocationPerPortion: Number(components.reduce((sum, component) => sum + component.allocationPerPortion, 0).toFixed(4)),
  });
}
