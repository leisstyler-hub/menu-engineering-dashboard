import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";

import CATALOG from "../src/data/transferToolCatalog.json" with { type: "json" };
import RECIPE_GRAPH from "../src/data/allMenusWpAnalysis.json" with { type: "json" };

const root = process.cwd();
const sourcePath = resolve(root, "public/resources/Ingredient_Costing_12.14.xlsx");
const outputPath = resolve(root, "api/data/ingredientCosting91926.json");
// These recipe MRNs are operational production authorities even though the
// customer-facing Global menu orders the corresponding composite plate MRNs.
// Keeping them in the shared lookup lets Commissary cost only the original
// recipe's non-protein ingredients instead of falling back to the plate cost.
const baltiOperationalRootMrns = new Set([
  "165741.20", "165741.16", "165741.2", "165741.14", "165741.15", "165741.17",
  "165741.43", "165741.42", "59049.1", "84059", "147061.1", "165741.3",
  "165741.23", "165741.5", "165741.33", "165741.18", "165741.32", "165741.28",
  "165741.26", "118714", "84062.2", "146987", "142401",
]);
const recipeGraphByMrn = new Map(RECIPE_GRAPH.recipes.map((recipe) => [String(recipe.mrn || ""), recipe]));
const recipeGraphById = new Map(RECIPE_GRAPH.recipes.map((recipe) => [recipe.id, recipe]));
const supplementalOperationalRecipeMrns = new Set();
function collectOperationalRecipeMrns(recipeMrn) {
  if (!recipeMrn || supplementalOperationalRecipeMrns.has(recipeMrn)) return;
  supplementalOperationalRecipeMrns.add(recipeMrn);
  const recipe = recipeGraphByMrn.get(recipeMrn);
  for (const edge of recipe?.components || []) {
    const child = recipeGraphById.get(edge.childId);
    if (child?.mrn) collectOperationalRecipeMrns(String(child.mrn));
  }
}
baltiOperationalRootMrns.forEach(collectOperationalRecipeMrns);
const excludedIngredients = new Set(["water", "ice"]);
const volumeUnitsInTablespoons = new Map([["gallon", 256], ["quart", 64], ["pint", 32], ["cup", 16], ["floz", 2], ["tbsp", 1], ["tsp", 1 / 3], ["liter", 67.628], ["ml", 0.067628]]);
const weightUnitsInOunces = new Map([["pound", 16], ["ounce", 1], ["kg", 35.273962], ["g", 0.035273962]]);
// These descriptors do not distinguish the food or its usable form. They are
// intentionally narrow: a form such as chopped, shredded, sliced, or diced
// remains part of the signature and must agree before a cross-MRN reference is
// accepted.
const nonCanonicalDescriptors = new Set([
  "ingredient", "fresh", "frozen", "bulk", "fancy", "pre", "each", "brand",
  "sales", "foodservice", "food", "product", "pack", "case", "bag", "box",
  "can", "bottle", "jar", "pouch", "rtb", "rte", "ap", "ep",
]);
const signatureTokenAliases = new Map([
  ["tomatoes", "tomato"], ["potatoes", "potato"], ["berries", "berry"],
  ["cheeses", "cheese"], ["leaves", "leaf"], ["onions", "onion"],
  ["peppers", "pepper"], ["chiles", "chile"], ["chilies", "chile"],
]);
// These words are useful for a strict form match but cannot establish that two
// ingredients are the same food. The substitute tier needs a real food-name
// anchor (arugula-to-arugula, milk-to-milk), never a generic match such as
// sauce-to-sauce or oil-to-oil.
const substituteGenericTokens = new Set([
  "ingredient", "food", "product", "spice", "sauce", "base", "mix", "blend",
  "oil", "cheese", "bread", "flavor", "style", "liquid", "dry", "whole",
  "ground", "coarse", "fine", "chopped", "diced", "minced", "sliced",
  "shredded", "grated", "peeled", "julienne", "fresh", "frozen", "raw",
  "baby", "large", "small", "leaf", "clove", "red", "white", "green",
  "black", "light", "dark", "thin", "thick", "long", "short", "round",
  "canned", "pasteurized", "boneless", "skinless", "bulk",
  "classic", "buffalo",
]);
// Supplier, brand, and commercial-label words are evidence about provenance,
// not ingredient identity. They must never make two different foods look like
// a close substitute (for example Pepperoncini and Cornichons solely because
// both happen to say American Roland).
const substituteSupplierTokens = new Set([
  "american", "roland", "passport", "austin", "blues", "hormel", "boar",
  "head", "great", "lakes", "tribeca", "oven", "lawry", "select", "smithfield",
  "chef", "francisco", "monin", "kettle", "cuisine", "campbell", "rich",
  "fontanini", "windsor", "kronos", "woodstock", "blount", "true", "foods", "fc", "rtu",
]);
// These product/preparation identities are mutually meaningful. If both sides
// carry one and none agree, the candidate is a different food—not a price
// substitute. This prevents BBQ brisket from becoming corned beef or broth.
const substituteProductTokens = new Set([
  "brisket", "steak", "pepperoncini", "thyme", "arugula", "romaine", "avocado",
]);
const substitutePreparationTokens = new Set([
  "raw", "bbq", "broth", "stock", "soup", "corned", "pastrami", "bologna",
  "sausage", "meatball", "patty", "hotdog", "chili", "juice", "syrup",
  "dressing", "puree", "jam", "jelly", "marmalade", "pickle",
]);
const substituteWeakIdentityTokens = new Set([
  "beef", "pork", "chicken", "turkey", "fish", "seafood", "pepper", "cheese",
  "rice", "noodle", "bean", "fruit", "vegetable", "herb", "seasoning", "salad",
]);
// Registered culinary substitutions are intentionally narrow. They exist for
// approved ingredient families whose commercial label does not share enough
// useful tokens with the canonical Snapshot record to be safely inferred.
const approvedIngredientSubstitutions = new Map([
  ["118307", {
    priceSourceMrn: "3753",
    name: "Lettuce, Salad Mix, Spring (Mesclun)",
    conversionNote: "Approved raw leafy-greens conversion: 1 cup = 1 ounce.",
    allowLeafyGreensCupOunce: true,
  }],
  ["1614", {
    priceSourceMrn: "1639",
    name: "Cheese, Cheddar, Sharp, Loaf, Shredded",
    conversionNote: "Approved dairy substitute until a canonical Blue Cheese Crumbles price is available.",
  }],
]);
// These are deliberately product-specific. A general fluid-ounce-to-ounce
// conversion would fabricate a density for unrelated foods.
const approvedIngredientUnitConversions = new Map([
  ["7179", { allowFluidOunceOunce: true, conversionNote: "Approved Frank's RedHot Buffalo Wing Sauce conversion: 1 fluid ounce = 1 ounce." }],
  ["7400", { allowTablespoonOunce: true, conversionNote: "Approved pepperoncini conversion: 2 tablespoons = 1 ounce." }],
]);

const text = (value) => String(value ?? "").trim();
const mrn = (value) => text(value).replace(/^'/, "");
const money = (value) => Number(text(value).replace(/[$,]/g, ""));

function amountNumber(value) {
  const normalized = text(value).replace(/\s+/g, " ");
  if (!normalized) return null;
  const mixed = normalized.match(/^(\d+)-(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = normalized.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  const numeric = Number(normalized);
  return Number.isFinite(numeric) ? numeric : null;
}

function parseIngredientAmount(value) {
  const matched = text(value).match(/^(.+?)\s*x\s+(.+)$/i);
  if (!matched) return null;
  const quantity = amountNumber(matched[1]);
  const unit = text(matched[2]).toLocaleLowerCase("en-US");
  return Number.isFinite(quantity) && quantity > 0 && unit ? { quantity, unit } : null;
}

function unitKey(value) {
  const unit = text(value).toLocaleLowerCase("en-US");
  return new Map([["cups", "cup"], ["ounces", "ounce"], ["pounds", "pound"], ["tablespoon", "tbsp"], ["tablespoons", "tbsp"], ["teaspoon", "tsp"], ["teaspoons", "tsp"], ["fl oz", "floz"], ["fluid ounce", "floz"], ["fluid ounces", "floz"], ["grams", "g"], ["gram", "g"], ["kilograms", "kg"], ["kilogram", "kg"], ["milliliters", "ml"], ["milliliter", "ml"], ["liters", "liter"], ["litres", "liter"], ["quarts", "quart"], ["pints", "pint"], ["gallons", "gallon"]]).get(unit) || unit;
}

function ingredientSignature(value) {
  const tokens = text(value)
    .toLocaleLowerCase("en-US")
    .replace(/\bpre[-\s]/g, "")
    .replace(/[^a-z0-9/]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => signatureTokenAliases.get(token) || token)
    .filter((token) => !nonCanonicalDescriptors.has(token));
  return [...new Set(tokens)].sort().join("|");
}

function signatureTokens(signature) {
  return signature ? signature.split("|") : [];
}

function matchingIngredientForm(targetSignature, candidateSignature) {
  if (!targetSignature || !candidateSignature) return false;
  if (targetSignature === candidateSignature) return true;
  const target = new Set(signatureTokens(targetSignature));
  const candidate = signatureTokens(candidateSignature);
  // A longer, form-specific canonical reference may be embedded in an
  // ingredient name that adds a supplier or packaging descriptor. Do not use
  // a generic one-token match (for example, just "tomato").
  return candidate.length >= 2 && candidate.every((token) => target.has(token));
}

function substituteScore(targetSignature, candidateSignature) {
  const usefulToken = (token) => !substituteGenericTokens.has(token) && !substituteSupplierTokens.has(token) && !/^\d+$/.test(token);
  const target = signatureTokens(targetSignature).filter(usefulToken);
  const candidate = signatureTokens(candidateSignature).filter(usefulToken);
  const targetAll = signatureTokens(targetSignature);
  const candidateAll = signatureTokens(candidateSignature);
  if (!target.length || !candidate.length) return 0;
  const candidateSet = new Set(candidate);
  const shared = target.filter((token) => candidateSet.has(token));
  const targetProducts = target.filter((token) => substituteProductTokens.has(token));
  const candidateProducts = candidate.filter((token) => substituteProductTokens.has(token));
  if (targetProducts.length && candidateProducts.length && !targetProducts.some((token) => candidateProducts.includes(token))) return 0;
  const targetPreparation = targetAll.filter((token) => substitutePreparationTokens.has(token));
  const candidatePreparation = candidateAll.filter((token) => substitutePreparationTokens.has(token));
  if (targetPreparation.length && candidatePreparation.length && !targetPreparation.some((token) => candidatePreparation.includes(token))) return 0;
  // A single distinctive food word (thyme, arugula, pepperoncini) may establish
  // identity. Broad species/category words cannot do so by themselves: "beef"
  // alone cannot map brisket to broth, and supplier names never count.
  if (!shared.length) return 0;
  if (shared.length === 1 && substituteWeakIdentityTokens.has(shared[0])) return 0;
  const coverage = shared.length / target.length;
  const precision = shared.length / candidate.length;
  return Number((shared.length * 100 + coverage * 10 + precision).toFixed(4));
}

function supportsShreddedCheeseDensity(signature) {
  const tokens = new Set(signatureTokens(signature));
  return tokens.has("cheese") && (tokens.has("shredded") || tokens.has("grated"));
}

function ingredientDensityOuncesPerCup(signature) {
  const tokens = new Set(signatureTokens(signature));
  // Culinary standard usable yield for sliced/diced avocado. This applies to
  // the ingredient form, never to guacamole, avocado pulp, or an arbitrary
  // packaged avocado product.
  if (tokens.has("avocado") && (tokens.has("sliced") || tokens.has("diced"))) return 5.15;
  if (tokens.has("butter")) return 8;
  return null;
}

function convertAmount(amount, fromUnit, toUnit, { allowSliceEach = false, allowLeafyGreensCupOunce = false, allowFluidOunceOunce = false, allowTablespoonOunce = false, ingredientForm = "" } = {}) {
  const from = unitKey(fromUnit);
  const to = unitKey(toUnit);
  if (from === to) return amount;
  if (volumeUnitsInTablespoons.has(from) && volumeUnitsInTablespoons.has(to)) return amount * volumeUnitsInTablespoons.get(from) / volumeUnitsInTablespoons.get(to);
  if (weightUnitsInOunces.has(from) && weightUnitsInOunces.has(to)) return amount * weightUnitsInOunces.get(from) / weightUnitsInOunces.get(to);
  // Culinary standard for loose shredded/grated cheese: 1 ounce = 1/4 cup
  // (4 tablespoons). It is applied only when the food-form signature retains
  // both "cheese" and "shredded" or "grated".
  if (supportsShreddedCheeseDensity(ingredientForm)) {
    if (weightUnitsInOunces.has(from) && volumeUnitsInTablespoons.has(to)) return amount * weightUnitsInOunces.get(from) * 4 / volumeUnitsInTablespoons.get(to);
    if (volumeUnitsInTablespoons.has(from) && weightUnitsInOunces.has(to)) return amount * volumeUnitsInTablespoons.get(from) / 4 / weightUnitsInOunces.get(to);
  }
  const density = ingredientDensityOuncesPerCup(ingredientForm);
  if (density != null) {
    if (weightUnitsInOunces.has(from) && volumeUnitsInTablespoons.has(to)) return amount * weightUnitsInOunces.get(from) * 16 / density / volumeUnitsInTablespoons.get(to);
    if (volumeUnitsInTablespoons.has(from) && weightUnitsInOunces.has(to)) return amount * volumeUnitsInTablespoons.get(from) * density / 16 / weightUnitsInOunces.get(to);
  }
  if (allowSliceEach && ((from === "slice" && to === "each") || (from === "each" && to === "slice"))) return amount;
  if (allowLeafyGreensCupOunce && ((from === "cup" && to === "ounce") || (from === "ounce" && to === "cup"))) return amount;
  if (allowFluidOunceOunce && ((from === "floz" && to === "ounce") || (from === "ounce" && to === "floz"))) return amount;
  if (allowTablespoonOunce && from === "ounce" && to === "tbsp") return amount * 2;
  if (allowTablespoonOunce && from === "tbsp" && to === "ounce") return amount / 2;
  return null;
}

function isDirectIngredient(row) {
  return text(row["Usage Type"]).toLocaleLowerCase("en-US") === "ingredient"
    && text(row.Level) === "1"
    && ["AP", "EP"].includes(text(row["AP/EP/Rec"]).toLocaleUpperCase("en-US"));
}

function canonicalIngredientIdentity(row) {
  const recipeName = text(row["Recipe Name"]);
  if (!recipeName.startsWith("Ingredient:")) return null;
  const canonicalSignature = ingredientSignature(recipeName.replace(/^Ingredient:\s*/i, ""));
  const rowSignature = ingredientSignature(row["Ingredient Name"]);
  const matches = canonicalSignature === rowSignature
    || matchingIngredientForm(canonicalSignature, rowSignature)
    || matchingIngredientForm(rowSignature, canonicalSignature);
  return matches ? { canonicalSignature, rowSignature } : null;
}

function selectedUnitPriceResult(candidates = [], requestedUnit, { allowSliceEach = false, allowLeafyGreensCupOunce = false, allowFluidOunceOunce = false, allowTablespoonOunce = false, ingredientForm = "" } = {}) {
  // Only canonical Ingredient: recipes represent standardized ingredient prices.
  // A menu recipe's Recipe Portion Cost is its whole-portion cost, not the
  // price of the ingredient on that row.
  const options = { allowSliceEach, allowLeafyGreensCupOunce, allowFluidOunceOunce, allowTablespoonOunce, ingredientForm };
  const compatible = (candidates || []).map((candidate) => {
    const converted = convertAmount(1, requestedUnit, candidate.unit, options);
    const unitCost = Number(candidate.unitPrice) * Number(candidate.recipeYield) / Number(candidate.quantity);
    const requestedUnitPrice = converted == null ? null : converted * unitCost;
    const targetSignature = ingredientForm || candidate.ingredientSignature || "";
    const candidateSignature = candidate.canonicalSignature || ingredientSignature(candidate.recipeName?.replace(/^Ingredient:\s*/i, ""));
    const identityRank = targetSignature === candidateSignature ? 3
      : matchingIngredientForm(targetSignature, candidateSignature) || matchingIngredientForm(candidateSignature, targetSignature) ? 2
      : 1;
    return { candidate, requestedUnitPrice, identityRank, exactUnit: unitKey(candidate.unit) === unitKey(requestedUnit) };
  }).filter(({ requestedUnitPrice }) => Number.isFinite(requestedUnitPrice) && requestedUnitPrice > 0);
  if (!compatible.length) return { candidate: null, conflict: "No identity-valid price source can convert to the requested unit." };
  compatible.sort((a, b) => b.identityRank - a.identityRank || Number(b.exactUnit) - Number(a.exactUnit)
    || String(a.candidate.recipeMrn).localeCompare(String(b.candidate.recipeMrn))
    || Number(a.candidate.sourceRow || 0) - Number(b.candidate.sourceRow || 0));
  const topRank = compatible[0].identityRank;
  const top = compatible.filter(({ identityRank }) => identityRank === topRank);
  const reference = top[0].requestedUnitPrice;
  const conflicting = top.filter(({ requestedUnitPrice }) => Math.abs(requestedUnitPrice - reference) > 0.0001);
  if (conflicting.length) {
    const sources = top.map(({ candidate, requestedUnitPrice }) => `${candidate.recipeName} (MRN ${candidate.recipeMrn}, ${candidate.sourceSheet} row ${candidate.sourceRow}: $${requestedUnitPrice.toFixed(4)}/${unitKey(requestedUnit)})`);
    return { candidate: null, conflict: `Conflicting canonical prices: ${sources.join("; ")}.` };
  }
  return { candidate: top[0].candidate, conflict: "" };
}

function selectedUnitPrice(candidates = [], requestedUnit, options = {}) {
  return selectedUnitPriceResult(candidates, requestedUnit, options).candidate;
}

export function compileIngredientCosting({ observeWorkbook } = {}) {
  const workbook = XLSX.readFile(sourcePath, { raw: false });
  const additionalRecipeMrns = observeWorkbook?.(workbook) || [];
  const recipeRows = [];
  const unitPriceCandidates = new Map();
  const canonicalPriceCandidates = [];
  const sourceRecipeRows = new Map();
  const sourceRecipeMeta = new Map();

  for (const sheetName of workbook.SheetNames) {
    if (sheetName === "_Source Map") continue;
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { defval: "", raw: false });
    for (const [rowIndex, row] of rows.entries()) {
      const ingredientMrn = mrn(row["Ingredient MRN"]);
      const recipeMrn = mrn(row["Recipe MRN"]);
      const ingredientAmount = parseIngredientAmount(row["Ingredient Amount"]);
      if (recipeMrn) {
        const meta = sourceRecipeMeta.get(recipeMrn) || { hasNestedRows: false };
        if (!isDirectIngredient(row)) meta.hasNestedRows = true;
        sourceRecipeMeta.set(recipeMrn, meta);
      }
      if (!ingredientMrn || !recipeMrn || !ingredientAmount || !isDirectIngredient(row)) continue;
      const ingredientName = text(row["Ingredient Name"]);
      const normalizedName = ingredientName.toLocaleLowerCase("en-US");
      const cost = money(row["Recipe Portion Cost"]);
      const glCode = text(row["S4 G/L Code"] || row["G/L Code"]);
      const base = {
        ingredientMrn,
        ingredientName,
        recipeMrn,
        recipeName: text(row["Recipe Name"]),
        recipeYield: amountNumber(row["Recipe Yield"]),
        quantity: ingredientAmount.quantity,
        unit: ingredientAmount.unit,
        unitPrice: Number.isFinite(cost) && cost > 0 ? cost : null,
        glCode,
        excluded: excludedIngredients.has(normalizedName),
        sourceSheet: sheetName,
        sourceRow: rowIndex + 2,
      };
      recipeRows.push(base);
      const sourceRows = sourceRecipeRows.get(recipeMrn) || [];
      sourceRows.push({ ...base, isDirect: isDirectIngredient(row), totalCost: Number.isFinite(cost) && cost > 0 ? cost : null });
      sourceRecipeRows.set(recipeMrn, sourceRows);
      const canonicalIdentity = canonicalIngredientIdentity(row);
      if (canonicalIdentity && Number.isFinite(Number(base.recipeYield)) && Number(base.recipeYield) > 0 && base.unitPrice != null && !base.excluded) {
        const candidates = unitPriceCandidates.get(ingredientMrn) || [];
        candidates.push({ ...base, ...canonicalIdentity, ingredientSignature: canonicalIdentity.rowSignature });
        unitPriceCandidates.set(ingredientMrn, candidates);
        canonicalPriceCandidates.push({
          ...base,
          ...canonicalIdentity,
          ingredientSignature: canonicalIdentity.rowSignature,
        });
      }
    }
  }

  // A source recipe total is never used as an ingredient price directly. It
  // can, however, resolve one missing component when the recipe is a flat
  // ingredient-only build and every other component has a canonical price.
  // This creates a source-backed residual price, not a menu-cost fallback.
  const exactPriceBasis = (row) => selectedUnitPrice(unitPriceCandidates.get(row.ingredientMrn), row.unit, { ingredientForm: ingredientSignature(row.ingredientName) });
  const residualObservations = new Map();
  for (const [sourceRecipeMrn, sourceRows] of sourceRecipeRows) {
    if (!sourceRows.length || sourceRecipeMeta.get(sourceRecipeMrn)?.hasNestedRows || !sourceRows.every((row) => row.totalCost != null)) continue;
    const totalCost = sourceRows[0].totalCost;
    if (!sourceRows.every((row) => row.totalCost === totalCost)) continue;
    let knownCost = 0;
    const unknown = [];
    for (const row of sourceRows) {
      const priceBasis = exactPriceBasis(row);
      if (!priceBasis) {
        unknown.push(row);
        continue;
      }
      const sourceQuantity = convertAmount(row.quantity / row.recipeYield, row.unit, priceBasis.unit, { ingredientForm: ingredientSignature(row.ingredientName) });
      if (sourceQuantity == null) {
        unknown.push(row);
        continue;
      }
      knownCost += sourceQuantity / priceBasis.quantity * priceBasis.unitPrice * priceBasis.recipeYield;
    }
    const unknownKeys = [...new Set(unknown.map((row) => `${row.ingredientMrn}|${unitKey(row.unit)}`))];
    if (unknownKeys.length !== 1 || !unknown.length) continue;
    const unknownAmount = unknown.reduce((sum, row) => sum + row.quantity / row.recipeYield, 0);
    const residual = totalCost - knownCost;
    if (!(unknownAmount > 0) || !(residual > 0)) continue;
    const key = unknownKeys[0];
    const observations = residualObservations.get(key) || [];
    observations.push({ unitPrice: residual / unknownAmount, row: unknown[0] });
    residualObservations.set(key, observations);
  }
  for (const [key, observations] of residualObservations) {
    // One component in a flat single-ingredient recipe is an exact derivation;
    // otherwise require repeated independent recipe observations and use their
    // median to avoid one atypical recipe setting a catalog-wide price.
    const values = observations.map(({ unitPrice }) => unitPrice).filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
    const minimumObservations = observations[0].row.recipeName.startsWith("Ingredient:") ? 1 : 2;
    if (values.length < minimumObservations) continue;
    const median = values[Math.floor(values.length / 2)];
    const relativeSpread = (values.at(-1) - values[0]) / median;
    if (values.length > 1 && relativeSpread > 0.2) continue;
    const row = observations[0].row;
    const candidate = {
      ...row,
      recipeYield: 1,
      quantity: 1,
      unit: unitKey(row.unit),
      unitPrice: Number(median.toFixed(6)),
      sourceType: "snapshot residual inference",
      observationCount: values.length,
      relativeSpread: Number(relativeSpread.toFixed(4)),
    };
    const candidates = unitPriceCandidates.get(row.ingredientMrn) || [];
    candidates.push(candidate);
    unitPriceCandidates.set(row.ingredientMrn, candidates);
  }

  const catalogMrns = new Set([
    ...CATALOG.items.map((item) => mrn(item.mrn)).filter(Boolean),
    ...supplementalOperationalRecipeMrns,
    ...additionalRecipeMrns,
  ]);
  const canonicalCandidatesByAnchor = new Map();
  for (const candidate of canonicalPriceCandidates) {
    const anchors = new Set([
      ...signatureTokens(candidate.canonicalSignature),
      ...signatureTokens(candidate.ingredientSignature),
    ].filter((token) => !substituteGenericTokens.has(token)));
    for (const anchor of anchors) {
      const candidates = canonicalCandidatesByAnchor.get(anchor) || [];
      candidates.push(candidate);
      canonicalCandidatesByAnchor.set(anchor, candidates);
    }
  }
  const recipes = {};
  const addComponent = (recipeMrn, row, key, component) => {
    const current = recipes[recipeMrn] || { recipeName: row.recipeName, components: [], unpricedComponents: [], seen: new Set() };
    if (!current.seen.has(key)) {
      current.seen.add(key);
      component.allocationPerPortion == null ? current.unpricedComponents.push(component) : current.components.push(component);
    }
    recipes[recipeMrn] = current;
  };

  const priceBasisFor = (row) => {
    const targetSignature = ingredientSignature(row.ingredientName);
    const directCandidates = unitPriceCandidates.get(row.ingredientMrn) || [];
    const approvedUnitConversion = approvedIngredientUnitConversions.get(row.ingredientMrn);
    const directResult = selectedUnitPriceResult(directCandidates.filter((candidate) => candidate.sourceType !== "snapshot residual inference"), row.unit, { ingredientForm: targetSignature, allowFluidOunceOunce: approvedUnitConversion?.allowFluidOunceOunce, allowTablespoonOunce: approvedUnitConversion?.allowTablespoonOunce });
    if (directResult.candidate) return { priceBasis: directResult.candidate, source: "exact MRN", approvedUnitConversion };
    if (directCandidates.some((candidate) => candidate.sourceType !== "snapshot residual inference") && directResult.conflict.startsWith("Conflicting")) return { priceBasis: null, conflict: directResult.conflict };

    const formMatches = canonicalPriceCandidates.filter((candidate) => (
      matchingIngredientForm(targetSignature, candidate.canonicalSignature)
      || matchingIngredientForm(targetSignature, candidate.ingredientSignature)
    ));
    const allowsSliceEach = targetSignature.includes("slice") && formMatches.some((candidate) => candidate.canonicalSignature.includes("slice") || candidate.ingredientSignature.includes("slice"));
    const matchedResult = selectedUnitPriceResult(formMatches, row.unit, { allowSliceEach: allowsSliceEach, ingredientForm: targetSignature, allowFluidOunceOunce: approvedUnitConversion?.allowFluidOunceOunce });
    if (matchedResult.candidate) return { priceBasis: matchedResult.candidate, source: "normalized ingredient form", allowsSliceEach };
    if (formMatches.length && matchedResult.conflict.startsWith("Conflicting")) return { priceBasis: null, conflict: matchedResult.conflict };
    const inferred = selectedUnitPrice(directCandidates.filter((candidate) => candidate.sourceType === "snapshot residual inference"), row.unit, { ingredientForm: targetSignature, allowFluidOunceOunce: approvedUnitConversion?.allowFluidOunceOunce, allowTablespoonOunce: approvedUnitConversion?.allowTablespoonOunce });
    if (inferred) return { priceBasis: inferred, source: "exact MRN", approvedUnitConversion };

    const approvedSubstitution = approvedIngredientSubstitutions.get(row.ingredientMrn);
    if (approvedSubstitution) {
      const approvedCandidate = canonicalPriceCandidates.find((candidate) => candidate.ingredientMrn === approvedSubstitution.priceSourceMrn);
      const approvedPrice = selectedUnitPrice(approvedCandidate ? [approvedCandidate] : [], row.unit, {
        ingredientForm: targetSignature,
        allowLeafyGreensCupOunce: approvedSubstitution.allowLeafyGreensCupOunce,
      });
      if (!approvedPrice) throw new Error(`Approved substitute source MRN ${approvedSubstitution.priceSourceMrn} is unavailable or cannot convert ${row.ingredientName}.`);
      return { priceBasis: approvedPrice, source: "approved ingredient substitution", isSubstitutePrice: true, approvedSubstitution };
    }

    // Last price-source tier: a named, unit-convertible Ingredient Snapshot
    // candidate with the closest real ingredient-name anchor. This is not an
    // exact canonical price, so it is carried through to the UI as a chef
    // review flag instead of being presented as an exact match.
    const targetAnchors = signatureTokens(targetSignature).filter((token) => /^[a-z]+$/.test(token) && !substituteGenericTokens.has(token));
    const candidatePool = new Map();
    for (const anchor of targetAnchors) {
      for (const candidate of canonicalCandidatesByAnchor.get(anchor) || []) {
        candidatePool.set(`${candidate.recipeMrn}|${candidate.ingredientMrn}|${candidate.unit}`, candidate);
      }
    }
    const substituteCandidates = [...candidatePool.values()]
      .map((candidate) => ({
        ...candidate,
        substituteScore: Math.max(
          substituteScore(targetSignature, candidate.canonicalSignature),
          substituteScore(targetSignature, candidate.ingredientSignature),
        ),
      }))
      .filter((candidate) => candidate.substituteScore > 0)
      .sort((a, b) => b.substituteScore - a.substituteScore
        || a.canonicalSignature.localeCompare(b.canonicalSignature)
        || a.ingredientMrn.localeCompare(b.ingredientMrn));
    const substitute = selectedUnitPrice(substituteCandidates, row.unit, { ingredientForm: targetSignature });
    return substitute ? { priceBasis: substitute, source: "substitute ingredient-name match", isSubstitutePrice: true } : null;
  };

  for (const row of recipeRows) {
    if (!catalogMrns.has(row.recipeMrn) || row.excluded || !Number.isFinite(row.recipeYield) || row.recipeYield <= 0 || !/^\d{7}$/.test(row.glCode)) continue;
    const source = priceBasisFor(row);
    const priceBasis = source?.priceBasis;
    const componentKey = [row.ingredientMrn, row.quantity, row.unit, row.recipeYield, row.glCode].join("|");
    if (!priceBasis) {
      addComponent(row.recipeMrn, row, componentKey, {
        ingredientMrn: row.ingredientMrn,
        ingredientName: row.ingredientName,
        quantity: row.quantity,
        unit: row.unit,
        recipeYield: row.recipeYield,
        glCode: row.glCode,
        residualAttributionEligible: true,
        allocationPerPortion: null,
        costStatus: "Unknown / Needs review",
        costReview: source?.conflict || "Canonical ingredient price unavailable.",
      });
      continue;
    }
    const requestedQuantity = row.quantity / row.recipeYield;
    const sourceQuantity = convertAmount(requestedQuantity, row.unit, priceBasis.unit, { allowSliceEach: Boolean(source.allowsSliceEach), allowLeafyGreensCupOunce: Boolean(source.approvedSubstitution?.allowLeafyGreensCupOunce), allowFluidOunceOunce: Boolean(source.approvedUnitConversion?.allowFluidOunceOunce), allowTablespoonOunce: Boolean(source.approvedUnitConversion?.allowTablespoonOunce), ingredientForm: ingredientSignature(row.ingredientName) });
    const sourceUnitCost = priceBasis.unitPrice * priceBasis.recipeYield / priceBasis.quantity;
    const allocation = Number((sourceQuantity / priceBasis.quantity * priceBasis.unitPrice * priceBasis.recipeYield).toFixed(4));
    const oneRequestedUnitInSource = convertAmount(1, row.unit, priceBasis.unit, { allowSliceEach: Boolean(source.allowsSliceEach), allowLeafyGreensCupOunce: Boolean(source.approvedSubstitution?.allowLeafyGreensCupOunce), allowFluidOunceOunce: Boolean(source.approvedUnitConversion?.allowFluidOunceOunce), allowTablespoonOunce: Boolean(source.approvedUnitConversion?.allowTablespoonOunce), ingredientForm: ingredientSignature(row.ingredientName) });
    const unitPrice = Number((oneRequestedUnitInSource * sourceUnitCost).toFixed(4));
    if (!(allocation > 0)) continue;
    addComponent(row.recipeMrn, row, componentKey, {
      ingredientMrn: row.ingredientMrn,
      ingredientName: row.ingredientName,
      quantity: row.quantity,
      unit: row.unit,
      recipeYield: row.recipeYield,
      unitPrice,
      priceSourceMrn: priceBasis.ingredientMrn,
      priceSourceUnit: priceBasis.unit,
      priceSourceRecipeMrn: priceBasis.recipeMrn,
      priceSourceRecipeName: priceBasis.recipeName,
      priceSourceSheet: priceBasis.sourceSheet,
      priceSourceRow: priceBasis.sourceRow,
      priceSourceConversion: `${Number(requestedQuantity.toFixed(8))} ${unitKey(row.unit)} = ${Number(sourceQuantity.toFixed(8))} ${unitKey(priceBasis.unit)}; ${Number(sourceQuantity.toFixed(8))} × $${sourceUnitCost.toFixed(6)}/${unitKey(priceBasis.unit)} = $${allocation.toFixed(4)} per finished portion`,
      priceSourceNote: `${priceBasis.sourceType === "snapshot residual inference"
        ? `Ingredient Snapshot residual price (${priceBasis.observationCount} source recipes).`
        : source.source === "exact MRN"
        ? "Canonical Ingredient: price reference."
        : source.source === "substitute ingredient-name match"
        ? `Substitute price used: closest Ingredient Snapshot name match (${priceBasis.recipeName.replace(/^Ingredient:\s*/i, "")}).`
        : source.source === "approved ingredient substitution"
        ? `Substitute price used: approved ${source.approvedSubstitution.name} reference (MRN ${source.approvedSubstitution.priceSourceMrn}). ${source.approvedSubstitution.conversionNote}`
        : "Canonical normalized ingredient-form price reference."}${source.approvedUnitConversion ? ` ${source.approvedUnitConversion.conversionNote}` : ""}${supportsShreddedCheeseDensity(ingredientSignature(row.ingredientName)) && unitKey(row.unit) !== unitKey(priceBasis.unit)
        ? " Shredded/grated cheese uses 4 tablespoons per ounce."
        : ""}${ingredientDensityOuncesPerCup(ingredientSignature(row.ingredientName)) != null && unitKey(row.unit) !== unitKey(priceBasis.unit)
        ? " Uses the standardized ingredient-form density conversion."
        : ""}`,
      glCode: row.glCode,
      isSubstitutePrice: Boolean(source.isSubstitutePrice),
      costStatus: source.isSubstitutePrice ? "Needs review" : "Source backed",
      costReview: source.isSubstitutePrice ? "Substitute price source requires operator review." : "",
      allocationPerPortion: allocation,
    });
  }

  const compactRecipes = Object.fromEntries(Object.entries(recipes).map(([recipeMrn, recipe]) => [recipeMrn, {
    recipeName: recipe.recipeName,
    components: recipe.components.sort((a, b) => a.ingredientName.localeCompare(b.ingredientName)),
    unpricedComponents: recipe.unpricedComponents.sort((a, b) => a.ingredientName.localeCompare(b.ingredientName)),
  }]));
  const payload = {
    resource: {
      title: "Ingredient Costing 12.14",
      file: "/resources/Ingredient_Costing_12.14.xlsx",
      lookupMethod: "Canonical Ingredient: price references, using exact MRN first and then high-confidence normalized ingredient-form matching. Includes standard volume/weight/metric conversions, explicitly matched slice/each forms, shredded/grated cheese at 4 tablespoons per ounce, form-limited avocado/butter density conversions, and approved named substitutions. Fallback substitutes require strong food-identity overlap, exclude supplier/brand words, and reject conflicting product or preparation types. When exact pricing is unavailable, a single unresolved recipe component may receive the authoritative Item + Waste Cost remainder at runtime on its existing mapped G/L; multiple unresolved components still require chef review. Ordinary menu rows are never used directly as ingredient prices.",
    },
    recipes: compactRecipes,
  };
  return payload;
}

function main() {
  const payload = compileIngredientCosting();
  const compactRecipes = payload.recipes;
  const rendered = `${JSON.stringify(payload, null, 2)}\n`;
  if (process.argv.includes("--check")) {
    if (readFileSync(outputPath, "utf8").replace(/\r\n/g, "\n") !== rendered) throw new Error("Ingredient Costing lookup is stale. Run node scripts/build-ingredient-costing-lookup.mjs.");
    console.log(`Ingredient Costing lookup is current: ${Object.keys(compactRecipes).length} recipes.`);
    return;
  }
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, rendered);
  console.log(`Built Ingredient Costing lookup: ${Object.keys(compactRecipes).length} recipes.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
