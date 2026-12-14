import assert from "node:assert/strict";
import {
  buildOperationalMetadataRecord,
  DEFAULT_OPERATIONAL_METADATA,
  isApprovedOperationalMetadataRecord,
  resolveOperationalMetadata,
} from "../src/shared/operationalMetadata.js";

const record = buildOperationalMetadataRecord(new Date("2026-10-28T12:00:00Z"));
assert.equal(isApprovedOperationalMetadataRecord(record), true);
assert.equal(resolveOperationalMetadata([record]).source, "supabase");
assert.equal(resolveOperationalMetadata([]).source, "fallback");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.orderItems.length, 41);
assert.equal(DEFAULT_OPERATIONAL_METADATA.metadataVersion, 63);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.cafeTasting, {
  menuSource: "supabase.recipe_items through /api/recipe-library",
  menuScope: "all visible menus",
  entreeSelector: "Entree category only",
  itemTwoThroughFourSelectors: "Side and Extension categories only",
  targetWeight: "sum of selected Supabase portion weights in ounces",
  incompleteWeightBehavior: "never present or submit a partial target weight",
});
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliveryLabeling, {
  version: 2,
  effectiveWeek: "2026-12-07",
  primaryFormat: "Delivery {weekday} {M/D}",
  secondaryFormat: "{service weekday and M/D or dated service range} service",
  scope: "every commissary ordering station and prep-board delivery control",
  historicalWeeks: "preserve legacy labels before effective week",
  dailyGlobalCadence: { mondayService: "prior-friday", tuesdayService: "monday", wednesdayService: "tuesday", thursdayService: "wednesday", fridayService: "thursday" },
});
assert.equal(DEFAULT_OPERATIONAL_METADATA.sharedMenuSource.version, "menuworks-authoritative-2026-11-25");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.sharedMenuSource.menus.map(({ rows }) => rows), [165, 57, 70]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.neighborhoodRotations.roxannePopUp.serviceDays, ["Tuesday", "Wednesday", "Thursday"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.neighborhoodRotations.dawsonWarehouseMenu.sourceFileId, "file_0000000078e881fd9d8e35108457828f");
assert.equal(DEFAULT_OPERATIONAL_METADATA.neighborhoodRotations.dawsonWarehouseMenu.generation, "in-place-text-substitution-for-submitted-selections");
assert.match(DEFAULT_OPERATIONAL_METADATA.neighborhoodRotations.dawsonWarehouseMenu.enrichment, /exact MRN match for SSMT item name, description and linked regional price; Menu Library calories/);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.neighborhoodRotations.dawsonWarehouseMenu.pricingAreaMapping, { North: "SEA", South: "SEA", East: "SEA", LAX: "LAX", SNA3: "SNA" });
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.neighborhoodRotations.dawsonWarehouseMenu.unmatchedMrnBehavior, { itemName: "operator-authored Neighborhood Rotation name", description: "ENTER DESCRIPTION HERE", calories: "KCALS", price: "PRICE" });
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.items.length, 41);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.legacyItems.length, 41);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.source.effectiveDate, "2026-11-16");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.catalogSelection, "service-week-effective-date");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.culinaryProfiles.length, 41);
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.culinaryProfiles.every((profile) => profile.profileVersion === 1 && profile.identity?.mrn && profile.identity?.portion && profile.reviewStatus === "Needs review" && profile.cuisineMoniker === "Unknown" && (profile.provenance?.sourceSha256 || profile.provenance?.sourceRecord)));
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.source.sha256, "42E2DF61F1B97489ED2B9F27B81C86100B7D404E649099840829B23F76BB80F4");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.transferCatalogEnabled, true);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.retiredOrderItems.length, 13);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.previousItems.length, 41);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarCosting.categoryOrder, ["Leafy Greens", "Vegetables", "Proteins", "Cheeses", "Crunchy Toppers", "Dressings"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.grillProgram.anchorWeekStart, "2026-11-16");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.grillProgram.cycleLengthWeeks, 6);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.grillProgram.coreStartWeekByCafe.Atlas, "2026-11-09");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.grillProgram.eligibleCafes, ["Cricket", "Nessie", "Dawson", "Atlas", "Bingo", "Grace", "Blueshift", "Sonic", "Astra", "Day 1", "Nitro", "Re:Invent"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.grillInterface, {
  density: "compact",
  contentPolicy: "complete",
  setLayout: "two-column-desktop",
  deliveryControls: "always-visible",
  coreItems: "permanent-optional-whole-item-quantities",
  sectionLayout: "single-section-lto-before-core",
});
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliCatalog.menu, "AMZ: Deli Core");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliCatalog.items.length, 21);
assert.equal(new Set(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliCatalog.items.map(({ mrn }) => mrn)).size, 21);
assert.deepEqual(
  DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliCatalog.unsupported.map(({ mrn }) => mrn),
  ["234913"],
);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliCatalog.itemSource, "supabase.recipe_items");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliCatalog.recipeDocumentSource, "supabase.recipe_item_documents");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliProgram.anchorWeekStart, "2026-11-16");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliProgram.cycleLengthWeeks, 4);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliProgram.cycleWeeks.map(({ items }) => items.length), [5, 6, 5, 6]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliProgram.standingOrderItemMrns, ["37394.7"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.standingOrderPolicy.catalogUpdatesNeverRewriteSavedOrders, true);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.saladBarWholeUnitPolicy.grandfatherExistingSplitQuantities, true);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliProgram.eligibleCafes, ["Cricket", "Nessie", "Dawson", "Blueshift", "Sonic", "Dynamo", "Gemini", "Eclipse", "Odyssey", "Doppler", "Day 1", "Re:Invent", "Brazil Coffee", "Roxanne Coffee", "Arizona Coffee", "Zoka Coffee", "Grace"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepHubs.map(({ key }) => key), ["Cricket", "Sonic", "Blueshift"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepAccess, { hubSitesOnly: true, selectedCafeBindsHub: true, allowedSites: ["Cricket", "Sonic", "Blueshift"] });
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.stationAccess.Grace, ["global", "dailyGlobal", "grill", "deli", "composedSalads"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hiddenStationAccess, { Gemini: ["saladBar"], Eclipse: ["saladBar"], Odyssey: ["saladBar"], Atlas: ["freshFive"] });
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.leoSites.hiddenSaladBar.active, false);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.leoSites.includedHandFruit.mrn, "1638.1");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.stationAccess.Dynamo, ["deli"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Cricket.saladBar, ["Cricket", "Nessie", "Dawson", "Frontier", "Roxanne Coffee"]);
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.stationAccess["Roxanne Coffee"].includes("saladBar"));
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Cricket.deli, ["Cricket", "Nessie", "Dawson", "Brazil Coffee", "Roxanne Coffee", "Zoka Coffee"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Cricket.breakfast, ["Brazil Coffee", "Roxanne Coffee", "Zoka Coffee"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Sonic.deli, ["Sonic", "Blueshift", "105", "Dynamo", "Gemini", "Eclipse", "Odyssey", "Grace"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Blueshift.deli, ["Doppler", "Day 1", "Re:Invent", "Arizona Coffee"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProgram.anchorWeekStart, "2026-11-16");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProgram.cycleLengthWeeks, 6);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProgram.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items }) => items)).length, 258);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProgram.extensionsIncluded, false);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalInterface, {
  menuSelection: "one-per-week",
  entreeSlots: 3,
  sideSlots: 4,
  sauceSlots: 2,
  subrecipes: "automatic-from-recipe",
  deliveryQuantities: "whole-portions",
});
assert.equal(DEFAULT_OPERATIONAL_METADATA.metadataVersion, 63);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProductionPolicy.version, 5);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProductionPolicy.format, "normalized-components-v1");
const chickenPalakOverride = DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProductionPolicy.rules["global|amz-balti|212486.3|1-serving-s"].effectiveOverrides[0];
assert.equal(chickenPalakOverride.effectiveWeek, "2026-12-07");
assert.deepEqual(chickenPalakOverride.outputs.filter(({ name }) => ["Palak Chicken Marinade", "Chicken Palak Sauce"].includes(name)).map(({ name, quantity, unit }) => ({ name, quantity, unit })), [
  { name: "Palak Chicken Marinade", quantity: 0.5, unit: "fluid ounce" },
  { name: "Chicken Palak Sauce", quantity: 8, unit: "fluid ounce" },
]);
assert.equal(chickenPalakOverride.transferOutputs.some(({ glCode }) => ["4111003", "4111004"].includes(glCode)), false);
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProductionPolicy.rules["global|amz-porto|121026|1-piece"].components.some(({ mrn, channels }) => mrn === "120715" && channels.includes("outputs") && channels.includes("transferOutputs")));
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProductionPolicy.rules["global|amz-smokehouse-bbq|5365.6|5-ounce"].mode, "in-unit");
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProductionPolicy.excludedRecipeMrns.includes("60487"));
assert.equal(Object.values(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalProductionPolicy.rules).flatMap(({ components }) => components).some(({ mrn }) => mrn === "60487"), false);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.packoutPacket.format, "pdf");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.packoutPacket.emailDelivery, false);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.stationOrder, ["Salad Bar", "Composed Salads", "Everest Composed Salads", "Soups", "Flatbreads", "Breakfast", "Deli", "Grill", "Daily Global", "Global"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.workbookVersion, 5);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.productionGrouping, ["Vegetable Production", "Sauces", "Meat Production", "Stocking"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.deliPhaseContract, {
  effectiveWeek: "2026-12-14",
  production: "all-recipe-components",
  assembly: "all-recipe-components-and-finished-sandwich-assembly",
  packout: "finished-sandwich-each-counts-by-item-and-receiving-cafe-only",
  transfer: "all-costed-recipe-components",
  standingOrders: "projection-only; preserve-all-saved-quantities",
});
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.visibleWorkbookColumns, ["Ingredient / item", "Total quantity", "Order unit", "Production section", "Finished dish"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.finishedItemTabletCounts, { stations: ["Deli", "Breakfast"], placement: "before-component-prep", completion: "shared-touch-check" });
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.tabbedBoard.activeFromServiceWeek, "2026-11-30");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.tabbedBoard.packoutCheckersByHub, { Cricket: ["MC", "SM", "DC", "JG", "AN"], Sonic: ["BH", "GM"], Blueshift: ["BW", "BP", "JD", "AG"] });
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.tabbedBoard.packoutCheckerScope, "each-cafe-and-station-group-with-shared-completable-state");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.purchasedPackaging.slicedDeliCheese, "half-pack-increments-one-half-pack-per-up-to-30-orders");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.componentProductionPolicy.leoSitePolicy.cafes, ["Gemini", "Odyssey", "Eclipse"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepBoard.version, 3);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepBoard.cricketLegacyExceptionWeek, "2026-11-30");
assert.match(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.prepProjection, /recipe-components.*assembly.*each-packout/i);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.freshFiveProgram.tabbedPrepBoardProjection, "sandwiches-as-deli; salads-as-salad-bar; never-a-standalone-fresh-five-station");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.freshFiveProgram.cricketOfferingExclusions, [
  { mrn: "159013.1", name: "Black Bean Burger", effectiveWeek: "2026-12-07" },
  { mrn: "9268.7", name: "Blackened Chicken Caesar Wrap", effectiveWeek: "2026-12-07" },
]);
assert.match(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.freshFiveProgram.standingOrderRule, /saved order.*positive.*no canonical recipe row is deleted/i);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.freshFiveProgram.dailyServiceCadence, {
  effectiveWeek: "2026-12-07",
  cafes: ["Cricket", "Nessie", "Brazil Coffee", "Roxanne Coffee"],
  serviceDays: [
    { key: "monday", label: "Monday", delivery: "friday" },
    { key: "tuesday", label: "Tuesday", delivery: "monday" },
    { key: "wednesday", label: "Wednesday", delivery: "monday" },
    { key: "thursday", label: "Thursday", delivery: "wednesday" },
    { key: "friday", label: "Friday", delivery: "wednesday" },
  ],
  physicalDeliveryRuns: ["Friday", "Monday", "Wednesday"],
  aggregationRule: "Monday service to Friday delivery; Tuesday-Wednesday service to Monday delivery; Thursday-Friday service to Wednesday delivery",
  packoutDisplay: "delivery total with service-day quantities in parenthetical subtext",
});
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.orderPersistence, { mode: "autosave", debounceMs: 800, transport: "top-level-patch", trigger: "every-selection-and-quantity-edit", partialDrafts: true, standingOrderReductionConfirmation: true, manualSaveRequired: false });
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.productionVolumeRounding, {
  incrementGallons: 0.25,
  effectiveWeek: "2026-11-30",
  direction: "up",
  scope: "tabbed-production-board; each-cafe-each-delivery",
  appliesTo: "vegetable-production; sauces; Salad Bar proteins; established explicit/count/global conversions",
  exceptions: "non-Salad-Bar meat and seafood; package units; finished item counts",
  transferCosting: "recipe-native component cost multiplied by rounded production equivalent",
  unpricedRecipeComponents: "display-rounded-without-invented-component-cost",
});
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.grillVolumeDisplay.handScoopedAvocado, "4-number-16-scoops-per-cup");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.grillVolumeDisplay.preparedVegetableOuncesPerCup, 4);
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.grillVolumeDisplay.preparedVegetableMrns.includes("77960.2"));
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.grillVolumeDisplay.preparedVegetableMrns.includes("81315"));
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.grillVolumeDisplay.preparedVegetableMrns.includes("19294.11"));
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.grillVolumeDisplay.displayScope, "prep-list-only");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.grillVolumeDisplay.transferAndGlQuantities, "recipe-native-units-rounded-to-production-yield-from-2026-11-30");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.globalPrepDisplayPolicy.version, 2);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.globalPrepDisplayPolicy.scope, "prep-list-and-tabbed-production-board");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.globalPrepDisplayPolicy.transferAndGlQuantities, "recipe-native-units-rounded-to-production-yield-from-2026-11-30");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.globalPrepDisplayPolicy.packageRules.find(({ mrn }) => mrn === "8061").trueCostEach, 6);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.globalPrepDisplayPolicy.packageRules.find(({ mrn }) => mrn === "8061").poundsPerPackage, 2.5);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.globalPrepDisplayPolicy.cutProduceCupsPerEach["96597"], 2);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.globalPrepDisplayPolicy.cutProduceCupsPerEach["50595"], 4);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.autoReload.intervalSeconds, 15);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.autoReload.pendingWriteProtection, "newer-local-progress-until-supabase-readback");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.componentProductionPolicy.version, 6);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.componentProductionPolicy.globalInUnitRice, "all-jasmine-rice-excluded-from-prep-and-transfer");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.generatedCompletionIds, "validated dynamic prep identifiers persisted for all hubs");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneDawsonIntegration.effectiveWeek, "2026-11-30");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneDawsonIntegration.prepProjection, "excluded; Dawson is not a commissary prep hub");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneDawsonIntegration.transferWorkbook, { cricketSheet: "SEA20 Cricket", dawsonSheet: "SEA27 Dawson" });
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.effectiveWeek, "2026-11-30");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.soup.orderingUnit, "6-quart-bains-in-0.5-bain-increments");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.soup.bainFluidOunces, 190);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.soup.destinationControls, "none");
assert.match(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.soup.selectionRule, /automatically projects to both Roxanne and Brazil/i);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.soup.costUnavailableMrns, ["62071.1", "62082.2"]);
assert.match(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.soup.costUnavailableBehavior, /visible.*disabled/i);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.flatbread.cycleLengthWeeks, 6);
assert.equal(Object.keys(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.roxanneCricketPrograms.flatbread.items).length, 12);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.transferToolContract.s4Description, "item for finished dish MRN, concise to 50 characters");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.neighborhoodRotations.dawsonMobyPopUp, {
  status: "retired",
  retiredVersion: "2026.11.20.001-dawson-moby-popup-retired",
  plannerVisibility: "removed-all-weeks",
  submissionRequirement: false,
  mobyCafeProjection: false,
  historicalRecords: "preserved-read-only",
  roxannePopUpIntegration: "preserved",
});
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.globalPrepDisplayPolicy.conditionalNativeWeightMrns, ["84052", "49473", "76662"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.packoutPacket.version, 4);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.dailyPrepLists, { friday: "Monday service", monday: "Tuesday-Wednesday service", wednesday: "Thursday-Friday service" });
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.exactMrnRollup, true);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.deliveryMapExactMrnRollup, "cafe-station-compatible-unit");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.vegetableProductionNames, "singular-and-plural-produce-names");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.costsVisible, false);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.deliveryMapGrouping, "cafe-station-item");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.grillUnitSuppliedItems, ["brioche buns", "black bean burgers", "grilled chicken breast", "salt kosher"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.componentProductionPolicy.grillUnitSuppliedComponents, ["170538", "144591.1", "7411"]);
assert.match(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepInterface.massDisplay, /deli-protein-ounces-converted-to-pounds/);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Cricket.global, ["Cricket", "Nessie", "Dawson", "Frontier"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Sonic.global, []);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Blueshift.global, ["Bingo", "Grace", "Sonic", "Blueshift", "105", "Everest", "Astra", "Doppler", "Day 1", "Nitro", "Re:Invent"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.hubRouting.Blueshift.dailyGlobal, ["Gemini", "Eclipse", "Odyssey", "Sonic", "Bingo", "Grace", "Blueshift", "Astra", "Everest"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalProgram.anchorWeekStart, "2026-11-30");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalProgram.cycleLengthWeeks, 2);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.twoTwoTwoGlobalProgram.anchorWeekStart, "2026-12-07");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.twoTwoTwoGlobalProgram.cycleLengthWeeks, 12);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.twoTwoTwoGlobalProgram.menuSequence, ["AMZ: Taco Total", "AMZ: Balti", "AMZ: House of Teriyaki", "AMZ: Porto", "AMZ: Cypress", "AMZ: Bibimbowl"]);
assert.match(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.productionScope, /recipe-reviewed.*Bibimbowl.*omits unit rice and proteins/i);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.plateContentsVisibility, "shown-beneath-each-protein-option");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.weeklyOrderPlacement, "before-all-stations");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.version, 7);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.twoDayBuilderCafes, ["Sonic", "Blueshift", "Grace", "Bingo"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.twoDayBuilderSlots, { entrees: 3, sides: 4, sauces: 2 });
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.selectableCafes.includes("Everest"));
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.everest.prescribedSides.map(({ mrn }) => mrn), ["5354.11", "17425.2"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.weekdayServiceCafes, ["Sonic", "Blueshift", "Grace", "Bingo", "Astra", "Everest"]);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.prescribedWeekdayServiceCafes, ["Gemini", "Eclipse", "Odyssey"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.prescribedCycleAnchor, "2026-11-30");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.retentionPolicy.retainedServiceWeeks, 6);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.nashvilleSaucePortion, { finishedMrn: "107374.35", sauceMrn: "120180.3", quantity: 1.5, unit: "tbsp", effectiveWeek: "2026-11-30" });
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.dailyGlobalInterface.weekdayRotationContinuity, "Friday block continues on the following Monday");
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.prepBoardProductionUnits, { version: 3, effectiveWeek: "2026-11-30", displayIncrementGallons: 0.25, rounding: "always-up", scope: "tabbed-production-assembly-packout-phases-all-cafes-all-weeks", volumeRows: "all non-finished-item production assembly and packout", finishedEachItems: "sandwiches; flatbreads; composed salads; garden salads; breakfast sandwiches and burritos; wraps", transferReconciliation: "preserve recipe-native component quantities units costs and GL codes" });
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.preparedFoodsRecipeProjection.runtimeDataReads, 0);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.globalUnitResponsibility.excludedAlaCarteItem.mrn, "165741.34");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.testWeek.deliveries.length, 7);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.breakfastProgram.items.length, 28);
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.breakfastProgram.items.some(({ mrn }) => mrn === "17350.24"));
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.breakfastProgram.eligibleCafes, ["Brazil Coffee", "Roxanne Coffee", "Arizona Coffee", "Zoka Coffee"]);
assert.equal(DEFAULT_OPERATIONAL_METADATA.transferTool.units.length, 29);
assert.deepEqual(DEFAULT_OPERATIONAL_METADATA.transferTool.reviewableExport, {
  preparedFoodsFallback: "mandatory-4111011-when-automatic-gl-is-unavailable",
  blankGlRows: "never",
  operatorConfirmation: "required-before-export-when-cost-or-gl-needs-verification",
  workbookTreatment: "highlight-entire-review-row-pastel-amber",
  missingCostAmount: "export-as-zero-for-verification; never-invent-cost",
});
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.receivingCafes.length, 23);
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.componentProductionPolicy.effectiveDate, "2026-11-16");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.grillInterface.coreItems, "permanent-optional-whole-item-quantities");
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.departingUnit.profitCenter, "22472");
assert.equal(DEFAULT_OPERATIONAL_METADATA.transferTool.units.find(({ cafe }) => cafe === "Dawson").profitCenter, "28675");
assert.equal(DEFAULT_OPERATIONAL_METADATA.transferTool.units.find(({ cafe }) => cafe === "Commissary").profitCenter, "22472");
const expectedCommissaryProfitCenters = {
  Nessie: "30159",
  Cricket: "22472",
  Dawson: "28675",
  Sonic: "62102",
  Blueshift: "56746",
  Bingo: "53170",
  Grace: "53172",
  Everest: "30911",
  Dynamo: "61755",
  Gemini: "53169",
  Astra: "62844",
  Eclipse: "62100",
  Odyssey: "54245",
  Doppler: "30786",
  "Day 1": "30871",
  Nitro: "51641",
  "Re:Invent": "47622",
  "Brazil Coffee": "30783",
  "Roxanne Coffee": "28671",
  "Arizona Coffee": "28672",
  "Zoka Coffee": "28676",
  Atlas: "35983",
  Frontier: "53166",
};
for (const receiver of DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.receivingCafes) {
  assert.equal(receiver.profitCenter, expectedCommissaryProfitCenters[receiver.name]);
  assert.equal(
    receiver.profitCenter,
    DEFAULT_OPERATIONAL_METADATA.transferTool.units.find(({ cafe }) => cafe === receiver.name)?.profitCenter,
    `${receiver.name} must resolve its Commissary receiving profit center from the shared transfer-unit metadata.`,
  );
}
assert.ok(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.orderItems.every((item) => item.transferGlCode));
assert.equal(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.transferToolContract.glAccountSource, "transferTool.glAccounts");
const changed = structuredClone(record);
changed.transferTool.maxIngredientLines = 451;
assert.equal(isApprovedOperationalMetadataRecord(changed), false);
console.log("Operational metadata verification passed.");
