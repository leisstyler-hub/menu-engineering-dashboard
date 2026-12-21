import catalog from "../../data/transferToolCatalog.json" with { type: "json" };
import { INGREDIENT_TRANSFER_CONTRACT, INGREDIENT_WASTE_RATE, convertReferenceQuantity, parseReferenceQuantity } from "../transfer-tool/ingredientTransferContract.js";
import { loadIngredientAllocations } from "../transfer-tool/transferStorage.js";

// Only the prescribed Gemini Daily Global plate is in scope. A component is a
// separate plate serving even when its recipe also contributes a nested sauce.
export function geminiPlateMembers(cafe, day, entree) {
  if (cafe !== "Gemini" || !day || !entree?.mrn) return null;
  const sides = [...(day.components || []), ...(day.garnish ? [day.garnish] : [])];
  return [
    { name: entree.item || entree.name, mrn: String(entree.mrn), portion: entree.portion, itemWasteCost: entree.itemWasteCost, isEntree: true },
    ...sides.map(x => x.id === "daily-teriyaki-garnish" && String(entree.mrn) === "83244.7" && day.menu === "AMZ: House of Teriyaki"
      ? { name: x.name, mrn: "4241", portion: "1.6 tsp", sourceHint: "gemini-teriyaki-garnish" }
      : { name: x.name, mrn: String(x.mrn || ""), portion: x.portion || "" }),
  ];
}

function exactCatalogCost(mrn, menu, portion) {
  const unique = new Set();
  const target = parseReferenceQuantity(portion);
  for (const row of catalog.items) {
    if (String(row.mrn) !== mrn || row.menu !== menu || !(row.itemWasteCost > 0)) continue;
    const reference = parseReferenceQuantity(row.portion);
    if (target && reference) {
      const comparable = convertReferenceQuantity(target.quantity, target.unit, reference.unit);
      if (comparable != null) unique.add(Number((row.itemWasteCost * comparable / reference.quantity).toFixed(9)));
    } else if (portion && String(row.portion).trim().toLowerCase() === String(portion).trim().toLowerCase()) {
      unique.add(Number(row.itemWasteCost));
    }
  }
  return unique.size === 1 ? [...unique][0] : null;
}

function reviewMember(member, reason) {
  return { ingredientMrn: member.mrn || "", ingredientName: member.name, quantity: null, unit: "", glCode: "4111011", referenceCostPerPortion: 0, allocationPerPortion: 0, requiresVerification: true, verificationReasons: [reason] };
}

export async function resolveGeminiPlate(members, menu, { load = loadIngredientAllocations, cache = new Map() } = {}) {
  const priced = await Promise.all(members.map(async (member, index) => {
    if (!member.mrn) return { target: 0, priced: [], review: [reviewMember(member, "Prescribed component has no verified recipe MRN or portion")] };
    const options = { contract: INGREDIENT_TRANSFER_CONTRACT, portion: member.portion, quantity: 1, recipeSource: "menu-library-drilldown", quantitySource: member.sourceHint || "global-pack-2026-12-18", menu };
    const key = JSON.stringify([member.mrn, options.portion, menu, options.quantitySource]);
    if (!cache.has(key)) cache.set(key, load(member.mrn, options));
    const result = await cache.get(key);
    const rows = (result.components || []).filter(row => !row.nonbillableRecipeWater);
    const pricedRows = [], review = [];
    for (const row of rows) {
      const name = index ? row.subrecipeName || member.name : row.subrecipeName;
      const value = Number(row.allocationPerPortion);
      const tagged = { ...row, subrecipeName: name, compositeMemberMrn: member.mrn, compositeMemberIndex: index };
      if (row.requiresVerification || !Number.isFinite(value) || value <= 0) {
        review.push({ ...tagged, referenceCostPerPortion: 0, allocationPerPortion: 0, requiresVerification: true, verificationReasons: row.verificationReasons?.length ? row.verificationReasons : ["Prescribed ingredient price or quantity needs review"] });
      } else {
        pricedRows.push(tagged);
      }
    }
    if (!rows.length) review.push(reviewMember(member, "Prescribed recipe has no verified billable ingredient rows"));
    const raw = pricedRows.reduce((sum, row) => sum + Number(row.allocationPerPortion), 0);
    const catalogCost = member.isEntree && Number(member.itemWasteCost) > 0
      ? Number(member.itemWasteCost)
      : exactCatalogCost(member.mrn, menu, result.recipePortion || member.portion);
    // An incomplete component contributes only confirmed leaf costs; it must
    // not force the other parts of the plate up to a partial recipe's target.
    const target = !review.length && catalogCost > 0 ? catalogCost : raw / (1 - INGREDIENT_WASTE_RATE);
    const scale = raw > 0 ? target * (1 - INGREDIENT_WASTE_RATE) / raw : 0;
    return { target, review, priced: pricedRows.map(row => ({ ...row,
      compositeSourceCostPerPortion: Number(row.allocationPerPortion),
      referenceCostPerPortion: Number(row.allocationPerPortion) * scale,
      allocationPerPortion: Number(row.allocationPerPortion) * scale,
    })) };
  }));
  return { itemWasteCost: priced.reduce((sum, item) => sum + item.target, 0),
    components: priced.flatMap(item => item.priced), review: priced.flatMap(item => item.review) };
}
