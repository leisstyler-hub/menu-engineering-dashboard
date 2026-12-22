export const INGREDIENT_TRANSFER_CONTRACT = "ingredient-reference-v1";
export const INGREDIENT_TRANSFER_WEEK_SCOPE = "all-service-weeks";
export const INGREDIENT_WASTE_RATE = 0.04;
export const isIngredientTransfer = (item) => item?.transferContract === INGREDIENT_TRANSFER_CONTRACT;

const aliases = { oz: "ounce", ounces: "ounce", lb: "pound", lbs: "pound", pounds: "pound", cups: "cup", quarts: "quart", qt: "quart", gallons: "gallon", gal: "gallon", pints: "pint", pt: "pint", "fl oz": "floz", "fluid ounce": "floz", "fluid ounces": "floz", tablespoons: "tbsp", tablespoon: "tbsp", teaspoons: "tsp", teaspoon: "tsp", grams: "g", gram: "g", kilograms: "kg", kilogram: "kg", l: "liter", litres: "liter", liters: "liter", milliliters: "ml", ea: "each", "serving(s)": "serving", servings: "serving", slices: "slice" };
export const referenceUnit = (value) => {
  const unit = String(value || "").toLowerCase().trim().replace(/\s+/g, " ").replace(/\s+portion$/, "");
  const unpacked = unit.replace(/\s+(bag|container|bottle|package)$/, "");
  return aliases[unpacked] || unpacked;
};
const units = { ounce: ["weight", 28.349523125], pound: ["weight", 453.59237], g: ["weight", 1], kg: ["weight", 1000], tsp: ["volume", 4.92892159375], tbsp: ["volume", 14.78676478125], floz: ["volume", 29.5735295625], cup: ["volume", 236.5882365], pint: ["volume", 473.176473], quart: ["volume", 946.352946], gallon: ["volume", 3785.411784], ml: ["volume", 1], liter: ["volume", 1000] };
export function convertReferenceQuantity(quantity, from, to) {
  const a = referenceUnit(from), b = referenceUnit(to);
  if (!Number.isFinite(quantity) || quantity < 0 || !a || !b) return null;
  if (a === b) return quantity;
  return units[a] && units[b] && units[a][0] === units[b][0] ? quantity * units[a][1] / units[b][1] : null;
}
export function parseReferenceQuantity(value) {
  const text = String(value || "").trim().replace(/\s+x\s+/i, " ");
  if (/[<>]/.test(text)) return null;
  if (text.includes(",")) {
    const parts = text.split(",").map(parseReferenceQuantity);
    if (parts.some(part => !part)) return null;
    const converted = parts.map(part => convertReferenceQuantity(part.quantity, part.unit, parts[0].unit));
    return converted.some(value => value == null) ? null : { quantity: converted.reduce((a, b) => a + b, 0), unit: parts[0].unit };
  }
  const match = text.match(/^(\d+[- ]\d+\/\d+|\d+\/\d+|(?:\d*\.)?\d+)\s+(.+)$/);
  if (!match) return null;
  const number = match[1];
  const parts = number.split(/[- ]/);
  const fraction = (s) => s.includes("/") ? s.split("/").map(Number).reduce((a, b) => a / b) : Number(s);
  const quantity = parts.reduce((n, p) => n + fraction(p), 0);
  return quantity > 0 && Number.isFinite(quantity) ? { quantity, unit: referenceUnit(match[2]) } : null;
}
export function ingredientTransferAllocations(components, itemWasteCost, itemName = "", orderedQuantity = 1) {
  const cost = Number(itemWasteCost);
  const wasteKnown = itemWasteCost != null && Number.isFinite(cost) && cost >= 0;
  const quantity = Number(orderedQuantity);
  const source = components.map(row => ({ ...row, referenceCostPerPortion: Number(row.referenceCostPerPortion ?? row.allocationPerPortion) }));
  const referenceTotal = source.reduce((sum, row) => sum + row.referenceCostPerPortion, 0);
  const complete = wasteKnown && quantity > 0 && source.length > 0 && referenceTotal > 0 && source.every(row => !row.requiresVerification && Number.isFinite(row.referenceCostPerPortion) && row.referenceCostPerPortion >= 0);
  const factor = complete ? cost * (1 - INGREDIENT_WASTE_RATE) / referenceTotal : 1;
  const allocations = [...source.map(row => ({ ...row,
    allocationPerPortion: row.referenceCostPerPortion * factor,
    reconciliationFactor: factor,
    requiresVerification: Boolean(row.requiresVerification || !complete),
    verificationReasons: [...(row.verificationReasons || []), ...(!complete ? ["Full recipe reconciliation incomplete; missing or conflicting evidence must be reviewed"] : [])],
  })), {
    ingredientMrn: "", ingredientName: "WASTE", isWasteAllocation: true,
    quantity: 1, unit: "portion", recipeYield: 1, glCode: "4111011",
    allocationPerPortion: wasteKnown ? cost * INGREDIENT_WASTE_RATE : 0,
    requiresVerification: !wasteKnown,
    verificationReasons: wasteKnown ? [] : ["Item + Waste cost unavailable for the 4% waste calculation"],
    priceSourceNote: `4% of top-level Item + Waste for ${itemName}.`,
  }];
  for (const row of allocations) {
    row.exportQuantity = quantity;
    row.exportAmountCents = Math.round(row.allocationPerPortion * quantity * 100);
  }
  if (complete) {
    const ingredients = allocations.filter(row => !row.isWasteAllocation);
    const wasteCents = allocations.at(-1).exportAmountCents;
    const target = Math.round(cost * quantity * 100) - wasteCents;
    const exact = ingredients.map(row => row.allocationPerPortion * quantity * 100);
    ingredients.forEach((row, i) => { row.exportAmountCents = Math.floor(exact[i]); });
    const remainder = target - ingredients.reduce((sum, row) => sum + row.exportAmountCents, 0);
    const order = ingredients.map((row, i) => i).sort((a, b) => (exact[b] - Math.floor(exact[b])) - (exact[a] - Math.floor(exact[a])) || a - b);
    for (let i = 0; i < remainder; i++) ingredients[order[i % order.length]].exportAmountCents += 1;
  }
  const total = allocations.reduce((n, row) => n + Number(row.allocationPerPortion || 0), 0);
  return { transferContract: INGREDIENT_TRANSFER_CONTRACT, ingredientAllocations: allocations,
    allocationPerPortion: total, mappedAllocationPerPortion: total, residualCost: 0,
    residualGlCode: "", unpricedComponents: [], allocationWasScaled: complete && Math.abs(factor - 1) > 1e-10,
    allocationScaleFactor: factor, sourceMappedAllocationPerPortion: referenceTotal, pricingComplete: complete,
    reconciliationComplete: complete, fullRecipeCost: cost, reconciledOrderQuantity: quantity,
    allocationStatus: allocations.some(row => row.requiresVerification) ? "review" : "ready" };
}
export function ingredientTransferCents(row, quantity) {
  return Number(row.exportQuantity) === Number(quantity) && Number.isInteger(row.exportAmountCents)
    ? row.exportAmountCents : Math.round(Number(quantity) * Number(row.allocationPerPortion || 0) * 100);
}
export function ingredientTransferDescription(allocation, itemQuantity, { compactCommissary = false } = {}) {
  const shortUnits = { ounce: "OZ", pound: "LB", cup: "CUP", quart: "QT", gallon: "GAL", floz: "FL OZ", each: "EA" };
  const unit = referenceUnit(allocation.unit);
  const quantity = allocation.quantity == null || allocation.quantity === "" ? NaN : Number(allocation.quantity) / Number(allocation.recipeYield || 1) * Number(itemQuantity);
  // Round only the displayed total, never the recipe quantity or export cents.
  const rounded = compactCommissary && Number.isFinite(quantity) ? Number(quantity.toFixed(2)) : Number(quantity.toFixed(6));
  const quantityLabel = compactCommissary
    ? quantity > 0 && rounded === 0 ? "<.01" : String(rounded).replace(/^0\./, ".")
    : String(rounded);
  const measure = Number.isFinite(quantity) ? `${quantityLabel} ${shortUnits[unit] || unit.toUpperCase()}` : "QTY REVIEW";
  const clean = value => String(value || "").replace(/^(?:AMZ|EURNA?|RA|EXC|SUB)(?::\s*|\s+)/i, "").replace(/,\s*/g, " ").trim().toUpperCase();
  const prefix = allocation.requiresVerification ? "NEEDS REVIEW " : "";
  const suffix = `, ${measure}, COMM`;
  const context = clean(allocation.subrecipeName);
  const available = Math.max(0, 50 - prefix.length - suffix.length);
  const item = clean(allocation.ingredientName);
  const contextBudget = compactCommissary
    ? Math.max(0, available - 2 - Math.min(item.length, 12))
    : Math.floor((available - 2) / 2);
  const contextLimit = context ? Math.min(context.length, contextBudget) : 0;
  const body = contextLimit > 0 ? `${item.slice(0, available - contextLimit - 2)}, ${context.slice(0, contextLimit)}` : item.slice(0, available);
  return `${prefix}${body}${suffix}`;
}
