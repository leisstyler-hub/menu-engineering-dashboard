import { sonicGraceNonProteinLines, usesSonicGraceNonProteinTransfer } from "./sonicGraceNonProteinTransfer.js";
import { isExcludedGlobalOrderItem } from "./globalOrderingExclusions.js";
import { COMMISSARY_ITEM_BY_ID, COMMISSARY_RETIRED_ORDER_ITEMS, SALAD_BAR_COST_SOURCE, commissaryItemMapForCafeWeek, commissaryItemMapForWeek, commissaryOrderItemsForCafeWeek, isWholeUnitSaladItem } from "./commissaryCatalog.js";
import { DEFAULT_COMMISSARY_METADATA } from "./commissaryMetadata.js";
import { GRILL_LTO_PREP_ITEM_IDS, GRILL_LTO_PROGRAM } from "./grillLtoCatalog.js";
import { DELI_ORDERING_PREP_ITEM_IDS, DELI_ORDERING_PROGRAM } from "./deliCycleCatalog.js";
import { BALTI_PILOT_MENU, BALTI_PILOT_PREP, BALTI_PILOT_PREP_PORTION_CUPS } from "./baltiPilotCatalog.js";
import { GLOBAL_ORDERING_PREP_ITEM_IDS, GLOBAL_ORDERING_PROGRAM } from "./globalCycleCatalog.js";
import { BREAKFAST_ORDERING_ITEM_IDS, BREAKFAST_ORDERING_PREP_ITEM_IDS, BREAKFAST_ORDERING_PROGRAM } from "./breakfastCatalog.js";
import { DAILY_GLOBAL_ORDER_VERSION, DAILY_GLOBAL_PREP_ITEM_IDS, DAILY_GLOBAL_PROGRAM, GEMINI_DAILY_GLOBAL_PROGRAM, LEGACY_TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM, PRESCRIBED_DAILY_GLOBAL_CAFES, SELECTABLE_DAILY_GLOBAL_CAFES, TWO_DAY_GLOBAL_BUILDER_CAFES, TWO_DAY_GLOBAL_BUILD_SLOTS, dailyGlobalProgramForCafe } from "./dailyGlobalCatalog.js";
import { globalPrepCupsPerUnit, globalPrepPackageRule } from "./globalPrepDisplayPolicy.js";
import { COMMISSARY_HUBS, COMMISSARY_STATIONS, commissaryHubFor, cafeRoutesToHub, cafeRoutesToPackoutHub, isCafeStationEnabled } from "./commissaryRouting.js";
import { filterCommissaryComponents, filterGrillCommissaryComponents, isExcludedLoosePrepItem, isGlobalInUnitRiceComponent, prepareCommissaryComponents, prepareGlobalCommissaryComponents, prepareGlobalTransferComponents, prepareLeoGlobalCommissaryComponents, prepareLeoGlobalTransferComponents } from "./commissaryPrepPolicy.js";
import { normalizeRoxanneDawsonOrder, roxanneDawsonOrderLines, roxanneDawsonDeliveryKeysForItem } from "./roxanneDawsonProjection.js";
import { ROXANNE_DAILY_SERVICE_DAYS, ROXANNE_SAME_DAY_KEYS, projectRoxanneSameDayLine, roxanneDayDeliveryKey, usesRoxanneSameDayDelivery } from "./roxanneDailyDelivery.js";
import { normalizeRoxanneFlatbreadOrder, normalizeRoxanneSoupOrder, roxanneFlatbreadOrderLines, roxanneSoupOrderLines } from "./roxanneCricketPrograms.js";
import { FRESH_FIVE_ITEMS, FRESH_FIVE_ORDER_VERSION, FRESH_FIVE_SERVICE_DAYS, freshFiveCycleForWeek, freshFiveProgramForCafe, isFreshFiveEligibleCafe, usesDailyFreshFiveCadence } from "./freshFiveCatalog.js";
import { EVEREST_COMPOSED_SALAD_ORDER_VERSION, everestComposedSaladCycleForWeek } from "./everestComposedSaladCatalog.js";
import { COMPOSED_SALAD_ORDER_VERSION, composedSaladCycleForWeek, isComposedSaladEligibleCafe } from "./composedSaladCatalog.js";
import { FLATBREAD_PREP_COMPONENTS } from "./flatbreadPrepCatalog.js";
import { GLOBAL_COMMISSARY_PRODUCTION } from "./globalProductionCatalog.js";
import { PREPARED_FOODS_RECIPES } from "./preparedFoodsRecipeCatalog.js";
import { COMMISSARY_TEST_WEEK_DELIVERIES, COMMISSARY_TEST_WEEK_START, isCommissaryTestWeek } from "./commissaryTestWeek.js";

export const PACIFIC_TIME_ZONE = "America/Los_Angeles";
export const DELIVERY_KEYS = Object.freeze(DEFAULT_COMMISSARY_METADATA.deliveries.map(({ key }) => key));
export const COMMISSARY_ORDER_UNIT_VERSION = 2;
export const COMMISSARY_GRILL_ORDER_VERSION = 2;
export const COMMISSARY_DELI_ORDER_VERSION = 2;
export const COMMISSARY_GLOBAL_ORDER_VERSION = 3;
export const COMMISSARY_BREAKFAST_ORDER_VERSION = 1;
export const COMMISSARY_PACKOUT_PACKET_VERSION = 3;
export const COMMISSARY_STATION_ORDER = Object.freeze(["Salad Bar", "Composed Salads", "Everest Composed Salads", "Fresh Five", "Soups", "Flatbreads", "Breakfast", "Deli", "Grill", "Daily Global", "Global"]);
export const COMMISSARY_PREP_BOARD_PILOT_WEEK = "2027-01-04";
export const COMMISSARY_PREP_BOARD_START_WEEK = "2026-11-30";
export const DELI_FINISHED_PACKOUT_EFFECTIVE_WEEK = "2026-12-14";
export const FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK = "2026-12-14";
export const COMMISSARY_PREP_BOARD_PHASES = Object.freeze(["production", "assembly", "packout"]);
export const COMMISSARY_FINISHED_PREP_ITEM_IDS = Object.freeze([
  ...new Set(DELI_ORDERING_PROGRAM.cycleWeeks.flatMap(({ items }) => items.map(({ mrn }) => `prep-finished|deli|${mrn}`))
    .concat((DELI_ORDERING_PROGRAM.standingOrderItemMrns || []).map((mrn) => `prep-finished|deli|${mrn}`))),
  ...BREAKFAST_ORDERING_ITEM_IDS.map((id) => `prep-finished|breakfast|${id}`),
  "leo-hand-fruit|1638.1",
]);
export const LEO_SITE_CAFES = Object.freeze(["Gemini", "Odyssey", "Eclipse"]);
export const COMMISSARY_PACKOUT_CHECKERS_BY_HUB = Object.freeze({
  Cricket: Object.freeze(["MC", "SM", "DC", "JG", "AN"]),
  Sonic: Object.freeze(["BH", "GM"]),
  Blueshift: Object.freeze(["BW", "BP", "JD", "AG"]),
});
export const LEO_HAND_FRUIT = Object.freeze({
  id: "leo-hand-fruit|1638.1",
  menu: "AMZ: Deli Core",
  name: "Acey Mac Apple",
  mrn: "1638.1",
  portion: "1 each",
  itemWasteCost: 0.421,
  glCode: "4111012",
});

export const GLOBAL_UNIT_PREPARATION_NOTES = Object.freeze({
  "AMZ: Balti": "Rice and naan purchased and prepared in unit.",
  "AMZ: House of Teriyaki": "Rice purchased and prepared in unit.",
  "AMZ: Lemongrass + Lime": "Rice purchased and prepared in unit.",
  "AMZ: Lotus": "Rice purchased and prepared in unit.",
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const PREP_BOARD_COMPLETION_ID = /^prep-board\|(production|assembly|packout)\|[a-z0-9]{7}$/;
const pad = (value) => String(value).padStart(2, "0");
const reviewedItemWasteCost = (value) => Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0;
const GLOBAL_SOURCE_BY_MENU_MRN = new Map(GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items }) => items.map((item) => [`${item.menu}|${String(item.mrn)}`, item.id]))));

function globalProductionSourceId(menu = "", mrn = "") {
  const key = `${menu}|${String(mrn)}`;
  return GLOBAL_SOURCE_BY_MENU_MRN.get(key)
    || (menu === "AMZ: Bibimbowl" && mrn ? `daily-bibimbowl|${mrn}|1-bowl` : "");
}

function uniqueGlobalComponents(components = []) {
  const rows = new Map();
  components.forEach((component) => {
    const identity = String(component.mrn || component.id || component.name || "");
    const key = `${identity}|${String(component.unit || "").toLowerCase()}`;
    if (!rows.has(key)) rows.set(key, component);
  });
  return [...rows.values()];
}

function leoDailyGlobalComponents(dayDefinition = {}, protein = {}, weekStart = "", { transfer = false } = {}) {
  const directMap = transfer ? GLOBAL_ORDERING_PROGRAM.itemTransferComponents : GLOBAL_ORDERING_PROGRAM.itemPrepComponents;
  const prepare = transfer ? prepareLeoGlobalTransferComponents : prepareLeoGlobalCommissaryComponents;
  const expand = (component) => {
    const sourceId = globalProductionSourceId(dayDefinition.menu, component?.mrn);
    const expanded = sourceId ? prepare(directMap?.[sourceId] || [], weekStart, sourceId) : [];
    return expanded.length ? expanded : [{ ...component, quantity: Number(component?.quantity || 1), unit: component?.unit || component?.portion || "plate portion" }];
  };
  return uniqueGlobalComponents([
    ...expand(protein),
    ...(dayDefinition.components || []).flatMap(expand),
    ...(dayDefinition.garnish ? expand(dayDefinition.garnish) : []),
  ]).map((component) => ({ ...component, carryThroughPhases: true, productionPhase: component.productionPhase || prepProductionType(component) }));
}

export function isPrepBoardCompletionId(value) {
  return PREP_BOARD_COMPLETION_ID.test(String(value || ""));
}

export function isGeneratedPrepCompletionId(value) {
  const id = String(value || "").trim();
  return id.length <= 240
    && /^(?:global-prep|global-production|grill-prep|deli-prep|breakfast-prep|daily-global|prep-finished\|(?:soup|flatbread|fresh-five|everest-composed-salad))\|[a-z0-9.|_-]+$/i.test(id);
}

function prepBoardCompletionId(phase, value) {
  let hash = 2166136261;
  for (const character of String(value || "")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `prep-board|${phase}|${(hash >>> 0).toString(36).padStart(7, "0").slice(-7)}`;
}

export function packoutCheckerCompletionId(hub, cafe, station, initials) {
  return prepBoardCompletionId("packout", `checker|${hub}|${cafe}|${station}|${initials}`);
}

export function isoDate(date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return isoDate(date);
}

export function mondayForIsoDate(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  const day = date.getUTCDay();
  return addDays(iso, day === 0 ? -6 : 1 - day);
}

export function pacificParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PACIFIC_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now).reduce((result, part) => ({ ...result, [part.type]: part.value }), {});
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

export function cutoffDateForWeek(weekStart) {
  // Tyler's one-week exception: Buzz c57d644dd0f1ced70681453e0570970f3b03692454a7ebe64eb1717ff4295ab2.
  if (weekStart === "2026-11-02") return "2026-10-29";
  return addDays(weekStart, -5);
}

export function cutoffLabelForWeek(weekStart) {
  const date = cutoffDateForWeek(weekStart);
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
  return `${weekday} ${formatShortDate(date)} at 5:00 PM Pacific`;
}

export function isWeekLocked(weekStart, now = new Date()) {
  if (!ISO_DATE.test(String(weekStart || ""))) return true;
  const current = pacificParts(now);
  const cutoff = cutoffDateForWeek(weekStart);
  return current.date > cutoff || (current.date === cutoff && (current.hour > 17 || (current.hour === 17 && current.minute >= 0)));
}

export function firstOpenWeek(now = new Date()) {
  const current = pacificParts(now).date;
  let monday = mondayForIsoDate(current);
  while (isWeekLocked(monday, now)) monday = addDays(monday, 7);
  return monday;
}

export function latestPrepWeek(now = new Date()) {
  return addDays(firstOpenWeek(now), -7);
}

export function selectableWeeks(now = new Date(), count = 12) {
  const first = firstOpenWeek(now);
  return Array.from({ length: count }, (_, index) => addDays(first, index * 7));
}

export function commissaryServiceWeeks(now = new Date()) {
  const open = firstOpenWeek(now);
  return [COMMISSARY_TEST_WEEK_START, ...Array.from({ length: 8 }, (_, index) => addDays(open, -(8 - index) * 7)), ...selectableWeeks(now, 16)];
}

export function formatShortDate(iso) {
  return new Intl.DateTimeFormat("en-US", { month: "numeric", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

export function weekLabel(weekStart) {
  return `${formatShortDate(weekStart)}–${formatShortDate(addDays(weekStart, 4))}`;
}

const DELIVERY_DAY_OFFSETS = Object.freeze({ sunday: -1, friday: -3, monday: 0, tuesday: 1, wednesday: 2, thursday: 3, "friday-service": 4, saturday: 5 });
export const PREP_DELIVERY_KEYS = Object.freeze(["sunday", ...DELIVERY_KEYS, "tuesday", "thursday", "friday-service", "saturday"]);
export const DATED_DELIVERY_LABEL_EFFECTIVE_WEEK = "2026-12-07";

const WEEKDAY_LABELS = Object.freeze(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);

export function formatDayDate(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  return `${WEEKDAY_LABELS[date.getUTCDay()]} ${formatShortDate(iso)}`;
}

export function isDatedDeliveryLabelWeek(weekStart) {
  return String(weekStart || "") >= DATED_DELIVERY_LABEL_EFFECTIVE_WEEK;
}

export function serviceDateLabel(weekStart, dayOffsets) {
  const labels = dayOffsets.map((offset) => formatDayDate(addDays(weekStart, offset)));
  return `${labels.join("–")} service`;
}

export function deliveryScheduleForServiceDay(weekStart, dayIndex) {
  // Daily Global is produced one delivery ahead: Monday service arrives Friday;
  // Tuesday-Thursday arrive Monday; Friday arrives Thursday; weekends arrive Friday.
  const deliveryOffset = dayIndex === 0 ? -3 : dayIndex <= 3 ? 0 : dayIndex === 4 ? 3 : 4;
  return {
    deliveryDate: addDays(weekStart, deliveryOffset),
    deliveryLabel: formatDayDate(addDays(weekStart, deliveryOffset)),
    serviceDate: addDays(weekStart, dayIndex),
    serviceLabel: serviceDateLabel(weekStart, [dayIndex]),
  };
}

export const EVEREST_SAME_DAY_EFFECTIVE_WEEK = "2026-12-21";
export const EVEREST_FRIDAY_SERVICE_DELIVERY = Object.freeze({ key: "friday-service", day: "Friday", detail: "Everest Friday service (same day)" });
export const EVEREST_SAME_DAY_PACKET_DELIVERIES = Object.freeze([
  { key: "tuesday", day: "Tuesday", detail: "Everest Tuesday service (same day)" },
  { key: "thursday", day: "Thursday", detail: "Everest Thursday service (same day)" },
  EVEREST_FRIDAY_SERVICE_DELIVERY,
]);
export const usesEverestSameDayDelivery = (cafe, weekStart) => cafe === "Everest"
  && String(weekStart || "") >= EVEREST_SAME_DAY_EFFECTIVE_WEEK && !isCommissaryTestWeek(weekStart);
const EVEREST_SAME_DAY_KEYS = Object.freeze(["monday", "tuesday", "wednesday", "thursday", EVEREST_FRIDAY_SERVICE_DELIVERY.key]);

export function roxanneSameDayDeliverySlots(weekStart) {
  return ROXANNE_SAME_DAY_KEYS.map((key, index) => {
    const date = addDays(weekStart, index);
    return { key, day: WEEKDAY_LABELS[index + 1], date, title: `Delivery ${formatDayDate(date)}`, detail: "Roxanne same-day service" };
  });
}

export function dailyGlobalDeliveryScheduleForServiceDay(weekStart, dayIndex, cafe = "") {
  if (usesEverestSameDayDelivery(cafe, weekStart) && EVEREST_SAME_DAY_KEYS[dayIndex]) {
    const serviceDate = addDays(weekStart, dayIndex);
    return { deliveryDate: serviceDate, deliveryLabel: formatDayDate(serviceDate), serviceDate, serviceLabel: serviceDateLabel(weekStart, [dayIndex]) };
  }
  if (isCommissaryTestWeek(weekStart)) {
    const schedule = COMMISSARY_TEST_WEEK_DELIVERIES[dayIndex];
    if (!schedule) return deliveryScheduleForServiceDay(weekStart, dayIndex);
    return {
      deliveryDate: addDays(weekStart, schedule.deliveryOffset),
      deliveryLabel: formatDayDate(addDays(weekStart, schedule.deliveryOffset)),
      serviceDate: addDays(weekStart, schedule.serviceOffset),
      serviceLabel: serviceDateLabel(weekStart, [schedule.serviceOffset]),
    };
  }
  if (!PRESCRIBED_DAILY_GLOBAL_CAFES.includes(cafe)) return deliveryScheduleForServiceDay(weekStart, dayIndex);
  const deliveryOffset = dayIndex === 0 ? -3 : dayIndex - 1;
  return {
    deliveryDate: addDays(weekStart, deliveryOffset),
    deliveryLabel: formatDayDate(addDays(weekStart, deliveryOffset)),
    serviceDate: addDays(weekStart, dayIndex),
    serviceLabel: serviceDateLabel(weekStart, [dayIndex]),
  };
}

export const CRICKET_SUNDAY_DELIVERY_EFFECTIVE_WEEK = "2026-12-21";

// "friday" remains the persisted Monday-service bucket (orders and task completion).
// Only the physical delivery calendar changes, never the service day or S4 period.
export function isCricketSundayDelivery(weekStart, deliveryKey, hub) {
  return deliveryKey === "friday" && hub === "Cricket"
    && weekStart >= CRICKET_SUNDAY_DELIVERY_EFFECTIVE_WEEK && !isCommissaryTestWeek(weekStart);
}

export function deliveryDateForWeek(weekStart, deliveryKey, hub = "") {
  return addDays(weekStart, isCricketSundayDelivery(weekStart, deliveryKey, hub)
    ? -1 : DELIVERY_DAY_OFFSETS[deliveryKey] ?? 0);
}

export function physicalDeliveryForHub(delivery, weekStart, hub = "") {
  return {
    ...delivery,
    day: isCricketSundayDelivery(weekStart, delivery.key, hub) ? "Sunday" : delivery.day,
    date: deliveryDateForWeek(weekStart, delivery.key, hub),
  };
}

export function cafeStationDeliveriesForWeek(deliveries, weekStart, cafe, station) {
  return deliveriesForWeek(deliveries, weekStart, commissaryHubFor(cafe, station, weekStart));
}

export function deliveriesForWeek(deliveries, weekStart, hub = "") {
  return deliveries.map((slot) => {
    const delivery = physicalDeliveryForHub(slot, weekStart, hub);
    const date = formatShortDate(delivery.date);
    if (!isDatedDeliveryLabelWeek(weekStart)) return { ...delivery, title: `${delivery.day} ${date}`, titleEs: `${delivery.day === "Friday" ? "Viernes" : delivery.day === "Monday" ? "Lunes" : "Miércoles"} ${date}` };
    const serviceOffsets = delivery.key === "friday" ? [0] : delivery.key === "monday" ? [1, 2] : [3, 4];
    return {
      ...delivery,
      title: `Delivery ${delivery.day} ${date}`,
      detail: serviceDateLabel(weekStart, serviceOffsets),
      titleEs: `Entrega ${delivery.day === "Sunday" ? "domingo" : delivery.day === "Friday" ? "viernes" : delivery.day === "Monday" ? "lunes" : "miércoles"} ${date}`,
      detailEs: serviceDateLabel(weekStart, serviceOffsets),
      usesDatedLabel: true,
    };
  });
}

export function transferPeriod(weekStart) {
  return { start: addDays(weekStart, -3), end: addDays(weekStart, 3) };
}

export function emptyQuantities(weekStart, cafe = "") {
  return Object.fromEntries(commissaryOrderItemsForCafeWeek(cafe, weekStart).map(({ id }) => [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]))]));
}

const wholeQuantity = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
};

export function grillCycleForWeek(weekStart) {
  if (!ISO_DATE.test(String(weekStart || "")) || weekStart < GRILL_LTO_PROGRAM.anchorWeekStart) return null;
  const elapsedDays = Math.round((new Date(`${weekStart}T00:00:00Z`) - new Date(`${GRILL_LTO_PROGRAM.anchorWeekStart}T00:00:00Z`)) / 86400000);
  const cycleIndex = Math.floor(elapsedDays / 7) % GRILL_LTO_PROGRAM.cycleLengthWeeks;
  return GRILL_LTO_PROGRAM.cycleWeeks[cycleIndex] || null;
}

export function isGrillEligibleCafe(cafe) {
  return GRILL_LTO_PROGRAM.eligibleCafes.includes(cafe) && isCafeStationEnabled(cafe, COMMISSARY_STATIONS.GRILL);
}

export function isGrillCoreAvailable(cafe, weekStart) {
  if (!ISO_DATE.test(String(weekStart || "")) || !isGrillEligibleCafe(cafe)) return false;
  const start = GRILL_LTO_PROGRAM.coreStartWeekByCafe?.[cafe] || GRILL_LTO_PROGRAM.coreDefaultStartWeek || GRILL_LTO_PROGRAM.effectiveDate;
  return Boolean(start && weekStart >= start);
}

export function deliCycleForWeek(weekStart) {
  if (!ISO_DATE.test(String(weekStart || "")) || weekStart < DELI_ORDERING_PROGRAM.anchorWeekStart) return null;
  const elapsedDays = Math.round((new Date(`${weekStart}T00:00:00Z`) - new Date(`${DELI_ORDERING_PROGRAM.anchorWeekStart}T00:00:00Z`)) / 86400000);
  const cycleIndex = Math.floor(elapsedDays / 7) % DELI_ORDERING_PROGRAM.cycleLengthWeeks;
  return DELI_ORDERING_PROGRAM.cycleWeeks[cycleIndex] || null;
}

// Retirement is an availability policy, not a destructive order migration.
export function isEastsideDeliRetired(mrn, cafe, weekStart) {
  return String(mrn) === "37001.21" && ISO_DATE.test(String(weekStart || ""))
    && weekStart >= "2026-12-21"
    && ["Sonic", "Blueshift"].includes(commissaryHubFor(cafe, COMMISSARY_STATIONS.DELI, weekStart));
}

export function deliCycleForCafeWeek(weekStart, cafe) {
  const cycle = deliCycleForWeek(weekStart);
  return cycle && { ...cycle, items: cycle.items.filter(({ mrn }) => !isEastsideDeliRetired(mrn, cafe, weekStart)) };
}

export function increasesRetiredEastsideDeli(existing, next) {
  const mrn = "37001.21";
  return isEastsideDeliRetired(mrn, next?.cafe, next?.weekStart)
    && DELIVERY_KEYS.some(day => Number(next?.deli?.quantities?.[mrn]?.[day] || 0) > Number(existing?.deli?.quantities?.[mrn]?.[day] || 0));
}

export function isDeliEligibleCafe(cafe) {
  return DELI_ORDERING_PROGRAM.eligibleCafes.includes(cafe) && isCafeStationEnabled(cafe, COMMISSARY_STATIONS.DELI);
}

const LEGACY_BALTI_MENU = "AMZ: Balti";
const LEGACY_BALTI_ID = "global|amz-balti|";
const PILOT_EFFECTIVE_WEEK = "2026-12-28";
const legacyBaltiHasQuantity = (global) => Object.entries(global?.quantities || {}).some(([id,q]) =>
  id.startsWith(LEGACY_BALTI_ID) && DELIVERY_KEYS.some(day => Number(q?.[day] || 0) > 0));

export function increasesRetiredCricketBalti(existing, next) {
  if (next?.weekStart < PILOT_EFFECTIVE_WEEK || !cafeRoutesToHub(next?.cafe, COMMISSARY_STATIONS.GLOBAL, "Cricket", next?.weekStart)) return false;
  return Object.entries(next?.global?.quantities || {}).some(([id,q]) => id.startsWith(LEGACY_BALTI_ID) &&
    DELIVERY_KEYS.some(day => Number(q?.[day] || 0) > Number(existing?.global?.quantities?.[id]?.[day] || 0)));
}

export function globalCycleForWeek(weekStart, cafe = "", { includeLegacyBalti = false, savedGlobal = null } = {}) {
  if (!ISO_DATE.test(String(weekStart || "")) || weekStart < GLOBAL_ORDERING_PROGRAM.anchorWeekStart) return null;
  const elapsedDays = Math.round((new Date(`${weekStart}T00:00:00Z`) - new Date(`${GLOBAL_ORDERING_PROGRAM.anchorWeekStart}T00:00:00Z`)) / 86400000);
  const cycleIndex = Math.floor(elapsedDays / 7) % GLOBAL_ORDERING_PROGRAM.cycleLengthWeeks;
  const cycle = GLOBAL_ORDERING_PROGRAM.cycleWeeks[cycleIndex] || null;
  if (!cycle) return null;
  const pilot = weekStart >= PILOT_EFFECTIVE_WEEK && cafeRoutesToHub(cafe, COMMISSARY_STATIONS.GLOBAL, "Cricket", weekStart);
  return {
    ...cycle,
    menus: cycle.menus.flatMap((menu) => {
      const clean = { ...menu, items: menu.items.filter((item) => !isUnitLevelGlobalAlaCarteItem(item) && !isExcludedGlobalOrderItem(item)) };
      if (!pilot || menu.menu !== LEGACY_BALTI_MENU) return [clean];
      if (includeLegacyBalti) return [BALTI_PILOT_MENU, clean];
      return legacyBaltiHasQuantity(savedGlobal)
        ? [BALTI_PILOT_MENU, { ...clean, label: "Balti (saved order)", retired: true }]
        : [BALTI_PILOT_MENU];
    }),
  };
}

export function isGlobalEligibleCafe(cafe, weekStart = "") {
  if (cafe === "Everest" && String(weekStart) >= "2026-12-07") return false;
  return GLOBAL_ORDERING_PROGRAM.eligibleCafes.includes(cafe) && isCafeStationEnabled(cafe, COMMISSARY_STATIONS.GLOBAL);
}

export function dailyGlobalCycleForWeek(weekStart, cafe = "") {
  const program = isCommissaryTestWeek(weekStart)
    ? dailyGlobalProgramForCafe(cafe, weekStart)
    : PRESCRIBED_DAILY_GLOBAL_CAFES.includes(cafe)
    ? dailyGlobalProgramForCafe(cafe, weekStart)
    : String(weekStart) < "2026-12-07"
      ? (cafe === "Gemini" || !cafe ? GEMINI_DAILY_GLOBAL_PROGRAM : LEGACY_TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM)
      : dailyGlobalProgramForCafe(cafe, weekStart);
  if (!ISO_DATE.test(String(weekStart || "")) || weekStart < program.anchorWeekStart) return null;
  const elapsedDays = Math.round((new Date(`${weekStart}T00:00:00Z`) - new Date(`${program.anchorWeekStart}T00:00:00Z`)) / 86400000);
  const cycleIndex = Math.floor(elapsedDays / 7) % program.cycleLengthWeeks;
  return program.cycleWeeks[cycleIndex] || null;
}

export function isDailyGlobalEligibleCafe(cafe, weekStart = "") {
  return (dailyGlobalProgramForCafe(cafe, weekStart).eligibleCafes.includes(cafe) || (!isCommissaryTestWeek(weekStart) && LEGACY_TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM.eligibleCafes.includes(cafe)))
    && isCafeStationEnabled(cafe, COMMISSARY_STATIONS.DAILY_GLOBAL, weekStart);
}

export function globalWeekOptOutRoute(cafe, weekStart) {
  const daily = isDailyGlobalEligibleCafe(cafe, weekStart) && dailyGlobalCycleForWeek(weekStart, cafe);
  const weekly = isGlobalEligibleCafe(cafe, weekStart);
  const stationKey = daily || (!weekly && isDailyGlobalEligibleCafe(cafe, weekStart)) ? COMMISSARY_STATIONS.DAILY_GLOBAL
    : weekly ? COMMISSARY_STATIONS.GLOBAL : null;
  if (!stationKey) return null;
  const hub = COMMISSARY_HUBS.find(({ key }) => cafeRoutesToPackoutHub(cafe, stationKey, key, weekStart))?.key;
  return hub ? { station: stationKey === COMMISSARY_STATIONS.DAILY_GLOBAL ? "Daily Global" : "Global", hub } : null;
}

export function hasGlobalWeekQuantities(record = {}) {
  const positive = (value) => value && typeof value === "object"
    ? Object.values(value).some(positive) : Number(value) > 0;
  return positive(record.global?.quantities) || positive(record.dailyGlobal?.quantities)
    || positive(record.dailyGlobal?.componentQuantities)
    || Object.values(record.dailyGlobal?.builds || {}).some((build) => positive(build?.quantities));
}

export function globalWeekOptOutLine(record = {}, hub) {
  if (record.globalWeekOptOut !== true || hasGlobalWeekQuantities(record)) return null;
  const route = globalWeekOptOutRoute(record.cafe, record.weekStart);
  if (!route || (hub && hub !== route.hub)) return null;
  return {
    id: `week-opt-out|${record.cafe}|${record.weekStart}`,
    cafe: record.cafe, station: route.station, sourceCafe: route.hub,
    name: "Week Opt Out", weekOptOut: true, quantity: 0, orderUnit: "",
  };
}

export function isSelectableDailyGlobalCafe(cafe = "", weekStart = "") {
  return isCommissaryTestWeek(weekStart) || SELECTABLE_DAILY_GLOBAL_CAFES.includes(cafe);
}

export function isTwoDayGlobalBuilderCafe(cafe = "", weekStart = "") {
  return isCommissaryTestWeek(weekStart) || TWO_DAY_GLOBAL_BUILDER_CAFES.includes(cafe);
}

function dailyGlobalBuildBlocks(cycle) {
  const blocks = new Map();
  (cycle?.days || []).forEach((dayDefinition) => {
    const key = dayDefinition.pairKey || dayDefinition.key;
    if (!blocks.has(key)) blocks.set(key, { key, menu: dayDefinition.menu, days: [] });
    blocks.get(key).days.push(dayDefinition);
  });
  return [...blocks.values()];
}

function dailyGlobalBuilderOptions(block) {
  const day = block?.days?.[0];
  return [
    ...(day?.proteinOptions || []).map((item) => ({ ...item, buildCategory: "entrees" })),
    ...(day?.componentOptions || []).map((item) => ({ ...item, buildCategory: item.type === "side" ? "sides" : "sauces" })),
  ];
}

export function dailyGlobalBuilderBlocksForWeek(weekStart, cafe = "") {
  return isTwoDayGlobalBuilderCafe(cafe, weekStart) ? dailyGlobalBuildBlocks(dailyGlobalCycleForWeek(weekStart, cafe)) : [];
}

export function emptyDailyGlobalOrder(weekStart, cafe = "") {
  const cycle = dailyGlobalCycleForWeek(weekStart, cafe);
  const selectable = isSelectableDailyGlobalCafe(cafe, weekStart);
  const defaultProteinSelections = Object.fromEntries((cycle?.days || []).map((dayDefinition) => {
    const choices = dayDefinition.proteinOptions || [];
    const animal = choices.find(({ mrn }) => mrn === dayDefinition.animal?.mrn)?.id || choices[0]?.id || "";
    const vegetarian = choices.find(({ mrn }) => mrn === dayDefinition.vegetarian?.mrn)?.id || choices.find(({ id }) => id !== animal)?.id || "";
    return [dayDefinition.key, { animal, vegetarian }];
  }));
  const builds = Object.fromEntries(dailyGlobalBuildBlocks(cycle).map((block) => [block.key, {
    menu: block.menu,
    selections: Object.fromEntries(Object.entries(TWO_DAY_GLOBAL_BUILD_SLOTS).map(([category, count]) => [category, Array(count).fill("")])),
    quantities: {},
    items: {},
  }]));
  return {
    version: DAILY_GLOBAL_ORDER_VERSION,
    cycleWeek: cycle?.week || null,
    quantities: Object.fromEntries((cycle?.days || []).map(({ key }) => [key, { lunch: { animal: 0, vegetarian: 0 }, dinner: { animal: 0, vegetarian: 0 } }])),
    proteinSelections: defaultProteinSelections,
    componentSelections: Object.fromEntries((cycle?.days || []).map((dayDefinition) => [dayDefinition.key, selectable ? [] : [...dayDefinition.components.map(({ id }) => id), dayDefinition.garnish.id]])),
    componentQuantities: Object.fromEntries((cycle?.days || []).map(({ key }) => [key, {}])),
    componentItems: {},
    items: {},
    builds: isTwoDayGlobalBuilderCafe(cafe, weekStart) ? builds : {},
  };
}

export function normalizeDailyGlobalOrder(dailyGlobal = {}, weekStart, cafe = "") {
  const empty = emptyDailyGlobalOrder(weekStart, cafe);
  const cycle = dailyGlobalCycleForWeek(weekStart, cafe);
  if (!cycle || !isDailyGlobalEligibleCafe(cafe, weekStart)) return empty;
  const quantities = Object.fromEntries(cycle.days.map(({ key }) => {
    const saved = dailyGlobal?.quantities?.[key] || {};
    return [key, {
      lunch: { animal: wholeQuantity(saved.lunch?.animal ?? saved.animal), vegetarian: wholeQuantity(saved.lunch?.vegetarian ?? saved.vegetarian) },
      dinner: { animal: wholeQuantity(saved.dinner?.animal), vegetarian: wholeQuantity(saved.dinner?.vegetarian) },
    }];
  }));
  const proteinSelections = Object.fromEntries(cycle.days.map((dayDefinition) => {
    if (!isSelectableDailyGlobalCafe(cafe, weekStart)) return [dayDefinition.key, empty.proteinSelections[dayDefinition.key]];
    const allowed = new Set((dayDefinition.proteinOptions || []).map(({ id }) => id));
    const saved = dailyGlobal?.proteinSelections?.[dayDefinition.key] || {};
    const animal = allowed.has(saved.animal) ? saved.animal : empty.proteinSelections[dayDefinition.key]?.animal || "";
    const vegetarian = allowed.has(saved.vegetarian) && saved.vegetarian !== animal ? saved.vegetarian : empty.proteinSelections[dayDefinition.key]?.vegetarian || "";
    return [dayDefinition.key, { animal, vegetarian }];
  }));
  const items = Object.fromEntries(cycle.days.flatMap((dayDefinition) => ["animal", "vegetarian"].flatMap((proteinType) => {
    const key = `${dayDefinition.key}|${proteinType}`;
    const option = isSelectableDailyGlobalCafe(cafe, weekStart)
      ? (dayDefinition.proteinOptions || []).find(({ id }) => id === proteinSelections[dayDefinition.key]?.[proteinType])
      : dayDefinition[proteinType];
    if (!option) return [];
    const snapshot = dailyGlobal?.items?.[key];
    return snapshot && String(snapshot.mrn) === option.mrn ? [[key, {
      id: key, menu: dayDefinition.menu, mrn: option.mrn, item: String(snapshot.item || option.name),
      portion: option.portion, itemWasteCost: reviewedItemWasteCost(snapshot.itemWasteCost), proteinType,
    }]] : [];
  })));
  const componentSelections = Object.fromEntries(cycle.days.map((dayDefinition) => {
    const options = isSelectableDailyGlobalCafe(cafe, weekStart) ? (dayDefinition.componentOptions || []) : [...dayDefinition.components, dayDefinition.garnish];
    const allowed = new Set(options.map(({ id }) => id));
    const saved = Array.isArray(dailyGlobal?.componentSelections?.[dayDefinition.key]) ? dailyGlobal.componentSelections[dayDefinition.key].filter((id) => allowed.has(id)) : empty.componentSelections[dayDefinition.key];
    return [dayDefinition.key, isSelectableDailyGlobalCafe(cafe, weekStart) ? [...new Set(saved)] : [...allowed]];
  }));
  const selectedComponentIds = new Set(Object.values(componentSelections).flat());
  const componentItems = Object.fromEntries(Object.entries(dailyGlobal?.componentItems || {}).filter(([id, item]) => selectedComponentIds.has(id.split("|").slice(1).join("|") || id) && Number(item?.itemWasteCost) > 0));
  const componentQuantities = Object.fromEntries(cycle.days.map((dayDefinition) => {
    const saved = dailyGlobal?.componentQuantities?.[dayDefinition.key] || {};
    const legacyPlateTotal = Number(quantities[dayDefinition.key]?.lunch?.animal || 0) + Number(quantities[dayDefinition.key]?.lunch?.vegetarian || 0);
    return [dayDefinition.key, Object.fromEntries((dayDefinition.componentOptions || []).map(({ id }) => [id,
      wholeQuantity(saved[id] ?? (cafe === "Everest" && Number(dailyGlobal?.version || 0) < DAILY_GLOBAL_ORDER_VERSION && componentSelections[dayDefinition.key]?.includes(id) ? legacyPlateTotal : 0)),
    ]))];
  }));
  if (!isTwoDayGlobalBuilderCafe(cafe, weekStart)) return { version: DAILY_GLOBAL_ORDER_VERSION, cycleWeek: cycle.week, quantities, items, proteinSelections, componentSelections, componentQuantities, componentItems, builds: {} };

  const builds = Object.fromEntries(dailyGlobalBuildBlocks(cycle).map((block) => {
    const options = dailyGlobalBuilderOptions(block);
    const optionById = new Map(options.map((option) => [option.id, option]));
    const savedBuild = dailyGlobal?.builds?.[block.key];
    const migrateLegacy = Number(dailyGlobal?.version) > 0 && Number(dailyGlobal?.version) < DAILY_GLOBAL_ORDER_VERSION && !dailyGlobal?.builds;
    const legacyDay = block.days[0];
    const legacyEntrees = [proteinSelections[legacyDay.key]?.animal, proteinSelections[legacyDay.key]?.vegetarian].filter(Boolean);
    const legacyComponents = componentSelections[legacyDay.key] || [];
    const legacySides = legacyComponents.filter((id) => optionById.get(id)?.buildCategory === "sides");
    const legacySauces = legacyComponents.filter((id) => optionById.get(id)?.buildCategory === "sauces");
    const selections = Object.fromEntries(Object.entries(TWO_DAY_GLOBAL_BUILD_SLOTS).map(([category, count]) => {
      const legacySelections = category === "entrees" ? legacyEntrees : category === "sides" ? legacySides : legacySauces;
      const saved = Array.isArray(savedBuild?.selections?.[category]) ? savedBuild.selections[category] : migrateLegacy ? legacySelections : [];
      const unique = [...new Set(saved.filter((id) => optionById.get(id)?.buildCategory === category))].slice(0, count);
      return [category, [...unique, ...Array(count - unique.length).fill("")]];
    }));
    const selected = new Set(Object.values(selections).flat().filter(Boolean));
    const buildQuantities = Object.fromEntries([...selected].map((id) => {
      const saved = savedBuild?.quantities?.[id] || {};
      const legacyType = proteinSelections[legacyDay.key]?.animal === id ? "animal" : proteinSelections[legacyDay.key]?.vegetarian === id ? "vegetarian" : "";
      return [id, Object.fromEntries(block.days.map(({ key }) => {
        const legacyQuantity = legacyType
          ? quantities[key]?.lunch?.[legacyType]
          : Number(quantities[key]?.lunch?.animal || 0) + Number(quantities[key]?.lunch?.vegetarian || 0);
        return [key, wholeQuantity(saved[key] ?? (migrateLegacy ? legacyQuantity : 0))];
      }))];
    }));
    const buildItems = Object.fromEntries([...selected].flatMap((id) => {
      const option = optionById.get(id);
      const snapshot = savedBuild?.items?.[id]
        || (migrateLegacy ? (legacyEntrees.includes(id) ? items[`${legacyDay.key}|${proteinSelections[legacyDay.key]?.animal === id ? "animal" : "vegetarian"}`] : componentItems[`${legacyDay.key}|${id}`]) : null);
      return snapshot && option && String(snapshot.mrn) === String(option.mrn) ? [[id, { id, menu: block.menu, mrn: option.mrn, item: String(snapshot.item || option.name), portion: option.portion, category: option.buildCategory, itemWasteCost: reviewedItemWasteCost(snapshot.itemWasteCost) }]] : [];
    }));
    return [block.key, { menu: block.menu, selections, quantities: buildQuantities, items: buildItems }];
  }));
  return { version: DAILY_GLOBAL_ORDER_VERSION, cycleWeek: cycle.week, quantities, items, proteinSelections, componentSelections, componentItems, builds };
}

export function isBreakfastEligibleCafe(cafe) {
  return BREAKFAST_ORDERING_PROGRAM.eligibleCafes.includes(cafe) && isCafeStationEnabled(cafe, COMMISSARY_STATIONS.BREAKFAST);
}

export function emptyFreshFiveOrder(cafe = "", weekStart = "") {
  const items = freshFiveCycleForWeek(cafe, weekStart)?.items || [];
  const dailyCadence = usesDailyFreshFiveCadence(cafe, weekStart);
  return {
    version: FRESH_FIVE_ORDER_VERSION,
    cadence: dailyCadence ? "daily-service-with-existing-delivery-runs" : "delivery-run",
    quantities: Object.fromEntries(items.map(({ id }) => [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]))])),
    serviceDayQuantities: dailyCadence ? Object.fromEntries(items.map(({ id }) => [id, Object.fromEntries(FRESH_FIVE_SERVICE_DAYS.map(({ key }) => [key, 0]))])) : {},
    items: Object.fromEntries(items.map((item) => [item.id, item])),
  };
}

const legacyFreshFiveDailySplit = (delivery = {}) => {
  const split = (value) => {
    const total = wholeQuantity(value);
    return [Math.ceil(total / 2), Math.floor(total / 2)];
  };
  const [tuesday, wednesday] = split(delivery.monday);
  const [thursday, friday] = split(delivery.wednesday);
  return { monday: wholeQuantity(delivery.friday), tuesday, wednesday, thursday, friday };
};

export function freshFiveDeliveryQuantities(serviceDays = {}) {
  return {
    friday: wholeQuantity(serviceDays.monday),
    monday: wholeQuantity(serviceDays.tuesday) + wholeQuantity(serviceDays.wednesday),
    wednesday: wholeQuantity(serviceDays.thursday) + wholeQuantity(serviceDays.friday),
  };
}

export function normalizeFreshFiveOrder(source = {}, cafe = "", weekStart = "") {
  const empty = emptyFreshFiveOrder(cafe, weekStart);
  if (!isFreshFiveEligibleCafe(cafe, weekStart)) return empty;
  const dailyCadence = usesDailyFreshFiveCadence(cafe, weekStart);
  const catalogById = new Map(FRESH_FIVE_ITEMS.map((item) => [item.id, item]));
  const retained = [...new Set([...Object.keys(source?.quantities || {}), ...Object.keys(source?.serviceDayQuantities || {})])].filter((id) => !empty.items[id]
    && catalogById.has(id)
    && (DELIVERY_KEYS.some((delivery) => wholeQuantity(source?.quantities?.[id]?.[delivery]) > 0)
      || FRESH_FIVE_SERVICE_DAYS.some(({ key }) => wholeQuantity(source?.serviceDayQuantities?.[id]?.[key]) > 0)));
  const items = { ...empty.items, ...Object.fromEntries(retained.map((id) => [id, catalogById.get(id)])) };
  const serviceDayQuantities = dailyCadence ? Object.fromEntries(Object.keys(items).map((id) => {
    const saved = source?.serviceDayQuantities?.[id];
    const values = saved && Number(source?.version) >= FRESH_FIVE_ORDER_VERSION
      ? Object.fromEntries(FRESH_FIVE_SERVICE_DAYS.map(({ key }) => [key, wholeQuantity(saved[key])]))
      : legacyFreshFiveDailySplit(source?.quantities?.[id]);
    return [id, values];
  })) : {};
  return {
    ...empty,
    items,
    serviceDayQuantities,
    quantities: Object.fromEntries(Object.keys(items).map((id) => [id, dailyCadence
      ? freshFiveDeliveryQuantities(serviceDayQuantities[id])
      : Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, wholeQuantity(source?.quantities?.[id]?.[delivery])]))])),
  };
}

export function freshFiveOrderLinesForCafe(record = {}) {
  const order = normalizeFreshFiveOrder(record.freshFive, record.cafe, record.weekStart);
  if (!isFreshFiveEligibleCafe(record.cafe, record.weekStart)) return [];
  return Object.values(order.items).map((item) => {
    const quantities = order.quantities[item.id];
    const total = DELIVERY_KEYS.reduce((sum, delivery) => sum + quantities[delivery], 0);
    const serviceDays = order.serviceDayQuantities?.[item.id] || {};
    const serviceDayBreakdown = usesDailyFreshFiveCadence(record.cafe, record.weekStart)
      ? Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, FRESH_FIVE_SERVICE_DAYS.filter((day) => day.delivery === delivery).map((day) => ({ key: day.key, label: day.label, quantity: wholeQuantity(serviceDays[day.key]) }))]))
      : {};
    return { ...item, ...quantities, serviceDayQuantities: serviceDays, serviceDayBreakdown, total, orderUnit: item.family === "sandwich" ? "sandwich" : "finished salad", orderUnitCost: item.itemWasteCost, station: item.family === "sandwich" ? "Deli" : "Salad Bar" };
  }).filter(({ total }) => total > 0);
}

export function emptyComposedSaladOrder(cafe = "", weekStart = "") {
  const items = composedSaladCycleForWeek(cafe, weekStart)?.items || [];
  return {
    version: COMPOSED_SALAD_ORDER_VERSION,
    quantities: Object.fromEntries(items.map(({ id }) => [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]))])),
    items: Object.fromEntries(items.map((item) => [item.id, item])),
  };
}

export function normalizeComposedSaladOrder(source = {}, cafe = "", weekStart = "") {
  const empty = emptyComposedSaladOrder(cafe, weekStart);
  if (!isComposedSaladEligibleCafe(cafe, weekStart)) return empty;
  return {
    ...empty,
    quantities: Object.fromEntries(Object.keys(empty.items).map((id) => [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, wholeQuantity(source?.quantities?.[id]?.[delivery])]))])),
  };
}

export function composedSaladOrderLinesForCafe(record = {}) {
  if (!isComposedSaladEligibleCafe(record.cafe, record.weekStart)) return [];
  const order = normalizeComposedSaladOrder(record.composedSalads, record.cafe, record.weekStart);
  return Object.values(order.items).map((item) => {
    const quantities = order.quantities[item.id];
    const total = DELIVERY_KEYS.reduce((sum, delivery) => sum + quantities[delivery], 0);
    return { ...item, ...quantities, total, station: "Salad Bar", orderUnit: "finished salad", orderUnitCost: Number(item.itemWasteCost || 0) };
  }).filter(({ total }) => total > 0);
}

const everestDeliveryForDay = (day) => day === "monday" ? "friday" : ["tuesday", "wednesday"].includes(day) ? "monday" : "wednesday";

export function emptyEverestComposedSaladOrder(weekStart = "", cafe = "") {
  const cycle = cafe === "Everest" ? everestComposedSaladCycleForWeek(weekStart) : null;
  const entries = (cycle?.days || []).flatMap((day) => day.items.map((item) => [`${day.key}|${item.id}`, { day: day.key, dayLabel: day.label, item }]));
  return {
    version: EVEREST_COMPOSED_SALAD_ORDER_VERSION,
    cycleWeek: cycle?.week || null,
    quantities: Object.fromEntries(entries.map(([id]) => [id, 0])),
    items: Object.fromEntries(entries.map(([id, value]) => [id, { ...value.item, day: value.day, dayLabel: value.dayLabel }])),
  };
}

export function normalizeEverestComposedSaladOrder(source = {}, weekStart = "", cafe = "") {
  const empty = emptyEverestComposedSaladOrder(weekStart, cafe);
  return { ...empty, quantities: Object.fromEntries(Object.keys(empty.items).map((id) => [id, wholeQuantity(source?.quantities?.[id])])) };
}

export function everestComposedSaladOrderLinesForCafe(record = {}) {
  const order = normalizeEverestComposedSaladOrder(record.everestComposedSalads, record.weekStart, record.cafe);
  return Object.entries(order.items).map(([id, item]) => ({
    ...item,
    id,
    delivery: everestDeliveryForDay(item.day),
    quantity: Number(order.quantities[id] || 0),
    total: Number(order.quantities[id] || 0),
    orderUnitCost: item.itemWasteCost,
  })).filter(({ quantity }) => quantity > 0);
}

export function emptyBreakfastOrder() {
  return {
    version: COMMISSARY_BREAKFAST_ORDER_VERSION,
    selections: [],
    quantities: Object.fromEntries(BREAKFAST_ORDERING_ITEM_IDS.map((id) => [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]))])),
    items: {},
  };
}

export function normalizeBreakfastOrder(breakfast = {}, cafe = "") {
  const empty = emptyBreakfastOrder();
  if (!isBreakfastEligibleCafe(cafe)) return empty;
  const allowed = new Set(BREAKFAST_ORDERING_ITEM_IDS);
  const selections = [...new Set(Array.isArray(breakfast?.selections) ? breakfast.selections : [])].filter((id) => allowed.has(id));
  const selected = new Set(selections);
  const quantities = Object.fromEntries(BREAKFAST_ORDERING_ITEM_IDS.map((id) => [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, selected.has(id) ? wholeQuantity(breakfast?.quantities?.[id]?.[delivery]) : 0]))]));
  const byId = new Map(BREAKFAST_ORDERING_PROGRAM.items.map((item) => [item.id, item]));
  const items = Object.fromEntries(selections.flatMap((id) => {
    const option = byId.get(id);
    const snapshot = breakfast?.items?.[id];
    return option && snapshot?.id === id && Number(snapshot.itemWasteCost) > 0 ? [[id, {
      id,
      menu: BREAKFAST_ORDERING_PROGRAM.menu,
      mrn: option.mrn,
      item: String(snapshot.item || option.name),
      portion: option.portion,
      itemWasteCost: Number(snapshot.itemWasteCost),
    }]] : [];
  }));
  return { version: COMMISSARY_BREAKFAST_ORDER_VERSION, selections, quantities, items };
}

export function emptyGlobalOrder(weekStart, cafe = "") {
  const cycle = globalCycleForWeek(weekStart, cafe, { includeLegacyBalti: true });
  const items = cycle?.menus.flatMap((menu) => menu.items) || [];
  return {
    version: COMMISSARY_GLOBAL_ORDER_VERSION,
    cycleWeek: cycle?.week || null,
    menu: "",
    selections: { entrees: ["", "", ""], sides: ["", "", "", ""], sauces: ["", ""] },
    quantities: Object.fromEntries(items.map(({ id }) => [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]))])),
    items: {},
  };
}

export function normalizeGlobalOrder(global = {}, weekStart, cafe = "") {
  const empty = emptyGlobalOrder(weekStart, cafe);
  const cycle = globalCycleForWeek(weekStart, cafe, { includeLegacyBalti: true });
  if (!cycle || !isGlobalEligibleCafe(cafe, weekStart)) return empty;
  const options = cycle.menus.flatMap((menu) => menu.items);
  const menuNames = new Set(cycle.menus.map(({ menu }) => menu));
  let menu = menuNames.has(global?.menu) ? global.menu : "";
  if (menu === LEGACY_BALTI_MENU && cycle.menus.some(option => option.menu === BALTI_PILOT_MENU.menu) && !legacyBaltiHasQuantity(global)) menu = "";
  const legacySelected = options.filter(({ id }) => DELIVERY_KEYS.some((delivery) => wholeQuantity(global?.quantities?.[id]?.[delivery]) > 0));
  const legacyMenus = new Set(legacySelected.map(({ menu: itemMenu }) => itemMenu));
  const legacyEntrees = legacySelected.filter(({ category }) => category === "entree");
  const legacySides = legacySelected.filter(({ category }) => category === "side");
  const legacyUnsupported = legacySelected.filter(({ category }) => !["entree", "side", "subRecipe"].includes(category));
  const legacyReviewRequired = !menu && legacySelected.length > 0 && (
    legacyMenus.size !== 1 || legacyEntrees.length > 3 || legacySides.length > 4 || legacyUnsupported.length > 0
  );
  if (!menu && legacySelected.length && !legacyReviewRequired) menu = legacySelected[0].menu;
  const menuOptions = options.filter((option) => option.menu === menu);
  const allowedByCategory = {
    entrees: new Set(menuOptions.filter(({ category }) => category === "entree").map(({ id }) => id)),
    sides: new Set(menuOptions.filter(({ category }) => category === "side").map(({ id }) => id)),
    sauces: new Set(menuOptions.filter(({ category }) => category === "subRecipe").map(({ id }) => id)),
  };
  const normalizeSelections = (key, size) => {
    const saved = Array.isArray(global?.selections?.[key]) ? global.selections[key] : [];
    const category = key === "entrees" ? "entree" : key === "sides" ? "side" : "subRecipe";
    const legacy = legacySelected.filter((option) => option.category === category).map(({ id }) => id);
    const unique = [...new Set([...saved, ...legacy].filter((id) => allowedByCategory[key].has(id)))].slice(0, size);
    return [...unique, ...Array.from({ length: size - unique.length }, () => "")];
  };
  const selections = { entrees: normalizeSelections("entrees", 3), sides: normalizeSelections("sides", 4), sauces: normalizeSelections("sauces", 2) };
  const selectedIds = new Set([...selections.entrees, ...selections.sides, ...selections.sauces].filter(Boolean));
  const quantities = Object.fromEntries(options.map(({ id }) => [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, selectedIds.has(id) || legacyReviewRequired ? wholeQuantity(global?.quantities?.[id]?.[delivery]) : 0]))]));
  const items = Object.fromEntries(options.flatMap((option) => {
    const saved = global?.items?.[option.id];
    const snapshot = saved || (option.menu === BALTI_PILOT_MENU.menu ? option : null);
    return snapshot && snapshot.id === option.id ? [[option.id, {
      id: option.id,
      menu: option.menu,
      mrn: option.mrn,
      item: String(snapshot.item || option.name),
      portion: option.portion,
      category: option.category,
      itemWasteCost: reviewedItemWasteCost(snapshot.itemWasteCost),
    }]] : [];
  }));
  return { version: COMMISSARY_GLOBAL_ORDER_VERSION, cycleWeek: cycle.week, menu, selections, quantities, items, legacyReviewRequired };
}

function effectiveGlobalIds(global = {}) {
  if (global.legacyReviewRequired) {
    return new Set(Object.entries(global.quantities || {}).filter(([, values]) => DELIVERY_KEYS.some((delivery) => wholeQuantity(values?.[delivery]) > 0)).map(([id]) => id));
  }
  return new Set([...(global.selections?.entrees || []), ...(global.selections?.sides || []), ...(global.selections?.sauces || [])].filter(Boolean));
}

export function emptyDeliOrder(weekStart) {
  const cycle = deliCycleForWeek(weekStart);
  return {
    version: COMMISSARY_DELI_ORDER_VERSION,
    cycleWeek: cycle?.week || null,
    quantities: Object.fromEntries((cycle?.items || []).map(({ mrn }) => [mrn, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]))])),
    items: {},
  };
}

export function normalizeDeliOrder(deli = {}, weekStart, cafe = "") {
  const empty = emptyDeliOrder(weekStart);
  const cycle = deliCycleForWeek(weekStart);
  if (!cycle || !isDeliEligibleCafe(cafe)) return empty;
  const currentMrns = cycle.items.map(({ mrn }) => mrn);
  const standingMrns = [...new Set([...(DELI_ORDERING_PROGRAM.standingOrderItemMrns || []), ...currentMrns.filter(mrn => isEastsideDeliRetired(mrn, cafe, weekStart))])].filter((mrn) => DELIVERY_KEYS.some((delivery) => wholeQuantity(deli?.quantities?.[mrn]?.[delivery]) > 0));
  const retainedMrns = [...new Set([...currentMrns, ...standingMrns])];
  const quantities = Object.fromEntries(retainedMrns.map((mrn) => [mrn, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, wholeQuantity(deli?.quantities?.[mrn]?.[delivery])]))]));
  const items = Object.fromEntries(retainedMrns.flatMap((mrn) => {
    const snapshot = deli?.items?.[mrn];
    return snapshot && String(snapshot.mrn) === mrn ? [[mrn, {
      mrn,
      item: String(snapshot.item || ""),
      portion: String(snapshot.portion || ""),
      itemWasteCost: reviewedItemWasteCost(snapshot.itemWasteCost),
    }]] : [];
  }));
  return { version: COMMISSARY_DELI_ORDER_VERSION, cycleWeek: cycle.week, quantities, items, standingOrderMrns: standingMrns };
}

export function emptyGrillOrder(weekStart) {
  const cycle = grillCycleForWeek(weekStart);
  return {
    version: COMMISSARY_GRILL_ORDER_VERSION,
    cycleWeek: cycle?.week || null,
    selections: { A: "", B: "" },
    quantities: {
      A: Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0])),
      B: Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0])),
    },
    items: { A: null, B: null },
    core: {
      quantities: Object.fromEntries(GRILL_LTO_PROGRAM.coreItems.map(({ mrn }) => [mrn, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]))])),
      items: {},
    },
  };
}

export function normalizeGrillOrder(grill = {}, weekStart, cafe = "") {
  const empty = emptyGrillOrder(weekStart);
  const cycle = grillCycleForWeek(weekStart);
  if (!isGrillEligibleCafe(cafe)) return empty;
  const allowed = {
    A: new Set((cycle?.setA || []).map(({ mrn }) => mrn)),
    B: new Set((cycle?.setB || []).map(({ mrn }) => mrn)),
  };
  const selections = Object.fromEntries(["A", "B"].map((setKey) => {
    const selected = String(grill?.selections?.[setKey] || grill?.items?.[setKey]?.mrn || "");
    return [setKey, allowed[setKey].has(selected) ? selected : ""];
  }));
  const quantities = Object.fromEntries(["A", "B"].map((setKey) => [setKey, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [
    delivery,
    wholeQuantity(grill?.quantities?.[setKey]?.[delivery]),
  ]))]));
  const items = Object.fromEntries(["A", "B"].map((setKey) => {
    const snapshot = grill?.items?.[setKey];
    const selected = selections[setKey];
    return [setKey, snapshot && String(snapshot.mrn) === selected ? {
      mrn: selected,
      item: String(snapshot.item || ""),
      portion: String(snapshot.portion || ""),
      itemWasteCost: reviewedItemWasteCost(snapshot.itemWasteCost),
    } : null];
  }));
  const coreAvailable = isGrillCoreAvailable(cafe, weekStart);
  const coreQuantities = Object.fromEntries(GRILL_LTO_PROGRAM.coreItems.map(({ mrn }) => [mrn, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, coreAvailable ? wholeQuantity(grill?.core?.quantities?.[mrn]?.[delivery]) : 0]))]));
  const coreItems = Object.fromEntries(GRILL_LTO_PROGRAM.coreItems.flatMap(({ mrn }) => {
    const snapshot = grill?.core?.items?.[mrn];
    return snapshot && String(snapshot.mrn) === mrn ? [[mrn, { mrn, item: String(snapshot.item || ""), portion: String(snapshot.portion || ""), itemWasteCost: reviewedItemWasteCost(snapshot.itemWasteCost) }]] : [];
  }));
  return { version: COMMISSARY_GRILL_ORDER_VERSION, cycleWeek: cycle?.week || null, selections, quantities, items, core: { quantities: coreQuantities, items: coreItems } };
}

export function sanitizeQuantity(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(number * 100) / 100;
}

export function normalizeQuantities(quantities = {}, options = {}) {
  const orderUnitVersion = Number(options.orderUnitVersion ?? COMMISSARY_ORDER_UNIT_VERSION);
  const weekItems = commissaryOrderItemsForCafeWeek(options.cafe, options.weekStart);
  const retainedRetiredItems = options.weekStart && options.weekStart < SALAD_BAR_COST_SOURCE.effectiveDate ? [] : COMMISSARY_RETIRED_ORDER_ITEMS.filter(({ id, legacyIds = [] }) => quantities?.[id] || legacyIds.some((legacyId) => quantities?.[legacyId]));
  const catalogById = commissaryItemMapForCafeWeek(options.cafe, options.weekStart, quantities);
  return Object.fromEntries([...weekItems, ...retainedRetiredItems].map(({ id, legacyIds = [] }) => {
    const source = quantities?.[id] || legacyIds.map((legacyId) => quantities?.[legacyId]).find(Boolean) || {};
    const catalog = catalogById.get(id);
    const scale = orderUnitVersion < COMMISSARY_ORDER_UNIT_VERSION && catalog?.legacyOrderUnit === "quart" ? 0.25 : 1;
    return [id, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, sanitizeQuantity(sanitizeQuantity(source[delivery]) * scale)]))];
  }));
}

function quantityLeaves(record = {}) {
  const leaves = new Map();
  const collect = (prefix, groups = {}) => Object.entries(groups || {}).forEach(([item, values]) => DELIVERY_KEYS.forEach((delivery) => {
    const value = Number(values?.[delivery] || 0);
    if (value > 0) leaves.set(`${prefix}|${item}|${delivery}`, value);
  }));
  collect("salad", record.quantities);
  collect("grill-a", record.grill?.quantities?.A ? { [record.grill?.items?.A?.mrn || "unselected"]: record.grill.quantities.A } : {});
  collect("grill-b", record.grill?.quantities?.B ? { [record.grill?.items?.B?.mrn || "unselected"]: record.grill.quantities.B } : {});
  collect("grill-core", record.grill?.core?.quantities);
  collect("deli", record.deli?.quantities);
  collect("global", record.global?.quantities);
  const normalizedDailyGlobal = normalizeDailyGlobalOrder(record.dailyGlobal, record.weekStart, record.cafe);
  if (isTwoDayGlobalBuilderCafe(record.cafe, record.weekStart)) {
    Object.entries(normalizedDailyGlobal.builds || {}).forEach(([blockKey, build]) => Object.entries(build.quantities || {}).forEach(([itemId, byDay]) => Object.entries(byDay || {}).forEach(([dayKey, value]) => {
      if (Number(value) > 0) leaves.set(`daily-global-build|${blockKey}|${itemId}|${dayKey}`, Number(value));
    })));
  } else {
    Object.entries(normalizedDailyGlobal.quantities || {}).forEach(([dayKey, values]) => {
      ["lunch", "dinner"].forEach((meal) => ["animal", "vegetarian"].forEach((proteinType) => {
        const value = Number(values?.[meal]?.[proteinType] || 0);
        if (value > 0) leaves.set(`daily-global|${dayKey}|${meal}|${proteinType}`, value);
      }));
    });
  }
  collect("breakfast", record.breakfast?.quantities);
  collect("roxanne-soup", record.roxanneSoup?.quantities);
  if (usesRoxanneSameDayDelivery(record.cafe, record.weekStart)) {
    const byDay = Object.entries(record.roxanneDawson?.quantities || {}).filter(([id]) => record.roxanneDawson?.items?.[id]?.sameDay);
    for (const [id, values] of byDay) for (const day of roxanneDawsonDeliveryKeysForItem(record.roxanneDawson.items[id])) if (Number(values[day]) > 0) {
      leaves.set("roxanne-dawson-daily|" + id + "|" + day, Number(values[day]));
    }
  }
  collect("roxanne-flatbread", record.roxanneFlatbreads?.quantities);
  collect("fresh-five", record.freshFive?.quantities);
  Object.entries(record.everestComposedSalads?.quantities || {}).forEach(([id, value]) => {
    if (Number(value) > 0) leaves.set(`everest-composed-salad|${id}`, Number(value));
  });
  return leaves;
}

export function standingOrderReductions(existing = {}, next = {}) {
  const before = quantityLeaves(existing);
  const after = quantityLeaves(next);
  return [...before.entries()].flatMap(([key, value]) => Number(after.get(key) || 0) < value ? [{ key, before: value, after: Number(after.get(key) || 0) }] : []);
}

export function invalidWholeUnitSaladQuantities(quantities = {}, weekStart) {
  const byId = commissaryItemMapForWeek(weekStart, quantities);
  return Object.entries(quantities || {}).flatMap(([id, values]) => {
    const item = byId.get(id);
    if (!item || !isWholeUnitSaladItem(item)) return [];
    return DELIVERY_KEYS.flatMap((delivery) => Number.isInteger(Number(values?.[delivery] || 0)) ? [] : [`${id}|${delivery}`]);
  });
}

export function buildOrderRecord({ cafe, weekStart, quantities, grill, deli, global, breakfast, dailyGlobal, freshFive, composedSalads, everestComposedSalads, roxanneDawson, roxanneSoup, roxanneFlatbreads, standingOrderChangeApproval = null, now = new Date() }) {
  const normalized = isCafeStationEnabled(cafe, COMMISSARY_STATIONS.SALAD_BAR) ? normalizeQuantities(quantities, { weekStart, cafe }) : emptyQuantities(weekStart, cafe);
  const normalizedGrill = normalizeGrillOrder(grill, weekStart, cafe);
  const normalizedDeli = normalizeDeliOrder(deli, weekStart, cafe);
  const normalizedGlobal = normalizeGlobalOrder(global, weekStart, cafe);
  const normalizedBreakfast = normalizeBreakfastOrder(breakfast, cafe);
  const normalizedDailyGlobal = normalizeDailyGlobalOrder(dailyGlobal, weekStart, cafe);
  return {
    "Record ID": `commissaryOrder|${cafe.toLowerCase()}|${weekStart}`,
    "Record Type": "Commissary Order",
    Status: isWeekLocked(weekStart, now) ? "Locked" : "Draft",
    "Café / Unit": cafe,
    "Date Range Label": weekLabel(weekStart),
    "Visible In Dashboard": false,
    cafe,
    weekStart,
    cutoffDate: cutoffDateForWeek(weekStart),
    commissaryMetadataVersion: DEFAULT_COMMISSARY_METADATA.metadataVersion,
    orderUnitVersion: COMMISSARY_ORDER_UNIT_VERSION,
    quantities: normalized,
    grill: normalizedGrill,
    deli: normalizedDeli,
    global: normalizedGlobal,
    breakfast: normalizedBreakfast,
    dailyGlobal: normalizedDailyGlobal,
    freshFive: normalizeFreshFiveOrder(freshFive, cafe, weekStart),
    composedSalads: normalizeComposedSaladOrder(composedSalads, cafe, weekStart),
    everestComposedSalads: normalizeEverestComposedSaladOrder(everestComposedSalads, weekStart, cafe),
    roxanneDawson: normalizeRoxanneDawsonOrder(roxanneDawson, null, weekStart),
    roxanneSoup: normalizeRoxanneSoupOrder(roxanneSoup),
    roxanneFlatbreads: normalizeRoxanneFlatbreadOrder(roxanneFlatbreads, weekStart),
    ...(standingOrderChangeApproval ? { standingOrderChangeApproval } : {}),
    updatedAt: now.toISOString(),
  };
}

export function normalizePrepCompleted(completed = {}) {
  const allowedPrepIds = new Set([...COMMISSARY_ITEM_BY_ID.keys(), ...GRILL_LTO_PREP_ITEM_IDS, ...DELI_ORDERING_PREP_ITEM_IDS, ...GLOBAL_ORDERING_PREP_ITEM_IDS, ...BREAKFAST_ORDERING_PREP_ITEM_IDS, ...DAILY_GLOBAL_PREP_ITEM_IDS, ...COMMISSARY_FINISHED_PREP_ITEM_IDS]);
  return Object.fromEntries(PREP_DELIVERY_KEYS.filter((delivery) => delivery !== EVEREST_FRIDAY_SERVICE_DELIVERY.key || Array.isArray(completed?.[delivery])).map((delivery) => [
    delivery,
    [...new Set(Array.isArray(completed?.[delivery]) ? completed[delivery] : [])]
      .filter((itemId) => allowedPrepIds.has(itemId) || isPrepBoardCompletionId(itemId) || isGeneratedPrepCompletionId(itemId)),
  ]));
}

export function buildPrepProgressRecord({ weekStart, hub = "Cricket", completed, now = new Date() }) {
  return {
    "Record ID": `commissaryOrder|prepProgress|${hub.toLowerCase()}|${weekStart}`,
    "Record Type": "Commissary Prep Progress",
    Status: "In Progress",
    "Date Range Label": weekLabel(weekStart),
    "Visible In Dashboard": false,
    weekStart,
    hub,
    completed: normalizePrepCompleted(completed),
    updatedAt: now.toISOString(),
  };
}

export function togglePrepCompleted(completed, delivery, itemId) {
  const normalized = normalizePrepCompleted(completed);
  if (!PREP_DELIVERY_KEYS.includes(delivery) || (!COMMISSARY_ITEM_BY_ID.has(itemId) && !GRILL_LTO_PREP_ITEM_IDS.includes(itemId) && !DELI_ORDERING_PREP_ITEM_IDS.includes(itemId) && !GLOBAL_ORDERING_PREP_ITEM_IDS.includes(itemId) && !BREAKFAST_ORDERING_PREP_ITEM_IDS.includes(itemId) && !DAILY_GLOBAL_PREP_ITEM_IDS.includes(itemId) && !COMMISSARY_FINISHED_PREP_ITEM_IDS.includes(itemId) && !isPrepBoardCompletionId(itemId) && !isGeneratedPrepCompletionId(itemId))) return normalized;
  const current = new Set(normalized[delivery]);
  if (current.has(itemId)) current.delete(itemId);
  else current.add(itemId);
  return { ...normalized, [delivery]: [...current] };
}

export function orderValue(quantities = {}, grill = {}, deli = {}, global = {}, cafe = "", breakfast = {}, weekStart, dailyGlobal = {}, roxanneDawson = {}, roxanneSoup = {}, roxanneFlatbreads = {}, freshFive = {}, composedSalads = {}, everestComposedSalads = {}) {
  const lineValue = (quantity, cost) => Math.round(Number(quantity || 0) * Number(cost || 0) * 100) / 100;
  const saladValue = cafe && !isCafeStationEnabled(cafe, COMMISSARY_STATIONS.SALAD_BAR) ? 0 : orderLinesForCafe({ cafe, weekStart, quantities })
    .reduce((sum, line) => sum + lineValue(roundedProductionEquivalentQuantity(line, null, "Salad Bar", weekStart), line.orderUnitCost), 0);
  const grillRecord = { cafe, weekStart, grill };
  const grillValue = cafe && !isCafeStationEnabled(cafe, COMMISSARY_STATIONS.GRILL) ? 0 : grillTransferLinesForCafe(grillRecord).reduce((sum, line) => sum + lineValue(line.quantity, line.itemWasteCost), 0);
  const deliValue = cafe && !isCafeStationEnabled(cafe, COMMISSARY_STATIONS.DELI) ? 0 : Object.entries(deli?.quantities || {}).reduce((sum, [mrn, values]) => {
    const item = deli?.items?.[mrn];
    const count = DELIVERY_KEYS.reduce((total, delivery) => total + wholeQuantity(values?.[delivery]), 0);
    return sum + (Number(item?.itemWasteCost) > 0 ? lineValue(count, item.itemWasteCost) : 0);
  }, 0);
  const leoFreshFruitValue = leoFreshFruitLinesForCafe({ cafe, weekStart, deli }).reduce((sum, line) => sum + lineValue(line.total, line.orderUnitCost), 0);
  const globalValue = cafe && !isCafeStationEnabled(cafe, COMMISSARY_STATIONS.GLOBAL) ? 0 : globalTransferLinesForCafe({ cafe, weekStart, global }).reduce((sum, line) => sum + lineValue(line.quantity, line.itemWasteCost), 0);
  const normalizedBreakfast = normalizeBreakfastOrder(breakfast, cafe);
  const breakfastValue = Object.entries(normalizedBreakfast.quantities).reduce((sum, [id, values]) => {
    const item = normalizedBreakfast.items[id];
    const count = DELIVERY_KEYS.reduce((total, delivery) => total + wholeQuantity(values?.[delivery]), 0);
    return sum + (Number(item?.itemWasteCost) > 0 ? lineValue(count, item.itemWasteCost) : 0);
  }, 0);
  const dailyGlobalValue = dailyGlobalTransferLinesForCafe({ cafe, weekStart, dailyGlobal }).reduce((sum, line) => sum + lineValue(line.quantity, line.itemWasteCost), 0);
  const roxanneDawsonValue = roxanneDawsonOrderLines({ cafe, weekStart, roxanneDawson }).reduce((sum, line) => sum + lineValue(line.total, line.orderUnitCost), 0);
  const roxanneSoupValue = roxanneSoupOrderLines({ cafe, weekStart, roxanneSoup }).reduce((sum, line) => sum + lineValue(line.total, line.orderUnitCost), 0);
  const roxanneFlatbreadValue = roxanneFlatbreadOrderLines({ cafe, weekStart, roxanneFlatbreads }).reduce((sum, line) => sum + lineValue(line.total, line.orderUnitCost), 0);
  const freshFiveValue = freshFiveOrderLinesForCafe({ cafe, weekStart, freshFive }).reduce((sum, line) => sum + lineValue(line.total, line.orderUnitCost), 0);
  const composedSaladValue = composedSaladOrderLinesForCafe({ cafe, weekStart, composedSalads }).reduce((sum, line) => sum + lineValue(line.total, line.orderUnitCost), 0);
  const everestSaladValue = everestComposedSaladOrderLinesForCafe({ cafe, weekStart, everestComposedSalads }).reduce((sum, line) => sum + lineValue(line.total, line.orderUnitCost), 0);
  return Number((saladValue + grillValue + deliValue + leoFreshFruitValue + globalValue + breakfastValue + dailyGlobalValue + roxanneDawsonValue + roxanneSoupValue + roxanneFlatbreadValue + freshFiveValue + composedSaladValue + everestSaladValue).toFixed(2));
}

export function rolledUpItems(records = [], options = {}) {
  const scopedRecords = records.filter((record) => isCafeStationEnabled(record.cafe, COMMISSARY_STATIONS.SALAD_BAR, record.weekStart) && (!options.hub || cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.SALAD_BAR, options.hub, record.weekStart)));
  const rowsById = new Map(scopedRecords.flatMap((record) => [...commissaryItemMapForCafeWeek(record.cafe, record.weekStart, record.quantities).values()]).map((row) => [row.id, row]));
  return [...rowsById.values()].map((row) => {
    const cafes = Object.fromEntries(scopedRecords.map((record) => {
      const values = normalizeQuantities(record.quantities, { orderUnitVersion: record.orderUnitVersion ?? 1, weekStart: record.weekStart, cafe: record.cafe })[row.id];
      return [record.cafe, values || Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0]))];
    }));
    const deliveryTotals = Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, Object.values(cafes).reduce((sum, value) => sum + value[delivery], 0)]));
    return { ...row, station: "Salad Bar", cafes, ...deliveryTotals, total: DELIVERY_KEYS.reduce((sum, delivery) => sum + deliveryTotals[delivery], 0) };
  }).filter((row) => row.total > 0);
}

export function orderLinesForCafe(record = {}) {
  if (!isCafeStationEnabled(record.cafe, COMMISSARY_STATIONS.SALAD_BAR)) return [];
  const quantities = normalizeQuantities(record.quantities, { orderUnitVersion: record.orderUnitVersion ?? 1, weekStart: record.weekStart, cafe: record.cafe });
  const catalogById = commissaryItemMapForCafeWeek(record.cafe, record.weekStart, record.quantities);
  return Object.entries(quantities).map(([id, values]) => {
    const catalog = catalogById.get(id);
    return catalog ? { ...catalog, ...values, total: DELIVERY_KEYS.reduce((sum, delivery) => sum + values[delivery], 0) } : null;
  }).filter((line) => line && line.total > 0);
}

export function grillOrderLinesForCafe(record = {}) {
  const grill = normalizeGrillOrder(record.grill, record.weekStart, record.cafe);
  const rotating = ["A", "B"].map((setKey) => {
    const item = grill.items[setKey];
    if (!item || !grill.selections[setKey]) return null;
    const values = grill.quantities[setKey];
    return {
      id: `grill-lto|${item.mrn}`,
      setKey,
      menu: GRILL_LTO_PROGRAM.menu,
      name: item.item,
      mrn: item.mrn,
      portion: item.portion,
      orderUnit: GRILL_LTO_PROGRAM.orderUnit,
      orderUnitCost: item.itemWasteCost,
      ...values,
      total: DELIVERY_KEYS.reduce((sum, delivery) => sum + values[delivery], 0),
    };
  }).filter((line) => line && line.total > 0);
  const core = GRILL_LTO_PROGRAM.coreItems.map((option) => {
    const item = grill.core.items[option.mrn];
    const values = grill.core.quantities[option.mrn];
    if (!item) return null;
    return { id: `grill-core|${option.mrn}`, core: true, menu: GRILL_LTO_PROGRAM.menu, name: item.item, mrn: option.mrn, portion: item.portion, orderUnit: option.category === "side" ? "portion" : "sandwich", orderUnitCost: item.itemWasteCost, ...values, total: DELIVERY_KEYS.reduce((sum, delivery) => sum + values[delivery], 0) };
  }).filter((line) => line && line.total > 0);
  return [...rotating, ...core];
}

// Grill Core Grilled Vegetables ships as a finished half-cup side. Recipe
// inputs remain in Production and linked to its finished Assembly task.
const GRILL_FINISHED_VEGETABLES_MRN = "5294.29";
const isGrillFinishedVegetables = (line) => Boolean(line.core) && String(line.mrn) === GRILL_FINISHED_VEGETABLES_MRN;
export function grillPrepLinesForCafe(record = {}, { packoutOnly = false } = {}) {
  return grillOrderLinesForCafe(record).flatMap((line) => {
    if (packoutOnly && isGrillFinishedVegetables(line)) return [];
    if (String(line.mrn) === "16811") {
      return DELIVERY_KEYS.map((delivery) => ({
        id: "grill-finished|16811",
        type: "finished",
        mrn: "16811",
        name: "Garden Salad",
        category: "Grill composed item",
        station: "Grill",
        orderUnit: "salad",
        cafe: record.cafe,
        finishedDish: line.name,
        delivery,
        quantity: Number(line[delivery] || 0),
      })).filter(({ quantity }) => quantity > 0);
    }
    return filterGrillCommissaryComponents(GRILL_LTO_PROGRAM.itemPrepComponents[line.mrn] || [], record.weekStart).filter(({ name }) => !isExcludedLoosePrepItem(name) && !/\bbun\b/i.test(name)).flatMap((component) => DELIVERY_KEYS.map((delivery) => ({
    ...component,
    category: component.type === "subrecipe" ? "Grill sub-recipe" : "Grill ingredient",
    station: "Grill",
    orderUnit: component.unit,
    cafe: record.cafe,
    finishedDish: line.name,
    delivery,
    quantity: Number((component.quantity * line[delivery]).toFixed(4)),
    })).filter(({ quantity }) => quantity > 0));
  });
}

// Legacy and receiving PDFs use the same finished portion and rounding
// as the tabbed board, not the sum of rounded ingredient containers.
export function grillPackoutLinesForCafe(record = {}) {
  const finished = grillOrderLinesForCafe(record).filter(isGrillFinishedVegetables).flatMap((line) => {
    const display = standardizePrepBoardMeasurement({ ...line, station: "Grill" }, "packout");
    return DELIVERY_KEYS.map((delivery) => ({ ...display, delivery,
      cafe: record.cafe, finishedDish: line.name, quantity: Number(display[delivery] || 0),
    })).filter(({ quantity }) => quantity > 0);
  });
  return [...grillPrepLinesForCafe(record, { packoutOnly: true }), ...finished];
}

export function deliOrderLinesForCafe(record = {}) {
  const deli = normalizeDeliOrder(record.deli, record.weekStart, record.cafe);
  return Object.entries(deli.quantities).map(([mrn, values]) => {
    const item = deli.items[mrn];
    if (!item) return null;
    return {
      id: `deli-core|${mrn}`,
      menu: DELI_ORDERING_PROGRAM.menu,
      name: item.item,
      mrn,
      portion: item.portion,
      orderUnit: DELI_ORDERING_PROGRAM.orderUnit,
      orderUnitCost: item.itemWasteCost,
      ...values,
      total: DELIVERY_KEYS.reduce((sum, delivery) => sum + values[delivery], 0),
    };
  }).filter((line) => line && line.total > 0);
}

export function leoFreshFruitLinesForCafe(record = {}) {
  if (!LEO_SITE_CAFES.includes(record.cafe)) return [];
  const deliLines = deliOrderLinesForCafe(record);
  const values = Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, deliLines.reduce((sum, line) => sum + Number(line[delivery] || 0), 0)]));
  const total = DELIVERY_KEYS.reduce((sum, delivery) => sum + values[delivery], 0);
  return total > 0 ? [{
    ...LEO_HAND_FRUIT,
    orderUnit: "each",
    orderUnitCost: LEO_HAND_FRUIT.itemWasteCost,
    ...values,
    total,
  }] : [];
}

export function deliPrepLinesForCafe(record = {}) {
  const packoutMode = String(record.weekStart || "") >= DELI_FINISHED_PACKOUT_EFFECTIVE_WEEK ? "finished-item-only" : "component";
  const sandwichPrep = deliOrderLinesForCafe(record).flatMap((line) => (PREPARED_FOODS_RECIPES[line.mrn]?.components || []).flatMap((component) => DELIVERY_KEYS.map((delivery) => {
    const slicedCheese = /cheese/i.test(String(component.name || "")) && /(?:pre[- ]?sliced|\bsliced\b)/i.test(String(component.name || ""));
    return ({
    ...component,
    category: component.type === "subrecipe" ? "Deli sub-recipe" : "Deli ingredient",
    station: "Deli",
    orderUnit: slicedCheese ? "sandwich order" : component.unit,
    cafe: record.cafe,
    finishedDish: line.name,
    delivery,
    quantity: Number(((slicedCheese ? 1 : component.quantity) * line[delivery]).toFixed(4)),
    carryThroughPhases: true,
    packoutMode,
    productionPhase: prepProductionType(component),
    ...(slicedCheese ? { packageCoverageOrders: 30, packageIncrement: 0.5, packageDisplayUnit: "pack" } : {}),
  });
  }).filter(({ quantity }) => quantity > 0)));
  const fruitPrep = leoFreshFruitLinesForCafe(record).flatMap((line) => DELIVERY_KEYS.map((delivery) => ({
    id: LEO_HAND_FRUIT.id,
    type: "finished",
    mrn: LEO_HAND_FRUIT.mrn,
    name: LEO_HAND_FRUIT.name,
    category: "Deli stocking",
    station: "Deli",
    orderUnit: "each",
    cafe: record.cafe,
    finishedDish: "Leo fresh hand fruit",
    delivery,
    quantity: Number(line[delivery] || 0),
  })).filter(({ quantity }) => quantity > 0));
  return [...sandwichPrep, ...fruitPrep];
}

function preparedFoodTransferLines(orderLines = [], stationForLine = () => "Deli") {
  return orderLines.flatMap((line) => (PREPARED_FOODS_RECIPES[line.mrn]?.components || [])
    .filter((component) => Number(component.quantity) > 0)
    .map((component) => ({
      id: `${line.id}|${component.id}`,
      menu: line.menu,
      name: component.name,
      finishedDish: line.name,
      finishedMrn: line.mrn,
      mrn: component.mrn,
      quantity: Number((Number(component.quantity) * Number(line.total || 0)).toFixed(4)),
      orderUnit: component.unit,
      itemWasteCost: Number(component.costPerUnit || 0),
      costStatus: component.costStatus || (Number(component.costPerUnit) > 0 ? "Source backed" : "Unknown / Needs review"),
      costReview: component.costReview || "",
      priceSourceRecipeMrn: component.priceSourceRecipeMrn || "",
      priceSourceRecipeName: component.priceSourceRecipeName || "",
      priceSourceSheet: component.priceSourceSheet || "",
      priceSourceRow: component.priceSourceRow || null,
      priceSourceConversion: component.priceSourceConversion || "",
      glCode: component.glCode || "4111011",
      station: stationForLine(line),
    })));
}

function finishedItemTransferLines(orderLines = [], stationForLine = () => "Deli") {
  return orderLines.map((line) => ({
    id: line.id,
    menu: line.menu,
    name: line.name,
    finishedDish: line.name,
    finishedMrn: line.mrn,
    mrn: line.mrn,
    quantity: Number(line.total || 0),
    orderUnit: line.orderUnit,
    itemWasteCost: Number(line.orderUnitCost || 0),
    costStatus: Number(line.orderUnitCost) > 0 ? "Source backed" : "Unknown / Needs review",
    costReview: Number(line.orderUnitCost) > 0 ? "" : "Finished item Item + Waste cost is unavailable.",
    glCode: "4111011",
    station: stationForLine(line),
  }));
}

export function deliTransferLinesForCafe(record = {}) {
  if (String(record.weekStart || "") >= FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK) {
    return finishedItemTransferLines(deliOrderLinesForCafe(record), () => "Deli");
  }
  return preparedFoodTransferLines(deliOrderLinesForCafe(record), () => "Deli");
}

export function freshFiveTransferLinesForCafe(record = {}) {
  const lines = freshFiveOrderLinesForCafe(record);
  if (String(record.weekStart || "") < FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK) {
    return preparedFoodTransferLines(lines, (line) => line.station);
  }
  const deliLines = lines.filter(({ station }) => station === "Deli");
  const saladBarLines = lines.filter(({ station }) => station !== "Deli");
  return [
    ...finishedItemTransferLines(deliLines, () => "Deli"),
    ...preparedFoodTransferLines(saladBarLines, (line) => line.station),
  ];
}

export function composedSaladTransferLinesForCafe(record = {}) {
  return preparedFoodTransferLines(composedSaladOrderLinesForCafe(record), () => "Salad Bar");
}

export function globalOrderLinesForCafe(record = {}) {
  const global = normalizeGlobalOrder(record.global, record.weekStart, record.cafe);
  const selectedIds = effectiveGlobalIds(global);
  return Object.entries(global.quantities).map(([id, values]) => {
    if (!selectedIds.has(id)) return null;
    const item = global.items[id];
    if (!item) return null;
    return {
      id,
      menu: item.menu,
      name: item.item,
      mrn: item.mrn,
      portion: item.portion,
      category: item.category,
      orderUnit: GLOBAL_ORDERING_PROGRAM.orderUnit,
      orderUnitCost: item.itemWasteCost,
      ...values,
      total: DELIVERY_KEYS.reduce((sum, delivery) => sum + values[delivery], 0),
    };
  }).filter((line) => line && line.total > 0);
}

export function isUnitLevelGlobalAlaCarteItem(item = {}) {
  return String(item.mrn || "") === "165741.34" || /^Basmati Rice$/i.test(String(item.name || item.item || "").trim());
}

const CRICKET_FINISHED_SLAW_ID = "global|amz-smokehouse-bbq|156388|1-2-cup";
const usesCricketFinishedSlaw = (record) => record.cafe === "Cricket" && String(record.weekStart || "") >= "2026-12-21";

export function cricketFinishedSlawPackoutLines(record, delivery) {
  if (!usesCricketFinishedSlaw(record)) return [];
  return globalOrderLinesForCafe(record).filter((line) => line.id === CRICKET_FINISHED_SLAW_ID && Number(line[delivery]) > 0).map((line) => {
    const display = standardizePrepBoardMeasurement({ ...line, station: "Global", cricketFinishedSlaw: true }, "packout");
    return { ...display, quantity: display[delivery], finishedDish: line.name, kind: "Item" };
  });
}

export function globalPrepLinesForCafe(record = {}) {
  return globalOrderLinesForCafe(record).filter((line) => !isUnitLevelGlobalAlaCarteItem(line)).flatMap((line) => {
    const pilot = BALTI_PILOT_PREP[line.id];
    const components = pilot || prepareGlobalCommissaryComponents(GLOBAL_ORDERING_PROGRAM.itemPrepComponents[line.id] || [], record.weekStart, line.id);
    return components.flatMap((component) => DELIVERY_KEYS.map((delivery) => ({
    ...(pilot ? { carryThroughPhases: true, pilotNativeQuantity: true, productionPhase: component.productionPhase } : {}),
    ...component,
    category: pilot ? "Balti Pilot component" : component.type === "subrecipe" ? "Global sub-recipe" : "Global ingredient",
    packoutPrepOnly: usesCricketFinishedSlaw(record) && line.id === CRICKET_FINISHED_SLAW_ID && component.type === "ingredient" && String(component.sourceRecipeId) === "156388",
    station: "Global",
    orderUnit: component.unit,
    cafe: record.cafe,
    finishedDish: line.name,
    delivery,
    quantity: Number((component.quantity * line[delivery]).toFixed(4)),
    })).filter(({ quantity }) => quantity > 0));
  });
}

function componentTransferLines(orderLines, componentMap, weekStart, station) {
  const componentFilter = station === "Grill" ? filterGrillCommissaryComponents : filterCommissaryComponents;
  return orderLines.flatMap((line) => componentFilter(componentMap[line.id] || componentMap[line.mrn] || [], weekStart)
    .map((component) => ({
      id: `${line.id}|${component.id}`,
      menu: line.menu,
      name: component.name,
      finishedDish: line.name,
      finishedMrn: line.mrn,
      mrn: component.mrn,
      // S4 keeps recipe-native component costing while charging the equivalent
      // finished portions required by the rounded production yield.
      quantity: String(weekStart || "") >= PREP_BOARD_PRODUCTION_VOLUME_EFFECTIVE_WEEK
        ? roundedProductionEquivalentQuantity(line, component, station, weekStart)
        : Number(line.total || 0),
      itemWasteCost: Number(component.costPerPortion) > 0 ? Number(component.costPerPortion) : 0,
      costStatus: component.costStatus || (Number(component.costPerPortion) > 0 ? "Source backed" : "Unknown / Needs review"),
      costReview: component.costReview || "",
      priceSourceRecipeMrn: component.priceSourceRecipeMrn || "",
      priceSourceRecipeName: component.priceSourceRecipeName || "",
      priceSourceSheet: component.priceSourceSheet || "",
      priceSourceRow: component.priceSourceRow || null,
      priceSourceConversion: component.priceSourceConversion || "",
      glCode: component.glCode || "4111011",
      station,
    })));
}

export function grillTransferLinesForCafe(record = {}) {
  if (String(record.weekStart || "") >= FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK) {
    return finishedItemTransferLines(grillOrderLinesForCafe(record), () => "Grill");
  }
  return componentTransferLines(grillOrderLinesForCafe(record), GRILL_LTO_PROGRAM.itemTransferComponents || {}, record.weekStart, "Grill").filter(({ name }) => !/\bbun\b/i.test(name));
}

export function globalTransferLinesForCafe(record = {}) {
  if (usesSonicGraceNonProteinTransfer(record.cafe, record.weekStart)) return sonicGraceNonProteinLines(globalOrderLinesForCafe(record).filter((line) => !isUnitLevelGlobalAlaCarteItem(line)), record.weekStart, "Global");
  if (String(record.weekStart || "") >= FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK) {
    const orderLines = globalOrderLinesForCafe(record);
    // Use the station's prep route, not the legacy departing account: some
    // Eastside cafes can still have an accounting tab labeled SEA20 Cricket.
    const cricket = cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.GLOBAL, "Cricket", record.weekStart);
    return finishedItemTransferLines(cricket ? orderLines.filter(({ category }) => category !== "entree") : orderLines, () => "Global");
  }
  return globalOrderLinesForCafe(record).filter((line) => !isUnitLevelGlobalAlaCarteItem(line)).flatMap((line) => prepareGlobalTransferComponents(GLOBAL_ORDERING_PROGRAM.itemTransferComponents?.[line.id] || [], record.weekStart, line.id)
    .map((component) => {
      const quantityPerPortion = Number(component.quantity || 0);
      if (!(quantityPerPortion > 0)) return null;
      return {
        id: `${line.id}|${component.id}`,
        menu: line.menu,
        name: component.name,
        finishedDish: line.name,
        finishedMrn: line.mrn,
        mrn: component.mrn,
        quantity: Number((Number(line.total || 0) * quantityPerPortion).toFixed(4)),
        orderUnit: component.unit,
        itemWasteCost: Number(component.costPerPortion) > 0 ? Number((Number(component.costPerPortion) / quantityPerPortion).toFixed(8)) : 0,
        costStatus: component.costStatus || (Number(component.costPerPortion) > 0 ? "Source backed" : "Unknown / Needs review"),
        costReview: component.costReview || "",
        costBasis: component.costBasis || "",
        costComponents: component.costComponents || [],
        priceSourceRecipeMrn: component.priceSourceRecipeMrn || "",
        priceSourceRecipeName: component.priceSourceRecipeName || "",
        priceSourceSheet: component.priceSourceSheet || "",
        priceSourceRow: component.priceSourceRow || null,
        priceSourceConversion: component.priceSourceConversion || "",
        glCode: component.glCode || "4111011",
        station: "Global",
      };
    }).filter(Boolean));
}

const DAILY_GLOBAL_DELIVERY_BY_DAY = Object.freeze({ monday: "friday", tuesday: "monday", wednesday: "monday", thursday: "monday", friday: "thursday", saturday: "friday", sunday: "friday" });
const LEO_DAILY_GLOBAL_DELIVERY_BY_DAY = Object.freeze({ monday: "friday", tuesday: "monday", wednesday: "tuesday", thursday: "wednesday", friday: "thursday" });
const TEST_WEEK_DAILY_GLOBAL_DELIVERY_BY_DAY = Object.freeze({ monday: "sunday", tuesday: "monday", wednesday: "tuesday", thursday: "wednesday", friday: "thursday", saturday: "friday", sunday: "saturday" });
const deliveryQuantitiesForKey = (delivery, quantity) => Object.fromEntries(PREP_DELIVERY_KEYS.map((key) => [key, delivery === key ? quantity : 0]));

export function dailyGlobalDeliveryKeyForDay(cafe = "", dayKey = "", weekStart = "") {
  if (usesEverestSameDayDelivery(cafe, weekStart)) return dayKey === "friday" ? EVEREST_FRIDAY_SERVICE_DELIVERY.key : EVEREST_SAME_DAY_KEYS.includes(dayKey) ? dayKey : "";
  if (isCommissaryTestWeek(weekStart)) return TEST_WEEK_DAILY_GLOBAL_DELIVERY_BY_DAY[dayKey] || "";
  return (PRESCRIBED_DAILY_GLOBAL_CAFES.includes(cafe) ? LEO_DAILY_GLOBAL_DELIVERY_BY_DAY : DAILY_GLOBAL_DELIVERY_BY_DAY)[dayKey] || "";
}

export function dailyGlobalOrderLinesForCafe(record = {}) {
  const cycle = dailyGlobalCycleForWeek(record.weekStart, record.cafe);
  const dailyGlobal = normalizeDailyGlobalOrder(record.dailyGlobal, record.weekStart, record.cafe);
  if (!cycle) return [];
  if (isTwoDayGlobalBuilderCafe(record.cafe, record.weekStart)) {
    return dailyGlobalBuildBlocks(cycle).flatMap((block) => {
      const build = dailyGlobal.builds?.[block.key];
      const options = new Map(dailyGlobalBuilderOptions(block).map((option) => [option.id, option]));
      return Object.values(build?.selections || {}).flat().filter(Boolean).flatMap((optionId) => block.days.flatMap((dayDefinition) => {
        const quantity = wholeQuantity(build?.quantities?.[optionId]?.[dayDefinition.key]);
        const item = build?.items?.[optionId];
        const option = options.get(optionId);
        if (!quantity || !item || !option) return [];
        const delivery = dailyGlobalDeliveryKeyForDay(record.cafe, dayDefinition.key, record.weekStart);
        return [{
          id: `daily-global-build|${block.key}|${dayDefinition.key}|${optionId}`,
          optionId,
          blockKey: block.key,
          serviceDay: dayDefinition.key,
          serviceDayLabel: dayDefinition.label,
          menu: block.menu,
          name: `${dayDefinition.label} · ${item.item}`,
          finishedDish: item.item,
          mrn: item.mrn,
          portion: item.portion,
          category: option.buildCategory,
          orderUnit: DAILY_GLOBAL_PROGRAM.orderUnit,
          orderUnitCost: item.itemWasteCost,
          ...deliveryQuantitiesForKey(delivery, quantity),
          total: quantity,
        }];
      }));
    });
  }
  const proteinLines = cycle.days.flatMap((dayDefinition) => ["lunch", "dinner"].flatMap((meal) => ["animal", "vegetarian"].flatMap((proteinType) => {
    const quantity = wholeQuantity(dailyGlobal.quantities?.[dayDefinition.key]?.[meal]?.[proteinType]);
    const item = dailyGlobal.items?.[`${dayDefinition.key}|${proteinType}`];
    if (!quantity || !item) return [];
    const delivery = dailyGlobalDeliveryKeyForDay(record.cafe, dayDefinition.key, record.weekStart);
    return [{
      id: `daily-global|${dayDefinition.key}|${meal}|${proteinType}`,
      menu: dayDefinition.menu,
      name: `${dayDefinition.label} ${meal === "lunch" ? "Lunch" : "Dinner"} · ${item.item}`,
      finishedDish: item.item,
      mrn: item.mrn,
      portion: item.portion,
      proteinType,
      meal,
      orderUnit: DAILY_GLOBAL_PROGRAM.orderUnit,
      orderUnitCost: item.itemWasteCost,
      ...deliveryQuantitiesForKey(delivery, quantity),
      total: quantity,
    }];
  })));
  if (record.cafe !== "Everest") return proteinLines;
  const sideLines = cycle.days.flatMap((dayDefinition) => (dayDefinition.componentOptions || []).flatMap((option) => {
    const quantity = wholeQuantity(dailyGlobal.componentQuantities?.[dayDefinition.key]?.[option.id]);
    const item = dailyGlobal.componentItems?.[`${dayDefinition.key}|${option.id}`];
    if (!quantity || !item) return [];
    const delivery = dailyGlobalDeliveryKeyForDay(record.cafe, dayDefinition.key, record.weekStart);
    return [{
      id: `daily-global-side|${dayDefinition.key}|${option.id}`,
      lineType: "component",
      optionId: option.id,
      serviceDay: dayDefinition.key,
      serviceDayLabel: dayDefinition.label,
      menu: dayDefinition.menu,
      name: `${dayDefinition.label} · ${item.item || option.name}`,
      finishedDish: item.item || option.name,
      mrn: option.mrn,
      portion: option.portion,
      category: "side",
      orderUnit: option.portion || "portion",
      orderUnitCost: Number(item.itemWasteCost),
      ...deliveryQuantitiesForKey(delivery, quantity),
      total: quantity,
    }];
  }));
  return [...proteinLines, ...sideLines];
}

export function dailyGlobalPrepLinesForCafe(record = {}) {
  const cycle = dailyGlobalCycleForWeek(record.weekStart, record.cafe);
  if (!cycle) return [];
  const dailyGlobal = normalizeDailyGlobalOrder(record.dailyGlobal, record.weekStart, record.cafe);
  const dayByKey = new Map(cycle.days.map((dayDefinition) => [dayDefinition.key, dayDefinition]));
  if (isTwoDayGlobalBuilderCafe(record.cafe, record.weekStart)) {
    return dailyGlobalOrderLinesForCafe(record).flatMap((line) => {
      const delivery = dailyGlobalDeliveryKeyForDay(record.cafe, line.serviceDay, record.weekStart);
      return prepareGlobalCommissaryComponents(GLOBAL_ORDERING_PROGRAM.itemPrepComponents?.[line.optionId] || [], record.weekStart, line.optionId).map((component) => ({
        ...component,
        category: component.type === "subrecipe" ? "Daily Global sub-recipe" : component.type === "protein" ? "Daily Global protein" : "Daily Global ingredient",
        station: "Daily Global",
        orderUnit: component.unit,
        cafe: record.cafe,
        finishedDish: line.name,
        serviceDay: line.serviceDayLabel,
        delivery,
        quantity: Number((component.quantity * line.total).toFixed(4)),
      }));
    });
  }
  return dailyGlobalOrderLinesForCafe(record).flatMap((line) => {
    const dayKey = line.id.split("|")[1];
    const dayDefinition = dayByKey.get(dayKey);
    const selectable = isSelectableDailyGlobalCafe(record.cafe, record.weekStart);
    const protein = selectable ? { name: line.finishedDish, mrn: line.mrn } : dayDefinition?.[line.proteinType];
    if (!dayDefinition || !protein) return [];
    const delivery = dailyGlobalDeliveryKeyForDay(record.cafe, dayKey, record.weekStart);
    const selectedComponents = new Set(record.cafe === "Everest" ? [] : dailyGlobal.componentSelections?.[dayKey] || []);
    const proteinOptionId = dailyGlobal.proteinSelections?.[dayKey]?.[line.proteinType];
    const componentOnlyOption = line.lineType === "component" ? (dayDefinition?.componentOptions || []).find(({ id }) => id === line.optionId) : null;
    const selectableOptions = [
      ...(componentOnlyOption ? [componentOnlyOption] : []),
      ...(proteinOptionId ? (dayDefinition.proteinOptions || []).filter(({ id }) => id === proteinOptionId) : []),
      ...(dayDefinition.componentOptions || []).filter(({ id }) => selectedComponents.has(id)),
    ];
    const prescribedSourceId = globalProductionSourceId(dayDefinition.menu, protein.mrn);
    const leoSite = LEO_SITE_CAFES.includes(record.cafe);
    const prescribedRecipeComponents = prescribedSourceId
      ? (leoSite ? prepareLeoGlobalCommissaryComponents : prepareGlobalCommissaryComponents)(GLOBAL_ORDERING_PROGRAM.itemPrepComponents?.[prescribedSourceId] || [], record.weekStart, prescribedSourceId)
      : [];
    const prescribedAccompaniments = dayDefinition.components.filter((component) => selectedComponents.has(component.id) && !isGlobalInUnitRiceComponent(component));
    const components = selectable
      ? selectableOptions.flatMap((option) => {
        const recipeComponents = prepareGlobalCommissaryComponents(GLOBAL_ORDERING_PROGRAM.itemPrepComponents?.[option.id] || [], record.weekStart, option.id);
        if (recipeComponents.length) return recipeComponents;
        // Everest Hot Toppers are explicit finished side orders rather than
        // Global recipe components. Preserve their authoritative item cost.
        return String(option.id).startsWith("everest-side|") ? [{ ...option, quantity: 1, unit: option.portion || "portion", type: "ingredient" }] : [];
      })
      : leoSite ? leoDailyGlobalComponents(dayDefinition, protein, record.weekStart)
        : prescribedRecipeComponents.length ? uniqueGlobalComponents([
        ...prescribedRecipeComponents,
        ...prescribedAccompaniments,
        ...(selectedComponents.has(dayDefinition.garnish.id) ? [dayDefinition.garnish] : []),
      ]) : [
        { id: `${line.id}|protein`, name: protein.name, mrn: protein.mrn, quantity: 1, unit: "plate portion", type: "protein" },
        ...dayDefinition.components.filter(({ id }) => selectedComponents.has(id)),
        ...(selectedComponents.has(dayDefinition.garnish.id) ? [dayDefinition.garnish] : []),
      ].filter((component) => !isGlobalInUnitRiceComponent(component));
    // The standard prep policy omits unit-sourced proteins. Everest receives a finished protein with its recipe sauce.
    const everestProtein = usesEverestSameDayDelivery(record.cafe, record.weekStart) && line.proteinType
      && !components.some((component) => String(component.mrn) === String(line.mrn))
      ? [{ id: line.id + "|finished-protein", name: line.finishedDish, mrn: line.mrn, quantity: 1, unit: "plate portion", type: "protein", everestFinishedProtein: true }]
      : [];
    return [...everestProtein, ...components].map((component) => ({
      ...component,
      id: component.id,
      sourceOrderLineId: line.id,
      everestFinishedPortions: Boolean(usesEverestSameDayDelivery(record.cafe, record.weekStart) && (component.everestFinishedProtein || componentOnlyOption)),
      category: component.type === "subrecipe" ? "Daily Global sub-recipe" : component.type === "protein" ? "Daily Global protein" : "Daily Global ingredient",
      station: "Daily Global",
      orderUnit: component.unit,
      cafe: record.cafe,
      finishedDish: line.name,
      meal: line.meal,
      serviceDay: dayDefinition.label,
      delivery,
      quantity: Number((component.quantity * line.total).toFixed(4)),
    }));
  });
}

export function dailyGlobalTransferLinesForCafe(record = {}) {
  if (usesSonicGraceNonProteinTransfer(record.cafe, record.weekStart)) return sonicGraceNonProteinLines(dailyGlobalOrderLinesForCafe(record), record.weekStart, "Daily Global", record.cafe);
  const currentFinishedItemWeek = String(record.weekStart || "") >= FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK;
  // The saved entrée prices at these LEO sites do not cover their complete plates.
  const useFullPlateTransfer = currentFinishedItemWeek && (record.cafe === "Gemini" || record.cafe === "Eclipse");
  if (currentFinishedItemWeek && !useFullPlateTransfer) {
    const orderLines = dailyGlobalOrderLinesForCafe(record);
    const cricket = cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.DAILY_GLOBAL, "Cricket", record.weekStart);
    return finishedItemTransferLines(cricket ? orderLines.filter(({ proteinType, category }) => !proteinType && category !== "entrees") : orderLines, () => "Daily Global");
  }
  const rows = new Map();
  const dailyGlobal = normalizeDailyGlobalOrder(record.dailyGlobal, record.weekStart, record.cafe);
  const cycle = dailyGlobalCycleForWeek(record.weekStart, record.cafe);
  const dayByKey = new Map((cycle?.days || []).map((day) => [day.key, day]));
  dailyGlobalOrderLinesForCafe(record).forEach((line) => {
    if (isTwoDayGlobalBuilderCafe(record.cafe, record.weekStart)) {
      prepareGlobalTransferComponents(GLOBAL_ORDERING_PROGRAM.itemTransferComponents?.[line.optionId] || [], record.weekStart, line.optionId)
        .forEach((component) => {
          const quantityPerPortion = Number(component.quantity || 0);
          if (!(quantityPerPortion > 0)) return;
          const componentKey = `${line.blockKey}|${line.serviceDay}|${line.optionId}|${component.id}|${component.costPerPortion}`;
          const componentRow = rows.get(componentKey) || { id: `daily-global-build|${componentKey}`, menu: line.menu, name: component.name, finishedDish: line.finishedDish, finishedMrn: line.mrn, mrn: component.mrn, quantity: 0, orderUnit: component.unit, itemWasteCost: Number(component.costPerPortion) > 0 ? Number((Number(component.costPerPortion) / quantityPerPortion).toFixed(8)) : 0, costStatus: component.costStatus || (Number(component.costPerPortion) > 0 ? "Source backed" : "Unknown / Needs review"), costReview: component.costReview || "", costBasis: component.costBasis || "", costComponents: component.costComponents || [], glCode: component.glCode || "4111011", station: "Daily Global" };
          componentRow.quantity = Number((componentRow.quantity + (quantityPerPortion * Number(line.total || 0))).toFixed(4));
          rows.set(componentKey, componentRow);
        });
      return;
    }
    if (!isSelectableDailyGlobalCafe(record.cafe, record.weekStart)) {
      const dayKey = line.id.split("|")[1];
      const dayDefinition = dayByKey.get(dayKey);
      const sourceId = globalProductionSourceId(dayDefinition?.menu, line.mrn);
      const leoSite = LEO_SITE_CAFES.includes(record.cafe);
      const protein = dayDefinition?.[line.proteinType] || { name: line.finishedDish, mrn: line.mrn };
      const entreeTransfers = leoSite
        ? leoDailyGlobalComponents(dayDefinition, protein, record.weekStart, { transfer: true })
        : sourceId ? prepareGlobalTransferComponents(GLOBAL_ORDERING_PROGRAM.itemTransferComponents?.[sourceId] || [], record.weekStart, sourceId) : [];
      const reviewedTransfers = uniqueGlobalComponents(entreeTransfers);
      if (reviewedTransfers.length) {
        reviewedTransfers.forEach((component) => {
          const quantityPerPortion = Number(component.quantity || 0);
          if (!(quantityPerPortion > 0)) return;
          const unitKey = useFullPlateTransfer ? "|" + String(component.unit || "").trim().toLowerCase() : "";
          const componentKey = `${dayKey}|${sourceId}|${component.id}|${component.costPerPortion || 0}${unitKey}`;
          const componentRow = rows.get(componentKey) || { id: `daily-global|${componentKey}`, menu: line.menu, name: component.name, finishedDish: line.finishedDish, finishedMrn: line.mrn, mrn: component.mrn, quantity: 0, orderUnit: component.unit, itemWasteCost: Number(component.costPerPortion) > 0 ? Number((Number(component.costPerPortion) / quantityPerPortion).toFixed(8)) : 0, costStatus: component.costStatus || (Number(component.costPerPortion) > 0 ? "Source backed" : "Unknown / Needs review"), costReview: component.costReview || "", costBasis: component.costBasis || "", costComponents: component.costComponents || [], glCode: component.glCode || "4111011", station: "Daily Global" };
          componentRow.quantity = Number((componentRow.quantity + (quantityPerPortion * Number(line.total || 0))).toFixed(4));
          rows.set(componentKey, componentRow);
        });
        return;
      }
      const key = `${line.menu}|${line.mrn}|${line.orderUnitCost}`;
      const current = rows.get(key) || { id: `daily-global|${line.mrn}`, menu: line.menu, name: line.finishedDish, finishedDish: line.finishedDish, mrn: line.mrn, quantity: 0, itemWasteCost: line.orderUnitCost, glCode: "4111011", station: "Daily Global" };
      current.quantity += line.total;
      rows.set(key, current);
      return;
    }
    const dayKey = line.id.split("|")[1];
    const dayDefinition = dayByKey.get(dayKey);
    const selected = new Set(record.cafe === "Everest" ? [] : dailyGlobal.componentSelections?.[dayKey] || []);
    const proteinOptionId = dailyGlobal.proteinSelections?.[dayKey]?.[line.proteinType];
    const componentOnlyOption = line.lineType === "component" ? (dayDefinition?.componentOptions || []).find(({ id }) => id === line.optionId) : null;
    const selectedOptions = [
      ...(componentOnlyOption ? [componentOnlyOption] : []),
      ...(proteinOptionId ? (dayDefinition?.proteinOptions || []).filter(({ id }) => id === proteinOptionId) : []),
      ...(dayDefinition?.componentOptions || []).filter(({ id }) => selected.has(id)),
    ];
    selectedOptions.forEach((option) => {
      const transferComponents = prepareGlobalTransferComponents(GLOBAL_ORDERING_PROGRAM.itemTransferComponents?.[option.id] || [], record.weekStart, option.id);
      if (transferComponents.length) {
        transferComponents.forEach((component) => {
          const quantityPerPortion = Number(component.quantity || 0);
          if (!(quantityPerPortion > 0)) return;
          const componentKey = `${dayKey}|${option.id}|${component.id}|${component.costPerPortion}`;
          const componentRow = rows.get(componentKey) || { id: `daily-global|${dayKey}|${option.id}|${component.id}`, menu: line.menu, name: component.name, finishedDish: line.finishedDish, finishedMrn: line.mrn, mrn: component.mrn, quantity: 0, orderUnit: component.unit, itemWasteCost: Number(component.costPerPortion) > 0 ? Number((Number(component.costPerPortion) / quantityPerPortion).toFixed(8)) : 0, costStatus: component.costStatus || (Number(component.costPerPortion) > 0 ? "Source backed" : "Unknown / Needs review"), costReview: component.costReview || "", costBasis: component.costBasis || "", costComponents: component.costComponents || [], glCode: component.glCode || "4111011", station: "Daily Global" };
          componentRow.quantity = Number((componentRow.quantity + (quantityPerPortion * Number(line.total || 0))).toFixed(4));
          rows.set(componentKey, componentRow);
        });
        return;
      }
      if (!String(option.id).startsWith("everest-side|")) return;
      const snapshot = dailyGlobal.componentItems?.[`${dayKey}|${option.id}`];
      if (!(Number(snapshot?.itemWasteCost) > 0)) return;
      const componentKey = `${dayKey}|${option.id}|${snapshot.itemWasteCost}`;
      const componentRow = rows.get(componentKey) || { id: `daily-global|${dayKey}|${option.id}`, menu: line.menu, name: snapshot.item || option.name, finishedDish: `${line.finishedDish} service`, mrn: option.mrn, quantity: 0, itemWasteCost: Number(snapshot.itemWasteCost), glCode: "4111011", station: "Daily Global" };
      componentRow.quantity += line.total;
      rows.set(componentKey, componentRow);
    });
  });
  return [...rows.values()];
}

export function isTabbedPrepBoardWeek(weekStart = "") {
  return String(weekStart) >= COMMISSARY_PREP_BOARD_START_WEEK;
}

export function isTabbedPrepBoardForHub(weekStart = "", hub = "") {
  if (!isTabbedPrepBoardWeek(weekStart)) return false;
  return !(String(weekStart) === COMMISSARY_PREP_BOARD_START_WEEK && hub === "Cricket");
}

export function breakfastOrderLinesForCafe(record = {}) {
  const breakfast = normalizeBreakfastOrder(record.breakfast, record.cafe);
  return breakfast.selections.map((id) => {
    const item = breakfast.items[id];
    const values = breakfast.quantities[id];
    if (!item) return null;
    return {
      id,
      menu: BREAKFAST_ORDERING_PROGRAM.menu,
      name: item.item,
      mrn: item.mrn,
      portion: item.portion,
      orderUnit: BREAKFAST_ORDERING_PROGRAM.orderUnit,
      orderUnitCost: item.itemWasteCost,
      ...values,
      total: DELIVERY_KEYS.reduce((sum, delivery) => sum + values[delivery], 0),
    };
  }).filter((line) => line && line.total > 0);
}

export function breakfastPrepLinesForCafe(record = {}) {
  return breakfastOrderLinesForCafe(record).flatMap((line) => (BREAKFAST_ORDERING_PROGRAM.itemPrepComponents[line.id] || []).filter(({ name }) => !isExcludedLoosePrepItem(name)).flatMap((component) => DELIVERY_KEYS.map((delivery) => ({
    ...component,
    category: component.type === "subrecipe" ? "Breakfast sub-recipe" : "Breakfast ingredient",
    station: "Breakfast",
    orderUnit: component.unit,
    cafe: record.cafe,
    finishedDish: line.name,
    delivery,
    quantity: Number((component.quantity * line[delivery]).toFixed(4)),
  })).filter(({ quantity }) => quantity > 0)));
}

export function roxanneSoupDeliveryLinesForCafe(record = {}) {
  return roxanneSoupOrderLines(record).map((line) => usesRoxanneSameDayDelivery(record.cafe, record.weekStart)
    ? { ...projectRoxanneSameDayLine(line, { [line.serviceDay]: line.total }), nativeBainPackout: true } : line);
}

export function roxanneFreshFiveDeliveryLinesForCafe(record = {}) {
  return freshFiveOrderLinesForCafe(record).map((line) => {
    if (!usesRoxanneSameDayDelivery(record.cafe, record.weekStart)) return line;
    return { ...projectRoxanneSameDayLine(line, line.serviceDayQuantities),
      serviceDayBreakdown: Object.fromEntries(ROXANNE_DAILY_SERVICE_DAYS.map((day, index) => [
        roxanneDayDeliveryKey(day), [{ key: day, label: FRESH_FIVE_SERVICE_DAYS[index].label, quantity: Number(line.serviceDayQuantities[day] || 0) }],
      ])) };
  });
}

export function roxanneDawsonDailySaladLinesForCafe(record = {}) {
  return roxanneDawsonOrderLines(record).filter((line) => line.source === "composedSalad" && line.sameDay)
    .map((line) => ({ ...line, station: "Composed Salads", orderUnit: "finished salad", sourceCafe: "Dawson" }));
}

export function roxanneSoupPrepLinesForCafe(record = {}) {
  return roxanneSoupDeliveryLinesForCafe(record).flatMap((line) => PREP_DELIVERY_KEYS.map((delivery) => ({
    id: `prep-finished|soup|${line.id}`,
    type: "finished",
    mrn: line.mrn,
    name: line.name,
    category: "Soup finished item",
    station: "Soups",
    orderUnit: line.orderUnit,
    cafe: record.cafe,
    finishedDish: `${line.serviceDayLabel} Soup ${line.slot}`,
    delivery,
    quantity: Number(line[delivery] || 0),
  })).filter(({ quantity }) => quantity > 0));
}

export function roxanneFlatbreadPrepLinesForCafe(record = {}) {
  return roxanneFlatbreadOrderLines(record).flatMap((line) => (FLATBREAD_PREP_COMPONENTS[String(line.mrn)] || []).flatMap((component) => DELIVERY_KEYS.map((delivery) => ({
    ...component,
    id: `flatbread-prep|${line.mrn}|${component.mrn}`,
    type: "ingredient",
    category: "Flatbread component",
    station: "Flatbreads",
    orderUnit: component.unit,
    cafe: record.cafe,
    finishedDish: line.name,
    delivery,
    quantity: Number((Number(component.quantity || 0) * Number(line[delivery] || 0)).toFixed(4)),
  })).filter(({ quantity }) => quantity > 0)));
}

export function freshFivePrepLinesForCafe(record = {}) {
  return roxanneFreshFiveDeliveryLinesForCafe(record).flatMap((line) => (PREPARED_FOODS_RECIPES[line.mrn]?.components || []).flatMap((component) => PREP_DELIVERY_KEYS.map((delivery) => ({
    ...component,
    category: component.type === "subrecipe" ? "Fresh Five sub-recipe" : "Fresh Five ingredient",
    station: line.station,
    orderUnit: component.unit,
    cafe: record.cafe,
    finishedDish: line.name,
    delivery,
    quantity: Number((Number(component.quantity) * Number(line[delivery] || 0)).toFixed(4)),
    serviceDayBreakdown: line.serviceDayBreakdown?.[delivery] || [],
  })).filter(({ quantity }) => quantity > 0)));
}

export function composedSaladPrepLinesForCafe(record = {}) {
  return composedSaladOrderLinesForCafe(record).flatMap((line) => (PREPARED_FOODS_RECIPES[line.mrn]?.components || []).flatMap((component) => DELIVERY_KEYS.map((delivery) => ({
    ...component,
    category: component.type === "subrecipe" ? "Composed salad sub-recipe" : "Composed salad ingredient",
    station: "Salad Bar",
    orderUnit: component.unit,
    cafe: record.cafe,
    finishedDish: line.name,
    delivery,
    quantity: Number((Number(component.quantity) * Number(line[delivery] || 0)).toFixed(4)),
  })).filter(({ quantity }) => quantity > 0)));
}

export function everestComposedSaladPrepLinesForCafe(record = {}) {
  return everestComposedSaladOrderLinesForCafe(record).map((line) => ({
    id: `prep-finished|everest-composed-salad|${line.mrn}`,
    type: "finished",
    mrn: line.mrn,
    name: line.name,
    category: "Everest composed salad",
    station: "Everest Composed Salads",
    orderUnit: "finished salad",
    cafe: record.cafe,
    finishedDish: `${line.dayLabel} ${line.name}`,
    delivery: line.delivery,
    quantity: line.quantity,
  }));
}

export function hasCommissaryOrder(record = {}) {
  return orderLinesForCafe(record).length > 0
    || grillOrderLinesForCafe(record).length > 0
    || deliOrderLinesForCafe(record).length > 0
    || globalOrderLinesForCafe(record).length > 0
    || dailyGlobalOrderLinesForCafe(record).length > 0
    || breakfastOrderLinesForCafe(record).length > 0
    || roxanneDawsonOrderLines(record).length > 0
    || roxanneSoupOrderLines(record).length > 0
    || roxanneFlatbreadOrderLines(record).length > 0
    || freshFiveOrderLinesForCafe(record).length > 0
    || composedSaladOrderLinesForCafe(record).length > 0
    || everestComposedSaladOrderLinesForCafe(record).length > 0;
}

export function rolledUpFinishedPrepItems(records = [], options = {}) {
  const rows = new Map();
  records.flatMap((record) => [
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.DELI, options.hub, record.weekStart) ? [] : deliOrderLinesForCafe(record).map((line) => ({ ...line, station: "Deli", completionId: `prep-finished|deli|${line.mrn}`, cafe: record.cafe }))),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.BREAKFAST, options.hub, record.weekStart) ? [] : breakfastOrderLinesForCafe(record).map((line) => ({ ...line, station: "Breakfast", completionId: `prep-finished|breakfast|${line.id}`, cafe: record.cafe }))),
  ]).forEach((line) => {
    const key = `${line.station}|${line.completionId}`;
    const current = rows.get(key) || {
      id: line.completionId,
      name: line.name,
      mrn: line.mrn,
      station: line.station,
      orderUnit: line.orderUnit,
      cafes: {},
      ...Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, 0])),
    };
    DELIVERY_KEYS.forEach((delivery) => {
      const quantity = Number(line[delivery] || 0);
      current[delivery] += quantity;
      current.cafes[line.cafe] ||= Object.fromEntries(DELIVERY_KEYS.map((keyName) => [keyName, 0]));
      current.cafes[line.cafe][delivery] += quantity;
    });
    rows.set(key, current);
  });
  return [...rows.values()].map((row) => ({
    ...row,
    ...Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, Number(row[delivery].toFixed(4))])),
    cafes: Object.fromEntries(Object.entries(row.cafes).map(([cafe, quantities]) => [cafe, Object.fromEntries(DELIVERY_KEYS.map((delivery) => [delivery, Number(quantities[delivery].toFixed(4))]))])),
    total: Number(DELIVERY_KEYS.reduce((sum, delivery) => sum + row[delivery], 0).toFixed(4)),
  })).filter(({ total }) => total > 0).sort((a, b) => a.station.localeCompare(b.station) || a.name.localeCompare(b.name));
}

export function rolledUpPrepItems(records = [], options = {}) {
  const quarterGallonProduction = Boolean(options.productionBoard)
    && records.some(({ weekStart }) => String(weekStart || "") >= PREP_BOARD_PRODUCTION_VOLUME_EFFECTIVE_WEEK);
  const salad = rolledUpItems(records, options);
  const grillMap = new Map();
  records.flatMap((record) => [
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.GRILL, options.hub, record.weekStart) ? [] : grillPrepLinesForCafe(record, { packoutOnly: options.packoutOnly })),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.DELI, options.hub, record.weekStart) ? [] : deliPrepLinesForCafe(record)),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.GLOBAL, options.hub, record.weekStart) ? [] : globalPrepLinesForCafe(record).filter((line) => !options.packoutOnly || !line.packoutPrepOnly)),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.DAILY_GLOBAL, options.hub, record.weekStart) ? [] : dailyGlobalPrepLinesForCafe(record)),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.BREAKFAST, options.hub, record.weekStart) ? [] : breakfastPrepLinesForCafe(record)),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.SOUPS, options.hub, record.weekStart) ? [] : roxanneSoupPrepLinesForCafe(record)),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.FLATBREADS, options.hub, record.weekStart) ? [] : roxanneFlatbreadPrepLinesForCafe(record)),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.FRESH_FIVE, options.hub, record.weekStart) ? [] : freshFivePrepLinesForCafe(record)),
    ...(!options.hub || options.hub === "Dawson" ? roxanneDawsonDailySaladLinesForCafe(record).flatMap((line) =>
      ROXANNE_SAME_DAY_KEYS.map((delivery) => ({ ...line, delivery, quantity: Number(line[delivery] || 0),
        cafe: record.cafe, category: "Dawson finished salad", finishedDish: line.name })).filter(({ quantity }) => quantity > 0)) : []),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.COMPOSED_SALADS, options.hub, record.weekStart) ? [] : composedSaladPrepLinesForCafe(record)),
    ...(options.hub && !cafeRoutesToHub(record.cafe, COMMISSARY_STATIONS.EVEREST_COMPOSED_SALADS, options.hub, record.weekStart) ? [] : everestComposedSaladPrepLinesForCafe(record)),
  ]).forEach((line) => {
    const mrn = String(line.mrn || "").trim();
    const identity = mrn ? `mrn:${mrn}` : `name:${String(line.name || "").trim().toLowerCase()}`;
    const key = `${line.station}|${identity}|${String(line.orderUnit || "").trim().toLowerCase()}${everestPrepPortionKey(line)}`;
    const current = grillMap.get(key) || {
      id: line.id,
      name: line.name,
      mrn: line.mrn,
      category: line.category,
      station: line.station,
      orderUnit: line.orderUnit,
      carryThroughPhases: Boolean(line.carryThroughPhases),
      pilotNativeQuantity: Boolean(line.pilotNativeQuantity),
      everestFinishedPortions: Boolean(line.everestFinishedPortions),
      packoutMode: line.packoutMode || "component",
      productionPhase: line.productionPhase || "",
      packageCoverageOrders: line.packageCoverageOrders,
      packageIncrement: line.packageIncrement,
      packageDisplayUnit: line.packageDisplayUnit,
      finishedDishes: new Set(),
      cafes: {},
      ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0])),
    };
    current.finishedDishes.add(line.finishedDish);
    current[line.delivery] = Number((Number(current[line.delivery] || 0) + line.quantity).toFixed(4));
    current.cafes[line.cafe] ||= Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0]));
    current.cafes[line.cafe][line.delivery] = Number((Number(current.cafes[line.cafe][line.delivery] || 0) + line.quantity).toFixed(4));
    grillMap.set(key, current);
  });
  const grill = [...grillMap.values()].map((row) => ({
    ...row,
    finishedDish: [...row.finishedDishes].sort().join("; "),
    finishedDishes: undefined,
    total: PREP_DELIVERY_KEYS.reduce((sum, delivery) => sum + Number(row[delivery] || 0), 0),
  }));
  const prepRows = [...salad, ...grill].filter((row) => row.total > 0);
  if (!options.consolidateAcrossStations) return prepRows.map((row) => prepDisplayQuantity(row, { quarterGallonProduction }));
  const consolidated = new Map();
  prepRows.forEach((row) => {
    const mrn = String(row.mrn || "").trim();
    const identity = mrn ? `mrn:${mrn}` : `name:${String(row.name || "").trim().toLowerCase()}`;
    const key = `${identity}|${String(row.orderUnit || "").trim().toLowerCase()}${everestPrepPortionKey(row)}`;
    const current = consolidated.get(key) || { ...row, finishedDishes: new Set(), stations: new Set(), cafes: {}, ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0])), total: 0 };
    current.finishedDishes.add(row.finishedDish || row.name);
    current.stations.add(row.station);
    PREP_DELIVERY_KEYS.forEach((delivery) => { current[delivery] = Number((current[delivery] + Number(row[delivery] || 0)).toFixed(4)); });
    Object.entries(row.cafes || {}).forEach(([cafe, values]) => {
      current.cafes[cafe] ||= Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0]));
      PREP_DELIVERY_KEYS.forEach((delivery) => { current.cafes[cafe][delivery] = Number((current.cafes[cafe][delivery] + Number(values?.[delivery] || 0)).toFixed(4)); });
    });
    current.total = Number((current.total + Number(row.total || 0)).toFixed(4));
    consolidated.set(key, current);
  });
  const displayed = [...consolidated.values()]
    .map((row) => ({ ...row, station: [...row.stations].sort().join("; "), stations: undefined, finishedDish: [...row.finishedDishes].sort().join("; "), finishedDishes: undefined }))
    .map((row) => prepDisplayQuantity(row, { quarterGallonProduction }));
  const displayConsolidated = new Map();
  displayed.forEach((row) => {
    const mrn = String(row.mrn || "").trim();
    const identity = mrn ? `mrn:${mrn}` : `name:${String(row.name || "").trim().toLowerCase()}`;
    const key = `${identity}|${String(row.orderUnit || "").trim().toLowerCase()}${everestPrepPortionKey(row)}`;
    const current = displayConsolidated.get(key) || { ...row, stations: new Set(), finishedDishes: new Set(), cafes: {}, ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0])), total: 0 };
    String(row.station || "").split(";").map((value) => value.trim()).filter(Boolean).forEach((station) => current.stations.add(station));
    String(row.finishedDish || row.name || "").split(";").map((value) => value.trim()).filter(Boolean).forEach((dish) => current.finishedDishes.add(dish));
    PREP_DELIVERY_KEYS.forEach((delivery) => { current[delivery] = Number((current[delivery] + Number(row[delivery] || 0)).toFixed(4)); });
    Object.entries(row.cafes || {}).forEach(([cafe, values]) => {
      current.cafes[cafe] ||= Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0]));
      PREP_DELIVERY_KEYS.forEach((delivery) => { current.cafes[cafe][delivery] = Number((current.cafes[cafe][delivery] + Number(values?.[delivery] || 0)).toFixed(4)); });
    });
    current.total = Number((current.total + Number(row.total || 0)).toFixed(4));
    displayConsolidated.set(key, current);
  });
  return [...displayConsolidated.values()]
    .map((row) => ({ ...row, station: [...row.stations].sort().join("; "), stations: undefined, finishedDish: [...row.finishedDishes].sort().join("; "), finishedDishes: undefined }))
    .map((row) => ({ ...row, productionType: prepProductionType(row), productionFamily: prepProductionFamily(row) }))
    .sort((a, b) => prepProductionTypeOrder(a.productionType) - prepProductionTypeOrder(b.productionType)
      || a.productionFamily.localeCompare(b.productionFamily)
      || a.name.localeCompare(b.name)
      || a.orderUnit.localeCompare(b.orderUnit));
}

const everestPrepPortionKey = (row) => row.pilotNativeQuantity ? "|balti-pilot-native" : row.everestFinishedPortions ? "|everest-portions" : "";

function prepBoardIdentity(row = {}) {
  const mrn = String(row.mrn || "").trim();
  return mrn ? `mrn:${mrn}` : `id:${String(row.id || row.name || "").trim().toLowerCase()}`;
}

function prepBoardFinishedEach(row = {}, phase = "") {
  const station = String(row.station || "");
  const unit = String(row.orderUnit || "").trim().toLowerCase();
  const name = String(row.name || "");
  const category = String(row.category || "");
  if (row.type === "finished" && /(?:Deli|Breakfast|Flatbreads|Fresh Five|Composed Salads|Everest Composed Salads|Salad Bar)/.test(station) && !/soup/i.test(category)) return true;
  if (!phase || phase === "production") return /^(?:sandwich|flatbread|finished salad|salad|item|each)$/.test(unit) && /(?:sandwich|wrap|flatbread|salad|breakfast|burrito)/i.test(`${name} ${category}`);
  if (["Deli", "Breakfast", "Flatbreads", "Fresh Five", "Composed Salads", "Everest Composed Salads"].includes(station)) return true;
  return /^(?:sandwich|flatbread|finished salad|salad|item)$/.test(unit)
    || /(?:sandwich|wrap|flatbread|composed salad|garden salad|breakfast sandwich|breakfast burrito)/i.test(`${name} ${category}`);
}

function parsePortionCups(portion = "") {
  const value = String(portion || "").trim().toLowerCase();
  const fraction = value.match(/(\d+)\s*\/\s*(\d+)/);
  const decimal = value.match(/\d+(?:\.\d+)?/);
  const amount = fraction ? Number(fraction[1]) / Number(fraction[2]) : Number(decimal?.[0] || 0);
  if (!(amount > 0)) return 0;
  if (/\b(?:cup|cups)\b/.test(value)) return amount;
  if (/\b(?:fl\s*oz|floz|fluid ounce|fluid ounces)\b/.test(value)) return amount / 8;
  if (/\b(?:ounce|ounces|oz)\b/.test(value)) return amount / 8;
  if (/\b(?:quart|quarts|qt)\b/.test(value)) return amount * 4;
  if (/\b(?:gallon|gallons|gal)\b/.test(value)) return amount * 16;
  return 0;
}

function globalRecipeCupsPerPortion(row = {}) {
  const rule = GLOBAL_COMMISSARY_PRODUCTION.rules?.[row.sourceItemId];
  const outputs = (rule?.outputs || []).map((output) => ({
    output,
    cups: Number(output.quantity || 0) * Number(VOLUME_TO_CUPS[String(output.unit || "").trim().toLowerCase()] || 0),
  })).filter(({ cups }) => cups > 0);
  const primary = outputs.filter(({ output }) => !/(?:marinade|chutney|raita|paste|garnish|seasoning|spice)/i.test(String(output.name || "")));
  const reviewed = (primary.length ? primary : outputs).sort((left, right) => right.cups - left.cups)[0]?.cups || 0;
  return reviewed || parsePortionCups(row.portion);
}

function prepBoardCupsPerUnit(row = {}) {
  if (row.station === "Grill" && String(row.mrn) === GRILL_FINISHED_VEGETABLES_MRN && row.orderUnit === "portion") return 1 / 2;
  // The approved finished portion is 1/2 cup; ingredient volume is not yield.
  if (row.cricketFinishedSlaw) return parsePortionCups(row.portion);
  const unit = String(row.orderUnit || "").trim().toLowerCase();
  if (/^6\s*(?:qt|quart)s?\s+bain$/.test(unit)) return 24;
  if (/^plate garnish$/.test(unit)) return 1 / 16;
  if (/^(?:plate|portion|serving|servings|serving\(s\)|plate portion)$/.test(unit)) return globalRecipeCupsPerPortion(row) || parsePortionCups(row.portion) || 1;
  const packagePounds = unit.match(/(\d+(?:\.\d+)?)\s*-?\s*pound\s+(?:bag|container)/);
  if (packagePounds) {
    const ouncesPerCup = prepProductionType(row) === "Vegetable Production" ? 4 : 8;
    return (Number(packagePounds[1]) * 16) / ouncesPerCup;
  }
  return prepVolumeCupsPerUnit(row, { displayOnly: true, forceProductionVolume: true });
}

// Keep Pilot allocations in their source units until a phase has grouped them.
export function baltiPilotPrepDisplayQuantity(row = {}) {
  return prepDisplayQuantity(row, { quarterGallonProduction: true, convertPilotVolume: true });
}

function standardizePrepBoardMeasurement(row = {}, phase = "") {
  const native = { orderUnit: row.orderUnit, ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, Number(row[delivery] || 0)])) };
  if (row.pilotNativeQuantity) return { ...baltiPilotPrepDisplayQuantity(row), nativeMeasurement: native };
  if (row.everestFinishedPortions) return { ...row, orderUnit: "portion", nativeMeasurement: native };
  if (phase === "packout" && row.nativeBainPackout) return { ...row, nativeMeasurement: native };
  if (prepBoardFinishedEach(row, phase)) return { ...row, orderUnit: "each", nativeMeasurement: native };
  if (row.productionVolumeRounded || row.productionPackageRounded) return row;
  if (/\b(?:bag|container|pack)\b/i.test(String(row.orderUnit || ""))) return { ...row, nativeMeasurement: native };
  const reviewedCupsPerUnit = prepBoardCupsPerUnit(row);
  const cupsPerUnit = reviewedCupsPerUnit > 0 ? reviewedCupsPerUnit : 1;
  const roundGallons = (value) => Number(value) > 0 ? Number((Math.ceil(((Number(value) * cupsPerUnit) / 4) - 1e-9) / 4).toFixed(4)) : 0;
  const roundedCafes = Object.fromEntries(Object.entries(row.cafes || {}).map(([cafe, values]) => [cafe, Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, roundGallons(values?.[delivery])]))]));
  const deliveries = Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => {
    const cafeValues = Object.values(roundedCafes);
    return [delivery, cafeValues.length ? Number(cafeValues.reduce((sum, values) => sum + Number(values?.[delivery] || 0), 0).toFixed(4)) : roundGallons(row[delivery])];
  }));
  return {
    ...row,
    cafes: roundedCafes,
    ...deliveries,
    total: Number(PREP_DELIVERY_KEYS.reduce((sum, delivery) => sum + deliveries[delivery], 0).toFixed(4)),
    orderUnit: "gallon",
    nativeMeasurement: native,
    measurementNeedsReview: !(reviewedCupsPerUnit > 0),
    productionVolumeRounded: true,
  };
}

function prepBoardOrderLinesForRecord(record, hub) {
  const stationLines = [
    ["Salad Bar", COMMISSARY_STATIONS.SALAD_BAR, orderLinesForCafe],
    ["Breakfast", COMMISSARY_STATIONS.BREAKFAST, breakfastOrderLinesForCafe],
    ["Deli", COMMISSARY_STATIONS.DELI, deliOrderLinesForCafe],
    ["Grill", COMMISSARY_STATIONS.GRILL, grillOrderLinesForCafe],
    ["Global", COMMISSARY_STATIONS.GLOBAL, globalOrderLinesForCafe],
    ["Daily Global", COMMISSARY_STATIONS.DAILY_GLOBAL, dailyGlobalOrderLinesForCafe],
    ["Soups", COMMISSARY_STATIONS.SOUPS, roxanneSoupDeliveryLinesForCafe],
    ["Flatbreads", COMMISSARY_STATIONS.FLATBREADS, roxanneFlatbreadOrderLines],
    ["Fresh Five", COMMISSARY_STATIONS.FRESH_FIVE, roxanneFreshFiveDeliveryLinesForCafe],
    ["Salad Bar", COMMISSARY_STATIONS.COMPOSED_SALADS, composedSaladOrderLinesForCafe],
  ];
  const dawsonSalads = !hub || hub === "Dawson" ? roxanneDawsonDailySaladLinesForCafe(record)
    .map((line) => ({ ...line, cafe: record.cafe, roxanneSameDayFinished: true })) : [];
  return [...dawsonSalads, ...stationLines.flatMap(([station, stationKey, lineBuilder]) => {
    if (hub && !cafeRoutesToHub(record.cafe, stationKey, hub, record.weekStart)) return [];
    return lineBuilder(record)
      .filter((line) => station !== "Global" || (!isUnitLevelGlobalAlaCarteItem(line) && !BALTI_PILOT_PREP[line.id]))
      .map((line) => ({ ...line, station: line.station || station, cafe: record.cafe,
        cricketFinishedSlaw: stationKey === COMMISSARY_STATIONS.GLOBAL && usesCricketFinishedSlaw(record) && line.id === CRICKET_FINISHED_SLAW_ID,
        everestSameDay: stationKey === COMMISSARY_STATIONS.DAILY_GLOBAL && usesEverestSameDayDelivery(record.cafe, record.weekStart),
        freshFiveFinished: stationKey === COMMISSARY_STATIONS.FRESH_FIVE
          && (freshFiveProgramForCafe(record.cafe, record.weekStart)?.prepHub === "Sonic" || usesRoxanneSameDayDelivery(record.cafe, record.weekStart)),
      }));
  })];
}

const PREP_BOARD_NUISANCE = /\b(?:pan (?:grilling|coating) spray|grill(?:ing)? spray)\b/i;

export function buildTabbedPrepBoard(records = [], options = {}) {
  const production = rolledUpPrepItems(records, { hub: options.hub, consolidateAcrossStations: true, productionBoard: true }).filter((row) => !PREP_BOARD_NUISANCE.test(String(row.name || ""))).map((row) => {
    const productionKey = `${prepBoardIdentity(row)}|${String(row.orderUnit || "").toLowerCase()}${everestPrepPortionKey(row)}`;
    return standardizePrepBoardMeasurement({
      ...row,
      id: prepBoardCompletionId("production", productionKey),
      productionKey,
      phase: "production",
      uses: String(row.finishedDish || "").split(";").map((value) => value.trim()).filter(Boolean),
    }, "production");
  });
  const productionIdByKey = new Map(production.map((row) => [row.productionKey, row.id]));
  const productionRowById = new Map(production.map((row) => [row.id, row]));
  const dependencyIdsByDish = new Map();
  rolledUpPrepItems(records, { hub: options.hub, productionBoard: true }).forEach((row) => {
    const productionId = productionIdByKey.get(`${prepBoardIdentity(row)}|${String(row.orderUnit || "").toLowerCase()}${everestPrepPortionKey(row)}`);
    if (!productionId) return;
    String(row.finishedDish || row.name || "").split(";").map((value) => value.trim()).filter(Boolean).forEach((dish) => {
      const key = `${row.station}|${dish}`;
      if (!dependencyIdsByDish.has(key)) dependencyIdsByDish.set(key, new Set());
      dependencyIdsByDish.get(key).add(productionId);
    });
  });

  const assemblyMap = new Map();
  const packoutMap = new Map();
  records.flatMap((record) => prepBoardOrderLinesForRecord(record, options.hub)).filter((line) => line.station !== "Grill" || isGrillFinishedVegetables(line)).forEach((line) => {
    const identity = prepBoardIdentity(line);
    const assemblyKey = `${line.station}|${identity}|${String(line.orderUnit || "").toLowerCase()}${line.everestSameDay ? "|everest" : ""}`;
    const dependencyIds = [...(dependencyIdsByDish.get(`${line.station}|${line.name}`) || [])];
    // Finished composed orders need Assembly; an allocation of already-prepared
    // food is only a Production/Pack Out task. Preserve explicit finished salad
    // and Fresh Five programs, even where production is a single recipe summary.
    const hasDistinctRecipeInput = dependencyIds.some((id) => prepBoardIdentity(productionRowById.get(id) || {}) !== identity);
    const isComposed = (line.station === "Grill" && isGrillFinishedVegetables(line)) || dependencyIds.length >= 2
      || line.freshFiveFinished || line.roxanneSameDayFinished
      || (hasDistinctRecipeInput && (line.station === "Deli" || line.station === "Flatbreads" || (line.everestSameDay && line.proteinType)));
    if (isComposed) {
      const assembly = assemblyMap.get(assemblyKey) || {
        id: prepBoardCompletionId("assembly", assemblyKey),
        phase: "assembly",
        name: line.name,
        mrn: line.mrn,
        station: line.station,
        orderUnit: line.orderUnit,
        portion: line.portion,
        category: line.category,
        sourceItemId: line.optionId || line.id,
        ...(line.cricketFinishedSlaw ? { cricketFinishedSlaw: true } : {}),
        everestFinishedPortions: Boolean(line.everestSameDay),
        includesRecipeSauce: Boolean(line.everestSameDay && line.proteinType),
        cafes: {},
        dependencyIds,
        ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0])),
      };
      PREP_DELIVERY_KEYS.forEach((delivery) => {
        const quantity = Number(line[delivery] || 0);
        assembly[delivery] = Number((assembly[delivery] + quantity).toFixed(4));
        assembly.cafes[line.cafe] ||= Object.fromEntries(PREP_DELIVERY_KEYS.map((key) => [key, 0]));
        assembly.cafes[line.cafe][delivery] = Number((assembly.cafes[line.cafe][delivery] + quantity).toFixed(4));
      });
      assemblyMap.set(assemblyKey, assembly);
    }

    const packoutKey = `${line.cafe}|${assemblyKey}`;
    const packout = packoutMap.get(packoutKey) || {
      id: prepBoardCompletionId("packout", packoutKey),
      phase: "packout",
      name: line.name,
      mrn: line.mrn,
      cafe: line.cafe,
      station: line.station,
      orderUnit: line.orderUnit,
      portion: line.portion,
      category: line.category,
      sourceItemId: line.optionId || line.id,
      ...(line.cricketFinishedSlaw ? { cricketFinishedSlaw: true } : {}),
      everestFinishedPortions: Boolean(line.everestSameDay),
      includesRecipeSauce: Boolean(line.everestSameDay && line.proteinType),
      assemblyKey,
      directProductionDependencyIds: dependencyIds,
      serviceDayBreakdown: line.serviceDayBreakdown || {},
      ...(line.nativeBainPackout ? { nativeBainPackout: true } : {}),
      ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0])),
    };
    PREP_DELIVERY_KEYS.forEach((delivery) => { packout[delivery] = Number((packout[delivery] + Number(line[delivery] || 0)).toFixed(4)); });
    packoutMap.set(packoutKey, packout);
  });

  rolledUpPrepItems(records, { hub: options.hub, productionBoard: true, packoutOnly: true }).filter((row) => row.station === "Grill").forEach((row) => {
    const identity = prepBoardIdentity(row);
    const productionId = productionIdByKey.get(`${identity}|${String(row.orderUnit || "").toLowerCase()}`);
    Object.entries(row.cafes || {}).forEach(([cafe, values]) => {
      const packoutKey = `${cafe}|Grill|${identity}|${String(row.orderUnit || "").toLowerCase()}`;
      const packout = packoutMap.get(packoutKey) || {
        id: prepBoardCompletionId("packout", packoutKey),
        phase: "packout",
        name: row.name,
        mrn: row.mrn,
        cafe,
        station: "Grill",
        orderUnit: row.orderUnit,
        uses: String(row.finishedDish || "").split(";").map((value) => value.trim()).filter(Boolean),
        dependencyIds: productionId ? [productionId] : [],
        ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0])),
      };
      PREP_DELIVERY_KEYS.forEach((delivery) => { packout[delivery] = Number((packout[delivery] + Number(values?.[delivery] || 0)).toFixed(4)); });
      packoutMap.set(packoutKey, packout);
    });
  });

  // Carry-through means the production allocation can ship, not that it
  // requires a second Assembly task. Keep packout grouping and completion
  // identifiers unchanged, and link shipped mise directly to Production.
  const carryThroughRows = rolledUpPrepItems(records, { hub: options.hub, productionBoard: true }).filter((row) => row.carryThroughPhases);
  // Filter from each source before grouping so a different dish/cafe can still
  // ship the same ingredient, with volume rounded from its remaining allocation.
  const shipmentKey = (row) => JSON.stringify([row.station, prepBoardIdentity(row), row.nativeOrderUnit || row.orderUnit, Boolean(row.pilotNativeQuantity)]);
  const globalShipmentRows = new Map((!options.hub || options.hub === "Cricket")
    ? rolledUpPrepItems(records, { hub: options.hub, productionBoard: true, packoutOnly: true })
      .filter((row) => row.station === "Global" && row.carryThroughPhases).map((row) => [shipmentKey(row), row])
    : carryThroughRows.filter((row) => row.station === "Global").map((row) => [shipmentKey(row), row]));
  carryThroughRows.forEach((row) => {
    const identity = prepBoardIdentity(row);
    const unit = String(row.orderUnit || "").toLowerCase();
    const productionId = productionIdByKey.get(`${identity}|${unit}${everestPrepPortionKey(row)}`);
    const assemblyKey = `${row.station}|phase-component|${identity}|${unit}${row.pilotNativeQuantity ? "|balti-pilot-native" : ""}`;
    Object.entries(row.cafes || {}).forEach(([cafe, values]) => {
      const shipmentValues = row.station === "Global" ? globalShipmentRows.get(shipmentKey(row))?.cafes?.[cafe] : values;
      if (shipmentValues && !(row.station === "Deli" && row.packoutMode === "finished-item-only")) {
        const packoutKey = `${cafe}|phase-component|${assemblyKey}`;
        const packout = packoutMap.get(packoutKey) || {
          id: prepBoardCompletionId("packout", packoutKey),
          phase: "packout",
          name: row.name,
          mrn: row.mrn,
          cafe,
          station: row.station,
          orderUnit: row.orderUnit,
          category: row.category,
          productionPhase: row.productionPhase,
          pilotNativeQuantity: row.pilotNativeQuantity,
          packageCoverageOrders: row.packageCoverageOrders,
          packageIncrement: row.packageIncrement,
          packageDisplayUnit: row.packageDisplayUnit,
          directProductionDependencyIds: productionId ? [productionId] : [],
          ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, 0])),
        };
        PREP_DELIVERY_KEYS.forEach((delivery) => { packout[delivery] = Number((packout[delivery] + Number(shipmentValues?.[delivery] || 0)).toFixed(4)); });
        packoutMap.set(packoutKey, packout);
      }
    });
  });

  const stationIndex = (station) => {
    const index = COMMISSARY_STATION_ORDER.indexOf(station);
    return index < 0 ? COMMISSARY_STATION_ORDER.length : index;
  };
  const withTotal = (row) => ({ ...row, total: Number(PREP_DELIVERY_KEYS.reduce((sum, delivery) => sum + Number(row[delivery] || 0), 0).toFixed(4)) });
  return {
    production: production.map(withTotal),
    assembly: [...assemblyMap.values()].map(withTotal).filter(({ total }) => total > 0).map((row) => standardizePrepBoardMeasurement(row, "assembly")).filter(({ total }) => total > 0).sort((a, b) => stationIndex(a.station) - stationIndex(b.station) || a.name.localeCompare(b.name)),
    packout: [...[...packoutMap.values()].map((row) => {
      const assembly = assemblyMap.get(row.assemblyKey);
      return { ...row, dependencyIds: assembly ? [assembly.id] : row.directProductionDependencyIds || row.dependencyIds || [], assemblyKey: undefined, directProductionDependencyIds: undefined };
    }).map(withTotal).filter(({ total }) => total > 0).map((row) => standardizePrepBoardMeasurement(row, "packout")).filter(({ total }) => total > 0),
      ...records.map((record) => globalWeekOptOutLine(record, options.hub)).filter(Boolean),
    ].sort((a, b) => a.cafe.localeCompare(b.cafe) || stationIndex(a.station) - stationIndex(b.station) || a.name.localeCompare(b.name)),
  };
}

const SAUCE_NAME = /(?:sauce|aioli|dressing|relish|chutney|salsa|pico de gallo|mayo|mayonnaise|vinaigrette|pesto|dip|glaze|marinade|hummus|tapenade|gravy|curry|masala|rub|seasoning|spice mix|brine|broth|stock)/i;
const MEAT_PRODUCTION_NAME = /\b(beef|brisket|chicken|turkey|ham|bacon|pork|salami|pepperoni|mortadella|prosciutto|tuna|shrimp|prawn|crab|lobster|salmon|cod|steelhead|fish|seafood|sausage|kielbasa|lamb|egg)\b/i;
const STOCKING_CATEGORY = /^(?:leafy greens|cheeses|crunchy toppers)$/i;
const STOCKING_NAME = /\b(cheese|feta|cheddar|mozzarella|provolone|parmesan|brie|lettuce|arugula|spinach|spring mix|kale|cranberr|raisin|dried fruit|nuts?|walnuts?|almonds?|seeds?|pepitas|croutons?|chips?|crackers?|bread|bun|roll|bagel|croissant|tortilla|wrap|olives?|pickles?)\b|\b(canned|pouch|pre[- ]?sliced|pre[- ]?shredded|ready[- ]?to[- ]?serve)\b/i;
const VEGETABLE_NAME = /\b(tomato(?:es)?|cucumbers?|onions?|peppers?|carrots?|celery|broccoli|cauliflower|cabbage|potato(?:es)?|squash|zucchini|mushrooms?|corn|beans?|peas?|avocado|artichokes?|scallions?|cilantro|parsley|basil|sage|herbs?|eggplant|asparagus|fennel|apples?|pears?|papaya|slaw|vegetables?)\b/i;
export const PRODUCTION_SECTION_ORDER = Object.freeze(["Vegetable Production", "Sauces", "Meat Production", "Stocking"]);
const VOLUME_TO_CUPS = Object.freeze({
  "fluid ounce": 1 / 8,
  "fluid ounces": 1 / 8,
  "fl oz": 1 / 8,
  floz: 1 / 8,
  cup: 1,
  cups: 1,
  pint: 2,
  pints: 2,
  quart: 4,
  quarts: 4,
  gallon: 16,
  gallons: 16,
  milliliter: 0.00422675,
  milliliters: 0.00422675,
  ml: 0.00422675,
  liter: 4.22675,
  liters: 4.22675,
  l: 4.22675,
  tbsp: 1 / 16,
  tablespoon: 1 / 16,
  tablespoons: 1 / 16,
  tsp: 1 / 48,
  teaspoon: 1 / 48,
  teaspoons: 1 / 48,
});

export const PREP_BOARD_PRODUCTION_VOLUME_EFFECTIVE_WEEK = "2026-11-30";
const HALF_GALLON_CUPS = 8;
const QUARTER_GALLON_CUPS = 4;
const DELI_PROTEIN_NAME = /\b(?:beef|brisket|chicken|turkey|ham|bacon|pork|salami|pepperoni|mortadella|prosciutto|tuna|shrimp|prawn|crab|lobster|salmon|cod|steelhead|fish|seafood)\b/i;
const GRILL_PREP_OUNCE_TO_VOLUME = Object.freeze({
  "78123.7": 4, // Pickled habanero peppers
  "62183.1": 4, // Grilled poblano peppers
  "77960.2": 4, // Pickled red onions
  "11315": 7, // Pico de gallo (approved existing density)
  "81315": 4, // Pickled jalapenos
  "19294.11": 4, // Roasted jalapeno peppers
  "76326": 4, // Sauteed mushrooms
  "1247": 4, // Carrots
  "53124": 4, // Sliced English cucumbers
  "4123": 4, // Portobello mushrooms
  "4253": 4, // Red onion rings
  "8065": 4, // Red bell peppers
  "77960.1": 4, // Pickled onions
  "55272": 4, // Yellow squash
  "7462": 4, // Zucchini
});

const roundUpHalfGallonCups = (cups) => Number(cups) > 0
  ? Math.ceil((Number(cups) / HALF_GALLON_CUPS) - 1e-9) * HALF_GALLON_CUPS
  : 0;
const roundUpQuarterGallonCups = (cups) => Number(cups) > 0
  ? Math.ceil((Number(cups) / QUARTER_GALLON_CUPS) - 1e-9) * QUARTER_GALLON_CUPS
  : 0;

function productionBoardFallbackCupsPerUnit(row = {}) {
  const unit = String(row.orderUnit || row.unit || "").trim().toLowerCase();
  const station = String(row.station || "");
  const name = String(row.name || "");
  const category = String(row.category || "");
  const productionType = prepProductionType(row);
  const saladBar = station.split(";").some((value) => value.trim() === "Salad Bar");
  const meat = MEAT_PRODUCTION_NAME.test(name);
  const finishedOrPackaged = /\b(?:finished|composed item|stocking)\b/i.test(category)
    || /^(?:sandwich|salad|bain|bag|package|tray|pan)$/i.test(unit);
  if (finishedOrPackaged || (meat && !saladBar)) return 0;
  if (!["Vegetable Production", "Sauces"].includes(productionType) && !(saladBar && meat)) return 0;
  const ouncesPerCup = productionType === "Vegetable Production" ? 4 : 8;
  if (["ounce", "ounces", "oz"].includes(unit)) return 1 / ouncesPerCup;
  if (["pound", "pounds", "lb", "lbs"].includes(unit)) return 16 / ouncesPerCup;
  if (["gram", "grams", "g"].includes(unit)) return 1 / (28.349523125 * ouncesPerCup);
  if (["kilogram", "kilograms", "kg"].includes(unit)) return 1000 / (28.349523125 * ouncesPerCup);
  if (["each", "ea", "slice", "slices", "leaf", "leaves", "scoop"].includes(unit)) return 1 / 4;
  return 0;
}

export function prepVolumeCupsPerUnit(row = {}, { displayOnly = false, forceProductionVolume = false } = {}) {
  const unit = String(row.orderUnit || row.unit || "").trim().toLowerCase();
  const name = String(row.name || "");
  const grillCountPerQuart = row.station !== "Grill" ? 0
    : /tomato/i.test(String(row.name || "")) && /slic/i.test(String(row.name || "")) && ["slice", "slices"].includes(unit) ? 26
      : (String(row.mrn || "") === "166043" || /red onion/i.test(String(row.name || ""))) && ["slice", "slices"].includes(unit) ? 32
        : /iceberg/i.test(String(row.name || "")) && ["each", "leaf", "leaves"].includes(unit) ? 10
          : /pickle/i.test(String(row.name || "")) && ["each", "slice", "slices"].includes(unit) ? 75
            : 0;
  if (grillCountPerQuart) return 4 / grillCountPerQuart;
  if (/avocado.*mash|mash.*avocado/i.test(`${name} ${row.finishedDish || ""}`) && /(?:#\s*16|no\.?\s*16).*scoop|scoop.*(?:#\s*16|no\.?\s*16)/i.test(unit)) return 1 / 4;
  if (displayOnly && row.station === "Grill" && String(row.mrn || "") === "179508" && /(?:#\s*16|no\.?\s*16).*scoop|scoop.*(?:#\s*16|no\.?\s*16)/i.test(unit)) return 1 / 4;
  if (VOLUME_TO_CUPS[unit]) return VOLUME_TO_CUPS[unit];
  const grillPrepOuncesPerCup = displayOnly && row.station === "Grill"
    ? GRILL_PREP_OUNCE_TO_VOLUME[String(row.mrn || "")]
    : 0;
  if (grillPrepOuncesPerCup && ["ounce", "ounces", "oz"].includes(unit)) return 1 / grillPrepOuncesPerCup;
  const globalPrepCups = displayOnly ? globalPrepCupsPerUnit(row) : 0;
  if (globalPrepCups) return globalPrepCups;
  if (forceProductionVolume) {
    const productionCups = productionBoardFallbackCupsPerUnit(row);
    if (productionCups) return productionCups;
  }
  if (!SAUCE_NAME.test(name)) return 0;
  const ouncesPerCup = /pico de gallo/i.test(name) ? 7 : 8;
  if (["ounce", "ounces", "oz"].includes(unit)) return 1 / ouncesPerCup;
  if (["pound", "pounds", "lb", "lbs"].includes(unit)) return 16 / ouncesPerCup;
  if (["gram", "grams", "g"].includes(unit)) return 1 / (28.349523125 * ouncesPerCup);
  if (["kilogram", "kilograms", "kg"].includes(unit)) return 1000 / (28.349523125 * ouncesPerCup);
  return 0;
}

export function roundedProductionEquivalentQuantity(line = {}, component = null, station = "", weekStart = "") {
  const quantityPerPortion = Number(component?.quantity ?? 1);
  const quarterGallonProduction = String(weekStart || line.weekStart || "") >= PREP_BOARD_PRODUCTION_VOLUME_EFFECTIVE_WEEK;
  const cupsPerUnit = prepVolumeCupsPerUnit({
    station,
    name: component?.name || line.name,
    finishedDish: line.name,
    mrn: component?.mrn || line.mrn,
    orderUnit: component?.unit || line.orderUnit,
    category: component?.category || component?.type || line.category,
  }, { displayOnly: quarterGallonProduction, forceProductionVolume: quarterGallonProduction });
  if (!cupsPerUnit || quantityPerPortion <= 0) return Number(line.total || 0);
  return Number(PREP_DELIVERY_KEYS.reduce((sum, delivery) => {
    const portions = Number(line[delivery] || 0);
    if (portions <= 0) return sum;
    const rawCups = portions * quantityPerPortion * cupsPerUnit;
    const roundedCups = quarterGallonProduction ? roundUpQuarterGallonCups(rawCups) : roundUpHalfGallonCups(rawCups);
    return sum + (portions * (roundedCups / rawCups));
  }, 0).toFixed(4));
}

export function prepProductionType(row = {}) {
  const name = String(row.name || "");
  const category = String(row.category || "");
  if (SAUCE_NAME.test(name)) return "Sauces";
  if (MEAT_PRODUCTION_NAME.test(name)) return "Meat Production";
  if (STOCKING_CATEGORY.test(category) || STOCKING_NAME.test(name)) return "Stocking";
  if (VEGETABLE_NAME.test(name)) return "Vegetable Production";
  return "Stocking";
}

export function prepProductionFamily(row = {}) {
  const name = String(row.name || "").toLowerCase();
  const families = ["tomato", "cucumber", "onion", "pepper", "carrot", "celery", "broccoli", "cauliflower", "cabbage", "lettuce", "kale", "spinach", "arugula", "potato", "squash", "zucchini", "mushroom", "corn", "bean", "pea", "avocado"];
  return families.find((family) => new RegExp(`\\b${family}`).test(name)) || name.replace(/[^a-z0-9]+/g, " ").trim();
}

function prepProductionTypeOrder(type) {
  const index = PRODUCTION_SECTION_ORDER.indexOf(type);
  return index < 0 ? PRODUCTION_SECTION_ORDER.length : index;
}

export function prepDisplayQuantity(row = {}, { quarterGallonProduction = false, convertPilotVolume = false } = {}) {
  if ((row.pilotNativeQuantity && !convertPilotVolume) || row.productionVolumeRounded || row.productionPackageRounded) return row;
  const unit = String(row.orderUnit || "").trim().toLowerCase();
  const nativeQuantities = {
    orderUnit: row.orderUnit,
    total: Number(row.total || 0),
    ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, Number(row[delivery] || 0)])),
    cafes: Object.fromEntries(Object.entries(row.cafes || {}).map(([cafe, values]) => [cafe, Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, Number(values?.[delivery] || 0)]))])),
  };
  if (Number(row.packageCoverageOrders) > 0 && Number(row.packageIncrement) > 0) {
    const packages = (value) => Number(value) > 0
      ? Number((Math.ceil((Number(value) / Number(row.packageCoverageOrders)) - 1e-9) * Number(row.packageIncrement)).toFixed(4))
      : 0;
    const roundedCafes = Object.fromEntries(Object.entries(row.cafes || {}).map(([cafe, values]) => [cafe, Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, packages(values?.[delivery])]))]));
    const deliveries = Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, Object.values(roundedCafes).length
      ? Object.values(roundedCafes).reduce((sum, values) => sum + Number(values?.[delivery] || 0), 0)
      : packages(row[delivery])]));
    return { ...row, cafes: roundedCafes, ...deliveries, total: PREP_DELIVERY_KEYS.reduce((sum, delivery) => sum + deliveries[delivery], 0), orderUnit: row.packageDisplayUnit || "pack", nativeOrderUnit: row.orderUnit, nativeQuantities, productionPackageRounded: true };
  }
  if (row.station === "Salad Bar" && ["63167.8", "167505"].includes(String(row.mrn || ""))) {
    const pounds = (value) => Number(value) > 0 ? Math.ceil(Number(value) * 3 - 1e-9) : 0;
    const roundedCafes = Object.fromEntries(Object.entries(row.cafes || {}).map(([cafe, values]) => [cafe, Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, pounds(values?.[delivery])]))]));
    const deliveries = Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, Object.values(roundedCafes).length
      ? Object.values(roundedCafes).reduce((sum, values) => sum + Number(values?.[delivery] || 0), 0)
      : pounds(row[delivery])]));
    return { ...row, cafes: roundedCafes, ...deliveries, total: PREP_DELIVERY_KEYS.reduce((sum, delivery) => sum + deliveries[delivery], 0), orderUnit: "pound", nativeOrderUnit: row.orderUnit, nativeQuantities, productionPackageRounded: true };
  }
  const packageRule = globalPrepPackageRule(row);
  if (packageRule) {
    const unitsPerPackage = ["ounce", "ounces", "oz"].includes(unit)
      ? packageRule.poundsPerPackage * 16
      : packageRule.poundsPerPackage;
    const packages = (value) => Number(value) > 0 ? Math.ceil((Number(value) / unitsPerPackage) - 1e-9) : 0;
    const roundedCafes = Object.fromEntries(Object.entries(row.cafes || {}).map(([cafe, values]) => [cafe, Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, packages(values?.[delivery])]))]));
    const deliveryPackages = Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => {
      const cafeEntries = Object.values(roundedCafes);
      return [delivery, cafeEntries.length ? cafeEntries.reduce((sum, values) => sum + Number(values?.[delivery] || 0), 0) : packages(row[delivery])];
    }));
    return {
      ...row,
      cafes: roundedCafes,
      ...deliveryPackages,
      total: PREP_DELIVERY_KEYS.reduce((sum, delivery) => sum + deliveryPackages[delivery], 0),
      orderUnit: packageRule.displayUnit,
      packageTrueCostEach: packageRule.trueCostEach,
      nativeOrderUnit: row.orderUnit,
      nativeQuantities,
      productionPackageRounded: true,
    };
  }
  const cupsPerUnit = row.pilotNativeQuantity && unit === "portion"
    ? BALTI_PILOT_PREP_PORTION_CUPS[String(row.mrn || "")] || 0
    : prepVolumeCupsPerUnit(row, { displayOnly: true, forceProductionVolume: quarterGallonProduction });
  if (cupsPerUnit) {
    const roundCups = quarterGallonProduction ? roundUpQuarterGallonCups : roundUpHalfGallonCups;
    const cafeEntries = Object.entries(row.cafes || {});
    const roundedCafes = Object.fromEntries(cafeEntries.map(([cafe, values]) => [cafe, Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [
      delivery,
      Number((roundCups(Number(values?.[delivery] || 0) * cupsPerUnit) / 16).toFixed(4)),
    ]))]));
    const deliveryGallons = Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => {
      const cafeTotal = Object.values(roundedCafes).reduce((sum, values) => sum + Number(values?.[delivery] || 0), 0);
      const gallons = cafeEntries.length
        ? cafeTotal
        : roundCups(Number(row[delivery] || 0) * cupsPerUnit) / 16;
      return [delivery, Number(gallons.toFixed(4))];
    }));
    return {
      ...row,
      cafes: roundedCafes,
      ...deliveryGallons,
      total: Number(PREP_DELIVERY_KEYS.reduce((sum, delivery) => sum + deliveryGallons[delivery], 0).toFixed(4)),
      orderUnit: "gallon",
      nativeOrderUnit: row.orderUnit,
      nativeQuantities,
      productionVolumeRounded: true,
    };
  }
  if (["kilogram", "kilograms", "kg"].includes(unit)) {
    const convert = (value) => Number((Number(value || 0) * 2.2046226218).toFixed(4));
    return {
      ...row,
      cafes: Object.fromEntries(Object.entries(row.cafes || {}).map(([cafe, values]) => [cafe, Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, convert(values?.[delivery])]))])),
      ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, convert(row[delivery])])),
      total: convert(row.total),
      orderUnit: "pound",
      nativeOrderUnit: row.orderUnit,
      nativeQuantities,
    };
  }
  if (row.station === "Deli" && ["ounce", "ounces", "oz"].includes(unit) && DELI_PROTEIN_NAME.test(String(row.name || ""))) {
    const convert = (value) => Number((Number(value || 0) / 16).toFixed(4));
    return {
      ...row,
      cafes: Object.fromEntries(Object.entries(row.cafes || {}).map(([cafe, values]) => [cafe, Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, convert(values?.[delivery])]))])),
      ...Object.fromEntries(PREP_DELIVERY_KEYS.map((delivery) => [delivery, convert(row[delivery])])),
      total: convert(row.total),
      orderUnit: "pound",
      nativeOrderUnit: row.orderUnit,
      nativeQuantities,
    };
  }
  return row;
}

export function buildPackoutPacketRecord({ weekStart, records = [], packet = null, metadataVersion = 0, now = new Date() }) {
  const createdAt = now.toISOString();
  const representedCafes = new Set((packet?.pages || []).map(({ cafe }) => cafe).filter(Boolean));
  const scopedRecords = representedCafes.size ? records.filter(({ cafe }) => representedCafes.has(cafe)) : records;
  const orderRecordIds = scopedRecords.map((record) => record["Record ID"]).filter(Boolean).sort();
  return {
    "Record ID": `commissaryOrder|packoutPacket|${weekStart}`,
    "Record Type": "Commissary Packout Packet",
    Status: "Generated",
    "Visible In Dashboard": false,
    version: COMMISSARY_PACKOUT_PACKET_VERSION,
    weekStart,
    metadataVersion: Number(metadataVersion || 0),
    orderRecordIds,
    cafeCount: representedCafes.size || new Set(scopedRecords.map(({ cafe }) => cafe)).size,
    generatedAt: createdAt,
  };
}
