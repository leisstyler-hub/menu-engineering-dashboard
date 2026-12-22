import test from "node:test";
import assert from "node:assert/strict";
import { resolveIngredientRecipe } from "../api/_lib/ingredientMappingMaster.js";
import { ingredientTransferAllocations, ingredientTransferDescription } from "../src/features/transfer-tool/ingredientTransferContract.js";

test("Tuscan scored cucumber uses the approved weight in both transfer modes and keeps 75 slices on a 15-sandwich export", () => {
  for (const quantityPackPreference of ["core","auto"]) {
    const result = resolveIngredientRecipe("108987", "1 sandwich", {useWorkbook:true, quantityPackPreference, menu:"AMZ: Deli Core"});
    const c = result.components.find(row => row.recipeIngredientMrn === "2105");
    assert.ok(c);
    assert.equal(c.quantity, 5);
    assert.equal(c.unit, "slice");
    assert.equal(c.glCode, "4111012");
    assert.equal(c.priceSourceUnit, "ounce");
    assert.equal(c.priceSourceConversion, "5 slice = 1.5 ounce");
    assert.equal(c.requiresVerification, false);
    const full = ingredientTransferAllocations(result.components.filter(row => !row.nonbillableRecipeWater), 2.50, "Tuscan Vegetable Sandwich", 15);
    assert.ok(full.reconciliationComplete);
    const billed = full.ingredientAllocations.find(row => row.ingredientMrn === "2105");
    assert.ok(billed.exportAmountCents > 0 && billed.exportAmountCents < 1000);
    assert.match(ingredientTransferDescription(billed, 15, {compactCommissary:true}), /75 SLICE/);
    assert.equal(full.ingredientAllocations.reduce((sum,row)=>sum+row.exportAmountCents,0), 3750);
    assert.equal(full.ingredientAllocations.find(row=>row.isWasteAllocation).exportAmountCents,150);
  }
});

test("Tuscan conversion cannot use a count price when exact weight evidence is missing, and does not leak to other recipes", () => {
  const name = "Cucumbers, Fresh, Scored, Sliced, Thin, Each Slice";
  const row = {mrn:"2105",name,gl:"4111012 Fresh Produce/Salad", amount:"3 each",cost:2.93,sourceRow:12};
  const leaf = {mrn:"2105",name,quantity:5,unit:"slice",yield:1};
  const mock = {name:"Tuscan Vegetable Sandwich",portion:"1 each",batchServings:1,ingredients:[leaf],edges:[]};
  const outside = {...mock,name:"Other sandwich"};
  const opts = {recipes:{"108987":mock,"other":outside},references:[row]};
  const scoped = resolveIngredientRecipe("108987","1 each",opts).components[0];
  assert.equal(scoped.requiresVerification,true);
  assert.equal(scoped.allocationPerPortion,0);
  assert.match(scoped.verificationReasons[0], /price by weight/);
  const unscoped = resolveIngredientRecipe("other","1 each",opts).components[0];
  assert.equal(unscoped.requiresVerification,false);
  assert.equal(unscoped.priceSourceUnit,"each");
});
