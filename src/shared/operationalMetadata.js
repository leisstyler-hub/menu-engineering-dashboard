import { CAFE_UNITS } from "./cafeUnits.js";
import { CAFE_PROFIT_CENTERS } from "../features/transfer-tool/cafeProfitCenters.js";
import { S4_GL_ACCOUNTS } from "../features/transfer-tool/s4GlAccounts.js";
import {
  COMMISSARY_DEPARTING_UNIT,
  COMMISSARY_LEGACY_ORDER_ITEMS,
  COMMISSARY_ORDER_ITEMS,
  COMMISSARY_PREVIOUS_ORDER_ITEMS,
  COMMISSARY_RETIRED_ORDER_ITEMS,
  SALAD_BAR_CATEGORY_ORDER,
  SALAD_BAR_CULINARY_PROFILE_MANIFEST,
  SALAD_BAR_COST_SOURCE,
  SALAD_BAR_PACKAGE_OVERRIDE_SOURCE,
} from "../features/commissary-ordering/commissaryCatalog.js";
import { DEFAULT_COMMISSARY_METADATA } from "../features/commissary-ordering/commissaryMetadata.js";
import { GRILL_LTO_PROGRAM } from "../features/commissary-ordering/grillLtoCatalog.js";
import { DELI_CORE_SELECTED_CATALOG } from "../features/commissary-ordering/deliCoreCatalog.js";
import { DELI_ORDERING_PROGRAM } from "../features/commissary-ordering/deliCycleCatalog.js";
import { GLOBAL_ORDERING_PROGRAM } from "../features/commissary-ordering/globalCycleCatalog.js";
import { GLOBAL_COMMISSARY_PRODUCTION } from "../features/commissary-ordering/globalProductionCatalog.js";
import { BREAKFAST_ORDERING_PROGRAM } from "../features/commissary-ordering/breakfastCatalog.js";
import { DAILY_GLOBAL_ORDER_VERSION, DAILY_GLOBAL_PROGRAM, EVEREST_DAILY_GLOBAL_PROGRAM, EVEREST_HOT_TOPPER_SIDES, LEO_DAILY_GLOBAL_PROGRAM, PRESCRIBED_DAILY_GLOBAL_CAFES, PRESCRIBED_TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM, SELECTABLE_DAILY_GLOBAL_CAFES, TWO_DAY_GLOBAL_BUILDER_CAFES, TWO_DAY_GLOBAL_BUILD_SLOTS, TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM } from "../features/commissary-ordering/dailyGlobalCatalog.js";
import { GLOBAL_PREP_DISPLAY_POLICY } from "../features/commissary-ordering/globalPrepDisplayPolicy.js";
import { COMMISSARY_CAFE_STATION_ACCESS, COMMISSARY_HIDDEN_CAFE_STATION_ACCESS, COMMISSARY_HIDDEN_HUB_ROUTING, COMMISSARY_HUB_ROUTING, COMMISSARY_HUBS, COMMISSARY_PACKOUT_HUB_ROUTING } from "../features/commissary-ordering/commissaryRouting.js";
import { COMMISSARY_PACKOUT_CHECKERS_BY_HUB, COMMISSARY_PREP_BOARD_START_WEEK, GLOBAL_UNIT_PREPARATION_NOTES, LEO_HAND_FRUIT, LEO_SITE_CAFES } from "../features/commissary-ordering/commissaryModel.js";
import { CRICKET_SOUP_ROUTING_EFFECTIVE_WEEK, ROXANNE_CRICKET_EFFECTIVE_WEEK, ROXANNE_CRICKET_ORDER_VERSION, ROXANNE_FLATBREAD_PROGRAM, SOUP_BAIN_FL_OZ } from "../features/commissary-ordering/roxanneCricketPrograms.js";
import { CRICKET_FRESH_FIVE_OFFERING_EXCLUSIONS, DAILY_FRESH_FIVE_CAFES, DAILY_FRESH_FIVE_EFFECTIVE_WEEK, FRESH_FIVE_EFFECTIVE_WEEK, FRESH_FIVE_ITEMS, FRESH_FIVE_ORDER_VERSION, FRESH_FIVE_PROGRAMS, FRESH_FIVE_SERVICE_DAYS } from "../features/commissary-ordering/freshFiveCatalog.js";
import { EVEREST_COMPOSED_SALAD_ITEMS, EVEREST_COMPOSED_SALAD_ORDER_VERSION, EVEREST_COMPOSED_SALAD_PROGRAM } from "../features/commissary-ordering/everestComposedSaladCatalog.js";
import { COMPOSED_SALAD_ITEMS, COMPOSED_SALAD_ORDER_VERSION, COMPOSED_SALAD_PROGRAM } from "../features/commissary-ordering/composedSaladCatalog.js";
import { COMMISSARY_TEST_WEEK_CAFES, COMMISSARY_TEST_WEEK_DELIVERIES, COMMISSARY_TEST_WEEK_START, COMMISSARY_TEST_WEEK_TITLE } from "../features/commissary-ordering/commissaryTestWeek.js";
import { PREPARED_FOODS_RECIPE_COVERAGE, PREPARED_FOODS_RECIPE_SOURCE } from "../features/commissary-ordering/preparedFoodsRecipeCatalog.js";

export const OPERATIONAL_METADATA_RECORD_ID = "platformMetadata|operations|current";
export const OPERATIONAL_METADATA_VERSION = 63;

const GLOBAL_PRODUCTION_CHANNELS = Object.freeze(["outputs", "transferOutputs", "leoOutputs", "leoTransferOutputs"]);

const normalizeGlobalProductionPolicy = (catalog) => ({
  version: catalog.version,
  effectiveDate: catalog.effectiveDate,
  source: catalog.source,
  excludedRecipeMrns: catalog.excludedRecipeMrns,
  inUnitOnlyMrns: catalog.inUnitOnlyMrns,
  format: "normalized-components-v1",
  rules: Object.fromEntries(Object.entries(catalog.rules).map(([ruleId, rule]) => {
    const components = new Map();
    GLOBAL_PRODUCTION_CHANNELS.forEach((channel) => {
      (rule[channel] || []).forEach((component) => {
        const signature = JSON.stringify(component);
        const existing = components.get(signature) || { ...component, channels: [] };
        existing.channels.push(channel);
        components.set(signature, existing);
      });
    });
    const { outputs, transferOutputs, leoOutputs, leoTransferOutputs, ...ruleMetadata } = rule;
    return [ruleId, { ...ruleMetadata, components: [...components.values()] }];
  })),
});

const transferUnits = CAFE_UNITS.map(({ district, cafe }) => ({
  district,
  cafe,
  profitCenter: CAFE_PROFIT_CENTERS[cafe] || "",
}));

const transferProfitCenters = new Map(transferUnits.map(({ cafe, profitCenter }) => [cafe, profitCenter]));
const commissaryReceivingCafes = DEFAULT_COMMISSARY_METADATA.receivingCafes.map(({ name, displayName }) => ({
  name,
  displayName,
  profitCenter: transferProfitCenters.get(name) || "",
}));

export const DEFAULT_OPERATIONAL_METADATA = Object.freeze({
  metadataVersion: OPERATIONAL_METADATA_VERSION,
  sharedMenuSource: Object.freeze({
    version: "menuworks-authoritative-2026-11-25",
    authority: "complete-menu-replacement",
    primaryStore: "supabase.recipe_items",
    crossUtility: Object.freeze(["Neighborhood Rotations", "Commissary Ordering", "Transfer Tool", "Recipe Library", "Menu Engineering"]),
    menus: Object.freeze([
      Object.freeze({ menu: "AMZ: Deli Core", rows: 165, sha256: "47a313bbc0e914cabdd13ce9530ece29dc9d6d5f11a3748ad0662d90323b2d33" }),
      Object.freeze({ menu: "AMZ: Cafe Express Curated Sandwiches", rows: 57, sha256: "1847e2122693aae0ee78dab26164bf37a08ac93e3b9b3c678d7f5480c41873ed" }),
      Object.freeze({ menu: "AMZ: Cafe Express Soup", rows: 70, sha256: "c75efbe48387ebb00fd12b5637beaa9f8002d2fa13a20a3e29dd3834c2465c43" }),
    ]),
    missingItemPolicy: "delete-from-shared-menu-scope",
    uncostedItemPolicy: "visible-as-cost-unavailable; never invent transfer value",
    culinaryProfilePersistence: "recipe-item-source-payload; reviewed profiles preserved; unresolved fields Needs review/Unknown",
  }),
  neighborhoodRotations: Object.freeze({
    dawsonWarehouseMenu: Object.freeze({
      effectiveWeek: "2026-12-07",
      sourceAuthority: "WAREHOUSE MENU Dec 7-11.pptx",
      sourceFileId: "file_0000000078e881fd9d8e35108457828f",
      sourceSha256: "8b44509e3e7fe486f45d6525ccc2036b7e4c788156161ffcdf40dddcff1f72be",
      templateVisibility: "server-only",
      generation: "in-place-text-substitution-for-submitted-selections",
      unselectedContent: "preserve-authoritative-template-exactly",
      visualContract: "text-only; preserve-object-geometry-font-color-spacing-images-tables-and-peripheral-copy",
      enrichment: "exact MRN match for SSMT item name, description and linked regional price; Menu Library calories",
      pricingAreaMapping: Object.freeze({ North: "SEA", South: "SEA", East: "SEA", LAX: "LAX", SNA3: "SNA" }),
      unmatchedMrnBehavior: Object.freeze({ itemName: "operator-authored Neighborhood Rotation name", description: "ENTER DESCRIPTION HERE", calories: "KCALS", price: "PRICE" }),
      ambiguityPolicy: "conflicting exact-MRN SSMT identities use unmatched placeholders; never name-match or guess",
      ssmtAccess: "server-only shared workspace read; service credentials never exposed to the client or generated deck",
    }),
    deliLto: Object.freeze({
      menuSelection: "required-before-sandwich-selection",
      itemFiltering: "selected-Supabase-master-menu-only",
      supportedMasterMenus: Object.freeze(["AMZ: Cafe Express Curated Sandwiches", "AMZ: Deli Core", "AMZ: Fresh Five"]),
      standingSelectionCompatibility: "infer-master-menu-from-existing-selected-sandwich",
    }),
    nessieGlobal: Object.freeze({
      plannerVisibility: "available",
      submissionRequirement: false,
      effectiveDate: "2026-12-01",
    }),
    dawsonMobyPopUp: Object.freeze({
      status: "retired",
      retiredVersion: "2026.11.20.001-dawson-moby-popup-retired",
      plannerVisibility: "removed-all-weeks",
      submissionRequirement: false,
      mobyCafeProjection: false,
      historicalRecords: "preserved-read-only",
      roxannePopUpIntegration: "preserved",
    }),
    roxannePopUp: Object.freeze({
      effectiveWeek: "2026-11-30",
      serviceDays: Object.freeze(["Tuesday", "Wednesday", "Thursday"]),
      deliveryMapping: Object.freeze({ monday: Object.freeze(["Tuesday", "Wednesday"]), wednesday: Object.freeze(["Thursday"]) }),
      stationOrder: "before-composed-salad",
      standingFridayPolicy: "preserve-until-operator-selects-move-or-clear",
    }),
  }),
  transferTool: Object.freeze({
    units: Object.freeze(transferUnits),
    glAccounts: S4_GL_ACCOUNTS,
    preparedFoodsGlCode: "4111011",
    s4ExportVersion: 1,
    maxIngredientLines: 450,
    menuItemSource: "supabase.recipe_items",
    ingredientAllocationSource: "supabase recipe components + Ingredient Costing snapshots",
    reviewableExport: Object.freeze({
      preparedFoodsFallback: "mandatory-4111011-when-automatic-gl-is-unavailable",
      blankGlRows: "never",
      operatorConfirmation: "required-before-export-when-cost-or-gl-needs-verification",
      workbookTreatment: "highlight-entire-review-row-pastel-amber",
      missingCostAmount: "export-as-zero-for-verification; never-invent-cost",
    }),
  }),
  cafeTasting: Object.freeze({
    menuSource: "supabase.recipe_items through /api/recipe-library",
    menuScope: "all visible menus",
    entreeSelector: "Entree category only",
    itemTwoThroughFourSelectors: "Side and Extension categories only",
    targetWeight: "sum of selected Supabase portion weights in ounces",
    incompleteWeightBehavior: "never present or submit a partial target weight",
  }),
  commissaryOrdering: Object.freeze({
    departingUnit: COMMISSARY_DEPARTING_UNIT,
    receivingCafes: Object.freeze(commissaryReceivingCafes),
    deliveries: DEFAULT_COMMISSARY_METADATA.deliveries,
    autosave: Object.freeze({
      version: 3,
      authoritativeStore: "supabase.app_records",
      pendingDraftBehavior: "preserve-per-cafe-and-week-until-server-acknowledgement",
      acknowledgement: "compact-server-acknowledgement-with-optimistic-local-record",
      transport: "changed-top-level-order-sections-only",
      orderDebounceMs: 800,
      prepTaskDebounceMs: 350,
      navigationSafety: "pending-draft-survives-cafe-and-week-navigation",
      retryPolicy: "automatic-exponential-backoff-until-acknowledged-or-superseded",
      prepTaskCompletion: "optimistic-shared-autosave-with-automatic-retry",
      sharedRefresh: "lightweight-revision-check-before-full-record-reload",
    }),
    eastsideTransferWorkbook: Object.freeze({
      effectiveDate: "2026-12-01",
      cafes: Object.freeze(["Sonic", "Blueshift", "Grace", "Bingo", "Eclipse", "Odyssey", "Gemini", "Everest", "Astra"]),
      sheets: Object.freeze([
        Object.freeze({ name: "SEA112 Sonic", profitCenter: "62102", stations: Object.freeze(["Salad Bar", "Composed Salads", "Grill", "Deli", "Fresh Five", "Breakfast", "Everest Composed Salads"]) }),
        Object.freeze({ name: "SEA106 Blueshift", profitCenter: "56746", stations: Object.freeze(["Global", "Daily Global"]) }),
      ]),
      emptySheetPolicy: "always-include-both",
      reconciliation: "combined-sheet-item-plus-waste-total-equals-ordering-page-total",
    }),
    deliveryLabeling: Object.freeze({
      version: 2,
      effectiveWeek: "2026-12-07",
      primaryFormat: "Delivery {weekday} {M/D}",
      secondaryFormat: "{service weekday and M/D or dated service range} service",
      scope: "every commissary ordering station and prep-board delivery control",
      historicalWeeks: "preserve legacy labels before effective week",
      dailyGlobalCadence: Object.freeze({ mondayService: "prior-friday", tuesdayService: "monday", wednesdayService: "tuesday", thursdayService: "wednesday", fridayService: "thursday" }),
    }),
    orderItems: COMMISSARY_ORDER_ITEMS,
    retiredOrderItems: COMMISSARY_RETIRED_ORDER_ITEMS,
    saladBarCosting: Object.freeze({
      version: 3,
      source: SALAD_BAR_COST_SOURCE,
      packageUnitOverride: SALAD_BAR_PACKAGE_OVERRIDE_SOURCE,
      menu: "Commissary Salad Bar",
      items: COMMISSARY_ORDER_ITEMS,
      previousItems: COMMISSARY_PREVIOUS_ORDER_ITEMS,
      legacyItems: COMMISSARY_LEGACY_ORDER_ITEMS,
      categoryOrder: SALAD_BAR_CATEGORY_ORDER,
      catalogSelection: "service-week-effective-date",
      culinaryProfiles: SALAD_BAR_CULINARY_PROFILE_MANIFEST,
      culinaryProfilePersistence: "operational-metadata-companion; canonical shared profile domain not yet approved",
      transferCatalogEnabled: true,
      historicalRowsPreserved: true,
    }),
    orderUnitVersion: 2,
    quantityIncrement: 0.25,
    standingOrderPolicy: Object.freeze({
      version: 1,
      catalogUpdatesNeverRewriteSavedOrders: true,
      retiredSelectionsRemainVisible: true,
      quantityReductionRequiresExplicitOperatorConfirmation: true,
      serverBaselineCheck: "saved-record-updatedAt",
    }),
    retentionPolicy: Object.freeze({
      retainedServiceWeeks: 6,
      deletionBoundary: "service weeks at or before current Monday minus 42 days",
      scope: "Commissary Order, Commissary Prep Progress, and Commissary Packout Packet only",
      excludes: Object.freeze(["commissary metadata", "current and future weeks", "all non-Commissary platform records"]),
      schedule: "daily authenticated server cleanup",
    }),
    saladBarWholeUnitPolicy: Object.freeze({
      categories: Object.freeze(["dressings", "vinaigrettes", "leafy greens", "cheeses"]),
      products: Object.freeze(["spring mix", "arugula", "chopped kale", "cottage cheese", "blue cheese", "feta", "cheddar"]),
      increment: 1,
      grandfatherExistingSplitQuantities: true,
    }),
    grillProgram: GRILL_LTO_PROGRAM,
    nashvilleSaucePortion: Object.freeze({ finishedMrn: "107374.35", sauceMrn: "120180.3", quantity: 1.5, unit: "tbsp", effectiveWeek: "2026-11-30" }),
    deliCatalog: DELI_CORE_SELECTED_CATALOG,
    deliProgram: DELI_ORDERING_PROGRAM,
    globalProgram: GLOBAL_ORDERING_PROGRAM,
    dailyGlobalProgram: LEO_DAILY_GLOBAL_PROGRAM,
    legacyDailyGlobalProgram: DAILY_GLOBAL_PROGRAM,
    twoTwoTwoGlobalProgram: TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM,
    globalProductionPolicy: normalizeGlobalProductionPolicy(GLOBAL_COMMISSARY_PRODUCTION),
    breakfastProgram: BREAKFAST_ORDERING_PROGRAM,
    breakfastInterface: Object.freeze({
      menu: "AMZ: Breakfast",
      includedTypes: Object.freeze(["sandwich", "croissant", "bagel", "burrito"]),
      excludedTypes: Object.freeze(["plate", "side", "cereal", "taco", "toast", "wrap", "chia", "extension"]),
      itemSelection: "compact-add-item",
      deliveryQuantities: "whole-portions",
      prepProjection: "exact-recipe-components",
    }),
    globalInterface: Object.freeze({
      menuSelection: "one-per-week",
      entreeSlots: 3,
      sideSlots: 4,
      sauceSlots: 2,
      subrecipes: "automatic-from-recipe",
      deliveryQuantities: "whole-portions",
    }),
    dailyGlobalInterface: Object.freeze({
      version: DAILY_GLOBAL_ORDER_VERSION,
      eligibleCafes: Object.freeze([...SELECTABLE_DAILY_GLOBAL_CAFES, ...PRESCRIBED_DAILY_GLOBAL_CAFES]),
      selectableCafes: SELECTABLE_DAILY_GLOBAL_CAFES,
      twoDayBuilderCafes: TWO_DAY_GLOBAL_BUILDER_CAFES,
      twoDayBuilderSlots: TWO_DAY_GLOBAL_BUILD_SLOTS,
      prescribedPlateCafes: PRESCRIBED_DAILY_GLOBAL_CAFES,
      prescribedCardLabel: "service-menu-date-only; no delivery label",
      cycleAnchor: "2026-12-07",
      cycleLengthWeeks: 12,
      prescribedCycleAnchor: "2026-11-30",
      prescribedCycleLengthWeeks: 2,
      selectionMode: "cricket-style-3-entree-4-side-2-sauce-builders-per-rotating-menu-for-sonic-blueshift-grace-bingo; compact-selectable-proteins-sides-and-extensions-for-astra; everest-menu-proteins-plus-prescribed-hot-toppers; fixed-weekday-prescribed-lunch-and-dinner-plates-for-gemini-eclipse-odyssey",
      twoDayBuilderQuantityModel: "whole-portions-per-selected-item-per-service-day",
      rotationModel: "continuous-two-service-day-blocks",
      rotationSequence: Object.freeze(["Taco Total Burrito Bowl", "Balti", "Teriyaki", "Porto", "Cypress", "Bibimbap"]),
      plateContentsVisibility: "shown-beneath-each-protein-option",
      weeklyOrderPlacement: "before-all-stations",
      productionScope: "recipe-reviewed commissary components; Bibimbowl omits unit rice and proteins while retaining vegetables, egg, scallion, kimchi and sauces",
      prepHub: "Blueshift",
      deliHub: "Sonic",
      transferValuation: "recipe-native reviewed component quantities and costs when a commissary production rule exists; legacy finished-plate fallback otherwise",
      weekdayProgram: TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM,
      prescribedWeekdayProgram: PRESCRIBED_TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM,
      weekdayServiceCafes: Object.freeze(["Sonic", "Blueshift", "Grace", "Bingo", "Astra", "Everest"]),
      prescribedWeekdayServiceCafes: PRESCRIBED_DAILY_GLOBAL_CAFES,
      weekdayRotationContinuity: "Friday block continues on the following Monday",
      serviceDays: Object.freeze(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]),
      mealHandling: Object.freeze({ prepAndTransfer: "consolidated", packout: "separate-lunch-dinner-pastel-coded", deliveryMapping: "business-day-prior" }),
      everest: Object.freeze({ program: EVEREST_DAILY_GLOBAL_PROGRAM, prescribedSides: EVEREST_HOT_TOPPER_SIDES, sideQuantityModel: "independent-whole-portions-per-service-day", prepHub: "Blueshift" }),
    }),
    baltiButterChickenSauce: Object.freeze({
      effectiveWeek: "2026-12-07",
      finishedMrn: "212486.1",
      componentMrn: "165741.16-sauce",
      quantityPerPlate: 6,
      nativeUnit: "fluid ounce",
      displayUnit: "gallon",
      displayRounding: "always-up-to-0.25-gallon",
      costBasis: "recipe-native-transfer-quantity-and-unit; production-display-rounded-separately",
    }),
    reviewedRecipeProjection: Object.freeze({
      version: 1,
      effectiveWeek: "2026-12-07",
      standingOrderBehavior: "projection-only; saved order records and quantities remain unchanged",
      bibimbowl: Object.freeze({ unitPrepared: Object.freeze(["rice", "chicken", "pork", "beef", "shrimp", "tofu"]), commissaryComponents: Object.freeze(["177813", "86904", "86907", "85525", "86906", "86471", "182611", "4241", "142259", "86977", "147394"]), phases: Object.freeze(["production", "assembly", "packout", "transfer"]) }),
      matarPaneer: Object.freeze({ finishedMrn: "212486.12", sauceMrn: "165741.23-sauce", sauceFluidOuncesPerPlate: 8, peasMrn: "4877", peasOuncesPerPlate: 1.333333, displayRounding: "quarter-gallon-up" }),
      lotus: Object.freeze({ entreeRule: "all source recipe sauces and non-protein components from Commissary", unitPrepared: "protein", sideRule: "composed side with component production; fried rice excludes rice and water" }),
      teriyaki: Object.freeze({ entreeRule: "source recipe sauce output required for every entree", chickenTeriyakiMrn: "83244.7", sauceMrn: "83233", sauceOuncesPerPlate: 2 }),
      roxanneSaladBar: Object.freeze({ cafe: "Roxanne Coffee", itemMrns: Object.freeze(["63167.8", "167505"]), prepHub: "Cricket", station: "Salad Bar" }),
    }),
    prepBoardProductionUnits: Object.freeze({
      version: 3,
      effectiveWeek: "2026-11-30",
      displayIncrementGallons: 0.25,
      rounding: "always-up",
      scope: "tabbed-production-assembly-packout-phases-all-cafes-all-weeks",
      volumeRows: "all non-finished-item production assembly and packout",
      finishedEachItems: "sandwiches; flatbreads; composed salads; garden salads; breakfast sandwiches and burritos; wraps",
      transferReconciliation: "preserve recipe-native component quantities units costs and GL codes",
    }),
    preparedFoodsRecipeProjection: Object.freeze({ source: PREPARED_FOODS_RECIPE_SOURCE, coverage: PREPARED_FOODS_RECIPE_COVERAGE, stations: Object.freeze(["Deli", "Fresh Five", "Composed Salads"]), componentPolicy: "every original recipe ingredient and immediate component", runtimeDataReads: 0 }),
    globalUnitResponsibility: Object.freeze({ excludedAlaCarteItem: Object.freeze({ name: "Basmati Rice", mrn: "165741.34" }), excludedFrom: Object.freeze(["production", "assembly", "packout", "transfer"]), owner: "receiving unit" }),
    testWeek: Object.freeze({ title: COMMISSARY_TEST_WEEK_TITLE, weekStart: COMMISSARY_TEST_WEEK_START, cafes: COMMISSARY_TEST_WEEK_CAFES, deliveries: COMMISSARY_TEST_WEEK_DELIVERIES, prepHub: "Blueshift", orderingPosition: "first", persistence: "one-week-only-demo", deliveryRule: "absolute-prior-day-no-same-day" }),
    leoSites: Object.freeze({
      cafes: LEO_SITE_CAFES,
      sandwichHub: "Sonic",
      includedHandFruit: LEO_HAND_FRUIT,
      hiddenSaladBar: Object.freeze({ stationAccess: COMMISSARY_HIDDEN_CAFE_STATION_ACCESS, hubRouting: COMMISSARY_HIDDEN_HUB_ROUTING, active: false }),
    }),
    roxanneDawsonIntegration: Object.freeze({
      version: 1,
      effectiveWeek: "2026-11-30",
      source: "submitted North/Dawson Neighborhood Rotation",
      popUpSources: Object.freeze(["Global", "Carvery"]),
      composedSaladSource: "Salad LTO automatic",
      quantityOwner: "Roxanne Coffee",
      quantityUnit: "whole items",
      prepProjection: "excluded; Dawson is not a commissary prep hub",
      transferWorkbook: Object.freeze({ cricketSheet: "SEA20 Cricket", dawsonSheet: "SEA27 Dawson" }),
    }),
    roxanneCricketPrograms: Object.freeze({
      version: ROXANNE_CRICKET_ORDER_VERSION,
      effectiveWeek: ROXANNE_CRICKET_EFFECTIVE_WEEK,
      receivingCafes: Object.freeze(["Roxanne Coffee", "Brazil Coffee"]),
      destinationRoutingEffectiveWeek: CRICKET_SOUP_ROUTING_EFFECTIVE_WEEK,
      prepHub: "Cricket",
      soup: Object.freeze({
        source: "submitted North/Cricket Neighborhood Rotation Soup station",
        menu: "AMZ: Cafe Express Soup",
        selectionRule: "every submitted Cricket Soup selection and service-day format automatically projects to both Roxanne and Brazil",
        destinationControls: "none",
        costUnavailableMrns: Object.freeze(["62071.1", "62082.2"]),
        authoritativeCostFallbacks: Object.freeze({ "163498": Object.freeze({ portion: "12 ounce", itemWasteCost: 2.1039, source: "MenuWorks authoritative replacement 2026-11-25" }) }),
        costUnavailableBehavior: "visible-but-order-disabled; no invented transfer value",
        orderingUnit: "6-quart-bains-in-0.5-bain-increments",
        bainFluidOunces: SOUP_BAIN_FL_OZ,
        costRule: "recipe-native-item-plus-waste-scaled-to-190-fl-oz",
        deliveryMapping: Object.freeze({ monday: "friday", tuesday: "monday", wednesday: "monday", thursday: "wednesday", friday: "wednesday" }),
      }),
      flatbread: ROXANNE_FLATBREAD_PROGRAM,
      prepProjection: "reviewed-recipe-components-by-production-category; finished-flatbread-assembly-and-each-packout-routed-to-cricket",
      transferValuation: "authoritative-item-plus-waste",
    }),
    freshFiveProgram: Object.freeze({
      version: FRESH_FIVE_ORDER_VERSION,
      effectiveWeek: FRESH_FIVE_EFFECTIVE_WEEK,
      dailyServiceCadence: Object.freeze({
        effectiveWeek: DAILY_FRESH_FIVE_EFFECTIVE_WEEK,
        cafes: DAILY_FRESH_FIVE_CAFES,
        serviceDays: FRESH_FIVE_SERVICE_DAYS,
        physicalDeliveryRuns: Object.freeze(["Friday", "Monday", "Wednesday"]),
        aggregationRule: "Monday service to Friday delivery; Tuesday-Wednesday service to Monday delivery; Thursday-Friday service to Wednesday delivery",
        packoutDisplay: "delivery total with service-day quantities in parenthetical subtext",
      }),
      sourceVersion: "menuworks-fresh-five-2026-11-27",
      sourceSha256: "61855481d6a2eac946facf245c267e652779f493ada616d425ca2b7cef96e858",
      inactiveSourceRule: "Hibernate and Do Not Use rows remain protected metadata references and are excluded from every user-facing picker and order surface",
      cricketOfferingExclusions: CRICKET_FRESH_FIVE_OFFERING_EXCLUSIONS,
      standingOrderRule: "excluded offerings remain in saved order, prep, packout and transfer outputs only when a stored quantity is already positive; no canonical recipe row is deleted",
      sandwichesRouteTo: "Deli",
      saladsRouteTo: "Salad Bar",
      tabbedPrepBoardProjection: "sandwiches-as-deli; salads-as-salad-bar; never-a-standalone-fresh-five-station",
      programs: FRESH_FIVE_PROGRAMS,
      items: FRESH_FIVE_ITEMS,
    }),
    composedSaladProgram: Object.freeze({
      version: COMPOSED_SALAD_ORDER_VERSION,
      effectiveWeek: COMPOSED_SALAD_PROGRAM.effectiveWeek,
      eligibleCafes: COMPOSED_SALAD_PROGRAM.eligibleCafes,
      prepHub: COMPOSED_SALAD_PROGRAM.prepHub,
      stationProjection: "Sonic Salad Bar",
      transferProjection: "SEA112 Sonic",
      finishedItemRule: "whole finished salads by each",
      costUnavailableBehavior: "visible-but-order-disabled; no invented transfer value",
      program: COMPOSED_SALAD_PROGRAM,
      items: COMPOSED_SALAD_ITEMS,
    }),
    everestComposedSaladProgram: Object.freeze({
      version: EVEREST_COMPOSED_SALAD_ORDER_VERSION,
      source: "East Side Commissary Rotation plus EastSide Commissary Recipes",
      sourceSha256: "c3b16e5424c01dcbd6f5a770589897a3d93bdb2707c05bc032f6301be92acc3f",
      visibility: "Everest Commissary Ordering Tool only",
      hub: "Blueshift",
      finishedItemRule: "whole finished salads by each",
      program: EVEREST_COMPOSED_SALAD_PROGRAM,
      items: EVEREST_COMPOSED_SALAD_ITEMS,
      culinaryProfiles: Object.freeze(EVEREST_COMPOSED_SALAD_ITEMS.map((item) => Object.freeze({
        identity: Object.freeze({ menu: item.menu, mrn: item.mrn, name: item.name, portion: item.portion }),
        placement: Object.freeze({ station: "Salad Bar", productionArea: "Cold Prep", mealPeriod: "Lunch" }),
        menuFit: "Everest MKT composed salad rotation",
        culinaryProfileStatus: "Needs review",
        dietaryFit: "Unknown / Needs review",
        allergenSummary: "Unknown / Needs review",
        sourceEvidence: Object.freeze({ file: "EastSide Commissary Recipes.pdf", reportSha256: "c3b16e5424c01dcbd6f5a770589897a3d93bdb2707c05bc032f6301be92acc3f" }),
      }))),
    }),
    prepBoard: Object.freeze({ version: 3, activeFromServiceWeek: COMMISSARY_PREP_BOARD_START_WEEK, hubs: Object.freeze(["Cricket", "Sonic", "Blueshift"]), cricketLegacyExceptionWeek: "2026-11-30", completionPersistence: "supabase-shared-autosave-with-retry" }),
    stationAccess: COMMISSARY_CAFE_STATION_ACCESS,
    hiddenStationAccess: COMMISSARY_HIDDEN_CAFE_STATION_ACCESS,
    prepHubs: COMMISSARY_HUBS,
    prepAccess: Object.freeze({ hubSitesOnly: true, selectedCafeBindsHub: true, allowedSites: Object.freeze(COMMISSARY_HUBS.map(({ key }) => key)) }),
    hubRouting: COMMISSARY_HUB_ROUTING,
    packoutHubRouting: COMMISSARY_PACKOUT_HUB_ROUTING,
    grillInterface: Object.freeze({
      density: "compact",
      contentPolicy: "complete",
      setLayout: "two-column-desktop",
      deliveryControls: "always-visible",
      coreItems: "permanent-optional-whole-item-quantities",
      sectionLayout: "single-section-lto-before-core",
    }),
    componentProductionPolicy: Object.freeze({
      version: 6,
      effectiveDate: "2026-11-16",
      stations: Object.freeze(["Grill", "Global"]),
      rawAnimalProteins: "unit-supplied-excluded-from-prep-and-transfer",
      explicitlyPrecookedProteins: "commissary-generated-included",
      grillUnitSuppliedComponents: Object.freeze(["170538", "144591.1", "7411"]),
      transferValuation: "recipe-native-priced-retained-components; quarter-gallon production rounding increases equivalent transferred portions from 2026-11-30",
      unresolvedComponentCost: "excluded-no-invented-allocation",
      globalRecipeResolution: "all-selectable-items-recursively-resolved-to-ingredient-level-responsibility; recipe names never remove an entree",
      proteinBoundary: "verified unit-supplied ingredient leaf only; retain every sauce marinade vegetable garnish and mix-in",
      phasePropagation: "every retained output carries through production assembly packout and transfer",
      deliRecipeCoverage: "every direct recipe item remains visible in production assembly packout and transfer; missing cost stays Unknown / Needs review at zero rather than disappearing",
      leoSitePolicy: Object.freeze({ cafes: LEO_SITE_CAFES, responsibility: "all-recipe-components-produced-packed-and-transferred-by-global-partner", futureChangeControl: "explicitly-confirm-whether-and-how-each-commissary-update-affects-LEO-sites" }),
      productionLabels: "dish-context sauce labels and grouped preparation labels retain canonical MRN identity",
      globalInUnitRice: "all-jasmine-rice-excluded-from-prep-and-transfer",
      globalInUnitExceptions: Object.freeze(["5365.6"]),
      globalExcludedSubrecipes: Object.freeze(["60487"]),
    }),
    prepInterface: Object.freeze({
      stationOrder: Object.freeze(["Salad Bar", "Composed Salads", "Everest Composed Salads", "Soups", "Flatbreads", "Breakfast", "Deli", "Grill", "Daily Global", "Global"]),
      stationTabletFilter: Object.freeze({ enabled: true, includesAllStationsView: true }),
      productionGrouping: Object.freeze(["Vegetable Production", "Sauces", "Meat Production", "Stocking"]),
      deliPhaseContract: Object.freeze({
        effectiveWeek: "2026-12-14",
        production: "all-recipe-components",
        assembly: "all-recipe-components-and-finished-sandwich-assembly",
        packout: "finished-sandwich-each-counts-by-item-and-receiving-cafe-only",
        transfer: "all-costed-recipe-components",
        standingOrders: "projection-only; preserve-all-saved-quantities",
      }),
      familyAdjacency: true,
      sauceVolumeDisplay: "all-sauces-in-gallons; weight-derived-at-8-ounces-per-cup-except-pico-de-gallo-at-7",
      productionVolumeRounding: Object.freeze({
        incrementGallons: 0.25,
        effectiveWeek: "2026-11-30",
        direction: "up",
        scope: "tabbed-production-board; each-cafe-each-delivery",
        appliesTo: "vegetable-production; sauces; Salad Bar proteins; established explicit/count/global conversions",
        exceptions: "non-Salad-Bar meat and seafood; package units; finished item counts",
        transferCosting: "recipe-native component cost multiplied by rounded production equivalent",
        unpricedRecipeComponents: "display-rounded-without-invented-component-cost",
      }),
      grillVolumeDisplay: Object.freeze({
        standardVolumeUnits: "cups-quarts-gallons",
        slicedTomatoesPerQuart: 26,
        slicedRedOnionsPerQuart: 32,
        icebergLeavesPerQuart: 10,
        pickleSlicesPerQuart: 75,
        handScoopedAvocado: "4-number-16-scoops-per-cup",
        preparedVegetableOuncesPerCup: 4,
        preparedVegetableMrns: Object.freeze(["78123.7", "62183.1", "77960.2", "81315", "19294.11", "76326", "1247", "53124", "4123", "4253", "8065", "77960.1", "55272", "7462"]),
        displayScope: "prep-list-only",
        transferAndGlQuantities: "recipe-native-units-rounded-to-production-yield-from-2026-11-30",
      }),
      massDisplay: "kilograms-converted-to-pounds; deli-protein-ounces-converted-to-pounds",
      purchasedPackaging: Object.freeze({ leafyGreens: "individual-source-bags", slicedDeliCheese: "half-pack-increments-one-half-pack-per-up-to-30-orders", saladBarChickenAndTofu: "rounded-whole-pounds" }),
      avocadoMashDisplay: "number-16-scoops-converted-to-gallons",
      grillHandScoopedAvocadoDisplay: "number-16-scoops-converted-to-gallons-for-prep-only",
      globalPrepDisplayPolicy: GLOBAL_PREP_DISPLAY_POLICY,
      autoReload: Object.freeze({ intervalSeconds: 15, onWindowFocus: true, onVisibilityRestore: true, pendingWriteProtection: "newer-local-progress-until-supabase-readback" }),
      generatedCompletionIds: "validated dynamic prep identifiers persisted for all hubs",
      looseStaples: "canola-kosher-salt-black-pepper-dried-spices-excluded-or-bundled-as-recipes",
      deliDeliveryMap: "finished-sandwich-counts",
      globalUnitPreparationNotes: GLOBAL_UNIT_PREPARATION_NOTES,
      globalMarinadePolicy: "six-week-reviewed-recipe-tree-minus-unit-protein",
      workbookVersion: 5,
      dailyPrepLists: Object.freeze({ friday: "Monday service", monday: "Tuesday-Wednesday service", wednesday: "Thursday-Friday service" }),
      exactMrnRollup: true,
      deliveryMapExactMrnRollup: "cafe-station-compatible-unit",
      packoutExactMrnRollup: "cafe-station-compatible-unit",
      grillGardenSalad: "whole-composed-salad-count",
      vegetableProductionNames: "singular-and-plural-produce-names",
      costsVisible: false,
      deliveryMapGrouping: "cafe-station-item",
      grillUnitSuppliedItems: Object.freeze(["brioche buns", "black bean burgers", "grilled chicken breast", "salt kosher"]),
      finishedItemTabletCounts: Object.freeze({ stations: Object.freeze(["Deli", "Breakfast"]), placement: "before-component-prep", completion: "shared-touch-check" }),
      visibleWorkbookColumns: Object.freeze(["Ingredient / item", "Total quantity", "Order unit", "Production section", "Finished dish"]),
      tabbedBoard: Object.freeze({
        activeFromServiceWeek: COMMISSARY_PREP_BOARD_START_WEEK,
        status: "live",
        legacyException: "Cricket keeps the legacy board for service week 2026-11-30; Sonic and Blueshift use the tabbed board",
        phases: Object.freeze(["Production", "Assembly", "Pack Out"]),
        completionStorage: "commissary-prep-progress",
        currentAndFutureWeeks: true,
        productionDisplay: "each-for-reviewed-finished-items; quarter-gallon-volume-for-all-other-rows",
        nativeQuantitiesPreserved: true,
        roundedCostingPreserved: false,
        productionExactMatchRollup: "mrn-and-display-unit-with-dish-breakdown",
        assemblyRule: "two-or-more-distinct-production-inputs",
        singleComponentFlow: "production-direct-to-packout",
        classificationSource: "component-name-and-category-only; finished-dish names never reclassify components",
        flatbreadFlow: "recipe-components-by-production-category-to-flatbread-assembly-to-finished-each-packout",
        grillPackout: "individually-checkable-mise-components-per-cafe-with-supported-sandwiches-in-subtext",
        freshFiveStationProjection: "sandwiches-Deli; salads-Salad-Bar; no-standalone-Fresh-Five-station",
        hiddenMinorIngredients: Object.freeze(["pan grilling spray"]),
        hiddenIngredientScope: "spray-only; original recipe ingredients remain visible",
        packoutCheckersByHub: COMMISSARY_PACKOUT_CHECKERS_BY_HUB,
        packoutCheckerScope: "each-cafe-and-station-group-with-shared-completable-state",
      }),
    }),
    packoutPacket: Object.freeze({
      version: 4,
      format: "pdf",
      source: "saved-supabase-commissary-orders",
      grouping: "cafe-delivery-station",
      selectionScope: "selected-unit-exact-or-selected-hub-station-routing",
      storageRecordType: "Commissary Packout Packet",
      emailDelivery: false,
    }),
    cutoff: Object.freeze({ dayOffsetFromMonday: -5, rule: "Wednesday before selected service week", hour: 17, timeZone: "America/Los_Angeles", futureWeeksRemainOpen: true, futureWeekRule: "open-until-own-cutoff" }),
    orderPersistence: Object.freeze({
      mode: "autosave",
      debounceMs: 800,
      transport: "top-level-patch",
      trigger: "every-selection-and-quantity-edit",
      partialDrafts: true,
      standingOrderReductionConfirmation: true,
      manualSaveRequired: false,
    }),
    transferToolContract: Object.freeze({
      glAccountSource: "transferTool.glAccounts",
      profitCenterSource: "transferTool.units",
      exportVersionSource: "transferTool.s4ExportVersion",
      s4Description: "item for finished dish MRN, concise to 50 characters",
    }),
  }),
});

const canonicalize = (value) => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
};

const comparable = (record = {}) => ({
  metadataVersion: Number(record.metadataVersion),
  sharedMenuSource: record.sharedMenuSource,
  neighborhoodRotations: record.neighborhoodRotations,
  transferTool: record.transferTool,
  cafeTasting: record.cafeTasting,
  commissaryOrdering: record.commissaryOrdering,
});

export function isApprovedOperationalMetadataRecord(record = {}) {
  return record["Record ID"] === OPERATIONAL_METADATA_RECORD_ID
    && record["Record Type"] === "Culinary Platform Operational Metadata"
    && JSON.stringify(canonicalize(comparable(record))) === JSON.stringify(canonicalize(DEFAULT_OPERATIONAL_METADATA));
}

export function buildOperationalMetadataRecord(now = new Date()) {
  return {
    "Record ID": OPERATIONAL_METADATA_RECORD_ID,
    "Record Type": "Culinary Platform Operational Metadata",
    Status: "Active",
    "Visible In Dashboard": false,
    ...DEFAULT_OPERATIONAL_METADATA,
    updatedAt: now.toISOString(),
  };
}

export function resolveOperationalMetadata(records = []) {
  const record = records.find((candidate) => candidate?.["Record ID"] === OPERATIONAL_METADATA_RECORD_ID);
  return isApprovedOperationalMetadataRecord(record)
    ? { ...comparable(record), source: "supabase" }
    : { ...DEFAULT_OPERATIONAL_METADATA, source: "fallback" };
}
