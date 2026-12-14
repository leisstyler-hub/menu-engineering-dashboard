import assert from "node:assert/strict";
import { GLOBAL_COMMISSARY_PRODUCTION } from "../src/features/commissary-ordering/globalProductionCatalog.js";
import { BIBIMBOWL_OPTIONS } from "../src/features/commissary-ordering/dailyGlobalCatalog.js";
import { GLOBAL_ORDERING_PROGRAM } from "../src/features/commissary-ordering/globalCycleCatalog.js";

const items = new Map();
for (const item of GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items: rows }) => rows))) items.set(item.id, item);
for (const item of BIBIMBOWL_OPTIONS) items.set(item.id, item);

assert.equal(GLOBAL_COMMISSARY_PRODUCTION.version, 5);
assert.equal(Object.keys(GLOBAL_COMMISSARY_PRODUCTION.rules).length, items.size);
for (const [id, item] of items) {
  const rule = GLOBAL_COMMISSARY_PRODUCTION.rules[id];
  assert.ok(rule, `missing commissary rule for ${id}`);
  assert.equal(rule.itemName, item.name);
  assert.equal(rule.menu, item.menu);
  assert.equal(rule.category, item.category);
  for (const output of rule.outputs || []) {
    assert.equal(output.carryThroughPhases, true, `${id} output does not carry through Production, Assembly and Pack Out: ${output.name}`);
    assert.ok(output.forItemName, `${id} output has no finished-dish context: ${output.name}`);
  }
}

const protein = /\b(chicken|beef|steak|brisket|pork|bacon|ham|turkey|lamb|duck|goat|salmon|tuna|shrimp|prawn|cod|steelhead|fish|seafood|crab|lobster|tilapia|mahi|pollock|trout|sausage|tofu|tempeh|paneer|plant[- ]?based|meatless)\b/i;
const flavor = /\b(sauce|marinade|seasoning|broth|stock|base|glaze)\b/i;
for (const [id, rule] of Object.entries(GLOBAL_COMMISSARY_PRODUCTION.rules)) {
  for (const output of [...(rule.outputs || []), ...(rule.transferOutputs || [])]) {
    assert.ok(!protein.test(output.name) || flavor.test(output.name), `${id} leaks a unit-supplied protein: ${output.name}`);
  }
  for (const output of rule.transferOutputs || []) {
    if (!(Number(output.costPerPortion) > 0)) continue;
    assert.ok(output.costComponents?.length, `${id} positive transfer output lacks component-level cost provenance: ${output.name}`);
    const componentTotal = output.costComponents.reduce((sum, component) => sum + Number(component.costPerPortion || 0), 0);
    assert.ok(Math.abs(componentTotal - Number(output.costPerPortion)) <= 0.0002, `${id} component-level cost basis does not reconcile: ${output.name}`);
  }
}

const orangeChicken = GLOBAL_COMMISSARY_PRODUCTION.rules["global|amz-lotus|165520.2|1-cup"];
assert.ok(orangeChicken.outputs.some(({ mrn, name }) => mrn === "107152" && name === "Orange Peel Chicken Sauce"));
assert.ok(orangeChicken.outputs.some(({ mrn }) => mrn === "9061"), "Orange Peel Chicken must retain green pepper production.");

const friedRice = GLOBAL_COMMISSARY_PRODUCTION.rules["global|amz-lotus|165520.13|1-cup"];
assert.ok(friedRice.outputs.some(({ mrn, productionGroupLabel }) => mrn === "4877" && productionGroupLabel === "Vegetable Fried Rice Vegetables"));
assert.equal(friedRice.outputs.some(({ mrn, name }) => mrn === "7119" || /^water\b/i.test(name)), false);

const teriyaki = GLOBAL_COMMISSARY_PRODUCTION.rules["global|amz-house-of-teriyaki|83244.7|6-oz-portion"];
assert.ok(teriyaki.outputs.some(({ mrn, quantity, unit }) => mrn === "83233" && quantity === 2 && unit === "ounce"));
assert.ok(teriyaki.leoOutputs.some(({ name }) => /chicken/i.test(name)), "LEO output must retain the unit protein because the commissary partner produces the complete plate.");
assert.ok(teriyaki.leoOutputs.some(({ name }) => /teriyaki sauce/i.test(name)), "LEO output must retain the full Teriyaki sauce recipe.");
assert.ok(teriyaki.leoOutputs.every(({ carryThroughPhases }) => carryThroughPhases), "Every LEO recipe item must carry through all board phases.");

const chickenPalak = GLOBAL_COMMISSARY_PRODUCTION.rules["global|amz-balti|212486.3|1-serving-s"].effectiveOverrides[0];
assert.ok(chickenPalak.outputs.some(({ name, quantity, unit }) => name === "Palak Chicken Marinade" && quantity === 0.5 && unit === "fluid ounce"));
assert.ok(chickenPalak.outputs.some(({ name, quantity, unit }) => name === "Chicken Palak Sauce" && quantity === 8 && unit === "fluid ounce"));

const matarPaneer = GLOBAL_COMMISSARY_PRODUCTION.rules["global|amz-balti|212486.12|1-serving-s"].effectiveOverrides[0];
assert.ok(matarPaneer.outputs.some(({ mrn, quantity }) => mrn === "4877" && quantity === 1.333333));
assert.ok(matarPaneer.outputs.some(({ name, quantity, unit }) => name === "Matar Paneer Sauce" && quantity === 8 && unit === "fluid ounce"));
const matarSauceTransfer = matarPaneer.transferOutputs.find(({ name }) => name === "Matar Paneer Sauce");
const matarPeasTransfer = matarPaneer.transferOutputs.find(({ mrn }) => mrn === "4877");
assert.equal(matarSauceTransfer.costPerPortion, 1.0909);
assert.equal(matarPeasTransfer.costPerPortion, 0.4533);
assert.equal(Number((matarSauceTransfer.costPerPortion + matarPeasTransfer.costPerPortion).toFixed(4)), 1.5442);
assert.equal(matarSauceTransfer.costComponents.some(({ mrn }) => mrn === "129718"), false, "Matar sauce costing must not depend on the receiving-unit paneer.");
assert.ok(matarSauceTransfer.costComponents.some(({ mrn }) => mrn === "56692"), "Matar sauce cost basis must retain the canonical Makhni sauce identity.");

const reviewCount = Object.values(GLOBAL_COMMISSARY_PRODUCTION.rules).filter(({ costStatus }) => costStatus === "Needs review").length;
assert.ok(reviewCount > 0, "Known costing gaps must remain explicit rather than silently receiving invented values.");

console.log(JSON.stringify({
  rules: items.size,
  prepOutputs: Object.values(GLOBAL_COMMISSARY_PRODUCTION.rules).reduce((sum, rule) => sum + (rule.outputs?.length || 0), 0),
  transferOutputs: Object.values(GLOBAL_COMMISSARY_PRODUCTION.rules).reduce((sum, rule) => sum + (rule.transferOutputs?.length || 0), 0),
  costReviewRules: reviewCount,
}, null, 2));
