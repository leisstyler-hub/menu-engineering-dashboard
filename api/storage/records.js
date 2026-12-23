import { isCommissaryDigestRecord } from "../../lib/commissaryDigestIdentity.js";
import { packoutLineHub } from "../../src/features/commissary-ordering/commissaryPackout.js";
import { enabled as ssmtAccountsEnabled, guardLegacySsmtWrite, identity as ssmtIdentity } from "../../lib/ssmtServer.js";
import {
  buildBackboneRows,
  getBackboneDatabaseToolFromContext,
  getBackboneToolFromContext,
  normalizeBackboneRows,
} from "../../src/integrations/storage/backboneRecords.js";
import { isApprovedCommissaryMetadataRecord } from "../../src/features/commissary-ordering/commissaryMetadata.js";
import { COMMISSARY_BREAKFAST_ORDER_VERSION, COMMISSARY_DELI_ORDER_VERSION, COMMISSARY_FINISHED_PREP_ITEM_IDS, COMMISSARY_GLOBAL_ORDER_VERSION, COMMISSARY_GRILL_ORDER_VERSION, COMMISSARY_ORDER_UNIT_VERSION, COMMISSARY_PACKOUT_PACKET_VERSION, COMMISSARY_STATION_ORDER, DELIVERY_KEYS, PREP_DELIVERY_KEYS, EVEREST_FRIDAY_SERVICE_DELIVERY, EVEREST_SAME_DAY_PACKET_DELIVERIES, usesEverestSameDayDelivery, buildOrderRecord, commissaryServiceWeeks, dailyGlobalCycleForWeek, deliCycleForWeek, physicalDeliveryForHub, freshFiveDeliveryQuantities, globalCycleForWeek, increasesRetiredCricketBalti, increasesRetiredEastsideDeli, globalWeekOptOutLine, globalWeekOptOutRoute, hasGlobalWeekQuantities, grillCycleForWeek, invalidWholeUnitSaladQuantities, isBreakfastEligibleCafe, isDailyGlobalEligibleCafe, isDeliEligibleCafe, isGeneratedPrepCompletionId, isGlobalEligibleCafe, isGrillCoreAvailable, isGrillEligibleCafe, isPrepBoardCompletionId, isTabbedPrepBoardWeek, isTwoDayGlobalBuilderCafe, isWeekLocked, standingOrderReductions } from "../../src/features/commissary-ordering/commissaryModel.js";
import { GRILL_LTO_PREP_ITEM_IDS, GRILL_LTO_PROGRAM } from "../../src/features/commissary-ordering/grillLtoCatalog.js";
import { DELI_ORDERING_PREP_ITEM_IDS, DELI_ORDERING_PROGRAM } from "../../src/features/commissary-ordering/deliCycleCatalog.js";
import { GLOBAL_ORDERING_PREP_ITEM_IDS } from "../../src/features/commissary-ordering/globalCycleCatalog.js";
import { BREAKFAST_ORDERING_ITEM_IDS, BREAKFAST_ORDERING_PREP_ITEM_IDS, BREAKFAST_ORDERING_PROGRAM } from "../../src/features/commissary-ordering/breakfastCatalog.js";
import { DAILY_GLOBAL_ORDER_VERSION, DAILY_GLOBAL_PREP_ITEM_IDS, SELECTABLE_DAILY_GLOBAL_CAFES, TWO_DAY_GLOBAL_BUILDER_CAFES, TWO_DAY_GLOBAL_BUILD_SLOTS } from "../../src/features/commissary-ordering/dailyGlobalCatalog.js";
import { COMMISSARY_HUBS, COMMISSARY_STATIONS, isCafeStationEnabled } from "../../src/features/commissary-ordering/commissaryRouting.js";
import { usesRoxanneSameDayDelivery } from "../../src/features/commissary-ordering/roxanneDailyDelivery.js";
import { roxanneSameDayDeliverySlots } from "../../src/features/commissary-ordering/commissaryModel.js";
import { ROXANNE_DAWSON_EFFECTIVE_WEEK, ROXANNE_DAWSON_ORDER_VERSION, buildRoxanneDawsonProjection, isRoxanneDawsonAvailabilityId, roxanneDawsonAvailabilityId, roxanneDawsonDeliveryKeysForItem } from "../../src/features/commissary-ordering/roxanneDawsonProjection.js";
import { ROXANNE_CRICKET_EFFECTIVE_WEEK, ROXANNE_CRICKET_ORDER_VERSION, roxanneFlatbreadCycleForWeek } from "../../src/features/commissary-ordering/roxanneCricketPrograms.js";
import { FRESH_FIVE_ITEMS, FRESH_FIVE_ORDER_VERSION, FRESH_FIVE_SERVICE_DAYS, freshFiveCycleForWeek, isFreshFiveEligibleCafe, usesDailyFreshFiveCadence } from "../../src/features/commissary-ordering/freshFiveCatalog.js";
import { EVEREST_COMPOSED_SALAD_ORDER_VERSION, everestComposedSaladCycleForWeek } from "../../src/features/commissary-ordering/everestComposedSaladCatalog.js";
import { DEFAULT_OPERATIONAL_METADATA, isApprovedOperationalMetadataRecord, OPERATIONAL_METADATA_RECORD_ID } from "../../src/shared/operationalMetadata.js";
import { isIngredientTransfer, INGREDIENT_WASTE_RATE, ingredientTransferCents } from "../../src/features/transfer-tool/ingredientTransferContract.js";
import { gzipSync, gunzipSync } from "node:zlib";

const DEFAULT_SUPABASE_URL = "https://pzilyzqhatthctgsjwtt.supabase.co";
const DEFAULT_SUPABASE_TIMEOUT_MS = 8000;
const DEFAULT_SUPABASE_WRITE_TIMEOUT_MS = 25000;
// Canonical shared-workspace record id - the live row that holds the SSMT
// workspace. Reads and writes target this id. `current-v2` is a legacy/alternate
// id from an abandoned migration that never materialized a row; accepted on read
// only. See ARCHITECTURE_RULES.md (SSMT workspace record id).
const SSMT_WORKSPACE_RECORD_ID = "ssmt|workspace|current";
const SSMT_LEGACY_WORKSPACE_RECORD_ID = "ssmt|workspace|current-v2";
const SSMT_WORKSPACE_ENCODING = "gzip-base64-json-v1";

function normalizeTransferTitle(value = "") {
  return String(value).normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

function transferRecordId(title = "") {
  return `transfer|${encodeURIComponent(normalizeTransferTitle(title))}`;
}

const TRANSFER_UNITS = new Set(DEFAULT_OPERATIONAL_METADATA.transferTool.units.map(({ cafe }) => cafe));
const TRANSFER_GL_ACCOUNT_CODES = new Set(DEFAULT_OPERATIONAL_METADATA.transferTool.glAccounts.map(({ code }) => code));

function isTransferRecord(record = {}) {
  return String(record["Record Type"] || "") === "Transfer" || String(record["Record ID"] || "").startsWith("transfer|");
}

function validateTransferRecord(record = {}) {
  const title = String(record.title || "").trim();
  if (title.length < 3 || title.length > 100) return "Transfer title must be between 3 and 100 characters.";
  if (String(record["Record Type"] || "") !== "Transfer" || String(record["Record ID"] || "") !== transferRecordId(title)) {
    return "Transfer title and record identity do not match.";
  }
  if (!TRANSFER_UNITS.has(record.departingUnit) || !TRANSFER_UNITS.has(record.receivingUnit) || record.departingUnit === record.receivingUnit) {
    return "Transfer units are invalid or identical.";
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(record.transferDate || "")) || Number.isNaN(Date.parse(`${record.transferDate}T00:00:00Z`))) {
    return "Transfer date is invalid.";
  }
  if (!Array.isArray(record.items) || record.items.length === 0) return "A transfer requires at least one item.";
  if (record.items.some((item) => !item?.catalogId || !item?.menu || !item?.item || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 || !Number.isFinite(Number(item.itemWasteCost)) || Number(item.itemWasteCost) < 0)) {
    return "Every transfer item requires catalog identity, a positive whole-number count, and a valid Item + Waste Cost.";
  }
  if (record.s4ExportVersion) {
    if (Number(record.s4ExportVersion) !== 1) return "Transfer S4 export version is unsupported.";
    if (!/^\d{5}$/.test(String(record.receivingProfitCenter || ""))) return "A 5-digit receiving profit center is required for S4 export.";
    if (record.departingProfitCenter && !/^\d{5}$/.test(String(record.departingProfitCenter))) return "Departing profit center snapshot is invalid.";
    if (String(record.eventId || "").length > 18) return "Event ID cannot exceed 18 characters.";
    const allocations = record.items.flatMap((item) => Array.isArray(item.ingredientAllocations) ? item.ingredientAllocations : []);
    if (allocations.length > DEFAULT_OPERATIONAL_METADATA.transferTool.maxIngredientLines && !record.items.every(isIngredientTransfer)) return `S4 transfers support no more than ${DEFAULT_OPERATIONAL_METADATA.transferTool.maxIngredientLines} ingredient lines.`;
    if (record.items.some((item) => !Array.isArray(item.ingredientAllocations) || !item.ingredientAllocations.length)) return "Every S4 transfer item requires a priced ingredient allocation.";
    if (record.items.some(item => item.ingredientAllocations.some(allocation => !TRANSFER_GL_ACCOUNT_CODES.has(String(allocation.glCode || "")) || !Number.isFinite(Number(allocation.allocationPerPortion)) || Number(allocation.allocationPerPortion) < 0 || (Number(allocation.allocationPerPortion) === 0 && !(isIngredientTransfer(item) && allocation.requiresVerification && allocation.verificationReasons?.length))))) {
      return "Every ingredient allocation requires an approved G/L code and a positive amount.";
    }
    if (record.items.some((item) => {
      if (isIngredientTransfer(item) && !item.reconciliationComplete) return false;
      const allocated = item.ingredientAllocations.reduce((sum, allocation) => sum + Number(allocation.allocationPerPortion || 0), 0);
      return Math.abs(allocated - Number(item.itemWasteCost)) >= 0.0001;
    })) {
      return "Every ingredient allocation must equal its Item + Waste Cost; mapped G/L costs may never exceed the item cost.";
    }
    if (record.items.some(item => {
      if (!isIngredientTransfer(item)) return false;
      const waste = item.ingredientAllocations.filter(row => row.isWasteAllocation);
      return waste.length !== 1 || waste[0].glCode !== "4111011" || Math.abs(Number(waste[0].allocationPerPortion) - Number(item.itemWasteCost) * INGREDIENT_WASTE_RATE) > 1e-8;
    })) return "Ingredient transfers require exactly one Prepared Foods waste allocation at 4% of the top-level Item + Waste cost.";
      if (record.items.some(item => isIngredientTransfer(item) && item.ingredientAllocations.some(row => Number(row.exportQuantity) !== Number(item.quantity) || !Number.isInteger(row.exportAmountCents) || row.exportAmountCents < 0 || Math.abs(row.exportAmountCents - Number(item.quantity) * Number(row.allocationPerPortion) * 100) > 1.000001))) return "Ingredient transfer cents must match the priced order quantity and allocation.";
      if (record.items.some(item => isIngredientTransfer(item) && item.reconciliationComplete && item.ingredientAllocations.reduce((sum, row) => sum + ingredientTransferCents(row, item.quantity), 0) !== Math.round(Number(item.itemWasteCost) * Number(item.quantity) * 100))) return "Reconciled ingredient transfer total must equal Item + Waste at the ordered quantity.";
  }
  const expectedTotal = record.items.reduce((sum, item) => sum + (isIngredientTransfer(item) ? item.ingredientAllocations.reduce((cents, allocation) => cents + ingredientTransferCents(allocation, item.quantity), 0) / 100 : Number(item.quantity) * (item.ingredientAllocations || []).reduce((total, allocation) => total + Number(allocation.allocationPerPortion || 0), 0)), 0);
  if (!Number.isFinite(Number(record.totalValue)) || Math.abs(Number(record.totalValue) - expectedTotal) > 0.000001) {
    return "Transfer total does not match its item counts and costs.";
  }
  return "";
}

function transferWriteValidation(records = [], context = {}) {
  const containsTransfer = records.some(isTransferRecord) || getBackboneToolFromContext(context) === "transfers";
  if (!containsTransfer) return "";
  if (records.length !== 1 || getBackboneToolFromContext(context) !== "transfers") return "A single transfer record with transfer context is required.";
  return validateTransferRecord(records[0]);
}

const COMMISSARY_CAFES = new Set(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.receivingCafes.map(({ name }) => name));
const COMMISSARY_ITEM_IDS = new Set([
  ...DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.orderItems,
  ...(DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.retiredOrderItems || []),
].map(({ id }) => id));
const COMMISSARY_PREP_IDS = new Set([...COMMISSARY_ITEM_IDS, ...GRILL_LTO_PREP_ITEM_IDS, ...DELI_ORDERING_PREP_ITEM_IDS, ...GLOBAL_ORDERING_PREP_ITEM_IDS, ...BREAKFAST_ORDERING_PREP_ITEM_IDS, ...DAILY_GLOBAL_PREP_ITEM_IDS, ...COMMISSARY_FINISHED_PREP_ITEM_IDS]);

export function commissaryWriteValidation(records = [], context = {}, { now = new Date() } = {}) {
  if (getBackboneToolFromContext(context) !== "commissaryOrders") return "";
  if (records.length !== 1) return "A single commissary record is required.";
  const record = records[0] || {};
  if (record["Record Type"] === "Commissary Metadata") {
    return isApprovedCommissaryMetadataRecord(record) ? "" : "The Commissary metadata does not match the approved release configuration.";
  }
  if (record["Record Type"] === "Commissary Prep Progress") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(record.weekStart || ""))) return "The commissary prep week is invalid.";
    const roxanneHub = ["Cricket", "Dawson"].includes(record.hub) && usesRoxanneSameDayDelivery("Roxanne Coffee", record.weekStart);
    if (!roxanneHub && !COMMISSARY_HUBS.some(({ key }) => key === record.hub)) return "The commissary prep hub is invalid.";
    if (record["Record ID"] !== `commissaryOrder|prepProgress|${record.hub.toLowerCase()}|${record.weekStart}`) return "The commissary prep progress identity is invalid.";
    const prepBoardPilot = isTabbedPrepBoardWeek(record.weekStart);
    if (!isWeekLocked(record.weekStart, new Date()) && !prepBoardPilot) return "Prep progress is available after the commissary order cutoff.";
    if (!record.completed || typeof record.completed !== "object" || Array.isArray(record.completed)) return "Commissary prep completion data is required.";
    const prepDeliveryKeys = PREP_DELIVERY_KEYS.filter((key) => key !== EVEREST_FRIDAY_SERVICE_DELIVERY.key
      || roxanneHub || (record.hub === "Blueshift" && usesEverestSameDayDelivery("Everest", record.weekStart)));
    if (Object.keys(record.completed).some((delivery) => !prepDeliveryKeys.includes(delivery))) return "The commissary prep delivery is invalid.";
    for (const delivery of prepDeliveryKeys) {
      const itemIds = record.completed[delivery] || [];
      if (!Array.isArray(itemIds) || new Set(itemIds).size !== itemIds.length || itemIds.some((itemId) => !COMMISSARY_PREP_IDS.has(itemId) && !isGeneratedPrepCompletionId(itemId) && !(prepBoardPilot && isPrepBoardCompletionId(itemId)))) {
        return "Commissary prep completion contains an invalid or duplicate item.";
      }
    }
    return "";
  }
  if (record["Record Type"] === "Commissary Packout Packet") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(record.weekStart || ""))) return "The Packout Packet week is invalid.";
    if (record["Record ID"] !== `commissaryOrder|packoutPacket|${record.weekStart}`) return "The Packout Packet identity is invalid.";
    if (Number(record.version) !== COMMISSARY_PACKOUT_PACKET_VERSION) return "The Packout Packet version is unsupported.";
    if (Number.isNaN(Date.parse(record.generatedAt)) || !Number.isInteger(Number(record.cafeCount)) || Number(record.cafeCount) < 1 || Number(record.metadataVersion) !== DEFAULT_OPERATIONAL_METADATA.metadataVersion || record.Status !== "Generated" || record["Visible In Dashboard"] !== false) return "The Packout Packet generation metadata is invalid.";
    const orderReferencePattern = new RegExp(`^commissaryOrder\\|[^|]+\\|${record.weekStart.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
    if (!Array.isArray(record.orderRecordIds) || record.orderRecordIds.length < 1 || new Set(record.orderRecordIds).size !== record.orderRecordIds.length || record.orderRecordIds.some((id) => !orderReferencePattern.test(String(id)))) return "The Packout Packet order references are invalid.";
    if (!record.packet || Number(record.packet.version) !== COMMISSARY_PACKOUT_PACKET_VERSION || record.packet.weekStart !== record.weekStart || !Array.isArray(record.packet.pages) || !record.packet.pages.length || record.packet.pages.length > 100) return "The Packout Packet payload is invalid.";
    const pageKeys = record.packet.pages.map((page) => `${page.cafe}|${page.deliveryKey}`);
    const pageCafes = new Set(record.packet.pages.map(({ cafe }) => cafe));
    const expectedOrderIds = new Set([...pageCafes].map((cafe) => `commissaryOrder|${cafe.toLowerCase()}|${record.weekStart}`));
    if (new Set(pageKeys).size !== pageKeys.length || pageCafes.size !== Number(record.cafeCount) || expectedOrderIds.size !== record.orderRecordIds.length || record.orderRecordIds.some((id) => !expectedOrderIds.has(id))) return "The Packout Packet cafe and order-reference scope is inconsistent.";
    if (record.packet.pages.some((page) => {
      const existingSlot = DEFAULT_OPERATIONAL_METADATA.commissaryOrdering.deliveries.find(({ key }) => key === page.deliveryKey);
      const everestSlot = usesEverestSameDayDelivery(page.cafe, record.weekStart) && Array.isArray(page.stations) && page.stations.every((group) => group?.station === "Daily Global")
        ? EVEREST_SAME_DAY_PACKET_DELIVERIES.find(({ key }) => key === page.deliveryKey)
        : null;
      const roxanneSlot = usesRoxanneSameDayDelivery(page.cafe, record.weekStart)
        ? roxanneSameDayDeliverySlots(record.weekStart).find(({ key }) => key === page.deliveryKey) : null;
      const slot = existingSlot || everestSlot || roxanneSlot;
      if (!COMMISSARY_CAFES.has(page.cafe) || !slot || !Array.isArray(page.stations) || !page.stations.length) return true;
      const pageLines = page.stations.flatMap((group) => Array.isArray(group.lines) ? group.lines : []);
      const shipmentLines = pageLines.filter((line) => !line.weekOptOut);
      const routeLines = shipmentLines.length ? shipmentLines : pageLines;
      const hub = routeLines.length && routeLines.every((line) => packoutLineHub(page.cafe, line, record.weekStart) === "Cricket") ? "Cricket" : "";
      const delivery = physicalDeliveryForHub(slot, record.weekStart, hub);
      if (page.deliveryDate !== delivery.date || page.deliveryDay !== delivery.day || page.deliveryDetail !== delivery.detail) return true;
      if (new Set(page.stations.map(({ station }) => station)).size !== page.stations.length) return true;
      const stationIndexes = page.stations.map(({ station }) => COMMISSARY_STATION_ORDER.indexOf(station));
      if (stationIndexes.some((index, position) => index < 0 || (position > 0 && index <= stationIndexes[position - 1]))) return true;
      const lineKeys = page.stations.flatMap((group) => (group.lines || []).map((line) => `${group.station}|${line.id}|${line.orderUnit}`));
      if (new Set(lineKeys).size !== lineKeys.length) return true;
      return page.stations.some((group) => !Array.isArray(group.lines) || !group.lines.length || group.lines.length > 500 || group.lines.some((line) => {
        if (line.weekOptOut === true) {
          const expected = globalWeekOptOutLine({ cafe: page.cafe, weekStart: record.weekStart, globalWeekOptOut: true });
          return !expected || line.id !== expected.id || line.name !== expected.name || line.station !== expected.station
            || line.station !== group.station || line.sourceCafe !== expected.sourceCafe || line.quantity !== 0 || line.orderUnit !== "" || Boolean(line.mrn);
        }
        return line.station !== group.station
          || typeof line.id !== "string" || !line.id || line.id.length > 300
          || typeof line.name !== "string" || !line.name.trim() || line.name.length > 200
          || typeof line.orderUnit !== "string" || !line.orderUnit.trim() || line.orderUnit.length > 50
          || !Number.isFinite(Number(line.quantity)) || Number(line.quantity) <= 0
          || String(line.mrn || "").length > 50 || String(line.finishedDish || "").length > 600;
      }));
    })) return "The Packout Packet contains an invalid cafe, delivery, station, or line.";
    return "";
  }
  if (record["Record Type"] !== "Commissary Order" || !COMMISSARY_CAFES.has(record.cafe)) return "The commissary cafe is invalid.";
  if (![1, COMMISSARY_ORDER_UNIT_VERSION].includes(Number(record.orderUnitVersion || 1))) return "The commissary order-unit version is invalid.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(record.weekStart || ""))) return "The commissary service week is invalid.";
  const expectedId = `commissaryOrder|${record.cafe.toLowerCase()}|${record.weekStart}`;
  if (record["Record ID"] !== expectedId) return "The commissary order identity is invalid.";
  if (record.globalWeekOptOut === true && hasGlobalWeekQuantities(record)) return "Undo Intentional Skip before entering Global quantities.";
  const quantities = record.quantities;
  if (!quantities || typeof quantities !== "object" || Array.isArray(quantities)) return "Commissary delivery quantities are required.";
  for (const [itemId, delivery] of Object.entries(quantities)) {
    if (!COMMISSARY_ITEM_IDS.has(itemId)) return "The commissary order contains an unknown item.";
    if (!delivery || DELIVERY_KEYS.some((key) => !Number.isFinite(Number(delivery[key] ?? 0)) || Number(delivery[key] ?? 0) < 0)) {
      return "Commissary quantities must be zero or positive numbers.";
    }
  }
  if (!isCafeStationEnabled(record.cafe, COMMISSARY_STATIONS.SALAD_BAR) && Object.values(quantities).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0))) {
    return "Salad Bar ordering is not enabled for this cafe.";
  }
  const grillCycle = grillCycleForWeek(record.weekStart);
  if (grillCycle && isGrillEligibleCafe(record.cafe)) {
    if (Number(record.grill?.version) !== COMMISSARY_GRILL_ORDER_VERSION || Number(record.grill?.cycleWeek) !== grillCycle.week) return "The Grill LTO cycle is invalid.";
    for (const [setKey, options] of [["A", grillCycle.setA], ["B", grillCycle.setB]]) {
      const selected = String(record.grill?.selections?.[setKey] || "");
      const delivery = record.grill?.quantities?.[setKey];
      if (!delivery || DELIVERY_KEYS.some((key) => !Number.isInteger(Number(delivery[key] ?? 0)) || Number(delivery[key] ?? 0) < 0)) return "Grill LTO quantities must be zero or positive whole sandwiches.";
      const count = DELIVERY_KEYS.reduce((sum, key) => sum + Number(delivery[key] || 0), 0);
      if (!selected) {
        if (count > 0) return `Choose one Grill LTO sandwich from Set ${setKey}.`;
        continue;
      }
      if (!options.some(({ mrn }) => mrn === selected)) return `Choose one Grill LTO sandwich from Set ${setKey}.`;
      const item = record.grill?.items?.[setKey];
      if (!item || String(item.mrn) !== selected || !item.item || !(Number(item.itemWasteCost) > 0)) return `The Grill LTO Set ${setKey} cost snapshot is invalid.`;
    }
  } else if (Object.values(record.grill?.quantities || {}).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0))) {
    return "Grill LTO ordering is not enabled for this cafe and week.";
  }
  const coreAllowed = new Set(GRILL_LTO_PROGRAM.coreItems.map(({ mrn }) => mrn));
  if (isGrillCoreAvailable(record.cafe, record.weekStart)) {
    if (Object.keys(record.grill?.core?.quantities || {}).some((mrn) => !coreAllowed.has(mrn))) return "The Grill Core order contains an unknown item.";
    for (const mrn of coreAllowed) {
      const delivery = record.grill?.core?.quantities?.[mrn];
      if (!delivery || DELIVERY_KEYS.some((key) => !Number.isInteger(Number(delivery[key] ?? 0)) || Number(delivery[key] ?? 0) < 0)) return "Grill Core quantities must be zero or positive whole items.";
      const count = DELIVERY_KEYS.reduce((sum, key) => sum + Number(delivery[key] || 0), 0);
      const item = record.grill?.core?.items?.[mrn];
      if (count > 0 && (!item || String(item.mrn) !== mrn || !item.item || !(Number(item.itemWasteCost) > 0))) return `The Grill Core cost snapshot for MRN ${mrn} is invalid.`;
    }
  } else if (Object.values(record.grill?.core?.quantities || {}).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0))) {
    return "Grill Core ordering is not enabled for this cafe and week.";
  }
  const deliCycle = deliCycleForWeek(record.weekStart);
  if (deliCycle && isDeliEligibleCafe(record.cafe)) {
    if (Number(record.deli?.version) !== COMMISSARY_DELI_ORDER_VERSION || Number(record.deli?.cycleWeek) !== deliCycle.week) return "The Deli Core cycle is invalid.";
    const standing = new Set(DELI_ORDERING_PROGRAM.standingOrderItemMrns || []);
    const allowed = new Set([...deliCycle.items.map(({ mrn }) => mrn), ...standing]);
    if (Object.keys(record.deli?.quantities || {}).some((mrn) => !allowed.has(mrn))) return "The Deli order contains an item outside the current cycle.";
    for (const mrn of allowed) {
      const delivery = record.deli?.quantities?.[mrn];
      if (!delivery && standing.has(mrn)) continue;
      if (!delivery || DELIVERY_KEYS.some((key) => !Number.isInteger(Number(delivery[key] ?? 0)) || Number(delivery[key] ?? 0) < 0)) return "Deli quantities must be zero or positive whole sandwiches.";
      const count = DELIVERY_KEYS.reduce((sum, key) => sum + Number(delivery[key] || 0), 0);
      const item = record.deli?.items?.[mrn];
      if (count > 0 && (!item || String(item.mrn) !== mrn || !item.item || !(Number(item.itemWasteCost) > 0))) return `The Deli cost snapshot for MRN ${mrn} is invalid.`;
    }
  } else if (Object.values(record.deli?.quantities || {}).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0))) {
    return "Deli ordering is not enabled for this cafe.";
  }
  const globalCycle = globalCycleForWeek(record.weekStart, record.cafe, { includeLegacyBalti: true });
  if (globalCycle && isGlobalEligibleCafe(record.cafe, record.weekStart)) {
    if (Number(record.global?.version) !== COMMISSARY_GLOBAL_ORDER_VERSION || Number(record.global?.cycleWeek) !== globalCycle.week) return "The Global cycle is invalid.";
    if (record.global?.legacyReviewRequired) return "Legacy Global quantities require explicit replacement with one menu before saving.";
    const options = globalCycle.menus.flatMap((menu) => menu.items);
    const allowed = new Map(options.map((item) => [item.id, item]));
    const menuNames = new Set(globalCycle.menus.map(({ menu }) => menu));
    const menu = String(record.global?.menu || "");
    if (menu && !menuNames.has(menu)) return "The selected Global menu is invalid.";
    const selections = record.global?.selections;
    if (!selections || !Array.isArray(selections.entrees) || selections.entrees.length !== 3 || !Array.isArray(selections.sides) || selections.sides.length !== 4 || !Array.isArray(selections.sauces) || selections.sauces.length !== 2) return "The Global entree, side, and sauce slots are invalid.";
    const selectedIds = [...selections.entrees, ...selections.sides, ...selections.sauces].filter(Boolean);
    if (new Set(selectedIds).size !== selectedIds.length) return "Global selections must be distinct.";
    if (selections.entrees.some((id) => id && (allowed.get(id)?.menu !== menu || allowed.get(id)?.category !== "entree"))) return "A Global entree is outside the selected menu.";
    if (selections.sides.some((id) => id && (allowed.get(id)?.menu !== menu || allowed.get(id)?.category !== "side"))) return "A Global side is outside the selected menu.";
    if (selections.sauces.some((id) => id && (allowed.get(id)?.menu !== menu || allowed.get(id)?.category !== "subRecipe"))) return "A Global sauce is outside the selected menu.";
    if (!menu && selectedIds.length) return "Choose a Global menu before selecting items.";
    const selected = new Set(selectedIds);
    if (Object.keys(record.global?.quantities || {}).some((id) => !allowed.has(id))) return "The Global order contains an item outside the current cycle.";
    for (const option of options) {
      const delivery = record.global?.quantities?.[option.id];
      // Stale clients may omit newly introduced zero-only Pilot cells.
      if (!delivery && option.menu === "AMZ: Balti Pilot" && !selected.has(option.id)) continue;
      if (!delivery || DELIVERY_KEYS.some((key) => !Number.isInteger(Number(delivery[key] ?? 0)) || Number(delivery[key] ?? 0) < 0)) return "Global quantities must be zero or positive whole portions.";
      const count = DELIVERY_KEYS.reduce((sum, key) => sum + Number(delivery[key] || 0), 0);
      if (count > 0 && !selected.has(option.id)) return "Global quantities require a selected entree or side slot.";
      const item = record.global?.items?.[option.id];
      if (count > 0 && (!item || item.id !== option.id || item.menu !== option.menu || String(item.mrn) !== option.mrn || item.portion !== option.portion || item.category !== option.category || !(Number(item.itemWasteCost) > 0))) {
        return `The Global cost snapshot for ${option.menu} MRN ${option.mrn} is invalid.`;
      }
    }
  } else if (Object.values(record.global?.quantities || {}).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0))) {
    return "Global ordering is not enabled for this cafe.";
  }
  const dailyGlobalCycle = dailyGlobalCycleForWeek(record.weekStart, record.cafe);
  if (dailyGlobalCycle && isDailyGlobalEligibleCafe(record.cafe, record.weekStart)) {
    if (Number(record.dailyGlobal?.version) !== DAILY_GLOBAL_ORDER_VERSION || Number(record.dailyGlobal?.cycleWeek) !== dailyGlobalCycle.week) return "The Daily Global cycle is invalid.";
    if (isTwoDayGlobalBuilderCafe(record.cafe, record.weekStart)) {
      const blocks = new Map();
      dailyGlobalCycle.days.forEach((day) => { const key = day.pairKey || day.key; if (!blocks.has(key)) blocks.set(key, { key, menu: day.menu, days: [] }); blocks.get(key).days.push(day); });
      if (Object.keys(record.dailyGlobal?.builds || {}).some((key) => !blocks.has(key))) return "The two-day Global order contains an invalid menu block.";
      for (const block of blocks.values()) {
        const build = record.dailyGlobal?.builds?.[block.key];
        if (!build || build.menu !== block.menu) return "The two-day Global menu block is invalid.";
        const day = block.days[0];
        const options = [
          ...(day.proteinOptions || []).map((option) => ({ ...option, buildCategory: "entrees" })),
          ...(day.componentOptions || []).map((option) => ({ ...option, buildCategory: option.type === "side" ? "sides" : "sauces" })),
        ];
        const optionById = new Map(options.map((option) => [option.id, option]));
        const selectedIds = [];
        for (const [category, count] of Object.entries(TWO_DAY_GLOBAL_BUILD_SLOTS)) {
          const selections = build.selections?.[category];
          if (!Array.isArray(selections) || selections.length !== count || selections.some((id) => id && optionById.get(id)?.buildCategory !== category)) return `The two-day Global ${category} slots are invalid.`;
          selectedIds.push(...selections.filter(Boolean));
        }
        if (new Set(selectedIds).size !== selectedIds.length) return "The two-day Global selections must be distinct within a menu block.";
        const selected = new Set(selectedIds);
        if (Object.keys(build.quantities || {}).some((id) => !selected.has(id))) return "The two-day Global order contains quantities for an unselected item.";
        for (const id of selected) {
          const option = optionById.get(id);
          const quantities = build.quantities?.[id] || {};
          for (const serviceDay of block.days) {
            const quantity = Number(quantities[serviceDay.key] ?? 0);
            if (!Number.isInteger(quantity) || quantity < 0) return "Two-day Global quantities must be zero or positive whole portions.";
            const snapshot = build.items?.[id];
            if (quantity > 0 && (!snapshot || snapshot.menu !== block.menu || String(snapshot.mrn) !== String(option.mrn) || snapshot.portion !== option.portion || snapshot.category !== option.buildCategory || !(Number(snapshot.itemWasteCost) > 0))) return `The two-day Global cost snapshot for ${option.name} is invalid.`;
          }
        }
      }
    } else {
    const allowedDays = new Set(dailyGlobalCycle.days.map(({ key }) => key));
    if (Object.keys(record.dailyGlobal?.quantities || {}).some((dayKey) => !allowedDays.has(dayKey))) return "The Daily Global order contains an invalid service day.";
    for (const dayDefinition of dailyGlobalCycle.days) {
      const selectable = SELECTABLE_DAILY_GLOBAL_CAFES.includes(record.cafe);
      const componentOptions = selectable ? (dayDefinition.componentOptions || []) : [...dayDefinition.components, dayDefinition.garnish];
      const allowedComponents = new Set(componentOptions.map(({ id }) => id));
      const selectedComponents = record.dailyGlobal?.componentSelections?.[dayDefinition.key];
      if (!Array.isArray(selectedComponents) || new Set(selectedComponents).size !== selectedComponents.length || selectedComponents.some((id) => !allowedComponents.has(id))) return "The Daily Global side and extension selections are invalid.";
      const proteinSelections = record.dailyGlobal?.proteinSelections?.[dayDefinition.key] || {};
      if (selectable) {
        const allowedProteins = new Set((dayDefinition.proteinOptions || []).map(({ id }) => id));
        if (![proteinSelections.animal, proteinSelections.vegetarian].every((id) => !id || allowedProteins.has(id)) || (proteinSelections.animal && proteinSelections.animal === proteinSelections.vegetarian)) return "The Daily Global protein selections are invalid.";
        for (const componentId of selectedComponents) {
          const snapshot = record.dailyGlobal?.componentItems?.[`${dayDefinition.key}|${componentId}`];
          const option = componentOptions.find(({ id }) => id === componentId);
          if (!snapshot || String(snapshot.mrn) !== String(option?.mrn || "") || !(Number(snapshot.itemWasteCost) > 0)) return `The Daily Global cost snapshot for ${option?.name || componentId} is invalid.`;
        }
        if (record.cafe === "Everest") {
          const componentQuantities = record.dailyGlobal?.componentQuantities?.[dayDefinition.key] || {};
          if (Object.keys(componentQuantities).some((id) => !allowedComponents.has(id))) return "The Everest side order contains an invalid item.";
          for (const option of componentOptions) {
            const quantity = Number(componentQuantities[option.id] ?? 0);
            if (!Number.isInteger(quantity) || quantity < 0) return "Everest side quantities must be zero or positive whole portions.";
            if (quantity > 0 && !selectedComponents.includes(option.id)) return "Everest ordered sides must have an active cost snapshot.";
          }
        }
      }
      for (const meal of ["lunch", "dinner"]) for (const proteinType of ["animal", "vegetarian"]) {
        const quantity = Number(record.dailyGlobal?.quantities?.[dayDefinition.key]?.[meal]?.[proteinType] ?? 0);
        if (!Number.isInteger(quantity) || quantity < 0) return "Daily Global quantities must be zero or positive whole plates.";
        const item = record.dailyGlobal?.items?.[`${dayDefinition.key}|${proteinType}`];
        const option = selectable ? (dayDefinition.proteinOptions || []).find(({ id }) => id === proteinSelections[proteinType]) : dayDefinition[proteinType];
        if (quantity > 0 && !option) return `Choose a Daily Global protein for ${dayDefinition.label}.`;
        if (quantity > 0 && (!item || item.menu !== dayDefinition.menu || String(item.mrn) !== option.mrn || item.portion !== option.portion || !(Number(item.itemWasteCost) > 0))) return `The Daily Global cost snapshot for ${dayDefinition.label} ${option.name} is invalid.`;
      }
    }
    }
  } else if (Object.values(record.dailyGlobal?.quantities || {}).some((values) => ["lunch", "dinner"].some((meal) => Number(values?.[meal]?.animal || 0) > 0 || Number(values?.[meal]?.vegetarian || 0) > 0))) {
    return "Daily Global ordering is not enabled for this cafe and week.";
  }
  const breakfastIds = new Set(BREAKFAST_ORDERING_ITEM_IDS);
  if (isBreakfastEligibleCafe(record.cafe)) {
    if (Number(record.breakfast?.version) !== COMMISSARY_BREAKFAST_ORDER_VERSION) return "The Breakfast order version is invalid.";
    const selections = record.breakfast?.selections;
    if (!Array.isArray(selections) || new Set(selections).size !== selections.length || selections.some((id) => !breakfastIds.has(id))) return "The Breakfast selections are invalid.";
    const selected = new Set(selections);
    if (Object.keys(record.breakfast?.quantities || {}).some((id) => !breakfastIds.has(id))) return "The Breakfast order contains an unknown item.";
    for (const option of BREAKFAST_ORDERING_PROGRAM.items) {
      const delivery = record.breakfast?.quantities?.[option.id];
      if (!delivery || DELIVERY_KEYS.some((key) => !Number.isInteger(Number(delivery[key] ?? 0)) || Number(delivery[key] ?? 0) < 0)) return "Breakfast quantities must be zero or positive whole items.";
      const count = DELIVERY_KEYS.reduce((sum, key) => sum + Number(delivery[key] || 0), 0);
      if (count > 0 && !selected.has(option.id)) return "Breakfast quantities require a selected item.";
      const item = record.breakfast?.items?.[option.id];
      if (count > 0 && (!item || item.id !== option.id || item.menu !== BREAKFAST_ORDERING_PROGRAM.menu || String(item.mrn) !== option.mrn || item.portion !== option.portion || !(Number(item.itemWasteCost) > 0))) {
        return `The Breakfast cost snapshot for MRN ${option.mrn} is invalid.`;
      }
    }
  } else if (Object.values(record.breakfast?.quantities || {}).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0))) {
    return "Breakfast ordering is not enabled for this cafe.";
  }
  const roxanneOrder = record.roxanneDawson || {};
  const roxanneQuantities = roxanneOrder.quantities || {};
  const hasRoxanneQuantity = Object.values(roxanneQuantities).some((delivery) => Object.values(delivery || {}).some((value) => Number(value) > 0));
  if (hasRoxanneQuantity && (record.cafe !== "Roxanne Coffee" || record.weekStart < ROXANNE_DAWSON_EFFECTIVE_WEEK)) return "Dawson Pop-Up ordering is not enabled for this cafe and week.";
  if (record.cafe === "Roxanne Coffee" && record.weekStart >= ROXANNE_DAWSON_EFFECTIVE_WEEK) {
    if (Number(roxanneOrder.version) !== ROXANNE_DAWSON_ORDER_VERSION) return "The Dawson Pop-Up order version is invalid.";
    if (!roxanneOrder.items || typeof roxanneOrder.items !== "object" || Array.isArray(roxanneOrder.items) || !roxanneQuantities || typeof roxanneQuantities !== "object" || Array.isArray(roxanneQuantities)) return "The Dawson Pop-Up order is invalid.";
    if (Object.keys(roxanneQuantities).some((id) => !roxanneOrder.items[id])) return "The Dawson Pop-Up order contains an unknown item.";
    for (const [id, item] of Object.entries(roxanneOrder.items)) {
      if (!String(id).startsWith("roxanne-dawson|") || !["global", "carvery", "composedSalad"].includes(item.source) || !String(item.name || "").trim()) return "The Dawson Pop-Up item identity is invalid.";
      const delivery = roxanneQuantities[id] || {};
      if (item.sameDay && !usesRoxanneSameDayDelivery(record.cafe, record.weekStart)) return "Dawson same-day ordering is not enabled for this item and week.";
      const keys = item.sameDay ? roxanneDawsonDeliveryKeysForItem(item) : DELIVERY_KEYS;
      if (Object.keys(delivery).some((key) => !keys.includes(key)) || keys.some((key) => !Number.isInteger(Number(delivery[key] || 0)) || Number(delivery[key] || 0) < 0)) return "Dawson quantities must be zero or positive whole items on an allowed date.";
      if (item.source !== "composedSalad" && roxanneOrder.popUpSchedule === "tuesday-wednesday-thursday" && Number(delivery.friday || 0) > 0) return "Roxanne Pop-Up Friday delivery quantities must be resolved before saving the Tuesday–Thursday schedule.";
      const count = keys.reduce((sum, key) => sum + Number(delivery[key] || 0), 0);
      if (count > 0 && !(Number(item.itemWasteCost) > 0)) return `The Dawson Pop-Up cost snapshot for ${item.name} is invalid.`;
    }
  }
  const soupOrder = record.roxanneSoup || {};
  const hasSoupPayload = record.roxanneSoup !== undefined && record.roxanneSoup !== null;
  const soupQuantities = soupOrder.quantities || {};
  const hasSoupQuantity = Object.values(soupQuantities).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0));
  const flatbreadOrder = record.roxanneFlatbreads || {};
  const hasFlatbreadPayload = record.roxanneFlatbreads !== undefined && record.roxanneFlatbreads !== null;
  const flatbreadQuantities = flatbreadOrder.quantities || {};
  const hasFlatbreadQuantity = Object.values(flatbreadQuantities).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0));
  const cricketProgramCafe = ["Roxanne Coffee", "Brazil Coffee"].includes(record.cafe);
  const cricketProgramEffective = record.cafe === "Brazil Coffee" ? "2026-12-07" : ROXANNE_CRICKET_EFFECTIVE_WEEK;
  if ((hasSoupQuantity || hasFlatbreadQuantity) && (!cricketProgramCafe || record.weekStart < cricketProgramEffective)) return "Cricket Soup and Flatbread ordering is not enabled for this cafe and week.";
  if (cricketProgramCafe && record.weekStart >= cricketProgramEffective) {
    if (hasSoupPayload) {
      if (Number(soupOrder.version) !== ROXANNE_CRICKET_ORDER_VERSION || !soupOrder.items || typeof soupOrder.items !== "object" || Array.isArray(soupOrder.items) || !soupQuantities || typeof soupQuantities !== "object" || Array.isArray(soupQuantities)) return "The Roxanne Soup order is invalid.";
      if (Object.keys(soupQuantities).some((id) => !soupOrder.items[id])) return "The Roxanne Soup order contains an unknown item.";
      for (const [id, item] of Object.entries(soupOrder.items)) {
        if (!/^(?:roxanne|brazil)-soup\|/.test(String(id)) || item.menu !== "AMZ: Cafe Express Soup" || !String(item.name || "").trim() || !String(item.mrn || "").trim() || String(item.orderUnit) !== "6 qt bain" || Number(String(item.portion || "").match(/[\d.]+/)?.[0]) !== 190) return "Soup items require an exact 190-fl-oz bain identity.";
        const sourceOunces = Number(String(item.sourcePortion || "").match(/([\d.]+)\s*(?:(?:fl\s*)?oz|ounces?)/i)?.[1] || 0);
        const expectedBainCost = sourceOunces > 0 ? Number((Number(item.sourceItemWasteCost || 0) * 190 / sourceOunces).toFixed(6)) : 0;
        if (!(sourceOunces > 0) || Number(item.itemWasteCost || 0) !== expectedBainCost) return "Soup bain cost must equal the recipe-native Item + Waste cost scaled to 190 fl oz.";
        const delivery = soupQuantities[id] || {};
        if (DELIVERY_KEYS.some((key) => !Number.isInteger(Number(delivery[key] || 0) * 2) || Number(delivery[key] || 0) < 0)) return "Soup quantities must be zero or positive half-bains.";
        if (DELIVERY_KEYS.some((key) => key !== item.delivery && Number(delivery[key] || 0) > 0)) return "Roxanne Soup quantities must use the delivery mapped from the service day.";
        const soupCount = DELIVERY_KEYS.reduce((sum, key) => sum + Number(delivery[key] || 0), 0);
        if (soupCount > 0 && !(Number(item.itemWasteCost) > 0)) return `Roxanne Soup ${item.name} cannot be ordered until definitive cost is available.`;
      }
    }
    if (hasFlatbreadPayload) {
      const flatbreadCycle = roxanneFlatbreadCycleForWeek(record.weekStart);
      const allowedFlatbreads = new Map((flatbreadCycle?.items || []).map((item) => [item.id, item]));
      if (Number(flatbreadOrder.version) !== ROXANNE_CRICKET_ORDER_VERSION || Number(flatbreadOrder.cycleWeek) !== Number(flatbreadCycle?.week) || !flatbreadOrder.items || typeof flatbreadOrder.items !== "object" || Array.isArray(flatbreadOrder.items) || !flatbreadQuantities || typeof flatbreadQuantities !== "object" || Array.isArray(flatbreadQuantities)) return "The Roxanne Flatbread order is invalid.";
      if (Object.keys(flatbreadQuantities).some((id) => !allowedFlatbreads.has(id))) return "The Roxanne Flatbread order contains an item outside the current cycle.";
      for (const [id, expected] of allowedFlatbreads) {
        const item = flatbreadOrder.items[id];
        const delivery = flatbreadQuantities[id] || {};
        if (!item || String(item.mrn) !== expected.mrn || item.name !== expected.name || Number(item.itemWasteCost) !== Number(expected.itemWasteCost)) return "The Roxanne Flatbread cost snapshot is invalid.";
        if (DELIVERY_KEYS.some((key) => !Number.isInteger(Number(delivery[key] || 0)) || Number(delivery[key] || 0) < 0)) return "Roxanne Flatbread quantities must be zero or positive whole items.";
      }
    }
  }
  const freshFiveOrder = record.freshFive || {};
  const hasFreshFiveQuantity = Object.values(freshFiveOrder.quantities || {}).some((delivery) => DELIVERY_KEYS.some((key) => Number(delivery?.[key] || 0) > 0))
    || Object.values(freshFiveOrder.serviceDayQuantities || {}).some((days) => FRESH_FIVE_SERVICE_DAYS.some(({ key }) => Number(days?.[key] || 0) > 0));
  if (hasFreshFiveQuantity && !isFreshFiveEligibleCafe(record.cafe, record.weekStart)) return "Fresh Five ordering is not enabled for this cafe and week.";
  if (isFreshFiveEligibleCafe(record.cafe, record.weekStart)) {
    if (Number(freshFiveOrder.version) !== FRESH_FIVE_ORDER_VERSION) return "The Fresh Five order version is invalid.";
    const current = freshFiveCycleForWeek(record.cafe, record.weekStart)?.items || [];
    const catalogById = new Map(FRESH_FIVE_ITEMS.map((item) => [item.id, item]));
    const retained = [...new Set([...Object.keys(freshFiveOrder.quantities || {}), ...Object.keys(freshFiveOrder.serviceDayQuantities || {})])].flatMap((id) => {
      const item = catalogById.get(id);
      const hasQuantity = DELIVERY_KEYS.some((key) => Number(freshFiveOrder.quantities?.[id]?.[key] || 0) > 0)
        || FRESH_FIVE_SERVICE_DAYS.some(({ key }) => Number(freshFiveOrder.serviceDayQuantities?.[id]?.[key] || 0) > 0);
      return item && hasQuantity ? [item] : [];
    });
    const allowed = new Map([...current, ...retained].map((item) => [item.id, item]));
    if (Object.keys(freshFiveOrder.quantities || {}).some((id) => !allowed.has(id))) return "The Fresh Five order contains an unknown item.";
    if (Object.keys(freshFiveOrder.serviceDayQuantities || {}).some((id) => !allowed.has(id))) return "The Fresh Five daily order contains an unknown item.";
    const dailyCadence = usesDailyFreshFiveCadence(record.cafe, record.weekStart);
    if (freshFiveOrder.cadence !== (dailyCadence ? "daily-service-with-existing-delivery-runs" : "delivery-run")) return "The Fresh Five delivery cadence is invalid.";
    for (const [id, expected] of allowed) {
      const item = freshFiveOrder.items?.[id];
      const delivery = freshFiveOrder.quantities?.[id] || {};
      if (!item || String(item.mrn) !== expected.mrn || item.name !== expected.name || Number(item.itemWasteCost) !== expected.itemWasteCost || item.family !== expected.family) return "The Fresh Five cost snapshot is invalid.";
      if (DELIVERY_KEYS.some((key) => !Number.isInteger(Number(delivery[key] || 0)) || Number(delivery[key] || 0) < 0)) return "Fresh Five quantities must be zero or positive whole items.";
      if (dailyCadence) {
        const serviceDays = freshFiveOrder.serviceDayQuantities?.[id] || {};
        const allowedDays = new Set(FRESH_FIVE_SERVICE_DAYS.map(({ key }) => key));
        if (Object.keys(serviceDays).some((key) => !allowedDays.has(key)) || FRESH_FIVE_SERVICE_DAYS.some(({ key }) => !Number.isInteger(Number(serviceDays[key] || 0)) || Number(serviceDays[key] || 0) < 0)) return "Fresh Five service-day quantities must be zero or positive whole items.";
        const expectedDelivery = freshFiveDeliveryQuantities(serviceDays);
        if (DELIVERY_KEYS.some((key) => Number(delivery[key] || 0) !== expectedDelivery[key])) return "Fresh Five delivery totals must equal the saved daily service quantities.";
      }
    }
  }
  const everestSaladOrder = record.everestComposedSalads || {};
  const everestCycle = record.cafe === "Everest" ? everestComposedSaladCycleForWeek(record.weekStart) : null;
  const hasEverestSaladQuantity = Object.values(everestSaladOrder.quantities || {}).some((value) => Number(value || 0) > 0);
  if (hasEverestSaladQuantity && !everestCycle) return "Everest composed salads are not enabled for this cafe and week.";
  if (everestCycle) {
    if (Number(everestSaladOrder.version) !== EVEREST_COMPOSED_SALAD_ORDER_VERSION || Number(everestSaladOrder.cycleWeek) !== Number(everestCycle.week)) return "The Everest composed salad order version is invalid.";
    const allowed = new Map(everestCycle.days.flatMap((day) => day.items.map((item) => [`${day.key}|${item.id}`, item])));
    if (Object.keys(everestSaladOrder.quantities || {}).some((id) => !allowed.has(id))) return "The Everest composed salad order contains an item outside the current cycle.";
    for (const [id, expected] of allowed) {
      const item = everestSaladOrder.items?.[id];
      const quantity = Number(everestSaladOrder.quantities?.[id] || 0);
      if (!item || String(item.mrn) !== expected.mrn || item.name !== expected.name || Number(item.itemWasteCost) !== Number(expected.itemWasteCost)) return "The Everest composed salad cost snapshot is invalid.";
      if (!Number.isInteger(quantity) || quantity < 0) return "Everest composed salad quantities must be zero or positive whole items.";
    }
  }
  if (isWeekLocked(record.weekStart, now)) return "This order is locked. Please contact commissary executive chef to adjust pars.";
  return "";
}

function cleanUrl(value = "") {
  return String(value || "").trim().replace(/\/+$/, "");
}

function getSupabaseServerConfig() {
  const url = cleanUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL);
  const serviceKey = String(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();

  return {
    url,
    serviceKey,
    configured: Boolean(url && serviceKey),
  };
}

function supabaseTimeoutMs(fallback = DEFAULT_SUPABASE_TIMEOUT_MS) {
  const value = Number(process.env.SUPABASE_API_TIMEOUT_MS || fallback);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

async function supabaseFetch(path, options = {}, timeoutMs = DEFAULT_SUPABASE_TIMEOUT_MS) {
  const config = getSupabaseServerConfig();
  if (!config.configured) {
    const error = new Error("Supabase server key is not configured yet.");
    error.statusCode = 503;
    error.fallbackRecommended = true;
    throw error;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), supabaseTimeoutMs(timeoutMs));
  let response;
  try {
    response = await fetch(`${config.url}/rest/v1/${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        apikey: config.serviceKey,
        Authorization: `Bearer ${config.serviceKey}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      const timeoutError = new Error("Supabase storage request timed out.");
      timeoutError.statusCode = 504;
      timeoutError.fallbackRecommended = true;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = { raw: text };
  }

  if (!response.ok) {
    const error = new Error(payload?.message || payload?.error || `Supabase API error ${response.status}`);
    error.statusCode = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}

function queryString(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") search.set(key, value);
  });
  return search.toString();
}

function ssmtWorkspaceRecordId(record = {}) {
  return String(record["Record ID"] || record.record_id || record.__supabaseRecordId || "").trim();
}

function compressSsmtWorkspaceRecord(record = {}) {
  if (![SSMT_WORKSPACE_RECORD_ID, SSMT_LEGACY_WORKSPACE_RECORD_ID].includes(ssmtWorkspaceRecordId(record))) return record;
  if (record.ssmtPayloadEncoding === SSMT_WORKSPACE_ENCODING && record.compressedWorkspace) return record;

  const json = JSON.stringify(record);
  const compressedWorkspace = gzipSync(Buffer.from(json, "utf8")).toString("base64");
  return {
    "Record ID": SSMT_WORKSPACE_RECORD_ID,
    "Record Type": record["Record Type"] || "SSMT Workspace",
    "Status": record.Status || record.status || "Draft",
    "Visible In Dashboard": record["Visible In Dashboard"] ?? true,
    ssmtPayloadEncoding: SSMT_WORKSPACE_ENCODING,
    compressedWorkspace,
    compressedWorkspaceBytes: Buffer.byteLength(compressedWorkspace, "utf8"),
    uncompressedWorkspaceBytes: Buffer.byteLength(json, "utf8"),
    updatedAt: record.updatedAt || new Date().toISOString(),
  };
}

function expandSsmtWorkspaceRecord(record = {}) {
  if (record.ssmtPayloadEncoding !== SSMT_WORKSPACE_ENCODING || !record.compressedWorkspace) return record;
  try {
    const {
      ssmtPayloadEncoding,
      compressedWorkspace,
      compressedWorkspaceBytes,
      uncompressedWorkspaceBytes,
      ...metadata
    } = record;
    const inflated = JSON.parse(gunzipSync(Buffer.from(record.compressedWorkspace, "base64")).toString("utf8"));
    return {
      ...metadata,
      ...inflated,
      __supabaseRecordId: record.__supabaseRecordId,
      __supabaseUpdatedAt: record.__supabaseUpdatedAt,
      __supabaseRetainUntil: record.__supabaseRetainUntil,
    };
  } catch {
    return record;
  }
}

async function findStaleRowIds(parentRecordIds = [], nextRecordIds = []) {
  const nextIds = new Set(nextRecordIds.map(String));
  const staleIds = [];

  for (const parentId of parentRecordIds.map(String).filter(Boolean)) {
    const rows = await findRecordFamilyRows(parentId);
    for (const row of rows || []) {
      if (row.record_id && !nextIds.has(String(row.record_id))) staleIds.push(String(row.record_id));
    }
  }

  return Array.from(new Set(staleIds));
}

async function findRecordFamilyRows(recordId = "", select = "record_id") {
  const trimmedRecordId = String(recordId || "").trim();
  if (!trimmedRecordId) return [];
  const directParams = queryString({
    select,
    record_id: `eq.${trimmedRecordId}`,
  });
  const childParams = queryString({
    select,
    parent_record_id: `eq.${trimmedRecordId}`,
  });
  const prefixParams = queryString({
    select,
    record_id: `like.${trimmedRecordId}|*`,
  });
  const rows = [
    ...((await supabaseFetch(`app_records?${directParams}`)) || []),
    ...((await supabaseFetch(`app_records?${childParams}`)) || []),
    ...((await supabaseFetch(`app_records?${prefixParams}`)) || []),
  ];
  return dedupeRowsByRecordId(rows);
}

async function findRecordFamilyIds(recordIds = []) {
  const ids = [];
  for (const recordId of recordIds.map(String).filter((id) => id && !isPrivatePlateRecord(id))) {
    const rows = await findRecordFamilyRows(recordId);
    rows.forEach((row) => {
      if (row.record_id) ids.push(String(row.record_id));
    });
  }
  return Array.from(new Set(ids));
}

async function deleteRecordIds(recordIds = []) {
  let deleted = 0;
  for (const recordId of recordIds.map(String).filter(id => id && !isCommissaryDigestRecord(id))) {
    await supabaseFetch(`app_records?${queryString({ record_id: `eq.${recordId}` })}`, { method: "DELETE" });
    deleted += 1;
  }
  return deleted;
}

async function updateSingleExistingRecord(row) {
  const inserted = await supabaseFetch("app_records?on_conflict=record_id", {
    method: "POST",
    headers: {
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify([row]),
  }, DEFAULT_SUPABASE_TIMEOUT_MS);
  return inserted;
}

function dedupeRowsByRecordId(rows = []) {
  const byRecordId = new Map();
  rows.forEach((row) => {
    const recordId = String(row?.record_id || "").trim();
    if (!recordId) return;
    byRecordId.set(recordId, row);
  });
  return Array.from(byRecordId.values());
}

async function loadAllSupabaseRows(basePath, params = {}, { pageSize = 1000, maxRows = 25000 } = {}) {
  const rows = [];
  let offset = 0;

  while (offset < maxRows) {
    const page = await supabaseFetch(`${basePath}?${queryString({
      ...params,
      limit: pageSize,
      offset,
    })}`);
    rows.push(...(page || []));
    if (!Array.isArray(page) || page.length < pageSize) break;
    offset += pageSize;
  }

  return rows;
}

const isPrivatePlateRecord = (id) => String(id || "").trim().startsWith("protectPlate|");

async function loadRecords(req, res) {
  const tool = getBackboneToolFromContext({ tool: req.query?.tool || "" });
  const databaseTool = getBackboneDatabaseToolFromContext({ tool });
  const healthOnly = String(req.query?.health || "") === "1";
  const revisionOnly = String(req.query?.revision || "") === "1";
  const includeHidden = String(req.query?.includeHidden || "") === "1";
  const weekStart = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.weekStart || "")) ? String(req.query.weekStart) : "";
  const scope = String(req.query?.scope || "");
  const scopedRecordId = tool === "rotation" && weekStart ? `like.rotation|${weekStart}|*` : undefined;
  const params = {
    select: revisionOnly ? "record_id,updated_at" : "record_id,updated_at,retain_until,record_payload",
    tool: `eq.${databaseTool}`,
    record_id: tool === "ssmt" ? `eq.${SSMT_WORKSPACE_RECORD_ID}` : tool === "transfers" ? "like.transfer|*" : tool === "commissaryOrders" ? "like.commissaryOrder|*" : tool === "operationalMetadata" ? `eq.${OPERATIONAL_METADATA_RECORD_ID}` : scopedRecordId,
    visible_in_dashboard: includeHidden ? undefined : "eq.true",
    and: "(record_id.not.like.protectPlate|*,record_id.not.like.commissaryDigest|*,record_id.not.like.commissaryDraft|*)",
    order: "updated_at.desc",
  };
  const rows = healthOnly || revisionOnly
    ? await supabaseFetch(`app_records?${queryString({ ...params, limit: "1" })}`)
    : await loadAllSupabaseRows("app_records", params);
  if (revisionOnly) {
    return res.status(200).json({
      ok: true,
      source: "supabase",
      tool,
      revision: String(rows?.[0]?.updated_at || ""),
      message: "Latest shared revision loaded.",
    });
  }
  const records = normalizeBackboneRows((rows || []).filter(row => !isPrivatePlateRecord(row.record_id))).map(expandSsmtWorkspaceRecord).filter((record) => {
    if (tool === "menuProjects") {
      return String(record["Record Type"] || "") === "Menu Project" || String(record["Record ID"] || "").startsWith("menuProject|");
    }
    if (tool === "ssmt") {
      return String(record["Record Type"] || "") === "SSMT Workspace" || String(record["Record ID"] || "").startsWith("ssmt|");
    }
    if (tool === "transfers") {
      return String(record["Record Type"] || "") === "Transfer" && String(record["Record ID"] || "").startsWith("transfer|");
    }
    if (tool === "commissaryOrders") {
      return ["Commissary Order", "Commissary Prep Progress", "Commissary Packout Packet", "Commissary Metadata"].includes(String(record["Record Type"] || ""))
        && String(record["Record ID"] || "").startsWith("commissaryOrder|");
    }
    if (tool === "operationalMetadata") return isApprovedOperationalMetadataRecord(record);
    if (ssmtAccountsEnabled() && String(record["Record ID"] || record.__supabaseRecordId || "").startsWith("ssmt|")) return false;
    return true;
  });
  if (tool === "operationalMetadata" && scope === "commissaryOrdering") {
    const approved = records[0];
    return res.status(200).json({
      ok: true,
      source: "supabase",
      tool,
      scope,
      operationalMetadata: approved ? {
        metadataVersion: approved.metadataVersion,
        commissaryOrdering: {
          receivingCafes: approved.commissaryOrdering?.receivingCafes || [],
          deliveries: approved.commissaryOrdering?.deliveries || [],
          grillInterface: approved.commissaryOrdering?.grillInterface || null,
        },
      } : null,
      count: approved ? 1 : 0,
      message: approved ? "Loaded Commissary operational metadata from Supabase." : "Approved Commissary operational metadata is unavailable.",
    });
  }
  const toolLabel = tool === "lean" ? "Lean" : tool === "menuProjects" ? "Menu Project" : tool === "ssmt" ? "SSMT" : tool === "commissaryOrders" ? "commissary order" : "rotation";

  return res.status(200).json({
    ok: true,
    source: "supabase",
    healthOnly,
    includeHidden,
    tool,
    databaseTool,
    records,
    count: records.length,
    message: healthOnly
      ? "Supabase secure storage endpoint is ready."
      : tool === "transfers"
        ? `Loaded ${records.length} transfer record${records.length === 1 ? "" : "s"} from Supabase.`
        : `Loaded ${records.length} ${toolLabel} record${records.length === 1 ? "" : "s"} from Supabase.`,
  });
}

export async function increasesUnavailableDawsonItems(existing, next) {
  if (next.cafe !== "Roxanne Coffee" || next.weekStart < ROXANNE_DAWSON_EFFECTIVE_WEEK) return false;
  const quantities = next.roxanneDawson?.quantities || {};
  const increased = Object.keys(quantities).filter((id) => Object.keys(quantities[id] || {}).some((key) =>
    Number(quantities[id]?.[key] || 0) > Number(existing?.roxanneDawson?.quantities?.[id]?.[key] || 0),
  ));
  if (!increased.length) return false;
  const row = await loadCommissaryOrderRow(roxanneDawsonAvailabilityId(next.weekStart));
  const saved = row?.record_payload?.excludedItemIds;
  return Array.isArray(saved) && increased.some((id) => saved.includes(id));
}

async function upsertRecords(req, res) {
  const { records = [], context = {} } = req.body || {};
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ ok: false, message: "No records supplied." });
  }

  const transferValidationError = transferWriteValidation(records, context);
  if (transferValidationError) return res.status(400).json({ ok: false, message: transferValidationError });
  const commissaryValidationError = commissaryWriteValidation(records, context);
  if (commissaryValidationError) return res.status(400).json({ ok: false, message: commissaryValidationError });
  if (getBackboneToolFromContext(context) === "operationalMetadata"
    && (records.length !== 1 || !isApprovedOperationalMetadataRecord(records[0]))) {
    return res.status(400).json({ ok: false, message: "Operational metadata does not match the approved release configuration." });
  }
  if (getBackboneToolFromContext(context) === "commissaryOrders") {
    for (const record of records.filter((candidate) => candidate?.["Record Type"] === "Commissary Order")) {
      const existingRows = await supabaseFetch(`app_records?${queryString({ select: "record_payload", record_id: `eq.${record["Record ID"]}`, limit: "1" })}`);
      const existing = existingRows?.[0]?.record_payload;
      if (increasesRetiredEastsideDeli(existing, record)) return res.status(409).json({ ok: false, message: "Turkey Apple Brie Sandwich is no longer available for Eastside orders. Reload before saving." });
      if (increasesRetiredCricketBalti(existing, record)) return res.status(409).json({ ok: false, message: "Cricket Balti orders now use Balti Pilot. Reload to see the new menu." });
      if (await increasesUnavailableDawsonItems(existing, record)) {
        return res.status(409).json({ ok: false, message: "Dawson removed an item from Roxanne ordering. Refresh before adding quantities." });
      }
      const existingOptOut = existing?.globalWeekOptOut === true;
      if (existingOptOut && hasGlobalWeekQuantities(record)) return res.status(409).json({ ok: false, message: "Undo Intentional Skip before entering Global quantities." });
      if (existingOptOut) record.globalWeekOptOut = true;
      else delete record.globalWeekOptOut;
      const fractionalWholeUnitKeys = invalidWholeUnitSaladQuantities(record.quantities, record.weekStart);
      const changedFractionalKeys = fractionalWholeUnitKeys.filter((key) => {
        const [itemId, delivery] = key.split("|");
        return Number(record.quantities?.[itemId]?.[delivery] || 0) !== Number(existing?.quantities?.[itemId]?.[delivery] || 0);
      });
      if (changedFractionalKeys.length) {
        return res.status(400).json({ ok: false, message: "Salad dressings, vinaigrettes, spring mix, spinach, and arugula must be ordered in whole units. Existing split quantities remain grandfathered until an operator changes them." });
      }
      const reductions = existing ? standingOrderReductions(existing, record) : [];
      if (reductions.length) {
        const approval = record.standingOrderChangeApproval;
        if (!approval || approval.baselineUpdatedAt !== existing.updatedAt || Number(approval.reductionCount) !== reductions.length) {
          return res.status(409).json({ ok: false, message: "Saved standing orders would be reduced or removed. Reload the order and explicitly confirm what should happen to the standing quantities." });
        }
      }
    }
  }
  if (getBackboneToolFromContext(context) === "transfers") {
    const record = records[0];
    const existing = await supabaseFetch(`app_records?${queryString({ select: "record_id,record_payload", record_id: `eq.${record["Record ID"]}`, limit: "1" })}`);
    if (!existing?.length) return res.status(409).json({ ok: false, message: "Transfer no longer exists. Copy it into a new globally unique title." });
    const existingTitle = String(existing[0]?.record_payload?.title || "");
    if (existingTitle !== String(record.title || "")) return res.status(409).json({ ok: false, message: "Saved transfer titles are immutable. Copy the transfer to use a new title." });
  }

  const packedRecords = getBackboneToolFromContext(context) === "ssmt"
    ? records.map(compressSsmtWorkspaceRecord)
    : records;
  const rawRows = buildBackboneRows(packedRecords, context);
  const rows = dedupeRowsByRecordId(rawRows);
  if (!rows.length) {
    return res.status(400).json({ ok: false, message: "No records had a Record ID." });
  }

  const replaceParentRecordIds = Array.isArray(context.replaceParentRecordIds) ? context.replaceParentRecordIds : [];
  const staleRowIds = replaceParentRecordIds.length
    ? await findStaleRowIds(replaceParentRecordIds, rows.map((row) => row.record_id))
    : [];

  if (getBackboneToolFromContext(context) === "commissaryOrders" && records.some(record => record?.["Record Type"] === "Commissary Order" && isWeekLocked(record.weekStart))) {
    return res.status(409).json({ok:false,message:"The order cutoff has passed."});
  }
  if (rows.length === 1 && rows[0]?.record_id === SSMT_WORKSPACE_RECORD_ID) {
    await updateSingleExistingRecord(rows[0]);
  } else {
    await supabaseFetch("app_records?on_conflict=record_id", {
      method: "POST",
      headers: {
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows),
    }, DEFAULT_SUPABASE_WRITE_TIMEOUT_MS);
  }

  const deletedStale = await deleteRecordIds(staleRowIds);

  return res.status(200).json({
    ok: true,
    source: "supabase",
    tool: rows[0]?.tool || "records",
    synced: rows.length,
    duplicateRowsSkipped: rawRows.length - rows.length,
    deletedStale,
    records: rows.map((row) => row.record_payload),
    message: `Saved ${rows.length} row${rows.length === 1 ? "" : "s"} to Supabase${rawRows.length - rows.length ? ` after skipping ${rawRows.length - rows.length} duplicate row instance${rawRows.length - rows.length === 1 ? "" : "s"}` : ""}${deletedStale ? ` and removed ${deletedStale} stale row${deletedStale === 1 ? "" : "s"}` : ""}.`,
  });
}

async function loadCommissaryOrderRow(recordId) {
  const [row] = await supabaseFetch(`app_records?${queryString({ select: "record_payload,updated_at", record_id: `eq.${recordId}`, limit: "1" })}`);
  return row;
}

async function writeCommissaryOrderRow(recordId, row, record, context) {
  const [body] = buildBackboneRows([record], context);
  if (!body) return false;
  const saved = row
    ? await supabaseFetch(`app_records?${queryString({ record_id: `eq.${recordId}`, updated_at: `eq.${row.updated_at}`, select: "record_id" })}`, {
      method: "PATCH", headers: { Prefer: "return=representation" },
      body: JSON.stringify(body),
    }, DEFAULT_SUPABASE_WRITE_TIMEOUT_MS)
    : await supabaseFetch("app_records?on_conflict=record_id&select=record_id", {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" },
      body: JSON.stringify([body]),
    }, DEFAULT_SUPABASE_WRITE_TIMEOUT_MS);
  return Boolean(saved?.length);
}

async function patchCommissaryOrder(req, res) {
  const { recordId = "", patch = {}, context = {}, includeReceipt = false, expectedUpdatedAt } = req.body || {};
  if (getBackboneToolFromContext(context) !== "commissaryOrders"
    || !String(recordId).startsWith("commissaryOrder|")
    || !patch || typeof patch !== "object" || Array.isArray(patch)) {
    return res.status(400).json({ ok: false, message: "A valid Commissary order patch is required." });
  }

  if (includeReceipt !== true || (expectedUpdatedAt !== null && typeof expectedUpdatedAt !== "string")) {
    return res.status(403).json({ok:false,message:"Orders are manual-save only. Reload the ordering tool and use Save Order."});
  }
  const row = await loadCommissaryOrderRow(recordId);
  const existing = row?.record_payload || null;
  if (Object.keys(patch).length && expectedUpdatedAt !== (existing?.updatedAt || null)) {
    return res.status(409).json({ok:false,message:"This order changed in another browser. Your changes were not saved. Record your edits, then reload and reapply them."});
  }
  const merged = {
    ...(existing || {}),
    ...patch,
    globalWeekOptOut: existing?.globalWeekOptOut === true,
    "Record ID": recordId,
    ...(includeReceipt === true ? { updatedAt: new Date().toISOString() } : {}),
  };
  const validationError = commissaryWriteValidation([merged], context);
  if (validationError) return res.status(400).json({ ok: false, message: validationError });
  if (increasesRetiredEastsideDeli(existing, merged)) return res.status(409).json({ ok: false, message: "Turkey Apple Brie Sandwich is no longer available for Eastside orders. Reload before saving." });
  if (increasesRetiredCricketBalti(existing, merged)) return res.status(409).json({ ok: false, message: "Cricket Balti orders now use Balti Pilot. Reload to see the new menu." });
  if (await increasesUnavailableDawsonItems(existing, merged)) {
    return res.status(409).json({ ok: false, message: "Dawson removed an item from Roxanne ordering. Refresh before adding quantities." });
  }


  const fractionalWholeUnitKeys = invalidWholeUnitSaladQuantities(merged.quantities, merged.weekStart);
  const changedFractionalKeys = fractionalWholeUnitKeys.filter((key) => {
    const [itemId, delivery] = key.split("|");
    return Number(merged.quantities?.[itemId]?.[delivery] || 0) !== Number(existing?.quantities?.[itemId]?.[delivery] || 0);
  });
  if (changedFractionalKeys.length) {
    return res.status(400).json({ ok: false, message: "Salad dressings, vinaigrettes, spring mix, spinach, and arugula must be ordered in whole units. Existing split quantities remain grandfathered until an operator changes them." });
  }

  const reductions = existing ? standingOrderReductions(existing, merged) : [];
  if (reductions.length) {
    const approval = merged.standingOrderChangeApproval;
    if (!approval || approval.baselineUpdatedAt !== existing.updatedAt || Number(approval.reductionCount) !== reductions.length) {
      return res.status(409).json({ ok: false, message: "Saved standing orders would be reduced or removed. Reload the order and explicitly confirm what should happen to the standing quantities." });
    }
  }

  if (isWeekLocked(merged.weekStart)) return res.status(409).json({ok:false,message:"The order cutoff has passed."});
  if (!await writeCommissaryOrderRow(recordId, row, merged, context)) {
    return res.status(409).json({ ok: false, message: "The cafe order changed while saving. Try again." });
  }

  return res.status(200).json({
    ok: true,
    source: "supabase",
    tool: "commissaryOrders",
    recordId,
    updatedAt: merged.updatedAt || "",
    patchedFields: Object.keys(patch).length,
    globalWeekOptOut: merged.globalWeekOptOut,
    ...(includeReceipt === true ? { savedRecord: merged } : {}),
    message: "Saved Commissary order changes to Supabase.",
  });
}

async function setRoxanneDawsonItemAvailability(req, res) {
  const { weekStart, itemId, available } = req.body || {};
  if (typeof weekStart !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)
    || weekStart < ROXANNE_DAWSON_EFFECTIVE_WEEK || typeof itemId !== "string"
    || !itemId.startsWith("roxanne-dawson|") || itemId.length > 300 || typeof available !== "boolean") {
    return res.status(400).json({ ok: false, message: "Select a valid Dawson item and service week." });
  }
  if (isWeekLocked(weekStart)) return res.status(409).json({ ok: false, message: "Roxanne ordering is locked for this service week." });
  const recordId = roxanneDawsonAvailabilityId(weekStart);
  const row = await loadCommissaryOrderRow(recordId);
  const family = await findRecordFamilyRows(`rotation|${weekStart}|North|Dawson`, "record_id,record_payload");
  const projection = buildRoxanneDawsonProjection(family.map(({ record_payload }) => record_payload), weekStart, { includeUnavailable: true });
  if (!projection?.items.some(({ id }) => id === itemId)) {
    return res.status(409).json({ ok: false, message: "This item is not on the submitted Dawson menu. Refresh the rotation." });
  }
  const excluded = new Set(row?.record_payload?.excludedItemIds || []);
  if (available) excluded.delete(itemId);
  else excluded.add(itemId);
  const record = { "Record ID": recordId, "Record Type": "Roxanne Dawson Item Availability", "Service Week": weekStart, "Visible In Dashboard": true, excludedItemIds: [...excluded], updatedAt: new Date().toISOString() };
  if (isWeekLocked(weekStart)) return res.status(409).json({ ok: false, message: "Roxanne ordering is locked for this service week." });
  if (!await writeCommissaryOrderRow(recordId, row, record, { tool: "rotation", weekStart })) {
    return res.status(409).json({ ok: false, message: "Availability changed while saving. Refresh and try again." });
  }
  return res.status(200).json({ ok: true, record });
}

async function setCommissaryGlobalWeekOptOut(req, res) {
  const { cafe, weekStart, optedOut } = req.body || {};
  const now = new Date();
  if (!COMMISSARY_CAFES.has(cafe) || !commissaryServiceWeeks(now).includes(weekStart)
    || typeof optedOut !== "boolean" || !globalWeekOptOutRoute(cafe, weekStart)) {
    return res.status(400).json({ ok: false, message: "Select a valid cafe, service week, and Global station." });
  }

  // The cutoff still protects all order quantities. This action only sets the
  // pack-out notice on the exact cafe/week and never accepts an order payload.
  const context = { tool: "commissaryOrders" };
  const recordId = `commissaryOrder|${cafe.toLowerCase()}|${weekStart}`;
  const row = await loadCommissaryOrderRow(recordId);
  const existing = row?.record_payload;
  if (existing && (existing["Record Type"] !== "Commissary Order" || existing.cafe !== cafe || existing.weekStart !== weekStart)) {
    return res.status(409).json({ ok: false, message: "This cafe order identity changed. Reload before saving." });
  }
  if (optedOut && hasGlobalWeekQuantities(existing)) {
    return res.status(409).json({ ok: false, message: "This week already has Global quantities. Clear or review them before marking an intentional skip." });
  }
  if (Boolean(existing?.globalWeekOptOut) === optedOut) return res.status(200).json({ ok: true, record: existing || null });
  const record = { ...(existing || buildOrderRecord({ cafe, weekStart, now })), globalWeekOptOut: optedOut, updatedAt: now.toISOString() };
  if (!await writeCommissaryOrderRow(recordId, row, record, context)) return res.status(409).json({ ok: false, message: "The cafe order changed while saving. Reload and try again." });
  return res.status(200).json({ ok: true, record });
}

async function createTransfer(req, res) {
  const { records = [], context = {} } = req.body || {};
  if (!Array.isArray(records)) return res.status(400).json({ ok: false, message: "A single transfer record is required." });
  const validationError = transferWriteValidation(records, context);
  if (validationError) return res.status(400).json({ ok: false, message: validationError });
  const record = records[0];
  const expectedId = record["Record ID"];
  const existing = await supabaseFetch(`app_records?${queryString({ select: "record_id", record_id: `eq.${expectedId}`, limit: "1" })}`);
  if (existing?.length) {
    return res.status(409).json({ ok: false, message: "That transfer title already exists. Titles must be globally unique." });
  }
  const rows = buildBackboneRows(records, context);
  try {
    await supabaseFetch("app_records", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(rows),
    }, DEFAULT_SUPABASE_WRITE_TIMEOUT_MS);
  } catch (error) {
    if (error.statusCode === 409) {
      return res.status(409).json({ ok: false, message: "That transfer title already exists. Titles must be globally unique." });
    }
    throw error;
  }
  return res.status(201).json({ ok: true, source: "supabase", tool: "transfers", synced: 1, message: "Created shared transfer draft." });
}

async function deleteRecords(req, res) {
  const requestedIds = Array.isArray(req.body?.recordIds) ? req.body.recordIds.map(String).filter(Boolean) : [];
  if (!requestedIds.length) {
    return res.status(400).json({ ok: false, message: "No record IDs supplied for delete." });
  }

  const recordFamilyIds = await findRecordFamilyIds(requestedIds);
  const deleted = await deleteRecordIds(recordFamilyIds.length ? recordFamilyIds : requestedIds);

  return res.status(200).json({
    ok: true,
    source: "supabase",
    action: "deleteRecords",
    requested: requestedIds.length,
    deleted,
    recordIds: recordFamilyIds,
    message: `Deleted ${deleted} Supabase row${deleted === 1 ? "" : "s"} for ${requestedIds.length} requested record${requestedIds.length === 1 ? "" : "s"}.`,
  });
}

async function deleteTransfer(req, res) {
  const rawRecordId = req.body?.recordId;
  const recordId = typeof rawRecordId === "string" ? rawRecordId.trim() : "";
  if (getBackboneToolFromContext(req.body?.context) !== "transfers" || !/^transfer\|[^|]+$/.test(recordId)) {
    return res.status(400).json({ ok: false, message: "A valid transfer record and transfer context are required for delete." });
  }

  const recordFamilyIds = await findRecordFamilyIds([recordId]);
  const deletedIds = recordFamilyIds.length ? recordFamilyIds : [recordId];
  const deleted = await deleteRecordIds(deletedIds);
  return res.status(200).json({
    ok: true,
    source: "supabase",
    action: "deleteTransfer",
    deleted,
    recordId,
    message: "Deleted the saved transfer draft.",
  });
}

async function cleanupExpiredRecords(res) {
  const payload = await supabaseFetch("rpc/cleanup_expired_app_records", {
    method: "POST",
    body: JSON.stringify({}),
  });
  return res.status(200).json({
    ok: true,
    source: "supabase",
    cleanup: payload,
    message: "Supabase retention cleanup completed.",
  });
}

export default async function handler(req, res) {
  try {
    const body = req.body || {};
    const writeIds = [body.recordId, ...(Array.isArray(body.context?.replaceParentRecordIds) ? body.context.replaceParentRecordIds : []), ...(Array.isArray(body.recordIds) ? body.recordIds : []), ...(Array.isArray(body.records) ? body.records.flatMap(row => [row?.["Record ID"], row?.["Parent Record ID"]]) : [])];
    if (req.method === "POST" && writeIds.some(isCommissaryDigestRecord)) {
      return res.status(403).json({ ok: false, message: "Weekly Commissary delivery receipts are server-managed." });
    }
    if (req.method === "POST" && writeIds.some(isPrivatePlateRecord)) {
      return res.status(403).json({ ok: false, message: "Protect the Plate records require the private preview endpoint." });
    }
    if (req.method === "POST" && writeIds.some(isRoxanneDawsonAvailabilityId)) {
      return res.status(403).json({ ok: false, message: "Use the Dawson item availability action to update this roster." });
    }
    if (ssmtAccountsEnabled()) {
      if (req.method === "POST" && (guardLegacySsmtWrite(req.body) || req.body?.action === "cleanupExpiredRecords")) return res.status(403).json({ ok: false, message: "SSMT changes require the authenticated SSMT endpoint. Bulk cleanup is disabled while SSMT protection is active." });
      if (req.method === "GET" && getBackboneToolFromContext({tool:req.query?.tool}) === "ssmt") await ssmtIdentity(req);
    }
    if (req.method === "GET") return await loadRecords(req, res);
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ ok: false, message: "Method not allowed" });
    }

    if (req.body?.action === "cleanupExpiredRecords") return await cleanupExpiredRecords(res);
    if (req.body?.action === "setCommissaryGlobalWeekOptOut") return await setCommissaryGlobalWeekOptOut(req, res);
    if (req.body?.action === "setRoxanneDawsonItemAvailability") return await setRoxanneDawsonItemAvailability(req, res);
    if (req.body?.action === "patchCommissaryOrder") return await patchCommissaryOrder(req, res);
    if (req.body?.action === "upsertRecords" && Array.isArray(body.records) && body.records.some(record => record?.["Record Type"] === "Commissary Order" || /^commissaryOrder\|[^|]+\|\d{4}-\d{2}-\d{2}$/i.test(String(record?.["Record ID"] || "").trim()))) {
      return res.status(403).json({ok:false,message:"Orders require the current Save Order button."});
    }
    if (req.body?.action === "deleteTransfer") return await deleteTransfer(req, res);
    if (req.body?.action === "deleteRecords") return await deleteRecords(req, res);
    if (req.body?.action === "createTransfer") return await createTransfer(req, res);
    if (req.body?.action !== "upsertRecords") {
      return res.status(400).json({ ok: false, message: "Unsupported action." });
    }
    return await upsertRecords(req, res);
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      ok: false,
      source: "supabase",
      fallbackRecommended: Boolean(error.fallbackRecommended || error.statusCode === 503),
      message: error.message || "Supabase storage failed.",
      details: error.payload || null,
    });
  }
}
