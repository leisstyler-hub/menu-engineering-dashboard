import { geminiPlateMembers, resolveGeminiPlate } from "./geminiPrescribedPlate.js";
import { usesSonicGraceNonProteinTransfer } from "./sonicGraceNonProteinTransfer.js";
import { INGREDIENT_TRANSFER_CONTRACT, ingredientTransferAllocations } from "../transfer-tool/ingredientTransferContract.js";
import { loadIngredientAllocations } from "../transfer-tool/transferStorage.js";
import { breakfastOrderLinesForCafe, composedSaladOrderLinesForCafe, dailyGlobalCycleForWeek, dailyGlobalOrderLinesForCafe, deliOrderLinesForCafe, everestComposedSaladOrderLinesForCafe, freshFiveOrderLinesForCafe, globalOrderLinesForCafe, grillOrderLinesForCafe, leoFreshFruitLinesForCafe, LEO_SITE_CAFES, isUnitLevelGlobalAlaCarteItem, orderLinesForCafe } from "./commissaryModel.js";
import { roxanneFlatbreadOrderLines, roxanneSoupOrderLines } from "./roxanneCricketPrograms.js";
import { roxanneDawsonOrderLines } from "./roxanneDawsonProjection.js";
import { filterGrillCommissaryComponents, isCommissaryUnitPreparedRecipePath } from "./commissaryPrepPolicy.js";
import { isGlobalUnitProteinIngredient, isUnitNaanRecipe, isGlobalUnitRiceOrNaanIngredient } from "./ingredientResponsibility.js";

// Newly generated exports only. Prior files, stored orders, and the saved
// deployment-week routing/projection logic are untouched.
export const usesIngredientTransfers = record => /^\d{4}-\d{2}-\d{2}$/.test(String(record?.weekStart || ""));

export function commissaryIngredientRequests(record, { dawson = false } = {}) {
  const groups = dawson ? [["Dawson", roxanneDawsonOrderLines(record)]] : [
    ["Salad Bar", orderLinesForCafe(record)], ["Grill", grillOrderLinesForCafe(record)],
    ["Deli", deliOrderLinesForCafe(record)], ["Fruit", leoFreshFruitLinesForCafe(record)],
    ["Global", globalOrderLinesForCafe(record)], ["Daily Global", dailyGlobalOrderLinesForCafe(record)],
    ["Breakfast", breakfastOrderLinesForCafe(record)], ["Soups", roxanneSoupOrderLines(record)],
    ["Flatbreads", roxanneFlatbreadOrderLines(record)], ["Fresh Five", freshFiveOrderLinesForCafe(record)],
    ["Composed Salad", composedSaladOrderLinesForCafe(record)], ["Everest Composed Salad", everestComposedSaladOrderLinesForCafe(record)],
  ];
  const geminiDays = record.cafe === "Gemini" ? dailyGlobalCycleForWeek(record.weekStart, record.cafe)?.days || [] : [];
  return groups.flatMap(([station, lines]) => lines.map(line => {
    const day = station === "Daily Global" && line.proteinType ? geminiDays.find(day => day.key === line.id.split("|")[1]) : null;
    const prescribedPlate = geminiPlateMembers(record.cafe, day, { ...line, item: line.finishedDish, itemWasteCost: line.orderUnitCost });
    return { ...(prescribedPlate ? { prescribedPlate } : {}), quantitySourceHint:station==="Salad Bar" ? "target-pack-2026-12-19" : "", sourceGroup: ["Global", "Daily Global"].includes(station) ? "blueshift" : "sonic",
      catalogId: line.id, menu: line.menu || `Commissary ${station}`, item: line.finishedDish || line.name,
      mrn: String(line.mrn || ""), quantity: line.total, itemWasteCost: line.orderUnitCost,
      portion: line.portion || (/^(gallon|quart|pound|ounce|cup|each)$/i.test(line.orderUnit || "") ? `1 ${line.orderUnit}` : ""),
      recipeMrn: String(line.mrn || ""),
      station: line.station || station, serviceDay: line.serviceDay, category: line.category, sourceId: line.optionId || line.id,
      fullyUnitSupplied: (station === "Global" && isUnitLevelGlobalAlaCarteItem(line))
        || (["Global", "Daily Global"].includes(station) && /Taco Total|Porto/i.test(line.menu) && /Tortilla Dough/i.test(line.finishedDish || line.name)),
      transferContract: INGREDIENT_TRANSFER_CONTRACT, allocationStatus: "loading", ingredientAllocations: [] };
  }));
}

export function commissaryOwnsOccurrence(row, item, record) {
  const name = row.ingredientName || "";
  const mrn = row.recipeIngredientMrn || row.ingredientMrn;
  const path = row.recipePath || [];
  if (/^(water(?:,.*)?|ice)$/i.test(name.trim())) return false;
  const global = ["Global", "Daily Global"].includes(item.station);
  const recipeNames = (row.recipePathNames || []).join(" | ");
  if (global && /Taco Total|Porto/i.test(item.menu) && /Tortilla Dough/i.test(`${name} ${recipeNames} ${row.subrecipeName || ""}`)) return false;
  if (!global && item.station !== "Grill") return true;
  if (global && (LEO_SITE_CAFES.includes(record.cafe) || record.cafe === "Everest")) return true;
  if (global && (isCommissaryUnitPreparedRecipePath(path, item.sourceId, record.weekStart) || path.some((mrn, index) => isUnitNaanRecipe(row.recipePathNames?.[index], mrn)))) return false;
  if (item.station === "Grill") return filterGrillCommissaryComponents([{ name, mrn }], record.weekStart).length > 0;
  if (isGlobalUnitProteinIngredient(name)) return false;
  // Only ingredient identities are excluded. A rice recipe is still traversed
  // so its cilantro, tomatoes, seasonings and sauces remain independent rows.
  if (isGlobalUnitRiceOrNaanIngredient(name)) return false;
  return true;
}

export async function hydrateCommissaryIngredientTransfer(transfer, record, { load = loadIngredientAllocations, cache = new Map() } = {}) {
  const items = [], excludedTransferItems = [];
  // Preserve Sonic/Grace's exact same-day standalone-side precedence; never
  // dedupe by a similar name or across service days.
  const standalone = new Set();
  if (usesSonicGraceNonProteinTransfer(record.cafe, record.weekStart)) {
    for (const line of transfer.items) {
      if (!line.fullyUnitSupplied && ["Global", "Daily Global"].includes(line.station) && line.serviceDay
        && /^(?:sides?|sauces?|subrecipe|extensions?)$/i.test(line.category || "")
        && line.recipeMrn && Number(line.itemWasteCost) > 0 && !isGlobalUnitProteinIngredient(line.item)) {
        standalone.add(JSON.stringify([line.station, line.serviceDay, String(line.recipeMrn)]));
      }
    }
  }
  for (const item of transfer.items) {
    if (item.prescribedPlate) {
      const plate = await resolveGeminiPlate(item.prescribedPlate, item.menu, { load, cache });
      const full = ingredientTransferAllocations(plate.components, plate.itemWasteCost, item.item, item.quantity);
      const review = plate.review.map(row => ({ ...row, recipeYield: 1, exportQuantity: Number(item.quantity), exportAmountCents: 0 }));
      items.push({ ...item, ...full, itemWasteCost: plate.itemWasteCost, fullRecipeCost: plate.itemWasteCost,
        ingredientAllocations: [...full.ingredientAllocations, ...review], responsibilityApplied: true,
        fullAllocatedCostPerUnit: full.allocationPerPortion,
        fullAllocatedOrderCents: full.ingredientAllocations.reduce((sum, row) => sum + row.exportAmountCents, 0),
        fullReconciliationComplete: full.reconciliationComplete && !review.length,
        reconciliationComplete: full.reconciliationComplete && !review.length,
        pricingComplete: full.pricingComplete && !review.length,
        allocationStatus: review.length ? "review" : full.allocationStatus });
      continue;
    }
    const portion = item.recipePortion ?? item.portion;
    const quantitySource = item.quantitySourceHint || (["Global","Daily Global"].includes(item.station) ? "global-pack-2026-12-18" : ["Pop-Up","Dawson"].includes(item.station) ? "periphery-pack-2026-12-18" : "core-pack-2026-12-18");
    const key = JSON.stringify([item.recipeMrn, portion, item.menu || "", quantitySource]);
    if (!cache.has(key)) cache.set(key, load(item.recipeMrn, { contract: INGREDIENT_TRANSFER_CONTRACT, portion, quantity: 1, recipeSource: "menu-library-drilldown", quantitySource, menu:item.menu || "" }));
    const result = await cache.get(key);
    // The reviewed packs call for water, which is never charged by Commissary.
    // Retain the occurrence in the audit without blocking reconciliation.
    const nonbillable = result.components.filter(row => row.nonbillableRecipeWater);
    const full = ingredientTransferAllocations(result.components.filter(row => !row.nonbillableRecipeWater), item.itemWasteCost, item.item, item.quantity);
    const fullCostAudit = {
      fullAllocatedCostPerUnit: full.allocationPerPortion,
      fullAllocatedOrderCents: full.ingredientAllocations.reduce((sum, row) => sum + row.exportAmountCents, 0),
      fullReconciliationComplete: full.reconciliationComplete,
    };
    // Even a completely unit-supplied item gets a full recipe evaluation,
    // but none of its transfer (including its waste) goes in the worksheet.
    if (item.fullyUnitSupplied) {
      excludedTransferItems.push({ ...item, ...full, ...fullCostAudit, reason: "Entire item is receiving-unit responsibility" });
      continue;
    }
    const included = [], excluded = nonbillable.map(row => ({ ...row, reason: "Nonbillable recipe water" }));
    for (const row of full.ingredientAllocations) {
      const duplicate = (row.recipePath || []).slice(1).some(mrn =>
        standalone.has(JSON.stringify([item.station, item.serviceDay, String(mrn)])));
      if (!row.isWasteAllocation && duplicate) excluded.push({ ...row, reason: "Separately ordered on this service day" });
      else if (!row.isWasteAllocation && !commissaryOwnsOccurrence(row, item, record)) excluded.push({ ...row, reason: "Existing receiving-unit responsibility" });
      else included.push(row);
    }
    items.push({ ...item, ...full, ...fullCostAudit, ingredientAllocations: included,
      allocationPerPortion: included.reduce((sum, row) => sum + row.allocationPerPortion, 0),
      responsibilityApplied: true,
      excludedOccurrences: excluded });
  }
  return { ...transfer, items, excludedTransferItems };
}
