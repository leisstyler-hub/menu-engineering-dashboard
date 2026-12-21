export const COMMISSARY_COMPONENT_SCOPE_EFFECTIVE_DATE = "2026-11-16";

import { GLOBAL_COMMISSARY_PRODUCTION } from "./globalProductionCatalog.js";

const excludedLoosePrepItem = /\b(canola(?: oil)?|kosher salt|black pepper)\b|^spice,/i;
const PORTO_POTATO_WEDGE_ID = "global|amz-porto|121015|4-oz-portion";
const globalInUnitJasmineRice = /\b(?:brown\s+|spiced\s+|steamed\s+)?jasmine\s+rice\b|\brice,\s*jasmine\b/i;
const CYPRESS_UNIT_PREP_EFFECTIVE_WEEK = "2026-11-30";
const CYPRESS_UNIT_PREP_BY_SOURCE = Object.freeze({
  "global|amz-cypress|132544.1|1-each": new Set(["81224.2"]),
  "global|amz-cypress|213388.1|1-each": new Set(["81224.2"]),
  "global|amz-cypress|132544.3|1-each": new Set(["76476.2"]),
  "global|amz-cypress|213388.2|1-each": new Set(["76476.2"]),
});

export function isCommissaryUnitPreparedRecipePath(recipePath = [], sourceId = "", weekStart = "") {
  if (recipePath.some(mrn => ["5365.6", "60487"].includes(String(mrn)))) return true;
  return weekStart >= CYPRESS_UNIT_PREP_EFFECTIVE_WEEK && recipePath.some(mrn => CYPRESS_UNIT_PREP_BY_SOURCE[sourceId]?.has(String(mrn)));
}

export const GRILL_UNIT_SUPPLIED_COMPONENTS = Object.freeze([
  Object.freeze({ mrn: "170538", name: "Burger, Meatless, Black Bean" }),
  Object.freeze({ mrn: "144591.1", name: "AMZ: Grilled Chicken Breast" }),
  Object.freeze({ mrn: "7411", name: "Salt, Kosher" }),
]);

const grillUnitSuppliedMrns = new Set(GRILL_UNIT_SUPPLIED_COMPONENTS.map(({ mrn }) => mrn));
const grillUnitSuppliedNames = /\b(?:black bean burger|grilled chicken breast|salt,?\s*kosher|kosher salt)\b/i;

const animalProtein = /\b(chicken|beef|steak|brisket|pork|bacon|ham|turkey|lamb|duck|goat|salmon|tuna|shrimp|prawn|cod|steelhead|fish|seafood|crab|lobster|tilapia|mahi|pollock|trout|anchov|sausage|pepperoni|salami|mortadella|prosciutto|patty)\b/i;
const explicitlyPrepared = /\b(pre[- ]?cooked|fully cooked|cooked|roasted|grilled|braised|smoked|cured|canned|pouch|deli|rotisserie|confit|pulled)\b/i;
const plantBased = /\b(plant[- ]?based|meatless|vegan|tofu|tempeh|bean|lentil)\b/i;
const preparedFlavorComponent = /\b(sauce|broth|stock|bouillon|base|seasoning|extract|gelatin)\b/i;
const rawCut = /\b(breast|thigh|fillet|ground|patty|tenderloin|loin|shoulder|chop|rib|wing|drumstick)\b/i;
const unitPlantProtein = /\b(plant[- ]?based|meatless|tofu|tempeh|paneer|jackfruit|portobello)\b/i;

export function isRawAnimalProteinComponent(name = "") {
  const value = String(name || "");
  return animalProtein.test(value)
    && !explicitlyPrepared.test(value)
    && !plantBased.test(value)
    && (!preparedFlavorComponent.test(value) || rawCut.test(value));
}

export function filterCommissaryComponents(components = [], weekStart = "") {
  if (!weekStart || weekStart < COMMISSARY_COMPONENT_SCOPE_EFFECTIVE_DATE) return components;
  return components.filter(({ name }) => !isRawAnimalProteinComponent(name));
}

export function filterGrillCommissaryComponents(components = [], weekStart = "") {
  const scoped = filterCommissaryComponents(components, weekStart);
  if (!weekStart || weekStart < COMMISSARY_COMPONENT_SCOPE_EFFECTIVE_DATE) return scoped;
  return scoped.filter(({ mrn, name }) => {
    const value = String(name || "");
    const grillProtein = animalProtein.test(value) && !preparedFlavorComponent.test(value);
    const unitBread = /\b(?:bun|sandwich roll)\b/i.test(value);
    return !grillUnitSuppliedMrns.has(String(mrn || ""))
      && !grillUnitSuppliedNames.test(value)
      && !grillProtein
      && !unitBread
      && !excludedLoosePrepItem.test(value);
  });
}

export function prepareCommissaryComponents(components = [], weekStart = "", sourceId = "") {
  const scoped = filterCommissaryComponents(components, weekStart);
  if (!weekStart || weekStart < COMMISSARY_COMPONENT_SCOPE_EFFECTIVE_DATE) return scoped;

  const retained = scoped.filter(({ name }) => !excludedLoosePrepItem.test(String(name || "")));
  if (sourceId !== PORTO_POTATO_WEDGE_ID) return retained;

  const seasoningTablespoons = scoped
    .filter(({ name }) => excludedLoosePrepItem.test(String(name || "")) && !/canola/i.test(String(name || "")))
    .reduce((sum, component) => sum + (Number(component.quantity || 0) * (/^tsp$/i.test(component.unit) ? 1 / 3 : 1)), 0);
  if (!(seasoningTablespoons > 0)) return retained;
  return [...retained, {
    id: "global-prep|recipe|porto-piri-piri-potato-wedge-spice-mix|tbsp",
    type: "subrecipe",
    mrn: "",
    name: "Piri Piri Potato Wedge Spice Mix",
    quantity: Number(seasoningTablespoons.toFixed(6)),
    unit: "tbsp",
  }];
}

function globalRule(sourceId = "") {
  return GLOBAL_COMMISSARY_PRODUCTION.rules[sourceId] || null;
}

function effectiveGlobalRule(sourceId = "", weekStart = "") {
  const base = globalRule(sourceId);
  if (!base || !weekStart) return base;
  const override = [...(base.effectiveOverrides || [])]
    .filter(({ effectiveWeek }) => String(effectiveWeek || "") <= String(weekStart || ""))
    .sort((left, right) => String(right.effectiveWeek || "").localeCompare(String(left.effectiveWeek || "")))[0];
  return override ? { ...base, ...override } : base;
}

function sourceUsesPlantProtein(sourceId = "") {
  return unitPlantProtein.test(String(globalRule(sourceId)?.itemName || ""));
}

function isUnitProteinComponent(name = "", sourceId = "") {
  return isRawAnimalProteinComponent(name) || (sourceUsesPlantProtein(sourceId) && unitPlantProtein.test(String(name || "")));
}

export function isGlobalInUnitRiceComponent(component = {}) {
  return globalInUnitJasmineRice.test(String(component.name || ""));
}

function filteredGlobalDirectComponents(components = [], sourceId = "", { excludeLoose = true } = {}) {
  return components.filter((component) => !isUnitProteinComponent(component.name, sourceId)
    && !isGlobalInUnitRiceComponent(component)
    && (!excludeLoose || !excludedLoosePrepItem.test(String(component.name || ""))));
}

function mergeGlobalProductionOutputs(outputs = [], directComponents = []) {
  const merged = new Map();
  [...outputs, ...directComponents].forEach((component) => {
    const mrn = String(component.mrn || "").trim();
    const identity = mrn ? `mrn:${mrn}` : `name:${String(component.name || "").trim().toLowerCase()}`;
    const key = `${identity}|${String(component.unit || "").trim().toLowerCase()}`;
    if (!merged.has(key)) merged.set(key, component);
  });
  return [...merged.values()];
}

function withoutCypressUnitPrep(components = [], weekStart = "", sourceId = "") {
  if (String(weekStart || "") < CYPRESS_UNIT_PREP_EFFECTIVE_WEEK) return components;
  const excludedMrns = CYPRESS_UNIT_PREP_BY_SOURCE[sourceId];
  return excludedMrns ? components.filter(({ mrn }) => !excludedMrns.has(String(mrn || ""))) : components;
}

export function prepareGlobalCommissaryComponents(components = [], weekStart = "", sourceId = "") {
  if (!weekStart || weekStart < GLOBAL_COMMISSARY_PRODUCTION.effectiveDate) return components.filter((component) => !isGlobalInUnitRiceComponent(component));
  const rule = effectiveGlobalRule(sourceId, weekStart);
  if (rule?.mode === "in-unit") return [];
  if (rule?.outputs?.length) return withoutCypressUnitPrep(rule.replaceDirectComponents
    ? rule.outputs
    : mergeGlobalProductionOutputs(rule.outputs, filteredGlobalDirectComponents(components, sourceId)), weekStart, sourceId);
  if (!rule) return prepareCommissaryComponents(components, weekStart, sourceId).filter((component) => !isGlobalInUnitRiceComponent(component));
  return withoutCypressUnitPrep(filteredGlobalDirectComponents(components, sourceId), weekStart, sourceId);
}

export function prepareGlobalTransferComponents(components = [], weekStart = "", sourceId = "") {
  if (!weekStart || weekStart < GLOBAL_COMMISSARY_PRODUCTION.effectiveDate) return components.filter((component) => !isGlobalInUnitRiceComponent(component));
  const rule = effectiveGlobalRule(sourceId, weekStart);
  if (rule?.mode === "in-unit") return [];
  const transferSource = rule?.transferOutputs?.length ? rule.transferOutputs : (rule?.outputs || []);
  const outputTransferComponents = transferSource.map((output) => ({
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
    priceSourceRecipeMrn: output.priceSourceRecipeMrn,
    priceSourceRecipeName: output.priceSourceRecipeName,
    priceSourceSheet: output.priceSourceSheet,
    priceSourceRow: output.priceSourceRow,
    priceSourceConversion: output.priceSourceConversion,
    glCode: output.glCode || "4111011",
    canonicalName: output.canonicalName,
    forItemName: output.forItemName,
    productionGroupLabel: output.productionGroupLabel,
  }));
  if (outputTransferComponents.length) return withoutCypressUnitPrep(rule?.replaceDirectComponents
    ? outputTransferComponents
    : mergeGlobalProductionOutputs(outputTransferComponents, filteredGlobalDirectComponents(components, sourceId)), weekStart, sourceId);
  return withoutCypressUnitPrep(filteredGlobalDirectComponents(components, sourceId, { excludeLoose: false }), weekStart, sourceId);
}

// LEO sites receive the complete hot-food plate from their commissary partner.
// Their reviewed recipe tree intentionally bypasses the standard receiving-unit
// protein/rice exclusions while retaining recipe-native quantities and costs.
export function prepareLeoGlobalCommissaryComponents(components = [], weekStart = "", sourceId = "") {
  const rule = effectiveGlobalRule(sourceId, weekStart);
  if (rule?.leoOutputs?.length) return rule.leoOutputs;
  return components;
}

export function prepareLeoGlobalTransferComponents(components = [], weekStart = "", sourceId = "") {
  const rule = effectiveGlobalRule(sourceId, weekStart);
  const source = rule?.leoTransferOutputs?.length ? rule.leoTransferOutputs : (rule?.leoOutputs || components);
  return source.map((output) => ({
    ...output,
    id: `leo-global-transfer|${output.mrn || output.id}`,
    costStatus: output.costStatus || (Number(output.costPerPortion) > 0 ? "Source backed" : "Unknown / Needs review"),
    glCode: output.glCode || "4111011",
  }));
}

export function isExcludedLoosePrepItem(name = "") {
  return excludedLoosePrepItem.test(String(name || ""));
}
