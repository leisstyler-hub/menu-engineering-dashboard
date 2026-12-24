const buildCommissaryTransfer = (record, metadata) => buildTransfer(record, metadata, { legacy: true });
const buildRoxanneDawsonTransfer = (record, metadata) => buildDawsonTransfer(record, metadata, { legacy: true });
const buildEastsideSourceTransfers = (record, metadata, transfer) => splitSources(record, metadata, transfer || buildCommissaryTransfer(record, metadata));
import { sonicGraceNonProteinLines } from "../src/features/commissary-ordering/sonicGraceNonProteinTransfer.js";
import assert from "node:assert/strict";
import { mock } from "node:test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import * as XLSX from "xlsx";
import BOM_XLSX from "xlsx-js-style";

import storageHandler, { commissaryWriteValidation } from "../api/storage/records.js";
import { buildS4Rows, buildS4Workbook } from "../src/features/transfer-tool/transferExport.js";
import { conciseS4Description } from "../src/features/transfer-tool/transferModel.js";
import { COMMISSARY_LEGACY_ORDER_ITEMS, COMMISSARY_ORDER_ITEMS, COMMISSARY_PREVIOUS_ORDER_ITEMS, COMMISSARY_RETIRED_ORDER_ITEMS, SALAD_BAR_COST_SOURCE, commissaryItemMapForWeek, commissaryOrderItemsForWeek } from "../src/features/commissary-ordering/commissaryCatalog.js";
import { buildCommissaryBomWorkbook, buildCommissaryTransfer as buildTransfer, buildEastsideSourceTransfers as splitSources, buildEastsideSourceWorkbook, buildRoxanneDawsonTransfer as buildDawsonTransfer, commissaryTransferValue, exportLegacyCommissaryTransfer as exportCommissaryTransfer } from "../src/features/commissary-ordering/commissaryExport.js";
import { buildCommissaryMetadataRecord, DEFAULT_COMMISSARY_METADATA, isApprovedCommissaryMetadataRecord, resolveCommissaryMetadata } from "../src/features/commissary-ordering/commissaryMetadata.js";
import { COMMISSARY_BREAKFAST_ORDER_VERSION, COMMISSARY_DELI_ORDER_VERSION, COMMISSARY_FINISHED_PREP_ITEM_IDS, COMMISSARY_GLOBAL_ORDER_VERSION, COMMISSARY_GRILL_ORDER_VERSION, COMMISSARY_ORDER_UNIT_VERSION, COMMISSARY_PACKOUT_PACKET_VERSION, COMMISSARY_PREP_BOARD_PILOT_WEEK, DELI_FINISHED_PACKOUT_EFFECTIVE_WEEK, DELIVERY_KEYS, FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, GLOBAL_UNIT_PREPARATION_NOTES, PRODUCTION_SECTION_ORDER, addDays, breakfastOrderLinesForCafe, breakfastPrepLinesForCafe, buildOrderRecord, buildPackoutPacketRecord, buildPrepProgressRecord, buildTabbedPrepBoard, dailyGlobalBuilderBlocksForWeek, dailyGlobalCycleForWeek, dailyGlobalOrderLinesForCafe, dailyGlobalPrepLinesForCafe, dailyGlobalTransferLinesForCafe, deliCycleForWeek, deliOrderLinesForCafe, deliPrepLinesForCafe, deliveriesForWeek, emptyBreakfastOrder, emptyDailyGlobalOrder, emptyDeliOrder, emptyEverestComposedSaladOrder, emptyFreshFiveOrder, emptyGlobalOrder, emptyGrillOrder, emptyQuantities, everestComposedSaladOrderLinesForCafe, firstOpenWeek, freshFiveOrderLinesForCafe, globalCycleForWeek, globalWeekOptOutRoute, globalOrderLinesForCafe, globalPrepLinesForCafe, globalTransferLinesForCafe, grillCycleForWeek, grillOrderLinesForCafe, grillPrepLinesForCafe, grillTransferLinesForCafe, isGeneratedPrepCompletionId, isGrillCoreAvailable, isPrepBoardCompletionId, isTabbedPrepBoardForHub, isWeekLocked, latestPrepWeek, leoFreshFruitLinesForCafe, normalizeDailyGlobalOrder, normalizeDeliOrder, normalizeFreshFiveOrder, normalizePrepCompleted, normalizeQuantities, orderValue, packoutCheckerCompletionId, prepDisplayQuantity, prepProductionType, rolledUpFinishedPrepItems, rolledUpPrepItems, roundedProductionEquivalentQuantity, standingOrderReductions, togglePrepCompleted, transferPeriod } from "../src/features/commissary-ordering/commissaryModel.js";
import { prepareGlobalCommissaryComponents, prepareGlobalTransferComponents } from "../src/features/commissary-ordering/commissaryPrepPolicy.js";
import { buildPackoutPacket, buildPackoutPdfBytes, buildReceivingPackoutPacket } from "../src/features/commissary-ordering/commissaryPackout.js";
import { GRILL_LTO_ITEM_MRNS, GRILL_LTO_PREP_ITEM_IDS, GRILL_LTO_PROGRAM } from "../src/features/commissary-ordering/grillLtoCatalog.js";
import { DELI_ORDERING_ITEM_MRNS, DELI_ORDERING_PREP_ITEM_IDS, DELI_ORDERING_PROGRAM } from "../src/features/commissary-ordering/deliCycleCatalog.js";
import { GLOBAL_ORDERING_ITEM_IDS, GLOBAL_ORDERING_PREP_ITEM_IDS, GLOBAL_ORDERING_PROGRAM } from "../src/features/commissary-ordering/globalCycleCatalog.js";
import { BALTI_PRODUCTION_POLICIES } from "../src/features/commissary-ordering/baltiProductionPolicy.js";
import { GLOBAL_PREP_DISPLAY_POLICY } from "../src/features/commissary-ordering/globalPrepDisplayPolicy.js";
import { BREAKFAST_ORDERING_ITEM_IDS, BREAKFAST_ORDERING_PREP_ITEM_IDS, BREAKFAST_ORDERING_PROGRAM } from "../src/features/commissary-ordering/breakfastCatalog.js";
import { FRESH_FIVE_ORDER_VERSION, freshFiveCycleForWeek, freshFiveProgramForCafe } from "../src/features/commissary-ordering/freshFiveCatalog.js";
import { COMMISSARY_SPANISH } from "../src/features/commissary-ordering/commissaryTranslations.js";
import { COMMISSARY_HUB_ROUTING, COMMISSARY_STATIONS, cafeRoutesToHub, cafeRoutesToPackoutHub, commissaryHubFor, isCafeStationEnabled, isCommissaryHub } from "../src/features/commissary-ordering/commissaryRouting.js";
import { OPERATIONAL_METADATA_VERSION } from "../src/shared/operationalMetadata.js";
import { filterCommissaryComponents, isRawAnimalProteinComponent } from "../src/features/commissary-ordering/commissaryPrepPolicy.js";
import { buildRoxanneDawsonProjection, normalizeRoxanneDawsonOrder, resolveRoxannePopUpLegacyFriday, roxanneDawsonDeliveryKeysForItem, roxanneDawsonOrderLines, roxannePopUpLegacyFridayQuantities } from "../src/features/commissary-ordering/roxanneDawsonProjection.js";
import { buildRoxanneCricketSoupProjection, normalizeRoxanneFlatbreadOrder, normalizeRoxanneSoupOrder, roxanneFlatbreadCycleForWeek, roxanneFlatbreadOrderLines, roxanneSoupOrderLines } from "../src/features/commissary-ordering/roxanneCricketPrograms.js";
import { mergePendingPrepProgress, prepProgressKey } from "../src/features/commissary-ordering/commissaryStorage.js";

function validateBeforeCutoff(records, context = { tool: "commissaryOrders" }) {
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-10T12:00:00Z") });
  try {
    return commissaryWriteValidation(records, context);
  } finally {
    mock.timers.reset();
  }
}

assert.equal(COMMISSARY_ORDER_ITEMS.length, 41, "The source workbook should produce 41 commissary order items.");
assert.equal(COMMISSARY_LEGACY_ORDER_ITEMS.length, 41, "The pre-effective-date catalog should preserve the original 41-item roster.");
assert.equal(SALAD_BAR_COST_SOURCE.sha256, "42E2DF61F1B97489ED2B9F27B81C86100B7D404E649099840829B23F76BB80F4");
assert.equal(SALAD_BAR_COST_SOURCE.effectiveDate, "2026-11-16");
assert.equal(commissaryOrderItemsForWeek("2026-11-09").find((row) => row.name === "Frozen Peas")?.orderUnitCost, 9.08, "The Nov 9 week must use the original Frozen Peas gallon cost.");
assert.equal(commissaryOrderItemsForWeek("2026-11-09").some((row) => row.name === "Green Peas"), false);
assert.equal(commissaryOrderItemsForWeek("2026-11-16").find((row) => row.name === "Green Peas")?.orderUnitCost, 9.455573, "The workbook refresh must begin on Nov 16.");
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Spiced Edamame")?.mrn, "176736");
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.mrn === "68562.2")?.name, "English Cucumbers, Fresh, Sliced, Half");
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Balsamic Vinegar")?.orderUnit, "gallon");
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Fat Free Italian Dressing")?.orderUnit, "gallon");
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Ranch Dressing")?.orderUnit, "gallon");
assert.equal(COMMISSARY_ORDER_ITEMS.filter((row) => row.orderUnit === "3-pound container").length, 6);
const greenPeas = COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Green Peas");
assert.ok(greenPeas, "Green Peas should be available from the authoritative gallon-costing workbook.");
assert.equal(greenPeas.mrn, "62341");
assert.equal(greenPeas.orderUnitCost, 9.455573);
assert.equal(greenPeas.transferGlCode, "4111009");
assert.equal(COMMISSARY_RETIRED_ORDER_ITEMS.find((row) => row.name === "Frozen Peas")?.mrn, "4877");
const priorSpringMix = COMMISSARY_PREVIOUS_ORDER_ITEMS.find((row) => row.name === "Spring Mix");
const currentSpringMix = COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Spring Mix");
assert.notEqual(priorSpringMix.id, currentSpringMix.id, "A package-unit change must not reinterpret a saved gallon quantity.");
assert.equal(commissaryItemMapForWeek("2026-12-28", { [priorSpringMix.id]: { friday: 1, monday: 0, wednesday: 0 } }).get(priorSpringMix.id)?.orderUnit, "gallon");
assert.equal(commissaryItemMapForWeek("2026-12-28", {}).get(currentSpringMix.id)?.orderUnit, "3-pound bag");
assert.deepEqual(DELIVERY_KEYS, ["friday", "monday", "wednesday"]);
assert.equal(isRawAnimalProteinComponent("Chicken, Breast, Fillet, Breaded, Frozen"), true);
assert.equal(isRawAnimalProteinComponent("Tuna, Canned, Precooked"), false);
assert.equal(isRawAnimalProteinComponent("Santa Fe Black Bean Burger Patty"), false);
assert.equal(isRawAnimalProteinComponent("Fish Sauce"), false);
assert.equal(isRawAnimalProteinComponent("Chicken Breast Fillet with Sauce"), true);
assert.equal(filterCommissaryComponents([{ name: "Raw Chicken" }, { name: "Tuna, Canned" }], "2026-11-09").length, 2);
assert.deepEqual(filterCommissaryComponents([{ name: "Raw Chicken" }, { name: "Tuna, Canned" }], "2026-11-16").map(({ name }) => name), ["Tuna, Canned"]);
assert.equal(GRILL_LTO_PROGRAM.anchorWeekStart, "2026-11-16");
assert.equal(GRILL_LTO_ITEM_MRNS.length, 19);
assert.equal(GRILL_LTO_PROGRAM.coreItems.length, 7);
assert.ok(GRILL_LTO_PREP_ITEM_IDS.length > 20);
assert.deepEqual(grillCycleForWeek("2026-11-16"), GRILL_LTO_PROGRAM.cycleWeeks[0], "Monday 11/16/2026 must be Grill Cycle Week 1.");
assert.deepEqual(grillCycleForWeek("2026-12-21"), GRILL_LTO_PROGRAM.cycleWeeks[5]);
assert.deepEqual(grillCycleForWeek("2026-12-28"), GRILL_LTO_PROGRAM.cycleWeeks[0], "The six-week Grill cycle must repeat.");
assert.equal(grillCycleForWeek("2026-11-09"), null, "The Grill cycle must not appear before its 11/16/2026 anchor.");
assert.equal(isGrillCoreAvailable("Atlas", "2026-11-09"), true, "Atlas Grill Core must begin one week before the general Grill program.");
assert.equal(isGrillCoreAvailable("Nessie", "2026-11-09"), false);
assert.equal(DELI_ORDERING_PROGRAM.cycleLengthWeeks, 4);
assert.deepEqual(DELI_ORDERING_PROGRAM.cycleWeeks.map(({ items }) => items.length), [5, 6, 5, 6]);
assert.equal(DELI_ORDERING_ITEM_MRNS.length, 20);
assert.deepEqual(DELI_ORDERING_PROGRAM.standingOrderItemMrns, ["37394.7"]);
assert.ok(DELI_ORDERING_PREP_ITEM_IDS.length > 100);
assert.equal(deliCycleForWeek("2026-11-16").week, 1);
assert.equal(deliCycleForWeek("2026-12-07").week, 4);
assert.equal(deliCycleForWeek("2026-12-14").week, 1, "The four-week Deli cycle must repeat.");
assert.equal(GLOBAL_ORDERING_PROGRAM.anchorWeekStart, "2026-11-16");
assert.equal(GLOBAL_ORDERING_ITEM_IDS.length, 258);
assert.ok(GLOBAL_ORDERING_PREP_ITEM_IDS.length > 700);
assert.deepEqual(globalCycleForWeek("2026-11-16").menus.map(({ label }) => label), ["Porto", "Taco Total"]);
assert.deepEqual(globalCycleForWeek("2026-12-21").menus.map(({ label }) => label), ["Smokehouse BBQ", "Roam BBQ"]);
assert.equal(globalCycleForWeek("2026-12-28").week, 1, "The six-week Global cycle must repeat.");
assert.deepEqual(deliveriesForWeek(DEFAULT_COMMISSARY_METADATA.deliveries, "2026-11-16").map(({ title }) => title), ["Friday 11/13", "Monday 11/16", "Wednesday 11/18"]);
const datedDeliveries = deliveriesForWeek(DEFAULT_COMMISSARY_METADATA.deliveries, "2026-12-07");
assert.deepEqual(datedDeliveries.map(({ title }) => title), ["Delivery Friday 12/4", "Delivery Monday 12/7", "Delivery Wednesday 12/9"]);
assert.deepEqual(datedDeliveries.map(({ detail }) => detail), ["Monday 12/7 service", "Tuesday 12/8–Wednesday 12/9 service", "Thursday 12/10–Friday 12/11 service"]);
assert.equal(isCafeStationEnabled("Grace", COMMISSARY_STATIONS.SALAD_BAR), false);
assert.equal(isCafeStationEnabled("Grace", COMMISSARY_STATIONS.GRILL), true);
assert.equal(isCafeStationEnabled("Dynamo", COMMISSARY_STATIONS.DELI), true);
assert.equal(commissaryHubFor("Nessie", COMMISSARY_STATIONS.DELI), "Cricket");
assert.equal(commissaryHubFor("Dynamo", COMMISSARY_STATIONS.DELI), "Sonic");
assert.equal(commissaryHubFor("Nessie", COMMISSARY_STATIONS.GLOBAL), "Cricket");
assert.equal(commissaryHubFor("Astra", COMMISSARY_STATIONS.GLOBAL), "Blueshift");
assert.equal(commissaryHubFor("Roxanne Coffee", COMMISSARY_STATIONS.BREAKFAST), "Cricket");
assert.equal(commissaryHubFor("Roxanne Coffee", COMMISSARY_STATIONS.DELI), "Cricket");
assert.equal(commissaryHubFor("Gemini", COMMISSARY_STATIONS.DAILY_GLOBAL), "Blueshift");
assert.equal(commissaryHubFor("Eclipse", COMMISSARY_STATIONS.DAILY_GLOBAL), "Blueshift");
assert.equal(commissaryHubFor("Atlas", COMMISSARY_STATIONS.GRILL), "Cricket");
assert.equal(commissaryHubFor("Frontier", COMMISSARY_STATIONS.GLOBAL), "Cricket");
assert.equal(commissaryHubFor("Frontier", COMMISSARY_STATIONS.SALAD_BAR), "Cricket");
assert.equal(prepProductionType({ name: "Ingredient: Cucumbers, Peeled, Diced, Fresh" }), "Vegetable Production");
assert.equal(prepProductionType({ name: "Red Onions" }), "Vegetable Production");
assert.equal(prepProductionType({ name: "Upcycled Chow Chow Aioli" }), "Sauces");
assert.equal(prepProductionType({ name: "Turkey, Breast, Deli, Smoked" }), "Meat Production");
assert.equal(prepProductionType({ name: "Feta Cheese", category: "Cheeses" }), "Stocking");
assert.equal(prepProductionType({ name: "Dried Cranberries", category: "Crunchy Toppers" }), "Stocking");
assert.equal(prepProductionType({ name: "Bread, Flatbread, Thin Crust", finishedDish: "Chicken Pesto Flatbread" }), "Stocking", "A finished-dish name must not misclassify bread as sauce.");
assert.equal(prepProductionType({ name: "Cheese, Mozzarella", finishedDish: "Chicken Pesto Flatbread" }), "Stocking", "A finished-dish name must not misclassify cheese as sauce.");
assert.equal(prepProductionType({ name: "Artichoke Hearts", finishedDish: "Chicken Artichoke Pesto Sandwich" }), "Vegetable Production");
assert.equal(prepProductionType({ name: "Basil, Fresh, Chopped", finishedDish: "Chicken Artichoke Pesto Sandwich" }), "Vegetable Production");
assert.deepEqual(PRODUCTION_SECTION_ORDER, ["Vegetable Production", "Sauces", "Meat Production", "Stocking"]);
assert.equal(isTabbedPrepBoardForHub("2026-11-30", "Cricket"), false, "Cricket must retain its legacy board for the locked 11/30 service week.");
assert.equal(isTabbedPrepBoardForHub("2026-11-30", "Sonic"), true);
assert.equal(isTabbedPrepBoardForHub("2026-11-30", "Blueshift"), true);
assert.equal(isTabbedPrepBoardForHub("2026-12-07", "Cricket"), true);
assert.deepEqual([COMMISSARY_STATIONS.GLOBAL, COMMISSARY_STATIONS.SALAD_BAR].map((station) => isCafeStationEnabled("Frontier", station)), [true, true]);
assert.equal(isCafeStationEnabled("Atlas", COMMISSARY_STATIONS.SALAD_BAR), false);
assert.equal(isCafeStationEnabled("Atlas", COMMISSARY_STATIONS.FRESH_FIVE), false, "Atlas Fresh Five must remain wired but hidden from operators.");
assert.equal(isCafeStationEnabled("Nessie", COMMISSARY_STATIONS.FRESH_FIVE), true, "Nessie Fresh Five must be operator-visible.");
assert.equal(commissaryHubFor("Nessie", COMMISSARY_STATIONS.FRESH_FIVE), "Cricket");
assert.deepEqual(["Brazil Coffee", "Roxanne Coffee", "Arizona Coffee", "Zoka Coffee"].map((cafe) => isCafeStationEnabled(cafe, COMMISSARY_STATIONS.BREAKFAST)), [true, true, true, true]);
assert.equal(commissaryHubFor("Zoka Coffee", COMMISSARY_STATIONS.BREAKFAST), "Cricket");
assert.equal(commissaryHubFor("Zoka Coffee", COMMISSARY_STATIONS.DELI), "Cricket");
assert.deepEqual(["Cricket", "Sonic", "Blueshift", "Nessie"].map(isCommissaryHub), [true, true, true, false]);
assert.equal(isCafeStationEnabled("Doppler", COMMISSARY_STATIONS.GRILL), false);
assert.equal(isCafeStationEnabled("Day 1", COMMISSARY_STATIONS.GRILL), true);
assert.equal(isCafeStationEnabled("Nitro", COMMISSARY_STATIONS.DELI), false);
assert.equal(BREAKFAST_ORDERING_ITEM_IDS.length, 28);
assert.ok(BREAKFAST_ORDERING_PREP_ITEM_IDS.length > 40);
assert.ok(BREAKFAST_ORDERING_PROGRAM.items.some(({ mrn, name }) => mrn === "17350.24" && name === "Bacon Egg Cheddar Croissant"));
const retiredFrozenPeas = COMMISSARY_RETIRED_ORDER_ITEMS.find((row) => row.name === "Frozen Peas");
assert.deepEqual(normalizeQuantities({ "commissary-9002-2": { monday: 1.5, wednesday: 0.5 } }, { orderUnitVersion: COMMISSARY_ORDER_UNIT_VERSION })[retiredFrozenPeas.id], { friday: 0, monday: 1.5, wednesday: 0.5 }, "Historical Frozen Peas quantities must remain readable without making the retired item selectable.");
const legacyFrozenPeas = COMMISSARY_LEGACY_ORDER_ITEMS.find((row) => row.name === "Frozen Peas");
assert.deepEqual(normalizeQuantities({ [legacyFrozenPeas.id]: { friday: 0, monday: 0, wednesday: 4 } }, { orderUnitVersion: 1, weekStart: "2026-11-02" })[legacyFrozenPeas.id], { friday: 0, monday: 0, wednesday: 1 }, "A pre-conversion saved order must restore its original quart quantity as gallons exactly once.");
assert.deepEqual(normalizeQuantities({ [legacyFrozenPeas.id]: { friday: 0.25, monday: 0, wednesday: 0.25 } }, { orderUnitVersion: 2, weekStart: "2026-11-02" })[legacyFrozenPeas.id], { friday: 0.25, monday: 0, wednesday: 0.25 }, "A version-2 saved order must preserve its original gallon quantities.");
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Ranch Dressing")?.quantityIncrement, 1);
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Spring Mix")?.quantityIncrement, 1);
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Baby Arugula")?.quantityIncrement, 1);
assert.equal(COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Green Peas")?.quantityIncrement, 0.25);
assert.deepEqual(
  [
    ["Spring Mix", "3-pound bag", 7.75],
    ["Baby Arugula", "4-pound bag", 17.8],
    ["Chopped Kale", "2.5-pound bag", 8.81],
    ["4% Full Fat Cottage Cheese", "5-pound container", 14.15],
    ["Blue Cheese Crumbles", "5-pound bag", 16.79],
    ["Crumbled Feta Cheese", "5-pound bag", 15.89],
    ["Shredded Cheddar Cheese", "5-pound bag", 13.6],
  ].map(([name, orderUnit, orderUnitCost]) => {
    const item = COMMISSARY_ORDER_ITEMS.find((row) => row.name === name);
    return [item?.name, item?.orderUnit, item?.orderUnitCost, item?.quantityIncrement];
  }),
  [
    ["Spring Mix", "3-pound bag", 7.75, 1],
    ["Baby Arugula", "4-pound bag", 17.8, 1],
    ["Chopped Kale", "2.5-pound bag", 8.81, 1],
    ["4% Full Fat Cottage Cheese", "5-pound container", 14.15, 1],
    ["Blue Cheese Crumbles", "5-pound bag", 16.79, 1],
    ["Crumbled Feta Cheese", "5-pound bag", 15.89, 1],
    ["Shredded Cheddar Cheese", "5-pound bag", 13.6, 1],
  ],
);

const metadataRecord = buildCommissaryMetadataRecord(new Date("2026-10-27T12:00:00Z"));
assert.equal(isApprovedCommissaryMetadataRecord(metadataRecord), true);
assert.equal(isApprovedCommissaryMetadataRecord({
  ...metadataRecord,
  deliveries: metadataRecord.deliveries.map(({ day, key, title, detail, titleEs, detailEs }) => ({ detailEs, titleEs, detail, title, key, day })),
  receivingCafes: metadataRecord.receivingCafes.map(({ name, displayName, profitCenter }) => ({ profitCenter, displayName, name })),
}), true, "Supabase JSONB key reordering must not invalidate approved metadata.");
assert.equal(resolveCommissaryMetadata([metadataRecord]).source, "supabase");
assert.equal(resolveCommissaryMetadata([]).source, "fallback");
assert.deepEqual(DEFAULT_COMMISSARY_METADATA.deliveries.map(({ key, detail }) => [key, detail]), [["friday", "Monday service"], ["monday", "Tuesday–Wednesday service"], ["wednesday", "Thursday–Friday service"]]);
assert.deepEqual(DEFAULT_COMMISSARY_METADATA.receivingCafes.find(({ name }) => name === "Dawson"), { name: "Dawson", displayName: "Dawson", profitCenter: "28675" });
assert.equal(DEFAULT_COMMISSARY_METADATA.receivingCafes.length, 23);
assert.deepEqual(DEFAULT_COMMISSARY_METADATA.receivingCafes.find(({ name }) => name === "Zoka Coffee"), { name: "Zoka Coffee", displayName: "Zoka Coffee", profitCenter: "28676" });
assert.equal(DEFAULT_COMMISSARY_METADATA.receivingCafes.find(({ name }) => name === "Atlas")?.profitCenter, "35983");
assert.equal(DEFAULT_COMMISSARY_METADATA.receivingCafes.find(({ name }) => name === "Frontier")?.profitCenter, "53166");
assert.deepEqual(DEFAULT_COMMISSARY_METADATA.receivingCafes.find(({ name }) => name === "Everest"), { name: "Everest", displayName: "Everest", profitCenter: "30911" });
assert.deepEqual(DEFAULT_COMMISSARY_METADATA.receivingCafes.find(({ name }) => name === "Odyssey"), { name: "Odyssey", displayName: "Odyssey", profitCenter: "54245" });
assert.equal(commissaryWriteValidation([metadataRecord], { tool: "commissaryOrders" }), "");
assert.match(commissaryWriteValidation([{ ...metadataRecord, receivingCafes: metadataRecord.receivingCafes.map((row) => row.name === "Dawson" ? { ...row, profitCenter: "incorrect" } : row) }], { tool: "commissaryOrders" }), /approved release configuration/i);

assert.equal(isWeekLocked("2026-10-12", new Date("2026-10-07T23:59:00Z")), false, "4:59 PM Pacific Wednesday before service week should remain open.");
assert.equal(isWeekLocked("2026-10-12", new Date("2026-10-08T00:00:00Z")), true, "5:00 PM Pacific Wednesday before service week should be locked.");
assert.equal(isWeekLocked("2026-10-12", new Date("2026-10-14T12:00:00Z")), true);
assert.deepEqual(transferPeriod("2026-10-12"), { start: "2026-10-09", end: "2026-10-15" });
assert.equal(firstOpenWeek(new Date("2026-10-03T15:00:00Z")), "2026-10-12");
assert.equal(latestPrepWeek(new Date("2026-10-15T12:00:00Z")), "2026-10-19", "Prep View should default to the most recently locked service week.");
assert.ok([...COMMISSARY_LEGACY_ORDER_ITEMS, ...COMMISSARY_ORDER_ITEMS].every((row) => COMMISSARY_SPANISH.items[row.name]), "Spanish translation coverage must follow both service-week catalogs.");
const firstPrepItem = COMMISSARY_ORDER_ITEMS[0].id;
const completed = togglePrepCompleted({}, "monday", firstPrepItem);
const prepCompletionShape = (monday = []) => ({ sunday: [], friday: [], monday, wednesday: [], tuesday: [], thursday: [], saturday: [] });
assert.deepEqual(completed, prepCompletionShape([firstPrepItem]));
assert.deepEqual(togglePrepCompleted(completed, "monday", firstPrepItem), prepCompletionShape());
assert.deepEqual(normalizePrepCompleted({ monday: [firstPrepItem, firstPrepItem, "not-an-item"] }), prepCompletionShape([firstPrepItem]));
const generatedGlobalSubrecipeId = "global-production|subrecipe|120715";
assert.equal(isGeneratedPrepCompletionId(generatedGlobalSubrecipeId), true);
assert.deepEqual(togglePrepCompleted({}, "monday", generatedGlobalSubrecipeId), prepCompletionShape([generatedGlobalSubrecipeId]));
assert.deepEqual(normalizePrepCompleted({ monday: [generatedGlobalSubrecipeId] }), prepCompletionShape([generatedGlobalSubrecipeId]));
const progressRecord = buildPrepProgressRecord({ weekStart: "2026-10-12", completed });
assert.equal(progressRecord["Record ID"], "commissaryOrder|prepProgress|cricket|2026-10-12");
assert.equal(progressRecord.hub, "Cricket");
assert.equal(progressRecord["Record Type"], "Commissary Prep Progress");
const pendingProgress = buildPrepProgressRecord({ weekStart: "2026-10-12", hub: "Sonic", completed, now: new Date("2026-10-13T18:00:00Z") });
const staleServerProgress = buildPrepProgressRecord({ weekStart: "2026-10-12", hub: "Sonic", completed: {}, now: new Date("2026-10-13T17:59:00Z") });
const pendingProgressMap = new Map([[prepProgressKey(pendingProgress), pendingProgress]]);
assert.deepEqual(mergePendingPrepProgress([staleServerProgress], pendingProgressMap)[0].completed, pendingProgress.completed, "Auto reload must not replace a newer tablet completion save with stale server data.");
assert.equal(pendingProgressMap.size, 1, "A pending completion remains protected until server readback acknowledges it.");
const acknowledgedServerProgress = { ...pendingProgress, updatedAt: "2026-10-13T18:00:01.000Z" };
assert.deepEqual(mergePendingPrepProgress([acknowledgedServerProgress], pendingProgressMap)[0], acknowledgedServerProgress);
assert.equal(pendingProgressMap.size, 0, "Acknowledged prep progress must clear the reload protection entry.");
const currentLockedProgress = buildPrepProgressRecord({ weekStart: latestPrepWeek(), completed });
assert.equal(commissaryWriteValidation([currentLockedProgress], { tool: "commissaryOrders" }), "");
assert.match(commissaryWriteValidation([{ ...currentLockedProgress, completed: { friday: [], monday: [firstPrepItem, firstPrepItem], wednesday: [] } }], { tool: "commissaryOrders" }), /invalid or duplicate item/i);
assert.equal(commissaryWriteValidation([buildPrepProgressRecord({ weekStart: "2026-12-07", completed })], { tool: "commissaryOrders" }), "", "The live tabbed Prep Board accepts completion saves starting with December 7 service.");

const quantities = emptyQuantities("2026-11-16");
const slicedCucumber = COMMISSARY_ORDER_ITEMS.find((row) => row.name === "English Cucumbers, Fresh, Sliced, Half");
quantities[slicedCucumber.id] = { friday: 1, monday: 2, wednesday: 1 };
quantities[COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Balsamic Vinegar").id] = { friday: 0, monday: 1, wednesday: 0 };
quantities[greenPeas.id] = { friday: 0.25, monday: 1.25, wednesday: 0.75 };
const record = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-11-16", quantities, now: new Date("2026-11-10T12:00:00Z") });
assert.equal(record.orderUnitVersion, COMMISSARY_ORDER_UNIT_VERSION);
assert.equal(validateBeforeCutoff([record]), "", "Autosave must accept a partial draft before Grill selections are made.");
const saladBoard = buildTabbedPrepBoard([record], { hub: "Cricket" });
const boardGreenPeas = saladBoard.production.find(({ mrn }) => mrn === greenPeas.mrn);
assert.equal(boardGreenPeas.friday, 0.5, "The draft board must display the same rounded half-gallon production quantity as the Prep List.");
assert.equal(boardGreenPeas.orderUnit, "gallon");
assert.equal(boardGreenPeas.nativeQuantities.friday, 0.25, "The draft board must retain the native quantity behind its display conversion.");
assert.equal(saladBoard.assembly.some(({ mrn }) => mrn === greenPeas.mrn), false, "A single-component Salad Bar item must skip Assembly.");
assert.ok(saladBoard.packout.some(({ mrn, dependencyIds }) => mrn === greenPeas.mrn && dependencyIds.includes(boardGreenPeas.id)), "A single-component item must flow directly from Production to Pack Out.");
const packageQuantities = emptyQuantities("2026-12-07");
const springMix = COMMISSARY_ORDER_ITEMS.find(({ mrn }) => mrn === "47795.1");
const herbChicken = COMMISSARY_ORDER_ITEMS.find(({ mrn }) => mrn === "63167.8");
packageQuantities[springMix.id] = { friday: 2, monday: 1, wednesday: 0 };
packageQuantities[herbChicken.id] = { friday: 2, monday: 1, wednesday: 0 };
const packageBoard = buildTabbedPrepBoard([buildOrderRecord({ cafe: "Nessie", weekStart: "2026-12-07", quantities: packageQuantities, now: new Date("2026-12-01T12:00:00Z") })], { hub: "Cricket" });
assert.ok(packageBoard.production.some(({ mrn, orderUnit, friday }) => mrn === "47795.1" && orderUnit === "3-pound bag" && friday === 2), "Purchased leafy greens must remain individual bags.");
assert.ok(packageBoard.production.some(({ mrn, orderUnit, friday }) => mrn === "63167.8" && orderUnit === "pound" && friday === 6), "Herb chicken must display rounded whole pounds.");
const transfer = buildCommissaryTransfer(record);
const s4Rows = buildS4Rows(transfer);
assert.equal(s4Rows.length, 3, "All three deliveries must consolidate to one S4 row per ordered item.");
const greenPeasTransferRow = s4Rows.find((row) => row.description.includes("Green Peas"));
assert.equal(greenPeasTransferRow.fromGlAccount, "4111009");
assert.equal(greenPeasTransferRow.toGlAccount, "4111009");
assert.equal(greenPeasTransferRow.transferAmount, 28.37, "Each delivery must round up independently to the next half gallon for transfer costing.");
assert.ok(s4Rows.filter((row) => !row.description.includes("Green Peas")).every((row) => row.fromGlAccount === "4111011" && row.toGlAccount === "4111011"));
assert.ok(s4Rows.every((row) => row.receivingProfitCenter === "30159"));
assert.ok(s4Rows.some((row) => row.transferAmount === Math.round(4 * slicedCucumber.orderUnitCost * 100) / 100));
assert.equal(transfer.departingProfitCenter, "22472");
assert.equal(transfer.transferDate, "2026-11-19");

const geminiRecord = buildOrderRecord({ cafe: "Gemini", weekStart: "2026-11-16", quantities, now: new Date("2026-11-10T12:00:00Z") });
const geminiTransfer = buildCommissaryTransfer(geminiRecord);
assert.equal(geminiTransfer.receivingProfitCenter, "53169", "New Commissary recipients must resolve their S4 destination from shared metadata.");
const geminiSources = buildEastsideSourceTransfers(geminiRecord);
assert.deepEqual(geminiSources.map(({ sheetName }) => sheetName), ["SEA112 Sonic", "SEA106 Blueshift"]);
assert.equal(geminiSources[0].transfer.departingProfitCenter, "62102");
assert.equal(geminiSources[1].transfer.departingProfitCenter, "56746");
assert.equal(geminiSources.reduce((sum, { transfer: sourceTransfer }) => sum + commissaryTransferValue(sourceTransfer), 0), orderValue(geminiRecord.quantities, geminiRecord.grill, geminiRecord.deli, geminiRecord.global, geminiRecord.cafe, geminiRecord.breakfast, geminiRecord.weekStart, geminiRecord.dailyGlobal, geminiRecord.roxanneDawson, geminiRecord.roxanneSoup, geminiRecord.roxanneFlatbreads, geminiRecord.freshFive, geminiRecord.everestComposedSalads), "The two source sheets must reconcile exactly to the ordering-page total.");

const bomWorkbook = buildCommissaryBomWorkbook([record], "2026-11-16");
assert.deepEqual(bomWorkbook.SheetNames, ["Friday Prep List", "Monday Prep List", "Wednesday Prep List", "Friday Delivery Map", "Monday Delivery Map", "Wednesday Delivery Map", "Power Automate"]);
const bomSheet = bomWorkbook.Sheets["Monday Prep List"];
const bomRows = XLSX.utils.sheet_to_json(bomSheet, { header: 1, defval: "" });
assert.equal(bomRows[0][0], "Monday Prep List");
assert.deepEqual(bomRows[2].slice(0, 3), ["Ingredient / item", "Total quantity", "Order unit"]);
assert.deepEqual(bomRows[2], ["Ingredient / item", "Total quantity", "Order unit", "Production section", "Finished dish"]);
assert.equal(bomRows.some((row) => row.includes("Production family")), false, "Visible Prep List sheets must not expose Production family.");
assert.ok(bomRows.some((row) => row[0] === "Green Peas" && row[1] === 1.5 && row[2] === "gallon"));
assert.equal(bomSheet.A1.s.fill.fgColor.rgb, "17365D", "Prep List title should use the approved navy template band.");
assert.equal(bomSheet.A3.s.font.color.rgb, "FFFFFF", "Prep List column headers should use white text.");
assert.equal(bomSheet.A4.s.fill.fgColor.rgb, "D9EAF7", "The first production section should use the blue section-row treatment.");
assert.equal(bomSheet.A4.s.border.top.style, "medium", "Production section headers should have a stronger top border.");
assert.equal(bomSheet.E5.s.border.bottom.style, "thin", "Every generated Prep List cell should retain formatted borders.");
assert.equal(bomSheet["!autofilter"].ref, `A3:E${bomRows.length}`);
const automationSheet = bomWorkbook.Sheets["Power Automate"];
const automationRows = XLSX.utils.sheet_to_json(automationSheet, { header: 1, defval: "" });
assert.deepEqual(automationRows[2], ["Finished dish", "Planned portions", "Current status", "Technique key", "Finished dish", "Normalized unit", "Required qty", "Planning quantity"]);
assert.ok(automationRows.some((row) => row[0] === "Green Peas" && row[1] === 3 && row[5] === "gallon" && row[6] === 3 && row[7] === 3));
assert.equal(bomWorkbook.Workbook.Sheets.find((sheet) => sheet.name === "Power Automate")?.Hidden, 1, "The Power Automate tab must open hidden.");
const fridayRows = XLSX.utils.sheet_to_json(bomWorkbook.Sheets["Friday Delivery Map"], { header: 1, defval: "" });
const mondayRows = XLSX.utils.sheet_to_json(bomWorkbook.Sheets["Monday Delivery Map"], { header: 1, defval: "" });
const wednesdayRows = XLSX.utils.sheet_to_json(bomWorkbook.Sheets["Wednesday Delivery Map"], { header: 1, defval: "" });
assert.equal(fridayRows[0][0], "Friday 11/13 Cafe Delivery Map");
assert.equal(mondayRows[0][0], "Monday 11/16 Cafe Delivery Map");
assert.equal(wednesdayRows[0][0], "Wednesday 11/18 Cafe Delivery Map");
assert.ok(fridayRows.some((row) => row[0] === "Nessie" && row[1] === "Salad Bar" && row[2] === "English Cucumbers, Fresh, Sliced, Half" && row[4] === 1));
assert.ok(mondayRows.some((row) => row[0] === "Nessie" && row[1] === "Salad Bar" && row[2] === "English Cucumbers, Fresh, Sliced, Half" && row[4] === 2));
assert.ok(wednesdayRows.some((row) => row[0] === "Nessie" && row[1] === "Salad Bar" && row[2] === "English Cucumbers, Fresh, Sliced, Half" && row[4] === 1));
const mondaySheet = bomWorkbook.Sheets["Monday Delivery Map"];
assert.equal(mondaySheet.A1.s.fill.fgColor.rgb, "17365D");
assert.equal(mondaySheet.A3.s.border.right.color.rgb, "FFFFFF", "Delivery headers should use the template's white border grid.");
assert.equal(mondaySheet.A4.s.fill.fgColor.rgb, "D9EAF7", "The first cafe row should be visually grouped.");
assert.deepEqual(mondayRows[2], ["Cafe", "Station", "Ingredient / item", "MRN", "Quantity", "Order unit", "Finished dish"]);
assert.equal(mondayRows[2].some((value) => /cost/i.test(value)), false, "Prep output must not expose costs.");
const styledBomBytes = BOM_XLSX.write(bomWorkbook, { type: "array", bookType: "xlsx", cellStyles: true });
const roundTripBom = BOM_XLSX.read(styledBomBytes, { type: "array", cellStyles: true });
assert.equal(roundTripBom.Sheets["Monday Prep List"].A1.s.fgColor.rgb, "17365D", "The downloadable workbook must retain the title fill after serialization.");
assert.equal(roundTripBom.Workbook.Sheets.find((sheet) => sheet.name === "Power Automate")?.Hidden, 1, "The downloaded workbook must retain the hidden Power Automate tab.");
const bomArchive = await JSZip.loadAsync(styledBomBytes);
const bomStyles = await bomArchive.file("xl/styles.xml").async("string");
assert.match(bomStyles, /fgColor rgb="FF17365D"/, "The serialized workbook should contain the approved navy fill.");
assert.match(bomStyles, /top style="medium"><color rgb="5B9BD5"/, "Cafe and category grouping borders must survive the download path.");

const templateBytes = await readFile(new URL("../public/templates/ExpenseTransfer_Between_PC_Template.xlsx", import.meta.url));
const geminiSourceBytes = await buildEastsideSourceWorkbook(templateBytes, geminiRecord);
const geminiSourceWorkbook = XLSX.read(geminiSourceBytes, { type: "array" });
assert.deepEqual(geminiSourceWorkbook.SheetNames, ["SEA112 Sonic", "SEA106 Blueshift"], "Eastside transfers must always contain both source sheets, including an empty source.");
const exportedBytes = await buildS4Workbook(templateBytes, transfer);
const exportedWorkbook = XLSX.read(exportedBytes, { type: "array" });
const exportedRows = XLSX.utils.sheet_to_json(exportedWorkbook.Sheets[exportedWorkbook.SheetNames[0]], { header: 1, defval: "" });
assert.deepEqual(exportedRows[0].slice(0, 6), ["From GL Account", "To Profit Center", "To GL Account", "Description", "Transfer Amount", "Event ID"]);
assert.equal(exportedRows.length, 4, "The exact S4 template should contain a header plus three consolidated item rows.");
assert.ok(exportedRows.slice(1).every((row) => row[1] === "30159"));
assert.ok(exportedRows.slice(1).some((row) => row[0] === "4111009" && row[2] === "4111009" && String(row[3]).includes("Green Peas") && row[4] === 28.37));
assert.ok(exportedRows.slice(1).filter((row) => !String(row[3]).includes("Green Peas")).every((row) => row[0] === "4111011" && row[2] === "4111011"));

const future = addDays("2026-10-12", 7);
assert.equal(isWeekLocked(future, new Date("2026-10-08T00:01:00Z")), false);

const grill = emptyGrillOrder("2026-11-16");
grill.selections = { A: "77139.72", B: "77139.68" };
grill.items = {
  A: { mrn: "77139.72", item: "ATX Burger", portion: "1 each", itemWasteCost: 3.3634 },
  B: { mrn: "77139.68", item: "Diablo Burger", portion: "1 sandwich", itemWasteCost: 3.1803 },
};
grill.quantities = { A: { friday: 10, monday: 20, wednesday: 30 }, B: { friday: 5, monday: 10, wednesday: 15 } };
grill.core.items["147955.17"] = { mrn: "147955.17", item: "Smashburger", portion: "1 sandwich", itemWasteCost: 2.9983 };
grill.core.quantities["147955.17"] = { friday: 2, monday: 4, wednesday: 6 };
grill.core.items["83088.1"] = { mrn: "83088.1", item: "Santa Fe Black Bean Burger", portion: "1 sandwich", itemWasteCost: 3.11 };
grill.core.quantities["83088.1"] = { friday: 2, monday: 4, wednesday: 6 };
grill.core.items["77139.67"] = { mrn: "77139.67", item: "Grilled Chicken Sandwich", portion: "1 sandwich", itemWasteCost: 3.25 };
grill.core.quantities["77139.67"] = { friday: 2, monday: 4, wednesday: 6 };
grill.core.items["5294.29"] = { mrn: "5294.29", item: "Grilled Vegetables", portion: "1 portion", itemWasteCost: 1.25 };
grill.core.quantities["5294.29"] = { friday: 2, monday: 4, wednesday: 6 };
const grillRecord = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-11-16", quantities: emptyQuantities(), grill, now: new Date("2026-11-10T12:00:00Z") });
assert.equal(grillRecord.grill.version, COMMISSARY_GRILL_ORDER_VERSION);
assert.equal(grillRecord.grill.cycleWeek, 1);
assert.equal(validateBeforeCutoff([grillRecord]), "");
assert.equal(grillOrderLinesForCafe(grillRecord).length, 6);
assert.equal(grillPrepLinesForCafe(grillRecord).some((line) => line.name === "AMZ: Smashburger Patty"), false, "Raw Grill proteins must be excluded beginning 11/16.");
assert.equal(grillPrepLinesForCafe(grillRecord).some((line) => ["170538", "144591.1", "7411"].includes(String(line.mrn))), false, "Unit-supplied black bean burgers, Grilled Chicken Breast and Salt, Kosher must stay off Grill prep lists.");
assert.equal(rolledUpPrepItems([grillRecord]).some((line) => line.name === "AMZ: Smashburger Patty"), false);
assert.ok(orderValue(grillRecord.quantities, grillRecord.grill, {}, {}, "Nessie", {}, "2026-11-16") > 0);
assert.match(validateBeforeCutoff([{ ...grillRecord, grill: { ...grillRecord.grill, selections: { A: "64908.6", B: "77139.68" } } }]), /Set A/i);
assert.match(validateBeforeCutoff([{ ...grillRecord, grill: { ...grillRecord.grill, quantities: { ...grillRecord.grill.quantities, A: { ...grillRecord.grill.quantities.A, friday: 1.5 } } } }]), /whole sandwiches/i);
const grillTransfer = buildCommissaryTransfer(grillRecord);
assert.ok(grillTransfer.items.length > 2);
assert.equal(grillTransfer.items.some((item) => /patty/i.test(item.item)), false);
assert.equal(grillTransfer.items.some((item) => /\bbun\b/i.test(item.item)), false, "Unit-purchased Grill buns must not enter transfers.");
assert.equal(grillTransfer.items.some((item) => ["170538", "144591.1", "7411"].includes(String(item.mrn))), false, "Unit-supplied Grill components must stay off transfers.");
assert.ok(grillTransfer.items.every((item) => item.ingredientAllocations[0].allocationPerPortion === item.itemWasteCost));
const grillTabbedBoard = buildTabbedPrepBoard([grillRecord], { hub: "Cricket" });
assert.equal(grillTabbedBoard.packout.some(({ station, name }) => station === "Grill" && /ATX Burger|Smashburger/i.test(name)), false, "Grill Pack Out must not show finished sandwiches.");
assert.ok(grillTabbedBoard.packout.some(({ station, uses }) => station === "Grill" && uses?.some((dish) => /burger/i.test(dish))), "Grill mise rows must retain the sandwiches they support as subtext.");
assert.ok(grillTabbedBoard.packout.filter(({ station }) => station === "Grill").every(({ dependencyIds }) => dependencyIds.length > 0), "Every Grill mise packout row must depend on its Production task.");
const nashvilleGrill = emptyGrillOrder("2026-11-16");
nashvilleGrill.core.items["107374.35"] = { mrn: "107374.35", item: "Nashville Hot Chicken Sandwich", portion: "1 sandwich", itemWasteCost: 3.2406 };
nashvilleGrill.core.quantities["107374.35"] = { friday: 1, monday: 0, wednesday: 0 };
const nashvilleRecord = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-11-16", grill: nashvilleGrill, now: new Date("2026-11-10T12:00:00Z") });
const nashvilleLines = grillTransferLinesForCafe(nashvilleRecord);
assert.deepEqual(nashvilleLines.map(({ mrn }) => mrn).sort(), ["108406", "120180.3", "18179.1", "225846"].sort(), "Nashville transfer must contain mayo, Nashville sauce, vinegar coleslaw, and pickles only.");
assert.equal(nashvilleLines.some(({ name }) => /chicken|bun|canola/i.test(name) && !/sauce for chicken/i.test(name)), false);
assert.equal(GRILL_LTO_PROGRAM.itemPrepComponents["107374.35"].find(({ mrn }) => mrn === "120180.3")?.quantity, 1.5, "Nashville sauce must be 1.5 tbsp per sandwich in prep and packout.");
assert.equal(nashvilleLines.find(({ mrn }) => mrn === "120180.3")?.quantity, 1, "One ordered sandwich must remain one transfer allocation row.");
const effectiveGrill = emptyGrillOrder(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK);
const effectiveGrillOption = grillCycleForWeek(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK).setA[0];
effectiveGrill.selections.A = effectiveGrillOption.mrn;
effectiveGrill.items.A = { mrn: effectiveGrillOption.mrn, item: effectiveGrillOption.name, portion: "1 sandwich", itemWasteCost: 4.2 };
effectiveGrill.quantities.A = { friday: 1, monday: 2, wednesday: 3 };
const effectiveGrillRecord = buildOrderRecord({ cafe: "Nessie", weekStart: FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, grill: effectiveGrill, now: new Date("2026-12-08T12:00:00Z") });
const effectiveGrillTransfer = buildCommissaryTransfer(effectiveGrillRecord);
assert.equal(effectiveGrillTransfer.items.filter(({ menu }) => menu === GRILL_LTO_PROGRAM.menu).length, 1, "Current-week Grill must transfer one row per ordered item.");
assert.ok(effectiveGrillTransfer.items.some(({ mrn, quantity, itemWasteCost, ingredientAllocations }) => String(mrn) === effectiveGrillOption.mrn && quantity === 6 && itemWasteCost === 4.2 && ingredientAllocations[0].glCode === "4111011"), "Current-week Grill must use ordered quantity × Item + Waste cost in Prepared Foods.");
assert.equal(commissaryTransferValue(effectiveGrillTransfer), 25.2);
assert.equal(nashvilleLines.find(({ mrn }) => mrn === "120180.3")?.itemWasteCost, 0.165, "The transfer allocation must price the approved 1.5 tbsp Nashville sauce portion.");
assert.equal(Number(nashvilleLines.reduce((sum, line) => sum + line.quantity * line.itemWasteCost, 0).toFixed(2)), 0.66);
const grillBom = buildCommissaryBomWorkbook([grillRecord], "2026-11-16");
const grillBomRows = XLSX.utils.sheet_to_json(grillBom.Sheets["Monday Prep List"], { header: 1, defval: "" });
assert.equal(grillBomRows.some((row) => row[0] === "AMZ: Smashburger Patty"), false);
assert.equal(grillBomRows.some((row) => /\bbun\b/i.test(String(row[0]))), false, "Unit-purchased Grill buns must not enter prep lists.");
assert.equal(grillBomRows.some((row) => /black bean burger|grilled chicken breast|salt,?\s*kosher/i.test(String(row[0]))), false, "Unit-supplied Grill components must stay off generated prep workbooks.");
const consolidatedRedOnion = rolledUpPrepItems([grillRecord], { consolidateAcrossStations: true }).filter((row) => String(row.mrn) === "166043");
assert.equal(consolidatedRedOnion.length, 1, "Exact MRN matches must consolidate to one prep row.");
assert.equal(cafeRoutesToHub("Brazil Coffee", COMMISSARY_STATIONS.DELI, "Cricket"), true);
assert.equal(cafeRoutesToHub("Brazil Coffee", COMMISSARY_STATIONS.BREAKFAST, "Cricket"), true);
assert.equal(cafeRoutesToHub("Brazil Coffee", COMMISSARY_STATIONS.DELI, "Blueshift"), false);
assert.equal(cafeRoutesToPackoutHub("Brazil Coffee", COMMISSARY_STATIONS.BREAKFAST, "Cricket"), true);

const gardenGrill = emptyGrillOrder("2026-11-16");
gardenGrill.core.items["16811"] = { mrn: "16811", item: "Garden Salad", portion: "1 each", itemWasteCost: 1.25 };
gardenGrill.core.quantities["16811"] = { friday: 5, monday: 10, wednesday: 15 };
const gardenRecord = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-11-16", quantities: emptyQuantities(), grill: gardenGrill, now: new Date("2026-11-10T12:00:00Z") });
const gardenPrep = grillPrepLinesForCafe(gardenRecord);
assert.equal(gardenPrep.length, 3);
assert.ok(gardenPrep.every((line) => line.mrn === "16811" && line.name === "Garden Salad" && line.orderUnit === "salad"));
assert.deepEqual(gardenPrep.map(({ quantity }) => quantity), [5, 10, 15]);
assert.equal(gardenPrep.some((line) => /carrot|cucumber|tomato/i.test(line.name)), false, "Garden Salad must move as a composed salad, not mise.");
const gardenPacket = buildPackoutPacket([gardenRecord], "2026-11-16", DEFAULT_COMMISSARY_METADATA, { selectedCafe: "Cricket" });
assert.ok(gardenPacket.pages.flatMap(({ stations }) => stations.flatMap(({ lines }) => lines)).every((line) => line.name === "Garden Salad" && line.orderUnit === "salad"));
const gardenWorkbook = buildCommissaryBomWorkbook([gardenRecord], "2026-11-16", DEFAULT_COMMISSARY_METADATA, { hub: "Cricket" });
const gardenDeliveryRows = XLSX.utils.sheet_to_json(gardenWorkbook.Sheets["Monday Delivery Map"], { header: 1, defval: "" });
assert.ok(gardenDeliveryRows.some((row) => row[0] === "Nessie" && row[1] === "Grill" && row[2] === "Garden Salad" && row[3] === "16811" && row[4] === 10 && row[5] === "salad"));
assert.equal(gardenDeliveryRows.some((row) => row[1] === "Grill" && /carrot|cucumber|tomato/i.test(String(row[2]))), false);
const atlasEarlyGrill = emptyGrillOrder("2026-11-09");
atlasEarlyGrill.core.items["147955.17"] = { mrn: "147955.17", item: "Smashburger", portion: "1 sandwich", itemWasteCost: 2.9983 };
atlasEarlyGrill.core.quantities["147955.17"] = { friday: 2, monday: 4, wednesday: 6 };
const atlasEarlyRecord = buildOrderRecord({ cafe: "Atlas", weekStart: "2026-11-09", grill: atlasEarlyGrill, now: new Date("2026-11-03T12:00:00Z") });
assert.equal(atlasEarlyRecord.grill.cycleWeek, null);
// This historical availability fixture must validate before its order cutoff.
mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-03T12:00:00Z") });
try {
  assert.equal(commissaryWriteValidation([atlasEarlyRecord], { tool: "commissaryOrders" }), "");
} finally {
  mock.timers.reset();
}
assert.equal(grillOrderLinesForCafe(atlasEarlyRecord).length, 1);
const grillMondayRows = XLSX.utils.sheet_to_json(grillBom.Sheets["Monday Delivery Map"], { header: 1, defval: "" });
assert.ok(grillMondayRows.some((row) => row[0] === "Nessie" && row[1] === "Grill" && row[6].includes("ATX Burger")));
assert.equal(grillMondayRows.some((row) => /\bbun\b/i.test(String(row[2]))), false, "Grill buns must stay off cafe delivery maps.");
const chowChowRows = grillMondayRows.filter((row) => row[0] === "Nessie" && row[1] === "Grill" && String(row[3]) === "168231");
assert.equal(chowChowRows.length, 1, "A cafe/station delivery map must consolidate exact MRN matches to one line.");
assert.equal(chowChowRows[0][4], 0.5);
assert.equal(chowChowRows[0][5], "gallon");
assert.match(chowChowRows[0][6], /ATX Burger/);
assert.match(chowChowRows[0][6], /Smashburger/);

const deli = emptyDeliOrder("2026-11-16");
deli.items["190990"] = { mrn: "190990", item: "Mediterranean Turkey Wrap", portion: "1 wrap", itemWasteCost: 3.25 };
deli.items["37311.43"] = { mrn: "37311.43", item: "Chicken Caesar Wrap", portion: "1 wrap", itemWasteCost: 2.75 };
deli.items["16392"] = { mrn: "16392", item: "Portobello Mushroom and Provolone Wrap", portion: "1 wrap", itemWasteCost: 2.5 };
deli.quantities["190990"] = { friday: 5, monday: 10, wednesday: 15 };
deli.quantities["37311.43"] = { friday: 2, monday: 4, wednesday: 6 };
deli.quantities["16392"] = { friday: 30, monday: 0, wednesday: 0 };
const deliRecord = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-11-16", quantities: emptyQuantities(), grill, deli, now: new Date("2026-11-10T12:00:00Z") });
assert.equal(deliRecord.deli.version, COMMISSARY_DELI_ORDER_VERSION);
assert.equal(deliRecord.deli.cycleWeek, 1);
assert.equal(validateBeforeCutoff([deliRecord]), "");
assert.equal(deliOrderLinesForCafe(deliRecord).length, 3);
assert.ok(deliPrepLinesForCafe(deliRecord).some((line) => line.name.includes("Turkey")));
assert.ok(rolledUpPrepItems([deliRecord]).some((line) => line.category.startsWith("Deli")));
assert.ok(orderValue(deliRecord.quantities, deliRecord.grill, deliRecord.deli, {}, "Nessie", {}, "2026-11-16") > (30 * 3.25) + (12 * 2.75));
const deliTransfer = buildCommissaryTransfer(deliRecord);
assert.ok(deliTransfer.items.filter((item) => item.menu === "AMZ: Deli Core").length > 2, "Deli transfers must expand original recipe components instead of charging only finished sandwiches.");
assert.ok(deliTransfer.items.filter((item) => item.menu === "AMZ: Deli Core").every((item) => item.ingredientAllocations[0].glCode), "Deli recipe components must preserve their source GL codes.");
const leoDeliRecord = buildOrderRecord({ cafe: "Gemini", weekStart: "2026-11-16", quantities: emptyQuantities(), deli, now: new Date("2026-11-10T12:00:00Z") });
assert.equal(leoFreshFruitLinesForCafe(leoDeliRecord)[0].total, 72);
assert.ok(deliPrepLinesForCafe(leoDeliRecord).some(({ mrn, name }) => mrn === "1638.1" && name === "Acey Mac Apple"));
assert.ok(buildCommissaryTransfer(leoDeliRecord).items.some(({ mrn, quantity, itemWasteCost }) => mrn === "1638.1" && quantity === 72 && itemWasteCost === 0.421));
const deliBom = buildCommissaryBomWorkbook([deliRecord], "2026-11-16");
const deliBomRows = XLSX.utils.sheet_to_json(deliBom.Sheets["Monday Prep List"], { header: 1, defval: "" });
assert.ok(deliBomRows.some((row) => row[0].includes("Turkey") && Number(row[1]) > 0));
const deliMondayRows = XLSX.utils.sheet_to_json(deliBom.Sheets["Monday Delivery Map"], { header: 1, defval: "" });
assert.ok(deliMondayRows.some((row) => row[0] === "Nessie" && row[1] === "Deli" && row[2] === "Mediterranean Turkey Wrap" && row[4] === 10 && row[5] === "sandwich"));
assert.equal(deliMondayRows.some((row) => row[6] === "Mediterranean Turkey Wrap" && row[2] !== "Mediterranean Turkey Wrap"), false, "Deli delivery maps must show sandwiches, not mise en place components.");
assert.ok(rolledUpPrepItems([deliRecord], { hub: "Cricket" }).some((line) => line.category.startsWith("Deli")));
assert.equal(rolledUpPrepItems([deliRecord], { hub: "Sonic" }).length, 0);
const finishedDeliRows = rolledUpFinishedPrepItems([deliRecord], { hub: "Cricket" });
assert.ok(finishedDeliRows.some((line) => line.id === "prep-finished|deli|190990" && line.friday === 5 && line.monday === 10 && line.cafes.Nessie.monday === 10 && line.orderUnit === "sandwich"));
assert.equal(rolledUpFinishedPrepItems([deliRecord], { hub: "Sonic" }).length, 0);
assert.ok(COMMISSARY_FINISHED_PREP_ITEM_IDS.includes("prep-finished|deli|190990"));
const finishedPrepCompletion = togglePrepCompleted({}, "friday", "prep-finished|deli|190990");
assert.deepEqual(finishedPrepCompletion.friday, ["prep-finished|deli|190990"]);
assert.equal(commissaryWriteValidation([buildPrepProgressRecord({ weekStart: "2026-11-16", hub: "Cricket", completed: finishedPrepCompletion })], { tool: "commissaryOrders" }), "");
const tabbedBoard = buildTabbedPrepBoard([deliRecord], { hub: "Cricket" });
assert.ok(tabbedBoard.production.length > 0 && tabbedBoard.assembly.length >= 2 && tabbedBoard.packout.length >= 2);
assert.ok(tabbedBoard.production.every(({ id }) => isPrepBoardCompletionId(id)));
assert.ok(tabbedBoard.assembly.every(({ id, dependencyIds }) => isPrepBoardCompletionId(id) && dependencyIds.length > 0));
assert.ok(tabbedBoard.packout.every(({ id, cafe }) => isPrepBoardCompletionId(id) && cafe === "Nessie"));
const deliComponentMrns = new Set(deliPrepLinesForCafe(deliRecord).map(({ mrn }) => String(mrn || "")).filter(Boolean));
for (const mrn of deliComponentMrns) {
  assert.ok(tabbedBoard.production.some((row) => String(row.mrn) === mrn), `Deli component ${mrn} must appear in Production.`);
  assert.equal(tabbedBoard.assembly.some((row) => String(row.mrn) === mrn), false, `Deli component ${mrn} must skip Assembly.`);
  assert.ok(tabbedBoard.packout.some((row) => String(row.mrn) === mrn), `Deli component ${mrn} must appear in Pack Out.`);
  const sourceRows = new Set(tabbedBoard.production.filter(row=>String(row.mrn)===mrn).map(row=>row.id));
  assert.ok(tabbedBoard.packout.filter(row=>String(row.mrn)===mrn).every(row=>row.dependencyIds.length>0 && row.dependencyIds.every(id=>sourceRows.has(id))), "Loose shipped ingredients depend directly on their Production task.");
  assert.ok(deliTransfer.items.some((row) => String(row.mrn) === mrn), `Deli component ${mrn} must appear in transfer output.`);
}
assert.ok(tabbedBoard.production.some(({ name, orderUnit, friday }) => /cheese/i.test(name) && /sliced/i.test(name) && orderUnit === "pack" && friday === 0.5), "Sliced Deli cheese must round to half-pack increments for up to 30 orders.");
const effectiveDeliInput = structuredClone(deli);
const effectiveDeliSnapshot = structuredClone(effectiveDeliInput);
const effectiveDeliRecord = buildOrderRecord({ cafe: "Nessie", weekStart: DELI_FINISHED_PACKOUT_EFFECTIVE_WEEK, quantities: emptyQuantities(), deli: effectiveDeliInput, now: new Date("2026-12-08T12:00:00Z") });
assert.deepEqual(effectiveDeliInput, effectiveDeliSnapshot, "The finished-sandwich Pack Out projection must not mutate standing Deli orders.");
const effectiveDeliBoard = buildTabbedPrepBoard([effectiveDeliRecord], { hub: "Cricket" });
const effectiveDeliTransfer = buildCommissaryTransfer(effectiveDeliRecord);
const effectiveDeliComponentMrns = new Set(deliPrepLinesForCafe(effectiveDeliRecord).map(({ mrn }) => String(mrn || "")).filter(Boolean));
const effectiveFinishedMrns = new Set(deliOrderLinesForCafe(effectiveDeliRecord).map(({ mrn }) => String(mrn)));
for (const mrn of effectiveDeliComponentMrns) {
  assert.ok(effectiveDeliBoard.production.some((row) => String(row.mrn) === mrn), `Effective Deli component ${mrn} must remain in Production.`);
  if (!effectiveFinishedMrns.has(mrn)) assert.equal(effectiveDeliBoard.assembly.some((row) => String(row.mrn) === mrn), false, `Deli component ${mrn} must skip Assembly.`);
  if (!effectiveFinishedMrns.has(mrn)) assert.equal(effectiveDeliTransfer.items.some((row) => String(row.mrn) === mrn), false, `Effective Deli component ${mrn} must not replace the ordered item in transfer output.`);
  if (!effectiveFinishedMrns.has(mrn)) assert.equal(effectiveDeliBoard.packout.some((row) => row.station === "Deli" && String(row.mrn) === mrn), false, `Deli component ${mrn} must not replace finished-sandwich counts in Pack Out.`);
}
assert.deepEqual(new Set(effectiveDeliTransfer.items.filter(({ menu }) => menu === "AMZ: Deli Core").map(({ mrn }) => String(mrn))), effectiveFinishedMrns, "Effective Deli transfers must contain the ordered finished identities only.");
assert.ok(effectiveDeliTransfer.items.filter(({ menu }) => menu === "AMZ: Deli Core").every(({ ingredientAllocations, quantity, itemWasteCost }) => ingredientAllocations.length === 1 && ingredientAllocations[0].glCode === "4111011" && quantity > 0 && itemWasteCost > 0), "Effective Deli transfers must default full Item + Waste valuation to Prepared Foods.");
assert.deepEqual(new Set(effectiveDeliBoard.assembly.filter(({ station }) => station === "Deli").map(({ mrn }) => String(mrn))), effectiveFinishedMrns, "Only finished sandwiches belong in Deli Assembly.");
assert.ok(effectiveDeliBoard.assembly.every(row => row.dependencyIds.length > 0));
const effectiveDeliPackout = effectiveDeliBoard.packout.filter(({ station }) => station === "Deli");
assert.deepEqual(new Set(effectiveDeliPackout.map(({ mrn }) => String(mrn))), effectiveFinishedMrns, "Effective Deli Pack Out must contain only ordered finished sandwich identities.");
assert.ok(effectiveDeliPackout.every(({ orderUnit, cafe }) => orderUnit === "each" && cafe === "Nessie"), "Effective Deli Pack Out must show finished-sandwich each-counts by receiving cafe.");
assert.ok(effectiveDeliPackout.some(({ mrn, friday, monday, wednesday }) => String(mrn) === "190990" && friday === 5 && monday === 10 && wednesday === 15), "Effective Deli Pack Out must preserve exact saved delivery quantities.");
const effectiveDeliPacket = buildPackoutPacket([effectiveDeliRecord], DELI_FINISHED_PACKOUT_EFFECTIVE_WEEK, DEFAULT_COMMISSARY_METADATA, { selectedCafe: "Cricket" });
const effectiveDeliPacketLines = effectiveDeliPacket.pages.flatMap(({ stations }) => stations.filter(({ station }) => station === "Deli").flatMap(({ lines }) => lines));
assert.ok(effectiveDeliPacketLines.length > 0 && effectiveDeliPacketLines.every(({ mrn, orderUnit }) => effectiveFinishedMrns.has(String(mrn)) && orderUnit === "sandwich"), "Downloadable Deli Pack Out must retain finished sandwich counts only.");
assert.equal(isPrepBoardCompletionId(packoutCheckerCompletionId("Cricket", "Nessie", "Deli", "MC")), true, "Packout checker state must use the shared prep-board completion contract.");
const boardCompletion = togglePrepCompleted({}, "friday", tabbedBoard.assembly[0].id);
const boardProgress = buildPrepProgressRecord({ weekStart: COMMISSARY_PREP_BOARD_PILOT_WEEK, hub: "Cricket", completed: boardCompletion });
assert.equal(commissaryWriteValidation([boardProgress], { tool: "commissaryOrders" }), "", "The January draft board must persist completion before cutoff.");
assert.equal(commissaryWriteValidation([{ ...boardProgress, weekStart: "2027-01-11", "Record ID": "commissaryOrder|prepProgress|cricket|2027-01-11" }], { tool: "commissaryOrders" }), "", "The tabbed board remains available for future service weeks after rollout.");
const retiredDeli = normalizeDeliOrder({ quantities: { "37394.7": { friday: 2, monday: 3, wednesday: 4 } }, items: { "37394.7": { mrn: "37394.7", item: "Banh Mi Ham Sandwich", portion: "1 sandwich", itemWasteCost: 2.94 } } }, "2026-11-30", "Nessie");
assert.deepEqual(retiredDeli.standingOrderMrns, ["37394.7"], "A saved Ham Banh Mi order must remain visible after it leaves the selectable roster.");
assert.equal(retiredDeli.quantities["37394.7"].monday, 3);
assert.equal(standingOrderReductions({ deli: retiredDeli }, { deli: { ...retiredDeli, quantities: { ...retiredDeli.quantities, "37394.7": { friday: 2, monday: 0, wednesday: 4 } } } }).length, 1);

const breakfast = emptyBreakfastOrder();
const breakfastOption = BREAKFAST_ORDERING_PROGRAM.items[0];
breakfast.selections = [breakfastOption.id];
breakfast.items[breakfastOption.id] = { ...breakfastOption, menu: BREAKFAST_ORDERING_PROGRAM.menu, item: breakfastOption.name, itemWasteCost: 3.5 };
breakfast.quantities[breakfastOption.id] = { friday: 4, monday: 6, wednesday: 8 };
const breakfastRecord = buildOrderRecord({ cafe: "Roxanne Coffee", weekStart: "2026-11-16", breakfast, now: new Date("2026-11-10T12:00:00Z") });
assert.equal(breakfastRecord.breakfast.version, COMMISSARY_BREAKFAST_ORDER_VERSION);
assert.equal(validateBeforeCutoff([breakfastRecord]), "");
assert.equal(breakfastOrderLinesForCafe(breakfastRecord)[0].total, 18);
assert.ok(breakfastPrepLinesForCafe(breakfastRecord).length > 0);
assert.ok(rolledUpPrepItems([breakfastRecord], { hub: "Cricket" }).some((line) => line.category.startsWith("Breakfast")));
assert.ok(rolledUpFinishedPrepItems([breakfastRecord], { hub: "Cricket" }).some((line) => line.id === `prep-finished|breakfast|${breakfastOption.id}` && line.friday === 4 && line.cafes["Roxanne Coffee"].friday === 4 && line.orderUnit === "item"));
assert.equal(rolledUpFinishedPrepItems([breakfastRecord], { hub: "Blueshift" }).length, 0);
assert.equal(orderValue(breakfastRecord.quantities, breakfastRecord.grill, breakfastRecord.deli, breakfastRecord.global, breakfastRecord.cafe, breakfastRecord.breakfast), 63);
const breakfastTransfer = buildCommissaryTransfer(breakfastRecord);
assert.equal(breakfastTransfer.receivingProfitCenter, "28671");
assert.equal(breakfastTransfer.items[0].ingredientAllocations[0].glCode, "4111011");
assert.ok(buildPackoutPacket([breakfastRecord], "2026-11-16").pages.every((page) => page.stations.every(({ station }) => station === "Breakfast")));
assert.match(validateBeforeCutoff([{ ...breakfastRecord, breakfast: { ...breakfastRecord.breakfast, quantities: { ...breakfastRecord.breakfast.quantities, [breakfastOption.id]: { friday: 0.5, monday: 0, wednesday: 0 } } } }]), /whole items/i);
const brazilRecord = buildOrderRecord({ cafe: "Brazil Coffee", weekStart: "2026-11-16", breakfast, now: new Date("2026-11-10T12:00:00Z") });
assert.ok(rolledUpPrepItems([brazilRecord], { hub: "Cricket" }).some((line) => line.category.startsWith("Breakfast")));
assert.equal(rolledUpPrepItems([brazilRecord], { hub: "Blueshift" }).length, 0);
const brazilCricketPacket = buildPackoutPacket([brazilRecord], "2026-11-16", DEFAULT_COMMISSARY_METADATA, { selectedCafe: "Cricket" });
assert.ok(brazilCricketPacket.pages.length > 0 && brazilCricketPacket.pages.every((page) => page.cafe === "Brazil Coffee"));

const global = emptyGlobalOrder("2026-11-16");
const globalOption = globalCycleForWeek("2026-11-16").menus[0].items[0];
global.menu = globalOption.menu;
global.selections.entrees[0] = globalOption.id;
global.items[globalOption.id] = { ...globalOption, item: globalOption.name, itemWasteCost: 4.25 };
global.quantities[globalOption.id] = { friday: 2, monday: 3, wednesday: 4 };
const globalRecord = buildOrderRecord({ cafe: "Everest", weekStart: "2026-11-16", quantities: emptyQuantities(), global, now: new Date("2026-11-10T12:00:00Z") });
assert.equal(globalRecord.global.version, COMMISSARY_GLOBAL_ORDER_VERSION);
assert.equal(globalRecord.global.cycleWeek, 1);
assert.equal(validateBeforeCutoff([globalRecord]), "");
assert.equal(globalOrderLinesForCafe(globalRecord)[0].total, 9);
assert.ok(globalPrepLinesForCafe(globalRecord).length > 0);
assert.ok(rolledUpPrepItems([globalRecord], { hub: "Blueshift" }).some((line) => line.category.startsWith("Global")));
assert.equal(rolledUpPrepItems([globalRecord], { hub: "Cricket" }).length, 0);
assert.ok(orderValue(globalRecord.quantities, globalRecord.grill, globalRecord.deli, globalRecord.global, globalRecord.cafe, {}, globalRecord.weekStart) >= 0);
const globalTransfer = buildCommissaryTransfer(globalRecord);
assert.equal(globalTransfer.items.length, globalTransferLinesForCafe(globalRecord).length);
assert.ok(globalTransfer.items.every((item) => item.itemWasteCost > 0 || /Needs review/i.test(String(item.costStatus))), "Every Global transfer component must retain either a positive component cost or an explicit Needs review state.");
const effectiveGlobal = emptyGlobalOrder(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK);
const effectiveGlobalOption = globalCycleForWeek(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK).menus[0].items[0];
effectiveGlobal.menu = effectiveGlobalOption.menu;
effectiveGlobal.selections.entrees[0] = effectiveGlobalOption.id;
effectiveGlobal.items[effectiveGlobalOption.id] = { ...effectiveGlobalOption, item: effectiveGlobalOption.name, itemWasteCost: 5.4 };
effectiveGlobal.quantities[effectiveGlobalOption.id] = { friday: 2, monday: 3, wednesday: 4 };
const effectiveGlobalRecord = buildOrderRecord({ cafe: "Bingo", weekStart: FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, global: effectiveGlobal, now: new Date("2026-12-08T12:00:00Z") });
const effectiveGlobalTransfer = buildCommissaryTransfer(effectiveGlobalRecord);
assert.equal(effectiveGlobalTransfer.items.length, 1, "Current-week Global must transfer one row per ordered item.");
assert.ok(effectiveGlobalTransfer.items.some(({ mrn, quantity, itemWasteCost, ingredientAllocations }) => String(mrn) === String(effectiveGlobalOption.mrn) && quantity === 9 && itemWasteCost === 5.4 && ingredientAllocations[0].glCode === "4111011"), "Current-week Global must use ordered quantity × Item + Waste cost in Prepared Foods.");
assert.equal(commissaryTransferValue(effectiveGlobalTransfer), 48.6);
const cypressWeek = "2026-11-30";
const souvlakiOption = globalCycleForWeek(cypressWeek).menus.flatMap(({ items }) => items).find(({ mrn }) => mrn === "213388.3");
const souvlaki = emptyGlobalOrder(cypressWeek);
souvlaki.menu = souvlakiOption.menu;
souvlaki.selections.entrees[0] = souvlakiOption.id;
souvlaki.items[souvlakiOption.id] = { ...souvlakiOption, item: souvlakiOption.name, itemWasteCost: 5.72 };
souvlaki.quantities[souvlakiOption.id] = { friday: 1, monday: 0, wednesday: 0 };
const souvlakiRecord = buildOrderRecord({ cafe: "Cricket", weekStart: cypressWeek, global: souvlaki, now: new Date("2026-11-24T12:00:00Z") });
const souvlakiTransferCost = globalTransferLinesForCafe(souvlakiRecord).reduce((sum, line) => sum + (line.quantity * line.itemWasteCost), 0);
assert.ok(souvlakiTransferCost > 0 && souvlakiTransferCost < 5.72, "Global S4 accounting must retain recipe-native retained-component quantities and identity-bound prices instead of charging the finished entrée or rounded production gallons.");
const cricketScopedWorkbook = buildCommissaryBomWorkbook([record, globalRecord], "2026-11-16", DEFAULT_COMMISSARY_METADATA, { hub: "Cricket" });
const cricketScopedMonday = XLSX.utils.sheet_to_json(cricketScopedWorkbook.Sheets["Monday Delivery Map"], { header: 1, defval: "" });
assert.ok(cricketScopedMonday.some((row) => row[0] === "Nessie"), "Cricket prep must include a Cricket-routed cafe.");
assert.equal(cricketScopedMonday.some((row) => row[0] === "Everest"), false, "Cricket prep must exclude cafes routed to other hubs.");
const porto = emptyGlobalOrder("2026-11-16");
const portoMenu = globalCycleForWeek("2026-11-16").menus.find(({ menu }) => menu === "AMZ: Porto");
const portoPotatoes = portoMenu.items.find(({ mrn }) => mrn === "121015");
const portoChicken = portoMenu.items.find(({ mrn }) => mrn === "121026");
const portoDippingSauce = portoMenu.items.find(({ mrn }) => mrn === "120722");
const portoPirinaise = portoMenu.items.find(({ mrn }) => mrn === "121071");
assert.ok(portoDippingSauce && portoPirinaise, "Porto must expose both reviewed optional sauces.");
porto.menu = portoMenu.menu;
porto.selections.entrees[0] = portoChicken.id;
porto.selections.sides[0] = portoPotatoes.id;
porto.selections.sauces[0] = portoDippingSauce.id;
for (const option of [portoChicken, portoPotatoes, portoDippingSauce]) {
  porto.items[option.id] = { ...option, item: option.name, itemWasteCost: 2 };
  porto.quantities[option.id] = { friday: 8, monday: 0, wednesday: 0 };
}
const portoRecord = buildOrderRecord({ cafe: "Everest", weekStart: "2026-11-16", global: porto, now: new Date("2026-11-10T12:00:00Z") });
assert.equal(validateBeforeCutoff([portoRecord]), "", "Autosave must accept a selected optional Global sauce.");
const portoPrep = globalPrepLinesForCafe(portoRecord);
assert.ok(portoPrep.some(({ name }) => name === "Piri Piri Potato Wedge Spice Mix"));
assert.equal(portoPrep.some(({ name }) => /canola|kosher salt|black pepper|^spice,/i.test(name)), false);
assert.ok(portoPrep.some(({ name, mrn }) => name === "Piri Piri Marinade/Base" && mrn === "120715"), "Piri Piri protein orders must resolve the hidden reviewed marinade.");
assert.equal(portoPrep.some(({ name }) => /Chicken, Whole Fryer/i.test(name)), false, "Unit-purchased protein must not enter Commissary prep.");
assert.ok(globalTransferLinesForCafe(portoRecord).some(({ name, mrn }) => name === "Piri Piri Marinade/Base" && mrn === "120715"), "The same hidden marinade must reach transfers.");

const balti = emptyGlobalOrder("2026-12-07");
const baltiMenu = globalCycleForWeek("2026-12-07").menus.find(({ menu }) => menu === "AMZ: Balti");
const butterChicken = baltiMenu.items.find(({ mrn }) => mrn === "212486.1");
balti.menu = baltiMenu.menu;
balti.selections.entrees[0] = butterChicken.id;
balti.items[butterChicken.id] = { ...butterChicken, item: butterChicken.name, itemWasteCost: 3.241 };
balti.quantities[butterChicken.id] = { friday: 10, monday: 0, wednesday: 0 };
const baltiRecord = buildOrderRecord({ cafe: "Day 1", weekStart: "2026-12-07", global: balti, now: new Date("2026-12-01T12:00:00Z") });
const baltiPrep = globalPrepLinesForCafe(baltiRecord);
assert.ok(baltiPrep.some(({ name, mrn }) => name === "Tikka Marinade" && mrn === "165741.29"));
const butterChickenSaucePrep = baltiPrep.find(({ name }) => name === "Butter Chicken Sauce");
assert.deepEqual({ quantity: butterChickenSaucePrep.quantity, orderUnit: butterChickenSaucePrep.orderUnit }, { quantity: 80, orderUnit: "fluid ounce" }, "Reviewed Balti service uses one cup of curry/sauce per ordered plate.");
const butterChickenSauceDisplay = prepDisplayQuantity({ ...butterChickenSaucePrep, friday: butterChickenSaucePrep.quantity, monday: 0, wednesday: 0, total: butterChickenSaucePrep.quantity }, { quarterGallonProduction: true });
assert.deepEqual({ total: butterChickenSauceDisplay.total, orderUnit: butterChickenSauceDisplay.orderUnit }, { total: 0.75, orderUnit: "gallon" }, "Balti sauce must display as quarter-gallon-rounded volume.");
assert.equal(baltiPrep.some(({ name }) => /Chicken, Thigh/i.test(name)), false);
assert.ok(globalTransferLinesForCafe(baltiRecord).some(({ name }) => name === "Butter Chicken Sauce"));

const palak = emptyGlobalOrder("2026-12-07");
const chickenPalak = baltiMenu.items.find(({ mrn }) => mrn === "212486.3");
palak.menu = baltiMenu.menu;
palak.selections.entrees[0] = chickenPalak.id;
palak.items[chickenPalak.id] = { ...chickenPalak, item: chickenPalak.name, itemWasteCost: 2.66 };
palak.quantities[chickenPalak.id] = { friday: 80, monday: 0, wednesday: 0 };
const palakRecord = buildOrderRecord({ cafe: "Dawson", weekStart: "2026-12-07", global: palak, now: new Date("2026-12-01T12:00:00Z") });
const preservedPalakOrder = JSON.stringify(palakRecord);
const palakPrep = globalPrepLinesForCafe(palakRecord);
assert.equal(palakPrep.find(({ name }) => name === "Palak Chicken Marinade")?.quantity, 40, "80 Chicken Palak plates require 5 cups / 40 fl oz of source-defined marinade before board rounding.");
assert.equal(palakPrep.find(({ name }) => name === "Chicken Palak Sauce")?.quantity, 640, "80 Chicken Palak plates require 5 gallons / 640 fl oz of sauce.");
const palakBoard = buildTabbedPrepBoard([palakRecord], { hub: "Cricket" });
assert.ok(palakBoard.assembly.every(({ name }) => name !== "Palak Chicken Marinade" && name !== "Chicken Palak Sauce"), "Loose Balti prep outputs ship directly without duplicate assembly tasks.");
for (const phase of ["production", "packout"]) {
  const rows = palakBoard[phase];
  assert.ok(rows.some(({ name, total, orderUnit }) => name === "Palak Chicken Marinade" && total === 0.5 && orderUnit === "gallon"), `${phase} must carry the quarter-gallon-rounded Palak marinade task.`);
  assert.ok(rows.some(({ name, total, orderUnit }) => name === "Chicken Palak Sauce" && total === 5 && orderUnit === "gallon"), `${phase} must carry the five-gallon Palak sauce task.`);
}
const palakTransfer = globalTransferLinesForCafe(palakRecord);
assert.ok(palakTransfer.some(({ name, quantity }) => name === "Chicken Palak Sauce" && quantity === 640), "Chicken Palak non-protein cost must transfer at the recipe-native sauce volume.");
assert.ok(palakTransfer.reduce((sum, line) => sum + line.quantity * line.itemWasteCost, 0) > 0, "Chicken Palak transfer must retain a positive source-backed non-protein cost.");
assert.equal(palakTransfer.some(({ glCode }) => ["4111003", "4111004"].includes(String(glCode))), false, "Balti transfers must never carry meat or seafood G/L rows.");
assert.equal(JSON.stringify(palakRecord), preservedPalakOrder, "Balti derivation must not mutate the saved standing order.");

for (const policy of BALTI_PRODUCTION_POLICIES) {
  const prep = prepareGlobalCommissaryComponents([], "2026-12-07", policy.sourceId);
  const transfer = prepareGlobalTransferComponents([], "2026-12-07", policy.sourceId);
  assert.equal(prep.some(({ productionPhase }) => productionPhase === "marinade"), policy.marinade, `${policy.itemName} marinade presence must match the original recipe.`);
  assert.equal(prep.some(({ productionPhase, name }) => productionPhase === "sauce" && !/\b(?:raita|chutney)\b/i.test(name)), policy.sauce, `${policy.itemName} sauce/curry presence must match the original recipe.`);
  assert.ok(transfer.some(({ costPerPortion }) => Number(costPerPortion) > 0) || transfer.some(({ costPerPortion, costStatus }) => !(Number(costPerPortion) > 0) && /Needs review/i.test(String(costStatus))), `${policy.itemName} must retain either a source-backed non-protein cost or an explicit Needs review line.`);
  assert.equal(transfer.some(({ glCode }) => ["4111003", "4111004"].includes(String(glCode))), false, `${policy.itemName} transfer must exclude unit-purchased meat and seafood.`);
}
assert.equal(prepareGlobalCommissaryComponents([], "2026-11-30", chickenPalak.id).some(({ name }) => name === "Chicken Palak Sauce"), false, "Locked historical weeks must retain their original Balti projection.");

const chiangMai = emptyGlobalOrder("2026-11-23");
const chiangMaiMenu = globalCycleForWeek("2026-11-23").menus.find(({ menu }) => menu === "AMZ: Chiang Mai");
const chickenKhaoSoi = chiangMaiMenu.items.find(({ mrn }) => mrn === "176857.1");
const vegetableKhaoSoi = chiangMaiMenu.items.find(({ mrn }) => mrn === "176857");
const chickenLaarb = chiangMaiMenu.items.find(({ mrn }) => mrn === "176858.3");
const jasmineRice = chiangMaiMenu.items.find(({ mrn }) => mrn === "5354.11");
chiangMai.menu = chiangMaiMenu.menu;
chiangMai.selections.entrees = [chickenKhaoSoi.id, vegetableKhaoSoi.id, chickenLaarb.id];
chiangMai.selections.sides[0] = jasmineRice.id;
for (const option of [chickenKhaoSoi, vegetableKhaoSoi, chickenLaarb, jasmineRice]) {
  chiangMai.items[option.id] = { ...option, item: option.name, itemWasteCost: 2.5 };
  chiangMai.quantities[option.id] = { friday: 8, monday: 0, wednesday: 0 };
}
const chiangMaiRecord = buildOrderRecord({ cafe: "Everest", weekStart: "2026-11-23", global: chiangMai, now: new Date("2026-11-17T12:00:00Z") });
const chiangMaiPrep = globalPrepLinesForCafe(chiangMaiRecord);
const chiangMaiTransfer = globalTransferLinesForCafe(chiangMaiRecord);
for (const [mrn, description] of [["8189", "lime wedges"], ["80489", "julienned shallots"], ["65839", "Khao Soi noodles"], ["81037.2", "blanched green beans"]]) {
  assert.ok(chiangMaiPrep.some((line) => String(line.mrn) === mrn), `Chiang Mai ${description} must reach Prep Lists.`);
  assert.ok(chiangMaiTransfer.some((line) => String(line.mrn) === mrn), `Chiang Mai ${description} must reach transfers.`);
}
assert.equal(chiangMaiPrep.some(({ name }) => /jasmine\s+rice|rice,\s*jasmine/i.test(name)), false, "Jasmine rice is unit-prepared and must not reach Global prep.");
assert.equal(chiangMaiTransfer.some(({ name }) => /jasmine\s+rice|rice,\s*jasmine/i.test(name)), false, "Jasmine rice is unit-prepared and must not reach Global transfers.");
const chiangGreenBeans = rolledUpPrepItems([chiangMaiRecord], { hub: "Blueshift" }).find(({ mrn }) => String(mrn) === "81037.2");
assert.equal(chiangGreenBeans.orderUnit, "gallon", "Chiang Mai green beans must use the approved prepared-vegetable volume conversion.");
const chiangBoard = buildTabbedPrepBoard([chiangMaiRecord], { hub: "Blueshift" });
assert.equal(chiangBoard.production.filter(({ mrn }) => String(mrn) === "8189").length, 1, "Exact MRN matches must render as one Production task.");
assert.ok(chiangBoard.production.find(({ mrn }) => String(mrn) === "8189").uses.some((dish) => dish === "Chicken Khao Soi")
  && chiangBoard.production.find(({ mrn }) => String(mrn) === "8189").uses.some((dish) => dish === "Vegetable Khao Soi"), "A consolidated Production task must retain its dish breakdown.");

const lemongrass = emptyGlobalOrder("2026-11-23");
const lemongrassMenu = globalCycleForWeek("2026-11-23").menus.find(({ menu }) => menu === "AMZ: Lemongrass + Lime");
const redCurryChicken = lemongrassMenu.items.find(({ mrn }) => mrn === "193354");
lemongrass.menu = lemongrassMenu.menu;
lemongrass.selections.entrees[0] = redCurryChicken.id;
lemongrass.items[redCurryChicken.id] = { ...redCurryChicken, item: redCurryChicken.name, itemWasteCost: 3 };
lemongrass.quantities[redCurryChicken.id] = { friday: 4, monday: 0, wednesday: 0 };
const lemongrassRecord = buildOrderRecord({ cafe: "Everest", weekStart: "2026-11-23", global: lemongrass, now: new Date("2026-11-17T12:00:00Z") });
assert.ok(globalPrepLinesForCafe(lemongrassRecord).some(({ mrn }) => String(mrn) === "354"), "Bamboo shoots belong to Lemongrass + Lime and must reach Prep Lists.");

const roam = emptyGlobalOrder("2026-12-21");
const roamMenu = globalCycleForWeek("2026-12-21").menus.find(({ menu }) => menu === "AMZ: Roam BBQ");
const gochujangEggplant = roamMenu.items.find(({ mrn }) => mrn === "191760");
roam.menu = roamMenu.menu;
roam.selections.entrees[0] = gochujangEggplant.id;
roam.items[gochujangEggplant.id] = { ...gochujangEggplant, item: gochujangEggplant.name, itemWasteCost: 2.75 };
roam.quantities[gochujangEggplant.id] = { friday: 4, monday: 0, wednesday: 0 };
const roamRecord = buildOrderRecord({ cafe: "Day 1", weekStart: "2026-12-21", global: roam, now: new Date("2026-12-15T12:00:00Z") });
assert.ok(globalPrepLinesForCafe(roamRecord).some(({ mrn }) => String(mrn) === "76965"), "Recipe-linked eggplant must remain visible as vegetable production, not be mistaken for unit-supplied protein.");

const smokehouse = emptyGlobalOrder("2026-12-21");
const smokehouseMenu = globalCycleForWeek("2026-12-21").menus.find(({ menu }) => menu === "AMZ: Smokehouse BBQ");
const kielbasa = smokehouseMenu.items.find(({ mrn }) => mrn === "5365.6");
smokehouse.menu = smokehouseMenu.menu;
smokehouse.selections.entrees[0] = kielbasa.id;
smokehouse.items[kielbasa.id] = { ...kielbasa, item: kielbasa.name, itemWasteCost: 2 };
smokehouse.quantities[kielbasa.id] = { friday: 6, monday: 0, wednesday: 0 };
const kielbasaRecord = buildOrderRecord({ cafe: "Day 1", weekStart: "2026-12-21", global: smokehouse, now: new Date("2026-12-15T12:00:00Z") });
assert.equal(globalPrepLinesForCafe(kielbasaRecord).length, 0, "Kielbasa is wholly in-unit.");
assert.ok(globalTransferLinesForCafe(kielbasaRecord).some(({ mrn, quantity, itemWasteCost, glCode }) => String(mrn) === "5365.6" && quantity === 6 && itemWasteCost === 2 && glCode === "4111011"), "Effective transfers must value the ordered finished Global item even when its prep responsibility remains wholly in-unit.");
const slawOrder = emptyGlobalOrder("2026-12-21");
slawOrder.menu = smokehouseMenu.menu;
const slawOption = smokehouseMenu.items.find(({ mrn }) => mrn === "156388");
const slawCornbread = smokehouseMenu.items.find(({ mrn }) => mrn === "140479");
slawOrder.selections.sides = [slawOption.id, slawCornbread.id];
for (const item of [slawOption, slawCornbread]) {
  slawOrder.items[item.id] = { ...item, item: item.name, itemWasteCost: 2 };
  slawOrder.quantities[item.id] = { friday: 100, monday: 150, wednesday: 50 };
}
const slawRecord = buildOrderRecord({ cafe: "Cricket", weekStart: "2026-12-21", global: slawOrder });
const slawSnapshot = structuredClone(slawRecord);
const slawBoard = buildTabbedPrepBoard([slawRecord], { hub: "Cricket" });
const slawPack = slawBoard.packout.filter(({ mrn }) => mrn === "156388");
assert.equal(slawPack.length, 1);
assert.deepEqual([slawPack[0].friday, slawPack[0].monday, slawPack[0].wednesday, slawPack[0].orderUnit], [3.25, 4.75, 1.75, "gallon"]);
assert.equal(slawBoard.assembly.find(({ mrn }) => mrn === "156388").dependencyIds.length, 6);
assert.ok(slawBoard.production.some(({ mrn }) => mrn === "1253"));
const slawOnlyInputs = new Set(["1185", "53304", "1253", "71089", "7629"]);
assert.ok(slawBoard.packout.every(({ mrn }) => !slawOnlyInputs.has(mrn)));
assert.ok(slawBoard.packout.some(({ mrn }) => mrn === "7493"), "Keep sugar that belongs to the separate cornbread shipment.");
for (const packet of [buildPackoutPacket([slawRecord], slawRecord.weekStart, undefined, { selectedCafe: "Cricket" }), buildReceivingPackoutPacket(slawRecord, slawRecord.weekStart, "Cricket")]) {
  const rows = packet.pages.flatMap(({ stations }) => stations.flatMap(({ lines }) => lines));
  assert.deepEqual(rows.filter(({ mrn }) => mrn === "156388").map(({ quantity }) => quantity).sort((x,y) => x-y), [1.75, 3.25, 4.75]);
  assert.ok(rows.every(({ mrn }) => !slawOnlyInputs.has(mrn)));
  assert.ok(rows.some(({ mrn, finishedDish }) => mrn === "7493" && /cornbread/i.test(finishedDish)));
}
assert.deepEqual(slawRecord, slawSnapshot);

const plantKoftaPrep = prepareGlobalCommissaryComponents([
  { name: "Plant-Based Beef Crumble", quantity: 4, unit: "ounce" },
  { name: "Kofta Sauce", quantity: 2, unit: "fluid ounce" },
], "2026-11-30", "global|amz-cypress|132544.5|1-each");
assert.equal(plantKoftaPrep.some(({ name }) => /plant[- ]?based beef crumble/i.test(name)), false, "Direct-build plant protein stays in-unit.");
assert.ok(plantKoftaPrep.some(({ name }) => /kofta.*sauce/i.test(name)), "The Kofta sauce remains Commissary production.");
assert.ok(plantKoftaPrep.some(({ mrn }) => String(mrn) === "51971"), "Non-protein gyro vegetables must remain Commissary production.");
assert.match(validateBeforeCutoff([{ ...globalRecord, global: { ...globalRecord.global, quantities: { ...globalRecord.global.quantities, [globalOption.id]: { friday: 0.5, monday: 0, wednesday: 0 } } } }]), /whole portions/i);
assert.match(validateBeforeCutoff([{ ...globalRecord, global: { ...globalRecord.global, menu: "AMZ: Taco Total" } }]), /outside the selected menu/i);
const legacyMultiMenu = emptyGlobalOrder("2026-11-16");
const legacyOtherMenuOption = globalCycleForWeek("2026-11-16").menus[1].items.find(({ category }) => category === "entree");
legacyMultiMenu.version = 1;
legacyMultiMenu.quantities[globalOption.id] = { friday: 2, monday: 0, wednesday: 0 };
legacyMultiMenu.quantities[legacyOtherMenuOption.id] = { friday: 0, monday: 3, wednesday: 0 };
legacyMultiMenu.items[globalOption.id] = { ...globalOption, item: globalOption.name, itemWasteCost: 4.25 };
legacyMultiMenu.items[legacyOtherMenuOption.id] = { ...legacyOtherMenuOption, item: legacyOtherMenuOption.name, itemWasteCost: 3.5 };
const legacyMultiMenuRecord = buildOrderRecord({ cafe: "Everest", weekStart: "2026-11-16", quantities: emptyQuantities(), global: legacyMultiMenu, now: new Date("2026-11-10T12:00:00Z") });
const normalizedLegacyMultiMenu = legacyMultiMenuRecord.global;
assert.equal(normalizedLegacyMultiMenu.legacyReviewRequired, true);
assert.equal(normalizedLegacyMultiMenu.quantities[globalOption.id].friday, 2, "Legacy multi-menu quantities must remain intact until an operator chooses the replacement menu.");
assert.equal(normalizedLegacyMultiMenu.quantities[legacyOtherMenuOption.id].monday, 3);
assert.equal(globalOrderLinesForCafe(legacyMultiMenuRecord).length, 2, "Legacy multi-menu quantities must remain available to transfers and packouts.");
assert.ok(globalPrepLinesForCafe(legacyMultiMenuRecord).length > 0, "Legacy multi-menu quantities must remain available to prep.");
assert.ok(orderValue(legacyMultiMenuRecord.quantities, legacyMultiMenuRecord.grill, legacyMultiMenuRecord.deli, legacyMultiMenuRecord.global, legacyMultiMenuRecord.cafe, {}, legacyMultiMenuRecord.weekStart) > 0);
assert.match(validateBeforeCutoff([{ ...globalRecord, global: normalizedLegacyMultiMenu }]), /explicit replacement/i);

const legacyOverCap = emptyGlobalOrder("2026-11-16");
const sameMenuOptions = globalCycleForWeek("2026-11-16").menus[0].items.filter(({ category }) => category === "entree").slice(0, 4);
assert.equal(sameMenuOptions.length, 4, "The fixture requires four entrees to verify legacy slot preservation.");
legacyOverCap.version = 1;
for (const [index, option] of sameMenuOptions.entries()) {
  legacyOverCap.quantities[option.id] = { friday: index + 1, monday: 0, wednesday: 0 };
  legacyOverCap.items[option.id] = { ...option, item: option.name, itemWasteCost: 2 + index };
}
const legacyOverCapRecord = buildOrderRecord({ cafe: "Everest", weekStart: "2026-11-16", quantities: emptyQuantities(), global: legacyOverCap, now: new Date("2026-11-10T12:00:00Z") });
assert.equal(legacyOverCapRecord.global.legacyReviewRequired, true);
assert.equal(globalOrderLinesForCafe(legacyOverCapRecord).length, 4, "A legacy fourth entree must not be silently dropped.");

const convertedSauce = prepDisplayQuantity({ name: "Piri Piri Sauce", finishedDish: "Piri Piri Chicken", orderUnit: "fluid ounce", total: 64, friday: 64, monday: 0, wednesday: 0, cafes: { Nessie: { friday: 64, monday: 0, wednesday: 0 } } });
assert.equal(convertedSauce.orderUnit, "gallon");
assert.equal(convertedSauce.friday, 0.5);
const weightedSauce = prepDisplayQuantity({ name: "Tomato Sauce", orderUnit: "ounce", total: 64, friday: 64, monday: 0, wednesday: 0, cafes: {} });
assert.equal(weightedSauce.orderUnit, "gallon", "Sauce weights must display as production volume.");
assert.equal(weightedSauce.friday, 0.5);
const pico = prepDisplayQuantity({ name: "Pico de Gallo", orderUnit: "ounce", total: 63, friday: 63, monday: 0, wednesday: 0, cafes: {} });
assert.equal(pico.friday, 1, "Pico de gallo must use the approved 7-ounce-per-cup conversion before rounding.");
const grillTablespoons = prepDisplayQuantity({ station: "Grill", name: "Burger Sauce", orderUnit: "tbsp", total: 64, friday: 64, monday: 0, wednesday: 0, cafes: {} });
assert.equal(grillTablespoons.orderUnit, "gallon");
assert.equal(grillTablespoons.total, 0.5);
const slicedTomatoes = prepDisplayQuantity({ station: "Grill", mrn: "56055", name: "Tomatoes, 5x6, Fresh, Sliced", orderUnit: "slice", total: 104, friday: 104, monday: 0, wednesday: 0, cafes: { Dawson: { friday: 104, monday: 0, wednesday: 0 } } });
assert.equal(slicedTomatoes.orderUnit, "gallon");
assert.equal(slicedTomatoes.total, 1);
const slicedRedOnions = prepDisplayQuantity({ station: "Grill", mrn: "166043", name: "Onions, Red, Fresh, Each Slice, 1/4\"", orderUnit: "slice", total: 32, friday: 32, monday: 0, wednesday: 0, cafes: {} });
assert.equal(slicedRedOnions.orderUnit, "gallon");
assert.equal(slicedRedOnions.total, 0.5);
const icebergLeaves = prepDisplayQuantity({ station: "Grill", mrn: "3764", name: "Lettuce, Iceberg, Individual Leaf, Fresh", orderUnit: "each", total: 40, friday: 40, monday: 0, wednesday: 0, cafes: {} });
assert.equal(icebergLeaves.orderUnit, "gallon");
assert.equal(icebergLeaves.total, 1);
const pickleSlices = prepDisplayQuantity({ station: "Grill", mrn: "225846", name: "Pickles, Dill Chips, Kosher", orderUnit: "each", total: 75, friday: 75, monday: 0, wednesday: 0, cafes: {} });
assert.equal(pickleSlices.orderUnit, "gallon");
assert.equal(pickleSlices.total, 0.5);
const kilograms = prepDisplayQuantity({ name: "Tomatoes", orderUnit: "kg", total: 2, friday: 2, monday: 0, wednesday: 0, cafes: {} });
assert.equal(kilograms.orderUnit, "pound");
assert.equal(kilograms.total, 4.4092);
const deliProteinOunces = prepDisplayQuantity({ station: "Deli", name: "Turkey, Breast, Deli, Smoked", orderUnit: "ounce", total: 145.92, friday: 145.92, monday: 0, wednesday: 0, cafes: { Nessie: { friday: 145.92, monday: 0, wednesday: 0 } } });
assert.equal(deliProteinOunces.orderUnit, "pound");
assert.equal(deliProteinOunces.total, 9.12);
assert.equal(deliProteinOunces.cafes.Nessie.friday, 9.12);
const deliVegetableOunces = prepDisplayQuantity({ station: "Deli", name: "Cucumbers, Fresh, Sliced", orderUnit: "ounce", total: 145.92, friday: 145.92, monday: 0, wednesday: 0, cafes: {} });
assert.equal(deliVegetableOunces.orderUnit, "ounce", "Only Deli protein ounces should convert to pounds.");
const quarterGallonCelery = prepDisplayQuantity({ station: "Deli", name: "Celery, Fresh, Minced", orderUnit: "ounce", total: 37.59, friday: 37.59, monday: 0, wednesday: 0, cafes: {} }, { quarterGallonProduction: true });
assert.equal(quarterGallonCelery.orderUnit, "gallon", "Tabbed production vegetables must display in gallons.");
assert.equal(quarterGallonCelery.friday, 0.75, "Tabbed production vegetables must round up to the next quarter gallon.");
const quarterGallonCilantro = prepDisplayQuantity({ station: "Deli", name: "Cilantro, Fresh, Chopped", orderUnit: "ounce", total: 16.67, friday: 16.67, monday: 0, wednesday: 0, cafes: {} }, { quarterGallonProduction: true });
assert.equal(quarterGallonCilantro.friday, 0.5);
const quarterGallonEggplant = prepDisplayQuantity({ station: "Global", name: "Eggplant, Fresh, Sliced", orderUnit: "ounce", total: 12, friday: 12, monday: 0, wednesday: 0, cafes: {} }, { quarterGallonProduction: true });
assert.equal(quarterGallonEggplant.friday, 0.25);
const quarterGallonSaladProtein = prepDisplayQuantity({ station: "Salad Bar", name: "Ham, Diced", orderUnit: "ounce", total: 16, friday: 16, monday: 0, wednesday: 0, cafes: {} }, { quarterGallonProduction: true });
assert.equal(quarterGallonSaladProtein.orderUnit, "gallon", "Salad Bar proteins remain volume production.");
assert.equal(quarterGallonSaladProtein.friday, 0.25);
const deliMeatException = prepDisplayQuantity({ station: "Deli", name: "Shrimp, Cooked", orderUnit: "ounce", total: 32, friday: 32, monday: 0, wednesday: 0, cafes: {} }, { quarterGallonProduction: true });
assert.equal(deliMeatException.orderUnit, "pound", "Non-Salad-Bar meat and seafood remain weight based.");
assert.equal(roundedProductionEquivalentQuantity({ name: "Celery Test", weekStart: "2026-11-30", friday: 1, monday: 0, wednesday: 0, total: 1 }, { name: "Celery, Fresh, Minced", quantity: 1, unit: "ounce", type: "ingredient" }, "Deli", "2026-11-30"), 16, "Recipe-native transfer cost must scale to the rounded quarter-gallon production yield.");
const avocadoScoops = prepDisplayQuantity({ name: "Avocado Mash", orderUnit: "#16 scoop", total: 64, friday: 64, monday: 0, wednesday: 0, cafes: {} });
assert.equal(avocadoScoops.orderUnit, "gallon");
assert.equal(avocadoScoops.total, 1);
const grillHandScoopedAvocado = prepDisplayQuantity({ station: "Grill", mrn: "179508", name: "Avocado, Hand Scooped, Wholly Avocado, Fresh", orderUnit: "scoop #16", total: 70, friday: 70, monday: 0, wednesday: 0, cafes: {} });
assert.equal(grillHandScoopedAvocado.orderUnit, "gallon");
assert.equal(grillHandScoopedAvocado.total, 1.5, "Seventy #16 avocado scoops must display as a rounded production volume.");
const grillPickledRedOnions = prepDisplayQuantity({ station: "Grill", mrn: "77960.2", name: "EUR: Pickled Red Onions", orderUnit: "ounce", total: 86, friday: 86, monday: 0, wednesday: 0, cafes: {} });
assert.equal(grillPickledRedOnions.orderUnit, "gallon");
const onionGrillRecord = (cafe, burgerCount) => {
  const weekStart = "2026-12-28";
  const grill = emptyGrillOrder(weekStart);
  grill.core.items["83088.1"] = { mrn: "83088.1", item: "Santa Fe Black Bean Burger", portion: "1 sandwich", itemWasteCost: 3.11 };
  grill.core.quantities["83088.1"] = { friday: burgerCount, monday: 0, wednesday: 0 };
  return buildOrderRecord({ cafe, weekStart, quantities: emptyQuantities(), grill });
};
const onionRecords = [onionGrillRecord("Nessie", 8), onionGrillRecord("Cricket", 4)];
const onionOrderSnapshot = structuredClone(onionRecords);
const onionTransfersBefore = onionRecords.map((record) => grillTransferLinesForCafe(record));
const onionBoard = buildTabbedPrepBoard(onionRecords, { hub: "Cricket" });
const onionPhase = (phase) => onionBoard[phase].filter(({ mrn, station }) => mrn === "77960.2" && station === "Grill");
assert.equal(onionPhase("production").length, 1);
assert.equal(onionPhase("assembly").length, 0);
const [onionProduction] = onionPhase("production");
assert.equal(onionProduction.orderUnit, "gallon");
assert.equal(onionProduction.total, 0.5, "Use existing 1/4 gallon per cafe, not pooled ounces.");
const onionShipments = onionPhase("packout");
assert.deepEqual(onionShipments.map(({ cafe, total, orderUnit }) => [cafe, total, orderUnit]), [["Cricket", 0.25, "gallon"], ["Nessie", 0.25, "gallon"]]);
assert.ok(onionShipments.every(({ dependencyIds }) => dependencyIds.length === 1 && dependencyIds[0] === onionProduction.id));
assert.ok(onionBoard.assembly.every(({ station }) => station !== "Grill"));
assert.deepEqual(onionRecords, onionOrderSnapshot);
assert.deepEqual(onionRecords.map((record) => grillTransferLinesForCafe(record)), onionTransfersBefore);
assert.equal(grillPickledRedOnions.total, 1.5, "Grill pickled red onion ounces must display as rounded gallons.");
const grillPickledJalapenos = prepDisplayQuantity({ station: "Grill", mrn: "81315", name: "EURNA: Pickled Jalapenos", orderUnit: "ounce", total: 16, friday: 16, monday: 0, wednesday: 0, cafes: {} });
assert.equal(grillPickledJalapenos.total, 0.5);
const grillRoastedJalapenos = prepDisplayQuantity({ station: "Grill", mrn: "19294.11", name: "EURNA: Roasted Jalapeno Peppers", orderUnit: "ounce", total: 16, friday: 16, monday: 0, wednesday: 0, cafes: {} });
assert.equal(grillRoastedJalapenos.total, 0.5);
const grillPrepVolumeMrns = new Set(["78123.7", "62183.1", "77960.2", "81315", "19294.11", "76326", "1247", "53124", "4123", "4253", "8065", "77960.1", "55272", "7462"]);
const grillPrepVolumeRows = Object.values(GRILL_LTO_PROGRAM.itemPrepComponents).flat().filter(({ mrn }) => grillPrepVolumeMrns.has(String(mrn)));
assert.equal(new Set(grillPrepVolumeRows.map(({ mrn }) => String(mrn))).size, grillPrepVolumeMrns.size, "Every approved Grill Core/LTO volume MRN must remain present in the source catalog.");
assert.ok(grillPrepVolumeRows.every((component) => prepDisplayQuantity({ station: "Grill", ...component, orderUnit: component.unit, total: component.quantity, friday: component.quantity, monday: 0, wednesday: 0, cafes: {} }).orderUnit === "gallon"), "Every approved Grill Core/LTO vegetable mise row must display as rounded volume.");
assert.equal(roundedProductionEquivalentQuantity({ name: "Santa Fe Black Bean Burger", friday: 70, monday: 0, wednesday: 0, total: 70 }, { mrn: "179508", name: "Avocado, Hand Scooped, Wholly Avocado, Fresh", quantity: 2, unit: "scoop #16" }, "Grill"), 70, "Prep-only avocado display conversion must not change transfer portions.");
assert.equal(roundedProductionEquivalentQuantity({ name: "Santa Fe Black Bean Burger", friday: 43, monday: 0, wednesday: 0, total: 43 }, { mrn: "77960.2", name: "EUR: Pickled Red Onions", quantity: 2, unit: "ounce" }, "Grill"), 43, "Prep-only vegetable display conversion must not change transfer portions.");
const globalVolumeCases = [
  ["96597", "Onions, White, Fresh, Diced, Medium", "pound", 4],
  ["143669.1", "Chiang Mai: Crispy Fried Soba Noodles", "ounce", 0.5],
  ["78541", "Pickled Cucumbers", "ounce", 0.5],
  ["165741.26", "Vegetable Kurma (With Cashews)", "ounce", 0.5],
  ["15323", "Oil, Olive, Extra Virgin", "ounce", 0.5],
  ["83591", "Classic Coleslaw", "ounce", 0.5],
];
for (const [mrn, name, orderUnit, expectedGallons] of globalVolumeCases) {
  const display = prepDisplayQuantity({ station: "Global", mrn, name, orderUnit, total: 16, friday: 16, monday: 0, wednesday: 0, cafes: {} });
  assert.equal(display.orderUnit, "gallon", `${name} must display as Prep List volume.`);
  assert.equal(display.total, expectedGallons, `${name} must use its approved density and half-gallon rounding.`);
}
const approvedBlankMrnVegetable = prepDisplayQuantity({ station: "Global", mrn: "", name: "Cabbage, Red, Fresh, Shredded", orderUnit: "ounce", total: 8, friday: 8, monday: 0, wednesday: 0, cafes: {} });
assert.equal(approvedBlankMrnVegetable.orderUnit, "gallon");
assert.equal(approvedBlankMrnVegetable.total, 0.5);
const cutWhiteOnionsByEach = prepDisplayQuantity({ station: "Global", mrn: "96597", name: "Onions, White, Fresh, Diced, Medium", orderUnit: "each", total: 8, friday: 8, monday: 0, wednesday: 0, cafes: {} });
assert.equal(cutWhiteOnionsByEach.orderUnit, "gallon");
assert.equal(cutWhiteOnionsByEach.total, 1);
const cutFresnoPeppersByEach = prepDisplayQuantity({ station: "Global", mrn: "53211", name: "Peppers, Chili, Fresno, Red, Fresh, Sliced, Thin", orderUnit: "each", total: 8, friday: 8, monday: 0, wednesday: 0, cafes: {} });
assert.equal(cutFresnoPeppersByEach.orderUnit, "gallon");
assert.equal(cutFresnoPeppersByEach.total, 0.5);
const globalSpinachBags = prepDisplayQuantity({ station: "Global", mrn: "8061", name: "Spinach, Baby, Fresh", orderUnit: "ounce", total: 41, friday: 41, monday: 0, wednesday: 0, cafes: {} });
assert.equal(globalSpinachBags.orderUnit, "2.5-pound bag");
assert.equal(globalSpinachBags.total, 2);
assert.equal(globalSpinachBags.packageTrueCostEach, 6);
assert.equal(prepDisplayQuantity(globalSpinachBags).total, 2, "Package-rounded rows must be idempotent across workbook and tablet projections.");
const globalKaleBags = prepDisplayQuantity({ station: "Global", mrn: "95860", name: "Kale, Lacinato (Dinosaur), Fresh", orderUnit: "pound", total: 5, friday: 5, monday: 0, wednesday: 0, cafes: {} });
assert.equal(globalKaleBags.orderUnit, "2.5-pound bag");
assert.equal(globalKaleBags.total, 2);
for (const [mrn, name] of [["84052", "Murga Tikka"], ["49473", "Peppers, Chili, Arbol Pods, D'Allesandro"], ["76662", "Peppers, Chili, Bird's Eye, Dried"]]) {
  assert.equal(prepDisplayQuantity({ station: "Global", mrn, name, orderUnit: "ounce", total: 16, friday: 16, monday: 0, wednesday: 0, cafes: {} }).orderUnit, "ounce", `${name} must remain weight-based for in-hub production.`);
}
assert.equal(roundedProductionEquivalentQuantity({ name: "Beef Barbacoa", friday: 12, monday: 0, wednesday: 0, total: 12 }, { mrn: "96597", name: "Onions, White, Fresh, Diced, Medium", quantity: 1, unit: "pound" }, "Global"), 12, "Global Prep List volume display must not alter transfer portions.");
assert.equal(GLOBAL_PREP_DISPLAY_POLICY.scope, "prep-list-and-tabbed-production-board");
assert.equal(GLOBAL_PREP_DISPLAY_POLICY.transferAndGlQuantities, "recipe-native-units-rounded-to-production-yield-from-2026-11-30");
const cafeRoundedSauce = prepDisplayQuantity({ name: "Sriracha Mayo", orderUnit: "cup", total: 2, friday: 2, monday: 0, wednesday: 0, cafes: { Nessie: { friday: 1, monday: 0, wednesday: 0 }, Dawson: { friday: 1, monday: 0, wednesday: 0 } } });
assert.equal(cafeRoundedSauce.friday, 1, "Each cafe allocation must round to a shippable half gallon before hub rollup.");
assert.deepEqual(Object.values(cafeRoundedSauce.cafes).map(({ friday }) => friday), [0.5, 0.5]);
assert.equal(roundedProductionEquivalentQuantity({ name: "Test Sauce", friday: 4, monday: 0, wednesday: 0, total: 4 }, { name: "Test Sauce", quantity: 2, unit: "fluid ounce" }, "Global"), 32, "Transfer equivalent portions must pay for the rounded production yield.");
assert.equal(GLOBAL_UNIT_PREPARATION_NOTES["AMZ: Balti"], "Rice and naan purchased and prepared in unit.");
assert.equal(GLOBAL_UNIT_PREPARATION_NOTES["AMZ: Lotus"], "Rice purchased and prepared in unit.");

assert.equal(dailyGlobalCycleForWeek("2026-11-30", "Gemini").week, 1);
assert.equal(dailyGlobalCycleForWeek("2026-12-07", "Gemini").week, 2);
assert.equal(dailyGlobalCycleForWeek("2026-12-14", "Gemini").week, 1);
for (const cafe of ["Gemini", "Odyssey", "Eclipse"]) {
  const weekOne = dailyGlobalCycleForWeek("2026-11-30", cafe);
  const weekTwo = dailyGlobalCycleForWeek("2026-12-07", cafe);
  assert.deepEqual(weekOne.days.map(({ menu }) => menu), ["AMZ: House of Teriyaki", "AMZ: Taco Total", "AMZ: Smokehouse BBQ", "AMZ: Cypress", "AMZ: Roam BBQ"]);
  assert.deepEqual(weekTwo.days.map(({ menu }) => menu), ["AMZ: House of Teriyaki", "AMZ: Taco Total", "AMZ: Smokehouse BBQ", "AMZ: Cypress", "AMZ: Roam BBQ"]);
  assert.deepEqual(weekOne.days.map(({ label }) => label), ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], `${cafe} must be weekday-only.`);
  assert.equal(weekOne.days[3].animal.mrn, "132544.3", "Cypress Week 1 must use Lamb Mushroom Kofta Gyro.");
  assert.equal(weekTwo.days[2].animal.mrn, "44966", "Smokehouse Week 2 must use the authoritative Baby Back Ribs MRN.");
}
const sonicSelectableCycle = dailyGlobalCycleForWeek("2026-12-07", "Sonic");
assert.equal(sonicSelectableCycle.days[0].pairKey, sonicSelectableCycle.days[1].pairKey, "The 2-2-2 calendar must bind each two-day menu pair.");
assert.deepEqual(sonicSelectableCycle.days.map(({ label }) => label), ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "Sonic must be weekday-only.");
assert.ok(sonicSelectableCycle.days[0].proteinOptions.length > 2 && sonicSelectableCycle.days[0].componentOptions.some(({ type }) => type === "side"), "Regular Global sites must receive menu-wide protein and side choices.");
const sonicBlocks = dailyGlobalBuilderBlocksForWeek("2026-12-07", "Sonic");
assert.equal(sonicBlocks.length, 3, "A weekday service week must render two full menu blocks plus the Friday continuation block.");
assert.equal(sonicSelectableCycle.days.at(-1).menu, dailyGlobalCycleForWeek("2026-12-14", "Sonic").days[0].menu, "A Friday-started two-day menu must continue on the following Monday.");
for (const cafe of ["Sonic", "Blueshift", "Grace", "Bingo", "Astra", "Everest"]) {
  assert.equal(dailyGlobalCycleForWeek("2026-12-07", cafe).days.length, 5, `${cafe} must not expose weekend Global service.`);
}
const sonicOrder = emptyDailyGlobalOrder("2026-12-07", "Sonic");
const sonicFirstBlock = sonicBlocks[0];
const sonicFirstDay = sonicFirstBlock.days[0];
const sonicBuild = sonicOrder.builds[sonicFirstBlock.key];
const sonicEntrees = sonicFirstDay.proteinOptions.slice(0, 3);
const sonicSides = sonicFirstDay.componentOptions.filter(({ type }) => type === "side").slice(0, 4);
const sonicSauces = sonicFirstDay.componentOptions.filter(({ type }) => type !== "side").slice(0, 2);
sonicBuild.selections = { entrees: sonicEntrees.map(({ id }) => id), sides: sonicSides.map(({ id }) => id), sauces: sonicSauces.map(({ id }) => id) };
[...sonicEntrees.map((option) => ({ ...option, category: "entrees" })), ...sonicSides.map((option) => ({ ...option, category: "sides" })), ...sonicSauces.map((option) => ({ ...option, category: "sauces" }))].forEach((option, index) => {
  sonicBuild.items[option.id] = { id: option.id, menu: sonicFirstBlock.menu, mrn: option.mrn, item: option.name, portion: option.portion, category: option.category, itemWasteCost: 1 + index / 10 };
  sonicBuild.quantities[option.id] = Object.fromEntries(sonicFirstBlock.days.map(({ key }, dayIndex) => [key, index + dayIndex + 1]));
});
const sonicRecord = buildOrderRecord({ cafe: "Sonic", weekStart: "2026-12-07", dailyGlobal: sonicOrder, now: new Date("2026-12-01T12:00:00Z") });
assert.equal(validateBeforeCutoff([sonicRecord]), "", "The server must accept Cricket-style 3/4/2 selections inside each two-day menu block.");
assert.equal(dailyGlobalOrderLinesForCafe(sonicRecord).length, 18, "Every selected item must retain a separate quantity for both service days.");
assert.ok(dailyGlobalPrepLinesForCafe(sonicRecord).length > 0, "Selected two-day Global items must expand into commissary prep components.");
assert.ok(dailyGlobalTransferLinesForCafe(sonicRecord).length > 0, "Selected two-day Global items must expand into recipe-native transfer components.");
assert.equal(dailyGlobalTransferLinesForCafe(sonicRecord).some(({ mrn }) => sonicEntrees.some((entree) => entree.mrn === mrn)), false, "Two-day Global transfers must not bill the receiving unit for its selected raw-protein entree itself.");
const legacySonic = emptyDailyGlobalOrder("2026-12-07", "Sonic");
delete legacySonic.builds;
legacySonic.version = 3;
legacySonic.quantities.monday.lunch.animal = 7;
legacySonic.items["monday|animal"] = { id: "monday|animal", menu: sonicFirstDay.menu, mrn: legacySonic.proteinSelections.monday.animal && sonicFirstDay.proteinOptions.find(({ id }) => id === legacySonic.proteinSelections.monday.animal)?.mrn, item: "Legacy protein", portion: sonicFirstDay.proteinOptions.find(({ id }) => id === legacySonic.proteinSelections.monday.animal)?.portion, proteinType: "animal", itemWasteCost: 2.5 };
const migratedSonic = normalizeDailyGlobalOrder(legacySonic, "2026-12-07", "Sonic");
assert.equal(migratedSonic.builds[sonicFirstBlock.key].quantities[legacySonic.proteinSelections.monday.animal].monday, 7, "Legacy Sonic quantities must migrate into the matching two-day builder slot without loss.");
const everestDailyCycle = dailyGlobalCycleForWeek("2026-12-07", "Everest");
const everestPortoDay = everestDailyCycle.days.find(({ menu }) => menu === "AMZ: Porto");
assert.deepEqual(everestPortoDay.proteinOptions.map(({ mrn }) => mrn).sort(), ["121022.2", "121023", "121025", "121026"], "Everest Porto must show only the four menu proteins.");
assert.deepEqual(everestPortoDay.componentOptions.map(({ mrn }) => mrn), ["5354.11", "17425.2"], "Everest must use the prescribed Hot Toppers side pair.");
const everestDailyOrder = emptyDailyGlobalOrder("2026-12-07", "Everest");
const portoChickenOption = everestPortoDay.proteinOptions.find(({ mrn }) => mrn === "121026");
const portoTofuOption = everestPortoDay.proteinOptions.find(({ mrn }) => mrn === "121022.2");
everestDailyOrder.proteinSelections[everestPortoDay.key] = { animal: portoChickenOption.id, vegetarian: portoTofuOption.id };
everestDailyOrder.items[`${everestPortoDay.key}|animal`] = { id: `${everestPortoDay.key}|animal`, menu: everestPortoDay.menu, mrn: portoChickenOption.mrn, item: portoChickenOption.name, portion: portoChickenOption.portion, proteinType: "animal", itemWasteCost: 2.25 };
everestDailyOrder.items[`${everestPortoDay.key}|vegetarian`] = { id: `${everestPortoDay.key}|vegetarian`, menu: everestPortoDay.menu, mrn: portoTofuOption.mrn, item: portoTofuOption.name, portion: portoTofuOption.portion, proteinType: "vegetarian", itemWasteCost: 1.5 };
const everestRootSide = everestPortoDay.componentOptions.find(({ mrn }) => mrn === "17425.2");
everestDailyOrder.componentSelections[everestPortoDay.key] = [everestRootSide.id];
everestDailyOrder.componentQuantities[everestPortoDay.key][everestRootSide.id] = 3;
everestDailyOrder.componentItems[`${everestPortoDay.key}|${everestRootSide.id}`] = { id: everestRootSide.id, menu: everestPortoDay.menu, mrn: everestRootSide.mrn, item: everestRootSide.name, portion: everestRootSide.portion, category: "side", itemWasteCost: everestRootSide.itemWasteCost };
everestDailyOrder.quantities[everestPortoDay.key].lunch.animal = 5;
const everestDailyRecord = buildOrderRecord({ cafe: "Everest", weekStart: "2026-12-07", dailyGlobal: everestDailyOrder, now: new Date("2026-12-01T12:00:00Z") });
assert.equal(validateBeforeCutoff([everestDailyRecord]), "");
assert.ok(dailyGlobalTransferLinesForCafe(everestDailyRecord).some(({ mrn, quantity }) => mrn === "17425.2" && quantity === 3), "Everest prescribed sides must reach transfer output at their independent ordered quantity.");
assert.ok(dailyGlobalOrderLinesForCafe(everestDailyRecord).some(({ mrn, total }) => mrn === "17425.2" && total === 3), "Everest prescribed sides must remain independent from protein plate counts.");
assert.equal(dailyGlobalTransferLinesForCafe(everestDailyRecord).some(({ mrn }) => mrn === "121026"), false, "Everest transfers must expand Porto through recipe-native commissary components instead of charging the unit-purchased chicken protein.");
assert.ok(dailyGlobalPrepLinesForCafe(everestDailyRecord).some(({ mrn }) => mrn === "120715"), "Everest Porto must route its Piri Piri marinade into Blueshift prep.");
assert.ok(rolledUpPrepItems([everestDailyRecord], { hub: "Blueshift" }).some(({ station }) => station === "Daily Global"), "Everest Global must route only to Blueshift prep.");
const dailyGlobal = emptyDailyGlobalOrder("2026-11-30", "Gemini");
dailyGlobal.quantities.monday.lunch.animal = 4;
dailyGlobal.quantities.monday.dinner.animal = 2;
dailyGlobal.quantities.wednesday.lunch.vegetarian = 3;
const dailyCycle = dailyGlobalCycleForWeek("2026-11-30", "Gemini");
dailyGlobal.items = Object.fromEntries(dailyCycle.days.flatMap((dayDefinition) => ["animal", "vegetarian"].map((proteinType) => {
  const option = dayDefinition[proteinType];
  return [`${dayDefinition.key}|${proteinType}`, { id: `${dayDefinition.key}|${proteinType}`, menu: dayDefinition.menu, mrn: option.mrn, item: option.name, portion: option.portion, proteinType, itemWasteCost: proteinType === "animal" ? 3.25 : 2.75 }];
})));
const dailyGlobalRecord = buildOrderRecord({ cafe: "Gemini", weekStart: "2026-11-30", dailyGlobal, now: new Date("2026-11-24T12:00:00Z") });
assert.equal(dailyGlobalOrderLinesForCafe(dailyGlobalRecord).length, 3);
assert.ok(dailyGlobalPrepLinesForCafe(dailyGlobalRecord).some(({ name, delivery }) => name === "Scallion garnish" && delivery === "friday"));
assert.ok(dailyGlobalPrepLinesForCafe(dailyGlobalRecord).some(({ mrn, delivery }) => mrn === "1185" && delivery === "tuesday"), "Wednesday Smokehouse coleslaw ingredients must arrive Tuesday.");
assert.ok(dailyGlobalPrepLinesForCafe(dailyGlobalRecord).some(({ name }) => /jasmine\s+rice|rice,\s*jasmine/i.test(name)), "LEO sites receive complete hot food, including rice.");
assert.ok(dailyGlobalTransferLinesForCafe(dailyGlobalRecord).some(({ mrn, name }) => mrn === "7203" && /teriyaki sauce/i.test(name)), "Prescribed LEO Teriyaki plates must transfer the fully expanded sauce recipe.");
assert.ok(dailyGlobalTransferLinesForCafe(dailyGlobalRecord).some(({ name }) => /chicken/i.test(name)), "LEO transfers must include the commissary-produced protein.");
assert.equal(validateBeforeCutoff([dailyGlobalRecord]), "");
assert.ok(rolledUpPrepItems([dailyGlobalRecord], { hub: "Blueshift" }).some(({ station }) => station === "Daily Global"));
assert.equal(rolledUpPrepItems([dailyGlobalRecord], { hub: "Sonic" }).some(({ station }) => station === "Daily Global"), false);

let effectiveLeoRecord;
for (const cafe of ["Gemini", "Eclipse", "Odyssey"]) {
  const order = emptyDailyGlobalOrder(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, cafe);
  const day = dailyGlobalCycleForWeek(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, cafe).days[0];
  order.quantities[day.key].lunch.animal = 2;
  order.items[day.key + "|animal"] = { id: day.key + "|animal", menu: day.menu, mrn: day.animal.mrn, item: day.animal.name, portion: day.animal.portion, proteinType: "animal", itemWasteCost: 3.25 };
  const record = buildOrderRecord({ cafe, weekStart: FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, dailyGlobal: order, now: new Date("2026-12-08T12:00:00Z") });
  if (cafe === "Gemini") effectiveLeoRecord = record;
  const snapshot = JSON.stringify(record);
  const lines = dailyGlobalTransferLinesForCafe(record);
  if (cafe === "Odyssey") {
    assert.equal(lines.length, 1, "Odyssey is outside this Gemini/Eclipse correction.");
    assert.ok(lines.some(({ mrn, quantity, itemWasteCost }) => String(mrn) === String(day.animal.mrn) && quantity === 2 && itemWasteCost === 3.25));
  } else {
    assert.ok(lines.some(({ mrn, quantity, itemWasteCost }) => String(mrn) === "1744" && quantity > 0 && itemWasteCost > 0), cafe + " must transfer the costed chicken protein.");
    assert.ok(lines.some(({ name }) => /jasmine.*rice|rice.*jasmine/i.test(name)), cafe + " must keep the rice in its whole-plate transfer.");
    assert.ok(lines.some(({ mrn }) => String(mrn) === "7203"), cafe + " must keep teriyaki sauce.");
    assert.ok(!lines.some(({ mrn }) => String(mrn) === String(day.animal.mrn)), "Do not add a duplicate finished entrée charge.");
  }
  assert.equal(JSON.stringify(record), snapshot, "Transfers must not modify saved orders.");
}

const bibimbowlSourceId = "daily-bibimbowl|145714.1|1-bowl";
const bibimbowlPrep = prepareGlobalCommissaryComponents([], "2026-12-07", bibimbowlSourceId);
const bibimbowlTransfer = prepareGlobalTransferComponents([], "2026-12-07", bibimbowlSourceId);
for (const mrn of ["177813", "86904", "86907", "85525", "86906", "86471", "182611", "4241", "142259", "86977", "147394"]) {
  assert.ok(bibimbowlPrep.some((row) => String(row.mrn) === mrn), `Bibimbowl prep must include reviewed MRN ${mrn}.`);
  assert.ok(bibimbowlTransfer.some((row) => String(row.mrn) === mrn && Number(row.costPerPortion) > 0), `Bibimbowl transfer must include costed MRN ${mrn}.`);
}
assert.equal(bibimbowlPrep.some(({ name }) => /jasmine rice|chicken|pork|beef|shrimp|tofu/i.test(name)), false, "Bibimbowl prep must omit in-unit rice and proteins.");
assert.ok(bibimbowlPrep.every(({ carryThroughPhases }) => carryThroughPhases), "Bibimbowl commissary outputs must retain their production and shipment allocations.");

const matarSourceId = "global|amz-balti|212486.12|1-serving-s";
const matarPrep = prepareGlobalCommissaryComponents([], "2026-12-07", matarSourceId);
const matarTransfer = prepareGlobalTransferComponents([], "2026-12-07", matarSourceId);
assert.ok(matarPrep.some(({ name, quantity, unit, carryThroughPhases }) => name === "Matar Paneer Sauce" && quantity === 8 && unit === "fluid ounce" && carryThroughPhases));
assert.ok(matarPrep.some(({ mrn, quantity, carryThroughPhases }) => mrn === "4877" && quantity === 1.333333 && carryThroughPhases));
assert.equal(Number(matarTransfer.filter(({ name, mrn }) => name === "Matar Paneer Sauce" || mrn === "4877").reduce((sum, row) => sum + Number(row.costPerPortion), 0).toFixed(4)), 1.5442, "Matar Paneer must preserve its reviewed sauce and frozen-peas cost without depending on paneer pricing.");
assert.equal(matarTransfer.find(({ name }) => name === "Matar Paneer Sauce")?.costComponents?.some(({ mrn }) => mrn === "129718"), false, "Matar Paneer sauce costing must exclude the receiving-unit paneer identity.");

const lotusItems = GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items }) => items)).filter(({ menu }) => menu === "AMZ: Lotus");
for (const item of lotusItems.filter(({ category }) => category === "entree")) {
  const prep = prepareGlobalCommissaryComponents(GLOBAL_ORDERING_PROGRAM.itemPrepComponents[item.id] || [], "2026-12-07", item.id);
  const transfer = prepareGlobalTransferComponents(GLOBAL_ORDERING_PROGRAM.itemTransferComponents[item.id] || [], "2026-12-07", item.id);
  assert.ok(prep.length > 0 && transfer.length > 0, `${item.name} must expose commissary components and transfer costing.`);
  assert.equal(prep.some(({ name }) => /\b(?:chicken|beef|pork|shrimp|tofu)\b/i.test(name) && !/\b(?:sauce|marinade|seasoning|base|glaze)\b/i.test(name)), false, `${item.name} must omit unit-purchased protein while retaining named sauces and marinades.`);
  assert.ok(prep.every(({ carryThroughPhases }) => carryThroughPhases), `${item.name} components must carry through all prep-board phases.`);
}
const lotusFriedRice = lotusItems.find(({ mrn }) => String(mrn) === "165520.13");
const lotusFriedRicePrep = prepareGlobalCommissaryComponents(GLOBAL_ORDERING_PROGRAM.itemPrepComponents[lotusFriedRice.id] || [], "2026-12-07", lotusFriedRice.id);
assert.ok(lotusFriedRicePrep.length >= 3, "Lotus fried rice must expose its Commissary mix-ins.");
assert.equal(lotusFriedRicePrep.some(({ mrn, name }) => String(mrn) === "7119" || /^water\b/i.test(name)), false, "Lotus fried rice must exclude rice and water from Commissary production.");

for (const item of GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items }) => items)).filter(({ menu, category }) => menu === "AMZ: House of Teriyaki" && category === "entree")) {
  const prep = prepareGlobalCommissaryComponents(GLOBAL_ORDERING_PROGRAM.itemPrepComponents[item.id] || [], "2026-12-07", item.id);
  assert.ok(prep.some(({ name, carryThroughPhases }) => /teriyaki sauce/i.test(name) && carryThroughPhases), `${item.name} must generate Teriyaki sauce through every phase.`);
  assert.equal(prep.some(({ name }) => /\b(?:chicken|beef|pork|tofu)\b/i.test(name)), false, `${item.name} must omit unit-purchased protein.`);
}
assert.equal(prepareGlobalCommissaryComponents([], "2026-12-07", "global|amz-house-of-teriyaki|83244.7|6-oz-portion").find(({ mrn }) => mrn === "83233")?.quantity, 2, "Chicken Teriyaki must retain both one-ounce sauce calls.");

const roxanneQuantities = emptyQuantities("2026-12-07", "Roxanne Coffee");
assert.deepEqual(Object.keys(roxanneQuantities).map((id) => COMMISSARY_ORDER_ITEMS.find((row) => row.id === id)?.mrn).sort(), ["167505", "63167.8"], "Roxanne Salad Bar must show only cooked tofu and grilled chicken.");
const roxanneChickenId = COMMISSARY_ORDER_ITEMS.find(({ mrn }) => mrn === "63167.8").id;
roxanneQuantities[roxanneChickenId].friday = 2;
const roxanneInputSnapshot = structuredClone(roxanneQuantities);
const roxanneSaladRecord = buildOrderRecord({ cafe: "Roxanne Coffee", weekStart: "2026-12-07", quantities: roxanneQuantities, now: new Date("2026-12-01T12:00:00Z") });
assert.deepEqual(roxanneQuantities, roxanneInputSnapshot, "Projection must not rewrite standing Roxanne order quantities.");
assert.equal(commissaryHubFor("Roxanne Coffee", COMMISSARY_STATIONS.SALAD_BAR), "Cricket");
assert.ok(rolledUpPrepItems([roxanneSaladRecord], { hub: "Cricket" }).some(({ mrn }) => mrn === "63167.8"), "Roxanne Salad Bar orders must reach Cricket Salad prep.");
const dailyPacket = buildPackoutPacket([dailyGlobalRecord], "2026-11-30", DEFAULT_COMMISSARY_METADATA, { selectedCafe: "Blueshift" });
const dailyLines = dailyPacket.pages.flatMap(({ stations }) => stations.flatMap(({ lines }) => lines)).filter(({ meal }) => meal);
assert.ok(dailyLines.some(({ meal }) => meal === "lunch") && dailyLines.some(({ meal }) => meal === "dinner"), "Packout must retain separate pastel meal rows.");
assert.ok(dailyPacket.pages.some(({ deliveryKey }) => deliveryKey === "tuesday"), "Wednesday service must create a Tuesday packout page.");

const packet = buildPackoutPacket([globalRecord], "2026-11-16");
assert.equal(packet.pages.length, 3);
assert.ok(packet.pages.every((page) => page.cafe === "Everest" && page.stations.every(({ station }) => ["Global"].includes(station))));
const packetBytes = buildPackoutPdfBytes(packet);
assert.equal(new TextDecoder().decode(packetBytes.slice(0, 8)), "%PDF-1.4");
assert.ok(packetBytes.length > 3000);
const exactCafePacket = buildPackoutPacket([globalRecord], "2026-11-16", DEFAULT_COMMISSARY_METADATA, { selectedCafe: "Everest" });
assert.ok(exactCafePacket.pages.every((page) => page.cafe === "Everest"));
const sonicHubPacket = buildPackoutPacket([globalRecord], "2026-11-16", DEFAULT_COMMISSARY_METADATA, { selectedCafe: "Sonic" });
assert.equal(sonicHubPacket.pages.length, 3, "Sonic hub packout must include routed Everest Global work.");
const cricketHubPacket = buildPackoutPacket([globalRecord], "2026-11-16", DEFAULT_COMMISSARY_METADATA, { selectedCafe: "Cricket" });
assert.equal(cricketHubPacket.pages.length, 0, "Cricket hub packout must not include Everest Global work.");
const packetRecord = { ...buildPackoutPacketRecord({ weekStart: "2026-11-16", records: [globalRecord], packet, metadataVersion: OPERATIONAL_METADATA_VERSION, now: new Date("2026-11-12T01:00:00Z") }), packet };
assert.equal(commissaryWriteValidation([packetRecord], { tool: "commissaryOrders" }), "");
assert.match(commissaryWriteValidation([{ ...packetRecord, packet: { ...packet, pages: [{ ...packet.pages[0], cafe: "Unknown Cafe" }] } }], { tool: "commissaryOrders" }), /scope|invalid cafe/i);
assert.match(commissaryWriteValidation([{ ...packetRecord, orderRecordIds: [`commissaryOrder|nessie|${packetRecord.weekStart}`] }], { tool: "commissaryOrders" }), /order-reference scope/i);
assert.match(commissaryWriteValidation([{ ...packetRecord, packet: { ...packet, pages: packet.pages.map((page, index) => index ? page : { ...page, deliveryDate: "2026-11-17" }) } }], { tool: "commissaryOrders" }), /invalid cafe, delivery/i);
const duplicateLinePage = packet.pages.find((page) => page.stations.some(({ lines }) => lines.length));
const duplicateStation = duplicateLinePage.stations.find(({ lines }) => lines.length);
const packetWithDuplicateLine = { ...packet, pages: packet.pages.map((page) => page === duplicateLinePage ? { ...page, stations: page.stations.map((station) => station === duplicateStation ? { ...station, lines: [...station.lines, station.lines[0]] } : station) } : page) };
assert.match(commissaryWriteValidation([{ ...packetRecord, packet: packetWithDuplicateLine }], { tool: "commissaryOrders" }), /invalid cafe, delivery/i);

const zeroVolumeRecord = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-11-16", quantities: emptyQuantities(), now: new Date("2026-11-10T12:00:00Z") });
const scopedPacketRecord = buildPackoutPacketRecord({ weekStart: "2026-11-16", records: [globalRecord, zeroVolumeRecord], packet, metadataVersion: 13, now: new Date("2026-11-12T01:00:00Z") });
assert.equal(scopedPacketRecord.cafeCount, 1);
assert.deepEqual(scopedPacketRecord.orderRecordIds, [globalRecord["Record ID"]]);

const dawsonParent = "rotation|2026-11-30|North|Dawson";
const dawsonRotationRecords = [
  { "Record ID": dawsonParent, "Record Type": "Rotation Header", Status: "Submitted", "Submitted At": "2026-11-24T18:00:00.000Z", "Roxanne Pop-Up Global": true, "Roxanne Pop-Up Carvery": true },
  { "Record ID": `${dawsonParent}|global|entree|1`, "Parent Record ID": dawsonParent, "Record Type": "Global Selection", Status: "Submitted", "Station Key": "global", "Selection Type": "Entrée", "Menu / Concept": "AMZ: Porto", "Menu Item / Selection": "Piri Piri Chicken", MRN: "121026", Portion: "1 piece", "True Cost": 3.25 },
  { "Record ID": `${dawsonParent}|carvery|protein|1`, "Parent Record ID": dawsonParent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "carvery", "Selection Type": "Rotating Protein", "Menu / Concept": "AMZ: Carvery", "Menu Item / Selection": "Herb Roasted Turkey", MRN: "9631", Portion: "5 oz portion", "True Cost": 3.8 },
  { "Record ID": `${dawsonParent}|salad|lto|1`, "Parent Record ID": dawsonParent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "salad", "Selection Type": "LTO", "Menu / Concept": "AMZ: Cafe Express Salad", "Menu Item / Selection": "Greek Salad", MRN: "144662", Portion: "1 salad", "True Cost": 4.1 },
];
const roxanneProjection = buildRoxanneDawsonProjection(dawsonRotationRecords, "2026-11-30");
assert.equal(roxanneProjection.items.length, 3);
assert.deepEqual(roxanneProjection.items.map(({ source }) => source).sort(), ["carvery", "composedSalad", "global"]);
assert.equal(buildRoxanneDawsonProjection(dawsonRotationRecords.map((record) => record === dawsonRotationRecords[0] ? { ...record, Status: "Draft", "Submitted At": "" } : record), "2026-11-30"), null, "Draft Dawson rotations must not project into Roxanne.");
assert.equal(buildRoxanneDawsonProjection(dawsonRotationRecords, "2026-11-23"), null, "The Dawson-to-Roxanne integration must not predate November 30.");
const roxanneOrder = normalizeRoxanneDawsonOrder({}, roxanneProjection);
roxanneOrder.quantities[roxanneProjection.items[0].id].friday = 4;
roxanneOrder.quantities[roxanneProjection.items[1].id].monday = 3;
roxanneOrder.quantities[roxanneProjection.items[2].id].wednesday = 2;
const roxanneRecord = buildOrderRecord({ cafe: "Roxanne Coffee", weekStart: "2026-11-30", roxanneDawson: roxanneOrder, now: new Date("2026-11-20T12:00:00Z") });
assert.equal(roxanneDawsonOrderLines(roxanneRecord).length, 3);
const hiddenRoxanneId = roxanneProjection.items[0].id;
const availabilityRecord = { "Record ID": dawsonParent + "-roxanne-items", excludedItemIds: [hiddenRoxanneId] };
const defaultAll = buildRoxanneDawsonProjection([{ ...dawsonRotationRecords[0], "Roxanne Pop-Up Global": false, "Roxanne Pop-Up Carvery": false }, ...dawsonRotationRecords.slice(1)], "2026-11-30");
assert.equal(defaultAll.items.length, 3, "Existing submitted/populated items default to available without station switches.");
const filteredRoxanne = buildRoxanneDawsonProjection([...dawsonRotationRecords, availabilityRecord], "2026-11-30");
assert.equal(filteredRoxanne.items.length, 2);
assert.ok(!filteredRoxanne.items.some(({ id }) => id === hiddenRoxanneId));
assert.equal(buildRoxanneDawsonProjection([...dawsonRotationRecords, availabilityRecord], "2026-11-30", { includeUnavailable: true }).items.length, 3);
assert.equal(normalizeRoxanneDawsonOrder(roxanneOrder, filteredRoxanne).quantities[hiddenRoxanneId].friday, 4, "Hiding an item must not lose its already ordered quantity.");
assert.equal(buildRoxanneDawsonProjection([...dawsonRotationRecords, { ...availabilityRecord, excludedItemIds: [] }], "2026-11-30").items.length, 3);

assert.deepEqual(roxanneDawsonDeliveryKeysForItem(roxanneProjection.items.find(({ source }) => source === "global")), ["monday", "wednesday"]);
assert.deepEqual(roxanneDawsonDeliveryKeysForItem(roxanneProjection.items.find(({ source }) => source === "composedSalad")), ["friday", "monday", "wednesday"]);
assert.equal(roxannePopUpLegacyFridayQuantities(roxanneOrder).reduce((sum, row) => sum + row.quantity, 0), 4, "Saved Pop-Up Friday quantities must remain visible for operator resolution.");
const resolvedRoxanneOrder = resolveRoxannePopUpLegacyFriday(roxanneOrder, "move-to-monday");
assert.equal(roxannePopUpLegacyFridayQuantities(resolvedRoxanneOrder).length, 0);
assert.equal(resolvedRoxanneOrder.popUpSchedule, "tuesday-wednesday-thursday");
assert.equal(Object.values(resolvedRoxanneOrder.items).filter(({ source }) => source !== "composedSalad").reduce((sum, item) => sum + resolvedRoxanneOrder.quantities[item.id].friday, 0), 0);
assert.equal(Object.values(resolvedRoxanneOrder.items).filter(({ source }) => source !== "composedSalad").reduce((sum, item) => sum + resolvedRoxanneOrder.quantities[item.id].monday, 0), 7, "Moving legacy Friday quantities must preserve standing totals in Monday delivery.");
assert.equal(validateBeforeCutoff([roxanneRecord]), "");
assert.equal(rolledUpPrepItems([roxanneRecord], { hub: "Cricket" }).some(({ station }) => /Pop-Up|Composed/.test(station)), false, "Dawson-supplied Roxanne items must never enter hub Prep Lists.");
const dawsonTransfer = buildRoxanneDawsonTransfer(roxanneRecord);
assert.equal(dawsonTransfer.departingProfitCenter, "28675");
assert.equal(dawsonTransfer.receivingProfitCenter, "28671");
assert.equal(dawsonTransfer.items.length, 3);
assert.equal(buildCommissaryTransfer(roxanneRecord).departingProfitCenter, "22472");

const cricketParent = "rotation|2026-11-30|North|Cricket";
const cricketSoupRecords = [
  { "Record ID": cricketParent, "Record Type": "Rotation Header", Status: "Submitted", "Submitted At": "2026-11-24T19:00:00.000Z" },
  { "Record ID": `${cricketParent}|soup|1`, "Parent Record ID": cricketParent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 1, "Menu Item / Selection": "Chicken Noodle Soup", MRN: "1001", Portion: "12 fl oz", "True Cost": 2.25 },
  { "Record ID": `${cricketParent}|soup|2`, "Parent Record ID": cricketParent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 2, "Menu Item / Selection": "Tomato Basil Soup", MRN: "1002", Portion: "12 oz", "True Cost": 1.75 },
  { "Record ID": `${cricketParent}|soup|3`, "Parent Record ID": cricketParent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 3, "Menu Item / Selection": "Uncosted Soup", MRN: "62071.1", Portion: "12 oz", "True Cost": 0 },
];
const soupProjection = buildRoxanneCricketSoupProjection(cricketSoupRecords, "2026-11-30");
assert.deepEqual(soupProjection.items.map(({ mrn }) => mrn), ["1001", "1002", "62071.1"], "Every authoritative submitted soup remains visible; cost-unavailable items cannot be ordered or transferred.");
const soupOrder = normalizeRoxanneSoupOrder({}, soupProjection);
soupOrder.quantities[soupProjection.items[0].id].friday = 7;
const flatbreadCycle = roxanneFlatbreadCycleForWeek("2026-11-30");
assert.deepEqual(flatbreadCycle.items.map(({ mrn }) => mrn), ["153945.26", "118557.16"]);
const flatbreadOrder = normalizeRoxanneFlatbreadOrder({}, "2026-11-30");
flatbreadOrder.quantities[flatbreadCycle.items[0].id].monday = 5;
const roxanneCricketRecord = buildOrderRecord({ cafe: "Roxanne Coffee", weekStart: "2026-11-30", roxanneSoup: soupOrder, roxanneFlatbreads: flatbreadOrder, now: new Date("2026-11-24T20:00:00Z") });
assert.equal(validateBeforeCutoff([roxanneCricketRecord]), "");
assert.equal(roxanneSoupOrderLines(roxanneCricketRecord)[0].orderUnit, "6 qt bain");
assert.equal(roxanneSoupOrderLines(roxanneCricketRecord)[0].orderUnitCost, 35.625, "A 12-fl-oz source cost must scale exactly to the 190-fl-oz standard bain.");
assert.equal(roxanneFlatbreadOrderLines(roxanneCricketRecord)[0].total, 5);
assert.equal(rolledUpPrepItems([roxanneCricketRecord], { hub: "Cricket" }).filter(({ station }) => station === "Soups").length, 1);
assert.equal(rolledUpPrepItems([roxanneCricketRecord], { hub: "Cricket" }).filter(({ station }) => station === "Flatbreads").length, 6, "Flatbread prep must expand into its reviewed recipe components.");
assert.equal(rolledUpPrepItems([roxanneCricketRecord], { hub: "Sonic" }).some(({ station }) => ["Soups", "Flatbreads"].includes(station)), false);
const flatbreadBoard = buildTabbedPrepBoard([roxanneCricketRecord], { hub: "Cricket" });
assert.ok(flatbreadBoard.production.some(({ station, name, productionType }) => station.includes("Flatbreads") && /Bread, Flatbread/.test(name) && productionType === "Stocking"));
assert.ok(flatbreadBoard.production.some(({ station, name, productionType }) => station.includes("Flatbreads") && /Basil Pesto/.test(name) && productionType === "Sauces"));
assert.ok(flatbreadBoard.assembly.some(({ station, name }) => station === "Flatbreads" && name === "Chicken Pesto Flatbread"), "Flatbreads must be assembled after their components are ready.");
assert.ok(flatbreadBoard.packout.some(({ station, name, orderUnit }) => station === "Flatbreads" && name === "Chicken Pesto Flatbread" && orderUnit === "each"), "Finished Flatbreads must pack out by each.");
const roxanneCricketTransfer = buildCommissaryTransfer(roxanneCricketRecord);
assert.equal(roxanneCricketTransfer.departingProfitCenter, "22472");
assert.equal(roxanneCricketTransfer.items.filter(({ menu }) => ["AMZ: Cafe Express Soup", "AMZ: Pizzas & Flatbreads"].includes(menu)).length, 2);

const routedParent = "rotation|2026-12-07|North|Cricket";
const routedSoupRecords = [
  { "Record ID": routedParent, "Record Type": "Rotation Header", Status: "Submitted", "Submitted At": "2026-12-01T19:00:00.000Z" },
  { "Record ID": `${routedParent}|soup|1`, "Parent Record ID": routedParent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 1, "Menu Item / Selection": "Chicken Noodle Soup", MRN: "1001", Portion: "12 fl oz", "True Cost": 2.25, "Roxanne Soup": true, "Brazil Soup": false },
  { "Record ID": `${routedParent}|soup|2`, "Parent Record ID": routedParent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 2, "Menu Item / Selection": "Tomato Basil Soup", MRN: "1002", Portion: "12 fl oz", "True Cost": 1.75, "Roxanne Soup": false, "Brazil Soup": true },
];
assert.deepEqual(buildRoxanneCricketSoupProjection(routedSoupRecords, "2026-12-07", "Roxanne Coffee").items.map(({ mrn }) => mrn), ["1001", "1002"], "Every submitted Cricket Soup must copy to Roxanne without routing buttons.");
assert.deepEqual(buildRoxanneCricketSoupProjection(routedSoupRecords, "2026-12-07", "Brazil Coffee").items.map(({ mrn }) => mrn), ["1001", "1002"], "Every submitted Cricket Soup must copy to Brazil without routing buttons.");

const freshFive = emptyFreshFiveOrder("Roxanne Coffee", "2026-12-07");
assert.equal(Object.values(freshFive.items).some(({ mrn }) => mrn === "159013.1"), false, "Roxanne must never offer the Black Bean Burger.");
assert.equal(Object.values(emptyFreshFiveOrder("Brazil Coffee", "2026-12-14").items).some(({ mrn }) => mrn === "159013.1"), false, "Brazil must never offer the Black Bean Burger.");
for (const cafe of ["Cricket", "Nessie", "Brazil Coffee", "Roxanne Coffee", "Atlas"]) {
  for (const weekStart of ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11"]) {
    const offeredMrns = Object.values(emptyFreshFiveOrder(cafe, weekStart).items).map(({ mrn }) => mrn);
    assert.equal(offeredMrns.includes("159013.1"), false, `${cafe} must not offer the Black Bean Burger in ${weekStart}.`);
    assert.equal(offeredMrns.includes("9268.7"), false, `${cafe} must not offer the Blackened Chicken Caesar Wrap in ${weekStart}.`);
  }
}
const preservedFreshFiveStandingOrder = normalizeFreshFiveOrder({
  version: FRESH_FIVE_ORDER_VERSION,
  quantities: { "fresh-five|9268.7": { friday: 5, monday: 10, wednesday: 10 } },
  serviceDayQuantities: { "fresh-five|9268.7": { monday: 5, tuesday: 5, wednesday: 5, thursday: 5, friday: 5 } },
}, "Roxanne Coffee", "2026-12-07");
assert.equal(preservedFreshFiveStandingOrder.items["fresh-five|9268.7"].mrn, "9268.7", "A positive saved Blackened Chicken Caesar Wrap order must remain available to prep and transfer outputs.");
assert.deepEqual(preservedFreshFiveStandingOrder.quantities["fresh-five|9268.7"], { friday: 5, monday: 10, wednesday: 10 });
const freshFiveSandwich = Object.values(freshFive.items).find(({ family }) => family === "sandwich");
const freshFiveSalad = Object.values(freshFive.items).find(({ family }) => family === "salad");
freshFive.serviceDayQuantities[freshFiveSandwich.id].monday = 4;
freshFive.serviceDayQuantities[freshFiveSalad.id].tuesday = 3;
freshFive.serviceDayQuantities[freshFiveSalad.id].wednesday = 3;
const freshFiveRecord = buildOrderRecord({ cafe: "Roxanne Coffee", weekStart: "2026-12-07", freshFive, now: new Date("2026-12-01T12:00:00Z") });
assert.deepEqual(freshFiveOrderLinesForCafe(freshFiveRecord).map(({ station }) => station).sort(), ["Deli", "Salad Bar"]);
assert.ok(buildCommissaryTransfer(freshFiveRecord).items.filter(({ menu }) => menu === "AMZ: Fresh Five").length > 2, "Fresh Five transfers must expand original recipe components.");
const freshFiveBoard = buildTabbedPrepBoard([freshFiveRecord], { hub: "Cricket" });
assert.equal([...freshFiveBoard.production, ...freshFiveBoard.assembly, ...freshFiveBoard.packout].some(({ station }) => String(station).split(";").map((value) => value.trim()).includes("Fresh Five")), false, "Fresh Five must never appear as its own tabbed-board station.");
assert.ok(freshFiveBoard.packout.some(({ station }) => station === "Deli"));
assert.ok(freshFiveBoard.packout.some(({ station }) => station === "Salad Bar"));

const effectiveFreshFive = emptyFreshFiveOrder("Roxanne Coffee", FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK);
const effectiveFreshFiveSandwich = Object.values(effectiveFreshFive.items).find(({ family }) => family === "sandwich");
const effectiveFreshFiveSalad = Object.values(effectiveFreshFive.items).find(({ family }) => family === "salad");
effectiveFreshFive.serviceDayQuantities[effectiveFreshFiveSandwich.id].monday = 4;
effectiveFreshFive.serviceDayQuantities[effectiveFreshFiveSalad.id].tuesday = 3;
const effectiveFreshFiveRecord = buildOrderRecord({ cafe: "Roxanne Coffee", weekStart: FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, freshFive: effectiveFreshFive, now: new Date("2026-12-08T12:00:00Z") });
const effectiveFreshFiveTransfer = buildCommissaryTransfer(effectiveFreshFiveRecord).items.filter(({ menu }) => menu === "AMZ: Fresh Five");
const effectiveFreshFiveDeliRows = effectiveFreshFiveTransfer.filter(({ mrn }) => String(mrn) === String(effectiveFreshFiveSandwich.mrn));
assert.equal(effectiveFreshFiveDeliRows.length, 1, "Current-week Fresh Five Deli must transfer the finished sandwich once.");
assert.ok(effectiveFreshFiveDeliRows.every(({ quantity, itemWasteCost, ingredientAllocations }) => quantity === 4 && itemWasteCost === effectiveFreshFiveSandwich.itemWasteCost && ingredientAllocations[0].glCode === "4111011"));
assert.ok(effectiveFreshFiveTransfer.some(({ mrn }) => String(mrn) !== String(effectiveFreshFiveSandwich.mrn)), "Fresh Five Salad Bar must retain its existing component transfer behavior.");

const nessieFreshFive = emptyFreshFiveOrder("Nessie", "2026-12-07");
assert.deepEqual(Object.values(nessieFreshFive.items).map(({ mrn }) => mrn), ["133954.1", "64175.3", "217792", "198522"]);
const nessieSandwich = Object.values(nessieFreshFive.items).find(({ family }) => family === "sandwich");
const nessieSalad = Object.values(nessieFreshFive.items).find(({ family }) => family === "salad");
nessieFreshFive.serviceDayQuantities[nessieSandwich.id].monday = 3;
nessieFreshFive.serviceDayQuantities[nessieSalad.id].tuesday = 2;
nessieFreshFive.serviceDayQuantities[nessieSalad.id].wednesday = 2;
const nessieFreshFiveRecord = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-12-07", freshFive: nessieFreshFive, now: new Date("2026-12-01T12:00:00Z") });
assert.deepEqual(freshFiveOrderLinesForCafe(nessieFreshFiveRecord).map(({ station }) => station).sort(), ["Deli", "Salad Bar"]);
assert.equal(buildCommissaryTransfer(nessieFreshFiveRecord).departingProfitCenter, "22472");
const nessieFreshFiveBoard = buildTabbedPrepBoard([nessieFreshFiveRecord], { hub: "Cricket" });
assert.ok(nessieFreshFiveBoard.packout.some(({ station }) => station === "Deli"));
assert.ok(nessieFreshFiveBoard.packout.some(({ station }) => station === "Salad Bar"));

const everestSalads = emptyEverestComposedSaladOrder("2026-12-07", "Everest");
assert.equal(everestSalads.items[Object.keys(everestSalads.items).find((id) => id.includes("31447.8"))].scaledRecipe.components.length, 7, "Everest Caprese must retain the scaled recipe component evidence.");
const everestWeekTwoSalads = emptyEverestComposedSaladOrder("2026-12-14", "Everest");
assert.equal(everestWeekTwoSalads.items[Object.keys(everestWeekTwoSalads.items).find((id) => id.includes("22656.1"))].scaledRecipe.sourcePage, 97, "Everest cucumber salad must retain its exact PDF source page.");
const everestMondayIds = Object.keys(everestSalads.items).filter((id) => id.startsWith("monday|"));
assert.equal(everestMondayIds.length, 3, "Everest must offer fruit cut plus two composed salads every day.");
everestSalads.quantities[everestMondayIds[0]] = 5;
const everestSaladRecord = buildOrderRecord({ cafe: "Everest", weekStart: "2026-12-07", everestComposedSalads: everestSalads, now: new Date("2026-12-01T12:00:00Z") });
assert.equal(everestComposedSaladOrderLinesForCafe(everestSaladRecord).length, 1);
assert.equal(cafeRoutesToHub("Everest", COMMISSARY_STATIONS.EVEREST_COMPOSED_SALADS, "Blueshift"), true);
assert.equal(rolledUpPrepItems([everestSaladRecord], { hub: "Blueshift" }).length, 1);
assert.equal(rolledUpPrepItems([everestSaladRecord], { hub: "Sonic" }).length, 0);
assert.equal(buildCommissaryTransfer(everestSaladRecord).items.some(({ menu }) => menu === "Everest MKT Composed Salads"), true);

const cypressFalafelSource = "global|amz-cypress|132544.1|1-each";
const cypressKoftaSource = "global|amz-cypress|213388.2|1-each";
const cypressComponents = [{ mrn: "81224.2", name: "Green Garbanzo Falafel", quantity: 1, unit: "each", costPerPortion: 1 }, { mrn: "76476.2", name: "Roasted Mushrooms", quantity: 1, unit: "oz", costPerPortion: 1 }];
assert.equal(prepareGlobalCommissaryComponents(cypressComponents, "2026-11-30", cypressFalafelSource).some(({ mrn }) => mrn === "81224.2"), false);
assert.equal(prepareGlobalTransferComponents(cypressComponents, "2026-11-30", cypressKoftaSource).some(({ mrn }) => mrn === "76476.2"), false);
assert.equal(prepareGlobalTransferComponents(cypressComponents, "2026-11-23", cypressKoftaSource).some(({ mrn }) => mrn === "76476.2"), true, "Cypress historical weeks must remain unchanged.");

const s4Description = conciseS4Description("Onions, Red, Fresh, Julienne", "Lamb Mushroom Kofta Plate", "213388.2");
assert.ok(s4Description.length <= 50);
assert.match(s4Description, /Red Onion/);
assert.match(s4Description, /Lamb/);
assert.match(s4Description, /MRN 213388\.2/);

// The finished Cricket Deli MRN stays intact through allocation and S4 rounding.
// Make the parent cost synthetic: known ingredient amounts do not track it.
const exactCricketDeliMrn = "37311.43";
const cricketDeliServiceWeek = "2026-11-16";
function cricketDeliTransferFixture(cafe, itemWasteCost, mrn = exactCricketDeliMrn) {
  const deli = emptyDeliOrder(cricketDeliServiceWeek);
  const option = deliCycleForWeek(cricketDeliServiceWeek).items.find((item) => item.mrn === mrn);
  deli.items[mrn] = { mrn, item: option?.name || "Historical Deli Item", portion: "1 serving", itemWasteCost };
  deli.quantities[mrn] = { friday: 2, monday: 3, wednesday: 5 };
  return buildOrderRecord({ cafe, weekStart: cricketDeliServiceWeek, quantities: emptyQuantities(cricketDeliServiceWeek), deli });
}
const sumS4Cents = (rows) => rows.reduce((sum, row) => sum + Math.round(row.transferAmount * 100), 0);
const cricketDeliOrder = cricketDeliTransferFixture("Cricket", 3.1234);
const unchangedCricketDeliOrder = structuredClone(cricketDeliOrder);
const cricketDeliTransfer = buildCommissaryTransfer(cricketDeliOrder);
assert.equal(cricketDeliTransfer.items.length, 1);
assert.equal(cricketDeliTransfer.items[0].mrn, exactCricketDeliMrn, "Preserve the exact finished recipe MRN.");
assert.equal(cricketDeliTransfer.items[0].quantity, 10, "Use the combined saved delivery quantities.");
const cricketDeliRows = buildS4Rows(cricketDeliTransfer);
assert.equal(cricketDeliRows.length, 4);
assert.equal(sumS4Cents(cricketDeliRows), 3123, "Reconcile all ingredient cents to 10 × Item + Waste Cost.");
assert.equal(sumS4Cents(cricketDeliRows.filter((row) => !row.requiresVerification)), 810, "Keep the restored workbook allocations below the target, not inflate them.");
const cricketDeliResidualRows = cricketDeliRows.filter((row) => row.requiresVerification);
assert.equal(cricketDeliResidualRows.length, 1);
assert.equal(cricketDeliResidualRows[0].fromGlAccount, "4111010");
assert.equal(cricketDeliResidualRows[0].transferAmount, 23.13, "The only unresolved ingredient under the restored source keeps its tortilla G/L and review flag.");
assert.equal(sumS4Cents(buildS4Rows(buildCommissaryTransfer(cricketDeliTransferFixture("Cricket", 4)))), 4000);
const cappedCricketDeli = buildCommissaryTransfer(cricketDeliTransferFixture("Cricket", 0.61134));
const cappedSourceAllocations = cappedCricketDeli.items[0].ingredientAllocations.filter(({ requiresVerification }) => !requiresVerification);
assert.equal(cappedSourceAllocations.length, 3);
assert.ok(cappedSourceAllocations.every((allocation) => allocation.isProportionallyAdjusted));
assert.ok(buildS4Rows(cappedCricketDeli).some((row) => row.requiresVerification && row.transferAmount === 0));
assert.equal(sumS4Cents(buildS4Rows(cappedCricketDeli)), 611, "Cap the source allocations proportionally before multiplying.");
const unresolvedCricketDeli = buildS4Rows(buildCommissaryTransfer(cricketDeliTransferFixture("Cricket", 3.1234, "190990")));
assert.equal(sumS4Cents(unresolvedCricketDeli), 3123);
assert.ok(unresolvedCricketDeli.some((row) => row.requiresVerification && row.transferAmount === 0), "Do not fabricate a unit price or hide unresolved ingredients.");
assert.deepEqual(cricketDeliOrder, unchangedCricketDeliOrder, "Exports must not modify a locked order or change delivery counts.");
const untouchedNessieDeli = buildCommissaryTransfer(cricketDeliTransferFixture("Nessie", 3.1234));
assert.equal(untouchedNessieDeli.items.length, 4);
assert.equal(sumS4Cents(buildS4Rows(untouchedNessieDeli)), 810, "Other cafes must retain component-based Deli valuation with the restored source.");

const effectiveCricketDeliOrder = (() => {
  const deli = emptyDeliOrder(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK);
  const option = deliCycleForWeek(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK).items.find((item) => item.mrn === exactCricketDeliMrn);
  deli.items[exactCricketDeliMrn] = { mrn: exactCricketDeliMrn, item: option.name, portion: "1 serving", itemWasteCost: 3.1234 };
  deli.quantities[exactCricketDeliMrn] = { friday: 2, monday: 3, wednesday: 5 };
  return buildOrderRecord({ cafe: "Cricket", weekStart: FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, quantities: emptyQuantities(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK), deli });
})();
const effectiveCricketDeliTransfer = buildCommissaryTransfer(effectiveCricketDeliOrder);
assert.equal(effectiveCricketDeliTransfer.items.length, 1, "Current-week Cricket Deli must transfer one finished ordered item.");
assert.equal(effectiveCricketDeliTransfer.items[0].ingredientAllocations[0].glCode, "4111011");
assert.equal(sumS4Cents(buildS4Rows(effectiveCricketDeliTransfer)), 3123, "Current-week Cricket Deli must transfer quantity × Item + Waste cost.");
const reviewCricketDeliOrder = (() => {
  const deli = emptyDeliOrder(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK);
  const option = deliCycleForWeek(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK).items.find((item) => item.mrn === exactCricketDeliMrn);
  deli.items[exactCricketDeliMrn] = { mrn: exactCricketDeliMrn, item: option.name, portion: "1 serving", itemWasteCost: 0 };
  deli.quantities[exactCricketDeliMrn] = { friday: 1, monday: 0, wednesday: 0 };
  return buildOrderRecord({ cafe: "Cricket", weekStart: FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, quantities: emptyQuantities(FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK), deli });
})();
const reviewCricketDeliRows = buildS4Rows(buildCommissaryTransfer(reviewCricketDeliOrder));
assert.equal(reviewCricketDeliRows.length, 1, "An ordered item with unavailable Item + Waste cost must remain in the transfer.");
assert.ok(reviewCricketDeliRows[0].requiresVerification && reviewCricketDeliRows[0].transferAmount === 0 && reviewCricketDeliRows[0].fromGlAccount === "4111011" && /^NEEDS REVIEW/i.test(reviewCricketDeliRows[0].description), "Unavailable finished-item cost must export as a zero-dollar Prepared Foods NEEDS REVIEW row.");

console.log("Commissary Ordering Tool verified: immutable saved orders, day-specific prep lists, exact-MRN rollups, whole-sandwich Deli delivery maps, station-grouped cost-free delivery maps, unified Grill ordering, and Friday-Thursday S4 consolidation.");

const incoming = (record, cafe = record.cafe, week = record.weekStart) => buildReceivingPackoutPacket(record, week, cafe);
const incomingRows = (record) => incoming(record).pages.flatMap((page) => page.stations.flatMap((group) => group.lines.map((line) => ({ ...line, section: group.station, date: page.deliveryDate }))));
assert.deepEqual(incoming(effectiveDeliRecord, "Cricket").pages, [], "Hub selection must not include another receiver.");
assert.deepEqual(incoming(effectiveDeliRecord, "Nessie", "2026-12-07").pages, [], "Wrong weeks never leak a saved order.");
assert.ok(incomingRows(deliRecord).some((line) => line.section === "Deli items" && line.orderUnit === "sandwich"));
assert.ok(incomingRows(grillRecord).some((line) => line.section === "Grill mise"));
assert.ok(!incomingRows(grillRecord).some((line) => /burger bun/i.test(line.name)));
assert.ok(incomingRows(baltiRecord).some((line) => line.section === "Global items + mise" && line.kind === "Mise" && /marinade|sauce/i.test(line.name)));
assert.ok(!incomingRows(kielbasaRecord).some((line) => line.mrn === "5365.6"), "In-unit dishes are not shipments.");
assert.equal(incomingRows(effectiveLeoRecord).filter((line) => line.section === "Global items + mise").length, 1, "A complete LEO plate is not shipped again as separate ingredients.");
const leoReceiving = incoming(effectiveLeoRecord).pages.find((page) => page.stations.some((group) => group.station === "Global items + mise"));
const leoReceivingPlate = leoReceiving.stations.flatMap(({ lines }) => lines).find((line) => line.kind === "Item");
const leoHub = buildTabbedPrepBoard([effectiveLeoRecord], { hub: "Blueshift" }).packout.find((row) => row.mrn === leoReceivingPlate.mrn);
assert.equal(leoReceivingPlate.sourceCafe, "Blueshift");
assert.deepEqual([leoReceivingPlate.quantity, leoReceivingPlate.orderUnit], [leoHub[leoReceiving.deliveryKey], leoHub.orderUnit]);
const baltiBoard = buildTabbedPrepBoard([baltiRecord], { hub: "Blueshift" }).packout;
const incomingBalti = incoming(baltiRecord).pages.find(({ deliveryKey }) => deliveryKey === "friday");
const baltiHubSauce = baltiBoard.find(({ name }) => name === "Butter Chicken Sauce");
const baltiReceivingSauce = incomingBalti.stations.flatMap(({ lines }) => lines).find(({ name }) => name === "Butter Chicken Sauce");
assert.deepEqual([baltiHubSauce.friday, baltiHubSauce.orderUnit], [0.75, "gallon"]);
assert.deepEqual([baltiReceivingSauce.quantity, baltiReceivingSauce.orderUnit], [baltiHubSauce.friday, baltiHubSauce.orderUnit]);
assert.ok(incomingRows(leoDeliRecord).some((line) => line.mrn === "1638.1" && line.section === "Deli items" && line.sourceCafe === "Sonic"));
const mixedReceiving = { ...roxanneCricketRecord, roxanneDawson: roxanneRecord.roxanneDawson };
const mixedRows = incomingRows(mixedReceiving);
assert.ok(mixedRows.some((line) => line.sourceCafe === "Dawson" && line.kind === "Item"));
assert.ok(mixedRows.some((line) => line.section === "Soups" && line.sourceCafe === "Cricket" && line.quantity === 7 && line.orderUnit === "6 qt bain"));
assert.ok(mixedRows.some((line) => line.section === "Flatbreads" && line.sourceCafe === "Cricket" && line.quantity === 5 && line.orderUnit === "flatbread"));
const incomingPdf = new TextDecoder().decode(buildPackoutPdfBytes(incoming(mixedReceiving)));
assert.ok(incomingPdf.startsWith("%PDF-1.4") && incomingPdf.includes("(RECEIVING PACK OUT)") && incomingPdf.includes("(Roxanne Coffee)") && !incomingPdf.includes("4111011"));
assert.deepEqual(incoming(mixedReceiving).pages.map((page) => page.deliveryDate), [...incoming(mixedReceiving).pages.map((page) => page.deliveryDate)].sort());
console.log("Receiving Pack Out PDF verified: receiver/week isolation, shipment quantities, stations, known sources and no pricing.");
const testReceivingWeek = "2099-12-07";
const testReceivingCafe = "Blueshift";
const testReceivingGlobal = emptyDailyGlobalOrder(testReceivingWeek, testReceivingCafe);
for (const block of dailyGlobalBuilderBlocksForWeek(testReceivingWeek, testReceivingCafe)) {
  const opt = block.days[0].componentOptions.find(({ id }) => prepareGlobalCommissaryComponents(GLOBAL_ORDERING_PROGRAM.itemPrepComponents[id] || [], testReceivingWeek, id).length);
  assert.ok(opt, "Each test block has a routed mise option.");
  const category = opt.buildCategory || "sides";
  const build = testReceivingGlobal.builds[block.key];
  build.selections[category] = [opt.id];
  build.items[opt.id] = { ...opt, menu: block.menu, item: opt.name, category, itemWasteCost: 1 };
  build.quantities[opt.id] = Object.fromEntries(block.days.map(({ key }) => [key, 4]));
}
const testReceivingRecord = buildOrderRecord({ cafe: testReceivingCafe, weekStart: testReceivingWeek, dailyGlobal: testReceivingGlobal });
assert.deepEqual(incoming(testReceivingRecord).pages.map(({ deliveryDate }) => deliveryDate),
  ["2099-12-06", "2099-12-07", "2099-12-08", "2099-12-09", "2099-12-10", "2099-12-11", "2099-12-12"]);
const longItemPacket = incoming(mixedReceiving);
longItemPacket.pages[0].stations[0].lines[0] = {
  ...longItemPacket.pages[0].stations[0].lines[0],
  name: "Very Long Synthetic Item Name To Confirm Recipe Identity Remains Visible After The Label Wraps Over Multiple Lines",
  mrn: "987654.32", quantity: 0.0049, orderUnit: "gallon",
};
const longItemPdf = new TextDecoder().decode(buildPackoutPdfBytes(longItemPacket));
assert.ok(longItemPdf.includes("(MRN 987654.32)") && longItemPdf.includes("(0.0049 gallon)"));

const freshEastWeek = "2026-12-14";
const { Sonic: sonicRouting, Blueshift: blueshiftRouting } = COMMISSARY_HUB_ROUTING;
const eastOwnedCafes = new Set([...Object.entries(sonicRouting), ...Object.entries(blueshiftRouting)].filter(([station]) => station !== COMMISSARY_STATIONS.FRESH_FIVE).flatMap(([, cafes]) => cafes));
assert.equal(eastOwnedCafes.size, 16);
for (const cafe of eastOwnedCafes) {
  assert.equal(freshFiveProgramForCafe(cafe, freshEastWeek)?.prepHub, "Sonic");
  assert.equal(commissaryHubFor(cafe, COMMISSARY_STATIONS.FRESH_FIVE, freshEastWeek), "Sonic");
  assert.equal(cafeRoutesToPackoutHub(cafe, COMMISSARY_STATIONS.FRESH_FIVE, "Blueshift", freshEastWeek), false);
}
assert.equal(freshFiveProgramForCafe("Day 1", "2026-12-07"), null, "New ordering scope does not change prior weeks.");
assert.equal(commissaryHubFor("Grace", COMMISSARY_STATIONS.FRESH_FIVE, "2026-12-07"), "Sonic", "Existing historical orders render on the same hub.");
assert.equal(commissaryHubFor("Roxanne Coffee", COMMISSARY_STATIONS.FRESH_FIVE, freshEastWeek), "Cricket");
assert.equal(commissaryHubFor("Atlas", COMMISSARY_STATIONS.FRESH_FIVE, freshEastWeek), null);
const freshEastRecords = ["Grace", "Day 1"].map((cafe) => {
  const program = emptyFreshFiveOrder(cafe, freshEastWeek);
  const cycle = freshFiveCycleForWeek(cafe, freshEastWeek);
  cycle.items.forEach(({id}, n) => {program.quantities[id] = {friday: n + 2, monday: n + 3, wednesday: n + 4};});
  return buildOrderRecord({cafe, weekStart:freshEastWeek, freshFive:program, quantities:{[greenPeas.id]:{friday:1,monday:0,wednesday:0}}});
});
const eastFreshBoard = buildTabbedPrepBoard(freshEastRecords,{hub:"Sonic"});
for(const [index, item] of freshFiveCycleForWeek("Grace",freshEastWeek).items.entries()){
  assert.ok(eastFreshBoard.production.some(({uses})=>uses.includes(item.name)), item.name + " needs Production.");
  const row=eastFreshBoard.assembly.find(({mrn})=>mrn===item.mrn);
  assert.equal(row?.friday,2*(index+2), item.name + " needs finished Assembly.");
  assert.equal(row?.orderUnit,"each");
  assert.equal(eastFreshBoard.packout.filter(({mrn})=>mrn===item.mrn).length,2);
  assert.ok(eastFreshBoard.packout.some(({cafe,mrn,monday,orderUnit})=>cafe==="Day 1"&&mrn===item.mrn&&monday===index+3&&orderUnit==="each"));
}
assert.equal(buildTabbedPrepBoard(freshEastRecords,{hub:"Blueshift"}).packout.some(({mrn})=>mrn==="217792.1"),false);
const newEastSources=buildEastsideSourceTransfers(freshEastRecords[1]);
assert.equal(newEastSources[0].sheetName,"SEA20 Cricket");
assert.deepEqual(newEastSources[0].transfer.items,buildCommissaryTransfer(freshEastRecords[1]).items.filter(({menu})=>menu!=="AMZ: Fresh Five"));
const newEastWorkbook = XLSX.read(await buildEastsideSourceWorkbook(templateBytes, freshEastRecords[1]), {type:"array"});
assert.deepEqual(newEastWorkbook.SheetNames, ["SEA20 Cricket", "SEA112 Sonic"]);
assert.equal(newEastSources.find(({sheetName})=>sheetName==="SEA112 Sonic")?.transfer.items.filter(({menu})=>menu==="AMZ: Fresh Five").length,3);
assert.ok(newEastSources.every(({sheetName,transfer})=>transfer.items.every(({menu})=>(sheetName==="SEA112 Sonic")===(menu==="AMZ: Fresh Five"))));
console.log("Eastside Fresh Five verified: routed cafés, all three prep phases, and SEA112 transfer isolation.");

const sonicFreshPacket = buildPackoutPacket(freshEastRecords, freshEastWeek, DEFAULT_COMMISSARY_METADATA, {selectedCafe:"Sonic"});
assert.ok(sonicFreshPacket.pages.some(({cafe})=>cafe==="Day 1"));
assert.ok(buildPackoutPdfBytes(sonicFreshPacket).length > 3000, "Sonic hub packet must render Fresh Five delivery rows.");

const cricketProteinWeek = FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK;
const cricketProteinMenu = globalCycleForWeek(cricketProteinWeek).menus.find(({ menu }) => menu === "AMZ: Lotus");
const cricketProteinEntree = cricketProteinMenu.items.find(({ mrn }) => mrn === "165520.3");
const cricketProteinSide = cricketProteinMenu.items.find(({ category }) => category === "side");
const cricketProteinSauce = cricketProteinMenu.items.find(({ category }) => category === "subRecipe");
assert.ok(cricketProteinEntree && cricketProteinSide && cricketProteinSauce);
function proteinTransferFixture(cafe) {
  const global = emptyGlobalOrder(cricketProteinWeek);
  global.menu = cricketProteinMenu.menu;
  for (const [slot, option, cost] of [
    ["entrees", cricketProteinEntree, 5.4], ["sides", cricketProteinSide, 1.2], ["sauces", cricketProteinSauce, 0.5],
  ]) {
    global.selections[slot][0] = option.id;
    global.items[option.id] = { ...option, item: option.name, itemWasteCost: cost };
    global.quantities[option.id] = { friday: 2, monday: 3, wednesday: 4 };
  }
  return buildOrderRecord({ cafe, weekStart: cricketProteinWeek, global });
}
for (const cafe of ["Cricket", "Nessie", "Dawson", "Frontier"]) {
  const saved = proteinTransferFixture(cafe);
  const transfer = buildCommissaryTransfer(saved);
  assert.deepEqual(transfer.items.map(({ mrn }) => mrn).sort(), [cricketProteinSide.mrn, cricketProteinSauce.mrn].sort(), cafe);
  assert.equal(commissaryTransferValue(transfer), 15.3);
  assert.equal(globalOrderLinesForCafe(saved).find(({ mrn }) => mrn === cricketProteinEntree.mrn)?.total, 9);
}
const proteinOnly = proteinTransferFixture("Nessie");
for (const option of [cricketProteinSide, cricketProteinSauce]) delete proteinOnly.global.quantities[option.id];
await assert.rejects(exportCommissaryTransfer(proteinOnly), /No items on this order are eligible/);
const cricketProteinBoard = buildTabbedPrepBoard([proteinTransferFixture("Nessie")], { hub: "Cricket" });
assert.ok(cricketProteinBoard.production.some(({ uses }) => uses.includes(cricketProteinEntree.name)));
assert.ok(cricketProteinBoard.assembly.some(({ mrn }) => mrn === cricketProteinEntree.mrn));
assert.ok(cricketProteinBoard.packout.some(({ cafe, station }) => cafe === "Nessie" && station === "Global"));
const eastProtein = proteinTransferFixture("Bingo");
assert.equal(buildEastsideSourceTransfers(eastProtein).find(({ sheetName }) => sheetName === "SEA106 Blueshift").transfer.items.find(({ mrn }) => mrn === cricketProteinEntree.mrn)?.quantity, 9);
assert.equal(buildCommissaryTransfer(proteinTransferFixture("Day 1")).items.find(({ mrn }) => mrn === cricketProteinEntree.mrn)?.quantity, 9, "Legacy Cricket accounting label must not exclude a Blueshift-routed entree.");
const cricketProteinWorkbook = XLSX.read(await buildS4Workbook(templateBytes, buildCommissaryTransfer(proteinTransferFixture("Nessie"))), { type: "array" });
const cricketProteinWorkbookText = JSON.stringify(XLSX.utils.sheet_to_json(cricketProteinWorkbook.Sheets[cricketProteinWorkbook.SheetNames[0]], { header: 1 }));
assert.ok(!cricketProteinWorkbookText.includes(cricketProteinEntree.mrn));
assert.ok(cricketProteinWorkbookText.includes(cricketProteinSide.mrn) && cricketProteinWorkbookText.includes(cricketProteinSauce.mrn));
console.log("Cricket finished protein entrees excluded from S4 only; sides, sauces and other routes preserved.");


for (const cafe of ["Sonic", "Grace"]) {
  const record = proteinTransferFixture(cafe);
  const before = JSON.stringify(record);
  const original = globalOrderLinesForCafe(record);
  const lines = globalTransferLinesForCafe(record);
  const source = buildEastsideSourceTransfers(record).find(({ sheetName }) => sheetName === "SEA106 Blueshift").transfer;
  assert.ok(lines.length > 0, "Non-protein items must remain billable");
  assert.ok(!lines.some(({ mrn }) => mrn === cricketProteinEntree.mrn), "Do not bill the full protein entree");
  assert.ok(original.some(({ mrn }) => mrn === cricketProteinEntree.mrn), "The saved protein stays on the order");
  assert.ok(lines.some(({ mrn, itemWasteCost }) => mrn === cricketProteinSauce.mrn && itemWasteCost === 0.5), "Keep the separately ordered sauce and its saved price");
  assert.ok(lines.filter(({ costStatus }) => /review/i.test(costStatus)).every(({ itemWasteCost }) => itemWasteCost === 0));
  assert.ok(source.items.every(({ mrn }) => mrn !== cricketProteinEntree.mrn));
  assert.equal(JSON.stringify(record), before);
}
const sonicGraceWeek = "2026-12-14";
for (const cafe of ["Sonic", "Grace"]) {
  const daily = emptyDailyGlobalOrder(sonicGraceWeek, cafe);
  const block = dailyGlobalBuilderBlocksForWeek(sonicGraceWeek, cafe).find(({ menu }) => /bibim/i.test(menu));
  const entree = block.days[0].proteinOptions.find(({ mrn }) => mrn === "145714.3");
  const egg = block.days[0].componentOptions.find(({ mrn }) => mrn === "48575.1");
  const sauce = block.days[0].componentOptions.find(({ mrn }) => mrn === "142259");
  const build = daily.builds[block.key];
  for (const [type, option, n, cost] of [["entrees",entree,10,5.8],["sides",egg,8,0.52],["sauces",sauce,8,0.30]]) {
    build.selections[type][0] = option.id;
    build.items[option.id] = { ...option, item: option.name, itemWasteCost: cost };
    build.quantities[option.id] = { [block.days[0].key]: n };
  }
  const record = buildOrderRecord({ cafe, weekStart: sonicGraceWeek, dailyGlobal: daily });
  const lines = dailyGlobalTransferLinesForCafe(record);
  assert.ok(lines.length > 2);
  assert.equal(lines.some(({ mrn }) => ["145714.3","48575.1","182611","2264"].includes(mrn)), false, "Exclude standalone and embedded egg and the full beef entree");
  assert.ok(lines.some(({ mrn, itemWasteCost, quantity }) => mrn === "229329.1" && itemWasteCost > 0 && quantity === 20), "Keep the non-protein marinade");
  const confirmedExtra = cafe === "Grace" && ["tuesday", "wednesday"].includes(block.days[0].key);
  assert.equal(lines.filter(({ mrn }) => mrn === "142259").length, confirmedExtra ? 2 : 1,
    "Keep both amounts only for Grace's confirmed Dec. 14 sauce quantities");
  if (confirmedExtra) {
    assert.ok(lines.some(({ mrn, itemWasteCost, quantity }) => mrn === "142259" && itemWasteCost === 0.28 && quantity === 10),
      "Keep the recipe quantity at its native sauce price as well as the separately ordered portions");
    const future = sonicGraceNonProteinLines(dailyGlobalOrderLinesForCafe(record), "2026-12-21", "Daily Global", "Grace");
    assert.equal(future.filter(({ mrn }) => mrn === "142259").length, 1, "Do not infer other weeks are additive");
  }
  assert.ok(lines.some(({ mrn, itemWasteCost, quantity }) => mrn === "142259" && itemWasteCost === 0.3 && quantity === 8));
  assert.ok(lines.some(({ mrn, itemWasteCost, costStatus }) => mrn === "177813" && itemWasteCost === 0 && /review/i.test(costStatus)), "Flag disputed kimchi cost");
  assert.ok(lines.some(({ mrn, itemWasteCost, quantity }) => mrn === "7414" && itemWasteCost === 0.02 && quantity === 10), "Use the 1-tsp prep amount, not the transfer recipe's 2 tsp");
  const board = buildTabbedPrepBoard([record], { hub: "Blueshift" });
  assert.ok(board.packout.some(({ mrn }) => mrn === "145714.3"), "Packing follows the saved order even though the transfer excludes protein");
  const wb = XLSX.read(await buildEastsideSourceWorkbook(templateBytes, record), { type: "array" });
  const out = JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets["SEA106 Blueshift"], { header: 1 }));
  assert.ok(!out.includes("145714.3") && !out.includes("48575.1"));
}
console.log("Sonic and Grace: keep ordered non-protein prep and exclude protein from Global transfers only.");

const optWeek = "2026-12-14";
const skipNessie = { ...buildOrderRecord({ cafe: "Nessie", weekStart: optWeek }), globalWeekOptOut: true };
const skipGemini = { ...buildOrderRecord({ cafe: "Gemini", weekStart: optWeek }), globalWeekOptOut: true };
const skipGrace = { ...buildOrderRecord({ cafe: "Grace", weekStart: optWeek }), globalWeekOptOut: true };
assert.deepEqual(globalWeekOptOutRoute("Nessie", optWeek), { hub: "Cricket", station: "Global" });
assert.deepEqual(globalWeekOptOutRoute("Gemini", optWeek), { hub: "Blueshift", station: "Daily Global" });
assert.deepEqual(globalWeekOptOutRoute("Day 1", optWeek), { hub: "Sonic", station: "Global" });
assert.equal(globalWeekOptOutRoute("Brazil Coffee", optWeek), null);
for (const [record, hub] of [[skipNessie, "Cricket"], [skipGemini, "Blueshift"], [skipGrace, "Blueshift"]]) {
  const board = buildTabbedPrepBoard([record], { hub });
  assert.deepEqual(board.production, []);
  assert.deepEqual(board.assembly, []);
  assert.equal(board.packout[0]?.name, "Week Opt Out");
  assert.equal(board.packout[0]?.quantity, 0);
  assert.equal(buildTabbedPrepBoard([record], { hub: hub === "Cricket" ? "Blueshift" : "Cricket" }).packout.length, 0);
  assert.equal(buildCommissaryTransfer(record).items.length, 0);
  const packet = buildPackoutPacket([record], optWeek, DEFAULT_COMMISSARY_METADATA, { selectedCafe: hub });
  assert.equal(packet.pages.length, 1);
  assert.equal(packet.pages[0].weekNotice, true);
  assert.equal(packet.pages[0].stations[0].lines[0].name, "Week Opt Out");
  assert.equal(commissaryWriteValidation([{ ...buildPackoutPacketRecord({ weekStart: optWeek, records: [record], packet, metadataVersion: OPERATIONAL_METADATA_VERSION }), packet }], { tool: "commissaryOrders" }), "");
  const incoming = buildReceivingPackoutPacket(record, optWeek, record.cafe);
  const text = Buffer.from(buildPackoutPdfBytes(incoming)).toString("latin1");
  assert.match(text, /(Week Opt Out)/);
  assert.match(text, /(Weekly Global notice)/);
}
assert.equal(buildTabbedPrepBoard([{ ...proteinTransferFixture("Nessie"), globalWeekOptOut: true }], { hub: "Cricket" }).packout.some((line) => line.weekOptOut), false);

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-15T23:00:00Z") });
const previousApiUrl = process.env.SUPABASE_URL;
const previousApiKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
process.env.SUPABASE_URL = "https://commissary-test.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic-test-key";
let dbRow = { updated_at: "2026-12-15T22:00:00Z", record_payload: { ...skipNessie, globalWeekOptOut: false, unrelated: 47 } };
const dbCalls = [];
const dbMock = mock.method(globalThis, "fetch", async (url, init) => {
  assert.equal(new URL(url).hostname, "commissary-test.invalid");
  const method = init.method || "GET";
  dbCalls.push({ method, url: new URL(url), body: init.body ? JSON.parse(init.body) : null });
  if (method === "GET") return Response.json(dbRow ? [dbRow] : []);
  if (method === "PATCH") {
    dbRow = { ...dbRow, record_payload: JSON.parse(init.body).record_payload };
    return Response.json([{ record_id: dbRow.record_payload["Record ID"] }]);
  }
  if (method === "POST") return Response.json([{ record_id: skipNessie["Record ID"] }]);
  throw Error("Unexpected mocked method: " + method);
});
try {
  const send = async (fields) => {
    const response = { status(code) { this.statusCode = code; return this; }, json(value) { return { status: this.statusCode, ...value }; } };
    return storageHandler({ method: "POST", body: { action: "setCommissaryGlobalWeekOptOut", cafe: "Nessie", weekStart: optWeek, optedOut: true, ...fields } }, response);
  };
  assert.equal((await send({ cafe: "Brazil Coffee" })).status, 400);
  assert.equal(dbCalls.length, 0);
  const originalQuantities = dbRow.record_payload.quantities;
  const saved = await send({ quantities: { injected: { friday: 80 } } });
  assert.equal(saved.status, 200, saved.message);
  assert.equal(saved.record.globalWeekOptOut, true);
  assert.equal(saved.record.unrelated, 47);
  assert.deepEqual(saved.record.quantities, originalQuantities);
  assert.equal(dbCalls.at(-1).method, "PATCH");
  assert.equal(dbCalls.at(-1).url.searchParams.get("updated_at"), "eq.2026-12-15T22:00:00Z");
  assert.equal((await send({ optedOut: false })).record.globalWeekOptOut, false);
  dbRow.record_payload = proteinTransferFixture("Nessie");
  assert.equal((await send({})).status, 409, "A marker must never hide already ordered Global items.");
  dbRow = null;
  const newRecord = await send({});
  assert.equal(newRecord.status, 200, newRecord.message);
  assert.equal(newRecord.record.Status, "Locked");
  assert.equal(newRecord.record.globalWeekOptOut, true);
  assert.equal(dbCalls.at(-1).method, "POST");
} finally {
  dbMock.mock.restore();
  mock.timers.reset();
  if (previousApiUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = previousApiUrl;
  if (previousApiKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = previousApiKey;
}
console.log("Global Intentional Skip verified: locked-week notice-only writes, exact hub routing, no transfers, and both PDFs.");

{
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-26T00:59:59Z") });
  process.env.SUPABASE_URL = "https://commissary-test.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic-test-key";
  let availability = null;
  let calls = 0;
  const mockDawson = mock.method(globalThis, "fetch", async (url, init) => {
    calls++;
    const req = new URL(url);
    assert.equal(req.hostname, "commissary-test.invalid");
    const selection = req.searchParams.get("record_id");
    if (init.method === "POST" || init.method === "PATCH") {
      const body = JSON.parse(init.body);
      const row = Array.isArray(body) ? body[0] : body;
      assert.equal(row.record_id, availabilityRecord["Record ID"]);
      if (init.method === "PATCH") assert.equal(req.searchParams.get("updated_at"), "eq.2026-11-26T00:59:59Z");
      availability = { updated_at: "2026-11-26T00:59:59Z", record_payload: row.record_payload };
      return Response.json([{ record_id: row.record_id }]);
    }
    if (selection === "eq." + availabilityRecord["Record ID"]) return Response.json(availability ? [availability] : []);
    const familyRows = dawsonRotationRecords.map((record_payload) => ({ record_id: record_payload["Record ID"], record_payload }));
    return Response.json(selection === "eq." + dawsonParent ? familyRows.slice(0, 1) : familyRows.slice(1));
  });
  const sendBody = (body) => storageHandler({ method: "POST", body }, {
    status(code) { this.code = code; return this; },
    json(value) { return { status: this.code, ...value }; },
  });
  const payload = { action: "setRoxanneDawsonItemAvailability", weekStart: "2026-11-30", itemId: hiddenRoxanneId, available: false };
  try {
    const saved = await sendBody(payload);
    assert.equal(saved.status, 200, saved.message);
    assert.deepEqual(saved.record.excludedItemIds, [hiddenRoxanneId]);
    const restored = await sendBody({ ...payload, available: true });
    assert.equal(restored.status, 200, restored.message);
    assert.deepEqual(restored.record.excludedItemIds, []);
    assert.equal((await sendBody({ ...payload, itemId: "roxanne-dawson|global|invented" })).status, 409);
    const beforeCutoff = calls;
    mock.timers.setTime(new Date("2026-11-26T01:00:00Z").valueOf());
    assert.equal((await sendBody(payload)).status, 409);
    assert.equal((await sendBody({ action: "upsertRecords", records: [availabilityRecord] })).status, 403);
    assert.equal(calls, beforeCutoff, "The cutoff and direct-write guard must not touch storage.");
  } finally {
    mockDawson.mock.restore();
    mock.timers.reset();
    if (previousApiUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = previousApiUrl;
    if (previousApiKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = previousApiKey;
  }
}

const sundayWeek = "2026-12-21";
assert.equal(deliveriesForWeek(DEFAULT_COMMISSARY_METADATA.deliveries, sundayWeek, "Cricket")[0].title, "Delivery Sunday 12/20");
assert.equal(deliveriesForWeek(DEFAULT_COMMISSARY_METADATA.deliveries, sundayWeek, "Cricket")[0].key, "friday");
assert.match(deliveriesForWeek(DEFAULT_COMMISSARY_METADATA.deliveries, "2026-12-28", "Cricket")[0].title, /Sunday 12\/27/);
assert.match(deliveriesForWeek(DEFAULT_COMMISSARY_METADATA.deliveries, "2099-12-07", "Cricket")[0].title, /Friday/);
assert.deepEqual(transferPeriod(sundayWeek), { start: "2026-12-18", end: "2026-12-24" });
for (const [week, cafe, hub, day, date] of [
  ["2026-12-14", "Nessie", "Cricket", "Friday", "2026-12-11"],
  [sundayWeek, "Nessie", "Cricket", "Sunday", "2026-12-20"],
  [sundayWeek, "Sonic", "Sonic", "Friday", "2026-12-18"],
  [sundayWeek, "Day 1", "Blueshift", "Friday", "2026-12-18"],
]) {
  const deli = emptyDeliOrder(week);
  const choice = deliCycleForWeek(week).items[0];
  deli.items[choice.mrn] = { ...choice, item: choice.name, portion: "1 sandwich", itemWasteCost: 3 };
  deli.quantities[choice.mrn] = { friday: 7, monday: 11, wednesday: 13 };
  const record = buildOrderRecord({ cafe, weekStart: week, deli });
  const before = structuredClone(record);
  const prepProgress = buildPrepProgressRecord({ weekStart: week, hub, completed: { friday: [greenPeas.id] } });
  assert.deepEqual(prepProgress.completed.friday, [greenPeas.id]);
  assert.deepEqual(prepProgress.completed.sunday, []);
  if (hub !== "Blueshift") {
    const board = buildTabbedPrepBoard([record], { hub });
    assert.ok(board.production.some((line) => Number(line.friday) > 0));
    assert.ok(board.assembly.some((line) => Number(line.friday) > 0));
    assert.ok(board.packout.some((line) => line.friday === 7));
  }
  const packet = buildPackoutPacket([record], week, DEFAULT_COMMISSARY_METADATA, { selectedCafe: hub });
  assert.deepEqual(packet.pages.map((p) => [p.deliveryKey, p.deliveryDay, p.stations[0].lines[0].quantity]), [["friday", day, 7], ["monday", "Monday", 11], ["wednesday", "Wednesday", 13]]);
  assert.equal(packet.pages[0].deliveryDate, date);
  assert.equal(buildReceivingPackoutPacket(record, week, cafe).pages[0].deliveryDate, date);
  const saved = { ...buildPackoutPacketRecord({ weekStart: week, records: [record], packet, metadataVersion: OPERATIONAL_METADATA_VERSION }), packet };
  assert.equal(commissaryWriteValidation([saved], { tool: "commissaryOrders" }), "");
  const stale = structuredClone(saved);
  stale.packet.pages[0].deliveryDay = day === "Sunday" ? "Friday" : "Sunday";
  assert.match(commissaryWriteValidation([stale], { tool: "commissaryOrders" }), /invalid cafe, delivery/);
  const book = buildCommissaryBomWorkbook([record], week, DEFAULT_COMMISSARY_METADATA, { hub });
  assert.ok(book.SheetNames.includes(day + " Delivery Map"));
  assert.match(book.Sheets[day + " Delivery Map"].A1.v, new RegExp(day + " 12/" + Number(date.slice(-2))));
  assert.deepEqual(record, before);
}
const sundayNoticeRecord = { ...buildOrderRecord({ cafe: "Nessie", weekStart: sundayWeek }), globalWeekOptOut: true };
const sundayNotice = buildPackoutPacket([sundayNoticeRecord], sundayWeek, DEFAULT_COMMISSARY_METADATA, { selectedCafe: "Cricket" });
assert.deepEqual(sundayNotice.pages.map((p) => [p.deliveryDate, p.weekNotice]), [["2026-12-20", true]]);
assert.equal(commissaryWriteValidation([{ ...buildPackoutPacketRecord({ weekStart: sundayWeek, records: [sundayNoticeRecord], packet: sundayNotice, metadataVersion: OPERATIONAL_METADATA_VERSION }), packet: sundayNotice }], { tool: "commissaryOrders" }), "");
const sundayMixed = structuredClone({ ...mixedReceiving, weekStart: sundayWeek });
const dawsonSalad = Object.values(sundayMixed.roxanneDawson.items).find(({ source }) => source === "composedSalad");
sundayMixed.roxanneDawson.quantities[dawsonSalad.id].friday = 3;
assert.ok(incomingRows(sundayMixed).some((line) => line.sourceCafe === "Dawson" && line.date === "2026-12-18"));
assert.ok(incomingRows(sundayMixed).some((line) => line.sourceCafe === "Cricket" && line.date === "2026-12-20"));
assert.ok(!incomingRows(sundayMixed).some((line) => line.sourceCafe === "Cricket" && line.date === "2026-12-18"));
console.log("Cricket Sunday delivery verified across cutoff, previous and future weeks, unchanged order buckets, hub packet validation and mixed-source receiving.");


{
  const cafe = "Roxanne Coffee";
  const weekStart = "2026-12-28";
  const id = "roxanne-dawson|composedSalad|198522";
  const popupId = "roxanne-dawson|global|999";
  const salad = { id, source: "composedSalad", name: "Dawson salad fixture", mrn: "198522", itemWasteCost: 2 };
  const popup = { id: popupId, source: "global", name: "Dawson Pop-Up fixture", mrn: "999", itemWasteCost: 3 };
  const roster = { weekStart, items: [salad, popup] };
  const roxanneDawson = normalizeRoxanneDawsonOrder({}, roster);
  const keys = ["monday", "tuesday", "wednesday", "thursday", "friday-service"];
  roxanneDawson.quantities[id] = Object.fromEntries(keys.map((key, i) => [key, i + 1]));
  roxanneDawson.quantities[popupId].tuesday = 8;
  const freshFive = emptyFreshFiveOrder(cafe, weekStart);
  const item = Object.values(freshFive.items).find(({family}) => family === "sandwich");
  freshFive.serviceDayQuantities[item.id] = { monday: 2, tuesday: 3, wednesday: 5, thursday: 7, friday: 11 };
  const soupId = "roxanne-soup|friday|1|163498";
  const soupItem = { id: soupId, name: "Friday soup fixture", mrn: "163498", menu: "AMZ: Cafe Express Soup", portion: "190 fl oz", orderUnit: "6 qt bain", sourcePortion: "10 fl oz", sourceItemWasteCost: 1, itemWasteCost: 19, serviceDay: "friday", serviceDayLabel: "Friday", delivery: "wednesday", slot: 1 };
  const roxanneSoup = { version: 3, items: { [soupId]: soupItem }, quantities: { [soupId]: { wednesday: 0.5 } } };
  const protein = COMMISSARY_ORDER_ITEMS.find(({mrn}) => mrn === "63167.8");
  const saved = buildOrderRecord({ cafe, weekStart, roxanneDawson, roxanneSoup, freshFive, quantities: { [protein.id]: { friday: 1 } } });
  assert.equal(validateBeforeCutoff([saved]), "");
  const invalid = structuredClone(saved);
  invalid.roxanneDawson.quantities[id]["friday-service"] = 0.5;
  assert.match(validateBeforeCutoff([invalid]), /whole items/);
  const unchanged = JSON.stringify(saved);
  const dc = buildTabbedPrepBoard([saved], {hub:"Dawson"});
  for (const phase of ["production","assembly","packout"]) {
    assert.equal(dc[phase].length, 1);
    assert.deepEqual(keys.map(k=>dc[phase][0][k]), [1,2,3,4,5]);
  }
  const cricket = buildTabbedPrepBoard([saved], {hub:"Cricket"});
  assert.ok(!cricket.packout.some(row=>row.mrn==="198522"));
  const sandwich = cricket.packout.find(row=>row.mrn===item.mrn);
  assert.deepEqual(keys.map(k=>sandwich[k]), [2,3,5,7,11]);
  assert.equal(sandwich.friday, 0);
  assert.equal(cricket.packout.find(row=>row.mrn==="163498")["friday-service"], 0.5);
  assert.equal(cricket.packout.find(row=>row.mrn==="63167.8").friday, 1);
  const receiving = buildReceivingPackoutPacket(saved, weekStart, cafe);
  assert.equal(receiving.pages.find(p=>p.deliveryKey==="friday").deliveryDate, "2026-12-27");
  const friday = receiving.pages.find(p=>p.deliveryKey==="friday-service");
  assert.equal(friday.deliveryDate, "2027-01-01");
  const fridayLines = friday.stations.flatMap(g=>g.lines);
  assert.equal(fridayLines.find(l=>l.mrn==="198522").sourceCafe, "Dawson");
  assert.equal(fridayLines.find(l=>l.mrn==="163498").sourceCafe, "Cricket");
  assert.equal(fridayLines.find(l=>l.mrn===item.mrn).sourceCafe, "Cricket");
  assert.equal(buildRoxanneDawsonTransfer(saved).items.find(l=>l.mrn==="198522").quantity, 15);
  assert.equal(roxanneSoupOrderLines(saved)[0].wednesday, 0.5);
  const legacy = normalizeRoxanneDawsonOrder({items:{[id]:salad},quantities:{[id]:{monday:10}}},roster);
  assert.equal(legacy.items[id].sameDay, undefined);
  assert.equal(legacy.quantities[id].monday, 10);
  const before = buildOrderRecord({cafe,weekStart:"2026-12-21",roxanneDawson:legacy,roxanneSoup});
  assert.equal(buildTabbedPrepBoard([before],{hub:"Dawson"}).packout.length,0);
  assert.equal(buildTabbedPrepBoard([before],{hub:"Cricket"}).packout.find(l=>l.mrn==="163498").wednesday,0.75);
  for (const hub of ["Dawson","Cricket"]) {
    const board=hub==="Dawson"?dc:cricket;
    const progress=buildPrepProgressRecord({weekStart,hub,completed:{"friday-service":[board.packout[0].id]}});
    assert.equal(commissaryWriteValidation([progress], {tool:"commissaryOrders"}),"");
    const workbook=buildCommissaryBomWorkbook([saved],weekStart,DEFAULT_COMMISSARY_METADATA,{hub});
    assert.ok(workbook.SheetNames.includes("Service Friday Delivery Map"));
    const fridayRows=BOM_XLSX.utils.sheet_to_json(workbook.Sheets["Service Friday Delivery Map"],{header:1});
    assert.ok(fridayRows.some((row)=>row[3]===(hub==="Dawson"?"198522":"163498")));
    const packet=buildPackoutPacket([saved],weekStart,DEFAULT_COMMISSARY_METADATA,{selectedCafe:hub});
    const packetRecord={...buildPackoutPacketRecord({weekStart,records:[saved],packet,metadataVersion:OPERATIONAL_METADATA_VERSION}),packet};
    assert.equal(commissaryWriteValidation([packetRecord],{tool:"commissaryOrders"}),"");
  }
  assert.equal(JSON.stringify(saved),unchanged);
  console.log("Roxanne weekday delivery verified: dates, hub splits, order and completion validation, packet receipts, legacy quantities, and transfer totals.");
}

{
  const weekStart = "2026-12-28";
  const cafe = "Roxanne Coffee";
  const parent = "rotation|2026-12-28|North|Dawson";
  const header = {"Record ID":parent,"Record Type":"Rotation Header",Status:"Submitted"};
  const items = [
    {"Record ID":parent+"|global", "Parent Record ID":parent, Status:"Submitted","Station Key":"global","Menu Item / Selection":"Same-day Global fixture",MRN:"12345",Portion:"1 each","True Cost":4},
    {"Record ID":parent+"|carvery", "Parent Record ID":parent, Status:"Submitted","Station Key":"carvery","Menu Item / Selection":"Same-day Carvery fixture",MRN:"12346",Portion:"1 each","True Cost":3},
  ];
  const projection = buildRoxanneDawsonProjection([header,...items],weekStart);
  const order = normalizeRoxanneDawsonOrder({},projection);
  const [item,carvery] = Object.values(order.items);
  assert.equal(item.id,"roxanne-dawson|global|12345");
  assert.deepEqual(Object.keys(order.quantities[item.id]),["tuesday","wednesday","thursday"]);
  assert.deepEqual(roxanneDawsonDeliveryKeysForItem(carvery),["tuesday","wednesday","thursday"]);
  order.quantities[item.id] = {tuesday:2,wednesday:3,thursday:5};
  order.quantities[carvery.id].thursday = 1;
  const record = buildOrderRecord({cafe,weekStart,roxanneDawson:order});
  assert.equal(validateBeforeCutoff([record]),"");
  const wrongDay = structuredClone(record);
  wrongDay.roxanneDawson.quantities[item.id].monday = 1;
  assert.match(validateBeforeCutoff([wrongDay]),/allowed date/);
  const fractional = structuredClone(record);
  fractional.roxanneDawson.quantities[carvery.id].thursday = 1.5;
  assert.match(validateBeforeCutoff([fractional]),/whole items/);
  const packet = buildReceivingPackoutPacket(record,weekStart,cafe);
  assert.deepEqual(packet.pages.map(p=>p.deliveryDate),["2026-12-29","2026-12-30","2026-12-31"]);
  assert.deepEqual(packet.pages.map(p=>p.stations.flatMap(g=>g.lines).find(l=>l.mrn==="12345").quantity),[2,3,5]);
  assert.ok(packet.pages.every(p=>p.stations.flatMap(g=>g.lines).every(l=>l.sourceCafe==="Dawson")));
  const transfer=buildRoxanneDawsonTransfer(record);
  assert.equal(transfer.departingProfitCenter,"28675");
  assert.equal(transfer.items.find(l=>l.mrn==="12345").quantity,10);
  const legacy=normalizeRoxanneDawsonOrder({items:{[item.id]:projection.items[0]},quantities:{[item.id]:{monday:7,wednesday:4}}},projection);
  assert.deepEqual(legacy.quantities[item.id],{friday:0,monday:7,wednesday:4});
  assert.equal(legacy.items[item.id].sameDay,undefined);
  const earlier=normalizeRoxanneDawsonOrder({}, {...projection,weekStart:"2026-12-21"});
  assert.deepEqual(roxanneDawsonDeliveryKeysForItem(earlier.items[item.id]),["monday","wednesday"]);
  const availability = { "Record ID": "rotation|2026-12-28|North|Dawson-roxanne-items", excludedItemIds:[item.id] };
  const hidden = buildRoxanneDawsonProjection([header,...items,availability],weekStart);
  assert.ok(!hidden.items.some(x=>x.id===item.id));
  assert.deepEqual(normalizeRoxanneDawsonOrder(record.roxanneDawson,hidden).quantities[item.id],{tuesday:2,wednesday:3,thursday:5});
  console.log("Roxanne Pop-Up verified: submitted Dawson choices, Tuesday–Thursday same-day packet, exact order/transfer totals, and unchanged legacy runs.");
}
