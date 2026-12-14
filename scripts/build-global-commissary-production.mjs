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
const portoPotatoWedgeId = "global|amz-porto|121015|4-oz-portion";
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
const unitPreparedStapleName = /\b(rice|naan)\b/i;
const rawAnimalProteinName = /\b(chicken|beef|steak|brisket|pork|bacon|ham|turkey|lamb|duck|goat|salmon|tuna|shrimp|prawn|cod|steelhead|fish|seafood|crab|lobster|tilapia|mahi|pollock|trout|sausage)\b/i;
const preparedFlavorName = /\b(sauce|broth|stock|bouillon|base|seasoning|extract|gelatin)\b/i;
const unitPlantProteinName = /\b(paneer|tofu|tempeh|plant[- ]?based|meatless)\b/i;
const proteinRecipeHint = /\b(chicken|beef|steak|brisket|pork|bacon|ham|turkey|lamb|duck|goat|salmon|tuna|shrimp|prawn|cod|steelhead|fish|seafood|crab|lobster|tilapia|mahi|pollock|trout|sausage|tofu|tempeh|paneer|plant[- ]?based|meatless)\b/i;
const looseKitchenInputName = /\b(?:canola(?: oil)?|kosher salt|salt,\s*kosher|black pepper|pepper,\s*black)\b|^spice,/i;
const waterName = /\bwater\b/i;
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
const ingredientPriceCandidates = new Map();
for (const costing of Object.values(COSTING.recipes || {})) {
  for (const component of costing.components || []) {
    if (!(Number(component.unitPrice) > 0) || !component.ingredientMrn) continue;
    const key = String(component.ingredientMrn);
    const rows = ingredientPriceCandidates.get(key) || [];
    rows.push({ unit: clean(component.priceSourceUnit || component.unit).toLowerCase(), unitPrice: Number(component.unitPrice) });
    ingredientPriceCandidates.set(key, rows);
  }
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

function directCostingComponents(recipe) {
  const costing = COSTING.recipes[String(recipe?.mrn || "")] || {};
  return [...(costing.components || []), ...(costing.unpricedComponents || [])];
}

function recipeContainsUnitProtein(recipe, seen = new Set()) {
  if (!recipe || seen.has(recipe.id)) return false;
  if (directCostingComponents(recipe).some(({ ingredientName }) => isUnitProteinIngredient(ingredientName))) return true;
  const nextSeen = new Set(seen).add(recipe.id);
  return (recipe.components || []).some(({ childId }) => recipeContainsUnitProtein(recipesById.get(childId), nextSeen));
}

function recipeNeedsProteinDecomposition(recipe) {
  return recipeContainsUnitProtein(recipe) || proteinRecipeHint.test(String(recipe?.name || ""));
}

function componentOutput(component, recipe, currentPortions = 1, { prep = false, excludeRiceWater = true, includeUnitProteins = false } = {}) {
  const name = clean(component.ingredientName);
  if ((!includeUnitProteins && isUnitProteinIngredient(name))
    || (excludeRiceWater && isUnitRiceOrWaterIngredient(name))
    || (prep && looseKitchenInputName.test(name))) return null;
  const quantity = Number(component.quantity || 0) / Number(component.recipeYield || 1) * currentPortions;
  if (!(quantity > 0)) return null;
  const allocation = resolvedAllocation(component);
  const costPerPortion = allocation > 0 ? round(allocation * currentPortions) : null;
  const costAuthority = component.priceSourceRecipeMrn
    ? `${component.priceSourceRecipeName || "Canonical ingredient source"} MRN ${component.priceSourceRecipeMrn}.`
    : component.priceSourceNote || "Source-backed retained recipe allocation.";
  return {
    id: `global-production|ingredient|${component.ingredientMrn}`,
    type: "ingredient",
    mrn: String(component.ingredientMrn || ""),
    name,
    quantity: round(quantity),
    unit: clean(component.unit).toLowerCase(),
    costPerPortion,
    costStatus: component.costStatus || (costPerPortion > 0 ? "Source backed" : "Unknown / Needs review"),
    costReview: component.costReview || (costPerPortion > 0 ? "" : "Canonical ingredient allocation unavailable; no whole-entrée or protein cost substituted."),
    costBasis: costPerPortion > 0 ? "Retained commissary-owned ingredient cost; receiving-unit protein and rice excluded before costing." : "",
    costComponents: costPerPortion > 0 ? [{ mrn: String(component.ingredientMrn || ""), name, costPerPortion, authority: costAuthority }] : [],
    priceSourceRecipeMrn: component.priceSourceRecipeMrn || "",
    priceSourceRecipeName: component.priceSourceRecipeName || "",
    priceSourceSheet: component.priceSourceSheet || "",
    priceSourceRow: component.priceSourceRow || null,
    priceSourceConversion: component.priceSourceConversion || "",
    glCode: component.glCode || "4111011",
    sourceRecipeId: String(recipe?.mrn || ""),
    carryThroughPhases: true,
    productionPhase: productionPhase(name),
  };
}

function directIngredientOutputs(recipe, currentPortions = 1, options = {}) {
  return directCostingComponents(recipe)
    .map((component) => componentOutput(component, recipe, currentPortions, options))
    .filter(Boolean);
}

function recipeCostProjection(recipe, currentPortions = 1, seen = new Set()) {
  if (!recipe || seen.has(recipe.id)) return { costPerPortion: 0, components: [], unresolved: [], excluded: [] };
  const nextSeen = new Set(seen).add(recipe.id);
  const components = [];
  const unresolved = [];
  const excluded = [];
  for (const component of directCostingComponents(recipe)) {
    const identity = `${component.ingredientMrn}:${component.ingredientName}`;
    if (isUnitProteinIngredient(component.ingredientName) || isUnitRiceOrWaterIngredient(component.ingredientName)) {
      excluded.push(identity);
      continue;
    }
    const allocation = resolvedAllocation(component);
    if (!(allocation > 0)) {
      unresolved.push(identity);
      continue;
    }
    components.push({
      mrn: String(component.ingredientMrn || ""),
      name: component.ingredientName,
      costPerPortion: round(allocation * currentPortions),
      authority: component.priceSourceRecipeMrn
        ? `${component.priceSourceRecipeName || "Canonical ingredient source"} MRN ${component.priceSourceRecipeMrn}.`
        : component.priceSourceNote || "Source-backed retained recipe allocation.",
    });
  }
  for (const edge of recipe.components || []) {
    const child = recipesById.get(edge.childId);
    if (!child || excludedRecipeMrns.has(String(child.mrn))) continue;
    const portions = childPortions(measurement(edge.quantity), child, recipe, currentPortions);
    const childProjection = recipeCostProjection(child, portions, nextSeen);
    if (childProjection.components.length || childProjection.unresolved.length || childProjection.excluded.length) {
      components.push(...childProjection.components);
      unresolved.push(...childProjection.unresolved);
      excluded.push(...childProjection.excluded);
      continue;
    }
    if (Number(child.cost) > 0) {
      components.push({
        mrn: String(child.mrn || child.id || ""),
        name: stripPrefix(child.name),
        costPerPortion: round(Number(child.cost) * portions),
        authority: `Reviewed source subrecipe ${child.id}.`,
      });
    } else unresolved.push(`${child.mrn || child.id}:${stripPrefix(child.name)}`);
  }
  return {
    costPerPortion: round(components.reduce((sum, component) => sum + Number(component.costPerPortion || 0), 0)),
    components,
    unresolved: [...new Set(unresolved)],
    excluded: [...new Set(excluded)],
  };
}

function collectOutputs(recipe, currentPortions = 1, seen = new Set(), options = {}) {
  if (!recipe || seen.has(recipe.id)) return [];
  const nextSeen = new Set(seen).add(recipe.id);
  const direct = directIngredientOutputs(recipe, currentPortions, options);
  const nested = (recipe.components || []).flatMap((edge) => {
    const child = recipesById.get(edge.childId);
    if (!child || excludedRecipeMrns.has(String(child.mrn))) return [];
    const edgeMeasure = measurement(edge.quantity);
    const quantity = edgeMeasure ? currentPortions * edgeMeasure.value / Number(recipe.batchServings || 1) : null;
    const portions = childPortions(edgeMeasure, child, recipe, currentPortions);
    // Recipe names are never a responsibility boundary. Only a verified
    // unit-supplied protein ingredient causes decomposition of that recipe;
    // every non-protein child, sauce, vegetable and mix-in remains visible.
    if (options.expandAll || recipeNeedsProteinDecomposition(child) || unitPreparedStapleName.test(child.name)) {
      return collectOutputs(child, portions, nextSeen, options);
    }
    if (!(quantity > 0)) return [];
    const costProjection = recipeCostProjection(child, portions);
    const sourceSubrecipeCost = Number(child.cost) > 0 ? round(Number(child.cost) * portions) : null;
    const costPerPortion = sourceSubrecipeCost || (costProjection.costPerPortion > 0 ? costProjection.costPerPortion : null);
    const costComponents = sourceSubrecipeCost ? [{
      mrn: String(child.mrn || child.id || ""),
      name: stripPrefix(child.name),
      costPerPortion: sourceSubrecipeCost,
      authority: `Reviewed source subrecipe ${child.id}.`,
    }] : costProjection.components;
    return [{
      id: `global-production|${child.mrn || child.id}`,
      type: "subrecipe",
      mrn: String(child.mrn || ""),
      name: stripPrefix(child.name),
      quantity: round(quantity),
      unit: edgeMeasure.unit,
      costPerPortion,
      costStatus: sourceSubrecipeCost || (costProjection.costPerPortion > 0 && !costProjection.unresolved.length) ? "Source backed" : costProjection.unresolved.length ? "Needs review" : "Unknown / Needs review",
      costReview: !sourceSubrecipeCost && costProjection.unresolved.length ? `Unpriced retained source components require review: ${costProjection.unresolved.join("; ")}.` : "",
      costBasis: sourceSubrecipeCost ? `Reviewed source subrecipe identity ${child.id}; receiving-unit protein and rice are outside this identity.` : "Retained commissary-owned ingredients are costed independently after receiving-unit protein and rice are excluded.",
      costComponents,
      glCode: "4111011",
      sourceRecipeId: child.id,
      carryThroughPhases: true,
      productionPhase: productionPhase(child.name),
    }];
  });
  return aggregateOutputs([...direct, ...nested]);
}

function ingredientOutputs(item, { prep = false, excludeRiceWater = true } = {}) {
  return directIngredientOutputs(rootRecipe(item) || { mrn: item.mrn }, 1, { prep, excludeRiceWater });
}

function productionPhase(name = "") {
  if (/\b(?:sauce|glaze|mayo|aioli|dressing|vinaigrette|marinade|curry|gravy|chutney|raita|hummus|salsa)\b/i.test(name)) return "sauce";
  if (/\b(?:chopped|diced|sliced|julienne|minced|roasted|sauteed|sautéed|blanched|vegetables?|peppers?|onions?|tomatoes?|cucumbers?|peas?|beans?|broccoli|eggplant|mushrooms?|spinach|kale|cabbage|carrots?|scallions?)\b/i.test(name)) return "vegetable";
  return "component";
}

function carryReviewedOutput(output) {
  const costPerPortion = Number(output.costPerPortion);
  const authority = output.priceSourceRecipeMrn
    ? `${output.priceSourceRecipeName || "Canonical ingredient source"} MRN ${output.priceSourceRecipeMrn}.`
    : output.costBasis || "Reviewed source component allocation.";
  return {
    ...output,
    costStatus: output.costStatus || (costPerPortion > 0 ? "Source backed" : "Unknown / Needs review"),
    costComponents: output.costComponents || (costPerPortion > 0 ? [{ mrn: String(output.mrn || ""), name: output.name, costPerPortion, authority }] : []),
    carryThroughPhases: true,
    productionPhase: productionPhase(output.name),
  };
}

function mergeCostComponents(left = [], right = []) {
  const merged = new Map();
  for (const component of [...left, ...right]) {
    const key = `${component.mrn || ""}|${component.name || ""}|${component.authority || ""}`;
    const prior = merged.get(key);
    merged.set(key, prior ? { ...prior, costPerPortion: round(Number(prior.costPerPortion || 0) + Number(component.costPerPortion || 0)) } : component);
  }
  return [...merged.values()];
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
      costStatus: /review|unknown/i.test(`${prior.costStatus || ""} ${output.costStatus || ""}`) ? "Needs review" : prior.costStatus || output.costStatus,
      costReview: [...new Set([prior.costReview, output.costReview].filter(Boolean))].join(" "),
      costComponents: mergeCostComponents(prior.costComponents, output.costComponents),
    } : output);
  }
  return [...aggregated.values()];
}

function contextualizeOutputs(item, outputs = []) {
  const baseName = stripPrefix(item.name).replace(/\s+(?:Plate|Bowl)$/i, "").trim();
  const sauceCandidates = outputs
    .map((output, index) => ({ output, index }))
    .filter(({ output }) => output.productionPhase === "sauce" && /^sauce[,\s]/i.test(String(output.name || "")))
    .sort((left, right) => Number(right.output.quantity || 0) - Number(left.output.quantity || 0));
  const primarySauceIndex = sauceCandidates[0]?.index;
  return outputs.map((output, index) => ({
    ...output,
    ...(index === primarySauceIndex ? {
      canonicalName: output.name,
      name: /\bsauce$/i.test(baseName) ? baseName : `${baseName} Sauce`,
    } : {}),
    forItemName: item.name,
    ...(/fried rice/i.test(String(item.name || "")) && output.productionPhase === "vegetable"
      ? { productionGroupLabel: `${baseName} Vegetables` }
      : {}),
  }));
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
  if (kimchi && !(kimchi.costPerPortion > 0)) {
    kimchi.costPerPortion = 1.1533;
    kimchi.costStatus = "Source backed";
    kimchi.costReview = "";
    kimchi.costBasis = "Reviewed Bibimbowl kimchi allocation.";
    kimchi.costComponents = [{ mrn: "177813", name: kimchi.name, costPerPortion: 1.1533, authority: "Reviewed Bibimbowl kimchi allocation." }];
  }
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
    forItemName: policy.itemName,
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
    forItemName: policy.itemName,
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
    forItemName: policy.itemName,
    productionPhase: "component",
    carryThroughPhases: true,
  });
  return [...support, ...phase];
}

function isUnitProteinIngredient(name = "") {
  const value = String(name || "");
  return (unitPlantProteinName.test(value) || rawAnimalProteinName.test(value)) && !preparedFlavorName.test(value);
}

function isUnitRiceOrWaterIngredient(name = "") {
  const value = clean(name);
  if (waterName.test(value)) return true;
  if (/\b(?:noodle|vinegar|flour|paper|cake|cracker|wine)\b/i.test(value)) return false;
  return /^(?:rice\b|.*\b(?:jasmine|basmati|brown|white|steamed|cooked|cilantro lime) rice\b)/i.test(value);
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
  for (const candidate of ingredientPriceCandidates.get(String(component.ingredientMrn || "")) || []) {
    const converted = convertedQuantity(requestedQuantity, requestedUnit, candidate.unit);
    if (converted != null) return round(converted * candidate.unitPrice);
  }
  return null;
}

function estimateExcludedUnitCost(recipe, currentPortions = 1, seen = new Set()) {
  if (!recipe || seen.has(recipe.id)) return { cost: 0, unresolved: [] };
  const nextSeen = new Set(seen).add(recipe.id);
  let cost = 0;
  const unresolved = [];
  for (const component of directCostingComponents(recipe)) {
    if (!isUnitProteinIngredient(component.ingredientName) && !isUnitRiceOrWaterIngredient(component.ingredientName)) continue;
    const allocation = resolvedAllocation(component);
    if (allocation > 0) cost += allocation * currentPortions;
    else unresolved.push(`${component.ingredientMrn}:${component.ingredientName}`);
  }
  for (const edge of recipe.components || []) {
    const child = recipesById.get(edge.childId);
    if (!child) continue;
    const portions = childPortions(measurement(edge.quantity), child, recipe, currentPortions);
    if (unitPreparedStapleName.test(child.name)) {
      if (Number(child.cost) > 0) cost += Number(child.cost) * portions;
      else unresolved.push(`${child.mrn}:${child.name}`);
      continue;
    }
    if (!recipeNeedsProteinDecomposition(child)) continue;
    const nested = estimateExcludedUnitCost(child, portions, nextSeen);
    cost += nested.cost;
    unresolved.push(...nested.unresolved);
    if (!(nested.cost > 0) && !nested.unresolved.length && Number(child.cost) > 0) {
      const retainedCost = collectOutputs(child, portions, nextSeen, { prep: false, excludeRiceWater: true })
        .reduce((sum, output) => sum + Number(output.costPerPortion || 0), 0);
      cost += Math.max(0, Number(child.cost) * portions - retainedCost);
    }
  }
  return { cost: round(cost), unresolved: [...new Set(unresolved)] };
}

function reconcileTransferCosts(item, recipe, outputs = []) {
  const unpriced = outputs.filter((output) => !(Number(output.costPerPortion) > 0));
  if (!recipe || !(Number(recipe.cost) > 0)) {
    return { outputs, status: unpriced.length ? "Needs review" : "Source backed", note: unpriced.length ? "Authoritative recipe portion cost is unavailable and retained components need pricing." : "All retained components use source-backed current allocations." };
  }
  const excluded = estimateExcludedUnitCost(recipe);
  const target = round(Math.max(0, Number(recipe.cost) - excluded.cost));
  const priced = round(outputs.reduce((sum, output) => sum + Number(output.costPerPortion || 0), 0));
  const gap = round(target - priced);
  const note = excluded.unresolved.length
    ? `Unit-supplied cost could not be resolved for: ${excluded.unresolved.join("; ")}`
    : "";
  if (gap <= 0.000001 || excluded.unresolved.length) {
    return {
      outputs,
      status: unpriced.length ? "Needs review" : "Source backed",
      note: unpriced.length
        ? `${note ? `${note} ` : ""}${unpriced.length} retained component allocation(s) still need pricing.`
        : "Retained components use current source-backed allocations; the older embedded recipe total is not used to suppress them.",
    };
  }
  return {
    status: unpriced.length ? "Needs review" : "Source backed",
    note: unpriced.length
      ? `${unpriced.length} retained component allocation(s) still need pricing; no whole-entrée or protein cost was substituted.`
      : "All retained components use source-backed current allocations; no whole-entrée or protein cost was substituted.",
    outputs,
  };
}

function baltiTransferOutputs(policy, supportOutputs = []) {
  const root = (recipesByMrn.get(policy.mainRecipeMrn) || [])[0];
  if (!root) throw new Error(`Balti recipe graph is missing recipe ${policy.mainRecipeMrn}.`);
  const projection = recipeCostProjection(root);
  const directNonProteinCost = projection.costPerPortion;
  const mainPhase = policy.sauce ? "sauce" : "marinade";
  const phaseQuantity = mainPhase === "sauce" ? 8 : 0.5;
  if (!(directNonProteinCost > 0) && !policy.reviewedTransfer) throw new Error(`Balti recipe ${policy.mainRecipeMrn} has no defensible retained-component transfer cost.`);
  const commissaryCost = policy.reviewedTransfer?.phaseCostPerPortion || directNonProteinCost;
  const support = supportOutputs.filter(({ name }) => /\b(?:raita|chutney)\b/i.test(String(name || ""))).map((output) => ({
    id: `global-transfer|production|${output.mrn || output.id}`,
    mrn: output.mrn,
    name: output.name,
    quantity: output.quantity,
    unit: output.unit,
    costPerPortion: output.costPerPortion,
    costStatus: output.costStatus,
    costReview: output.costReview,
    costBasis: output.costBasis,
    costComponents: output.costComponents,
    glCode: output.glCode || "4111011",
  }));
  const mainCost = round(commissaryCost);
  const costComponents = policy.reviewedTransfer?.components || projection.components;
  const phaseReview = policy.reviewedTransfer ? "" : projection.unresolved.length
    ? `Unpriced retained source components require review: ${projection.unresolved.join("; ")}`
    : "";
  return [...support, {
    id: `global-transfer|balti|${policy.mainRecipeMrn}|${mainPhase}`,
    mrn: `${policy.mainRecipeMrn}-${mainPhase}`,
    name: baltiPhaseName(policy, mainPhase),
    quantity: phaseQuantity,
    unit: "fluid ounce",
    costPerPortion: mainCost,
    costStatus: phaseReview ? "Needs review" : "Source backed",
    glCode: "4111011",
    sourceRecipeId: policy.mainRecipeMrn,
    forItemName: policy.itemName,
    costBasis: policy.reviewedTransfer?.phaseCostEvidence || `Retained source-backed component allocation ${directNonProteinCost}; receiving-unit ingredients excluded before costing.${projection.excluded.length ? ` Excluded: ${projection.excluded.join("; ")}.` : ""}`,
    costComponents,
    costReview: phaseReview,
  }, ...(policy.reviewedTransfer?.extraOutputs || []).map((output) => ({
    id: `global-transfer|balti|${policy.mainRecipeMrn}|${output.mrn}`,
    ...output,
    costStatus: "Source backed",
    sourceRecipeId: policy.mainRecipeMrn,
    forItemName: policy.itemName,
    costBasis: output.authority,
    costComponents: [{ mrn: output.mrn, name: output.name, costPerPortion: output.costPerPortion, authority: output.authority }],
  }))];
}

function catalogFallbackOutputs(item, { prep = false } = {}) {
  const source = prep
    ? GLOBAL_ORDERING_PROGRAM.itemPrepComponents?.[item.id]
    : GLOBAL_ORDERING_PROGRAM.itemTransferComponents?.[item.id];
  return aggregateOutputs((source || []).flatMap((component) => {
    const child = (recipesByMrn.get(String(component.mrn || "")) || [])
      .sort((left, right) => (right.components?.length || 0) - (left.components?.length || 0))[0];
    if (child && recipeNeedsProteinDecomposition(child)) {
      const childPortion = measurement(child.portion);
      const sourceMeasure = measurement(`${component.quantity || 0} ${component.unit || ""}`);
      const portions = childPortion && sourceMeasure && childPortion.family === sourceMeasure.family && childPortion.value > 0
        ? sourceMeasure.value / childPortion.value
        : 1;
      return collectOutputs(child, portions, new Set(), { prep, excludeRiceWater: true });
    }
    if (isUnitProteinIngredient(component.name)
      || isUnitRiceOrWaterIngredient(component.name)
      || (prep && looseKitchenInputName.test(String(component.name || "")))) return [];
    return [carryReviewedOutput(component)];
  }));
}

const catalogItemsById = new Map();
for (const item of GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items }) => items))) {
  catalogItemsById.set(item.id, item);
}
for (const item of BIBIMBOWL_OPTIONS) catalogItemsById.set(item.id, item);

const rules = {};
for (const item of catalogItemsById.values()) {
  const rootRecipeRow = rootRecipe(item);
  const generatedPrep = rootRecipeRow
    ? collectOutputs(rootRecipeRow, 1, new Set(), { prep: true, excludeRiceWater: true })
    : [];
  const generatedTransfer = rootRecipeRow
    ? collectOutputs(rootRecipeRow, 1, new Set(), { prep: false, excludeRiceWater: true })
    : [];
  let prep = aggregateOutputs([
    ...generatedPrep,
    ...(generatedPrep.length ? [] : catalogFallbackOutputs(item, { prep: true })),
    ...(reviewedSupplementalOutputs[item.id] || []).map(carryReviewedOutput),
  ]);
  let transfer = aggregateOutputs([
    ...generatedTransfer,
    ...(generatedTransfer.length ? [] : catalogFallbackOutputs(item, { prep: false })),
    ...(reviewedSupplementalOutputs[item.id] || []).map(carryReviewedOutput),
  ]);
  let leoPrep = rootRecipeRow
    ? collectOutputs(rootRecipeRow, 1, new Set(), { prep: false, excludeRiceWater: false, includeUnitProteins: true, expandAll: true })
    : catalogFallbackOutputs(item, { prep: false });
  let leoTransfer = [...leoPrep];
  const bibimbowl = BIBIMBOWL_OPTIONS.some(({ id }) => id === item.id) && item.category === "entree";
  if (bibimbowl) {
    prep = bibimbowlOutputs(item, { prep: true });
    transfer = bibimbowlOutputs(item, { prep: false });
  }
  prep = contextualizeOutputs(item, prep);
  transfer = contextualizeOutputs(item, transfer);
  leoPrep = contextualizeOutputs(item, aggregateOutputs(leoPrep));
  leoTransfer = contextualizeOutputs(item, aggregateOutputs(leoTransfer));
  if (item.id === portoPotatoWedgeId) {
    const seasoningTablespoons = transfer
      .filter(({ name }) => looseKitchenInputName.test(String(name || "")) && !/canola/i.test(String(name || "")))
      .reduce((sum, component) => sum + Number(component.quantity || 0) * (/^tsp$/i.test(component.unit) ? 1 / 3 : 1), 0);
    if (seasoningTablespoons > 0) prep.push({
      id: "global-prep|recipe|porto-piri-piri-potato-wedge-spice-mix|tbsp",
      type: "subrecipe",
      mrn: "",
      name: "Piri Piri Potato Wedge Spice Mix",
      quantity: round(seasoningTablespoons),
      unit: "tbsp",
      carryThroughPhases: true,
      productionPhase: "component",
      forItemName: item.name,
    });
  }

  const costReconciliation = reconcileTransferCosts(item, rootRecipeRow, transfer);
  transfer = costReconciliation.outputs;

  const explicitlyInUnit = inUnitOnlyMrns.has(String(item.mrn))
    || (unitPreparedStapleName.test(String(item.name || "")) && !prep.length && !transfer.length);
  const baltiPolicy = BALTI_PRODUCTION_BY_SOURCE[item.id];
  rules[item.id] = {
    mode: explicitlyInUnit ? "in-unit" : (prep.length || transfer.length ? "recipe-tree" : "direct-components"),
    itemName: item.name,
    menu: item.menu,
    category: item.category,
    costStatus: costReconciliation.status,
    costReview: costReconciliation.note || "",
    authority: bibimbowl
      ? "AMZ: Bibimbowl master-menu recipe tree and reviewed commissary component policy"
      : `${item.menu} master-menu recipe tree and canonical ingredient costing`,
    replaceDirectComponents: true,
    outputs: explicitlyInUnit ? [] : prep,
    transferOutputs: explicitlyInUnit ? [] : transfer,
    leoOutputs: leoPrep,
    leoTransferOutputs: leoTransfer,
    ...(baltiPolicy ? {
      effectiveOverrides: [{
        effectiveWeek: BALTI_PRODUCTION_EFFECTIVE_WEEK,
        authority: "Original AMZ: Balti master-menu recipe and Balti recipe pack",
        evidence: baltiPolicy.evidence || "Original recipe contains a curry/sauce phase and no separate marinade.",
        replaceDirectComponents: true,
        outputs: baltiPrepOutputs(baltiPolicy, prep),
        transferOutputs: baltiTransferOutputs(baltiPolicy, transfer),
      }],
    } : {}),
  };
}

const missingRules = [...catalogItemsById.keys()].filter((id) => !rules[id]);
if (missingRules.length) throw new Error(`Global commissary coverage is missing ${missingRules.length} selectable items: ${missingRules.join(", ")}`);
const leakedProteins = Object.entries(rules).flatMap(([sourceId, rule]) => [
  ...(rule.outputs || []).filter(({ name, type }) => type !== "cost-reconciliation" && isUnitProteinIngredient(name)).map(({ name }) => `${sourceId}:prep:${name}`),
  ...(rule.transferOutputs || []).filter(({ name, type }) => type !== "cost-reconciliation" && isUnitProteinIngredient(name)).map(({ name }) => `${sourceId}:transfer:${name}`),
]);
if (leakedProteins.length) throw new Error(`Unit-supplied proteins leaked into commissary outputs: ${leakedProteins.join("; ")}`);

const payload = {
  version: 5,
  effectiveDate: "2026-11-16",
  source: {
    recipeGraph: ANALYSIS.basis,
    sourceSha256: ANALYSIS.sourceSha256,
    review: "Ingredient-level commissary responsibility boundary and full selectable-item coverage, 2026-12-09",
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
