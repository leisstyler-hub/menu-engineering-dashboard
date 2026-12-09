import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import ANALYSIS from "../src/data/allMenusWpAnalysis.json" with { type: "json" };
import COSTING from "../api/data/ingredientCosting91926.json" with { type: "json" };
import { BALTI_PRODUCTION_BY_SOURCE, BALTI_PRODUCTION_EFFECTIVE_WEEK } from "../src/features/commissary-ordering/baltiProductionPolicy.js";
import { BIBIMBOWL_OPTIONS } from "../src/features/commissary-ordering/dailyGlobalCatalog.js";
import { GLOBAL_ORDERING_PROGRAM } from "../src/features/commissary-ordering/globalCycleCatalog.js";

const root = resolve(import.meta.dirname, "..");
const outputPath = resolve(root, "src/features/commissary-ordering/globalProductionCatalog.js");
const round = (value) => Number(Number(value).toFixed(6));
const clean = (value) => String(value ?? "").normalize("NFKC").trim().replace(/\s+/g, " ");
const stripPrefix = (value) => clean(value).replace(/^(?:AMZ|EURNA|EUR|THJV|THS|RA|EXC|SUB):\s*/i, "");

const inUnitOnlyMrns = new Set(["5365.6"]); // Kielbasa Sausage — Alex review, 2026-11-05.
const excludedRecipeMrns = new Set(["60487"]); // Pork Brine is excluded from Week 3 production.
const reviewedSupplementalOutputs = Object.freeze({
  "global|amz-balti|212486.1|1-serving-s": [{
    id: "global-production|reviewed|butter-chicken-sauce",
    type: "subrecipe",
    mrn: "165741.16-sauce",
    name: "Butter Chicken Sauce",
    // The authoritative finished recipe yields 3/4 cup per serving. Keep the
    // sauce's reviewed per-serving cost while exposing its 6-fl-oz production
    // requirement so Prep, Assembly and Pack Out can display gallon volume.
    quantity: 6,
    unit: "fluid ounce",
    // EUR Butter Chicken cost $2.13 - 16 lb / 77 portions of chicken at $6.72/lb - Tikka Marinade $0.346667.
    costPerPortion: 0.38697,
    glCode: "4111011",
    sourceRecipeId: "BOOK_2-page-119",
  }],
});
const proteinName = /\b(chicken|beef|steak|brisket|pork|bacon|ham|turkey|lamb|duck|goat|salmon|tuna|shrimp|prawn|cod|steelhead|fish|seafood|crab|lobster|tilapia|mahi|pollock|trout|sausage|tofu|tempeh|paneer|jackfruit|portobello|eggplant)\b/i;
const proteinRecipeName = /\b(?:murga tikka|laziz chicken|malai chicken|marinated lamb|marinated shrimp)\b/i;
const unitPreparedName = /\b(rice|naan)\b/i;
const rawAnimalProteinName = /\b(chicken|beef|steak|brisket|pork|bacon|ham|turkey|lamb|duck|goat|salmon|tuna|shrimp|prawn|cod|steelhead|fish|seafood|crab|lobster|tilapia|mahi|pollock|trout|sausage)\b/i;
const preparedFlavorName = /\b(sauce|broth|stock|bouillon|base|seasoning|extract|gelatin)\b/i;
const unitPlantProteinName = /\b(paneer|tofu|tempeh|plant[- ]?based|meatless)\b/i;
const looseKitchenInputName = /\b(?:canola(?: oil)?|kosher salt|black pepper)\b|^spice,/i;
const riceOrWaterName = /\b(?:rice|water)\b/i;
const operationalUnitPrices = new Map([
  // Alex review: 2.5 lb whole bag at a true cost of $6.00.
  ["8061|ounce", 6 / 40],
]);
const transferPriceCandidates = new Map();
for (const component of Object.values(GLOBAL_ORDERING_PROGRAM.itemTransferComponents || {}).flat()) {
  const quantity = Number(component.quantity || 0);
  const cost = Number(component.costPerPortion);
  if (!(quantity > 0) || !(cost > 0) || !component.mrn) continue;
  const key = String(component.mrn);
  const rows = transferPriceCandidates.get(key) || [];
  rows.push({ unit: clean(component.unit).toLowerCase(), unitPrice: cost / quantity });
  transferPriceCandidates.set(key, rows);
}

function numberToken(value) {
  const token = clean(value).replace(/½/g, "1/2").replace(/¼/g, "1/4").replace(/¾/g, "3/4");
  if (/^\d+-\d+\/\d+$/.test(token)) {
    const [whole, fraction] = token.split("-");
    const [numerator, denominator] = fraction.split("/").map(Number);
    return Number(whole) + numerator / denominator;
  }
  if (/^\d+\/\d+$/.test(token)) {
    const [numerator, denominator] = token.split("/").map(Number);
    return numerator / denominator;
  }
  return Number(token);
}

function measurement(value) {
  const source = clean(value).toLowerCase().replace(/½/g, "1/2").replace(/¼/g, "1/4").replace(/¾/g, "3/4");
  const parts = [...source.matchAll(/(\d+(?:\.\d+)?(?:-\d+\/\d+)?|\d+\/\d+)\s*([a-z]+)/g)]
    .map((match) => ({ value: numberToken(match[1]), unit: match[2] }));
  if (!parts.length || parts.some(({ value: amount }) => !Number.isFinite(amount))) return null;
  const weight = { lb: 16, lbs: 16, pound: 16, pounds: 16, oz: 1, ounce: 1, ounces: 1 };
  const volume = { gal: 128, gallon: 128, gallons: 128, qt: 32, quart: 32, quarts: 32, cup: 8, cups: 8, floz: 1, tbsp: 0.5, tsp: 1 / 6 };
  if (parts.every(({ unit }) => unit in weight)) return { value: parts.reduce((sum, part) => sum + part.value * weight[part.unit], 0), unit: "ounce", family: "weight" };
  if (parts.every(({ unit }) => unit in volume)) return { value: parts.reduce((sum, part) => sum + part.value * volume[part.unit], 0), unit: "fluid ounce", family: "volume" };
  if (parts.length === 1) {
    const unit = { ea: "each", each: "each", piece: "each", pieces: "each", serving: "serving", servings: "serving" }[parts[0].unit] || parts[0].unit;
    return { value: parts[0].value, unit, family: unit };
  }
  return null;
}

const recipesById = new Map(ANALYSIS.recipes.map((recipe) => [recipe.id, recipe]));
const recipesByMrn = new Map();
for (const recipe of ANALYSIS.recipes) {
  const list = recipesByMrn.get(String(recipe.mrn)) || [];
  list.push(recipe);
  recipesByMrn.set(String(recipe.mrn), list);
}

function rootRecipe(item) {
  return (recipesByMrn.get(String(item.mrn)) || [])
    .sort((left, right) => (right.components?.length || 0) - (left.components?.length || 0))[0] || null;
}

function childPortions(edgeMeasure, child, parent, currentPortions) {
  const childPortion = measurement(child.portion);
  if (edgeMeasure && childPortion && edgeMeasure.family === childPortion.family && childPortion.value > 0) {
    return currentPortions * edgeMeasure.value / Number(parent.batchServings || 1) / childPortion.value;
  }
  if (Number(child.batchServings) > 0 && Number(parent.batchServings) > 0) {
    return currentPortions * Number(child.batchServings) / Number(parent.batchServings);
  }
  return currentPortions;
}

function collectOutputs(recipe, currentPortions = 1, seen = new Set()) {
  if (!recipe || seen.has(recipe.id)) return [];
  const nextSeen = new Set(seen).add(recipe.id);
  return (recipe.components || []).flatMap((edge) => {
    const child = recipesById.get(edge.childId);
    if (!child || excludedRecipeMrns.has(String(child.mrn)) || unitPreparedName.test(child.name)) return [];
    const edgeMeasure = measurement(edge.quantity);
    const quantity = edgeMeasure ? currentPortions * edgeMeasure.value / Number(recipe.batchServings || 1) : null;
    const portions = childPortions(edgeMeasure, child, recipe, currentPortions);
    if (proteinName.test(child.name)) return collectOutputs(child, portions, nextSeen);
    if (!(quantity > 0)) return [];
    return [{
      id: `global-production|${child.mrn || child.id}`,
      type: "subrecipe",
      mrn: String(child.mrn || ""),
      name: stripPrefix(child.name),
      quantity: round(quantity),
      unit: edgeMeasure.unit,
      costPerPortion: Number.isFinite(Number(child.cost)) ? round(Number(child.cost) * portions) : null,
      glCode: "4111011",
      sourceRecipeId: child.id,
    }];
  });
}

function ingredientOutputs(item, { prep = false, excludeRiceWater = true } = {}) {
  const costing = COSTING.recipes[String(item.mrn)] || {};
  return [...(costing.components || []), ...(costing.unpricedComponents || [])].flatMap((component) => {
    const name = clean(component.ingredientName);
    if (isUnitProteinIngredient(name) || (excludeRiceWater && riceOrWaterName.test(name)) || (prep && looseKitchenInputName.test(name))) return [];
    const quantity = Number(component.quantity || 0) / Number(component.recipeYield || 1);
    if (!(quantity > 0)) return [];
    return [{
      id: `global-production|ingredient|${component.ingredientMrn}`,
      type: "ingredient",
      mrn: String(component.ingredientMrn || ""),
      name,
      quantity: round(quantity),
      unit: clean(component.unit).toLowerCase(),
      costPerPortion: Number(component.allocationPerPortion) > 0 ? round(component.allocationPerPortion) : null,
      glCode: component.glCode || "4111011",
      sourceRecipeId: String(item.mrn),
      carryThroughPhases: true,
      productionPhase: /sauce|glaze|mayo|dressing/i.test(name) ? "sauce" : "component",
    }];
  });
}

function carryReviewedOutput(output) {
  return { ...output, carryThroughPhases: true, productionPhase: /sauce|glaze|mayo|dressing/i.test(output.name) ? "sauce" : "component" };
}

function aggregateOutputs(outputs = []) {
  const aggregated = new Map();
  for (const output of outputs) {
    const key = `${output.mrn}|${output.name}|${output.unit}`;
    const prior = aggregated.get(key);
    aggregated.set(key, prior ? {
      ...prior,
      quantity: round(prior.quantity + output.quantity),
      costPerPortion: Number.isFinite(Number(prior.costPerPortion)) && Number.isFinite(Number(output.costPerPortion))
        ? round(Number(prior.costPerPortion) + Number(output.costPerPortion))
        : prior.costPerPortion ?? output.costPerPortion,
    } : output);
  }
  return [...aggregated.values()];
}

const bibimbowlSauces = Object.freeze([
  { mrn: "142259", name: "Ssamjang Sauce", quantity: 1, unit: "fluid ounce", costPerPortion: 0.28 },
  { mrn: "86977", name: "Unagi Sauce", quantity: 1, unit: "fluid ounce", costPerPortion: 0.1 },
  { mrn: "147394", name: "Yuzu Mayo", quantity: 1, unit: "fluid ounce", costPerPortion: 0.65 },
]);

function bibimbowlOutputs(item, { prep = false } = {}) {
  const recipeOutputs = collectOutputs(rootRecipe(item)).filter(({ mrn }) => !["5354.11", "86422", "86423", "86424", "86425", "86426"].includes(String(mrn))).map(carryReviewedOutput);
  const direct = ingredientOutputs(item, { prep, excludeRiceWater: true }).filter(({ mrn }) => !prep || String(mrn) !== "7414");
  const kimchi = direct.find(({ mrn }) => String(mrn) === "177813");
  if (kimchi && !(kimchi.costPerPortion > 0)) kimchi.costPerPortion = 1.1533;
  const sauces = bibimbowlSauces.map((output) => carryReviewedOutput({ id: `global-production|${output.mrn}`, type: "subrecipe", glCode: "4111011", sourceRecipeId: String(item.mrn), ...output }));
  return aggregateOutputs([...recipeOutputs, ...direct, ...sauces]);
}

function baltiPhaseName(policy, phase) {
  const base = policy.itemName.replace(/\s+Plate$/i, "").replace(/\s+\(Murgh Makhani\)$/i, "");
  if (phase === "marinade") {
    if (["165741.16", "165741.20"].includes(policy.mainRecipeMrn)) return "Tikka Marinade";
    if (policy.mainRecipeMrn === "165741.14") return "Palak Chicken Marinade";
    return `${base} Marinade`;
  }
  if (policy.mainRecipeMrn === "165741.14") return "Chicken Palak Sauce";
  if (policy.mainRecipeMrn === "165741.16") return "Butter Chicken Sauce";
  if (policy.mainRecipeMrn === "165741.23") return "Matar Paneer Sauce";
  if (/\b(?:curry|sauce|gravy|masala|korma|kurma|moilee|vindaloo|rogan josh|chettinad|makhni|matar)\b/i.test(base)) return base;
  return `${base} Sauce`;
}

function baltiPrepOutputs(policy, legacyOutputs = []) {
  const support = legacyOutputs.filter(({ name }) => /\b(?:raita|chutney)\b/i.test(String(name || "")));
  const phase = [];
  if (policy.marinade) phase.push({
    id: `global-production|balti|${policy.mainRecipeMrn}|marinade`,
    type: "subrecipe",
    mrn: ["165741.16", "165741.20"].includes(policy.mainRecipeMrn) ? "165741.29" : `${policy.mainRecipeMrn}-marinade`,
    name: baltiPhaseName(policy, "marinade"),
    quantity: 0.5,
    unit: "fluid ounce",
    glCode: "4111011",
    sourceRecipeId: policy.mainRecipeMrn,
    productionPhase: "marinade",
    carryThroughPhases: true,
  });
  if (policy.sauce) phase.push({
    id: `global-production|balti|${policy.mainRecipeMrn}|sauce`,
    type: "subrecipe",
    mrn: `${policy.mainRecipeMrn}-sauce`,
    name: baltiPhaseName(policy, "sauce"),
    quantity: 8,
    unit: "fluid ounce",
    glCode: "4111011",
    sourceRecipeId: policy.mainRecipeMrn,
    productionPhase: "sauce",
    carryThroughPhases: true,
  });
  if (policy.mainRecipeMrn === "165741.23") phase.push({
    id: "global-production|balti|165741.23|peas",
    type: "ingredient",
    mrn: "4877",
    name: "Peas, Green, Frozen",
    quantity: 1.333333,
    unit: "ounce",
    costPerPortion: 0.4533,
    glCode: "4111009",
    sourceRecipeId: policy.mainRecipeMrn,
    productionPhase: "component",
    carryThroughPhases: true,
  });
  return [...support, ...phase];
}

function isUnitProteinIngredient(name = "") {
  const value = String(name || "");
  return unitPlantProteinName.test(value) || (rawAnimalProteinName.test(value) && !preparedFlavorName.test(value));
}

function convertedQuantity(quantity, fromUnit, toUnit) {
  const aliases = new Map([["floz", "fluid ounce"], ["fl oz", "fluid ounce"], ["oz", "ounce"], ["lb", "pound"]]);
  const from = aliases.get(fromUnit) || fromUnit;
  const to = aliases.get(toUnit) || toUnit;
  if (from === to) return quantity;
  const weight = { pound: 16, ounce: 1, kg: 35.273962, g: 0.035273962 };
  const volume = { gallon: 128, quart: 32, cup: 8, "fluid ounce": 1, tbsp: 0.5, tsp: 1 / 6 };
  if (from in weight && to in weight) return quantity * weight[from] / weight[to];
  if (from in volume && to in volume) return quantity * volume[from] / volume[to];
  return null;
}

function resolvedAllocation(component) {
  if (Number(component.allocationPerPortion) > 0) return Number(component.allocationPerPortion);
  const requestedUnit = clean(component.unit).toLowerCase();
  const requestedQuantity = Number(component.quantity || 0) / Number(component.recipeYield || 1);
  const reviewedUnitPrice = operationalUnitPrices.get(`${component.ingredientMrn}|${requestedUnit}`);
  if (reviewedUnitPrice != null) return round(requestedQuantity * reviewedUnitPrice);
  for (const candidate of transferPriceCandidates.get(String(component.ingredientMrn || "")) || []) {
    const converted = convertedQuantity(requestedQuantity, requestedUnit, candidate.unit);
    if (converted != null) return round(converted * candidate.unitPrice);
  }
  return null;
}

function baltiTransferOutputs(policy, supportOutputs = []) {
  const root = (recipesByMrn.get(policy.mainRecipeMrn) || [])[0];
  if (!root) throw new Error(`Balti recipe graph is missing recipe ${policy.mainRecipeMrn}.`);
  const proteinCosts = [];
  const nonProteinCosts = [];
  const unresolvedNonProtein = [];
  const collectComponentCosts = (recipe, currentPortions = 1) => {
    const costing = COSTING.recipes[String(recipe.mrn || "")];
    for (const component of [...(costing?.components || []), ...(costing?.unpricedComponents || [])]) {
      const allocation = resolvedAllocation(component);
      if (isUnitProteinIngredient(component.ingredientName)) {
        if (!(allocation > 0)) throw new Error(`Balti recipe ${recipe.mrn} has an unpriced unit-protein component: ${component.ingredientName}.`);
        proteinCosts.push(round(allocation * currentPortions));
      } else if (allocation > 0) nonProteinCosts.push(round(allocation * currentPortions));
      else unresolvedNonProtein.push(`${component.ingredientMrn}:${component.ingredientName}`);
    }
  };
  collectComponentCosts(root);
  for (const edge of root.components || []) {
    const child = recipesById.get(edge.childId);
    if (!child || !(proteinName.test(child.name) || proteinRecipeName.test(child.name))) continue;
    collectComponentCosts(child, childPortions(measurement(edge.quantity), child, root, 1));
  }
  const proteinCost = round(proteinCosts.reduce((sum, value) => sum + value, 0));
  const directNonProteinCost = round(nonProteinCosts.reduce((sum, value) => sum + value, 0));
  const recipeCost = Number(root.cost);
  if (!(recipeCost > 0)) throw new Error(`Balti recipe ${policy.mainRecipeMrn} is missing its authoritative portion cost.`);
  if ((rawAnimalProteinName.test(policy.itemName) || unitPlantProteinName.test(policy.itemName)) && !(proteinCost > 0)) {
    throw new Error(`Balti recipe ${policy.mainRecipeMrn} did not expose a costed unit-protein component.`);
  }
  const recipeRemainder = round(Math.max(0, recipeCost - proteinCost));
  // Both values are source-backed but answer different data vintages: the
  // original recipe remainder uses its embedded protein price, while the
  // component allocation uses current canonical ingredient snapshots. Use
  // the lower positive value so a protein-price mismatch can never leak raw
  // protein cost into the Commissary transfer.
  const positiveCosts = [recipeRemainder, directNonProteinCost].filter((value) => value > 0);
  if (!positiveCosts.length) throw new Error(`Balti recipe ${policy.mainRecipeMrn} has no defensible non-protein transfer cost.`);
  const commissaryCost = round(Math.min(...positiveCosts));
  const support = supportOutputs.filter(({ name }) => /\b(?:raita|chutney)\b/i.test(String(name || ""))).map((output) => ({
    id: `global-transfer|production|${output.mrn || output.id}`,
    mrn: output.mrn,
    name: output.name,
    quantity: output.quantity,
    unit: output.unit,
    costPerPortion: output.costPerPortion,
    glCode: output.glCode || "4111011",
  }));
  const mainPhase = policy.sauce ? "sauce" : "marinade";
  const phaseQuantity = mainPhase === "sauce" ? 8 : 0.5;
  const matarPeaCost = policy.mainRecipeMrn === "165741.23" ? 0.4533 : 0;
  const mainCost = round(Math.max(0, commissaryCost - matarPeaCost));
  return [...support, {
    id: `global-transfer|balti|${policy.mainRecipeMrn}|${mainPhase}`,
    mrn: `${policy.mainRecipeMrn}-${mainPhase}`,
    name: baltiPhaseName(policy, mainPhase),
    quantity: phaseQuantity,
    unit: "fluid ounce",
    costPerPortion: mainCost,
    glCode: "4111011",
    sourceRecipeId: policy.mainRecipeMrn,
    costBasis: `Lower source-backed non-protein value: recipe remainder ${recipeRemainder}; current component allocation ${directNonProteinCost}.`,
    costReview: unresolvedNonProtein.length ? `Unpriced source components retained for review: ${[...new Set(unresolvedNonProtein)].join("; ")}` : "",
  }, ...(matarPeaCost ? [{
    id: "global-transfer|balti|165741.23|peas",
    mrn: "4877",
    name: "Peas, Green, Frozen",
    quantity: 1.333333,
    unit: "ounce",
    costPerPortion: matarPeaCost,
    glCode: "4111009",
    sourceRecipeId: policy.mainRecipeMrn,
  }] : [])];
}

const rules = {};
for (const item of GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items }) => items)).filter(({ category }) => category === "entree")) {
  if (inUnitOnlyMrns.has(String(item.mrn))) {
    rules[item.id] = { mode: "in-unit", itemName: item.name, outputs: [] };
    continue;
  }
  const outputs = collectOutputs(rootRecipe(item));
  const combined = [...outputs, ...(reviewedSupplementalOutputs[item.id] || [])];
  const deduped = aggregateOutputs(combined);
  const baltiPolicy = BALTI_PRODUCTION_BY_SOURCE[item.id];
  const supportingOutputs = deduped.filter(({ name }) => /\b(?:raita|chutney)\b/i.test(String(name || "")));
  rules[item.id] = {
    mode: deduped.length ? "recipe-tree" : "direct-components",
    itemName: item.name,
    outputs: deduped,
    ...(baltiPolicy ? {
      effectiveOverrides: [{
        effectiveWeek: BALTI_PRODUCTION_EFFECTIVE_WEEK,
        authority: "Original AMZ: Balti master-menu recipe and Balti recipe pack",
        evidence: baltiPolicy.evidence || "Original recipe contains a curry/sauce phase and no separate marinade.",
        replaceDirectComponents: true,
        outputs: baltiPrepOutputs(baltiPolicy, deduped),
        transferOutputs: baltiTransferOutputs(baltiPolicy, deduped),
      }],
    } : {}),
    ...(item.menu === "AMZ: Lotus" ? {
      authority: "AMZ: Lotus master-menu recipe costing",
      replaceDirectComponents: true,
      outputs: aggregateOutputs([...deduped.map(carryReviewedOutput), ...ingredientOutputs(item, { prep: true })]),
      transferOutputs: aggregateOutputs([...deduped.map(carryReviewedOutput), ...ingredientOutputs(item, { prep: false })]),
    } : {}),
    ...(item.menu === "AMZ: House of Teriyaki" ? {
      authority: "AMZ: House of Teriyaki master-menu recipe tree",
      replaceDirectComponents: true,
      outputs: deduped.map(carryReviewedOutput),
      transferOutputs: deduped.map(carryReviewedOutput),
    } : {}),
  };
}

for (const item of BIBIMBOWL_OPTIONS.filter(({ category }) => category === "entree")) {
  rules[item.id] = {
    mode: "recipe-tree",
    itemName: item.name,
    authority: "AMZ: Bibimbowl master-menu recipe tree and reviewed commissary component policy",
    replaceDirectComponents: true,
    outputs: bibimbowlOutputs(item, { prep: true }),
    transferOutputs: bibimbowlOutputs(item, { prep: false }),
  };
}

for (const item of GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items }) => items)).filter(({ menu, category, name }) => menu === "AMZ: Lotus" && category === "side" && !/rice$/i.test(String(name)))) {
  const prep = ingredientOutputs(item, { prep: true, excludeRiceWater: true });
  const transfer = ingredientOutputs(item, { prep: false, excludeRiceWater: true });
  rules[item.id] = {
    mode: prep.length ? "recipe-tree" : "direct-components",
    itemName: item.name,
    authority: "AMZ: Lotus master-menu side recipe; composed at Commissary",
    replaceDirectComponents: true,
    outputs: prep,
    transferOutputs: transfer,
  };
}

const payload = {
  version: 3,
  effectiveDate: "2026-11-16",
  source: {
    recipeGraph: ANALYSIS.basis,
    sourceSha256: ANALYSIS.sourceSha256,
    review: "Alex week-by-week Global commissary production review, 2026-11-05",
  },
  excludedRecipeMrns: [...excludedRecipeMrns],
  inUnitOnlyMrns: [...inUnitOnlyMrns],
  rules,
};

const output = `// Generated by scripts/build-global-commissary-production.mjs.\n// Reviewed recipe-output policy only; proprietary methods are not projected.\n\nexport const GLOBAL_COMMISSARY_PRODUCTION = Object.freeze(${JSON.stringify(payload, null, 2)});\n`;
if (process.argv.includes("--check")) {
  if (readFileSync(outputPath, "utf8").replace(/\r\n/g, "\n") !== output) throw new Error("Global commissary production catalog is stale.");
} else writeFileSync(outputPath, output);

console.log(JSON.stringify({
  rules: Object.keys(rules).length,
  recipeTree: Object.values(rules).filter(({ mode }) => mode === "recipe-tree").length,
  directComponents: Object.values(rules).filter(({ mode }) => mode === "direct-components").length,
  inUnit: Object.values(rules).filter(({ mode }) => mode === "in-unit").length,
  outputs: Object.values(rules).reduce((sum, rule) => sum + rule.outputs.length, 0),
}, null, 2));
