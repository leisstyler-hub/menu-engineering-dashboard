import { ROXANNE_SAME_DAY_KEYS, usesRoxanneSameDayDelivery } from "./roxanneDailyDelivery.js";

export const ROXANNE_DAWSON_EFFECTIVE_WEEK = "2026-11-30";
export const ROXANNE_DAWSON_ORDER_VERSION = 1;

const DELIVERY_KEYS = Object.freeze(["friday", "monday", "wednesday"]);
export const ROXANNE_POPUP_DELIVERY_KEYS = Object.freeze(["monday", "wednesday"]);
export const ROXANNE_POPUP_SAME_DAY_KEYS = Object.freeze(["tuesday", "wednesday", "thursday"]);
const ROXANNE_CAFE = "Roxanne Coffee";
const DAWSON_PARENT_PREFIX = "rotation|";

const value = (record, keys) => keys.map((key) => record?.[key]).find((entry) => entry !== undefined && entry !== null && entry !== "") ?? "";
const text = (record, keys) => String(value(record, keys) || "").trim();
const number = (record, keys) => Number(value(record, keys) || 0);
const slug = (input) => String(input || "").trim().toLowerCase().replace(/[^a-z0-9.]+/g, "-").replace(/^-|-$/g, "");
const emptyDeliveryQuantities = () => Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]));

const recordId = (record) => text(record, ["Record ID", "recordId", "__supabaseRecordId"]);
const parentRecordId = (record) => text(record, ["Parent Record ID", "parentRecordId"]);
const freshness = (record) => Date.parse(text(record, ["Updated At", "Submitted At", "updatedAt", "submittedAt", "__supabaseUpdatedAt"])) || 0;

function newestByRecordId(records = []) {
  const latest = new Map();
  records.forEach((record, index) => {
    const id = recordId(record) || `missing-${index}`;
    const current = latest.get(id);
    if (!current || freshness(record) >= freshness(current)) latest.set(id, record);
  });
  return [...latest.values()];
}

function projectionItem(record, source) {
  const name = text(record, ["Menu Item / Selection", "Menu Item Selection", "itemName", "menuItemSelection"]);
  const selectionType = text(record, ["Selection Type", "selectionType"]);
  if (!name || /menu name/i.test(selectionType)) return null;
  const mrn = text(record, ["MRN", "mrn"]);
  const portion = text(record, ["Portion", "portion"]);
  const menu = text(record, ["Menu / Concept", "Menu Concept", "menuConcept", "menu"]);
  const itemWasteCost = number(record, ["True Cost", "trueCost", "Item + Waste Cost", "itemWasteCost"]);
  const identity = mrn || `${slug(name)}|${slug(portion)}`;
  return {
    id: `roxanne-dawson|${source}|${identity}`,
    source,
    station: source === "composedSalad" ? "Composed Salad" : "Pop-Up",
    menu,
    name,
    mrn,
    portion,
    selectionType,
    itemWasteCost,
  };
}

export const roxanneDawsonAvailabilityId = (weekStart) => `rotation|${weekStart}|North|Dawson-roxanne-items`;
export const isRoxanneDawsonAvailabilityId = (id) => /^rotation\|\d{4}-\d{2}-\d{2}\|North\|Dawson-roxanne-items$/.test(String(id || ""));

export function buildRoxanneDawsonProjection(rotationRecords = [], weekStart = "", { includeUnavailable = false } = {}) {
  if (weekStart < ROXANNE_DAWSON_EFFECTIVE_WEEK) return null;
  const parentId = `${DAWSON_PARENT_PREFIX}${weekStart}|North|Dawson`;
  const records = newestByRecordId(rotationRecords);
  const header = records.find((record) => recordId(record) === parentId && text(record, ["Record Type", "recordType"]) === "Rotation Header");
  if (!header || text(header, ["Status", "status"]).toLowerCase() !== "submitted") return null;

  const availability = records.find((record) => recordId(record) === roxanneDawsonAvailabilityId(weekStart));
  const excluded = new Set(Array.isArray(availability?.excludedItemIds) ? availability.excludedItemIds : []);
  const childRecords = records.filter((record) => parentRecordId(record) === parentId && text(record, ["Status", "status"]).toLowerCase() === "submitted");
  const selected = childRecords.flatMap((record) => {
    const stationKey = text(record, ["Station Key", "stationKey"]);
    if (stationKey === "salad") return [projectionItem(record, "composedSalad")].filter(Boolean);
    if (["global", "promotion"].includes(stationKey)) return [projectionItem(record, "global")].filter(Boolean);
    if (["carvery", "carveryPromotion"].includes(stationKey)) return [projectionItem(record, "carvery")].filter(Boolean);
    return [];
  });
  const roster = [...new Map(selected.map((item) => [item.id, item])).values()];
  const items = roster.filter((item) => includeUnavailable || !excluded.has(item.id));
  return {
    version: ROXANNE_DAWSON_ORDER_VERSION,
    sourceCafe: "Dawson",
    receivingCafe: ROXANNE_CAFE,
    weekStart,
    submittedAt: text(header, ["Submitted At", "submittedAt"]),
    includeGlobal: items.some((item) => item.source === "global"),
    includeCarvery: items.some((item) => item.source === "carvery"),
    ...(includeUnavailable ? { excludedItemIds: [...excluded] } : {}),
    items,
  };
}

export function emptyRoxanneDawsonOrder() {
  return { version: ROXANNE_DAWSON_ORDER_VERSION, sourceSubmittedAt: "", items: {}, quantities: {} };
}

export function normalizeRoxanneDawsonOrder(source = {}, projection = null, weekStart = projection?.weekStart || "") {
  const existing = source && typeof source === "object" ? source : {};
  weekStart ||= existing.weekStart || "";
  // Availability changes never erase quantities that Roxanne already saved.
  const projectedItems = projection ? [...new Map([
    ...Object.values(existing.items || {}).filter(({ id }) => Object.values(existing.quantities?.[id] || {}).some((value) => Number(value) > 0)),
    ...projection.items,
  ].map((item) => [item.id, item])).values()] : Object.values(existing.items || {});
  const items = Object.fromEntries(projectedItems.map((item) => {
    const saved = existing.quantities?.[item.id] || {};
    // Positive legacy batches keep their original run rather than inventing a daily split.
    const sameDay = ["composedSalad", "global", "carvery"].includes(item.source) && usesRoxanneSameDayDelivery(ROXANNE_CAFE, weekStart)
      && (existing.items?.[item.id]?.sameDay || !DELIVERY_KEYS.some((key) => Number(saved[key]) > 0));
    const { sameDay: priorCadence, ...identity } = item;
    return [item.id, { ...identity, ...(sameDay ? { sameDay: true } : {}), itemWasteCost: Number(item.itemWasteCost || 0) }];
  }));
  const quantities = Object.fromEntries(Object.values(items).map((item) => [item.id, Object.fromEntries(
    (item.sameDay ? roxanneDawsonDeliveryKeysForItem(item) : DELIVERY_KEYS).map((delivery) =>
      [delivery, Math.max(0, Math.floor(Number(existing.quantities?.[item.id]?.[delivery] || 0)))])
  )]));
  return {
    version: ROXANNE_DAWSON_ORDER_VERSION,
    ...(usesRoxanneSameDayDelivery(ROXANNE_CAFE, weekStart) && Object.values(items).some(({ sameDay }) => sameDay) ? { weekStart } : {}),
    sourceSubmittedAt: projection?.submittedAt || existing.sourceSubmittedAt || "",
    includeGlobal: projection?.includeGlobal ?? Boolean(existing.includeGlobal),
    includeCarvery: projection?.includeCarvery ?? Boolean(existing.includeCarvery),
    popUpSchedule: existing.popUpSchedule || "",
    legacyFridayResolvedAt: existing.legacyFridayResolvedAt || "",
    legacyFridayResolution: existing.legacyFridayResolution || "",
    items,
    quantities,
  };
}

export function roxanneDawsonOrderLines(record = {}) {
  if (record.cafe !== ROXANNE_CAFE || String(record.weekStart || "") < ROXANNE_DAWSON_EFFECTIVE_WEEK) return [];
  const order = normalizeRoxanneDawsonOrder(record.roxanneDawson, null, record.weekStart);
  return Object.values(order.items).map((item) => {
    const quantities = order.quantities[item.id] || emptyDeliveryQuantities();
    const total = Object.values(quantities).reduce((sum, quantity) => sum + Number(quantity || 0), 0);
    return { ...item, ...quantities, total, orderUnit: "item", orderUnitCost: Number(item.itemWasteCost || 0) };
  }).filter((line) => line.total > 0);
}

export function roxanneDawsonDeliveryKeysForItem(item = {}) {
  if (item.source === "composedSalad") return item.sameDay ? ROXANNE_SAME_DAY_KEYS : DELIVERY_KEYS;
  return item.sameDay ? ROXANNE_POPUP_SAME_DAY_KEYS : ROXANNE_POPUP_DELIVERY_KEYS;
}

export function roxannePopUpLegacyFridayQuantities(order = {}) {
  return Object.values(order.items || {}).filter((item) => item.source !== "composedSalad").map((item) => ({
    item,
    quantity: Number(order.quantities?.[item.id]?.friday || 0),
  })).filter(({ quantity }) => quantity > 0);
}

export function resolveRoxannePopUpLegacyFriday(order = {}, strategy = "move-to-monday") {
  if (!["move-to-monday", "clear"].includes(strategy)) throw new Error("Unsupported Roxanne Pop-Up schedule resolution.");
  const normalized = normalizeRoxanneDawsonOrder(order, null, order.weekStart);
  const quantities = Object.fromEntries(Object.entries(normalized.quantities).map(([id, delivery]) => {
    const item = normalized.items[id];
    if (!item || item.source === "composedSalad" || !(Number(delivery.friday) > 0)) return [id, delivery];
    return [id, {
      ...delivery,
      friday: 0,
      monday: strategy === "move-to-monday" ? Number(delivery.monday || 0) + Number(delivery.friday || 0) : Number(delivery.monday || 0),
    }];
  }));
  return { ...normalized, quantities, popUpSchedule: "tuesday-wednesday-thursday", legacyFridayResolvedAt: new Date().toISOString(), legacyFridayResolution: strategy };
}

export function hasRoxanneDawsonProjection(cafe, weekStart) {
  return cafe === ROXANNE_CAFE && String(weekStart || "") >= ROXANNE_DAWSON_EFFECTIVE_WEEK;
}
