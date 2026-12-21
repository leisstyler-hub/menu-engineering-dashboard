import React, { useEffect, useMemo, useRef, useState } from "react";
import { isWeekLocked } from "../commissary-ordering/commissaryModel.js";
import { buildRoxanneDawsonProjection, roxanneDawsonAvailabilityId, ROXANNE_DAWSON_EFFECTIVE_WEEK } from "../commissary-ordering/roxanneDawsonProjection.js";
import * as XLSX from "xlsx";
import { ArrowLeft, AlertTriangle, CalendarDays, CheckCircle2, ChevronDown, ChevronUp, Clipboard, FileText, Printer, Save, Send, Upload, X } from "lucide-react";

import { loadMenuWorksItemsFromApi } from "../../data/menuWorksClient.js";
import { NEIGHBORHOOD_ROTATIONS_STORAGE_KEY, SMARTSHEET_COLUMNS, SMARTSHEET_DATABASE_STORAGE_KEY, SMARTSHEET_RECORD_TYPES, SMARTSHEET_SELECTION_TYPES, STATION_SMARTSHEET_LABELS } from "../../integrations/smartsheet/contract.js";
import { loadRecordsFromBackbone, syncRecordsToBackbone } from "../../integrations/storage/backboneClient.js";
import { APP_VERSION_STAMP } from "../../shared/appConfig.js";
import { money, pct, titleCase } from "../../shared/formatting.js";
import { readLocalStorageJson, writeLocalStorageJson } from "../../shared/safeStorage.js";
import CompassOneLogo from "../../shared/ui/CompassOneLogo.jsx";
import PlatformSettings from "../../shared/ui/PlatformSettings.jsx";
import VersionStamp from "../../shared/ui/VersionStamp.jsx";
import { calculateReferencePlateRanges, extensionFoodCost, foodCostReferenceMenus, foodCostReferenceRow, foodCostReferenceRows, foodCostReferenceStations, isFoodCostPlatePilot, isFoodCostReferenceMenu, REFERENCE_CALCULATION_PROFILES, referenceIdForLoadedSelection, referencePickerModel } from "./foodCostPlatePilot.js";

const DISTRICTS = {
  South: ["Doppler", "Day 1", "Nitro", "Re:Invent"],
  North: ["Dawson", "Nessie", "Cricket", "Moby", "Commissary", "Atlas"],
  East: ["Astra", "Bingo", "Sonic", "Blueshift", "Eclipse", "Grace"],
  LAX: ["LAX22", "LAX35", "LAX75", "LAX78", "SNA3"]
};

const CAFE_STATION_CONFIG = {
  Nitro: ["global", "carvery", "grill", "pizza"],
  Doppler: ["global", "salad", "grill", "pizza", "deli"],
  "Day 1": ["global", "noodles", "grill", "salad", "fishMarket", "deli"],
  "Re:Invent": ["fishMarket", "global", "deli", "grill"],
  Dawson: ["global", "carvery", "grill", "salad", "freshFive"],
  Nessie: ["wok", "global", "grill", "deli", "salad", "freshFive"],
  Cricket: ["global", "grill", "deli", "pizza", "freshFive"],
  Moby: ["global", "pizza", "salad", "deli", "freshFive"],
  Commissary: ["deli", "salad", "pizza", "freshFive", "soup"],
  Atlas: ["grill", "freshFive"],
  LAX22: ["global", "grill", "salad", "freshFive"],
  LAX35: ["global", "grill", "salad", "freshFive"],
  LAX75: ["global", "grill", "salad", "freshFive"],
  LAX78: ["global", "grill", "salad", "freshFive"],
  SNA3: ["global", "grill", "salad", "freshFive"],
  Astra: ["global", "grill", "freshFive"],
  Bingo: ["global", "fishMarket", "grill", "grillFreshFive", "salad", "saladFreshFive"],
  Sonic: ["global", "grill", "freshFive", "salad", "deli"],
  Blueshift: ["global", "lotusWp", "grill", "salad", "deli", "fishMarket", "freshFive", "commissaryEverest"],
  Eclipse: ["global", "stationTakeover", "freshFive"],
  Grace: ["streetBeets", "global", "grill", "freshFive", "salad"]
};

const MENU_CONFLICT_GROUPS = {
  South: [
    {
      label: "South neighborhood rotation",
      cafes: ["Nitro", "Day 1", "Doppler"],
      note: "Nitro/Frontier, Day 1, and Doppler cannot run the same Global Menu. Re:Invent is an exception."
    }
  ],
  East: [
    {
      label: "East 108th tower rotation",
      cafes: ["Bingo", "Grace", "Sonic"],
      note: "Bingo (SEA94), Grace (SEA104), and Sonic (SEA112) cannot run the same Global Menu. Other East cafes may reuse it."
    }
  ]
};

const DUPLICATE_MENU_EXCEPTIONS = { East: ["AMZ: Balti"] };
const DUPLICATE_MENU_ALLOWED_DISTRICTS = new Set(["North"]);

function isDuplicateMenuAllowed(district, menu) {
  return DUPLICATE_MENU_ALLOWED_DISTRICTS.has(district)
    || (Boolean(menu) && (DUPLICATE_MENU_EXCEPTIONS[district] || []).includes(menu));
}

const STATION_LABELS = {
  global: "Global Station",
  noodles: "Noodle Station",
  wok: "Wok Station",
  grill: "Grill Station",
  salad: "Salad LTOs",
  pizza: "Pizza / Flatbread LTOs",
  deli: "Deli LTOs",
  fishMarket: "Fish Market LTO",
  carvery: "Carvery Station",
  freshFive: "Fresh $5",
  grillFreshFive: "Grill Fresh $5",
  saladFreshFive: "Salad Fresh $5",
  soup: "Soup LTOs",
  streetBeets: "Street Beets",
  commissaryEverest: "Everest Commissary",
  lotusWp: "Lotus W&P",
  stationTakeover: "Station Takeover",
  mobyPopUp: "Moby Pop-Up"
};

const REFERENCE_MENU_BY_STATION = {
  salad: "AMZ: Cafe Express Curated Salads",
  pizza: "AMZ: Pizzas & Flatbreads",
  deli: "AMZ: Cafe Express Curated Sandwiches",
  fishMarket: "AMZ: Fish Market",
  freshFive: "AMZ: Fresh Five",
  grillFreshFive: "AMZ: Fresh Five",
  saladFreshFive: "AMZ: Fresh Five",
  soup: "AMZ: Cafe Express Soup",
};

const DAWSON_MOBY_POP_UP_RETIRED = true;
const MOBY_POP_UP_DAYS = ["Tuesday", "Wednesday", "Thursday"];
const CRICKET_DELI_MIN_SELECTIONS = 3;
const NESSIE_GLOBAL_PLATE_COST_PILOT_WEEK = "2026-08-17";
const ONE_SIDE_PLATE_MENUS = new Set([
  "AMZ: Piccola Italia",
  "AMZ: Lemongrass + Lime",
  "AMZ: Chiang Mai",
]);

const formatDateKey = (date) => date.toISOString().slice(0, 10);
const addDays = (date, days) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};
const getMonday = (date = new Date()) => {
  const next = new Date(date);
  const day = next.getDay();
  const diff = next.getDate() - day + (day === 0 ? -6 : 1);
  next.setDate(diff);
  next.setHours(0, 0, 0, 0);
  return next;
};
const dateLabel = (date) => date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const makeWeekOption = (monday) => `${dateLabel(monday)} - ${dateLabel(addDays(monday, 4))}`;
const parseDateLabel = (label = "") => {
  const parsed = new Date(String(label).trim());
  return Number.isNaN(parsed.getTime()) ? "" : formatDateKey(parsed);
};
const parseWeekStart = (weekLabel = "") => {
  const raw = String(weekLabel || "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.split("|")[0].trim();
  return parseDateLabel(raw.split(" - ")[0]);
};
const parseWeekEnd = (weekLabel = "") => {
  const raw = String(weekLabel || "").trim();
  const parts = raw.split(" - ");
  if (parts.length > 1) return parseDateLabel(parts[1]);
  const start = parseWeekStart(weekLabel);
  if (!start) return "";
  return formatDateKey(addDays(new Date(`${start}T00:00:00`), 4));
};
const ROTATION_CYCLE_START = new Date("2026-01-05T00:00:00");
const weekIndexFromLabel = (weekLabel = "") => {
  const start = parseWeekStart(weekLabel);
  if (!start) return 0;
  const weekStart = new Date(`${start}T00:00:00`);
  if (Number.isNaN(weekStart.getTime())) return 0;
  return Math.max(0, Math.round((weekStart - ROTATION_CYCLE_START) / (7 * 24 * 60 * 60 * 1000)));
};
const isReferencePlateCostRolloutWeek = (week = "") => {
  const weekStart = parseWeekStart(week);
  return Boolean(weekStart) && weekStart >= formatDateKey(CURRENT_ROTATION_WEEK_START);
};
const isNessieGlobalPlateCostPilot = (district = "", cafe = "", week = "") =>
  isFoodCostPlatePilot(district, cafe, parseWeekStart(week));
const usesNessieReferencePicker = (district = "", cafe = "", week = "", menu = "") =>
  isNessieGlobalPlateCostPilot(district, cafe, week) && isFoodCostReferenceMenu(menu);
const usesReferenceGlobalPlanner = (week = "", menu = "") =>
  isReferencePlateCostRolloutWeek(week) && isFoodCostReferenceMenu(menu);
// Keep the legacy state/read paths so prior records remain recoverable, but never
// add the retired station to a current planner or project it into Moby.
const isMobyPopUpActive = () => !DAWSON_MOBY_POP_UP_RETIRED;
const cafeStationsForWeek = (cafe = "", week = "") => {
  const stations = CAFE_STATION_CONFIG[cafe] || ["global"];
  const activeStations = isMobyPopUpActive(cafe, week) && !stations.includes("mobyPopUp") ? [...stations, "mobyPopUp"] : [...stations];
  return activeStations.includes("soup") ? activeStations : [...activeStations, "soup"];
};
const SPLIT_GLOBAL_CAFES = new Set(["Re:Invent", "Blueshift"]);
const isSplitGlobalCafe = (cafe = "") => SPLIT_GLOBAL_CAFES.has(cafe);
const WED_TUES_GLOBAL_CAFES = new Set(["Doppler", "Bingo", "Grace"]);
const isWedTuesGlobalCafe = (cafe = "") => WED_TUES_GLOBAL_CAFES.has(cafe);
const SPLIT_GLOBAL_CAFE_CYCLE_STARTS = {
  "Re:Invent": "2026-07-06",
  Blueshift: "2026-07-06"
};
const REINVENT_CLOSED_WEEK_STARTS = new Set(["2026-06-29"]);
function isReInventHolidayClosedWeek(cafe, week = "") {
  return cafe === "Re:Invent" && REINVENT_CLOSED_WEEK_STARTS.has(parseWeekStart(week));
}
const weekIndexFromStartDate = (weekLabel = "", startDateKey = "") => {
  const start = parseWeekStart(weekLabel);
  if (!start || !startDateKey) return 0;
  const weekStart = new Date(`${start}T00:00:00`);
  const cycleStart = new Date(`${startDateKey}T00:00:00`);
  if (Number.isNaN(weekStart.getTime()) || Number.isNaN(cycleStart.getTime())) return 0;
  return Math.max(0, Math.round((weekStart - cycleStart) / (7 * 24 * 60 * 60 * 1000)));
};
const splitGlobalFridayCarriesToNextMonday = (cafe, weekLabel = "") => {
  if (cafe === "Re:Invent") return true;
  return weekIndexFromStartDate(weekLabel, SPLIT_GLOBAL_CAFE_CYCLE_STARTS[cafe] || SPLIT_GLOBAL_CAFE_CYCLE_STARTS["Re:Invent"]) % 2 === 0;
};
const isReInventFridayMondayWeek = (weekLabel = "") => splitGlobalFridayCarriesToNextMonday("Re:Invent", weekLabel);
const ROTATION_WEEKS = Array.from({ length: 160 }, (_, index) => makeWeekOption(addDays(ROTATION_CYCLE_START, index * 7)));
const CURRENT_ROTATION_WEEK_START = getMonday(new Date());
const DEFAULT_ROTATION_WEEK = makeWeekOption(CURRENT_ROTATION_WEEK_START);
const WEEK_SELECTOR_LOOKBACK_COUNT = 5;
const WEEK_SELECTOR_MIN_START = formatDateKey(addDays(CURRENT_ROTATION_WEEK_START, -7 * WEEK_SELECTOR_LOOKBACK_COUNT));
const VISIBLE_ROTATION_WEEKS = ROTATION_WEEKS.filter((weekLabel) => {
  const start = parseWeekStart(weekLabel);
  return start && start >= WEEK_SELECTOR_MIN_START;
});
const previousRotationWeek = (weekLabel = "") => {
  const index = ROTATION_WEEKS.indexOf(weekLabel);
  if (index > 0) return ROTATION_WEEKS[index - 1];
  const start = parseWeekStart(weekLabel);
  if (!start) return "";
  return makeWeekOption(addDays(new Date(`${start}T00:00:00`), -7));
};

const ROLLING_HISTORY_WEEK_COUNT = 26;
const ROLLING_HISTORY_MIN_START = formatDateKey(addDays(CURRENT_ROTATION_WEEK_START, -7 * (ROLLING_HISTORY_WEEK_COUNT - 1)));
const ROLLING_HISTORY_MAX_START = formatDateKey(addDays(CURRENT_ROTATION_WEEK_START, 7 * 12));
const ROLLING_ROTATION_WEEKS = ROTATION_WEEKS.filter((weekLabel) => {
  const start = parseWeekStart(weekLabel);
  return start && start >= ROLLING_HISTORY_MIN_START && start <= ROLLING_HISTORY_MAX_START;
});

function blankCustomStations() {
  const calories4 = ["", "", "", ""];
  return {
    streetBeets: {
      entrees: ["", ""],
      sides: ["", "", ""],
      subRecipes: ["", ""],
      extensions: [""],
      calories: { entrees: ["", ""], sides: ["", "", ""], subRecipes: ["", ""], extensions: [""] }
    },
    commissaryEverest: {
      menu: "",
      entrees: ["", ""],
      hotSides: [""],
      coldSides: ["", "", "", ""],
      riceDishes: [""]
    },
    lotusWp: {
      entrees: ["", "", "", ""],
      sides: ["", "", "", "", "", ""]
    },
    stationTakeover: {
      active: false,
      menu: "",
      entrees: ["", ""],
      sides: [...calories4],
      subRecipes: ["", "", ""],
      extensions: ["", ""]
    }
  };
}

function cloneCustomStations(source = {}) {
  const blank = blankCustomStations();
  return {
    streetBeets: {
      ...blank.streetBeets,
      ...(source.streetBeets || {}),
      entrees: [...(source.streetBeets?.entrees || blank.streetBeets.entrees)],
      sides: [...(source.streetBeets?.sides || blank.streetBeets.sides)],
      subRecipes: [...(source.streetBeets?.subRecipes || blank.streetBeets.subRecipes)],
      extensions: [...(source.streetBeets?.extensions || blank.streetBeets.extensions)],
      calories: {
        ...blank.streetBeets.calories,
        ...(source.streetBeets?.calories || {}),
        entrees: [...(source.streetBeets?.calories?.entrees || blank.streetBeets.calories.entrees)],
        sides: [...(source.streetBeets?.calories?.sides || blank.streetBeets.calories.sides)],
        subRecipes: [...(source.streetBeets?.calories?.subRecipes || blank.streetBeets.calories.subRecipes)],
        extensions: [...(source.streetBeets?.calories?.extensions || blank.streetBeets.calories.extensions)]
      }
    },
    commissaryEverest: {
      ...blank.commissaryEverest,
      ...(source.commissaryEverest || {}),
      entrees: [...(source.commissaryEverest?.entrees || blank.commissaryEverest.entrees)],
      hotSides: [...(source.commissaryEverest?.hotSides || blank.commissaryEverest.hotSides)],
      coldSides: [...(source.commissaryEverest?.coldSides || blank.commissaryEverest.coldSides)],
      riceDishes: [...(source.commissaryEverest?.riceDishes || blank.commissaryEverest.riceDishes)]
    },
    lotusWp: {
      ...blank.lotusWp,
      ...(source.lotusWp || {}),
      entrees: [...(source.lotusWp?.entrees || blank.lotusWp.entrees)],
      sides: [...(source.lotusWp?.sides || blank.lotusWp.sides)]
    },
    stationTakeover: {
      ...blank.stationTakeover,
      ...(source.stationTakeover || {}),
      entrees: [...(source.stationTakeover?.entrees || blank.stationTakeover.entrees)],
      sides: [...(source.stationTakeover?.sides || blank.stationTakeover.sides)],
      subRecipes: [...(source.stationTakeover?.subRecipes || blank.stationTakeover.subRecipes)],
      extensions: [...(source.stationTakeover?.extensions || blank.stationTakeover.extensions)]
    }
  };
}

function blankMobyPopUpSelections() {
  return {
    entrees: ["", ""],
    sides: ["", "", ""],
    subRecipes: ["", ""],
    extensions: [""]
  };
}

function normalizeMobyPopUp(source = {}) {
  const blank = blankMobyPopUpSelections();
  const slots = (values, defaults) => defaults.map((fallback, index) => String(values?.[index] || fallback));
  return {
    menu: String(source.menu || ""),
    entrees: slots(source.entrees, blank.entrees),
    sides: slots(source.sides, blank.sides),
    subRecipes: slots(source.subRecipes, blank.subRecipes),
    extensions: slots(source.extensions, blank.extensions)
  };
}

function normalizeMobyPopUpPromotionOverride(source = {}) {
  return {
    enabled: Boolean(source.enabled),
    name: String(source.name || ""),
    days: (Array.isArray(source.days) ? source.days : []).filter((day) => MOBY_POP_UP_DAYS.includes(day)),
    selections: normalizeMobyPopUp(source.selections || {})
  };
}

const EMPTY_ROTATION = {
  menu: "",
  station: "",
  deliMenu: "",
  entrees: ["", "", ""],
  sides: ["", "", "", ""],
  subRecipes: ["", "", "", ""],
  extensions: ["", ""],
  grill: { regionalSpecial: "", locationSpotlight: "", promoActive: false, promoItem: "" },
  ltos: {
    salad: ["", ""],
    pizza: ["", ""],
    deli: Array(6).fill(""),
    fishMarket: [""],
    freshFive: ["", "", "", "", ""],
    grillFreshFive: ["", ""],
    saladFreshFive: [""],
    soup: Array(10).fill(""),
    noodles: [""],
    wokEntrees: ["", "", ""],
    wokSides: ["", ""],
    wokBase: [""],
    wokSubRecipes: ["", ""]
  },
  soupRouting: Array.from({ length: 10 }, () => ({ roxanne: false, brazil: false })),
  carvery: {
    protein1: "",
    protein2: "",
    vegetable1: "",
    vegetable2: "",
    vegetable3: "",
    starch: "",
    hotSide1: "",
    coldSide1: "",
    coldSide2: ""
  },
  carveryPromotionOverride: {
    enabled: false,
    name: "",
    days: [],
    selections: blankCarverySelections()
  },
  mobyPopUp: normalizeMobyPopUp(),
  mobyPopUpPromotionOverride: normalizeMobyPopUpPromotionOverride(),
  customStations: blankCustomStations(),
  uploadedLtos: {},
  promotionOverride: { enabled: false, name: "", days: [], selections: defaultPromotionSelections() },
  roxannePopUp: { global: false, carvery: false },
  globalBlocks: {},
  status: "Draft",
  submittedBy: "",
  updatedAt: "",
  submittedAt: ""
};

const canonicalRotationWeek = (week = "") => {
  const raw = String(week || "").trim();
  const start = parseWeekStart(raw);
  if (!start) return raw;
  return ROTATION_WEEKS.find((weekLabel) => parseWeekStart(weekLabel) === start)
    || makeWeekOption(new Date(`${start}T00:00:00`));
};
const rotationKey = (week, district, cafe) => `${canonicalRotationWeek(week)}|${district}|${cafe}`;
const rotationRecordParentId = (week, district, cafe) => `rotation|${parseWeekStart(week) || week}|${district}|${cafe}`;
const makeDatabaseRecordId = (...parts) => parts.filter(Boolean).join("|").replace(/\s+/g, " ").trim();
const compactValues = (values = []) => values.filter((value) => String(value || "").trim());
const selectedRowForName = (name, candidateRows = MENUWORKS_ITEMS) => findBestRowForName(name, candidateRows) || findBestRowForName(name) || makeUploadedItem(name);

function baseDatabaseRecord({ parentId, recordId, recordType, status, district, cafe, week, stationKey, stationDisplayName, notes }) {
  return {
    [SMARTSHEET_COLUMNS.recordId]: recordId,
    [SMARTSHEET_COLUMNS.parentRecordId]: parentId || "",
    [SMARTSHEET_COLUMNS.recordType]: recordType,
    [SMARTSHEET_COLUMNS.status]: status || "Draft",
    [SMARTSHEET_COLUMNS.district]: district || "",
    [SMARTSHEET_COLUMNS.cafeUnit]: cafe || "",
    [SMARTSHEET_COLUMNS.weekStartDate]: parseWeekStart(week),
    [SMARTSHEET_COLUMNS.weekEndDate]: parseWeekEnd(week),
    [SMARTSHEET_COLUMNS.dateRangeLabel]: week || "",
    [SMARTSHEET_COLUMNS.station]: stationKey ? (STATION_SMARTSHEET_LABELS[stationKey] || stationKey) : "",
    [SMARTSHEET_COLUMNS.stationDisplayName]: stationDisplayName || (stationKey ? stationLabel(cafe, stationKey) : ""),
    [SMARTSHEET_COLUMNS.stationKey]: stationKey || "",
    [SMARTSHEET_COLUMNS.notes]: notes || "",
  };
}

function selectionDatabaseRecord({ parentId, district, cafe, week, rotation, stationKey, selectionType, itemName, sortOrder, slotNumber, blockId = "", candidateRows, calories }) {
  const pilotReferenceRow = stationKey === "soup" ? null : foodCostReferenceRow(itemName);
  const row = pilotReferenceRow || selectedRowForName(itemName, candidateRows);
  const price = stationKey === "soup" ? 5 : getPrice(row);
  const trueCost = getTrueCost(row);
  const hasTrueCost = trueCost != null && String(trueCost).trim() !== "";
  const foodCost = price && hasTrueCost ? Number(trueCost) / Number(price) : null;
  const calorieValue = calories || getCalories(row) || "";
  const recordId = blockId
    ? makeDatabaseRecordId(parentId, stationKey, blockId, selectionType, slotNumber)
    : makeDatabaseRecordId(parentId, stationKey, "base", selectionType, slotNumber, itemName);
  return {
    ...baseDatabaseRecord({
      parentId,
      recordId,
      recordType: stationKey === "global" ? SMARTSHEET_RECORD_TYPES.globalSelection : SMARTSHEET_RECORD_TYPES.stationSelection,
      status: rotation.status || "Draft",
      district,
      cafe,
      week,
      stationKey,
    }),
    [SMARTSHEET_COLUMNS.slotNumber]: slotNumber,
    [SMARTSHEET_COLUMNS.menuConcept]: pilotReferenceRow?.menu || (stationKey === "soup" ? getMenuName(row) : "") || rotation.menu || "",
    [SMARTSHEET_COLUMNS.stationSubConcept]: pilotReferenceRow?.station || (stationKey === "soup" ? getStationName(row) : "") || rotation.station || "",
    [SMARTSHEET_COLUMNS.selectionType]: selectionType,
    [SMARTSHEET_COLUMNS.menuItemSelection]: getDisplayName(row) || titleCase(itemName),
    [SMARTSHEET_COLUMNS.mrn]: row.mrn || row.MRN || "",
    [SMARTSHEET_COLUMNS.portion]: row.portion || row.Portion || "",
    [SMARTSHEET_COLUMNS.menuItemSortOrder]: sortOrder,
    [SMARTSHEET_COLUMNS.price]: price ?? "",
    [SMARTSHEET_COLUMNS.trueCost]: trueCost ?? "",
    [SMARTSHEET_COLUMNS.calories]: calorieValue,
    [SMARTSHEET_COLUMNS.foodCostPct]: foodCost == null ? "" : Number((foodCost * 100).toFixed(1)),
    [SMARTSHEET_COLUMNS.enticingDescription]: getDescription(row),
    [SMARTSHEET_COLUMNS.dietTags]: getDiet(row),
    [SMARTSHEET_COLUMNS.allergens]: getAllergens(row),
  };
}

function buildDatabaseRecordsForRotation({ week, district, cafe, rotation }) {
  if (!week || !district || !cafe) return [];
  const parentId = rotationRecordParentId(week, district, cafe);
  const selected = selectedItems(rotation, cafe, week);
  const referencePilot = usesNessieReferencePicker(district, cafe, week, rotation.menu);
  const referenceResults = referencePilot
    ? calculateReferencePlateRanges(rotation.menu, rotation.station, [...(rotation.entrees || []), ...(rotation.sides || []), ...(rotation.subRecipes || [])].filter(Boolean))
    : [];
  const referenceRanges = referenceResults.length && referenceResults.every((range) => range.low != null) ? referenceResults : [];
  // The rollout is planner-only: only the already-published Nessie pilot retains its
  // existing saved-header compatibility behavior. Every expanded surface stays on the
  // pre-rollout MenuWorks summary contract used by recaps, Results, and exports.
  const costRange = referencePilot
    ? (referenceRanges.length ? { low: Math.min(...referenceRanges.map((range) => range.low)), high: Math.max(...referenceRanges.map((range) => range.high)) } : { low: null, high: null })
    : selectedTrueCostRange(selected);
  const fcRange = referencePilot
    ? (referenceRanges.length ? { low: Math.min(...referenceRanges.map((range) => range.lowPct)), high: Math.max(...referenceRanges.map((range) => range.highPct)) } : { low: null, high: null })
    : selectedFoodCostRange(selected);
  const hasGlobalStation = cafeHasGlobalStation(cafe);
  const splitGlobalRotation = hasGlobalStation && isSplitGlobalCafe(cafe);
  const header = {
    ...baseDatabaseRecord({
      parentId: "",
      recordId: parentId,
      recordType: SMARTSHEET_RECORD_TYPES.rotationHeader,
      status: rotation.status || "Draft",
      district,
      cafe,
      week,
      notes: "Generated by Culinary Tools Platform. Smartsheet column labels are database-aligned."
    }),
    [SMARTSHEET_COLUMNS.submittedBy]: rotation.submittedBy || "",
    [SMARTSHEET_COLUMNS.submittedAt]: rotation.submittedAt || "",
    [SMARTSHEET_COLUMNS.updatedBy]: rotation.submittedBy || "",
    [SMARTSHEET_COLUMNS.updatedAt]: rotation.updatedAt || "",
    [SMARTSHEET_COLUMNS.savedEntryCount]: selected.length,
    [SMARTSHEET_COLUMNS.projectedTrueCostLow]: costRange.low ?? "",
    [SMARTSHEET_COLUMNS.projectedTrueCostHigh]: costRange.high ?? "",
    [SMARTSHEET_COLUMNS.foodCostRangeLowPct]: fcRange.low == null ? "" : Number((fcRange.low * 100).toFixed(1)),
    [SMARTSHEET_COLUMNS.foodCostRangeHighPct]: fcRange.high == null ? "" : Number((fcRange.high * 100).toFixed(1)),
    [SMARTSHEET_COLUMNS.historyInclude]: true,
    "Roxanne Pop-Up Global": Boolean(rotation.roxannePopUp?.global),
    "Roxanne Pop-Up Carvery": Boolean(rotation.roxannePopUp?.carvery),
    "Deli Master Menu": rotation.deliMenu || "",
  };

  const cycleConfig = globalCycleConfig(cafe, week);
  const promo = normalizePromotionOverride(rotation.promotionOverride || EMPTY_ROTATION.promotionOverride);
  const carveryPromo = normalizeCarveryPromotionOverride(rotation.carveryPromotionOverride || EMPTY_ROTATION.carveryPromotionOverride);
  const useCarveryPromo = cafe === "Dawson" && Boolean(carveryPromo.enabled);
  const mobyPopUp = normalizeMobyPopUp(rotation.mobyPopUp || EMPTY_ROTATION.mobyPopUp);
  const mobyPromo = normalizeMobyPopUpPromotionOverride(rotation.mobyPopUpPromotionOverride || EMPTY_ROTATION.mobyPopUpPromotionOverride);
  const useMobyPromo = isMobyPopUpActive(cafe, week) && mobyPromo.enabled;
  const shouldWriteBaseGlobalBlock = hasGlobalStation && (promo.enabled || (!splitGlobalRotation && rotation.menu));
  const globalBlock = shouldWriteBaseGlobalBlock ? {
    ...baseDatabaseRecord({
      parentId,
      recordId: makeDatabaseRecordId(parentId, "global-block", rotation.menu || promo.name || "promotion-override"),
      recordType: SMARTSHEET_RECORD_TYPES.globalBlock,
      status: rotation.status || "Draft",
      district,
      cafe,
      week,
      stationKey: "global",
    }),
    [SMARTSHEET_COLUMNS.menuConcept]: rotation.menu || "",
    [SMARTSHEET_COLUMNS.stationSubConcept]: rotation.station || "",
    [SMARTSHEET_COLUMNS.menuBlockLabel]: promo.enabled ? "Promotion Override" : cycleConfig.title,
    [SMARTSHEET_COLUMNS.menuBlockType]: promo.enabled ? "Promotion Override" : cycleConfig.blockType,
    [SMARTSHEET_COLUMNS.globalBlockId]: makeDatabaseRecordId(parentId, "global"),
    [SMARTSHEET_COLUMNS.globalBlockIndex]: 1,
    [SMARTSHEET_COLUMNS.globalBlockDays]: cycleConfig.days,
    [SMARTSHEET_COLUMNS.isReadOnly]: false,
    [SMARTSHEET_COLUMNS.startedPreviousWeek]: Boolean(cycleConfig.startedPreviousWeek),
    [SMARTSHEET_COLUMNS.continuesNextWeek]: Boolean(cycleConfig.continuesNextWeek),
    [SMARTSHEET_COLUMNS.nextWeekCarryoverDays]: cycleConfig.nextWeekCarryoverDays || "",
    [SMARTSHEET_COLUMNS.allowedOverlapGroup]: district === "North" && ["Cricket", "Moby"].includes(cafe) ? "North Commissary Global" : "",
    [SMARTSHEET_COLUMNS.promotionOverrideEnabled]: Boolean(promo.enabled),
    [SMARTSHEET_COLUMNS.promotionName]: promo.name || "",
    [SMARTSHEET_COLUMNS.promotionDays]: (promo.days || []).join(", "),
    [SMARTSHEET_COLUMNS.returnToCycleDays]: "",
    [SMARTSHEET_COLUMNS.breaksNormalCycle]: Boolean(promo.enabled),
    [SMARTSHEET_COLUMNS.cycleRecoveryNotes]: promo.enabled ? "Promotion override is isolated to this cafe/week only." : "",
  } : null;

  const selectionRows = [];
  const pushSelections = (stationKey, selectionType, values, offset = 0, selectionRotation = rotation, blockId = "", candidateRows = MENUWORKS_ITEMS) => {
    (values || []).forEach((itemName, index) => {
      if (!String(itemName || "").trim()) return;
      const sourceRotation = {
        ...selectionRotation,
        status: selectionRotation.status || rotation.status,
        submittedBy: selectionRotation.submittedBy || rotation.submittedBy,
        submittedAt: selectionRotation.submittedAt || rotation.submittedAt,
        updatedAt: selectionRotation.updatedAt || rotation.updatedAt,
      };
      const rec = selectionDatabaseRecord({ parentId, district, cafe, week, rotation: sourceRotation, stationKey, selectionType, itemName, sortOrder: offset + index + 1, slotNumber: index + 1, blockId, candidateRows });
      if (blockId) {
        rec[SMARTSHEET_COLUMNS.globalBlockId] = makeDatabaseRecordId(parentId, "global", blockId);
        rec[SMARTSHEET_COLUMNS.menuBlockLabel] = blockId;
      }
      selectionRows.push(rec);
    });
  };
  const pushCustomSelections = (stationKey, selectionType, values, offset = 0, calories = []) => {
    compactValues(values).forEach((itemName, index) => {
      selectionRows.push(selectionDatabaseRecord({
        parentId,
        district,
        cafe,
        week,
        rotation,
        stationKey,
        selectionType,
        itemName,
        sortOrder: offset + index + 1,
        slotNumber: index + 1,
        candidateRows: MENUWORKS_ITEMS,
        calories: calories[index] || ""
      }));
    });
  };

  const splitGlobalBlockRows = [];
  if (hasGlobalStation && isSplitGlobalCafe(cafe)) {
    splitGlobalBlockLayout(cafe, week).filter((blockInfo) => !blockInfo.readOnly && !promotionCoversBlock(promo, blockInfo)).forEach((blockInfo, blockIndex) => {
      const block = getRotationGlobalBlock(rotation, blockInfo.id);
      if (!block.menu) return;
      const activeDays = remainingBlockWeekdays(blockInfo, promo);
      const blockRecordId = makeDatabaseRecordId(parentId, "global", blockInfo.id);
      splitGlobalBlockRows.push({
        ...baseDatabaseRecord({ parentId, recordId: blockRecordId, recordType: SMARTSHEET_RECORD_TYPES.globalBlock, status: rotation.status || "Draft", district, cafe, week, stationKey: "global" }),
        [SMARTSHEET_COLUMNS.menuConcept]: block.menu || "",
        [SMARTSHEET_COLUMNS.stationSubConcept]: block.station || "",
        [SMARTSHEET_COLUMNS.menuBlockLabel]: blockInfo.title,
        [SMARTSHEET_COLUMNS.menuBlockType]: blockInfo.continuesNextWeek ? "Two-Day Carryover" : "Two-Day",
        [SMARTSHEET_COLUMNS.globalBlockId]: blockRecordId,
        [SMARTSHEET_COLUMNS.globalBlockIndex]: blockIndex + 1,
        [SMARTSHEET_COLUMNS.globalBlockDays]: (activeDays.length ? activeDays : blockInfo.days).join(", "),
        [SMARTSHEET_COLUMNS.isReadOnly]: false,
        [SMARTSHEET_COLUMNS.startedPreviousWeek]: Boolean(blockInfo.startedPreviousWeek),
        [SMARTSHEET_COLUMNS.continuesNextWeek]: Boolean(blockInfo.continuesNextWeek),
        [SMARTSHEET_COLUMNS.nextWeekCarryoverDays]: blockInfo.continuesNextWeek ? "Next Monday" : "",
        [SMARTSHEET_COLUMNS.promotionOverrideEnabled]: Boolean(promo.enabled),
        [SMARTSHEET_COLUMNS.promotionName]: promo.name || "",
        [SMARTSHEET_COLUMNS.promotionDays]: (promo.days || []).join(", "),
        [SMARTSHEET_COLUMNS.returnToCycleDays]: "",
        [SMARTSHEET_COLUMNS.breaksNormalCycle]: Boolean(promo.enabled),
      });
      pushSelections("global", SMARTSHEET_SELECTION_TYPES.entree, block.entrees || [], blockIndex * 1000, block, blockInfo.id);
      pushSelections("global", SMARTSHEET_SELECTION_TYPES.side, block.sides || [], blockIndex * 1000 + 100, block, blockInfo.id);
      pushSelections("global", SMARTSHEET_SELECTION_TYPES.subRecipe, block.subRecipes || [], blockIndex * 1000 + 200, block, blockInfo.id);
      pushSelections("global", SMARTSHEET_SELECTION_TYPES.extension, block.extensions || [], blockIndex * 1000 + 300, block, blockInfo.id);
    });
  }

  const extraGlobalBlockRows = [];
  if (hasGlobalStation && !isSplitGlobalCafe(cafe)) {
    const blocksForSave = cafe === "Nitro" && rotation.menu
      ? Object.fromEntries(nitroGlobalBlockLayout().map((block) => [block.id, alignNitroBlockToMenu(hydrateNitroBlock(rotation, block.id), rotation.menu, rotation.station)]))
      : (rotation.globalBlocks || {});
    Object.entries(blocksForSave || {}).forEach(([blockId, block], blockIndex) => {
      if (!block?.menu) return;
      const meta = menuBlockMeta(blockId);
      const blockDays = String(meta.days || "").split(",").map((day) => day.trim()).filter(Boolean);
      if (blockDays.length && promotionCoversBlock(promo, { days: blockDays })) return;
      const blockRecordId = makeDatabaseRecordId(parentId, "global", blockId);
      extraGlobalBlockRows.push({
        ...baseDatabaseRecord({ parentId, recordId: blockRecordId, recordType: SMARTSHEET_RECORD_TYPES.globalBlock, status: rotation.status || "Draft", district, cafe, week, stationKey: "global" }),
        [SMARTSHEET_COLUMNS.menuConcept]: block.menu || "",
        [SMARTSHEET_COLUMNS.stationSubConcept]: block.station || "",
        [SMARTSHEET_COLUMNS.menuBlockLabel]: meta.label,
        [SMARTSHEET_COLUMNS.menuBlockType]: meta.type,
        [SMARTSHEET_COLUMNS.globalBlockId]: blockRecordId,
        [SMARTSHEET_COLUMNS.globalBlockIndex]: blockIndex + 10,
        [SMARTSHEET_COLUMNS.globalBlockDays]: meta.days,
        [SMARTSHEET_COLUMNS.isReadOnly]: false,
      });
      pushSelections("global", SMARTSHEET_SELECTION_TYPES.entree, block.entrees || [], 1600 + blockIndex * 400, block, blockId);
      pushSelections("global", SMARTSHEET_SELECTION_TYPES.side, block.sides || [], 1700 + blockIndex * 400, block, blockId);
      pushSelections("global", SMARTSHEET_SELECTION_TYPES.subRecipe, block.subRecipes || [], 1800 + blockIndex * 400, block, blockId);
      pushSelections("global", SMARTSHEET_SELECTION_TYPES.extension, block.extensions || [], 1900 + blockIndex * 400, block, blockId);
    });
  }

  if (hasGlobalStation && !isSplitGlobalCafe(cafe) && cafe !== "Nitro" && !promotionCoversWeek(promo)) {
    const pilotRows = usesNessieReferencePicker(district, cafe, week, rotation.menu) ? foodCostReferenceRows(rotation.menu, rotation.station) : MENUWORKS_ITEMS;
    pushSelections("global", SMARTSHEET_SELECTION_TYPES.entree, rotation.entrees || [], 0, rotation, "", pilotRows);
    pushSelections("global", SMARTSHEET_SELECTION_TYPES.side, rotation.sides || [], 100, rotation, "", pilotRows);
    pushSelections("global", SMARTSHEET_SELECTION_TYPES.subRecipe, rotation.subRecipes || [], 200, rotation, "", pilotRows);
    pushSelections("global", SMARTSHEET_SELECTION_TYPES.extension, rotation.extensions || [], 300, rotation, "", pilotRows);
  }
  if (promo.enabled) {
    const promoSource = { ...rotation, menu: promo.name || "Promotion Override", station: "Promotion Override" };
    pushSelections("promotion", SMARTSHEET_SELECTION_TYPES.entree, promo.selections.entrees || [], 2100, promoSource);
    pushSelections("promotion", SMARTSHEET_SELECTION_TYPES.side, promo.selections.sides || [], 2130, promoSource);
    pushSelections("promotion", SMARTSHEET_SELECTION_TYPES.extension, promo.selections.extensions || [], 2160, promoSource);
  }
  pushSelections("grill", SMARTSHEET_SELECTION_TYPES.locationSpotlight, [rotation.grill?.regionalSpecial, rotation.grill?.locationSpotlight], 400);
  if (rotation.grill?.promoActive) {
    pushSelections("grill", SMARTSHEET_SELECTION_TYPES.grillPromo, [rotation.grill?.promoItem], 420);
  }
  ["salad", "pizza", "deli", "fishMarket", "freshFive", "grillFreshFive", "saladFreshFive", "soup"].forEach((stationKey, stationIndex) => {
    const stationValues = rotation.ltos?.[stationKey] || [];
    const values = stationKey === "soup"
      ? stationValues.map((value) => isValueFromItems(value, stationPool("soup")) ? value : "")
      : stationValues;
    pushSelections(stationKey, SMARTSHEET_SELECTION_TYPES.lto, values, 500 + stationIndex * 100, rotation, "", stationPool(stationKey));
  });
  pushSelections("wok", SMARTSHEET_SELECTION_TYPES.wokEntree, rotation.ltos?.wokEntrees || [], 1000, rotation, "", stationPool("wokEntrees"));
  pushSelections("wok", SMARTSHEET_SELECTION_TYPES.wokSide, rotation.ltos?.wokSides || [], 1100, rotation, "", stationPool("wokSides"));
  pushSelections("wok", SMARTSHEET_SELECTION_TYPES.wokBase, rotation.ltos?.wokBase || [], 1200, rotation, "", stationPool("wokBase"));
  pushSelections("wok", SMARTSHEET_SELECTION_TYPES.wokSubRecipe, rotation.ltos?.wokSubRecipes || [], 1300, rotation, "", stationPool("wokSubRecipes"));
  const pushCarverySelection = (stationKey, field, value, index, selectionRotation = rotation) => {
    if (!value) return;
    const record = selectionDatabaseRecord({
      parentId,
      district,
      cafe,
      week,
      rotation: selectionRotation,
      stationKey,
      selectionType: carverySelectionTypeForField(field),
      itemName: value,
      sortOrder: 1400 + index,
      slotNumber: carverySlotNumberForField(field),
      candidateRows: carveryCandidateRowsForField(field)
    });
    if (stationKey === "carveryPromotion") {
      record[SMARTSHEET_COLUMNS.promotionOverrideEnabled] = true;
      record[SMARTSHEET_COLUMNS.promotionName] = carveryPromo.name || "";
      record[SMARTSHEET_COLUMNS.promotionDays] = (carveryPromo.days || []).join(", ");
    }
    selectionRows.push(record);
  };
  if (useCarveryPromo) {
    const promoSource = { ...rotation, menu: carveryPromo.name || "Carvery Promotion Override", station: "Carvery Promotion Override" };
    const marker = selectionDatabaseRecord({
      parentId,
      district,
      cafe,
      week,
      rotation: promoSource,
      stationKey: "carveryPromotion",
      selectionType: SMARTSHEET_SELECTION_TYPES.menuName,
      itemName: carveryPromo.name || "Carvery Promotion Override",
      sortOrder: 1390,
      slotNumber: 1,
      candidateRows: MENUWORKS_ITEMS
    });
    marker[SMARTSHEET_COLUMNS.promotionOverrideEnabled] = true;
    marker[SMARTSHEET_COLUMNS.promotionName] = carveryPromo.name || "";
    marker[SMARTSHEET_COLUMNS.promotionDays] = (carveryPromo.days || []).join(", ");
    selectionRows.push(marker);
    Object.entries(carveryPromo.selections || {}).forEach(([field, value], index) => pushCarverySelection("carveryPromotion", field, value, index, promoSource));
  } else {
    Object.entries(rotation.carvery || {}).forEach(([field, value], index) => pushCarverySelection("carvery", field, value, index));
  }

  if (isMobyPopUpActive(cafe, week)) {
    const mobyStationKey = useMobyPromo ? "mobyPopUpPromotion" : "mobyPopUp";
    const mobySelections = useMobyPromo ? mobyPromo.selections : mobyPopUp;
    const mobySource = {
      ...rotation,
      menu: useMobyPromo ? (mobyPromo.name || "Moby Pop-Up Promotion Override") : mobyPopUp.menu,
      station: useMobyPromo ? "Moby Pop-Up Promotion Override" : "Moby Pop-Up"
    };
    const candidateRows = useMobyPromo ? allMobyPopUpRows() : mobyPopUpMenuRows(mobyPopUp.menu);
    const markerName = useMobyPromo ? (mobyPromo.name || "Moby Pop-Up Promotion Override") : mobyPopUp.menu;
    if (markerName) {
      const marker = selectionDatabaseRecord({
        parentId, district, cafe, week, rotation: mobySource, stationKey: mobyStationKey,
        selectionType: SMARTSHEET_SELECTION_TYPES.menuName, itemName: markerName,
        sortOrder: 2000, slotNumber: 1, candidateRows
      });
      if (useMobyPromo) {
        marker[SMARTSHEET_COLUMNS.promotionOverrideEnabled] = true;
        marker[SMARTSHEET_COLUMNS.promotionName] = mobyPromo.name;
        marker[SMARTSHEET_COLUMNS.promotionDays] = mobyPromo.days.join(", ");
      }
      selectionRows.push(marker);
    }
    const pushMobySelections = (selectionType, values, offset) => {
      compactValues(values).forEach((itemName, index) => {
        const record = selectionDatabaseRecord({
          parentId, district, cafe, week, rotation: mobySource, stationKey: mobyStationKey,
          selectionType, itemName, sortOrder: offset + index, slotNumber: index + 1, candidateRows
        });
        if (useMobyPromo) {
          record[SMARTSHEET_COLUMNS.promotionOverrideEnabled] = true;
          record[SMARTSHEET_COLUMNS.promotionName] = mobyPromo.name;
          record[SMARTSHEET_COLUMNS.promotionDays] = mobyPromo.days.join(", ");
        }
        selectionRows.push(record);
      });
    };
    pushMobySelections(SMARTSHEET_SELECTION_TYPES.entree, mobySelections.entrees, 2010);
    pushMobySelections(SMARTSHEET_SELECTION_TYPES.side, mobySelections.sides, 2030);
    pushMobySelections(SMARTSHEET_SELECTION_TYPES.subRecipe, mobySelections.subRecipes, 2060);
    pushMobySelections(SMARTSHEET_SELECTION_TYPES.extension, mobySelections.extensions, 2080);
  }

  const custom = cloneCustomStations(rotation.customStations);
  pushCustomSelections("streetBeets", SMARTSHEET_SELECTION_TYPES.entree, custom.streetBeets.entrees, 1500, custom.streetBeets.calories.entrees);
  pushCustomSelections("streetBeets", SMARTSHEET_SELECTION_TYPES.side, custom.streetBeets.sides, 1530, custom.streetBeets.calories.sides);
  pushCustomSelections("streetBeets", SMARTSHEET_SELECTION_TYPES.subRecipe, custom.streetBeets.subRecipes, 1560, custom.streetBeets.calories.subRecipes);
  pushCustomSelections("streetBeets", SMARTSHEET_SELECTION_TYPES.extension, custom.streetBeets.extensions, 1590, custom.streetBeets.calories.extensions);
  pushCustomSelections("commissaryEverest", SMARTSHEET_SELECTION_TYPES.menuName, [custom.commissaryEverest.menu], 1620);
  pushCustomSelections("commissaryEverest", SMARTSHEET_SELECTION_TYPES.entree, custom.commissaryEverest.entrees, 1630);
  pushCustomSelections("commissaryEverest", SMARTSHEET_SELECTION_TYPES.hotSide, custom.commissaryEverest.hotSides, 1660);
  pushCustomSelections("commissaryEverest", SMARTSHEET_SELECTION_TYPES.coldSide, custom.commissaryEverest.coldSides, 1670);
  pushCustomSelections("commissaryEverest", SMARTSHEET_SELECTION_TYPES.riceDish, custom.commissaryEverest.riceDishes, 1710);
  pushCustomSelections("lotusWp", SMARTSHEET_SELECTION_TYPES.entree, custom.lotusWp.entrees, 1740);
  pushCustomSelections("lotusWp", SMARTSHEET_SELECTION_TYPES.side, custom.lotusWp.sides, 1780);
  if (custom.stationTakeover.active || custom.stationTakeover.menu || compactValues([...custom.stationTakeover.entrees, ...custom.stationTakeover.sides, ...custom.stationTakeover.subRecipes, ...custom.stationTakeover.extensions]).length) {
    pushCustomSelections("stationTakeover", SMARTSHEET_SELECTION_TYPES.menuName, [custom.stationTakeover.menu || "Station Takeover"], 1850);
    pushCustomSelections("stationTakeover", SMARTSHEET_SELECTION_TYPES.entree, custom.stationTakeover.entrees, 1860);
    pushCustomSelections("stationTakeover", SMARTSHEET_SELECTION_TYPES.side, custom.stationTakeover.sides, 1880);
    pushCustomSelections("stationTakeover", SMARTSHEET_SELECTION_TYPES.subRecipe, custom.stationTakeover.subRecipes, 1920);
    pushCustomSelections("stationTakeover", SMARTSHEET_SELECTION_TYPES.extension, custom.stationTakeover.extensions, 1950);
  }

  const uploadRows = [];
  Object.entries(rotation.uploadedLtos || {}).forEach(([stationKey, items]) => {
    compactValues(items || []).forEach((itemName, index) => {
      uploadRows.push({
        ...baseDatabaseRecord({ parentId, recordId: makeDatabaseRecordId(parentId, "upload", stationKey, index + 1, itemName), recordType: SMARTSHEET_RECORD_TYPES.uploadedItem, status: rotation.status || "Draft", district, cafe, week, stationKey }),
        [SMARTSHEET_COLUMNS.uploadedItemName]: titleCase(itemName),
        [SMARTSHEET_COLUMNS.mappedStationKey]: stationKey,
        [SMARTSHEET_COLUMNS.uploadApplied]: true,
        [SMARTSHEET_COLUMNS.selectionType]: SMARTSHEET_SELECTION_TYPES.lto,
      });
    });
  });

  const withRotationRecordTimestamps = (record) => ({
    ...record,
    [SMARTSHEET_COLUMNS.submittedBy]: record[SMARTSHEET_COLUMNS.submittedBy] || rotation.submittedBy || "",
    [SMARTSHEET_COLUMNS.submittedAt]: record[SMARTSHEET_COLUMNS.submittedAt] || rotation.submittedAt || "",
    [SMARTSHEET_COLUMNS.updatedBy]: record[SMARTSHEET_COLUMNS.updatedBy] || rotation.submittedBy || "",
    [SMARTSHEET_COLUMNS.updatedAt]: record[SMARTSHEET_COLUMNS.updatedAt] || rotation.updatedAt || rotation.submittedAt || "",
  });

  return [header, ...(globalBlock ? [globalBlock] : []), ...splitGlobalBlockRows, ...extraGlobalBlockRows, ...selectionRows, ...uploadRows].map(withRotationRecordTimestamps);
}

function upsertDatabaseRecords(existingRecords = [], nextRecords = []) {
  const parentIds = new Set(nextRecords.map((record) => record[SMARTSHEET_COLUMNS.recordId]).filter((id) => String(id || "").startsWith("rotation|")));
  nextRecords.forEach((record) => {
    if (record[SMARTSHEET_COLUMNS.parentRecordId]) parentIds.add(record[SMARTSHEET_COLUMNS.parentRecordId]);
  });
  const ids = new Set(nextRecords.map((record) => record[SMARTSHEET_COLUMNS.recordId]));
  const isReplacedRecordFamily = (record = {}) => {
    const recordId = String(record[SMARTSHEET_COLUMNS.recordId] || "");
    const parentId = String(record[SMARTSHEET_COLUMNS.parentRecordId] || "");
    for (const replacementParentId of parentIds) {
      if (
        recordId === replacementParentId
        || parentId === replacementParentId
        || recordId.startsWith(`${replacementParentId}|`)
      ) {
        return true;
      }
    }
    return false;
  };
  return [
    ...existingRecords.filter((record) => {
      const recordId = record[SMARTSHEET_COLUMNS.recordId];
      return !ids.has(recordId) && !isReplacedRecordFamily(record);
    }),
    ...nextRecords
  ];
}

function firstLoadedRecordValue(record = {}, keys = []) {
  const source = record?.data && typeof record.data === "object"
    ? { ...record.data, ...record }
    : record;
  for (const key of keys) {
    if (!key) continue;
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      const value = source[key];
      if (value !== undefined && value !== null && value !== "") return value;
    }
  }
  return "";
}

function normalizeLoadedSelectionType(value = "") {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized === "entrée" || normalized === "entree" || normalized === "entrã©e") {
    return SMARTSHEET_SELECTION_TYPES.entree;
  }
  if (normalized === "wok entrée" || normalized === "wok entree" || normalized === "wok entrã©e") {
    return SMARTSHEET_SELECTION_TYPES.wokEntree;
  }
  return String(value || "");
}

function parseRotationIdentityFromRecordId(recordId = "") {
  const parts = String(recordId || "").split("|");
  if (parts[0] !== "rotation" || parts.length < 4) return {};
  return {
    weekStartDate: parts[1] || "",
    district: parts[2] || "",
    cafe: parts[3] || "",
    parentRecordId: parts.slice(0, 4).join("|"),
  };
}

function normalizeLoadedRotationRecord(record = {}) {
  const recordId = String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.recordId, "Record ID", "recordId", "__supabaseRecordId"]));
  const parentRecordId = String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.parentRecordId, "Parent Record ID", "parentRecordId"]));
  const identity = parseRotationIdentityFromRecordId(parentRecordId || recordId);
  const cafeUnit = firstLoadedRecordValue(record, [
    SMARTSHEET_COLUMNS.cafeUnit,
    "Café / Unit",
    "Cafe / Unit",
    "CafÃ© / Unit",
    "cafe",
    "cafeUnit",
  ]);
  const cycleSourceCafeUnit = firstLoadedRecordValue(record, [
    SMARTSHEET_COLUMNS.cycleSourceCafeUnit,
    "Cycle Source Café / Unit",
    "Cycle Source Cafe / Unit",
    "Cycle Source CafÃ© / Unit",
  ]);
  const copiedFromCafeUnit = firstLoadedRecordValue(record, [
    SMARTSHEET_COLUMNS.copiedFromCafeUnit,
    "Copied From Café / Unit",
    "Copied From Cafe / Unit",
    "Copied From CafÃ© / Unit",
  ]);
  const loadedWeekValue = firstLoadedRecordValue(record, [
    SMARTSHEET_COLUMNS.dateRangeLabel,
    "week",
    "dateRangeLabel",
    SMARTSHEET_COLUMNS.weekStartDate,
    "Week Start Date",
    "weekStartDate",
  ]) || identity.weekStartDate || "";
  return {
    recordId,
    parentRecordId,
    recordType: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.recordType, "Record Type", "recordType"])),
    status: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.status, "Status", "status"])),
    district: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.district, "District", "district"]) || identity.district || ""),
    cafe: String(cafeUnit || identity.cafe || ""),
    week: canonicalRotationWeek(loadedWeekValue),
    stationKey: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.stationKey, "Station Key", "stationKey", "station_key"])),
    selectionType: normalizeLoadedSelectionType(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.selectionType, "Selection Type", "selectionType", "selection_type"])),
    itemName: String(firstLoadedRecordValue(record, [
      SMARTSHEET_COLUMNS.menuItemSelection,
      "Menu Item / Selection",
      "Menu Item Selection",
      SMARTSHEET_COLUMNS.uploadedItemName,
      "itemName",
      "menuItemSelection",
      "menu_item_selection",
      "uploadedItemName",
    ])),
    mrn: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.mrn, "MRN", "mrn"])),
    portion: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.portion, "Portion", "portion"])),
    slotNumber: Number(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.slotNumber, "Slot Number", "slotNumber", "slot_number"]) || 0),
    menuConcept: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.menuConcept, "Menu / Concept", "Menu Concept", "menuConcept", "menu_concept", "menu"])),
    stationSubConcept: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.stationSubConcept, "Station / Sub-Concept", "Station Sub-Concept", "stationSubConcept", "station_sub_concept", "station"])),
    menuBlockLabel: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.menuBlockLabel, "Menu Block Label", "Global Block Label", "menuBlockLabel", "menu_block_label"])),
    globalBlockId: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.globalBlockId, "Global Block ID", "globalBlockId", "global_block_id"])),
    submittedBy: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.submittedBy, "submittedBy"])),
    submittedAt: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.submittedAt, "submittedAt"])),
    updatedAt: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.updatedAt, "updatedAt", "__supabaseUpdatedAt"])),
    calories: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.calories, "calories"])),
    promotionOverrideEnabled: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.promotionOverrideEnabled, "promotionOverrideEnabled"])).toLowerCase() === "true" || firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.promotionOverrideEnabled, "promotionOverrideEnabled"]) === true,
    promotionName: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.promotionName, "promotionName"])),
    promotionDays: String(firstLoadedRecordValue(record, [SMARTSHEET_COLUMNS.promotionDays, "promotionDays"])).split(",").map((value) => value.trim()).filter(Boolean),
    roxannePopUpGlobal: firstLoadedRecordValue(record, ["Roxanne Pop-Up Global", "roxannePopUpGlobal"]) === true || String(firstLoadedRecordValue(record, ["Roxanne Pop-Up Global", "roxannePopUpGlobal"])).toLowerCase() === "true",
    roxannePopUpCarvery: firstLoadedRecordValue(record, ["Roxanne Pop-Up Carvery", "roxannePopUpCarvery"]) === true || String(firstLoadedRecordValue(record, ["Roxanne Pop-Up Carvery", "roxannePopUpCarvery"])).toLowerCase() === "true",
    deliMenu: String(firstLoadedRecordValue(record, ["Deli Master Menu", "deliMenu", "deli_menu"])),
    roxanneSoup: firstLoadedRecordValue(record, ["Roxanne Soup", "roxanneSoup"]) === true || String(firstLoadedRecordValue(record, ["Roxanne Soup", "roxanneSoup"])).toLowerCase() === "true",
    brazilSoup: firstLoadedRecordValue(record, ["Brazil Soup", "brazilSoup"]) === true || String(firstLoadedRecordValue(record, ["Brazil Soup", "brazilSoup"])).toLowerCase() === "true",
    cycleSourceCafeUnit: String(cycleSourceCafeUnit),
    copiedFromCafeUnit: String(copiedFromCafeUnit),
    returnToCycleDays: [],
  };
}

function loadedRecordFreshness(record = {}, index = 0) {
  const candidates = [
    record.__supabaseUpdatedAt,
    record.updatedAt,
    record.submittedAt,
    record[SMARTSHEET_COLUMNS.updatedAt],
    record[SMARTSHEET_COLUMNS.submittedAt],
  ];
  const parsed = candidates
    .map((value) => Date.parse(String(value || "")))
    .find((value) => Number.isFinite(value));
  return Number.isFinite(parsed) ? parsed : -index;
}

function newestRecordsById(records = []) {
  const byId = new Map();
  records.forEach((record, index) => {
    const recordId = String(record[SMARTSHEET_COLUMNS.recordId] || record.__supabaseRecordId || "").trim();
    const freshness = loadedRecordFreshness(record, index);
    if (!recordId) {
      byId.set(`__no_id_${index}`, { record, freshness, index });
      return;
    }
    const current = byId.get(recordId);
    if (!current || freshness > current.freshness) {
      byId.set(recordId, { record, freshness, index });
    }
  });
  return Array.from(byId.values())
    .sort((a, b) => b.freshness - a.freshness || a.index - b.index)
    .map((entry) => entry.record);
}

function recordsToRotations(records = []) {
  const grouped = {};

  const ensureRotation = (key) => {
    if (!grouped[key]) {
      grouped[key] = {
        ...EMPTY_ROTATION,
        entrees: [...EMPTY_ROTATION.entrees],
        sides: [...EMPTY_ROTATION.sides],
        subRecipes: [...EMPTY_ROTATION.subRecipes],
        extensions: [...EMPTY_ROTATION.extensions],
        grill: { ...EMPTY_ROTATION.grill },
        ltos: Object.fromEntries(Object.entries(EMPTY_ROTATION.ltos).map(([station, values]) => [station, [...values]])),
        soupRouting: EMPTY_ROTATION.soupRouting.map((route) => ({ ...route })),
        carvery: { ...EMPTY_ROTATION.carvery },
        carveryPromotionOverride: normalizeCarveryPromotionOverride(EMPTY_ROTATION.carveryPromotionOverride),
        mobyPopUp: normalizeMobyPopUp(EMPTY_ROTATION.mobyPopUp),
        mobyPopUpPromotionOverride: normalizeMobyPopUpPromotionOverride(EMPTY_ROTATION.mobyPopUpPromotionOverride),
        customStations: cloneCustomStations(),
        uploadedLtos: {},
        promotionOverride: normalizePromotionOverride(EMPTY_ROTATION.promotionOverride),
        roxannePopUp: { ...EMPTY_ROTATION.roxannePopUp },
        globalBlocks: {},
      };
    }
    return grouped[key];
  };
  const blockIdFromRecord = (record) => {
    const knownBlockIds = new Set(["monTue", "wedThu", "friCarry", "monCarry", "tueWed", "thuFri", "friClosed", "noodles", "nitroMonTue", "nitroWedFri"]);
    const rawLabel = String(record.menuBlockLabel || "").trim();
    const fromLabel = {
      monTue: "monTue",
      wedThu: "wedThu",
      friCarry: "friCarry",
      monCarry: "monCarry",
      tueWed: "tueWed",
      thuFri: "thuFri",
      friClosed: "friClosed",
      noodles: "noodles",
      nitroMonTue: "nitroMonTue",
      nitroWedFri: "nitroWedFri",
      "Monday + Tuesday": "monTue",
      "Wednesday + Thursday": "wedThu",
      Friday: "friCarry",
      Monday: "monCarry",
      "Tuesday + Wednesday": "tueWed",
      "Thursday + Friday": "thuFri",
      "Noodle Station": "noodles",
      "Monday + Tuesday Proteins": "nitroMonTue",
      "Wednesday + Friday Proteins": "nitroWedFri"
    }[rawLabel] || "";
    const fromGlobalId = String(record.globalBlockId || "").split("|").filter(Boolean).pop() || "";
    const recordParts = String(record.recordId || "").split("|").filter(Boolean);
    const fromRecordId = recordParts.slice().reverse().find((part) => knownBlockIds.has(part)) || "";
    const candidate = [fromGlobalId, fromRecordId, fromLabel].find((value) => knownBlockIds.has(value)) || "";
    return candidate || fromLabel;
  };
  const putSlot = (values, index, itemName) => {
    if (!Array.isArray(values) || index < 0 || index >= values.length) return;
    values[index] = itemName;
  };
  const slotWriteFreshness = new Map();
  const putFreshSlot = (record, values, index, itemName, scopeParts = []) => {
    if (!Array.isArray(values) || index < 0 || index >= values.length) return;
    const freshness = loadedRecordFreshness(record, index);
    const scopeKey = [
      rotationKey(record.week, record.district, record.cafe),
      ...scopeParts.map((part) => String(part || "__base"))
    ].join("|");
    const slotKey = `${scopeKey}|slot:${index}`;
    const currentFreshness = slotWriteFreshness.get(slotKey);
    if (currentFreshness !== undefined && freshness <= currentFreshness) return;
    values[index] = itemName;
    slotWriteFreshness.set(slotKey, freshness);
  };
  const mergeStatus = (current = "Draft", incoming = "") => {
    const currentText = String(current || "").trim();
    const incomingText = String(incoming || "").trim();
    if (currentText.toLowerCase() === "submitted" || incomingText.toLowerCase() === "submitted") return "Submitted";
    return incomingText || currentText || "Draft";
  };

  const normalizedRecordCandidates = newestRecordsById(records).map(normalizeLoadedRotationRecord);
  const parentIdForLoadedRecord = (record) => {
    if (record.parentRecordId) return record.parentRecordId;
    const recordIdParts = String(record.recordId || "").split("|");
    return recordIdParts[0] === "rotation" && recordIdParts.length >= 4 ? recordIdParts.slice(0, 4).join("|") : "";
  };
  const evidenceKey = (record, blockId = "") => `${rotationKey(record.week, record.district, record.cafe)}|${blockId || "__base"}`;
  const hasBlockIdentity = (record) => Boolean(record.globalBlockId || record.menuBlockLabel);
  const isGlobalRecord = (record = {}) => record.stationKey === "global"
    || String(record.recordId || "").includes("|global|")
    || String(record.globalBlockId || "").includes("|global|")
    || Boolean(blockIdFromRecord(record));
  const isGlobalBlockRecord = (record = {}) => record.recordType === SMARTSHEET_RECORD_TYPES.globalBlock && isGlobalRecord(record);
  const isGlobalSelectionRecord = (record = {}) => record.recordType === SMARTSHEET_RECORD_TYPES.globalSelection && isGlobalRecord(record);
  const blockRecordRank = (record, blockId = "") => {
    if (!blockId) return hasBlockIdentity(record) ? 1 : 0;
    const canonicalBlockId = `${parentIdForLoadedRecord(record) || rotationRecordParentId(record.week, record.district, record.cafe)}|global|${blockId}`;
    if (record.recordId === canonicalBlockId && record.globalBlockId === canonicalBlockId) return 4;
    if (record.globalBlockId === canonicalBlockId) return 3;
    if (record.recordId === canonicalBlockId) return 2;
    if (String(record.recordId || "").includes("|global|") || String(record.globalBlockId || "").includes("|global|")) return 1;
    return 0;
  };
  const shouldReplaceBlockEvidence = (next, current) => {
    if (!current) return true;
    if (next.rank !== current.rank) return next.rank > current.rank;
    if (next.freshness !== current.freshness) return next.freshness > current.freshness;
    return next.index < current.index;
  };
  const submittedParentIds = new Set(
    normalizedRecordCandidates
      .filter((record) => record.recordType === SMARTSHEET_RECORD_TYPES.rotationHeader && String(record.status || "").toLowerCase() === "submitted")
      .map((record) => record.recordId)
  );
  const parentsWithSubmittedChildren = new Set(
    normalizedRecordCandidates
      .filter((record) => record.recordType !== SMARTSHEET_RECORD_TYPES.rotationHeader && String(record.status || "").toLowerCase() === "submitted")
      .map(parentIdForLoadedRecord)
      .filter(Boolean)
  );
  const submittedGlobalBlockMenuEvidence = new Map();
  const putSubmittedGlobalBlockMenu = (record, index, key) => {
    if (!key || !record.menuConcept) return;
    const blockId = blockIdFromRecord(record);
    const next = {
      menu: record.menuConcept,
      freshness: loadedRecordFreshness(record, index),
      rank: blockRecordRank(record, blockId),
      index,
    };
    const current = submittedGlobalBlockMenuEvidence.get(key);
    if (shouldReplaceBlockEvidence(next, current)) {
      submittedGlobalBlockMenuEvidence.set(key, next);
    }
  };
  normalizedRecordCandidates
    .filter((record) => isGlobalBlockRecord(record) && String(record.status || "").toLowerCase() === "submitted")
    .forEach((record, index) => {
      const parentId = parentIdForLoadedRecord(record) || rotationRecordParentId(record.week, record.district, record.cafe);
      const blockId = blockIdFromRecord(record);
      const canonicalBlockId = blockId ? makeDatabaseRecordId(parentId, "global", blockId) : "";
      [record.recordId, record.globalBlockId, canonicalBlockId, evidenceKey(record, blockId)].filter(Boolean).forEach((key) => putSubmittedGlobalBlockMenu(record, index, key));
    });
  const submittedGlobalBlockMenus = new Map(Array.from(submittedGlobalBlockMenuEvidence.entries()).map(([key, value]) => [key, value.menu]));
  const submittedBlockMenuForRecord = (record) => {
    const parentId = parentIdForLoadedRecord(record) || rotationRecordParentId(record.week, record.district, record.cafe);
    const blockId = blockIdFromRecord(record);
    const canonicalBlockId = blockId ? makeDatabaseRecordId(parentId, "global", blockId) : "";
    return submittedGlobalBlockMenus.get(record.globalBlockId)
      || submittedGlobalBlockMenus.get(record.recordId)
      || submittedGlobalBlockMenus.get(canonicalBlockId)
      || submittedGlobalBlockMenus.get(evidenceKey(record, blockId))
      || "";
  };
  const matchesSubmittedBlockMenu = (record) => {
    const submittedMenu = submittedBlockMenuForRecord(record);
    if (!submittedMenu) return true;
    if (!record.menuConcept) return true;
    return normalizeItemName(record.menuConcept) === normalizeItemName(submittedMenu);
  };
  const normalizedRecords = normalizedRecordCandidates.filter((record) => {
    if (record.recordType === SMARTSHEET_RECORD_TYPES.rotationHeader) return true;
    const parentId = parentIdForLoadedRecord(record);
    if (!submittedParentIds.has(parentId) || !parentsWithSubmittedChildren.has(parentId)) return true;
    if (
      isGlobalSelectionRecord(record)
      && submittedBlockMenuForRecord(record)
    ) {
      return matchesSubmittedBlockMenu(record);
    }
    return String(record.status || "").toLowerCase() === "submitted";
  });
  const menuEvidence = new Map();
  const authoritativeBlockMenus = new Map();
  const addAuthoritativeBlockMenu = (record, index = 0) => {
    if (!isGlobalBlockRecord(record) || !record.menuConcept) return;
    const blockId = blockIdFromRecord(record);
    if (!blockId && !hasBlockIdentity(record)) return;
    const key = evidenceKey(record, blockId);
    const next = { menu: record.menuConcept, freshness: loadedRecordFreshness(record, index), rank: blockRecordRank(record, blockId), index };
    const current = authoritativeBlockMenus.get(key);
    if (shouldReplaceBlockEvidence(next, current)) {
      authoritativeBlockMenus.set(key, next);
    }
  };
  const addMenuEvidence = (record) => {
    if (!isGlobalRecord(record) || !record.menuConcept) return;
    const blockId = blockIdFromRecord(record);
    if (record.recordType === SMARTSHEET_RECORD_TYPES.globalBlock && !blockId && !hasBlockIdentity(record)) return;
    const key = evidenceKey(record, blockId);
    const weight = record.recordType === SMARTSHEET_RECORD_TYPES.globalSelection && record.itemName
      ? 1
      : record.recordType === SMARTSHEET_RECORD_TYPES.globalBlock
        ? 10
        : 0;
    if (!weight) return;
    const bucket = menuEvidence.get(key) || new Map();
    bucket.set(record.menuConcept, (bucket.get(record.menuConcept) || 0) + weight);
    menuEvidence.set(key, bucket);
  };
  const authoritativeBlockMenuFor = (record, blockId = "") => authoritativeBlockMenus.get(evidenceKey(record, blockId))?.menu || "";
  const preferredMenuFor = (record, blockId = "") => {
    const authoritative = authoritativeBlockMenuFor(record, blockId);
    if (authoritative) return authoritative;
    const bucket = menuEvidence.get(evidenceKey(record, blockId));
    if (!bucket) return "";
    return Array.from(bucket.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] || "";
  };

  normalizedRecords.forEach(addAuthoritativeBlockMenu);
  normalizedRecords.forEach(addMenuEvidence);

  // Pilot component rows may legitimately come from a fallback station. Resolve the
  // selected primary station before rebuilding slots so backend row order cannot
  // promote a component's station to the rotation-level reference station.
  const pilotReferenceStations = new Map();
  normalizedRecords.forEach((record) => {
    if (!usesNessieReferencePicker(record.district, record.cafe, record.week, record.menuConcept)) return;
    if (blockIdFromRecord(record)) return;
    const station = record.stationSubConcept || "";
    if (!station) return;
    const key = rotationKey(record.week, record.district, record.cafe);
    if (record.recordType === SMARTSHEET_RECORD_TYPES.globalBlock) {
      pilotReferenceStations.set(key, station);
      return;
    }
    if (
      record.recordType === SMARTSHEET_RECORD_TYPES.globalSelection
      && record.selectionType === SMARTSHEET_SELECTION_TYPES.entree
      && !pilotReferenceStations.has(key)
    ) {
      pilotReferenceStations.set(key, station);
    }
  });
  const pilotReferenceStationFor = (record) => pilotReferenceStations.get(rotationKey(record.week, record.district, record.cafe)) || "";

  normalizedRecords.forEach((record) => {
    if (!record.week || !record.district || !record.cafe) return;
    const key = rotationKey(record.week, record.district, record.cafe);
    const rotation = ensureRotation(key);

    if (record.recordType === SMARTSHEET_RECORD_TYPES.rotationHeader) {
      rotation.status = mergeStatus(rotation.status, record.status);
      rotation.submittedBy = record.submittedBy || rotation.submittedBy || "";
      rotation.submittedAt = record.submittedAt || rotation.submittedAt || "";
      rotation.updatedAt = record.updatedAt || rotation.updatedAt || "";
      rotation.roxannePopUp = {
        global: Boolean(record.roxannePopUpGlobal),
        carvery: Boolean(record.roxannePopUpCarvery),
      };
      rotation.deliMenu = record.deliMenu || rotation.deliMenu || "";
      return;
    }

    if (record.recordType === SMARTSHEET_RECORD_TYPES.globalBlock) {
      const blockId = blockIdFromRecord(record);
      if (blockId) {
        const currentBlock = rotation.globalBlocks[blockId] || blankGlobalBlock();
        const authoritativeMenu = authoritativeBlockMenuFor(record, blockId);
        const preferredMenu = preferredMenuFor(record, blockId);
        rotation.globalBlocks[blockId] = {
          ...currentBlock,
          menu: authoritativeMenu || record.menuConcept || preferredMenu || currentBlock.menu || "",
          station: currentBlock.station || record.stationSubConcept || ""
        };
      } else {
        if (!isSplitGlobalCafe(record.cafe)) {
          rotation.menu = preferredMenuFor(record) || rotation.menu || record.menuConcept || "";
          rotation.station = pilotReferenceStationFor(record) || rotation.station || record.stationSubConcept || "";
        }
      }
      rotation.status = mergeStatus(rotation.status, record.status);
      const currentPromo = normalizePromotionOverride(rotation.promotionOverride);
      rotation.promotionOverride = normalizePromotionOverride({
        ...currentPromo,
        enabled: currentPromo.enabled || Boolean(record.promotionOverrideEnabled),
        name: record.promotionName || currentPromo.name,
        days: (record.promotionDays || []).length ? record.promotionDays : currentPromo.days,
      });
      return;
    }

    if (record.recordType === SMARTSHEET_RECORD_TYPES.uploadedItem) {
      const stationKey = record.stationKey || "unmatched";
      rotation.uploadedLtos[stationKey] = rotation.uploadedLtos[stationKey] || [];
      if (record.itemName && !rotation.uploadedLtos[stationKey].includes(record.itemName)) rotation.uploadedLtos[stationKey].push(record.itemName);
      return;
    }

    if (record.recordType === SMARTSHEET_RECORD_TYPES.globalSelection || record.recordType === SMARTSHEET_RECORD_TYPES.stationSelection) {
      // Selection rows can restore submitted state when the header row is missing or delayed.
      rotation.status = mergeStatus(rotation.status, record.status);
      rotation.submittedBy = record.submittedBy || rotation.submittedBy || "";
      rotation.submittedAt = record.submittedAt || rotation.submittedAt || "";
      rotation.updatedAt = record.updatedAt || rotation.updatedAt || "";
    }

    if (!record.itemName) return;
    const index = Math.max(0, (record.slotNumber || 1) - 1);

    if (record.stationKey === "promotion") {
      const promo = normalizePromotionOverride({
        ...rotation.promotionOverride,
        enabled: rotation.promotionOverride?.enabled || true,
        name: rotation.promotionOverride?.name || record.menuConcept || "Promotion Override",
      });
      const selections = promotionSelections(promo);
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.entree) putFreshSlot(record, selections.entrees, index, record.itemName, ["promotion", "entree"]);
      else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.side) putFreshSlot(record, selections.sides, index, record.itemName, ["promotion", "side"]);
      else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.extension) putFreshSlot(record, selections.extensions, index, record.itemName, ["promotion", "extension"]);
      rotation.promotionOverride = normalizePromotionOverride({ ...promo, selections });
      return;
    }

    if (record.stationKey === "global" || isGlobalSelectionRecord(record)) {
      const blockId = blockIdFromRecord(record);
      if (blockId) {
        const authoritativeMenu = authoritativeBlockMenuFor(record, blockId);
        if (authoritativeMenu && !matchesSubmittedBlockMenu(record)) return;
        const block = rotation.globalBlocks[blockId] || blankGlobalBlock();
        block.menu = authoritativeMenu || record.menuConcept || preferredMenuFor(record, blockId) || block.menu || "";
        block.station = block.station || record.stationSubConcept || "";
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.entree) putFreshSlot(record, block.entrees, index, record.itemName, ["global", blockId, "entree"]);
        else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.side) putFreshSlot(record, block.sides, index, record.itemName, ["global", blockId, "side"]);
        else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.subRecipe) putFreshSlot(record, block.subRecipes, index, record.itemName, ["global", blockId, "subRecipe"]);
        else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.extension) putFreshSlot(record, block.extensions, index, record.itemName, ["global", blockId, "extension"]);
        rotation.globalBlocks[blockId] = block;
        return;
      }
      if (isSplitGlobalCafe(record.cafe)) return;
      const authoritativeMenu = authoritativeBlockMenuFor(record);
      rotation.menu = preferredMenuFor(record) || rotation.menu || record.menuConcept || "";
      rotation.station = pilotReferenceStationFor(record) || rotation.station || record.stationSubConcept || "";
      const pilotReferenceId = usesNessieReferencePicker(record.district, record.cafe, record.week, record.menuConcept || rotation.menu)
        ? referenceIdForLoadedSelection({ menu: record.menuConcept || rotation.menu, station: record.stationSubConcept || rotation.station, mrn: record.mrn, portion: record.portion, itemName: record.itemName })
        : "";
      const loadedItem = pilotReferenceId || record.itemName;
      if (pilotReferenceId && record.selectionType === SMARTSHEET_SELECTION_TYPES.side && index >= rotation.sides.length) {
        rotation.sides = [...rotation.sides, ...Array(index - rotation.sides.length + 1).fill("")];
      }
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.entree) putFreshSlot(record, rotation.entrees, index, loadedItem, ["global", "base", "entree"]);
      else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.side) putFreshSlot(record, rotation.sides, index, loadedItem, ["global", "base", "side"]);
      else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.subRecipe) putFreshSlot(record, rotation.subRecipes, index, loadedItem, ["global", "base", "subRecipe"]);
      else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.extension) putFreshSlot(record, rotation.extensions, index, loadedItem, ["global", "base", "extension"]);
      return;
    }

    if (record.stationKey === "grill") {
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.regionalSpecial) rotation.grill.regionalSpecial = record.itemName;
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.locationSpotlight) {
        if (index === 0) rotation.grill.regionalSpecial = record.itemName;
        else rotation.grill.locationSpotlight = record.itemName;
      }
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.grillPromo) {
        rotation.grill.promoActive = true;
        rotation.grill.promoItem = record.itemName;
      }
      return;
    }

    if (record.stationKey === "wok") {
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.wokEntree) putSlot(rotation.ltos.wokEntrees, index, record.itemName);
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.wokSide) putSlot(rotation.ltos.wokSides, index, record.itemName);
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.wokBase) putSlot(rotation.ltos.wokBase, index, record.itemName);
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.wokSubRecipe) putSlot(rotation.ltos.wokSubRecipes, index, record.itemName);
      return;
    }

    if (record.stationKey === "mobyPopUp" || record.stationKey === "mobyPopUpPromotion") {
      const isPromo = record.stationKey === "mobyPopUpPromotion";
      const target = isPromo
        ? normalizeMobyPopUpPromotionOverride({
            ...rotation.mobyPopUpPromotionOverride,
            enabled: true,
            name: record.promotionName || rotation.mobyPopUpPromotionOverride?.name || record.menuConcept || "",
            days: (record.promotionDays || []).length ? record.promotionDays : rotation.mobyPopUpPromotionOverride?.days
          })
        : normalizeMobyPopUp(rotation.mobyPopUp);
      const selections = isPromo ? target.selections : target;
      if (record.selectionType === SMARTSHEET_SELECTION_TYPES.menuName) {
        if (!isPromo) selections.menu = record.menuConcept || record.itemName;
      } else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.entree) putFreshSlot(record, selections.entrees, index, record.itemName, [record.stationKey, "entree"]);
      else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.side) putFreshSlot(record, selections.sides, index, record.itemName, [record.stationKey, "side"]);
      else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.subRecipe) putFreshSlot(record, selections.subRecipes, index, record.itemName, [record.stationKey, "subRecipe"]);
      else if (record.selectionType === SMARTSHEET_SELECTION_TYPES.extension) putFreshSlot(record, selections.extensions, index, record.itemName, [record.stationKey, "extension"]);
      if (isPromo) rotation.mobyPopUpPromotionOverride = normalizeMobyPopUpPromotionOverride({ ...target, selections });
      else rotation.mobyPopUp = normalizeMobyPopUp(selections);
      return;
    }

    if (record.stationKey === "carveryPromotion") {
      const promo = normalizeCarveryPromotionOverride({
        ...rotation.carveryPromotionOverride,
        enabled: true,
        name: record.promotionName || rotation.carveryPromotionOverride?.name || record.menuConcept || "",
        days: (record.promotionDays || []).length ? record.promotionDays : rotation.carveryPromotionOverride?.days,
      });
      if (record.selectionType !== SMARTSHEET_SELECTION_TYPES.menuName) {
        const field = carveryFieldForSelection(record.selectionType, index);
        if (field) promo.selections[field] = record.itemName;
      }
      rotation.carveryPromotionOverride = normalizeCarveryPromotionOverride(promo);
      return;
    }

    if (record.stationKey === "carvery") {
      const field = carveryFieldForSelection(record.selectionType, index);
      if (field) rotation.carvery[field] = record.itemName;
      return;
    }

    if (["streetBeets", "commissaryEverest", "lotusWp", "stationTakeover"].includes(record.stationKey)) {
      const custom = cloneCustomStations(rotation.customStations);
      const setCustomSlot = (stationKey, field, targetIndex = index) => {
        const values = [...(custom[stationKey]?.[field] || [])];
        if (targetIndex >= 0 && targetIndex < values.length) values[targetIndex] = record.itemName;
        custom[stationKey] = { ...custom[stationKey], [field]: values };
      };
      const setStreetBeetsSlot = (field) => {
        const values = [...(custom.streetBeets[field] || [])];
        if (index >= 0 && index < values.length) values[index] = record.itemName;
        const calorieValues = [...(custom.streetBeets.calories?.[field] || [])];
        if (record.calories && index >= 0 && index < calorieValues.length) calorieValues[index] = record.calories;
        custom.streetBeets = { ...custom.streetBeets, [field]: values, calories: { ...custom.streetBeets.calories, [field]: calorieValues } };
      };
      if (record.stationKey === "streetBeets") {
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.entree) setStreetBeetsSlot("entrees");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.side) setStreetBeetsSlot("sides");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.subRecipe) setStreetBeetsSlot("subRecipes");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.extension) setStreetBeetsSlot("extensions");
      }
      if (record.stationKey === "commissaryEverest") {
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.menuName) custom.commissaryEverest.menu = record.itemName;
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.entree) setCustomSlot("commissaryEverest", "entrees");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.hotSide) setCustomSlot("commissaryEverest", "hotSides");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.coldSide) setCustomSlot("commissaryEverest", "coldSides");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.riceDish) setCustomSlot("commissaryEverest", "riceDishes");
      }
      if (record.stationKey === "lotusWp") {
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.entree) setCustomSlot("lotusWp", "entrees");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.side) setCustomSlot("lotusWp", "sides");
      }
      if (record.stationKey === "stationTakeover") {
        custom.stationTakeover.active = true;
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.menuName) custom.stationTakeover.menu = record.itemName;
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.entree) setCustomSlot("stationTakeover", "entrees");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.side) setCustomSlot("stationTakeover", "sides");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.subRecipe) setCustomSlot("stationTakeover", "subRecipes");
        if (record.selectionType === SMARTSHEET_SELECTION_TYPES.extension) setCustomSlot("stationTakeover", "extensions");
      }
      rotation.customStations = custom;
      return;
    }

    if (rotation.ltos[record.stationKey]) {
      putSlot(rotation.ltos[record.stationKey], index, record.itemName);
      if (record.stationKey === "soup") rotation.soupRouting[index] = { roxanne: Boolean(record.roxanneSoup), brazil: Boolean(record.brazilSoup) };
    }
  });

  const nitroRotationKeys = new Set(
    normalizedRecords
      .filter((record) => record.cafe === "Nitro")
      .map((record) => rotationKey(record.week, record.district, record.cafe))
  );
  nitroRotationKeys.forEach((key) => {
    const rotation = grouped[key];
    if (!rotation?.menu) return;
    nitroGlobalBlockLayout().forEach(({ id }) => {
      const block = getRotationGlobalBlock(rotation, id);
      if (!block.menu && !blockHasSelections(block)) return;
      rotation.globalBlocks[id] = alignNitroBlockToMenu(block, rotation.menu, rotation.station);
    });
  });

  Object.entries(grouped).forEach(([key, rotation]) => {
    if (isSplitGlobalCafe(rotation.cafe)) {
      activeSplitGlobalBlockIds(rotation.cafe, rotation.week).forEach((blockId) => {
        const submittedMenu = submittedGlobalBlockMenus.get(`${key}|${blockId}`);
        if (!submittedMenu) return;
        const currentBlock = rotation.globalBlocks?.[blockId] || blankGlobalBlock();
        const currentMenu = normalizeItemName(currentBlock.menu);
        const authoritativeMenu = normalizeItemName(submittedMenu);
        rotation.globalBlocks[blockId] = currentMenu && currentMenu !== authoritativeMenu
          ? blankGlobalBlock(submittedMenu, currentBlock.station || "")
          : { ...currentBlock, menu: submittedMenu };
      });
    }
    grouped[key] = normalizeSplitGlobalBlocksForWeek(rotation, rotation.cafe, rotation.week);
  });

  return grouped;
}

const getItemIdentity = (row) =>
  row.item ||
  row.recipeName ||
  row.displayName ||
  row.shortName ||
  row["Recipe Name"] ||
  row["Short Name"] ||
  "";

const normalizeItemName = (value = "") => String(value || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, " ").trim();
const getItemAliases = (row) => [
  row.item,
  row.recipeName,
  row.displayName,
  row.shortName,
  row["Recipe Name"],
  row["Short Name"]
].map(normalizeItemName).filter(Boolean);

const getDisplayName = (row) => titleCase(row.displayName || row.shortName || row.item || row.recipeName || row["Recipe Name"] || "");
const getMenuName = (row) => row.menu || row.menuName || row["Menu Name"] || "";
const getStationName = (row) => row.station || row.stationName || row["Station"] || "";
const getPrice = (row) => row.price ?? row.sellPrice ?? row["Sell Price"] ?? null;
const getTrueCost = (row) => row.trueCost ?? row.itemCostWithWaste ?? row["Item + Waste Cost"] ?? row["Recipe Cost"] ?? row.recipeCost ?? null;
const getNumericValue = (...values) => {
  for (const raw of values) {
    const value = Number(String(raw ?? "").replace(/[^0-9.]/g, ""));
    if (Number.isFinite(value) && value > 0) return value;
  }
  return null;
};
const getCalories = (row) => {
  const value = getNumericValue(
    row.calories,
    row.calorie,
    row.kcal,
    row.kCal,
    row.energyCalories,
    row.caloriesPerServing,
    row.nutritionCalories,
    row.Calories,
    row["Calories"],
    row["Calories."],
    row["Calories Per Serving"],
    row["Calories per Serving"],
    row["kcal"],
    row["Kcal"],
    row["Energy (kcal)"],
    row["Energy Calories"]
  );
  if (value == null) return null;
  return Math.round(value / 5) * 5;
};
const getSuggestedRetailPrice = (row) => {
  const raw = row.suggestedRetailPrice ?? row.retailPrice ?? row.suggestedPrice ?? row.price ?? row.sellPrice ?? row["Suggested Retail Price"] ?? row["Retail Price"] ?? row["Sell Price"] ?? null;
  const value = Number(String(raw ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(value) && value > 0 ? value : null;
};
const getCategory = (row) => String(row.category || row.itemType || row["Item Type"] || row.classification || "").toLowerCase();
const getPlannerSelectorGroup = (row) => String(row.plannerSelectorGroup || row.selectorGroup || "").toLowerCase();
const isGlobalMenuOption = (menu = "") =>
  /^AMZ\+RA:/i.test(menu) ||
  !/Cafe Express|Carvery|Fish Market|Fresh Five|Grill Core|Pizzas? & Flatbreads?|Soup/i.test(menu);
const allowsSubConcept = (menu = "") => /Street Eats/i.test(menu);
const NOODLE_MENU_PATTERN = /noodle|wok|ramen|pho|lo mein|yakisoba|udon|soba/i;
const GLOBAL_MENU_ROWS_CACHE = new Map();
const SUB_CONCEPT_OPTIONS_CACHE = new Map();
const STATION_POOL_CACHE = new Map();
const BEST_ROW_BY_NAME_CACHE = new Map();
let MENUWORKS_ITEMS = [];

function resetMenuWorksCaches(rows = []) {
  MENUWORKS_ITEMS = Array.isArray(rows) ? rows : [];
  GLOBAL_MENU_ROWS_CACHE.clear();
  SUB_CONCEPT_OPTIONS_CACHE.clear();
  STATION_POOL_CACHE.clear();
  BEST_ROW_BY_NAME_CACHE.clear();
  POTATO_SIDES_CACHE = null;
  CARVERY_HOT_SIDES_CACHE = null;
  CARVERY_COLD_SIDES_CACHE = null;
}
let POTATO_SIDES_CACHE = null;
let CARVERY_HOT_SIDES_CACHE = null;
let CARVERY_COLD_SIDES_CACHE = null;
const globalMenuRows = (menu = "", station = "") => {
  const key = `${menu}|${station}`;
  if (!GLOBAL_MENU_ROWS_CACHE.has(key)) {
    GLOBAL_MENU_ROWS_CACHE.set(key, MENUWORKS_ITEMS.filter((row) => getMenuName(row) === menu && (!allowsSubConcept(menu) || !station || getStationName(row) === station)));
  }
  return GLOBAL_MENU_ROWS_CACHE.get(key);
};
const mobyPopUpMenuOptions = (globalMenus = []) => Array.from(new Set([...globalMenus, "AMZ: Carvery"])).sort();
const mobyPopUpMenuRows = (menu = "") => globalMenuRows(menu);
const allMobyPopUpRows = () => MENUWORKS_ITEMS.filter((row) => isGlobalMenuOption(getMenuName(row)) || getMenuName(row) === "AMZ: Carvery");
const subConceptOptionsForMenu = (menu = "") => {
  if (!allowsSubConcept(menu)) return [];
  if (!SUB_CONCEPT_OPTIONS_CACHE.has(menu)) {
    SUB_CONCEPT_OPTIONS_CACHE.set(menu, Array.from(new Set(MENUWORKS_ITEMS.filter((row) => getMenuName(row) === menu).map((row) => getStationName(row)).filter(Boolean))).sort());
  }
  return SUB_CONCEPT_OPTIONS_CACHE.get(menu);
};
const noodleMenuOptions = () =>
  Array.from(new Set(MENUWORKS_ITEMS
    .filter((row) => NOODLE_MENU_PATTERN.test(`${getMenuName(row)} ${getStationName(row)} ${getItemIdentity(row)}`))
    .map((row) => getMenuName(row))
    .filter(Boolean)))
    .sort()
    .map((menu) => ({ item: menu, displayName: menu, menu: "Day 1 Noodle Station", station: "Noodles", category: "entree", dataSource: "planner-menu-option" }));
const getDescription = (row) =>
  row.enticingDescription ||
  row.description ||
  row["Enticing Description"] ||
  row.ingredientsCommonName ||
  row.ingredients ||
  row.menuItemNotes ||
  "";
const isEnhancedMenuWorksRow = (row) => /enhanced|menuworks-truth|menuworks-user-upload/i.test(String(row.dataSource || ""));
const getAllergens = (row) => {
  if (row.allergenDetails && typeof row.allergenDetails === "object") {
    return Object.entries(row.allergenDetails)
      .filter(([, value]) => /yes|contains|at risk/i.test(String(value || "").trim()))
      .map(([allergen, value]) => String(value).toLowerCase().includes("at risk") ? `${allergen} (At Risk)` : allergen)
      .join(", ");
  }
  if (Array.isArray(row.allergens) && row.allergens.length) return row.allergens.join(", ");
  if (typeof row.allergens === "string" && row.allergens.trim()) return row.allergens;
  if (typeof row.allergenSummary === "string" && row.allergenSummary.trim()) {
    return row.allergenSummary
      .split(",")
      .map((value) => value.replace(/^contains\s+/i, "").trim())
      .filter(Boolean)
      .join(", ");
  }
  if (typeof row["Allergens"] === "string" && row["Allergens"].trim()) return row["Allergens"];
  return "";
};
const isAllergenDataMissing = (row) => !getAllergens(row) && !isEnhancedMenuWorksRow(row);
const isSourceDetailMissing = (row) => !getDescription(row) || isAllergenDataMissing(row);
const stationAnchorId = (stationKey) => `station-section-${stationKey}`;
const stationLabel = (cafe, stationKey) => {
  if (cafe === "Doppler" && stationKey === "global") return "Wok Xahn";
  if (cafe === "Day 1" && stationKey === "grill") return "Adelaide's";
  return STATION_LABELS[stationKey] || stationKey;
};

function getDiet(row) {
  const normalize = (value) => {
    if (Array.isArray(value)) return value.join(" ");
    if (typeof value === "boolean") return value ? "true" : "";
    return String(value || "");
  };

  const combined = [
    row.veganTag,
    row.vegetarianTag,
    row.vegan,
    row.vegetarian,
    row.diet,
    row.dietTag,
    row.dietary,
    row.dietaryTags,
    row.smartTags,
    row.tags,
    row.attributes,
    row.dietaryPreference,
    row.dietaryPreferences,
    row.menuTags,
    row.itemTags,
    row.smartTagNames,
    row.itemAttributes
  ].map(normalize).filter(Boolean).join(" ").toLowerCase();

  const name = String(getItemIdentity(row)).toLowerCase();
  const description = String(getDescription(row)).toLowerCase();
  const text = `${name} ${description}`;

  if (row.vegan === true || combined.includes("vegan") || combined.includes("plant-based") || combined.includes("plant based")) return "Vegan";
  if (row.vegetarian === true || combined.includes("vegetarian")) return "Vegetarian";
  if (text.includes("vegan") || text.includes("plant-based") || text.includes("plant based")) return "Vegan";
  if (text.includes("vegetarian")) return "Vegetarian";
  return "";
}

function uniqueRows(rows) {
  return uniqueOptionRows(rows);
}

function uniqueOptionRows(rows) {
  const byName = new Map();
  rows.filter(Boolean).forEach((row) => {
    const key = normalizeItemName(getDisplayName(row) || getItemIdentity(row));
    if (!key) return;
    const current = byName.get(key);
    if (!current || itemDetailScore(row) > itemDetailScore(current)) {
      byName.set(key, row);
    }
  });
  return Array.from(byName.values()).sort((a, b) => getDisplayName(a).localeCompare(getDisplayName(b)));
}

function isPriced(row) {
  return getPrice(row) != null && !Number.isNaN(Number(getPrice(row)));
}

function isEntree(row) {
  const price = Number(getPrice(row));
  const category = getCategory(row);
  return category.includes("entree") || category.includes("entrée") || category.includes("plate") || category.includes("main") || row?.requiresSides === true || price >= 8.75;
}

function isSide(row) {
  const price = Number(getPrice(row));
  const category = getCategory(row);
  return category.includes("side") || (row?.canBeSideChoice === true && !isEntree(row)) || (!category.includes("extension") && !isEntree(row) && isPriced(row) && price <= 3.75);
}

function isSubRecipe(row) {
  const category = getCategory(row);
  const text = `${getItemIdentity(row)} ${getStationName(row)} ${row?.recipeCategory || ""}`.toLowerCase();
  return category.includes("sub") || (getPrice(row) == null && /sauce|dressing|aioli|salsa|spread|dip|broth|condiment/.test(text));
}

function isExtension(row) {
  const text = `${getItemIdentity(row)} ${getMenuName(row)} ${getStationName(row)}`.toLowerCase();
  const category = getCategory(row);
  return category.includes("extension") || /cookie|cake|dessert|lassi|beverage|drink|chips|salsa|guacamole|queso/.test(text);
}

function normalizeImportedStation(stationName = "") {
  const value = String(stationName).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (/wok|global|xhan|xahn/.test(value)) return "global";
  if (/zanes|zane|salad/.test(value)) return "salad";
  if (/pizza|flatbread/.test(value)) return "pizza";
  if (/sandwich|deli/.test(value)) return "deli";
  if (/adelaide|adelaides|grill/.test(value)) return "grill";
  if (/fish/.test(value)) return "fishMarket";
  if (/carvery|carve/.test(value)) return "carvery";
  if (/fresh|five|\$5/.test(value)) return "freshFive";
  if (/soup|chili|bisque|chowder/.test(value)) return "soup";
  return "unmatched";
}

function makeUploadedItem(name) {
  return {
    id: `uploaded-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    menu: "Uploaded Week at a Glance",
    station: "Week at a Glance",
    item: name,
    mrn: "—",
    portion: "—",
    price: null,
    trueCost: null,
    category: "uploaded",
    enticingDescription: "Imported from Week at a Glance report. Match to MenuWorks database for full cost, description, and allergen detail.",
    allergens: ""
  };
}

function makeCustomStationItem(name, { station = "Custom Station", category = "custom", calories = "", selectionGroup = "" } = {}) {
  return {
    ...makeUploadedItem(name),
    station,
    category,
    calories,
    __selectionGroup: selectionGroup,
    enticingDescription: "Chef-entered rotation item. Use the typed name and calories for operational coverage, then match to source detail when available."
  };
}

function makePlanningOption(name, { menu = "Planner Requested Item", station = "Manual Option", category = "entree" } = {}) {
  return {
    id: `planner-${String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    menu,
    station,
    item: name,
    displayName: name,
    mrn: "pending",
    portion: "pending",
    price: null,
    trueCost: null,
    category,
    enticingDescription: "Planner requested option. Add MenuWorks cost, description, and allergen detail when available.",
    allergens: "",
    dataSource: "planner-requested-option"
  };
}

function categorize(items) {
  const rows = uniqueRows(items);
  return {
    entrees: rows.filter((row) => isPriced(row) && isEntree(row)),
    sides: rows.filter((row) => isPriced(row) && isSide(row)),
    subRecipes: rows.filter((row) => isSubRecipe(row)),
    extensions: rows.filter((row) => isPriced(row) && isExtension(row))
  };
}

function textForRow(row) {
  return `${getMenuName(row)} ${getStationName(row)} ${getItemIdentity(row)} ${row.enticingDescription || ""} ${row.description || ""}`.toLowerCase();
}

function isCarveryMainRow(row) {
  const menu = getMenuName(row).toLowerCase();
  const station = getStationName(row).toLowerCase();
  if (!menu.includes("carvery")) return false;
  if (/sandwich|panini|wrap|deli/.test(station)) return false;
  return /premium mains|vegetarian mains/.test(station);
}

function isGrillSpotlightRow(row) {
  const menu = getMenuName(row).toLowerCase();
  const station = getStationName(row).toLowerCase();
  return menu === "amz: grill core" && /location spotlights|regional spotlights|^spotlights$/.test(station);
}

function stationPool(stationKey) {
  if (STATION_POOL_CACHE.has(stationKey)) return STATION_POOL_CACHE.get(stationKey);
  const carveryRequestedProteins = [
    "Lemon Brined Turkey",
    "Crispy Pork Belly",
    "Seared Steelhead Trout",
    "Char Siu Pork",
    "Grilled Flank Steak"
  ].map((name) => makePlanningOption(name, { menu: "AMZ: Carvery", station: "Premium Mains", category: "entree" }));
  const carveryRequestedVegetables = [
    "Grilled Vegetables",
    "Charred Broccoli",
    "Roasted Carrots",
    "Charred Green Beans",
    "Roasted Cauliflower",
    "Grilled Asparagus",
    "Roasted Brussels Sprouts"
  ].map((name) => makePlanningOption(name, { menu: "AMZ: Carvery", station: "Vegetable Carvery", category: "side" }));
  const saladRequestedOptions = [
    "Baja Crunch Salad"
  ].map((name) => makePlanningOption(name, { menu: "AMZ: Fresh Five", station: "Salad LTOs", category: "entree" }));
  const all = MENUWORKS_ITEMS.filter(Boolean);
  const carveryRows = all.filter((row) => getMenuName(row) === "AMZ: Carvery");
  const carverySelectorRows = (group) => carveryRows.filter((row) => getPlannerSelectorGroup(row) === group);
  const byMenu = (needle) => all.filter((row) => getMenuName(row).toLowerCase().includes(needle));
  const byStation = (needle) => all.filter((row) => getStationName(row).toLowerCase().includes(needle));
  const byMenuPattern = (regex) => all.filter((row) => regex.test(getMenuName(row)));
  const byStationPattern = (regex) => all.filter((row) => regex.test(getStationName(row)));
  const byText = (regex) => all.filter((row) => regex.test(textForRow(row)));
  const scoped = (strictRows, fallbackRows = []) => uniqueOptionRows(strictRows.length ? strictRows : fallbackRows);
  const cafeExpressSalads = all.filter((row) => getMenuName(row) === "AMZ: Cafe Express Curated Salads" && /curated salads/i.test(getStationName(row)));
  const cafeExpressSandwiches = all.filter((row) => getMenuName(row) === "AMZ: Cafe Express Curated Sandwiches" && /curated sandwiches/i.test(getStationName(row)));
  const deliCoreSandwiches = all.filter((row) => getMenuName(row) === "AMZ: Deli Core" && isEntree(row));
  const grillSpotlights = all.filter((row) => isGrillSpotlightRow(row) && isEntree(row));
  const freshFiveRows = all.filter((row) => getMenuName(row) === "AMZ: Fresh Five");
  const freshFiveStationRows = (stationName) => freshFiveRows.filter((row) => getStationName(row).toLowerCase() === stationName.toLowerCase());
  const freshFiveEntrees = uniqueOptionRows([
    ...freshFiveStationRows("Deli").filter((row) => isEntree(row)),
    ...freshFiveStationRows("Grill").filter((row) => isEntree(row)),
    ...freshFiveStationRows("Salad").filter((row) => isEntree(row))
  ]);
  const freshFiveSides = uniqueOptionRows(freshFiveStationRows("Sides").filter((row) => isSide(row)));
  const cafeExpressSoups = uniqueOptionRows(all.filter((row) => getMenuName(row) === "AMZ: Cafe Express Soup"));
  const asianGlobalRows = scoped(
    [
      ...byMenuPattern(/asia|asian|bibimb|korean|japanese|thai|wok|lotus|pho|ramen|teriyaki|curry|indian|tikka|gochujang|xahn/i),
      ...byStationPattern(/asia|asian|bibimb|korean|japanese|thai|wok|lotus|pho|ramen|teriyaki|curry|indian|tikka|gochujang|xahn/i)
    ],
    byText(/bibimb|gochujang|korean|japanese|thai|wok|lotus|pho|ramen|teriyaki|curry|tikka|noodle|rice/)
  );

  const pools = {
    salad: uniqueOptionRows([
      ...cafeExpressSalads.filter((row) => isEntree(row)),
      ...saladRequestedOptions
    ]),
    pizza: scoped([...byMenuPattern(/pizza|flatbread/i), ...byStationPattern(/pizza|flatbread/i)], byText(/pizza|flatbread/)).filter((row) => isEntree(row)),
    deli: uniqueOptionRows([
      ...cafeExpressSandwiches.filter((row) => isEntree(row)),
      ...deliCoreSandwiches,
      ...freshFiveStationRows("Deli").filter((row) => isEntree(row)),
    ]),
    fishMarket: scoped([...byMenuPattern(/fish market/i), ...byStationPattern(/fish market/i)])
      .filter((row) => (getMenuName(row).toLowerCase().includes("fish market") || getStationName(row).toLowerCase().includes("fish market")) && isEntree(row)),
    grillSpotlight: scoped(grillSpotlights, byText(/burger|sandwich|wrap|hot dog|cod|salmon|steelhead/)).filter((row) => isEntree(row)),
    freshFive: freshFiveEntrees,
    freshFiveSides,
    deliFreshFive: uniqueOptionRows(freshFiveStationRows("Deli").filter((row) => isEntree(row))),
    grillFreshFive: uniqueOptionRows(freshFiveStationRows("Grill").filter((row) => isEntree(row))),
    saladFreshFive: uniqueOptionRows([
      ...freshFiveStationRows("Salad").filter((row) => isEntree(row)),
      ...saladRequestedOptions
    ]),
    soup: cafeExpressSoups,
    wokEntrees: scoped([...byMenu("wok"), ...byStation("wok")], byText(/wok|stir fry|stir-fry|orange peel|sweet and sour|huli huli/)).filter((row) => isEntree(row)),
    wokSides: scoped([...byMenu("wok"), ...byStation("wok")], byText(/lo mein|fried rice|green beans|carrots|gai lan|slaw/)).filter((row) => isSide(row)),
    wokBase: scoped([...byMenu("wok"), ...byStation("wok")], byText(/rice|noodle|lo mein|base/)).filter((row) => isSide(row) || /rice|noodle|base/i.test(getItemIdentity(row))),
    wokSubRecipes: uniqueOptionRows(all.filter((row) => isSubRecipe(row))),
    lotusEntrees: uniqueOptionRows(asianGlobalRows.filter((row) => isEntree(row))),
    lotusSides: uniqueOptionRows(asianGlobalRows.filter((row) => isSide(row))),
    carveryProtein: uniqueOptionRows([
      ...scoped(carveryRows.filter(isCarveryMainRow), byText(/beef|chicken|pork|turkey|salmon|steelhead|trout|tofu|protein|pork belly|flank steak|char siu|char sui/)).filter((row) => isEntree(row) && !/sandwich|reuben|panini|wrap/i.test(`${getItemIdentity(row)} ${getStationName(row)}`)),
      ...carveryRequestedProteins
    ]),
    carveryVegetable: uniqueOptionRows(carverySelectorRows("carvery-rotating-vegetable").length ? carverySelectorRows("carvery-rotating-vegetable") : carveryRequestedVegetables),
    carveryHotSide: uniqueOptionRows(carverySelectorRows("carvery-hot-side")),
    carveryColdSide: uniqueOptionRows(carverySelectorRows("carvery-cold-side")),
    carverySide: uniqueOptionRows(carveryRows.filter((row) => isSide(row)))
  };

  const pool = pools[stationKey] || [];
  if (pool.length) {
    STATION_POOL_CACHE.set(stationKey, pool);
    return pool;
  }

  if (stationKey === "soup") {
    STATION_POOL_CACHE.set(stationKey, []);
    return [];
  }

  if (["freshFive", "grillFreshFive", "saladFreshFive", "salad", "pizza", "deli", "fishMarket", "soup"].includes(stationKey)) {
    const fallback = uniqueOptionRows(all.filter((row) => isEntree(row) || isSide(row)));
    STATION_POOL_CACHE.set(stationKey, fallback);
    return fallback;
  }

  const fallback = uniqueOptionRows(all);
  STATION_POOL_CACHE.set(stationKey, fallback);
  return fallback;
}

function stationSlots(cafe, stationKey) {
  const override = {
    Doppler: { pizza: 2, deli: 1 },
    Dawson: { freshFive: 5 },
    Nessie: { freshFive: 5 },
    Cricket: { deli: 6, freshFive: 5 },
    Moby: { deli: 4, salad: 4, freshFive: 2 },
    Commissary: { deli: 4, salad: 3, freshFive: 2 },
    Atlas: { freshFive: 2 },
    Frontier: { freshFive: 2 },
    Nitro: { pizza: 3 },
    Astra: { freshFive: 2 },
    Grace: { freshFive: 2, salad: 2 },
    Sonic: { freshFive: 2, salad: 5, deli: 4 },
    Bingo: { fishMarket: 2, salad: 2, grillFreshFive: 2, saladFreshFive: 1 },
    Blueshift: { salad: 5, deli: 4, fishMarket: 2, freshFive: 2 },
    Eclipse: { freshFive: 2 }
  }[cafe]?.[stationKey];

  if (override) return override;
  if (stationKey === "fishMarket") return 1;
  if (stationKey === "soup") return 10;
  if (["salad", "pizza", "deli"].includes(stationKey)) return 2;
  if (["grillFreshFive", "saladFreshFive"].includes(stationKey)) return 1;
  if (stationKey === "freshFive") return 5;
  return 1;
}

const WEEKDAY_OPTIONS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const GLOBAL_CYCLE_DAY_OPTIONS = [...WEEKDAY_OPTIONS, "Next Monday", "Next Tuesday"];

function cafeHasGlobalStation(cafe = "") {
  return (CAFE_STATION_CONFIG[cafe] || []).includes("global");
}

function defaultPromotionSelections() {
  return { entrees: ["", "", ""], sides: ["", "", ""], extensions: ["", ""] };
}

function blankCarverySelections() {
  return {
    protein1: "",
    protein2: "",
    vegetable1: "",
    vegetable2: "",
    vegetable3: "",
    starch: "",
    hotSide1: "",
    coldSide1: "",
    coldSide2: ""
  };
}

function promotionSelections(promo = {}) {
  const selections = promo.selections || {};
  return {
    entrees: [...(selections.entrees || []), "", "", ""].slice(0, 3),
    sides: [...(selections.sides || []), "", "", ""].slice(0, 3),
    extensions: [...(selections.extensions || []), ""].slice(0, 2),
  };
}

function normalizePromotionOverride(promo = {}) {
  return {
    enabled: Boolean(promo.enabled),
    name: promo.name || "",
    days: (promo.days || []).filter((day) => WEEKDAY_OPTIONS.includes(day)),
    selections: promotionSelections(promo),
  };
}

function normalizeCarveryPromotionOverride(promo = {}) {
  return {
    enabled: Boolean(promo.enabled),
    name: promo.name || "",
    days: (promo.days || []).filter((day) => WEEKDAY_OPTIONS.includes(day)),
    selections: {
      ...blankCarverySelections(),
      ...(promo.selections || {})
    }
  };
}

function carveryPromotionIsActive(promo = {}) {
  const normalized = normalizeCarveryPromotionOverride(promo);
  return Boolean(normalized.enabled && normalized.name.trim() && normalized.days.length);
}

function promotionIsActive(promo = {}) {
  const normalized = normalizePromotionOverride(promo);
  return Boolean(normalized.enabled && normalized.name.trim() && normalized.days.length);
}

function promotionDaySet(promo = {}) {
  return new Set(normalizePromotionOverride(promo).days);
}

function promotionCoversWeek(promo = {}) {
  const days = promotionDaySet(promo);
  return promotionIsActive(promo) && WEEKDAY_OPTIONS.every((day) => days.has(day));
}

function blockWeekdays(blockInfo = {}) {
  return (blockInfo.days || []).filter((day) => WEEKDAY_OPTIONS.includes(day));
}

function promotionCoversBlock(promo = {}, blockInfo = {}) {
  const days = blockWeekdays(blockInfo);
  const promoDays = promotionDaySet(promo);
  return promotionIsActive(promo) && days.length > 0 && days.every((day) => promoDays.has(day));
}

function remainingBlockWeekdays(blockInfo = {}, promo = {}) {
  const promoDays = promotionDaySet(promo);
  return blockWeekdays(blockInfo).filter((day) => !promoDays.has(day));
}

function dayListLabel(days = []) {
  if (!days.length) return "Promotion days";
  if (days.length === 1) return days[0];
  if (days.length === 2) return `${days[0]} + ${days[1]}`;
  return `${days[0]}-${days[days.length - 1]}`;
}

function globalCycleConfig(cafe, week = "") {
  if (cafe === "Nitro") {
    return {
      title: "Nitro Thursday-Wednesday Global Cycle",
      summary: "Nitro changes Global every Thursday. Monday through Wednesday carry over from the prior Thursday cycle; Thursday starts the next cycle through the following Wednesday.",
      chips: [
        { label: "Mon-Wed", note: "carryover", tone: "indigo" },
        { label: "Thu-Wed", note: "new cycle", tone: "sky" },
      ],
      blockType: "Thursday Cycle",
      days: "Thursday, Friday, Next Monday, Next Tuesday, Next Wednesday",
      startedPreviousWeek: true,
      continuesNextWeek: true,
      nextWeekCarryoverDays: "Next Monday, Next Tuesday, Next Wednesday",
    };
  }
  if (isWedTuesGlobalCafe(cafe)) {
    const cafeName = cafe || "This cafe";
    return {
      title: `${cafeName} Wednesday–Tuesday Global Cycle`,
      summary: `${cafeName} changes Global every Wednesday. Monday and Tuesday are carryover from the prior Wednesday cycle; Wednesday starts the next cycle through the following Tuesday.`,
      chips: [
        { label: "Mon + Tue", note: "carryover", tone: "indigo" },
        { label: "Wed–Tue", note: "new cycle", tone: "sky" },
      ],
      blockType: "Wednesday Cycle",
      days: "Wednesday, Thursday, Friday, Next Monday, Next Tuesday",
      startedPreviousWeek: true,
      continuesNextWeek: true,
      nextWeekCarryoverDays: "Next Monday, Next Tuesday",
    };
  }
  if (isSplitGlobalCafe(cafe)) {
    const fridayConnectsToMonday = splitGlobalFridayCarriesToNextMonday(cafe, week);
    const cafeName = cafe || "This cafe";
    return fridayConnectsToMonday
      ? {
          title: `${cafeName} 2-Day Global Cycle`,
          summary: `${cafeName} changes Global every two business days. This is the alternating week where Friday connects to the following Monday.`,
          chips: [
            { label: "Mon + Tue", note: "block 1", tone: "sky" },
            { label: "Wed + Thu", note: "block 2", tone: "sky" },
            { label: "Fri + Mon", note: "carryover", tone: "indigo" },
          ],
          blockType: "Two-Day",
          days: "Monday, Tuesday | Wednesday, Thursday | Friday, Next Monday",
          startedPreviousWeek: false,
          continuesNextWeek: true,
          nextWeekCarryoverDays: "Next Monday",
        }
      : {
          title: `${cafeName} 2-Day Global Cycle`,
          summary: `${cafeName} changes Global every two business days. This is the alternating recovery week: Monday carries from last Friday, then Tuesday-Wednesday and Thursday-Friday are the selectable blocks.`,
          chips: [
            { label: "Mon", note: "carryover", tone: "indigo" },
            { label: "Tue + Wed", note: "block 1", tone: "sky" },
            { label: "Thu + Fri", note: "block 2", tone: "sky" },
          ],
          blockType: "Two-Day",
          days: "Monday carryover | Tuesday, Wednesday | Thursday, Friday",
          startedPreviousWeek: true,
          continuesNextWeek: false,
          nextWeekCarryoverDays: "",
        };
  }
  return {
    title: "Weekly Global Cycle",
    summary: "This café uses one Global menu for the selected week unless a promotion override is needed.",
    chips: [{ label: "Mon–Fri", note: "weekly", tone: "sky" }],
    blockType: "Weekly",
    days: "Monday, Tuesday, Wednesday, Thursday, Friday",
    startedPreviousWeek: false,
    continuesNextWeek: false,
    nextWeekCarryoverDays: "",
  };
}

function cycleChipClass(tone) {
  if (tone === "indigo") return "bg-indigo-50 border-indigo-200 text-indigo-800";
  if (tone === "purple") return "bg-purple-50 border-purple-200 text-purple-800";
  if (tone === "amber") return "bg-amber-50 border-amber-200 text-amber-800";
  return "bg-sky-50 border-sky-200 text-sky-800";
}

function updateArrayToggle(values = [], value) {
  return values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
}

function blankGlobalBlock(menu = "", station = "") {
  return { menu, station, entrees: ["", "", ""], sides: ["", "", "", ""], subRecipes: ["", "", "", ""], extensions: ["", ""] };
}

function reInventGlobalBlockLayout(week = "") {
  return splitGlobalBlockLayout("Re:Invent", week);
}

function splitGlobalBlockLayout(cafe, week = "") {
  const cafeName = cafe || "This cafe";
  if (isReInventHolidayClosedWeek(cafe, week)) {
    return [
      { id: "monTue", title: "Monday + Tuesday", days: ["Monday", "Tuesday"], readOnly: false, help: `Select the ${cafeName} Global menu for Monday and Tuesday.` },
      { id: "wedThu", title: "Wednesday + Thursday", days: ["Wednesday", "Thursday"], readOnly: false, help: `Select the ${cafeName} Global menu for Wednesday and Thursday.` },
      { id: "friClosed", title: "Friday Closed", days: ["Friday"], readOnly: true, closed: true, help: "Closed for the observed July 4 holiday. No Friday menu selection is required." },
    ];
  }
  const fridayCarriesToNextMonday = splitGlobalFridayCarriesToNextMonday(cafe, week);
  return fridayCarriesToNextMonday
    ? [
        { id: "monTue", title: "Monday + Tuesday", days: ["Monday", "Tuesday"], readOnly: false, help: `Select the ${cafeName} Global menu for Monday and Tuesday.` },
        { id: "wedThu", title: "Wednesday + Thursday", days: ["Wednesday", "Thursday"], readOnly: false, help: `Select the ${cafeName} Global menu for Wednesday and Thursday.` },
        { id: "friCarry", title: "Friday", days: ["Friday", "Next Monday"], readOnly: false, continuesNextWeek: true, help: `Select Friday's ${cafeName} Global. This carries into the following Monday.` },
      ]
    : [
        { id: "monCarry", title: "Monday", days: ["Monday"], readOnly: true, startedPreviousWeek: true, help: `Information only. Monday continues from the prior Friday ${cafeName} Global once data is loaded.` },
        { id: "tueWed", title: "Tuesday + Wednesday", days: ["Tuesday", "Wednesday"], readOnly: false, help: `Select the ${cafeName} Global menu for Tuesday and Wednesday.` },
        { id: "thuFri", title: "Thursday + Friday", days: ["Thursday", "Friday"], readOnly: false, help: `Select the ${cafeName} Global menu for Thursday and Friday.` },
      ];
}

function activeReInventBlockIds(week = "") {
  return activeSplitGlobalBlockIds("Re:Invent", week);
}

function activeSplitGlobalBlockIds(cafe, week = "") {
  return new Set(splitGlobalBlockLayout(cafe, week).map((block) => block.id));
}

function normalizeSplitGlobalBlocksForWeek(rotation = EMPTY_ROTATION, cafe = rotation.cafe || "", week = rotation.week || "") {
  if (promotionCoversWeek(rotation.promotionOverride)) {
    return {
      ...rotation,
      menu: "",
      station: "",
      entrees: [...EMPTY_ROTATION.entrees],
      sides: [...EMPTY_ROTATION.sides],
      subRecipes: [...EMPTY_ROTATION.subRecipes],
      extensions: [...EMPTY_ROTATION.extensions],
      globalBlocks: {}
    };
  }
  if (!isSplitGlobalCafe(cafe)) return rotation;
  const activeBlockIds = activeSplitGlobalBlockIds(cafe, week || rotation.week || "");
  if (!activeBlockIds.size) return rotation;
  const nextBlocks = {};
  Object.entries(rotation.globalBlocks || {}).forEach(([blockId, block]) => {
    if (blockId === "noodles" || !SPLIT_GLOBAL_BLOCK_IDS.has(blockId) || activeBlockIds.has(blockId)) {
      nextBlocks[blockId] = block;
    }
  });
  return { ...rotation, globalBlocks: nextBlocks };
}

function nitroGlobalBlockLayout() {
  return [
    { id: "nitroMonTue", title: "Thursday + Friday Proteins", days: ["Thursday", "Friday"], help: "Select the Global item mix Nitro runs when this cycle starts on Thursday." },
    { id: "nitroWedFri", title: "Next Monday + Wednesday Proteins", days: ["Next Monday", "Next Tuesday", "Next Wednesday"], help: "Select the Global item mix Nitro carries into Monday through Wednesday of the following displayed week." }
  ];
}

function menuBlockMeta(blockId) {
  if (blockId === "noodles") return { label: "Noodle Station", type: "Secondary Global", days: "Monday, Tuesday, Wednesday, Thursday, Friday" };
  const splitBlock = splitGlobalBlockLayout("Re:Invent", "Jun 29, 2026 - Jul 3, 2026").find((block) => block.id === blockId) || splitGlobalBlockLayout("Re:Invent", "Jul 6, 2026 - Jul 10, 2026").find((block) => block.id === blockId);
  if (splitBlock) return { label: splitBlock.title, type: splitBlock.continuesNextWeek ? "Two-Day Carryover" : "Two-Day", days: splitBlock.days.join(", ") };
  const nitroBlock = nitroGlobalBlockLayout().find((block) => block.id === blockId);
  if (nitroBlock) return { label: nitroBlock.title, type: "Nitro Same-Menu Split", days: nitroBlock.days.join(", ") };
  return { label: titleCase(blockId), type: "Additional Global", days: "" };
}

function blockComplete(block) {
  return Boolean(block?.menu && (block?.entrees || []).filter(Boolean).length >= 1);
}

function getRotationGlobalBlock(rotation, blockId) {
  return rotation.globalBlocks?.[blockId] || blankGlobalBlock();
}

function splitGlobalEditableBlocks(layout = []) {
  return layout.filter((block) => !block.readOnly && !block.closed);
}

function splitGlobalMenuOptionsForBlock(menuOptions = [], rotation = {}, layout = [], blockId = "") {
  const currentMenu = getRotationGlobalBlock(rotation, blockId).menu || "";
  const currentKey = normalizeItemName(currentMenu);
  const usedByOtherBlocks = new Set(
    splitGlobalEditableBlocks(layout)
      .filter((block) => block.id !== blockId)
      .map((block) => normalizeItemName(getRotationGlobalBlock(rotation, block.id).menu))
      .filter(Boolean)
  );
  return menuOptions.filter((menu) => {
    const key = normalizeItemName(menu);
    return !key || key === currentKey || !usedByOtherBlocks.has(key);
  });
}

function clearDuplicateSplitGlobalMenus(globalBlocks = {}, layout = [], changedBlockId = "", selectedMenu = "") {
  const selectedKey = normalizeItemName(selectedMenu);
  if (!selectedKey) return globalBlocks;
  const editableIds = new Set(splitGlobalEditableBlocks(layout).map((block) => block.id));
  return Object.fromEntries(Object.entries(globalBlocks || {}).map(([blockId, block]) => {
    if (blockId === changedBlockId || !editableIds.has(blockId) || normalizeItemName(block?.menu) !== selectedKey) {
      return [blockId, block];
    }
    return [blockId, blankGlobalBlock()];
  }));
}

function duplicateSplitGlobalMenuIssues(rotation = {}, cafe = "", week = "") {
  if (!isSplitGlobalCafe(cafe)) return [];
  const seen = new Map();
  splitGlobalEditableBlocks(splitGlobalBlockLayout(cafe, week)).forEach((blockInfo) => {
    const block = getRotationGlobalBlock(rotation, blockInfo.id);
    const key = normalizeItemName(block.menu);
    if (!key) return;
    const entry = seen.get(key) || { menu: block.menu, labels: [] };
    entry.labels.push(blockInfo.title);
    seen.set(key, entry);
  });
  return Array.from(seen.values())
    .filter((entry) => entry.labels.length > 1)
    .map((entry) => `${entry.menu} in ${entry.labels.join(" and ")}`);
}

function blockHasSelections(block = {}) {
  return ["entrees", "sides", "subRecipes", "extensions"].some((key) => (block?.[key] || []).some(Boolean));
}

const SPLIT_GLOBAL_BLOCK_IDS = new Set(["monTue", "wedThu", "friCarry", "monCarry", "tueWed", "thuFri", "friClosed"]);
const REINVENT_GLOBAL_BLOCK_IDS = SPLIT_GLOBAL_BLOCK_IDS;
const SPLIT_GLOBAL_DISPLAY_ORDER = ["monCarry", "monTue", "tueWed", "wedThu", "thuFri", "friCarry", "friClosed"];

function reInventMenuLabel(rotation = {}, week = "") {
  return splitGlobalMenuLabel(rotation, "Re:Invent", week);
}

function splitGlobalMenuLabel(rotation = {}, cafe = "", week = "") {
  const persistedBlocks = persistedSplitGlobalBlocks(rotation, cafe, week);
  const activeMenus = persistedBlocks.map(([, block]) => block?.menu).filter(Boolean);
  if (activeMenus.length) return Array.from(new Set(activeMenus)).join(" / ");
  const entries = Object.entries(rotation.globalBlocks || {}).filter(([blockId, block]) => SPLIT_GLOBAL_BLOCK_IDS.has(blockId) && block?.menu);
  const savedMenus = entries.map(([, block]) => block.menu).filter(Boolean);
  return savedMenus.length ? Array.from(new Set(savedMenus)).join(" / ") : "";
}

function reInventSummaryBlockLabels(rotation = {}, week = rotation?.week || "") {
  return splitGlobalSummaryBlockLabels(rotation, "Re:Invent", week);
}

function summaryBlockFromSaved(blockId, block, title = "") {
  const meta = menuBlockMeta(blockId);
  return {
    id: blockId,
    title: title || meta.label,
    menu: block?.menu || "Not selected",
    isPending: !block?.menu,
    isCarryover: Boolean(blockId === "friCarry" || blockId === "monCarry" || blockId === "thuFri"),
  };
}

function promotionSummaryBlock(rotation = {}) {
  const promo = normalizePromotionOverride(rotation.promotionOverride);
  if (!promotionIsActive(promo)) return null;
  return {
    id: "promotion",
    title: dayListLabel(promo.days),
    menu: promo.name || "Promotion Override",
    isPending: false,
    isCarryover: false,
    isPromotion: true,
  };
}

function splitGlobalSummaryBlockLabels(rotation = {}, cafe = "", week = rotation?.week || "") {
  const promoBlock = promotionSummaryBlock(rotation);
  const persistedBlocks = persistedSplitGlobalBlocks(rotation, cafe, week);
  const persistedById = new Map(persistedBlocks);
  const layoutBlocks = splitGlobalBlockLayout(cafe, week).map((blockInfo) => {
    if (promotionCoversBlock(rotation.promotionOverride, blockInfo)) return null;
    if (blockInfo.closed) {
      return {
        id: blockInfo.id,
        title: blockInfo.title,
        menu: "Closed for July 4 observance",
        isPending: false,
        isCarryover: false,
        isClosed: true,
      };
    }
    const block = blockInfo.readOnly
      ? carryoverGlobalBlock(rotation.previousRotation || {}, "friCarry")
      : (blockHasSelections(getRotationGlobalBlock(rotation, blockInfo.id)) || getRotationGlobalBlock(rotation, blockInfo.id)?.menu
        ? getRotationGlobalBlock(rotation, blockInfo.id)
        : persistedById.get(blockInfo.id) || getRotationGlobalBlock(rotation, blockInfo.id));
    const menu = block?.menu || (blockInfo.readOnly ? "Carryover pending" : "Not selected");
    return {
      id: blockInfo.id,
      title: blockInfo.title,
      menu,
      isPending: !block?.menu,
      isCarryover: Boolean(blockInfo.readOnly || blockInfo.continuesNextWeek),
    };
  }).filter(Boolean);
  const blocks = promoBlock ? [promoBlock, ...layoutBlocks] : layoutBlocks;
  if (blocks.some((block) => !block.isPending || block.isClosed)) return blocks;
  const savedBlocks = persistedBlocks
    .slice()
    .sort(([a], [b]) => SPLIT_GLOBAL_DISPLAY_ORDER.indexOf(a) - SPLIT_GLOBAL_DISPLAY_ORDER.indexOf(b))
    .map(([blockId, block]) => summaryBlockFromSaved(blockId, block));
  return promoBlock ? [promoBlock, ...savedBlocks] : savedBlocks;
}

function persistedSplitGlobalBlocks(rotation = {}, cafe = "", week = rotation?.week || "") {
  const entries = Object.entries(rotation.globalBlocks || {})
    .filter(([blockId, block]) => SPLIT_GLOBAL_BLOCK_IDS.has(blockId) && blockId !== "noodles" && (block?.menu || blockHasSelections(block)));
  const activeBlockIds = activeSplitGlobalBlockIds(cafe, week || rotation.week || "");
  const activeEntries = entries.filter(([blockId]) => activeBlockIds.has(blockId));
  const activeWithSelections = activeEntries.filter(([, block]) => blockHasSelections(block));
  if (activeWithSelections.length) return activeWithSelections;
  if (activeEntries.length) return activeEntries;
  if (activeBlockIds.size || isSplitGlobalCafe(cafe)) return [];
  const savedWithSelections = entries.filter(([, block]) => blockHasSelections(block));
  if (savedWithSelections.length) return savedWithSelections;
  return entries;
}

function wedTuesGlobalSummaryBlockLabels(rotation = {}, previousRotation = EMPTY_ROTATION) {
  const promoBlock = promotionSummaryBlock(rotation);
  const carryover = carryoverGlobalBlock(previousRotation);
  const currentBlock = dopplerCurrentGlobalBlock(rotation);
  const blocks = [
    {
      id: "dopplerMonTue",
      title: "Monday + Tuesday",
      menu: carryover?.menu || "Carryover pending",
      isPending: !carryover?.menu,
      isCarryover: true,
    },
    {
      id: "dopplerWedFri",
      title: "Wednesday-Friday",
      menu: currentBlock?.menu || "Not selected",
      isPending: !currentBlock?.menu,
      isCarryover: false,
    },
  ];
  return promoBlock ? [promoBlock, ...blocks.filter((block) => !promotionCoversBlock(rotation.promotionOverride, { days: block.id === "dopplerMonTue" ? ["Monday", "Tuesday"] : ["Wednesday", "Thursday", "Friday"] }))] : blocks;
}

function nitroGlobalSummaryBlockLabels(rotation = {}, previousRotation = EMPTY_ROTATION) {
  const promoBlock = promotionSummaryBlock(rotation);
  const carryover = carryoverGlobalBlock(previousRotation);
  const blocks = [
    {
      id: "nitroMonWedCarryover",
      title: "Monday-Wednesday",
      menu: carryover?.menu || "Carryover pending",
      isPending: !carryover?.menu,
      isCarryover: true,
    },
    {
      id: "nitroThuFri",
      title: "Thursday + Friday",
      menu: rotation.menu || "Not selected",
      isPending: !rotation.menu,
      isCarryover: false,
    },
  ];
  return promoBlock ? [promoBlock, ...blocks.filter((block) => !promotionCoversBlock(rotation.promotionOverride, { days: block.id === "nitroMonWedCarryover" ? ["Monday", "Tuesday", "Wednesday"] : ["Thursday", "Friday"] }))] : blocks;
}

function rotationSummaryBlockLabels(rotation = {}, cafe = rotation?.cafe || "", week = rotation?.week || "", previousRotation = rotation?.previousRotation || EMPTY_ROTATION) {
  if (!cafeHasGlobalStation(cafe)) return [];
  const dawsonOverride = rotation.__dawsonMobyGlobalOverride;
  if (cafe === "Moby" && dawsonOverride) {
    return [{
      id: "dawsonMobyGlobalOverride",
      title: dawsonOverride.kind === "promotion"
        ? `Dawson Moby Promo - ${dayListLabel(dawsonOverride.days)}`
        : "Dawson Moby Pop-Up - Tuesday-Thursday",
      menu: dawsonOverride.menu,
    }];
  }
  if (isSplitGlobalCafe(cafe)) return splitGlobalSummaryBlockLabels({ ...rotation, previousRotation }, cafe, week);
  if (cafe === "Nitro") return nitroGlobalSummaryBlockLabels(rotation, previousRotation);
  if (isWedTuesGlobalCafe(cafe)) return wedTuesGlobalSummaryBlockLabels(rotation, previousRotation);
  const promoBlock = promotionSummaryBlock(rotation);
  if (promoBlock) return promotionCoversWeek(rotation.promotionOverride) ? [promoBlock] : [promoBlock, { id: "weekly", title: "Standard Global", menu: rotation.menu || "Not selected", isPending: !rotation.menu }];
  return [];
}

function cardSummaryBlockLabels(rotation = {}, cafe = rotation?.cafe || "", week = rotation?.week || "", previousRotation = rotation?.previousRotation || EMPTY_ROTATION) {
  const blocks = rotationSummaryBlockLabels(rotation, cafe, week, previousRotation);
  if (blocks.length) return blocks;
  if (!cafeHasGlobalStation(cafe)) {
    return isSubmittedRotation(rotation) ? [{ id: "stationLocked", title: "Stations", menu: "Selections locked" }] : [];
  }
  const menu = rotationMenuLabel(rotation, cafe, week);
  return menu ? [{ id: "fullWeek", title: "Monday - Friday", menu }] : [];
}

function hasNitroSplitBlocks(rotation = {}) {
  return nitroGlobalBlockLayout().some((block) => {
    const value = getRotationGlobalBlock(rotation, block.id);
    return Boolean(value?.menu || blockHasSelections(value));
  });
}

function hydrateNitroBlock(rotation = {}, blockId = "") {
  const block = getRotationGlobalBlock(rotation, blockId);
  if (block.menu || blockHasSelections(block)) return alignNitroBlockToMenu(block, rotation.menu, rotation.station);
  if (!rotation.menu && !blockHasSelections(rotation)) return blankGlobalBlock();
  return {
    menu: rotation.menu || "",
    station: rotation.station || "",
    entrees: rotation.entrees || [...EMPTY_ROTATION.entrees],
    sides: rotation.sides || [...EMPTY_ROTATION.sides],
    subRecipes: rotation.subRecipes || [...EMPTY_ROTATION.subRecipes],
    extensions: rotation.extensions || [...EMPTY_ROTATION.extensions],
  };
}

function alignNitroBlockToMenu(block = {}, menu = "", station = "") {
  if (!menu || !block?.menu || normalizeItemName(block.menu) === normalizeItemName(menu)) return block;
  const validItemNames = new Set(globalMenuRows(menu, station).flatMap((row) => getItemAliases(row)));
  const keepValidValues = (values = []) => values.map((value) => validItemNames.has(normalizeItemName(value)) ? value : "");
  return {
    ...block,
    menu,
    station: station || "",
    entrees: keepValidValues(block.entrees),
    sides: keepValidValues(block.sides),
    subRecipes: keepValidValues(block.subRecipes),
    extensions: keepValidValues(block.extensions),
  };
}

function carryoverGlobalBlock(rotation = {}, preferredBlockId = "") {
  const blocks = rotation.globalBlocks || {};
  const candidates = [preferredBlockId, "friCarry", "thuFri", "monTue", "wedThu", "tueWed"].filter(Boolean);
  for (const blockId of candidates) {
    if (blocks[blockId]?.menu) return blocks[blockId];
  }
  if (rotation.menu) {
    return {
      menu: rotation.menu,
      station: rotation.station || "",
      entrees: rotation.entrees || [],
      sides: rotation.sides || [],
      subRecipes: rotation.subRecipes || [],
      extensions: rotation.extensions || [],
    };
  }
  return blankGlobalBlock();
}

function rotationMenuLabel(rotation = {}, cafe = rotation?.cafe || "", week = rotation?.week || "") {
  if (!cafeHasGlobalStation(cafe)) return "";
  if (cafe === "Moby" && rotation.__dawsonMobyGlobalOverride?.menu) return rotation.__dawsonMobyGlobalOverride.menu;
  if (promotionCoversWeek(rotation.promotionOverride)) return normalizePromotionOverride(rotation.promotionOverride).name || "";
  if (isSplitGlobalCafe(cafe)) return splitGlobalMenuLabel(rotation, cafe, week) || rotation.menu || "";
  if (rotation.menu) return rotation.menu;
  const entries = Object.entries(rotation.globalBlocks || {});
  const blockMenus = entries.map(([, block]) => block?.menu).filter(Boolean);
  return blockMenus.length ? Array.from(new Set(blockMenus)).join(" / ") : "";
}

function isSubmittedRotation(rotation = {}) {
  return String(rotation.status || "").toLowerCase() === "submitted";
}

function hasRotationMenu(rotation = {}) {
  return Boolean(rotationMenuLabel(rotation, rotation.cafe, rotation.week));
}

function hasSubmittedRotationMenu(rotation = {}) {
  return isSubmittedRotation(rotation) && hasRotationMenu(rotation);
}

function submittedSelectedItems(rotation = {}) {
  return isSubmittedRotation(rotation) ? selectedItems(rotation) : [];
}

function potatoSides() {
  if (POTATO_SIDES_CACHE) return POTATO_SIDES_CACHE;
  POTATO_SIDES_CACHE = uniqueRows(MENUWORKS_ITEMS.filter((row) => {
    const name = String(getItemIdentity(row)).toLowerCase();
    return getMenuName(row) === "AMZ: Carvery" && isSide(row) && /potato|potatoes|fries|tots|hash brown|mashed|fingerling|yukon|russet|sweet potato/.test(name);
  }));
  return POTATO_SIDES_CACHE;
}

function carverySideTemperature(row) {
  const text = textForRow(row);
  if (/salad|slaw|coleslaw|cold|chilled|pickle|pickled|crudite|fruit|pasta salad|potato salad|cucumber|tomato salad/.test(text)) return "cold";
  if (/roasted|grilled|sauteed|sautéed|steamed|braised|mashed|fried|fries|tots|hash brown|rice|beans|mac|gratin|warm|hot|baked|vegetable|broccoli|carrot|green bean|cauliflower|brussels|squash|zucchini|asparagus|corn/.test(text)) return "hot";
  return "unknown";
}

function carveryHotSides() {
  if (CARVERY_HOT_SIDES_CACHE) return CARVERY_HOT_SIDES_CACHE;
  CARVERY_HOT_SIDES_CACHE = stationPool("carveryHotSide");
  return CARVERY_HOT_SIDES_CACHE;
}

function carveryColdSides() {
  if (CARVERY_COLD_SIDES_CACHE) return CARVERY_COLD_SIDES_CACHE;
  CARVERY_COLD_SIDES_CACHE = stationPool("carveryColdSide");
  return CARVERY_COLD_SIDES_CACHE;
}

function blankRotation(menu = "", station = "") {
  return {
    ...EMPTY_ROTATION,
    menu,
    station,
    entrees: [...EMPTY_ROTATION.entrees],
    sides: [...EMPTY_ROTATION.sides],
    subRecipes: [...EMPTY_ROTATION.subRecipes],
    extensions: [...EMPTY_ROTATION.extensions],
    grill: { regionalSpecial: "", locationSpotlight: "", promoActive: false, promoItem: "" },
    ltos: Object.fromEntries(Object.entries(EMPTY_ROTATION.ltos).map(([key, values]) => [key, [...values]])),
    carvery: { ...EMPTY_ROTATION.carvery },
    carveryPromotionOverride: normalizeCarveryPromotionOverride(EMPTY_ROTATION.carveryPromotionOverride),
    customStations: cloneCustomStations(),
    uploadedLtos: {},
    promotionOverride: { enabled: false, name: "", days: [], selections: defaultPromotionSelections() },
    globalBlocks: {},
    status: "Draft",
    submittedBy: "",
    updatedAt: "",
    submittedAt: ""
  };
}

function nowStamp() {
  return new Date().toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function stationComplete(rotation, stationKey, cafe = "", week = "") {
  if (stationKey === "global" && isSplitGlobalCafe(cafe)) {
    return splitGlobalBlockLayout(cafe, week)
      .filter((block) => !block.readOnly && !promotionCoversBlock(rotation.promotionOverride, block))
      .every((block) => blockComplete(getRotationGlobalBlock(rotation, block.id)));
  }
  if (stationKey === "global" && cafe === "Nitro") {
    if (promotionCoversWeek(rotation.promotionOverride)) return true;
    if (!hasNitroSplitBlocks(rotation)) return Boolean(rotation.menu && (rotation.entrees || []).filter(Boolean).length >= 1);
    return Boolean(rotation.menu) && nitroGlobalBlockLayout()
      .filter((block) => !promotionCoversBlock(rotation.promotionOverride, block))
      .every((block) => blockComplete(hydrateNitroBlock(rotation, block.id)));
  }
  if (stationKey === "global") {
    if (promotionCoversWeek(rotation.promotionOverride)) return true;
    return Boolean(rotation.menu && (rotation.entrees || []).filter(Boolean).length >= 1);
  }
  if (stationKey === "carvery" && cafe === "Dawson" && rotation.carveryPromotionOverride?.enabled) {
    return carveryPromotionIsActive(rotation.carveryPromotionOverride)
      && carveryPromotionSelectedRows(rotation, { unique: true }).length > 0;
  }
  if (stationKey === "mobyPopUp") {
    if (rotation.mobyPopUpPromotionOverride?.enabled) {
      return mobyPopUpPromotionIsActive(rotation.mobyPopUpPromotionOverride)
        && mobyPopUpPromotionSelectedRows(rotation, { unique: true }).length > 0;
    }
    return Boolean(normalizeMobyPopUp(rotation.mobyPopUp).menu)
      && mobyPopUpSelectedRows(rotation, { unique: true }).length > 0;
  }
  if (stationKey === "deli" && cafe === "Cricket") {
    return ltoSelectedRows(rotation, "deli", { unique: true }).length >= CRICKET_DELI_MIN_SELECTIONS;
  }
  return stationHasAnySelection(rotation, stationKey);
}

function stationHasAnySelection(rotation, stationKey) {
  if (stationKey === "noodles") return blockComplete(getRotationGlobalBlock(rotation, "noodles"));
  if (stationKey === "grill") return grillSelectedRows(rotation, { unique: true }).length > 0;
  if (["salad", "pizza", "deli", "fishMarket", "freshFive", "grillFreshFive", "saladFreshFive", "soup"].includes(stationKey)) return ltoSelectedRows(rotation, stationKey, { unique: true }).length > 0;
  if (["streetBeets", "commissaryEverest", "lotusWp", "stationTakeover"].includes(stationKey)) return customStationSelectedRows(rotation, stationKey, { unique: true }).length > 0;
  if (stationKey === "wok") return wokSelectedRows(rotation, { unique: true }).length > 0;
  if (stationKey === "carvery") return carverySelectedRows(rotation, { unique: true }).length > 0;
  if (stationKey === "mobyPopUp") return (rotation.mobyPopUpPromotionOverride?.enabled ? mobyPopUpPromotionSelectedRows(rotation, { unique: true }) : mobyPopUpSelectedRows(rotation, { unique: true })).length > 0;
  return false;
}

function rotationRequirements(rotation, cafe, week = "") {
  const stationKeys = cafeStationsForWeek(cafe, week);
  const requiresGlobal = stationKeys.includes("global") && cafe !== "Nessie";
  const globalReady = !requiresGlobal || stationComplete(rotation, "global", cafe, week);
  const optionalStations = optionalStationKeys(cafe);
  const incompleteStations = stationKeys.filter((stationKey) => stationKey !== "global" && !optionalStations.has(stationKey) && !stationComplete(rotation, stationKey, cafe, week));
  return {
    requiresGlobal,
    globalReady,
    incompleteStations,
    canSubmit: globalReady && incompleteStations.length === 0
  };
}

function optionalStationKeys(cafe = "") {
  const optionalStations = new Set(["soup"]);
  if (cafe === "Doppler") optionalStations.add("pizza");
  if (cafe === "Astra") optionalStations.add("grill");
  return optionalStations;
}

function conflictControlledRows(district, rows) {
  if (DUPLICATE_MENU_ALLOWED_DISTRICTS.has(district)) return [];
  const groups = MENU_CONFLICT_GROUPS[district];
  if (!groups?.length) return rows;
  const controlledCafes = new Set(groups.flatMap((group) => group.cafes));
  return rows.filter((row) => controlledCafes.has(row.cafe));
}

function menuConflictCounts(rows) {
  return rows.reduce((acc, row) => {
    if (!isSubmittedRotation(row)) return acc;
    const menu = rotationMenuLabelForDuplicateReporting(row);
    if (!menu || isDuplicateMenuAllowed(row.district, menu)) return acc;
    acc[menu] = (acc[menu] || 0) + 1;
    return acc;
  }, {});
}

function menuConflictNote(district, cafe) {
  const group = (MENU_CONFLICT_GROUPS[district] || []).find((entry) => entry.cafes.includes(cafe));
  return group?.note || "This Global Menu is already selected by another cafe in the same district/week.";
}

function cafeUsesMenuConflictRule(district, cafe, copiedFrom = "") {
  if (DUPLICATE_MENU_ALLOWED_DISTRICTS.has(district)) return false;
  const groups = MENU_CONFLICT_GROUPS[district];
  if (!groups?.length) return true;
  return groups.some((group) => group.cafes.includes(cafe) || (copiedFrom && group.cafes.includes(copiedFrom)));
}

function rowHasMenuConflict(row, conflictMenus) {
  if (!isSubmittedRotation(row)) return false;
  const menu = rotationMenuLabelForDuplicateReporting(row);
  if (!menu || !cafeUsesMenuConflictRule(row.district, row.cafe, row.copiedFrom)) return false;
  const count = conflictMenus[`${row.district}|${menu}`] ?? conflictMenus[menu] ?? 0;
  return count > 1;
}

function menuConflictCountForCandidate(district, rows, candidateCafe, candidateMenu) {
  if (!candidateMenu || !cafeUsesMenuConflictRule(district, candidateCafe)) return 0;
  if (isDuplicateMenuAllowed(district, candidateMenu)) return 0;
  const submittedMatches = conflictControlledRows(district, rows).filter((row) => {
    if (!isSubmittedRotation(row) || row.cafe === candidateCafe) return false;
    return rotationMenuLabelForDuplicateReporting(row) === candidateMenu;
  }).length;
  return submittedMatches + 1;
}

function rotationMenuLabelForDuplicateReporting(rotation = {}) {
  if (!rotation.__dawsonMobyGlobalOverride) return rotationMenuLabel(rotation, rotation.cafe, rotation.week) || rotation.menu || "";
  const ownRotation = { ...rotation };
  delete ownRotation.__dawsonMobyGlobalOverride;
  return rotationMenuLabel(ownRotation, ownRotation.cafe, ownRotation.week) || ownRotation.menu || "";
}

function rotationRequirementIssues(requirements, cafe, { menu = "", duplicateMenuCount = 0, conflictNote = "", rotation = {}, week = "" } = {}) {
  const issues = [];
  if (!requirements.globalReady) {
    issues.push("Select a Global Menu and at least one Global entree.");
  }
  if (requirements.incompleteStations.length > 0) {
    issues.push(`Complete each required station: ${requirements.incompleteStations.map((stationKey) => stationRequirementLabel(cafe, stationKey)).join(", ")}.`);
  }
  if (menu && duplicateMenuCount > 1) {
    const otherCount = duplicateMenuCount - 1;
    issues.push(`${menu} is already selected by ${otherCount} other cafe${otherCount === 1 ? "" : "s"}. ${conflictNote} Choose a different Global Menu or clear the duplicate before submitting.`);
  }
  const duplicateSplitMenus = duplicateSplitGlobalMenuIssues(rotation, cafe, week);
  if (duplicateSplitMenus.length) {
    issues.push(`Choose a different Global Menu for each ${cafe} split block. Duplicate: ${duplicateSplitMenus.join("; ")}.`);
  }
  return issues;
}

function stationRequirementLabel(cafe, stationKey) {
  if (cafe === "Cricket" && stationKey === "deli") return `Deli LTOs (${CRICKET_DELI_MIN_SELECTIONS} distinct selections required)`;
  return `${stationLabel(cafe, stationKey)} (at least 1 selection)`;
}

function leadershipRead(rows, conflictMenus) {
  const declared = rows.filter(hasSubmittedRotationMenu).length;
  const missing = rows.filter((row) => !hasSubmittedRotationMenu(row)).map((row) => row.cafe);
  const conflicts = rows.filter((row) => rowHasMenuConflict(row, conflictMenus));
  const parts = [`${declared} of ${rows.length} cafés have a Global declaration.`];
  if (missing.length) parts.push(`${missing.join(", ")} still need to submit.`);
  if (conflicts.length) parts.push(`${conflicts.length} café${conflicts.length === 1 ? " has" : "s have"} duplicate menu flags.`);
  if (!missing.length && !conflicts.length) parts.push("No immediate leadership follow-up is showing for this week.");
  return parts.join(" ");
}

function itemDetailScore(row) {
  return [
    getDescription(row) ? 50 : 0,
    getAllergens(row) ? 40 : 0,
    String(row.dataSource || "").includes("enhanced") ? 25 : 0,
    getPrice(row) != null ? 10 : 0,
    getTrueCost(row) != null ? 10 : 0,
    getCalories(row) != null ? 8 : 0,
    row.mrn || row.MRN ? 5 : 0,
    row.portion || row.Portion ? 5 : 0
  ].reduce((sum, value) => sum + value, 0);
}

function findBestRowForName(name, candidateRows = MENUWORKS_ITEMS) {
  const normalizedName = normalizeItemName(name);
  if (!normalizedName) return null;
  if (candidateRows === MENUWORKS_ITEMS && BEST_ROW_BY_NAME_CACHE.has(normalizedName)) return BEST_ROW_BY_NAME_CACHE.get(normalizedName);
  const matches = candidateRows.filter((row) => getItemAliases(row).includes(normalizedName));
  if (!matches.length) {
    if (candidateRows === MENUWORKS_ITEMS) BEST_ROW_BY_NAME_CACHE.set(normalizedName, null);
    return null;
  }
  const best = [...matches].sort((a, b) => itemDetailScore(b) - itemDetailScore(a))[0];
  if (candidateRows === MENUWORKS_ITEMS) BEST_ROW_BY_NAME_CACHE.set(normalizedName, best);
  return best;
}

function rowsForSelectedNames(names = [], { unique = false, selectionGroup = "", candidateRows = MENUWORKS_ITEMS } = {}) {
  const selectedRows = [];
  const seen = new Set();
  names.filter(Boolean).forEach((name) => {
    const key = normalizeItemName(name);
    if (!key) return;
    if (unique && seen.has(key)) return;
    seen.add(key);
    selectedRows.push({
      ...(findBestRowForName(name, candidateRows) || findBestRowForName(name) || makeUploadedItem(name)),
      __selectionGroup: selectionGroup
    });
  });
  return selectedRows;
}

function uniqueSelectionRows(rows, options) {
  if (!options?.unique) return rows;
  const seen = new Set();
  return rows.filter((row) => {
    const key = normalizeItemName(getItemIdentity(row));
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function selectedRowsFromGlobalBlock(block = {}, options) {
  const candidateRows = globalMenuRows(block.menu, block.station);
  const rows = [
    ...rowsForSelectedNames(block.entrees || [], { ...options, candidateRows, selectionGroup: "entrees" }),
    ...rowsForSelectedNames(block.sides || [], { ...options, candidateRows, selectionGroup: "sides" }),
    ...rowsForSelectedNames(block.subRecipes || [], { ...options, candidateRows, selectionGroup: "subRecipes" }),
    ...rowsForSelectedNames(block.extensions || [], { ...options, candidateRows, selectionGroup: "extensions" })
  ];
  return uniqueSelectionRows(rows, options);
}

function selectedRowsFromPromotionOverride(promo = {}, options = {}) {
  const selections = promotionSelections(promo);
  const rows = [
    ...rowsForSelectedNames(selections.entrees || [], { ...options, selectionGroup: "entrees" }),
    ...rowsForSelectedNames(selections.sides || [], { ...options, selectionGroup: "sides" }),
    ...rowsForSelectedNames(selections.extensions || [], { ...options, selectionGroup: "extensions" })
  ];
  return uniqueSelectionRows(rows, options);
}

function globalSelectedRows(rotation, options) {
  const candidateRows = [...globalMenuRows(rotation.menu, rotation.station), ...foodCostReferenceRows(rotation.menu, rotation.station)];
  const rows = [
    ...rowsForSelectedNames(rotation.entrees || [], { ...options, candidateRows, selectionGroup: "entrees" }),
    ...rowsForSelectedNames(rotation.sides || [], { ...options, candidateRows, selectionGroup: "sides" }),
    ...rowsForSelectedNames(rotation.subRecipes || [], { ...options, candidateRows, selectionGroup: "subRecipes" }),
    ...rowsForSelectedNames(rotation.extensions || [], { ...options, candidateRows, selectionGroup: "extensions" })
  ];
  return uniqueSelectionRows(rows, options);
}

function mobyPopUpSelectedRows(rotation, options = {}) {
  const station = normalizeMobyPopUp(rotation.mobyPopUp);
  const candidateRows = mobyPopUpMenuRows(station.menu);
  return uniqueSelectionRows([
    ...rowsForSelectedNames(station.entrees, { ...options, candidateRows, selectionGroup: "entrees" }),
    ...rowsForSelectedNames(station.sides, { ...options, candidateRows, selectionGroup: "sides" }),
    ...rowsForSelectedNames(station.subRecipes, { ...options, candidateRows, selectionGroup: "subRecipes" }),
    ...rowsForSelectedNames(station.extensions, { ...options, candidateRows, selectionGroup: "extensions" })
  ], options);
}

function mobyPopUpPromotionSelectedRows(rotation, options = {}) {
  const promo = normalizeMobyPopUpPromotionOverride(rotation.mobyPopUpPromotionOverride);
  const station = promo.selections;
  const candidateRows = allMobyPopUpRows();
  return uniqueSelectionRows([
    ...rowsForSelectedNames(station.entrees, { ...options, candidateRows, selectionGroup: "entrees" }),
    ...rowsForSelectedNames(station.sides, { ...options, candidateRows, selectionGroup: "sides" }),
    ...rowsForSelectedNames(station.subRecipes, { ...options, candidateRows, selectionGroup: "subRecipes" }),
    ...rowsForSelectedNames(station.extensions, { ...options, candidateRows, selectionGroup: "extensions" })
  ], options);
}

const mobyPopUpPromotionIsActive = (promo = {}) => {
  const normalized = normalizeMobyPopUpPromotionOverride(promo);
  return normalized.enabled && Boolean(normalized.name.trim()) && normalized.days.length > 0;
};

function dawsonMobyGlobalOverride(rotation = {}, week = rotation?.week || "") {
  if (!isSubmittedRotation(rotation) || !isMobyPopUpActive("Dawson", week)) return null;
  const promo = normalizeMobyPopUpPromotionOverride(rotation.mobyPopUpPromotionOverride);
  if (mobyPopUpPromotionIsActive(promo) && mobyPopUpPromotionSelectedRows(rotation, { unique: true }).length) {
    return {
      kind: "promotion",
      menu: promo.name,
      days: promo.days,
      selections: promo.selections,
      sourceCafe: "Dawson",
    };
  }
  const station = normalizeMobyPopUp(rotation.mobyPopUp);
  if (!station.menu || !mobyPopUpSelectedRows(rotation, { unique: true }).length) return null;
  return {
    kind: "menu",
    menu: station.menu,
    days: MOBY_POP_UP_DAYS,
    selections: station,
    sourceCafe: "Dawson",
  };
}

function dawsonMobyGlobalSelectedRows(override = {}, options = {}) {
  const station = normalizeMobyPopUp(override.selections);
  const candidateRows = override.kind === "promotion" ? allMobyPopUpRows() : mobyPopUpMenuRows(override.menu);
  return uniqueSelectionRows([
    ...rowsForSelectedNames(station.entrees, { ...options, candidateRows, selectionGroup: "entrees" }),
    ...rowsForSelectedNames(station.sides, { ...options, candidateRows, selectionGroup: "sides" }),
    ...rowsForSelectedNames(station.subRecipes, { ...options, candidateRows, selectionGroup: "subRecipes" }),
    ...rowsForSelectedNames(station.extensions, { ...options, candidateRows, selectionGroup: "extensions" }),
  ], options);
}

function projectDawsonMobyGlobal(mobyRotation = {}, dawsonRotation = {}, week = mobyRotation?.week || "") {
  const override = dawsonMobyGlobalOverride(dawsonRotation, week);
  return override ? { ...mobyRotation, __dawsonMobyGlobalOverride: override } : mobyRotation;
}

function dawsonMobyGlobalPresentationRotation(rotation = {}) {
  const override = rotation.__dawsonMobyGlobalOverride;
  if (!override) return rotation;
  const selections = normalizeMobyPopUp(override.selections);
  return {
    ...rotation,
    menu: override.menu || selections.menu || "",
    station: `Dawson Moby Pop-Up - ${dayListLabel(override.days)}`,
    entrees: [...selections.entrees],
    sides: [...selections.sides],
    subRecipes: [...selections.subRecipes],
    extensions: [...selections.extensions],
  };
}

function globalSelectedRowsForCafe(rotation, cafe = "", options = {}, week = rotation?.week || "") {
  if (cafe === "Nitro") {
    const blocks = hasNitroSplitBlocks(rotation)
      ? nitroGlobalBlockLayout().map((block) => hydrateNitroBlock(rotation, block.id))
      : [hydrateNitroBlock(rotation, "nitroMonTue")];
    return uniqueSelectionRows(blocks.flatMap((block) => selectedRowsFromGlobalBlock(block, options)), options);
  }

  if (isSplitGlobalCafe(cafe)) {
    const activeBlockIds = activeSplitGlobalBlockIds(cafe, week || options.week || rotation.week || "");
    const blockRows = Object.entries(rotation.globalBlocks || {})
      .filter(([blockId, block]) => activeBlockIds.has(blockId) && blockId !== "noodles" && (block?.menu || blockHasSelections(block)))
      .flatMap(([, block]) => selectedRowsFromGlobalBlock(block, options));
    return uniqueSelectionRows(blockRows.length ? blockRows : globalSelectedRows(rotation, options), options);
  }

  return globalSelectedRows(rotation, options);
}

function getStationSelectionRows(rotation, cafe, week = rotation?.week || "") {
  const uploaded = rotation.uploadedLtos || {};
  const stationRows = [];
  const cafeStations = cafeStationsForWeek(cafe, week);
  const promo = normalizePromotionOverride(rotation.promotionOverride);
  const promoActive = promotionIsActive(promo);
  const promoCoversWholeWeek = promotionCoversWeek(promo);
  const dawsonOverride = cafe === "Moby" ? rotation.__dawsonMobyGlobalOverride : null;

  if (cafeStations.includes("global")) {
    if (dawsonOverride) {
      stationRows.push({
        key: "global",
        label: "Global Station - Dawson Moby Pop-Up",
        items: dawsonMobyGlobalSelectedRows(dawsonOverride, { unique: true }),
        note: `${dawsonOverride.menu} - ${dayListLabel(dawsonOverride.days)}`,
      });
    } else if (promoActive) {
      stationRows.push({
        key: "promotion",
        label: "Promotion Override",
        items: selectedRowsFromPromotionOverride(promo, { unique: true }),
        note: `${promo.name}${promo.days.length ? ` - ${dayListLabel(promo.days)}` : ""}`
      });
    }

    if (dawsonOverride) {
      // A submitted Dawson Moby Pop-Up replaces only Moby's visible Global station.
    } else if (promoCoversWholeWeek) {
      // Full-week takeovers replace the normal global rows for this saved week.
    } else if (cafe === "Nitro") {
      const hasSplit = hasNitroSplitBlocks(rotation);
      const blockLayout = (hasSplit ? nitroGlobalBlockLayout() : [{ id: "nitroMonTue", title: "Weekly Global Selection", days: WEEKDAY_OPTIONS }])
        .filter((blockInfo) => !promotionCoversBlock(promo, blockInfo));
      blockLayout.forEach((blockInfo) => {
        const block = hydrateNitroBlock(rotation, blockInfo.id);
        stationRows.push({ key: `global-${blockInfo.id}`, label: blockInfo.title, items: selectedRowsFromGlobalBlock(block, { unique: true }), note: block.menu ? block.menu : "not selected" });
      });
    } else if (isSplitGlobalCafe(cafe)) {
      const blockLayoutById = new Map(splitGlobalBlockLayout(cafe, week || rotation.week || "").map((block) => [block.id, block]));
      const blocks = persistedSplitGlobalBlocks(rotation, cafe, week || rotation.week || "")
        .filter(([blockId]) => !promotionCoversBlock(promo, blockLayoutById.get(blockId)));
      if (blocks.length) {
        blocks.forEach(([blockId, block]) => {
          const meta = menuBlockMeta(blockId);
          stationRows.push({ key: `global-${blockId}`, label: meta.label, items: selectedRowsFromGlobalBlock(block, { unique: true }), note: block.menu ? block.menu : "not selected" });
        });
      } else {
        const globalItems = globalSelectedRows(rotation, { unique: true });
        stationRows.push({ key: "global", label: stationLabel(cafe, "global"), items: globalItems, note: rotation.menu ? rotation.menu : "not selected" });
      }
    } else {
      const globalItems = globalSelectedRows(rotation, { unique: true });
      stationRows.push({ key: "global", label: stationLabel(cafe, "global"), items: globalItems, note: rotation.menu ? rotation.menu : "not selected" });
    }
  }

  if (cafeStations.includes("noodles")) {
    const noodleBlock = getRotationGlobalBlock(rotation, "noodles");
    stationRows.push({ key: "noodles", label: stationLabel(cafe, "noodles"), items: selectedRowsFromGlobalBlock(noodleBlock, { unique: true }), note: noodleBlock.menu ? noodleBlock.menu : "not selected" });
  }

  if (cafeStations.includes("grill")) {
    const grillItems = grillSelectedRows(rotation, { unique: true });
    stationRows.push({ key: "grill", label: stationLabel(cafe, "grill"), items: grillItems, note: cafe === "Doppler" ? "grill fresh five" : "location spotlights" });
  }

  ["salad", "pizza", "deli", "fishMarket", "freshFive", "grillFreshFive", "saladFreshFive", "soup"].forEach((key) => {
    if (cafeStations.includes(key)) {
      const selected = ltoSelectedRows(rotation, key, { unique: true });
      const uploadedItems = (uploaded[key] || []).filter(Boolean).map(makeUploadedItem);
      stationRows.push({ key, label: STATION_LABELS[key], items: selected.length ? selected : uploadedItems, note: selected.length ? "selected" : uploadedItems.length ? "from upload preview" : "not selected" });
    }
  });

  ["streetBeets", "commissaryEverest", "lotusWp", "stationTakeover"].forEach((key) => {
    if (cafeStations.includes(key)) {
      const selected = customStationSelectedRows(rotation, key, { unique: true });
      stationRows.push({ key, label: STATION_LABELS[key], items: selected, note: selected.length ? "selected" : "not selected" });
    }
  });

  if (cafeStations.includes("wok")) stationRows.push({ key: "wok", label: "Wok Station", items: wokSelectedRows(rotation, { unique: true }), note: "wok selections" });
  if (cafeStations.includes("carvery")) {
    const carveryPromo = normalizeCarveryPromotionOverride(rotation.carveryPromotionOverride);
    if (cafe === "Dawson" && carveryPromo.enabled) {
      stationRows.push({
        key: "carveryPromotion",
        label: "Carvery Promotion Override",
        items: carveryPromotionSelectedRows(rotation, { unique: true }),
        note: `${carveryPromo.name || "Promotion name pending"}${carveryPromo.days.length ? ` - ${dayListLabel(carveryPromo.days)}` : " - promo days pending"}`
      });
    } else {
      stationRows.push({ key: "carvery", label: "Carvery Station", items: carverySelectedRows(rotation, { unique: true }), note: "carvery selections" });
    }
  }

  if (cafeStations.includes("mobyPopUp")) {
    const mobyPromo = normalizeMobyPopUpPromotionOverride(rotation.mobyPopUpPromotionOverride);
    if (mobyPromo.enabled) {
      stationRows.push({
        key: "mobyPopUpPromotion",
        label: "Moby Pop-Up Promotion Override",
        items: mobyPopUpPromotionSelectedRows(rotation, { unique: true }),
        note: `${mobyPromo.name || "Promotion name pending"}${mobyPromo.days.length ? ` - ${dayListLabel(mobyPromo.days)}` : " - promo days pending"}`
      });
    } else {
      const moby = normalizeMobyPopUp(rotation.mobyPopUp);
      stationRows.push({ key: "mobyPopUp", label: "Moby Pop-Up", items: mobyPopUpSelectedRows(rotation, { unique: true }), note: `${moby.menu || "menu not selected"} - Tuesday through Thursday` });
    }
  }

  return stationRows;
}

function allLegacySelectedRows(rotation) {
  const blockRows = Object.values(rotation.globalBlocks || {}).flatMap((block) => selectedRowsFromGlobalBlock(block));
  return [
    ...globalSelectedRows(rotation),
    ...blockRows,
    ...grillSelectedRows(rotation),
    ...["salad", "pizza", "deli", "fishMarket", "freshFive", "grillFreshFive", "saladFreshFive", "soup"].flatMap((stationKey) => ltoSelectedRows(rotation, stationKey)),
    ...["streetBeets", "commissaryEverest", "lotusWp", "stationTakeover"].flatMap((stationKey) => customStationSelectedRows(rotation, stationKey)),
    ...wokSelectedRows(rotation),
    ...(rotation.carveryPromotionOverride?.enabled ? carveryPromotionSelectedRows(rotation) : carverySelectedRows(rotation)),
    ...(rotation.mobyPopUpPromotionOverride?.enabled ? mobyPopUpPromotionSelectedRows(rotation) : mobyPopUpSelectedRows(rotation))
  ];
}

function grillSelectedRows(rotation, options) {
  return rowsForSelectedNames([rotation.grill?.regionalSpecial, rotation.grill?.locationSpotlight, rotation.grill?.promoActive ? rotation.grill?.promoItem : ""], options);
}

function ltoSelectedRows(rotation, stationKey, options) {
  const selectedNames = [...(rotation.ltos?.[stationKey] || []), ...(rotation.uploadedLtos?.[stationKey] || [])];
  const names = stationKey === "soup"
    ? selectedNames.filter((value) => isValueFromItems(value, stationPool("soup")))
    : selectedNames;
  const rows = rowsForSelectedNames(
    names,
    { ...options, candidateRows: stationPool(stationKey) }
  );
  return stationKey === "soup" ? rows.map((row) => ({ ...row, price: 5, suggestedRetailPrice: 5 })) : rows;
}

function wokSelectedRows(rotation, options) {
  return rowsForSelectedNames([...(rotation.ltos?.wokEntrees || []), ...(rotation.ltos?.wokSides || []), ...(rotation.ltos?.wokBase || []), ...(rotation.ltos?.wokSubRecipes || [])], options);
}

function carveryCandidateRowsForField(field = "") {
  if (field.includes("protein")) return stationPool("carveryProtein");
  if (field.includes("vegetable")) return stationPool("carveryVegetable");
  if (field.includes("starch")) return potatoSides().length ? potatoSides() : stationPool("carverySide");
  if (field.includes("hot")) return carveryHotSides();
  if (field.includes("cold")) return carveryColdSides();
  return stationPool("carverySide");
}

const CARVERY_FIELDS_BY_SELECTION_TYPE = {
  [SMARTSHEET_SELECTION_TYPES.carveryProtein]: ["protein1", "protein2"],
  [SMARTSHEET_SELECTION_TYPES.carveryVegetable]: ["vegetable1", "vegetable2", "vegetable3"],
  [SMARTSHEET_SELECTION_TYPES.carveryStarch]: ["starch"],
  [SMARTSHEET_SELECTION_TYPES.carveryHotSide]: ["hotSide1"],
  [SMARTSHEET_SELECTION_TYPES.carveryColdSide]: ["coldSide1", "coldSide2"],
};

function carverySelectionTypeForField(field = "") {
  if (field.includes("protein")) return SMARTSHEET_SELECTION_TYPES.carveryProtein;
  if (field.includes("vegetable")) return SMARTSHEET_SELECTION_TYPES.carveryVegetable;
  if (field.includes("starch")) return SMARTSHEET_SELECTION_TYPES.carveryStarch;
  if (field.includes("hot")) return SMARTSHEET_SELECTION_TYPES.carveryHotSide;
  return SMARTSHEET_SELECTION_TYPES.carveryColdSide;
}

function carverySlotNumberForField(field = "") {
  const fields = CARVERY_FIELDS_BY_SELECTION_TYPE[carverySelectionTypeForField(field)] || [];
  return Math.max(1, fields.indexOf(field) + 1);
}

function carveryFieldForSelection(selectionType, index = 0) {
  const fields = CARVERY_FIELDS_BY_SELECTION_TYPE[selectionType] || [];
  return fields[Math.min(index, fields.length - 1)] || "";
}

function carverySelectionGroupForField(field = "") {
  return field.includes("protein") ? "entrees" : "sides";
}

function carverySelectedRows(rotation, options) {
  const rows = Object.entries(rotation.carvery || {}).flatMap(([field, value]) =>
    rowsForSelectedNames([value], {
      ...options,
      candidateRows: carveryCandidateRowsForField(field),
      selectionGroup: carverySelectionGroupForField(field)
    })
  );
  return uniqueSelectionRows(rows, options);
}

function carveryPromotionSelectedRows(rotation, options) {
  const promo = normalizeCarveryPromotionOverride(rotation.carveryPromotionOverride);
  const rows = Object.entries(promo.selections || {}).flatMap(([field, value]) =>
    rowsForSelectedNames([value], {
      ...options,
      candidateRows: carveryCandidateRowsForField(field),
      selectionGroup: carverySelectionGroupForField(field)
    })
  );
  return uniqueSelectionRows(rows, options);
}

function customStationSelectedRows(rotation, stationKey, options = {}) {
  const custom = cloneCustomStations(rotation.customStations);
  const rowsFromNames = (names = [], group = "", station = STATION_LABELS[stationKey], calories = [], candidateRows = MENUWORKS_ITEMS) => uniqueSelectionRows(names.filter(Boolean).map((name, index) => {
    const matched = findBestRowForName(name, candidateRows) || findBestRowForName(name);
    return matched ? { ...matched, __selectionGroup: group } : makeCustomStationItem(name, { station, category: group || "custom", calories: calories[index] || "", selectionGroup: group });
  }), options);
  if (stationKey === "streetBeets") {
    return uniqueSelectionRows([
      ...rowsFromNames(custom.streetBeets.entrees, "entrees", "Street Beets", custom.streetBeets.calories.entrees),
      ...rowsFromNames(custom.streetBeets.sides, "sides", "Street Beets", custom.streetBeets.calories.sides),
      ...rowsFromNames(custom.streetBeets.subRecipes, "subRecipes", "Street Beets", custom.streetBeets.calories.subRecipes),
      ...rowsFromNames(custom.streetBeets.extensions, "extensions", "Street Beets", custom.streetBeets.calories.extensions)
    ], options);
  }
  if (stationKey === "commissaryEverest") {
    return uniqueSelectionRows([
      ...rowsFromNames(custom.commissaryEverest.entrees, "entrees", "Everest Commissary"),
      ...rowsFromNames(custom.commissaryEverest.hotSides, "sides", "Everest Commissary"),
      ...rowsFromNames(custom.commissaryEverest.coldSides, "sides", "Everest Commissary"),
      ...rowsFromNames(custom.commissaryEverest.riceDishes, "sides", "Everest Commissary")
    ], options);
  }
  if (stationKey === "lotusWp") {
    return uniqueSelectionRows([
      ...rowsFromNames(custom.lotusWp.entrees, "entrees", "Lotus W&P", [], stationPool("lotusEntrees")),
      ...rowsFromNames(custom.lotusWp.sides, "sides", "Lotus W&P", [], stationPool("lotusSides"))
    ], options);
  }
  if (stationKey === "stationTakeover") {
    return uniqueSelectionRows([
      ...rowsFromNames(custom.stationTakeover.entrees, "entrees", "Station Takeover"),
      ...rowsFromNames(custom.stationTakeover.sides, "sides", "Station Takeover"),
      ...rowsFromNames(custom.stationTakeover.subRecipes, "subRecipes", "Station Takeover"),
      ...rowsFromNames(custom.stationTakeover.extensions, "extensions", "Station Takeover")
    ], options);
  }
  return [];
}

function selectedItems(rotation, cafe = rotation?.cafe || "", week = rotation?.week || "") {
  if (cafe) return getStationSelectionRows(rotation, cafe, week).flatMap((row) => row.items);
  return allLegacySelectedRows(rotation);
}

function foodSummary(items) {
  const priced = items.filter((row) => getPrice(row) != null && getTrueCost(row) != null && Number(getPrice(row)) > 0);
  const sell = priced.reduce((sum, row) => sum + Number(getPrice(row) || 0), 0);
  const cost = priced.reduce((sum, row) => sum + Number(getTrueCost(row) || 0), 0);
  return { priced: priced.length, sell, cost, fc: sell ? cost / sell : null };
}

function selectionRole(row) {
  if (row.__selectionGroup === "entrees") return "entree";
  if (row.__selectionGroup === "sides") return "side";
  if (row.__selectionGroup === "subRecipes") return "subRecipe";
  if (row.__selectionGroup === "extensions") return "extension";
  if (isEntree(row)) return "entree";
  if (isSide(row)) return "side";
  if (isSubRecipe(row)) return "subRecipe";
  return "extension";
}

function selectedPlateParts(items) {
  const costedItems = items.filter((row) => getTrueCost(row) != null);
  const toPart = (row) => ({
    row,
    cost: Number(getTrueCost(row) || 0),
    price: getPrice(row) == null ? null : Number(getPrice(row) || 0)
  });
  const entrees = costedItems.filter((row) => selectionRole(row) === "entree").map(toPart).sort((a, b) => a.cost - b.cost);
  const sides = costedItems.filter((row) => selectionRole(row) === "side").map(toPart).sort((a, b) => a.cost - b.cost);
  const subRecipeCost = costedItems.filter((row) => selectionRole(row) === "subRecipe").reduce((sum, row) => sum + Number(getTrueCost(row) || 0), 0);
  const sideCount = Math.min(2, sides.length);

  return {
    entrees,
    sides,
    subRecipeCost,
    lowestEntree: entrees[0] || null,
    highestEntree: entrees[entrees.length - 1] || null,
    lowestSides: sides.slice(0, sideCount),
    highestSides: sideCount ? sides.slice(-sideCount) : [],
    partial: entrees.length > 0 && sides.length < 2
  };
}

function plateCost(entree, sides, subRecipeCost) {
  return (entree?.cost || 0) + sides.reduce((sum, row) => sum + row.cost, 0) + subRecipeCost;
}

function plateSell(entree, sides) {
  return (entree?.price || 0) + sides.reduce((sum, row) => sum + (row.price || 0), 0);
}

function selectedTrueCostRange(items) {
  const parts = selectedPlateParts(items);

  if (!parts.entrees.length) {
    return { low: parts.subRecipeCost > 0 ? parts.subRecipeCost : null, high: parts.subRecipeCost > 0 ? parts.subRecipeCost : null, subRecipeCost: parts.subRecipeCost, partial: parts.subRecipeCost > 0 };
  }

  return {
    low: plateCost(parts.lowestEntree, parts.lowestSides, parts.subRecipeCost),
    high: plateCost(parts.highestEntree, parts.highestSides, parts.subRecipeCost),
    subRecipeCost: parts.subRecipeCost,
    partial: parts.partial
  };
}

function moneyRange(range) {
  if (!range || range.low == null || range.high == null) return "—";
  if (Math.abs(range.low - range.high) < 0.005) return money(range.low);
  return `${money(range.low)} – ${money(range.high)}`;
}

function trueCostRangeNote(range) {
  if (!range || range.low == null) return "select items to calculate";
  if (range.partial) return "selected mix; add sides to complete plate";
  if (Math.abs(range.low - range.high) < 0.005) return "selected plate cost";
  return "1 entrée + 2 sides + sub recipes";
}

function selectedFoodCostRange(items) {
  const parts = selectedPlateParts(items);
  const lowestSell = plateSell(parts.lowestEntree, parts.lowestSides);
  const highestSell = plateSell(parts.highestEntree, parts.highestSides);
  const lowPct = parts.lowestEntree && lowestSell > 0 ? plateCost(parts.lowestEntree, parts.lowestSides, parts.subRecipeCost) / lowestSell : null;
  const highPct = parts.highestEntree && highestSell > 0 ? plateCost(parts.highestEntree, parts.highestSides, parts.subRecipeCost) / highestSell : null;
  const values = [lowPct, highPct].filter((value) => value != null).sort((a, b) => a - b);

  return {
    low: values[0] ?? null,
    high: values[values.length - 1] ?? null,
    partial: parts.partial || !parts.entrees.length,
    subRecipeCost: parts.subRecipeCost
  };
}

function pctRange(range) {
  if (!range || range.low == null || range.high == null) return "—";
  if (Math.abs(range.low - range.high) < 0.0005) return pct(range.low);
  return `${pct(range.low)} – ${pct(range.high)}`;
}

function foodCostRangeNote(range) {
  if (!range) return "select entrée to calculate";
  if (range.low == null && range.subRecipeCost > 0) return "sub recipe cost accepted; add priced entrée to calculate %";
  if (range.low == null) return "select entrée to calculate";
  if (range.partial) return "selected mix; add sides to complete plate";
  if (Math.abs(range.low - range.high) < 0.0005) return "selected mix food cost";
  return "plate range with sub recipes included";
}

function numericTrueCost(row) {
  const raw = getTrueCost(row);
  if (raw == null || String(raw).trim() === "") return null;
  const value = Number(String(raw).replace(/[$,]/g, ""));
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function isPlateBaseSide(row) {
  const identity = normalizeItemName(getItemIdentity(row));
  const sourceCategory = `${row?.recipeCategory || ""} ${row?.category || ""}`.toLowerCase();
  if (/side\s*salad|salad/.test(sourceCategory)) return false;
  return /starch\s*\/\s*grain|starch\s*\/\s*grains|starch\/grain/.test(sourceCategory)
    || /\b(rice|noodles?|lo mein|yakisoba|udon|soba)\b/.test(identity);
}

function distinctSelectionRows(rows = []) {
  const seen = new Set();
  return rows.filter((row) => {
    const identity = normalizeItemName(getItemIdentity(row));
    if (!identity || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

function twoItemCombinations(rows = []) {
  const combinations = [];
  rows.forEach((first, firstIndex) => {
    rows.slice(firstIndex + 1).forEach((second) => combinations.push([first, second]));
  });
  return combinations;
}

function perEntreePlateCostRanges(items = [], menu = "") {
  const entrees = distinctSelectionRows(items.filter((row) => selectionRole(row) === "entree"));
  const sides = distinctSelectionRows(items.filter((row) => selectionRole(row) === "side"));
  const subRecipes = items.filter((row) => selectionRole(row) === "subRecipe");
  const oneSideMenu = ONE_SIDE_PLATE_MENUS.has(menu);
  const bases = sides.filter(isPlateBaseSide);
  const nonBaseSides = sides.filter((row) => !isPlateBaseSide(row));
  const missingSharedCost = [...sides, ...subRecipes].some((row) => numericTrueCost(row) == null);
  const subRecipeCost = subRecipes.reduce((sum, row) => sum + (numericTrueCost(row) || 0), 0);
  const plateAddOns = oneSideMenu
    ? sides.map((side) => [side])
    : bases.flatMap((base) => twoItemCombinations(nonBaseSides).map((sidePair) => [base, ...sidePair]));
  const compositionIssue = oneSideMenu
    ? (sides.length ? "" : "Select at least 1 side to calculate a complete plate.")
    : (bases.length && nonBaseSides.length >= 2 ? "" : "Select 1 base and 2 distinct non-base sides to calculate a complete plate.");

  return entrees.map((entree) => {
    const entreeCost = numericTrueCost(entree);
    const retail = getSuggestedRetailPrice(entree);
    let issue = compositionIssue;
    if (!issue && missingSharedCost) issue = "Cost data is missing for a selected plate component.";
    if (!issue && entreeCost == null) issue = "Entrée cost is missing.";
    if (!issue && retail == null) issue = "Entrée retail price is missing.";
    if (issue) return { name: getDisplayName(entree), issue, oneSideMenu };

    const costs = plateAddOns.map((addOns) => entreeCost + subRecipeCost + addOns.reduce((sum, row) => sum + numericTrueCost(row), 0));
    const low = Math.min(...costs);
    const high = Math.max(...costs);
    return {
      name: getDisplayName(entree),
      low,
      high,
      lowPct: low / retail,
      highPct: high / retail,
      oneSideMenu,
    };
  });
}

function getStationCostOverview(rotation, cafe, week = rotation?.week || "") {
  return getStationSelectionRows(rotation, cafe, week).map((row) => {
    const summary = foodSummary(row.items);
    return { ...row, summary, selectedCount: row.items.length };
  });
}

function weekAtGlancePreview(fileName) {
  const rawStations = {
    "Wok Xhan": ["Sweet and Sour Tofu", "Pulled Kahlua Pork", "orange peel chicken", "jasmine rice", "vegetable fried rice", "vegetable lo mein", "blistered green beans", "Vegetarian Egg Roll"],
    "Pizza LTO": ["caprese flatbread", "Garden Pesto Flatbread"],
    "Zanes LTO": ["maple tofu barley pecan salad"],
    "Sandwich LTO": ["turkey apple brie sandwich with apple"]
  };

  const stationMap = Object.entries(rawStations).reduce((acc, [station, items]) => {
    const key = normalizeImportedStation(station);
    acc[key] = [...(acc[key] || []), ...items];
    return acc;
  }, {});

  return {
    fileName,
    reportType: "MenuWorks Week at a Glance",
    detectedCafe: "Doppler",
    detectedStation: "Wok Xhan",
    detectedDateRange: "May 25, 2026 - May 29, 2026",
    global: {
      menu: "Uploaded Week at a Glance",
      station: "Wok Xhan",
      entrees: ["Sweet and Sour Tofu", "Pulled Kahlua Pork", "orange peel chicken"],
      sides: ["jasmine rice", "vegetable fried rice", "vegetable lo mein", "blistered green beans"],
      subRecipes: ["", "", "", ""],
      extensions: ["Vegetarian Egg Roll", ""]
    },
    uploadedLtos: {
      pizza: stationMap.pizza || [],
      salad: stationMap.salad || [],
      deli: stationMap.deli || [],
      fishMarket: stationMap.fishMarket || [],
      grill: stationMap.grill || [],
      unmatched: stationMap.unmatched || []
    },
    stationAliases: Object.keys(rawStations).map((station) => ({ source: station, mappedTo: normalizeImportedStation(station) }))
  };
}

export default function NeighborhoodRotations({ onBackToPlatform, onOpenSmartsheetHealth }) {
  const [menuWorksItemsVersion, setMenuWorksItemsVersion] = useState(MENUWORKS_ITEMS.length ? 1 : 0);
  const [menuWorksLoadStatus, setMenuWorksLoadStatus] = useState(() => ({
    state: MENUWORKS_ITEMS.length ? "ready" : "loading",
    message: MENUWORKS_ITEMS.length ? "Menu selector data ready." : "Loading menu selector data...",
  }));
  const [district, setDistrict] = useState("");
  const [week, setWeek] = useState(DEFAULT_ROTATION_WEEK);
  const [selectedCafe, setSelectedCafe] = useState("");
  const [rotationView, setRotationView] = useState("planner");
  const [resultsDistrict, setResultsDistrict] = useState("All");
  const [resultsCafe, setResultsCafe] = useState("All");
  const [rotations, setRotations] = useState({});
  const [databaseRecords, setDatabaseRecords] = useState([]);
  const [databaseLoadStatus, setDatabaseLoadStatus] = useState({ state: "idle", message: "Waiting for shared database before showing saved rotations.", loadedAt: "" });
  const [databaseSyncStatus, setDatabaseSyncStatus] = useState({ state: "idle", message: "No database sync attempted yet.", syncedAt: "" });
  const [smartsheetReadCooldown, setSmartsheetReadCooldown] = useState(false);

  useEffect(() => {
    if (databaseLoadStatus.state === "idle" || databaseLoadStatus.state === "loading") return;
    writeLocalStorageJson(NEIGHBORHOOD_ROTATIONS_STORAGE_KEY, rotations, { clearOnQuota: true });
  }, [databaseLoadStatus.state, rotations]);
  useEffect(() => {
    if (databaseLoadStatus.state === "idle" || databaseLoadStatus.state === "loading") return;
    writeLocalStorageJson(SMARTSHEET_DATABASE_STORAGE_KEY, databaseRecords, { clearOnQuota: true });
  }, [databaseLoadStatus.state, databaseRecords]);

  useEffect(() => {
    let isActive = true;
    loadMenuWorksItemsFromApi()
      .then(({ rows }) => {
        if (!isActive) return;
        resetMenuWorksCaches(rows);
        setMenuWorksItemsVersion((version) => version + 1);
        setMenuWorksLoadStatus({ state: "ready", message: "Menu selector data loaded." });
      })
      .catch((error) => {
        if (!isActive) return;
        setMenuWorksLoadStatus({ state: "error", message: error instanceof Error ? error.message : "Unable to load menu selector data." });
      });
    return () => {
      isActive = false;
    };
  }, []);

  const refreshFromDatabase = async () => {
    if (databaseLoadStatus.state === "loading" || smartsheetReadCooldown) {
      setDatabaseLoadStatus((prev) => ({
        ...prev,
        message: "Sync Latest is already running or cooling down. Try again in a few seconds.",
      }));
      return;
    }
    setSmartsheetReadCooldown(true);
    setDatabaseLoadStatus({ state: "loading", message: "Loading saved rotations from database...", loadedAt: "" });
    try {
      const payload = await loadRecordsFromBackbone({ tool: "rotation" });
      const records = payload.records || [];
      const loadedRotations = recordsToRotations(records);
      setDatabaseRecords(records);
      setRotations((prev) => {
        if (payload.state !== "local") {
          return loadedRotations;
        }
        return { ...prev, ...loadedRotations };
      });
      setDatabaseLoadStatus({
        state: payload.state === "fallback" ? "fallback" : "synced",
        message: payload.message || `Loaded ${records.length} database row${records.length === 1 ? "" : "s"}. Executive View is using shared rotations when available.`,
        loadedAt: nowStamp(),
      });
    } catch (error) {
      const fallbackRecords = readLocalStorageJson(SMARTSHEET_DATABASE_STORAGE_KEY, []);
      const fallbackRotations = fallbackRecords.length
        ? recordsToRotations(fallbackRecords)
        : readLocalStorageJson(NEIGHBORHOOD_ROTATIONS_STORAGE_KEY, {});
      setDatabaseRecords(fallbackRecords);
      setRotations(fallbackRotations);
      setDatabaseLoadStatus({
        state: "fallback",
        message: error.message || "Could not load shared database records. Using local fallback records.",
        loadedAt: nowStamp(),
      });
    } finally {
      window.setTimeout(() => setSmartsheetReadCooldown(false), 10000);
    }
  };

  useEffect(() => { refreshFromDatabase(); }, []);

  const cafes = DISTRICTS[district] || [];
  useEffect(() => { if (district && selectedCafe && !cafes.includes(selectedCafe)) setSelectedCafe(""); }, [district, cafes, selectedCafe]);

  const currentRotation = selectedCafe ? normalizeSplitGlobalBlocksForWeek(rotations[rotationKey(week, district, selectedCafe)] || EMPTY_ROTATION, selectedCafe, week) : EMPTY_ROTATION;
  const carryoverWeek = previousRotationWeek(week);
  const previousRotation = selectedCafe && carryoverWeek ? normalizeSplitGlobalBlocksForWeek(rotations[rotationKey(carryoverWeek, district, selectedCafe)] || EMPTY_ROTATION, selectedCafe, carryoverWeek) : EMPTY_ROTATION;
  const menus = useMemo(() => Array.from(new Set(MENUWORKS_ITEMS.map((row) => getMenuName(row)).filter(Boolean).filter(isGlobalMenuOption))).sort(), [menuWorksItemsVersion]);
  const updateRotation = (patch) => setRotations((prev) => {
    const key = rotationKey(week, district, selectedCafe);
    const nextRotation = normalizeSplitGlobalBlocksForWeek({ ...(prev[key] || EMPTY_ROTATION), ...patch }, selectedCafe, week);
    return {
      ...prev,
      [key]: nextRotation
    };
  });

  const rowForCafe = (wk, dist, cafe) => {
    const priorWeek = previousRotationWeek(wk);
    return {
      week: wk,
      district: dist,
      cafe,
      previousRotation: priorWeek ? (rotations[rotationKey(priorWeek, dist, cafe)] || EMPTY_ROTATION) : EMPTY_ROTATION,
      ...(rotations[rotationKey(wk, dist, cafe)] || EMPTY_ROTATION)
    };
  };
  const rowForDisplay = (wk, dist, cafe) => {
    const row = rowForCafe(wk, dist, cafe);
    if (dist !== "North" || cafe !== "Moby") return row;
    return projectDawsonMobyGlobal(row, rowForCafe(wk, dist, "Dawson"), wk);
  };
  const handleOpenPlannerFromSummary = (row) => {
    const targetCafe = row?.copiedFrom || row?.cafe || "";
    if (!row?.district || !targetCafe) return;
    setWeek(row.week || week);
    setDistrict(row.district);
    setSelectedCafe(targetCafe);
    setRotationView("planner");
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "smooth" }));
    }
  };

  const districtWeekRows = cafes.map((cafe) => rowForCafe(week, district, cafe));
  const displayDistrictWeekRows = cafes.map((cafe) => rowForDisplay(week, district, cafe));
  const leadershipRows = district === "South" ? displayDistrictWeekRows.flatMap((row) => row.cafe === "Nitro" ? [row, { ...row, cafe: "Frontier", copiedFrom: "Nitro" }] : [row]) : displayDistrictWeekRows;
  const conflictMenus = menuConflictCounts(conflictControlledRows(district, districtWeekRows));
  const allRows = Object.entries(DISTRICTS).flatMap(([dist, cafeList]) => cafeList.map((cafe) => rowForDisplay(week, dist, cafe)));
  const allConflictMenus = Object.entries(DISTRICTS).reduce((acc, [dist, cafeList]) => {
    const rows = cafeList.map((cafe) => rowForCafe(week, dist, cafe));
    Object.entries(menuConflictCounts(conflictControlledRows(dist, rows))).forEach(([menu, count]) => {
      acc[`${dist}|${menu}`] = count;
    });
    return acc;
  }, {});
  const resultRows = ROLLING_ROTATION_WEEKS.flatMap((wk) => Object.entries(DISTRICTS).flatMap(([dist, cafeList]) => cafeList.map((cafe) => rowForDisplay(wk, dist, cafe)))).filter(hasSubmittedRotationMenu);
  const filteredResults = resultRows.filter((row) => (resultsDistrict === "All" || row.district === resultsDistrict) && (resultsCafe === "All" || row.cafe === resultsCafe)).reverse();
  const persistRotationToDatabase = async (nextRotation, options = {}) => {
    if (!week || !district || !selectedCafe) return;
    const { optimistic = true, requirePrimary = false, throwOnFailure = requirePrimary } = options;
    const nextRecords = buildDatabaseRecordsForRotation({ week, district, cafe: selectedCafe, rotation: nextRotation });
    if (optimistic) setDatabaseRecords((prev) => upsertDatabaseRecords(prev, nextRecords));
    setDatabaseSyncStatus({ state: "syncing", message: `Saving ${nextRecords.length} row${nextRecords.length === 1 ? "" : "s"} to database...`, syncedAt: "" });
    try {
      const result = await syncRecordsToBackbone(nextRecords, { tool: "Neighborhood Rotations", week, district, cafe: selectedCafe, status: nextRotation.status || "Draft", replaceParentRecordIds: [rotationRecordParentId(week, district, selectedCafe)], autoCreateMissingColumns: true });
      if (requirePrimary && result.source === "smartsheet-fallback") {
        const error = new Error("The fallback sheet saved, but the live database did not confirm the submission. Please try Submit again so the locked rotation is visible to everyone.");
        error.payload = result;
        throw error;
      }
      if (!optimistic) setDatabaseRecords((prev) => upsertDatabaseRecords(prev, nextRecords));
      setDatabaseSyncStatus({ state: result.state === "fallback" ? "fallback" : "synced", message: result.message || `Saved ${nextRecords.length} row${nextRecords.length === 1 ? "" : "s"} to database.`, syncedAt: nowStamp() });
      return result;
    } catch (error) {
      const missingColumns = error?.payload?.missingColumns || [];
      const missingMessage = missingColumns.length
        ? `Fallback sheet is missing ${missingColumns.length} required column${missingColumns.length === 1 ? "" : "s"}: ${missingColumns.join(", ")}`
        : error.message || "Database sync failed. Local fallback saved.";
      setDatabaseSyncStatus({
        state: "fallback",
        message: missingMessage,
        missingColumns,
        syncedAt: nowStamp(),
      });
      if (throwOnFailure) throw error;
      return { ok: false, state: "fallback", message: missingMessage, error };
    }
  };

  return (
    <div className="neighborhood-rotations-shell min-h-screen bg-[linear-gradient(180deg,#f6f7f9_0%,#eef7f2_100%)] text-slate-950 p-4 md:p-8">
      <div className="max-w-[106rem] mx-auto space-y-5">
        <NeighborhoodHeader onBackToPlatform={onBackToPlatform} onOpenSmartsheetHealth={onOpenSmartsheetHealth} district={district} />
        {menuWorksLoadStatus.state !== "ready" && (
          <section className={`rounded-lg border px-4 py-3 text-sm font-bold shadow-sm ${menuWorksLoadStatus.state === "error" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-sky-200 bg-sky-50 text-sky-900"}`}>
            {menuWorksLoadStatus.message}
          </section>
        )}
        <section className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
          <RotationTab label="Chef Planner" value="planner" active={rotationView} setActive={setRotationView} />
          <RotationTab label="Executive View" value="executive" active={rotationView} setActive={setRotationView} />
          <RotationTab label="Results" value="results" active={rotationView} setActive={setRotationView} />
        </section>
        {rotationView === "planner" && (
          <>
            <section className="grid grid-cols-1 lg:grid-cols-4 gap-4">
              <ChoiceCard label="District" value={district} setValue={setDistrict} options={Object.keys(DISTRICTS)} />
              <ChoiceCard label="Cafe" value={selectedCafe} setValue={setSelectedCafe} options={cafes} disabled={!district} />
              <ControlCard label="Week" value={week} setValue={setWeek} options={VISIBLE_ROTATION_WEEKS} />
              <StatusCard ready={Boolean(district && selectedCafe)} conflicts={Object.values(conflictMenus).filter((count) => count > 1).length} completed={districtWeekRows.filter(hasSubmittedRotationMenu).length} total={cafes.length} />
            </section>
            <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              <div className="xl:col-span-2 space-y-6">
                {district && selectedCafe ? <RotationPlannerCard cafe={selectedCafe} district={district} menuOptions={menus} rotation={currentRotation} presentationRotation={rowForDisplay(week, district, selectedCafe)} previousRotation={previousRotation} previousWeek={carryoverWeek} updateRotation={updateRotation} week={week} printRows={allRows} persistRotationToDatabase={persistRotationToDatabase} databaseLoadStatus={databaseLoadStatus} databaseSyncStatus={databaseSyncStatus} databaseRecords={databaseRecords} onAvailabilitySaved={(record) => setDatabaseRecords((prev) => upsertDatabaseRecords(prev, [record]))} onRefreshDatabase={refreshFromDatabase} isRefreshCoolingDown={smartsheetReadCooldown} menuConflictCount={menuConflictCountForCandidate(district, districtWeekRows, selectedCafe, rotationMenuLabel(currentRotation, selectedCafe, week) || currentRotation.menu)} /> : <SelectPlannerPrompt />}
              </div>
              <LeadershipOverview district={district} week={week} rows={leadershipRows} conflictMenus={conflictMenus} onOpenPlanner={handleOpenPlannerFromSummary} />
            </section>
          </>
        )}
        {rotationView === "executive" && <ExecutiveView week={week} setWeek={setWeek} rows={allRows} conflictMenus={allConflictMenus} onOpenPlanner={handleOpenPlannerFromSummary} />}
        {rotationView === "results" && <ResultsView rows={filteredResults} resultsDistrict={resultsDistrict} setResultsDistrict={setResultsDistrict} resultsCafe={resultsCafe} setResultsCafe={setResultsCafe} />}
      </div>
    </div>
  );
}

function NeighborhoodHeader({ onBackToPlatform, onOpenSmartsheetHealth, district }) {
  return (
    <header className="rounded-lg bg-white border border-slate-200 border-t-4 border-t-[#b99b55] p-5 shadow-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <button onClick={onBackToPlatform} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-white hover:text-slate-950"><ArrowLeft size={16} /> Back to platform</button>
        <div className="flex flex-wrap items-center gap-2">
          <PlatformSettings onOpenSmartsheetHealth={onOpenSmartsheetHealth} />
          <CompassOneLogo compact />
        </div>
      </div>
      <div className="mt-5 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-emerald-700 font-bold">Chef planning workspace</p>
          <h1 className="text-3xl md:text-4xl font-bold mt-2">Neighborhood Rotations</h1>
        </div>
        <div className="flex flex-col items-start lg:items-end gap-2">
          <VersionStamp compact />
          {district === "South" && <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 text-sm text-slate-600">Frontier follows Nitro for tracking.</div>}
        </div>
      </div>
    </header>
  );
}

function RotationTab({ label, value, active, setActive }) {
  return <button onClick={() => setActive(value)} className={`rounded-md px-4 py-2.5 text-sm font-bold transition ${active === value ? "bg-slate-950 text-white shadow-sm" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"}`}>{label}</button>;
}

function ControlCard({ label, value, setValue, options, placeholder, disabled = false }) {
  return (
    <div className="rounded-lg bg-white border border-slate-200 p-4 shadow-sm">
      <label className="block text-sm font-semibold text-slate-500 mb-2">{label}</label>
      <select disabled={disabled} value={value} onChange={(e) => setValue(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200">
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </div>
  );
}

function ChoiceCard({ label, value, setValue, options, disabled = false }) {
  const isDisabled = disabled || !options.length;
  return (
    <div className={`rounded-lg border p-4 shadow-sm ${isDisabled ? "bg-slate-50 border-slate-200 opacity-70" : "bg-white border-slate-200"}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-500">{label}</p>
        {value ? (
          <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
            active
          </span>
        ) : (
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-500">
            choose
          </span>
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {options.map((option) => {
          const selected = option === value;
          return (
            <button
              key={option}
              type="button"
              disabled={isDisabled}
              onClick={() => setValue(option)}
              className={`min-h-[44px] min-w-0 overflow-hidden rounded-lg border px-2 py-2 text-left text-xs font-bold transition sm:px-3 sm:text-sm ${
                selected
                  ? "border-emerald-400 bg-emerald-50 text-emerald-950 shadow-sm ring-2 ring-emerald-200"
                  : "border-slate-200 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
              }`}
            >
              <span className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${selected ? "bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.16)]" : "bg-slate-300"}`} />
                <span className="min-w-0 flex-1 whitespace-normal leading-tight [overflow-wrap:anywhere]">{option}</span>
              </span>
            </button>
          );
        })}
      </div>
      {!options.length && <p className="mt-3 text-xs font-semibold text-slate-500">Select a district first.</p>}
    </div>
  );
}

function StatusCard({ ready, conflicts, completed, total }) {
  const readyTone = conflicts ? "border-amber-200 bg-amber-50" : "border-emerald-300 bg-emerald-50";
  return (
    <div className={`rounded-lg border p-4 shadow-sm ${ready ? readyTone : "bg-white border-slate-200"}`}>
      <p className="text-sm font-semibold text-slate-500">Week Status</p>
      {!ready ? (
        <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">Select a district and cafe/unit to view status.</div>
      ) : (
        <>
          <div className="mt-3 flex items-end gap-3"><p className="text-3xl font-bold">{completed}/{total}</p><p className="text-sm text-slate-500 mb-1">cafes declared</p></div>
          <p className={`mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-bold ${conflicts ? "border-amber-300 bg-white text-amber-800" : "border-emerald-300 bg-white text-emerald-800"}`}>{conflicts ? `${conflicts} conflict group` : "No conflicts"}</p>
        </>
      )}
    </div>
  );
}


function SelectPlannerPrompt() {
  return (
    <div className="rounded-[2rem] bg-white border border-slate-200 p-8 shadow-2xl">
      <p className="text-sm uppercase tracking-[0.2em] text-slate-400">Chef Planner</p>
      <h2 className="text-3xl font-bold mt-1">Select a district and café/unit</h2>
      <p className="text-slate-600 mt-3">The planner stays blank until a location is selected so the app does not imply a rotation has already been started.</p>
    </div>
  );
}

function DatabaseAlignmentNotice({ district, cafe, week, rotation }) {
  const records = buildDatabaseRecordsForRotation({ week, district, cafe, rotation });
  return (
    <div className="mt-4 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
      <p className="font-bold">Database alignment</p>
      <p className="mt-1">Save Draft and Submit Rotation now generate database-ready records using the master column labels. Current record preview: <span className="font-bold">{records.length}</span> row{records.length === 1 ? "" : "s"} for this café/week.</p>
    </div>
  );
}


function CompactSystemStatusPanel({ district, cafe, week, rotation, loadStatus, syncStatus, onRefreshDatabase, isRefreshCoolingDown = false }) {
  const records = buildDatabaseRecordsForRotation({ week, district, cafe, rotation });
  const isReading = loadStatus?.state === "loading" || isRefreshCoolingDown;
  const readTone = loadStatus?.state === "loaded" ? "text-emerald-800 bg-emerald-50 border-emerald-200" : loadStatus?.state === "loading" ? "text-sky-800 bg-sky-50 border-sky-200" : "text-slate-600 bg-slate-50 border-slate-200";
  const writeTone = syncStatus?.state === "synced" ? "text-emerald-800 bg-emerald-50 border-emerald-200" : syncStatus?.state === "syncing" ? "text-sky-800 bg-sky-50 border-sky-200" : syncStatus?.state === "fallback" ? "text-amber-800 bg-amber-50 border-amber-200" : "text-slate-600 bg-slate-50 border-slate-200";

  return (
    <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-4 text-sm shadow-sm print:hidden">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-slate-400 font-bold">System Status</p>
          <p className="mt-1 text-slate-600"><span className="font-bold text-slate-900">{APP_VERSION_STAMP}</span> · {records.length} database row{records.length === 1 ? "" : "s"} prepared for this café/week.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`rounded-full border px-3 py-1 text-xs font-bold ${readTone}`}>Read: {loadStatus?.state === "loaded" ? "connected" : loadStatus?.state || "idle"}</span>
          <span className={`rounded-full border px-3 py-1 text-xs font-bold ${writeTone}`}>Write: {syncStatus?.state === "synced" ? "synced" : syncStatus?.state || "idle"}</span>
          <button type="button" onClick={onRefreshDatabase} disabled={isReading} className="rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50">Sync Latest</button>
        </div>
      </div>
      {syncStatus?.state === "fallback" && (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
          <p className="font-bold">Fallback write needs attention</p>
          <p className="mt-1">{syncStatus.message}</p>
          {syncStatus?.missingColumns?.length > 0 && <p className="mt-1 text-xs">Missing: {syncStatus.missingColumns.join(", ")}</p>}
        </div>
      )}
    </div>
  );
}

function SmartsheetDatabaseStatusPanel({ loadStatus, syncStatus, onRefreshDatabase, isRefreshCoolingDown = false }) {
  const isReading = loadStatus?.state === "loading" || isRefreshCoolingDown;
  const toneForState = (state) => {
    if (state === "synced") return "border-emerald-200 bg-emerald-50 text-emerald-900";
    if (state === "syncing" || state === "loading") return "border-sky-200 bg-sky-50 text-sky-900";
    if (state === "fallback") return "border-amber-200 bg-amber-50 text-amber-900";
    return "border-slate-200 bg-slate-50 text-slate-700";
  };

  return (
    <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div>
          <p className="font-bold text-slate-900">Shared live database</p>
          <p className="mt-1 text-slate-500">The planner writes through Supabase first, with Smartsheet kept as the fallback and mirror.</p>
        </div>
        <button type="button" onClick={onRefreshDatabase} disabled={isReading} className="rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50">
          Sync Latest
        </button>
      </div>
      <div className="mt-3 grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className={`rounded-2xl border p-3 ${toneForState(loadStatus?.state)}`}>
          <p className="text-xs uppercase tracking-[0.16em] font-bold opacity-70">Read Status</p>
          <p className="mt-1 font-semibold">{loadStatus?.message || "Not loaded yet."}</p>
          {loadStatus?.loadedAt && <p className="mt-1 text-xs opacity-70">Last read: {loadStatus.loadedAt}</p>}
        </div>
        <div className={`rounded-2xl border p-3 ${toneForState(syncStatus?.state)}`}>
          <p className="text-xs uppercase tracking-[0.16em] font-bold opacity-70">Write Status</p>
          <p className="mt-1 font-semibold">{syncStatus?.message || "No write attempted yet."}</p>
          {syncStatus?.missingColumns?.length > 0 && (
            <div className="mt-3 rounded-xl border border-amber-300 bg-white/60 p-3 text-xs">
              <p className="font-bold">Missing Smartsheet columns to add or rename exactly:</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {syncStatus.missingColumns.map((column) => (
                  <li key={column} className="font-mono">{column}</li>
                ))}
              </ul>
            </div>
          )}
          {syncStatus?.syncedAt && <p className="mt-1 text-xs opacity-70">Last write: {syncStatus.syncedAt}</p>}
        </div>
      </div>
    </div>
  );
}

function RoxanneItemAvailability({ weekStart, records, onSaved }) {
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const projection = useMemo(() => buildRoxanneDawsonProjection(records, weekStart, { includeUnavailable: true }), [records, weekStart]);
  if (!weekStart || weekStart < ROXANNE_DAWSON_EFFECTIVE_WEEK) return null;
  const locked = isWeekLocked(weekStart, now);
  const excluded = new Set(projection?.excludedItemIds);
  const save = async (itemId, available) => {
    if (busy || isWeekLocked(weekStart)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/storage/records", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setRoxanneDawsonItemAvailability", weekStart, itemId, available }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok || result.record?.["Record ID"] !== roxanneDawsonAvailabilityId(weekStart)) {
        throw new Error(result.message || "Roxanne availability could not be saved.");
      }
      onSaved(result.record);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return <section className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4" aria-label="Roxanne item availability">
    <h3 className="font-black text-emerald-950">Roxanne Pop-Up</h3>
    <p className="text-sm text-slate-700">
      {locked ? "Locked for this service week." : !projection
        ? "Add menu items and submit the Dawson rotation to show item checkboxes here. Draft items stay private."
        : !projection.items.length
          ? "There are no Global, Carvery, or Composed Salad items on this submitted menu to offer Roxanne."
          : "Checked items from this submitted menu copy to Roxanne. Changes save immediately until Wednesday at 5 p.m. Pacific. Already-saved quantities are preserved."}
    </p>
    {error && <p role="alert" className="font-semibold text-red-800">{error}</p>}
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {projection?.items.map((item) => <label key={item.id} className="flex items-center gap-2 rounded-lg bg-white p-2 text-sm">
        <input type="checkbox" aria-label={`Offer ${item.name} to Roxanne (${item.source})`} checked={!excluded.has(item.id)} disabled={locked || busy} onChange={(event) => save(item.id, event.target.checked)} />
        <span>{item.name} <span className="text-xs text-slate-500">· {item.source === "composedSalad" ? "Composed Salad" : item.source === "global" ? "Global" : "Carvery"}</span></span>
      </label>)}
    </div>
  </section>;
}

function RotationPlannerCard({ cafe, district, menuOptions, rotation, presentationRotation = rotation, previousRotation, previousWeek, updateRotation, week, printRows, persistRotationToDatabase, databaseLoadStatus, databaseSyncStatus, databaseRecords, onAvailabilitySaved, onRefreshDatabase, isRefreshCoolingDown = false, menuConflictCount = 0 }) {
  const [preview, setPreview] = useState(null);
  const [copiedRotation, setCopiedRotation] = useState(null);
  const [submitWarningOpen, setSubmitWarningOpen] = useState(false);
  const [submitPersistError, setSubmitPersistError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editSubmitted, setEditSubmitted] = useState(false);
  const submittedRotation = isSubmittedRotation(rotation);
  const lockedForEditing = submittedRotation && !editSubmitted;
  const draftPresentationRotation = dawsonMobyGlobalPresentationRotation(presentationRotation);
  const hasDawsonMobyGlobalProjection = cafe === "Moby" && Boolean(presentationRotation.__dawsonMobyGlobalOverride);
  const guardedUpdateRotation = (patch) => {
    if (lockedForEditing) return;
    updateRotation(patch);
  };

  useEffect(() => {
    setEditSubmitted(false);
    setSubmitWarningOpen(false);
    setSubmitPersistError("");
  }, [district, cafe, week]);

  const stationOptions = subConceptOptionsForMenu(rotation.menu);
  const menuItems = globalMenuRows(rotation.menu, rotation.station);
  const categorized = categorize(menuItems);
  const items = hasDawsonMobyGlobalProjection ? selectedItems(presentationRotation, cafe, week) : selectedItems(rotation, cafe, week);
  const summary = foodSummary(items);
  const cafeStations = cafeStationsForWeek(cafe, week);
  const stationCostOverview = getStationCostOverview(hasDawsonMobyGlobalProjection ? presentationRotation : rotation, cafe, week);
  const submittedStationCostOverview = getStationCostOverview(presentationRotation, cafe, week);
  const requirements = rotationRequirements(rotation, cafe, week);
  const submitIssues = rotationRequirementIssues(requirements, cafe, { menu: rotationMenuLabel(rotation, cafe, week) || rotation.menu, duplicateMenuCount: menuConflictCount, conflictNote: menuConflictNote(district, cafe), rotation, week });
  const canSubmitRotation = requirements.canSubmit && submitIssues.length === 0;

  const updateSlot = (group, index, value) => {
    if (lockedForEditing) return;
    const next = [...(rotation[group] || EMPTY_ROTATION[group])];
    next[index] = value;
    updateRotation({ [group]: next });
  };

  const updateGrill = (field, value) => {
    if (lockedForEditing) return;
    updateRotation({ grill: { ...(rotation.grill || EMPTY_ROTATION.grill), [field]: value } });
  };
  const updateLto = (stationKey, index, value) => {
    if (lockedForEditing) return;
    const current = rotation.ltos?.[stationKey] || EMPTY_ROTATION.ltos[stationKey] || [];
    const next = [...current];
    next[index] = value;
    const patch = { ltos: { ...(rotation.ltos || EMPTY_ROTATION.ltos), [stationKey]: next } };
    if (stationKey === "soup" && !value) {
      const routes = (rotation.soupRouting || EMPTY_ROTATION.soupRouting).map((route) => ({ ...route }));
      routes[index] = { roxanne: false, brazil: false };
      patch.soupRouting = routes;
    }
    updateRotation(patch);
  };
  const updateSoupRouting = (index, destination, checked) => {
    if (lockedForEditing) return;
    const routes = (rotation.soupRouting || EMPTY_ROTATION.soupRouting).map((route) => ({ ...route }));
    routes[index] = { ...routes[index], [destination]: checked };
    updateRotation({ soupRouting: routes });
  };
  const updateCarvery = (field, value) => {
    if (lockedForEditing) return;
    updateRotation({ carvery: { ...(rotation.carvery || EMPTY_ROTATION.carvery), [field]: value } });
  };
  const updateCustomStation = (stationKey, patch) => {
    if (lockedForEditing) return;
    const current = cloneCustomStations(rotation.customStations);
    updateRotation({ customStations: { ...current, [stationKey]: { ...current[stationKey], ...patch } } });
  };
  const markDraft = () => {
    const wasSubmitted = isSubmittedRotation(rotation);
    const nextRotation = {
      ...rotation,
      status: wasSubmitted ? "Submitted" : "Draft",
      updatedAt: nowStamp(),
      submittedAt: wasSubmitted ? rotation.submittedAt || nowStamp() : "",
      submittedBy: rotation.submittedBy || "Chef",
    };
    updateRotation(nextRotation);
    persistRotationToDatabase?.(nextRotation, { requirePrimary: wasSubmitted });
  };
  const submitRotation = async () => {
    if (!canSubmitRotation) {
      setSubmitWarningOpen(true);
      return;
    }
    const stamp = nowStamp();
    const nextRotation = { ...rotation, status: "Submitted", updatedAt: stamp, submittedAt: stamp, submittedBy: "Chef" };
    setIsSubmitting(true);
    setSubmitPersistError("");
    try {
      await persistRotationToDatabase?.(nextRotation, { optimistic: false, requirePrimary: true });
      updateRotation(nextRotation);
      setEditSubmitted(false);
      setSubmitWarningOpen(false);
    } catch (error) {
      setSubmitPersistError(error?.message || "The app could not confirm this submission in the live database. Please try again.");
      setSubmitWarningOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };
  const copyCurrentRotation = () => {
    const copy = { ...rotation, status: "Draft", updatedAt: "", submittedAt: "", submittedBy: "" };
    setCopiedRotation(copy);
  };
  const loadCopiedRotation = () => {
    if (!copiedRotation) return;
    const nextRotation = { ...copiedRotation, status: "Draft", updatedAt: nowStamp(), submittedAt: "", submittedBy: "Chef" };
    updateRotation(nextRotation);
    persistRotationToDatabase?.(nextRotation);
  };
  const applyPreview = () => {
    if (!preview || lockedForEditing) return;
    const nextRotation = { ...rotation, ...preview.global, uploadedLtos: preview.uploadedLtos, updatedAt: nowStamp(), submittedBy: "Chef" };
    updateRotation(nextRotation);
    persistRotationToDatabase?.(nextRotation);
    setPreview(null);
  };

  return (
    <div className="rounded-lg bg-white border border-slate-200 p-6 shadow-sm">
      <PlannerControlsPanel
        cafe={cafe}
        district={district}
        copiedRotation={copiedRotation}
        onCopy={copyCurrentRotation}
        onLoad={loadCopiedRotation}
        preview={preview}
        setPreview={setPreview}
        applyPreview={applyPreview}
        week={week}
        previousWeek={previousWeek}
        previousRotation={previousRotation}
        printRows={printRows}
        rotation={rotation}
        requirements={requirements}
        submitIssues={submitIssues}
        canSubmit={canSubmitRotation}
        isSubmitting={isSubmitting}
        onSaveDraft={markDraft}
        onSubmit={submitRotation}
      />
      {submitWarningOpen && (
        <SubmitBlockedModal
          cafe={cafe}
          menu={rotation.menu}
          issues={submitIssues}
          onClose={() => setSubmitWarningOpen(false)}
        />
      )}
      {submitPersistError && (
        <SubmitSaveFailedModal
          message={submitPersistError}
          onClose={() => setSubmitPersistError("")}
        />
      )}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500 font-bold">Chef Planner</p>
          <h2 className="text-3xl font-bold mt-1">{cafe}</h2>
          {cafe === "Nitro" && <p className="text-sm text-slate-500 mt-1">Frontier follows Nitro for tracking.</p>}
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs font-bold ${submittedRotation ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-amber-50 border-amber-200 text-amber-800"}`}>
          {rotation.status || "Draft"}
        </span>
      </div>

      {district === "North" && cafe === "Dawson" && <RoxanneItemAvailability key={week} weekStart={parseWeekStart(week)} records={databaseRecords} onSaved={onAvailabilitySaved} />}
      {lockedForEditing ? (
        <SubmittedRotationRecap cafe={cafe} week={week} rotation={presentationRotation} previousRotation={previousRotation} rows={submittedStationCostOverview} onEdit={() => setEditSubmitted(true)} />
      ) : (
        <>
          <StationPills cafe={cafe} stations={cafeStations} />
          <PlannerSnapshot rotation={hasDawsonMobyGlobalProjection ? draftPresentationRotation : rotation} items={items} />
          <StationCostOverview rows={stationCostOverview} />

          {cafeStations.map((stationKey) => (
            <CafeStationSection
              key={stationKey}
              stationKey={stationKey}
              district={district}
              cafe={cafe}
              week={week}
              rotation={stationKey === "global" && hasDawsonMobyGlobalProjection ? draftPresentationRotation : rotation}
              dawsonMobyGlobalOverride={stationKey === "global" ? presentationRotation.__dawsonMobyGlobalOverride : null}
              previousRotation={previousRotation}
              previousWeek={previousWeek}
              menuOptions={menuOptions}
              stationOptions={stationOptions}
              categorized={categorized}
              updateRotation={guardedUpdateRotation}
              updateSlot={updateSlot}
              updateGrill={updateGrill}
              updateLto={updateLto}
              updateSoupRouting={updateSoupRouting}
              updateCarvery={updateCarvery}
              updateCustomStation={updateCustomStation}
              summary={summary}
              selectedItems={items}
            />
          ))}
        </>
      )}
      <CompactSystemStatusPanel district={district} cafe={cafe} week={week} rotation={rotation} loadStatus={databaseLoadStatus} syncStatus={databaseSyncStatus} onRefreshDatabase={onRefreshDatabase} isRefreshCoolingDown={isRefreshCoolingDown} />
    </div>
  );
}

function selectedCalorieRange(items) {
  const entreeCalories = items.filter((row) => selectionRole(row) === "entree").map(getCalories).filter((value) => value != null).sort((a, b) => a - b);
  const sideCalories = items.filter((row) => selectionRole(row) === "side").map(getCalories).filter((value) => value != null).sort((a, b) => a - b);
  const subRecipeCalories = items.filter((row) => selectionRole(row) === "subRecipe").map(getCalories).filter((value) => value != null).reduce((sum, value) => sum + value, 0);
  if (!entreeCalories.length) return { low: null, high: null };
  const sideCount = Math.min(2, sideCalories.length);
  const low = entreeCalories[0] + sideCalories.slice(0, sideCount).reduce((sum, value) => sum + value, 0) + subRecipeCalories;
  const high = entreeCalories[entreeCalories.length - 1] + (sideCount ? sideCalories.slice(-sideCount) : []).reduce((sum, value) => sum + value, 0) + subRecipeCalories;
  return { low, high };
}

function calorieRangeLabel(items) {
  const range = selectedCalorieRange(items);
  if (range.low == null || range.high == null) return "Calories pending";
  if (range.low === range.high) return `${range.low} cal`;
  return `${range.low}-${range.high} cal`;
}

function cleanMenuTitle(menu = "") {
  return String(menu || "").replace(/^AMZ\+RA:\s*/i, "").replace(/^AMZ:\s*/i, "").trim() || "Menu pending";
}

function dietSuffix(row) {
  const diet = getDiet(row);
  if (diet === "Vegan") return " VN";
  if (diet === "Vegetarian") return " V";
  return "";
}

function customerMenuSummary(block = {}) {
  const rows = selectedRowsFromGlobalBlock(block, { unique: true });
  const entreeCount = rows.filter((row) => selectionRole(row) === "entree").length;
  const sideCount = rows.filter((row) => selectionRole(row) === "side").length;
  const subRecipeCount = rows.filter((row) => selectionRole(row) === "subRecipe").length;
  if (!rows.length) return "Selections pending.";
  const parts = [];
  if (entreeCount) parts.push(`choice of ${entreeCount} protein${entreeCount === 1 ? "" : "s"}`);
  if (sideCount) parts.push(`${sideCount} side${sideCount === 1 ? "" : "s"}`);
  if (subRecipeCount) parts.push(`${subRecipeCount} sauce or composed component${subRecipeCount === 1 ? "" : "s"}`);
  return parts.length ? `Featuring ${parts.join(", ")}.` : "Composed menu selections ready for service.";
}

function dopplerCurrentGlobalBlock(rotation = {}) {
  return {
    menu: rotation.menu || "",
    station: rotation.station || "",
    entrees: rotation.entrees || [],
    sides: rotation.sides || [],
    subRecipes: rotation.subRecipes || [],
    extensions: rotation.extensions || [],
  };
}

function buildDopplerMenuPacket({ rotation, previousRotation, week, previousWeek }) {
  const carryoverBlock = carryoverGlobalBlock(previousRotation);
  const currentBlock = dopplerCurrentGlobalBlock(rotation);
  const promo = rotation.promotionOverride || EMPTY_ROTATION.promotionOverride;
  const stationRows = (stationKey) => ltoSelectedRows(rotation, stationKey, { unique: true });
  const sections = [
    {
      page: 2,
      title: "Salt + Char",
      subtitle: "Grill Fresh Five",
      items: grillSelectedRows(rotation, { unique: true }).slice(0, 1),
      note: "Rewrites the highlighted Fresh Five grill item."
    },
    {
      page: 4,
      title: cleanMenuTitle(carryoverBlock.menu),
      subtitle: `Monday + Tuesday carryover${previousWeek ? ` from ${previousWeek}` : ""}`,
      block: carryoverBlock,
      items: selectedRowsFromGlobalBlock(carryoverBlock, { unique: true }),
      summary: customerMenuSummary(carryoverBlock),
      calories: calorieRangeLabel(selectedRowsFromGlobalBlock(carryoverBlock, { unique: true }))
    },
    ...(promo.enabled ? [{
      page: "Marketing Insert",
      title: "<Use 8.5x11 from Marketing>",
      subtitle: promo.name || "Promotion override",
      items: [],
      note: "Insert the provided promotion menu page here."
    }] : []),
    {
      page: 5,
      title: cleanMenuTitle(currentBlock.menu),
      subtitle: "Wednesday through Friday",
      block: currentBlock,
      items: selectedRowsFromGlobalBlock(currentBlock, { unique: true }),
      summary: customerMenuSummary(currentBlock),
      calories: calorieRangeLabel(selectedRowsFromGlobalBlock(currentBlock, { unique: true }))
    },
    {
      page: 6,
      title: "Pizza LTOs",
      subtitle: "Pizza menu selections",
      items: stationRows("pizza").slice(0, 2),
      note: "Maps to the two changing pizza selections."
    },
    {
      page: stationRows("salad").length > 1 ? "8 + 9" : 8,
      title: "Zane's Salad",
      subtitle: stationRows("salad").length > 1 ? "Two Fresh Five salads" : "Fresh Five salad",
      items: stationRows("salad"),
      note: "If only one salad is selected, generate one page."
    },
    {
      page: 10,
      title: "Paninoteca Deli",
      subtitle: "Fresh Five deli selection",
      items: stationRows("deli").slice(0, 1),
      note: "Maps to the deli menu page."
    }
  ];
  return { week, sections };
}

function packetSafeFileName(packet) {
  return `Doppler-menu-packet-${String(packet.week || "week").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}.html`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function generatedMenuPageHtml(section) {
  const items = section.items || [];
  const entrees = items.filter((row) => selectionRole(row) === "entree");
  const sides = items.filter((row) => selectionRole(row) === "side");
  const otherItems = items.filter((row) => !["entree", "side"].includes(selectionRole(row)));
  const entreeHtml = entrees.map((item) => `
    <div class="entree">
      <h3>${escapeHtml(titleCase(getDisplayName(item) || getItemIdentity(item)))}${escapeHtml(dietSuffix(item))}</h3>
      ${getDescription(item) ? `<p>${escapeHtml(getDescription(item))}</p>` : ""}
    </div>
  `).join("");
  const sideHtml = sides.length ? `
    <div class="sideBox">
      <p class="sectionLabel">Sides 2.55</p>
      <div class="chips">
        ${sides.map((item) => `<span>${escapeHtml(titleCase(getDisplayName(item) || getItemIdentity(item)))}${escapeHtml(dietSuffix(item))}${getCalories(item) == null ? "" : ` - ${getCalories(item)} cal`}</span>`).join("")}
      </div>
    </div>
  ` : "";
  const otherHtml = otherItems.map((item) => `
    <div class="other">
      <h3>${escapeHtml(titleCase(getDisplayName(item) || getItemIdentity(item)))}${escapeHtml(dietSuffix(item))}</h3>
      ${getDescription(item) ? `<p>${escapeHtml(getDescription(item))}</p>` : ""}
    </div>
  `).join("");
  return `
    <section class="menuPage">
      <div class="pageTop">
        <div>
          <p class="eyebrow">Page ${escapeHtml(section.page)}</p>
          <h2>${escapeHtml(section.title)}</h2>
          <p class="subtitle">${escapeHtml(section.subtitle || "")}</p>
        </div>
        ${section.calories ? `<span class="caloriePill">${escapeHtml(section.calories)}</span>` : ""}
      </div>
      ${section.summary ? `<div class="summary">${escapeHtml(section.summary)}</div>` : ""}
      ${section.note ? `<p class="note">${escapeHtml(section.note)}</p>` : ""}
      ${items.length ? `<div class="items">${entreeHtml}${sideHtml}${otherHtml}</div>` : `<p class="pending">Selection pending.</p>`}
    </section>
  `;
}

function dopplerMenuPacketHtml(packet) {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Doppler Generated Menu Packet</title>
    <style>
      body { margin: 0; background: #f6f7f9; color: #0f172a; font-family: Arial, sans-serif; }
      main { max-width: 960px; margin: 0 auto; padding: 28px; }
      .cover { background: #061020; color: white; border-radius: 28px; padding: 28px; margin-bottom: 18px; }
      .cover p { color: #9fb2c7; font-weight: 700; margin: 8px 0 0; }
      .menuPage { page-break-inside: avoid; background: #fff; border: 1px solid #dbe3ea; border-radius: 24px; padding: 28px; margin-bottom: 18px; box-shadow: 0 18px 40px rgba(15, 23, 42, 0.08); }
      .pageTop { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; }
      .eyebrow, .sectionLabel { margin: 0; color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; font-weight: 900; }
      h1 { margin: 0; font-size: 34px; }
      h2 { margin: 8px 0 0; font-size: 30px; line-height: 1.08; }
      h3 { margin: 0; font-size: 20px; }
      .subtitle { margin: 8px 0 0; color: #64748b; font-weight: 800; }
      .caloriePill { border-radius: 999px; border: 1px solid #cbd5e1; background: #fff; color: #334155; padding: 8px 12px; font-weight: 900; white-space: nowrap; }
      .summary { margin-top: 18px; background: #fff; border: 1px solid #e2e8f0; border-left: 5px solid #b99b55; border-radius: 16px; padding: 14px; color: #334155; font-weight: 800; }
      .note, .pending { margin-top: 18px; border: 1px solid #e2e8f0; border-radius: 16px; padding: 14px; color: #475569; font-weight: 800; background: #fff; }
      .pending { border-color: #cbd5e1; background: #f8fafc; color: #475569; }
      .items { margin-top: 18px; display: grid; gap: 12px; }
      .entree { background: #fff; border: 1px solid #e2e8f0; border-left: 5px solid #0f172a; border-radius: 16px; padding: 14px; }
      .entree p, .other p { margin: 6px 0 0; line-height: 1.45; font-weight: 700; color: #475569; }
      .sideBox, .other { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 14px; }
      .chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
      .chips span { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 999px; padding: 7px 11px; font-weight: 900; }
      @media print {
        body { background: #fff; }
        main { max-width: none; padding: 10mm; }
        .cover, .menuPage { box-shadow: none; }
        .menuPage { break-inside: avoid; }
      }
    </style>
  </head>
  <body>
    <main>
      <section class="cover">
        <p class="eyebrow">Generated Menu Packet</p>
        <h1>Doppler Cafe</h1>
        <p>${escapeHtml(packet.week || "")}</p>
      </section>
      ${packet.sections.map(generatedMenuPageHtml).join("")}
    </main>
  </body>
</html>`;
}

function downloadDopplerMenuPacket(packet) {
  const blob = new Blob([dopplerMenuPacketHtml(packet)], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = packetSafeFileName(packet);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function xmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function pptText(value, maxLength = 160) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength).trim();
  return cut.includes(" ") ? cut.slice(0, cut.lastIndexOf(" ")).trim() : cut;
}

function emu(value) {
  return Math.round(value * 914400);
}

function pptColor(value = "#0f172a") {
  return String(value).replace("#", "").toUpperCase();
}

function pptShapeText({ id, x, y, w, h, text, fontSize = 18, bold = false, italic = false, color = "#0f172a", align = "l", fill = null, line = null }) {
  const paragraphs = String(text || " ")
    .split("\n")
    .map((line) => `
      <a:p>
        <a:pPr algn="${align}"/>
        <a:r>
          <a:rPr lang="en-US" sz="${Math.round(fontSize * 100)}"${bold ? ' b="1"' : ""}${italic ? ' i="1"' : ""}>
            <a:solidFill><a:srgbClr val="${pptColor(color)}"/></a:solidFill>
            <a:latin typeface="Aptos"/>
          </a:rPr>
          <a:t>${xmlEscape(line || " ")}</a:t>
        </a:r>
      </a:p>
    `)
    .join("");
  return `
    <p:sp>
      <p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
      <p:spPr>
        <a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>
        ${fill ? `<a:solidFill><a:srgbClr val="${pptColor(fill)}"/></a:solidFill>` : "<a:noFill/>"}
        ${line ? `<a:ln w="9525"><a:solidFill><a:srgbClr val="${pptColor(line)}"/></a:solidFill></a:ln>` : "<a:ln><a:noFill/></a:ln>"}
      </p:spPr>
      <p:txBody><a:bodyPr wrap="square" anchor="mid" lIns="91440" rIns="91440" tIns="45720" bIns="45720"/><a:lstStyle/>${paragraphs}</p:txBody>
    </p:sp>
  `;
}

function pptRect({ id, x, y, w, h, fill = "#ffffff", line = "#dbeafe" }) {
  return `
    <p:sp>
      <p:nvSpPr><p:cNvPr id="${id}" name="Card ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
      <p:spPr>
        <a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>
        <a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>
        <a:solidFill><a:srgbClr val="${pptColor(fill)}"/></a:solidFill>
        <a:ln w="12700"><a:solidFill><a:srgbClr val="${pptColor(line)}"/></a:solidFill></a:ln>
      </p:spPr>
    </p:sp>
  `;
}

function pptSlideXml(shapes) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
    <p:cSld>
      <p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
      <p:spTree>
        <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
        <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(8.5)}" cy="${emu(11)}"/><a:chOff x="0" y="0"/><a:chExt cx="${emu(8.5)}" cy="${emu(11)}"/></a:xfrm></p:grpSpPr>
        ${shapes.join("")}
      </p:spTree>
    </p:cSld>
    <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
  </p:sld>`;
}

function pptItemText(item) {
  const name = titleCase(getDisplayName(item) || getItemIdentity(item));
  const calories = getCalories(item);
  const retail = getSuggestedRetailPrice(item);
  const meta = [
    calories == null ? null : `${calories} cal`,
    retail == null ? null : money(retail),
  ].filter(Boolean).join(" / ");
  const description = getDescription(item);
  return `${name}${dietSuffix(item)}${meta ? ` - ${meta}` : ""}${description ? `\n${pptText(description, 132)}` : ""}`;
}

function pptSectionSlide(section, index) {
  let shapeId = 2;
  const shapes = [
    pptShapeText({ id: shapeId++, x: 0.45, y: 0.35, w: 7.6, h: 0.28, text: "DOPPLER MENU GENERATOR", fontSize: 10, bold: true, color: "#64748b", align: "c" }),
    pptShapeText({ id: shapeId++, x: 0.45, y: 0.65, w: 7.6, h: 0.55, text: section.title || "Menu", fontSize: 26, bold: true, color: "#071225", align: "c" }),
    pptShapeText({ id: shapeId++, x: 0.65, y: 1.25, w: 7.2, h: 0.34, text: section.subtitle || "", fontSize: 12, bold: true, color: "#7c5f21", align: "c" }),
    pptRect({ id: shapeId++, x: 0.55, y: 1.78, w: 7.4, h: 8.55, fill: "#f8fafc", line: "#d9c28b" }),
  ];
  if (section.calories) {
    shapes.push(pptShapeText({ id: shapeId++, x: 5.95, y: 1.92, w: 1.65, h: 0.38, text: section.calories, fontSize: 11, bold: true, color: "#0f172a", align: "c", fill: "#ffffff", line: "#d9c28b" }));
  }
  if (section.summary) {
    shapes.push(pptShapeText({ id: shapeId++, x: 0.9, y: 2.0, w: 6.7, h: 0.58, text: pptText(section.summary, 150), fontSize: 13, bold: true, italic: true, color: "#334155", align: "c" }));
  }
  const items = (section.items || []).slice(0, 8);
  const startY = section.summary ? 2.75 : 2.25;
  if (!items.length) {
    shapes.push(pptShapeText({ id: shapeId++, x: 1.05, y: 3.0, w: 6.4, h: 0.7, text: section.note || "Selection pending.", fontSize: 18, bold: true, color: "#64748b", align: "c" }));
  } else {
    items.forEach((item, itemIndex) => {
      const y = startY + itemIndex * 0.86;
      shapes.push(pptRect({ id: shapeId++, x: 0.9, y, w: 6.7, h: 0.72, fill: "#ffffff", line: "#e2e8f0" }));
      shapes.push(pptShapeText({ id: shapeId++, x: 1.05, y: y + 0.08, w: 6.4, h: 0.56, text: pptItemText(item), fontSize: 11, bold: itemIndex === 0, color: "#0f172a", align: "l" }));
    });
    if ((section.items || []).length > items.length) {
      shapes.push(pptShapeText({ id: shapeId++, x: 1.05, y: startY + items.length * 0.86, w: 6.4, h: 0.4, text: `+ ${(section.items || []).length - items.length} more selected item(s)`, fontSize: 12, bold: true, color: "#64748b", align: "c" }));
    }
  }
  shapes.push(pptShapeText({ id: shapeId++, x: 0.65, y: 10.35, w: 7.2, h: 0.22, text: `Page ${index + 1} - generated from Neighborhood Rotations`, fontSize: 8, color: "#64748b", align: "c" }));
  return pptSlideXml(shapes);
}

function pptCoverSlide(packet) {
  const shapes = [
    pptRect({ id: 2, x: 0.5, y: 0.5, w: 7.5, h: 10, fill: "#071225", line: "#d9c28b" }),
    pptShapeText({ id: 3, x: 0.85, y: 2.45, w: 6.8, h: 0.35, text: "DOPPLER CAFE", fontSize: 14, bold: true, color: "#d9c28b", align: "c" }),
    pptShapeText({ id: 4, x: 0.85, y: 3.0, w: 6.8, h: 1.2, text: "Generated Menu Packet", fontSize: 34, bold: true, color: "#ffffff", align: "c" }),
    pptShapeText({ id: 5, x: 1.1, y: 4.35, w: 6.3, h: 0.5, text: packet.week || "", fontSize: 18, bold: true, color: "#e2e8f0", align: "c" }),
    pptShapeText({ id: 6, x: 1.25, y: 6.0, w: 6.0, h: 0.9, text: "Menus generated from the current Doppler selections.", fontSize: 18, color: "#cbd5e1", align: "c" }),
  ];
  return pptSlideXml(shapes);
}

function pptContentTypes(slideCount) {
  const slideOverrides = Array.from({ length: slideCount }, (_, index) => `<Override PartName="/ppt/slides/slide${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
    <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
    <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
    ${slideOverrides}
  </Types>`;
}

function pptPresentationXml(slideCount) {
  const slides = Array.from({ length: slideCount }, (_, index) => `<p:sldId id="${256 + index}" r:id="rId${index + 1}"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
    <p:sldIdLst>${slides}</p:sldIdLst>
    <p:sldSz cx="${emu(8.5)}" cy="${emu(11)}" type="custom"/>
    <p:notesSz cx="${emu(8.5)}" cy="${emu(11)}"/>
  </p:presentation>`;
}

function pptPresentationRels(slideCount) {
  const slideRels = Array.from({ length: slideCount }, (_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${index + 1}.xml"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${slideRels}</Relationships>`;
}

function pptRootRels() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
    <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
    <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
    <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
  </Relationships>`;
}

function pptCoreXml() {
  const now = new Date().toISOString();
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
    <dc:title>Doppler Generated Menu Packet</dc:title>
    <dc:creator>Culinary Tools Platform</dc:creator>
    <cp:lastModifiedBy>Culinary Tools Platform</cp:lastModifiedBy>
    <dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
    <dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
  </cp:coreProperties>`;
}

function pptAppXml(slideCount) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
    <Application>Culinary Tools Platform</Application>
    <PresentationFormat>Custom</PresentationFormat>
    <Slides>${slideCount}</Slides>
  </Properties>`;
}

const zipCrcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = zipCrcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function littleEndian(value, bytes) {
  const out = new Uint8Array(bytes);
  for (let index = 0; index < bytes; index += 1) out[index] = (value >>> (index * 8)) & 0xff;
  return out;
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function zipDateTime(date = new Date()) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = Math.max(date.getFullYear(), 1980) - 1980;
  return { time, date: (year << 9) | (month << 5) | day };
}

function createZipBlob(files) {
  const encoder = new TextEncoder();
  const { time, date } = zipDateTime();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  files.forEach(([name, content]) => {
    const nameBytes = encoder.encode(name);
    const dataBytes = typeof content === "string" ? encoder.encode(content) : content;
    const crc = crc32(dataBytes);
    const localHeader = concatBytes([
      littleEndian(0x04034b50, 4), littleEndian(20, 2), littleEndian(0x0800, 2), littleEndian(0, 2),
      littleEndian(time, 2), littleEndian(date, 2), littleEndian(crc, 4), littleEndian(dataBytes.length, 4),
      littleEndian(dataBytes.length, 4), littleEndian(nameBytes.length, 2), littleEndian(0, 2), nameBytes,
    ]);
    localParts.push(localHeader, dataBytes);
    const centralHeader = concatBytes([
      littleEndian(0x02014b50, 4), littleEndian(20, 2), littleEndian(20, 2), littleEndian(0x0800, 2),
      littleEndian(0, 2), littleEndian(time, 2), littleEndian(date, 2), littleEndian(crc, 4),
      littleEndian(dataBytes.length, 4), littleEndian(dataBytes.length, 4), littleEndian(nameBytes.length, 2),
      littleEndian(0, 2), littleEndian(0, 2), littleEndian(0, 2), littleEndian(0, 2), littleEndian(0, 4),
      littleEndian(offset, 4), nameBytes,
    ]);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  });
  const centralDirectory = concatBytes(centralParts);
  const localFileData = concatBytes(localParts);
  const end = concatBytes([
    littleEndian(0x06054b50, 4), littleEndian(0, 2), littleEndian(0, 2), littleEndian(files.length, 2),
    littleEndian(files.length, 2), littleEndian(centralDirectory.length, 4), littleEndian(localFileData.length, 4),
    littleEndian(0, 2),
  ]);
  return new Blob([localFileData, centralDirectory, end], { type: "application/vnd.openxmlformats-officedocument.presentationml.presentation" });
}

function readUint16(view, offset) {
  return view.getUint16(offset, true);
}

function readUint32(view, offset) {
  return view.getUint32(offset, true);
}

async function inflateZipEntry(bytes) {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("PowerPoint template generation needs browser decompression support.");
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzipPptxTemplate(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  let eocdOffset = -1;
  for (let index = bytes.length - 22; index >= 0; index -= 1) {
    if (readUint32(view, index) === 0x06054b50) {
      eocdOffset = index;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("Could not read PowerPoint template.");
  const fileCount = readUint16(view, eocdOffset + 10);
  let centralOffset = readUint32(view, eocdOffset + 16);
  const decoder = new TextDecoder();
  const entries = new Map();
  for (let fileIndex = 0; fileIndex < fileCount; fileIndex += 1) {
    if (readUint32(view, centralOffset) !== 0x02014b50) break;
    const method = readUint16(view, centralOffset + 10);
    const compressedSize = readUint32(view, centralOffset + 20);
    const nameLength = readUint16(view, centralOffset + 28);
    const extraLength = readUint16(view, centralOffset + 30);
    const commentLength = readUint16(view, centralOffset + 32);
    const localOffset = readUint32(view, centralOffset + 42);
    const name = decoder.decode(bytes.slice(centralOffset + 46, centralOffset + 46 + nameLength));
    const localNameLength = readUint16(view, localOffset + 26);
    const localExtraLength = readUint16(view, localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = bytes.slice(dataStart, dataStart + compressedSize);
    const data = method === 0 ? compressed : await inflateZipEntry(compressed);
    entries.set(name, data);
    centralOffset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

function bytesToText(bytes) {
  return new TextDecoder().decode(bytes);
}

function textToBytes(text) {
  return new TextEncoder().encode(text);
}

function removeXmlHighlights(doc) {
  const highlights = Array.from(doc.getElementsByTagNameNS("http://schemas.openxmlformats.org/drawingml/2006/main", "highlight"));
  highlights.forEach((node) => node.parentNode?.removeChild(node));
}

function cleanRunStyleFromTextNode(textNode, { color = "000000", fontSize = null, bold = null } = {}) {
  const aNs = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const run = textNode?.parentNode;
  if (!run) return;
  let rPr = Array.from(run.childNodes).find((node) => node.localName === "rPr");
  if (!rPr) {
    rPr = textNode.ownerDocument.createElementNS(aNs, "a:rPr");
    run.insertBefore(rPr, run.firstChild);
  }
  Array.from(rPr.getElementsByTagNameNS(aNs, "highlight")).forEach((node) => node.parentNode?.removeChild(node));
  Array.from(rPr.childNodes).filter((node) => node.localName === "solidFill").forEach((node) => node.parentNode?.removeChild(node));
  const solidFill = textNode.ownerDocument.createElementNS(aNs, "a:solidFill");
  const srgb = textNode.ownerDocument.createElementNS(aNs, "a:srgbClr");
  srgb.setAttribute("val", color);
  solidFill.appendChild(srgb);
  rPr.appendChild(solidFill);
  if (fontSize != null) rPr.setAttribute("sz", String(Math.round(fontSize * 100)));
  if (bold != null) rPr.setAttribute("b", bold ? "1" : "0");
}

function shapeByPowerPointName(doc, shapeName) {
  const props = Array.from(doc.getElementsByTagNameNS("http://schemas.openxmlformats.org/presentationml/2006/main", "cNvPr"));
  const prop = props.find((node) => node.getAttribute("name") === shapeName);
  return prop?.parentNode?.parentNode || null;
}

function setShapeLines(doc, shapeName, lines, options = {}) {
  const aNs = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const shape = shapeByPowerPointName(doc, shapeName);
  const txBody = shape?.getElementsByTagNameNS("http://schemas.openxmlformats.org/presentationml/2006/main", "txBody")[0]
    || shape?.getElementsByTagNameNS(aNs, "txBody")[0];
  if (!shape || !txBody) return;
  removeXmlHighlights(shape.ownerDocument);
  const firstRunProperties = txBody.getElementsByTagNameNS(aNs, "rPr")[0]?.cloneNode(true);
  Array.from(txBody.getElementsByTagNameNS(aNs, "p")).forEach((paragraph) => paragraph.parentNode?.removeChild(paragraph));
  const cleanLines = (lines.length ? lines : [" "]).map((line) => String(line || " "));
  cleanLines.forEach((line) => {
    const paragraph = doc.createElementNS(aNs, "a:p");
    const paragraphProperties = doc.createElementNS(aNs, "a:pPr");
    paragraphProperties.setAttribute("algn", options.align || "ctr");
    paragraph.appendChild(paragraphProperties);
    const run = doc.createElementNS(aNs, "a:r");
    if (firstRunProperties) run.appendChild(firstRunProperties.cloneNode(true));
    const text = doc.createElementNS(aNs, "a:t");
    text.textContent = line;
    run.appendChild(text);
    paragraph.appendChild(run);
    txBody.appendChild(paragraph);
    cleanRunStyleFromTextNode(text, {
      color: options.color || "000000",
      fontSize: options.fontSize,
      bold: options.bold,
    });
  });
}

function replaceTemplateTextSequence(doc, needle, replacementLines, options = {}) {
  const aNs = "http://schemas.openxmlformats.org/drawingml/2006/main";
  const nodes = Array.from(doc.getElementsByTagNameNS(aNs, "t"));
  const index = nodes.findIndex((node) => String(node.textContent || "").includes(needle));
  if (index < 0) return;
  const clearCount = Math.max(options.clearCount || replacementLines.length, replacementLines.length);
  for (let lineIndex = 0; lineIndex < clearCount; lineIndex += 1) {
    const node = nodes[index + lineIndex];
    if (!node) continue;
    node.textContent = String(replacementLines[lineIndex] || " ");
    cleanRunStyleFromTextNode(node, {
      color: options.color || "000000",
      fontSize: options.fontSize,
      bold: options.bold,
    });
  }
}

function templateMenuName(item) {
  return `${titleCase(getDisplayName(item) || getItemIdentity(item))}${dietSuffix(item)}`;
}

function templateItemMeta(item) {
  if (!item) return "";
  const calories = getCalories(item);
  const retail = getSuggestedRetailPrice(item);
  return [
    calories == null ? null : `${calories} cal`,
    retail == null ? null : money(retail),
  ].filter(Boolean).join(" / ");
}

function templateItemLines(item, { includeDescription = false } = {}) {
  if (!item) return [" ", " ", " "];
  const name = templateMenuName(item);
  const meta = templateItemMeta(item);
  if (!includeDescription) return [name, meta, " "];
  const description = pptText(getDescription(item), 80);
  return [name, description, meta];
}

function templateOneLineItem(item) {
  if (!item) return " ";
  const meta = templateItemMeta(item);
  return `${templateMenuName(item)}${meta ? ` - ${meta}` : ""}`;
}

function templateFreshFiveLines(item) {
  if (!item) return [" ", " ", " "];
  const name = `${titleCase(getDisplayName(item) || getItemIdentity(item))}${dietSuffix(item)}`;
  return [name, templateItemMeta(item), " "];
}

function templateTableRowCells(item) {
  if (!item) return [" ", " ", " ", " "];
  const retail = getSuggestedRetailPrice(item);
  const calories = getCalories(item);
  return [
    templateMenuName(item),
    " ",
    calories == null ? " " : `${calories} cal`,
    retail == null ? " " : money(retail),
  ];
}

function templateGlobalLines(block) {
  const rows = selectedRowsFromGlobalBlock(block, { unique: true });
  const entrees = rows.filter((row) => selectionRole(row) === "entree");
  const sides = rows.filter((row) => selectionRole(row) === "side");
  const lines = [];
  entrees.slice(0, 5).forEach((item) => lines.push(templateOneLineItem(item)));
  if (sides.length) {
    if (lines.length) lines.push(" ");
    lines.push("Sides | 2.55");
    sides.slice(0, 6).forEach((item) => lines.push(`${titleCase(getDisplayName(item) || getItemIdentity(item))}${getCalories(item) == null ? "" : ` ${getCalories(item)} cal`}`));
  }
  return lines.length ? lines : ["Selections pending"];
}

function serializeXml(doc) {
  return new XMLSerializer().serializeToString(doc);
}

function patchDopplerTemplateSlide(xml, patcher) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, "application/xml");
  removeXmlHighlights(doc);
  patcher(doc);
  return serializeXml(doc);
}

function patchDopplerTemplateEntries(entries, packet) {
  const carryover = packet.sections.find((section) => String(section.subtitle || "").includes("carryover"));
  const current = packet.sections.find((section) => String(section.subtitle || "").includes("Wednesday"));
  const grill = packet.sections.find((section) => section.subtitle === "Grill Fresh Five");
  const pizza = packet.sections.find((section) => section.title === "Pizza LTOs");
  const salad = packet.sections.find((section) => section.title === "Zane's Salad");
  const deli = packet.sections.find((section) => section.title === "Paninoteca Deli");
  const patch = (path, patcher) => {
    const xml = entries.get(path);
    if (!xml) return;
    entries.set(path, textToBytes(patchDopplerTemplateSlide(bytesToText(xml), patcher)));
  };
  patch("ppt/slides/slide2.xml", (doc) => {
    replaceTemplateTextSequence(doc, "FRESH 5: BLACKENED", templateFreshFiveLines(grill?.items?.[0]), { clearCount: 6, fontSize: 13, color: "000000" });
  });
  patch("ppt/slides/slide4.xml", (doc) => {
    setShapeLines(doc, "TextBox 16", [carryover?.title || "Menu pending", carryover?.calories || "calories pending"], { fontSize: 30, bold: true, align: "ctr" });
    setShapeLines(doc, "TextBox 26", [carryover?.summary || "Selections pending."], { fontSize: 17, italic: true, align: "ctr" });
    setShapeLines(doc, "TextBox 7", templateGlobalLines(carryover?.block || {}), { fontSize: 17, bold: false, align: "ctr" });
  });
  patch("ppt/slides/slide5.xml", (doc) => {
    setShapeLines(doc, "TextBox 16", [current?.title || "Menu pending", current?.calories || "calories pending"], { fontSize: 30, bold: true, align: "ctr" });
    setShapeLines(doc, "TextBox 26", [current?.summary || "Selections pending."], { fontSize: 17, italic: true, align: "ctr" });
    setShapeLines(doc, "TextBox 7", templateGlobalLines(current?.block || {}), { fontSize: 17, bold: false, align: "ctr" });
  });
  patch("ppt/slides/slide6.xml", (doc) => {
    const pizzaItems = pizza?.items || [];
    replaceTemplateTextSequence(doc, "GARDEN PESTO", templateTableRowCells(pizzaItems[0]), { clearCount: 4, fontSize: 12, color: "000000", bold: false });
    replaceTemplateTextSequence(doc, "CAPRESE FLATBREAD", templateTableRowCells(pizzaItems[1]), { clearCount: 4, fontSize: 12, color: "000000", bold: false });
  });
  patch("ppt/slides/slide8.xml", (doc) => {
    replaceTemplateTextSequence(doc, "FRESH 5: MAPLE", templateFreshFiveLines(salad?.items?.[0]), { clearCount: 5, fontSize: 12, color: "000000" });
  });
  patch("ppt/slides/slide9.xml", (doc) => {
    replaceTemplateTextSequence(doc, "FRESH 5 : CHICKEN", templateFreshFiveLines(salad?.items?.[0]), { clearCount: 4, fontSize: 11, color: "000000" });
    replaceTemplateTextSequence(doc, "FRESH 5: GRILLED", templateFreshFiveLines(salad?.items?.[1]), { clearCount: 4, fontSize: 11, color: "000000" });
  });
  patch("ppt/slides/slide10.xml", (doc) => {
    setShapeLines(doc, "TextBox 9", templateFreshFiveLines(deli?.items?.[0]), { fontSize: 12, bold: true, align: "ctr" });
  });
  return entries;
}

async function downloadDopplerTemplatePowerPoint(packet) {
  const response = await fetch("/templates/Doppler%20Cafe%20All%20Menus.pptx");
  if (!response.ok) throw new Error("Could not load Doppler PowerPoint template.");
  const entries = await unzipPptxTemplate(await response.arrayBuffer());
  patchDopplerTemplateEntries(entries, packet);
  const files = Array.from(entries.entries()).map(([name, bytes]) => [name, bytes]);
  const blob = createZipBlob(files);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `Doppler-template-menu-${String(packet.week || "week").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}.pptx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dopplerPptxBlob(packet) {
  const contentSlides = (packet.sections || []).filter((section) => section.title !== "<Use 8.5x11 from Marketing>");
  const slides = [pptCoverSlide(packet), ...contentSlides.map(pptSectionSlide)];
  const files = [
    ["[Content_Types].xml", pptContentTypes(slides.length)],
    ["_rels/.rels", pptRootRels()],
    ["docProps/core.xml", pptCoreXml()],
    ["docProps/app.xml", pptAppXml(slides.length)],
    ["ppt/presentation.xml", pptPresentationXml(slides.length)],
    ["ppt/_rels/presentation.xml.rels", pptPresentationRels(slides.length)],
    ...slides.map((slide, index) => [`ppt/slides/slide${index + 1}.xml`, slide]),
  ];
  return createZipBlob(files);
}

function downloadDopplerMenuPowerPoint(packet) {
  const blob = dopplerPptxBlob(packet);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `Doppler-menu-packet-${String(packet.week || "week").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}.pptx`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SubmittedRotationRecap({ cafe, week, rotation, previousRotation = EMPTY_ROTATION, rows, onEdit }) {
  const hasGlobalStation = cafeHasGlobalStation(cafe);
  const menuLabel = hasGlobalStation ? rotationMenuLabel(rotation, cafe, week) : "";
  const summaryBlocks = cardSummaryBlockLabels(rotation, cafe, week, previousRotation);
  const duplicateSplitMenus = duplicateSplitGlobalMenuIssues(rotation, cafe, week);
  const totalSelections = rows.reduce((sum, row) => sum + row.selectedCount, 0);
  return (
    <section className="mt-5 rounded-[2rem] border-2 border-emerald-200 bg-emerald-50/60 p-5 shadow-sm">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] font-black text-emerald-700">Submitted Menu Recap</p>
          <h3 className="mt-1 text-3xl font-black text-slate-950">{cafe}</h3>
          <p className="mt-1 text-sm font-semibold text-slate-600">{week}</p>
          {summaryBlocks.length ? (
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {summaryBlocks.map((block) => (
                <div key={block.id} className={`rounded-2xl border px-3 py-2 ${block.isPending ? "border-amber-200 bg-amber-50 text-amber-900" : "border-white bg-white text-slate-950"}`}>
                  <p className="text-[0.65rem] font-black uppercase tracking-[0.14em] text-slate-500">{block.title}</p>
                  <p className="mt-1 text-sm font-black leading-snug">{block.menu}</p>
                </div>
              ))}
            </div>
          ) : hasGlobalStation ? (
            <p className="mt-2 text-lg font-black text-slate-950">{menuLabel || "No Global menu saved"}</p>
          ) : (
            <p className="mt-2 text-lg font-black text-slate-950">Station selections locked</p>
          )}
          {duplicateSplitMenus.length ? (
            <div className="mt-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-black text-amber-950">
              Split Global duplicate needs review: {duplicateSplitMenus.join("; ")}. Use Edit and resubmit to choose a different Global Menu for each block.
            </div>
          ) : null}
          <p className="mt-1 text-sm font-semibold text-slate-600">{totalSelections} saved selection{totalSelections === 1 ? "" : "s"}{rotation.submittedAt ? ` - submitted ${rotation.submittedAt}` : ""}</p>
        </div>
        <label className="inline-flex items-center gap-3 self-start rounded-2xl border border-emerald-300 bg-white px-4 py-3 text-sm font-black text-emerald-900 shadow-sm">
          <input type="checkbox" onChange={(event) => event.target.checked && onEdit()} />
          Edit and resubmit
        </label>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {rows.map((row) => (
          <div key={row.key} className="rounded-3xl border border-white bg-white/90 p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] font-black text-slate-400">{row.label}</p>
                <p className="mt-1 text-sm font-bold text-slate-500">{row.note}</p>
              </div>
              <span className={`rounded-full border px-3 py-1 text-xs font-black ${row.selectedCount ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-50 text-slate-500"}`}>{row.selectedCount}</span>
            </div>
            {row.items.length ? (
              <ul className="mt-3 space-y-1 text-sm font-semibold text-slate-800">
                {row.items.map((item, index) => {
                  const description = getDescription(item);
                  return (
                    <li key={`${row.key}-${getItemIdentity(item)}-${index}`} className="flex flex-col gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-3 py-2">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <span>{titleCase(getDisplayName(item) || getItemIdentity(item))}</span>
                        <ItemBuildMeta item={item} />
                      </div>
                      <p className={`text-xs leading-relaxed ${description ? "font-medium text-slate-600" : "font-bold text-amber-700"}`}>
                        {description || "Description missing in source data."}
                      </p>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm font-semibold text-slate-400">No selections saved.</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function ItemBuildMeta({ item }) {
  const calories = getCalories(item);
  const retail = getSuggestedRetailPrice(item);
  return (
    <span className="flex flex-wrap gap-2 text-xs font-black">
      <span className={`rounded-full border px-2.5 py-1 ${calories == null ? "border-amber-200 bg-amber-50 text-amber-800" : "border-sky-200 bg-sky-50 text-sky-800"}`}>
        {calories == null ? "Calories not listed" : `${calories} cal`}
      </span>
      <span className={`rounded-full border px-2.5 py-1 ${retail == null ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
        {retail == null ? "Retail not listed" : `Retail ${money(retail)}`}
      </span>
    </span>
  );
}

function PlannerSnapshot({ rotation, items }) {
  const trueCostRange = selectedTrueCostRange(items);
  const foodCostRange = selectedFoodCostRange(items);
  const foodCostMidpoint = foodCostRange.low != null && foodCostRange.high != null ? (foodCostRange.low + foodCostRange.high) / 2 : null;
  const foodCostTone = foodCostMidpoint == null ? "neutral" : foodCostMidpoint > 0.34 ? "amber" : "green";

  return (
    <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
      <PlannerSnapshotCard label="Global Menu" value={rotation.menu || "Not selected"} note={rotation.station || "choose Global menu"} />
      <PlannerSnapshotCard label="Selected Items" value={items.length} note="current planner selections" />
      <PlannerSnapshotCard label="True Cost Range" value={moneyRange(trueCostRange)} note={trueCostRangeNote(trueCostRange)} />
      <PlannerSnapshotCard label="Mix Food Cost %" value={pctRange(foodCostRange)} note={foodCostRangeNote(foodCostRange)} tone={foodCostTone} />
    </div>
  );
}

function PlannerSnapshotCard({ label, value, note, tone = "neutral" }) {
  const toneClass = tone === "amber"
    ? "border-amber-200 bg-amber-50 text-amber-900"
    : tone === "green"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : "border-slate-200 bg-white text-slate-900";

  return (
    <div className={`rounded-lg border p-4 shadow-sm ${toneClass}`}>
      <p className="text-xs font-bold uppercase text-slate-500">{label}</p>
      <p className="mt-2 text-xl font-bold leading-tight">{value}</p>
      <p className="mt-2 text-xs opacity-70">{note}</p>
    </div>
  );
}

function StationCostOverview({ rows }) {
  const [isOpen, setIsOpen] = useState(false);
  if (!rows.length) return null;

  const stationsWithSelections = rows.filter((row) => row.selectedCount > 0).length;

  return (
    <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <button type="button" onClick={() => setIsOpen((value) => !value)} className="w-full flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-left">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-slate-400">Food Cost Overview</p>
          <h3 className="text-2xl font-bold mt-1">By Station</h3>
          <p className="text-sm text-slate-500 mt-1">Quick station read. Expand when you need the detail.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600">{stationsWithSelections}/{rows.length} active</span>
          <span className="rounded-full bg-slate-900 text-white px-3 py-1 text-xs font-bold inline-flex items-center gap-1">
            {isOpen ? "Collapse" : "Expand"} {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </span>
        </div>
      </button>
      {isOpen && (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {rows.map((row) => {
            const tone = row.summary.fc == null
              ? "border-slate-200 bg-slate-50"
              : row.summary.fc > 0.34
                ? "border-amber-200 bg-amber-50"
                : "border-emerald-200 bg-emerald-50";
            return (
              <div key={row.key} className={`rounded-2xl border p-4 ${tone}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-slate-900">{row.label}</p>
                    <p className="text-xs text-slate-500 mt-1">{row.note}</p>
                  </div>
                  <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-xs font-bold text-slate-700">{pct(row.summary.fc)}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 font-semibold text-slate-600">{row.selectedCount} selected</span>
                  <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 font-semibold text-slate-600">{moneyRange(selectedTrueCostRange(row.items))} cost range</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


function PlannerControlsPanel({ cafe, district, copiedRotation, onCopy, onLoad, preview, setPreview, applyPreview, week, previousWeek, previousRotation, printRows, rotation, requirements, submitIssues = [], canSubmit, isSubmitting = false, onSaveDraft, onSubmit }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [showMenuPacket, setShowMenuPacket] = useState(false);
  const menuPacket = cafe === "Doppler" ? buildDopplerMenuPacket({ rotation, previousRotation, week, previousWeek }) : null;
  const dawsonWeekStart = parseWeekStart(week);
  const dawsonMenuConnected = district === "North" && cafe === "Dawson" && dawsonWeekStart >= "2026-12-07";
  const menuGenerationAvailable = Boolean(menuPacket) || dawsonMenuConnected;
  const copiedSummary = copiedRotation?.menu
    ? `${copiedRotation.menu}${copiedRotation.station ? ` • ${copiedRotation.station}` : ""}`
    : "No copy loaded";
  const visibleSubmitIssues = submitIssues.length ? submitIssues : ["Select a Global Menu with at least one entree and add one item to each required station."];

  const handleUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setPreview(weekAtGlancePreview(file.name));
    event.target.value = "";
  };
  const submitHelp = submitIssues.length ? submitIssues.join(" ") : canSubmit ? "Ready to submit." : visibleSubmitIssues.join(" ");
  const remoteStatus = isSubmitting ? "Submitting" : canSubmit ? "Ready to submit" : "Submit blocked";
  const remoteStatusTone = isSubmitting
    ? "border-sky-300 bg-sky-400"
    : canSubmit
      ? "border-emerald-300 bg-emerald-400"
      : "border-rose-300 bg-rose-400";

  useEffect(() => {
    if (isSubmitting) setIsExpanded(true);
  }, [isSubmitting]);

  const generateMenu = async () => {
    if (!menuGenerationAvailable) return;
    try {
      if (dawsonMenuConnected) {
        const response = await fetch("/api/neighborhood-rotations/dawson-menu", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ district, cafe, weekStart: dawsonWeekStart }),
        });
        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          throw new Error(payload.message || "Dawson PowerPoint generation failed.");
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || "Dawson-menu.pptx";
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        await downloadDopplerTemplatePowerPoint(menuPacket);
        setShowMenuPacket(true);
      }
    } catch (error) {
      window.alert(error?.message || "PowerPoint generation failed.");
    }
  };

  return (
    <div
      className="mb-5 w-full rounded-2xl border border-slate-700 bg-slate-950 p-2 shadow-lg print:hidden"
      aria-busy={isSubmitting ? "true" : "false"}
      aria-label="Planner Remote Control"
    >
      <div className="grid min-w-0 grid-cols-[auto_1fr_auto] items-center gap-2">
        <div
          className="col-start-1 row-start-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-700 bg-slate-900"
          role="status"
          aria-label={`Planner status: ${rotation?.status || "Draft"}. ${remoteStatus}.`}
          title={`${rotation?.status || "Draft"} · ${remoteStatus}`}
        >
          <span className={`h-2.5 w-2.5 rounded-full border ${remoteStatusTone} ${isSubmitting ? "animate-pulse" : ""}`} aria-hidden="true" />
        </div>

        <div className={`col-span-3 row-start-2 grid min-w-0 gap-1 sm:col-span-1 sm:col-start-2 sm:row-start-1 ${isExpanded ? "grid-cols-4 sm:grid-cols-7" : "grid-cols-7"}`}>
          <RemoteButton icon={Clipboard} label="Copy" onClick={onCopy} showLabel={isExpanded} />
          <RemoteButton icon={ChevronDown} label="Load" onClick={onLoad} disabled={!copiedRotation} showLabel={isExpanded} />
          <RemoteUploadButton onChange={handleUpload} showLabel={isExpanded} />
          <RemoteButton icon={FileText} label="Generate Menu" onClick={generateMenu} blocked={!menuGenerationAvailable} title={dawsonMenuConnected ? "Download Dawson’s executive Warehouse menu packet." : cafe === "Doppler" ? "Download a Doppler PowerPoint from the live template." : "No menu template is connected to this cafe and week."} tone="light" showLabel={isExpanded} />
          <RemoteButton icon={Printer} label={showPrintPreview ? "Hide View" : "View/Print"} onClick={() => setShowPrintPreview((value) => !value)} tone="light" showLabel={isExpanded} />
          <RemoteButton icon={Save} label="Save Draft" onClick={onSaveDraft} tone="light" showLabel={isExpanded} />
          <RemoteButton icon={Send} label={isSubmitting ? "Submitting..." : "Submit"} onClick={onSubmit} disabled={isSubmitting} blocked={!canSubmit} title={isSubmitting ? "Submitting to live database. Keep this tab open until this finishes." : submitHelp} tone="go" showLabel={isExpanded} />
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((value) => !value)}
          aria-expanded={isExpanded}
          aria-controls="planner-remote-details"
          className="col-start-3 row-start-1 inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-xl border border-emerald-400/70 bg-emerald-400/10 px-2.5 text-[10px] font-black uppercase tracking-wide text-emerald-200 transition hover:bg-emerald-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
        >
          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          <span>{isExpanded ? "Collapse" : "Expand"}</span>
        </button>
      </div>

      {isExpanded && (
        <div id="planner-remote-details" className="mt-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">Planner Remote Control</p>
              <h3 className="mt-1 text-lg font-bold text-white">{rotation?.status || "Draft"}</h3>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                <span className="rounded-full border border-slate-600 bg-slate-800 px-2.5 py-1 font-semibold text-slate-300">{copiedSummary}</span>
                <span title={isSubmitting ? "Submitting to live storage. Keep this tab open." : submitHelp} className={`rounded-full border px-2.5 py-1 font-semibold ${isSubmitting ? "border-sky-300 bg-sky-400/20 text-sky-100" : canSubmit ? "border-emerald-400 bg-emerald-500/15 text-emerald-200" : "border-rose-400 bg-rose-500/15 text-rose-100"}`}>{isSubmitting ? "Submitting..." : canSubmit ? "Ready to submit" : "Submit blocked"}</span>
                {rotation?.updatedAt && <span className="rounded-full border border-slate-600 bg-slate-800 px-2.5 py-1 font-semibold text-slate-300">Updated {rotation.updatedAt}</span>}
              </div>
            </div>
            <div className="sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Current Cafe</p>
              <p className="mt-1 text-xs font-semibold text-slate-200">{cafe} · {week}</p>
            </div>
          </div>
        </div>
      )}

      {isExpanded && (
        <>
        {isSubmitting && (
          <div className="mt-2 rounded-xl border border-sky-300/70 bg-sky-400/15 px-3 py-2.5 text-xs font-semibold text-sky-50 shadow-[0_0_0_1px_rgba(125,211,252,0.18)]" role="status" aria-live="assertive">
            <div className="flex items-start gap-3">
              <span className="mt-1 inline-flex h-3 w-3 shrink-0 animate-pulse rounded-full bg-sky-300 shadow-[0_0_0_6px_rgba(125,211,252,0.15)]" aria-hidden="true" />
              <div>
                <p className="font-black">Submitting rotation...</p>
                <p className="mt-1 text-sky-100">Keep this tab open while Supabase and the Smartsheet mirror confirm the save.</p>
              </div>
            </div>
          </div>
        )}
        {!canSubmit && (
          <div className="mt-2 rounded-xl border border-rose-400/60 bg-rose-500/15 px-3 py-2.5 text-xs font-semibold text-rose-50 shadow-[0_0_0_1px_rgba(251,113,133,0.18)]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 shrink-0 text-rose-200" size={18} />
              <div>
                <p className="font-black">Submit is blocked until these are fixed:</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {visibleSubmitIssues.map((issue) => <li key={issue}>{issue}</li>)}
                </ul>
              </div>
            </div>
          </div>
        )}
        </>
      )}

      {showPrintPreview && <WeeklyPrintPreview week={week} cafe={cafe} rows={printRows || []} />}
      {showMenuPacket && menuPacket && <DopplerMenuPacketModal packet={menuPacket} onClose={() => setShowMenuPacket(false)} />}

      {preview && (
        <div className="mt-5 rounded-3xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-amber-700 font-bold">Review before applying</p>
              <h4 className="text-xl font-bold text-amber-950 mt-1">{preview.reportType}</h4>
              <p className="text-sm text-amber-900 mt-1">Detected: {preview.detectedCafe} • {preview.detectedStation} • {preview.detectedDateRange}</p>
              <p className="text-xs text-amber-800 mt-2">This applies only to the café and week currently open: <span className="font-semibold">{cafe}</span>.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setPreview(null)} className="rounded-2xl bg-white border border-amber-200 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100">Cancel</button>
              <button onClick={applyPreview} className="rounded-2xl bg-amber-900 text-white px-4 py-2 text-sm font-semibold hover:bg-amber-800">Apply to Open Café/Week</button>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <PreviewBox title="Global Entrees" items={preview.global.entrees} />
            <PreviewBox title="Global Sides" items={preview.global.sides} />
            <PreviewBox title="Station LTOs" items={[...preview.uploadedLtos.pizza, ...preview.uploadedLtos.salad, ...preview.uploadedLtos.deli, ...preview.uploadedLtos.fishMarket]} />
            <PreviewBox title="Station Mapping" items={preview.stationAliases.map((row) => `${row.source} → ${STATION_LABELS[row.mappedTo] || row.mappedTo}`)} />
          </div>
        </div>
      )}
    </div>
  );
}

function SubmitBlockedModal({ cafe, menu, issues = [], onClose }) {
  const visibleIssues = issues.length ? issues : ["Select a Global Menu with at least one entree and add one item to each required station."];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 print:hidden" role="dialog" aria-modal="true" aria-labelledby="submit-blocked-title">
      <div className="w-full max-w-xl rounded-[1.75rem] border border-rose-300 bg-white p-6 text-slate-950 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-rose-700">
            <AlertTriangle size={28} />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-rose-700">Submission blocked</p>
            <h3 id="submit-blocked-title" className="mt-1 text-2xl font-black">Fix this before submitting</h3>
            <p className="mt-2 text-sm font-semibold text-slate-600">{cafe}{menu ? ` - ${menu}` : ""}</p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-950">
          <ul className="list-disc space-y-2 pl-5">
            {visibleIssues.map((issue) => <li key={issue}>{issue}</li>)}
          </ul>
        </div>
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={onClose} className="rounded-2xl bg-slate-950 px-5 py-3 text-sm font-black text-white hover:bg-slate-800">OK</button>
        </div>
      </div>
    </div>
  );
}

function SubmitSaveFailedModal({ message, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 print:hidden" role="dialog" aria-modal="true" aria-labelledby="submit-save-failed-title">
      <div className="w-full max-w-xl rounded-[1.75rem] border border-amber-300 bg-white p-6 text-slate-950 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-amber-700">
            <AlertTriangle size={28} />
          </div>
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-amber-700">Submission not live yet</p>
            <h3 id="submit-save-failed-title" className="mt-1 text-2xl font-black">Try submitting again</h3>
            <p className="mt-2 text-sm font-semibold text-slate-600">The app did not lock this rotation because live storage did not confirm the save.</p>
          </div>
        </div>
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-950">
          {message}
        </div>
        <div className="mt-5 flex justify-end">
          <button type="button" onClick={onClose} className="rounded-2xl bg-slate-950 px-5 py-3 text-sm font-black text-white hover:bg-slate-800">OK</button>
        </div>
      </div>
    </div>
  );
}

function RemoteButton({ icon: Icon, label, onClick, disabled = false, blocked = false, title = "", tone = "default", showLabel = false }) {
  const toneClass = tone === "go"
    ? "border-emerald-400 bg-emerald-400 text-slate-950 hover:bg-emerald-300"
    : tone === "light"
      ? "border-slate-500 bg-white text-slate-950 hover:bg-slate-100"
      : "border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700";
  const blockedClass = "border-rose-400/70 bg-rose-500/15 text-rose-50 hover:bg-rose-500/25";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-disabled={blocked || disabled}
      title={title || label}
      className={`flex min-w-0 items-center justify-center overflow-hidden rounded-xl border text-center font-bold leading-none shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${showLabel ? "h-10 flex-col gap-0 px-0.5 py-0.5 !text-[8px] sm:h-9 sm:flex-row sm:gap-0.5 sm:px-1 sm:py-0 sm:!text-[9px]" : "h-9 px-0 !text-[9px]"} ${disabled ? "cursor-not-allowed border-slate-700 bg-slate-800 text-slate-500 opacity-60" : blocked ? blockedClass : toneClass}`}
    >
      <Icon className="shrink-0" size={14} aria-hidden="true" />
      {showLabel && <span className="min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] leading-[1.05]">{label}</span>}
    </button>
  );
}

function RemoteUploadButton({ onChange, showLabel = false }) {
  const inputRef = useRef(null);
  return (
    <>
    <button
      type="button"
      aria-label="Upload"
      title="Upload"
      onClick={() => inputRef.current?.click()}
      className={`flex min-w-0 items-center justify-center overflow-hidden rounded-xl border border-slate-600 bg-slate-800 text-center font-bold leading-none text-slate-100 shadow-sm transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${showLabel ? "h-10 flex-col gap-0 px-0.5 py-0.5 !text-[8px] sm:h-9 sm:flex-row sm:gap-0.5 sm:px-1 sm:py-0 sm:!text-[9px]" : "h-9 px-0 !text-[9px]"}`}
    >
      <Upload className="shrink-0" size={14} aria-hidden="true" />
      {showLabel && <span className="min-w-0 max-w-full whitespace-normal [overflow-wrap:anywhere] leading-[1.05]">Upload</span>}
    </button>
    <input ref={inputRef} type="file" accept="application/pdf,.pdf" onChange={onChange} className="sr-only" tabIndex={-1} />
    </>
  );
}

function openPrintWindow() {
  const printContent = document.getElementById("weekly-cafe-print-packet")?.innerHTML;
  if (!printContent) return;
  const printWindow = window.open("", "_blank", "width=900,height=700");
  if (!printWindow) return;
  printWindow.document.write(`
    <html>
      <head>
        <title>Weekly Rotation Packet</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; }
          h1, h2, h3, h4, p { margin-top: 0; }
          .rounded-2xl, .rounded-xl, .rounded-3xl { border-radius: 12px; }
          .border { border: 1px solid #e2e8f0; }
          .bg-white, .bg-slate-50 { background: #fff; }
          .p-3 { padding: 12px; }
          .p-4 { padding: 16px; }
          .p-5 { padding: 20px; }
          .mt-1 { margin-top: 4px; }
          .mt-2 { margin-top: 8px; }
          .mt-3 { margin-top: 12px; }
          .mt-4 { margin-top: 16px; }
          .mb-4 { margin-bottom: 16px; }
          .space-y-2 > * + * { margin-top: 8px; }
          .text-sm { font-size: 13px; }
          .text-xs { font-size: 11px; }
          .font-bold, .font-semibold { font-weight: 700; }
          .text-slate-500, .text-slate-600 { color: #64748b; }
          ul { padding-left: 18px; }
          @media print { button { display: none; } body { margin: 16px; } }
        </style>
      </head>
      <body>${printContent}</body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 250);
}

function WeeklyPrintPreview({ week, cafe, rows }) {
  const row = rows.find((entry) => entry.cafe === cafe) || { cafe, ...EMPTY_ROTATION };
  const districtName = row.district || Object.entries(DISTRICTS).find(([, cafes]) => cafes.includes(cafe))?.[0] || "—";
  return (
    <div className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-slate-400">Print Preview</p>
          <h3 className="text-3xl font-bold mt-1">Weekly Rotation Packet</h3>
          <p className="text-sm text-slate-500 mt-1">Week: <span className="font-semibold text-slate-900">{week}</span> • Café: <span className="font-semibold text-slate-900">{cafe}</span></p>
        </div>
        <button onClick={openPrintWindow} className="rounded-2xl bg-slate-900 text-white px-5 py-3 text-sm font-semibold hover:bg-slate-700">Open Print Window</button>
      </div>

      <div id="weekly-cafe-print-packet" className="mt-5">
        <div className="border border-slate-200 rounded-2xl p-5 mb-4 bg-white">
          <p className="text-sm uppercase tracking-[0.18em] text-slate-400">Neighborhood Rotations</p>
          <h1 className="text-3xl font-bold mt-1">Weekly Rotation Packet</h1>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-bold">Café</p><p className="font-bold text-slate-900 mt-1">{cafe}</p></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-bold">District</p><p className="font-bold text-slate-900 mt-1">{districtName}</p></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-bold">Fiscal Week</p><p className="font-bold text-slate-900 mt-1">{week}</p></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-bold">Status</p><p className="font-bold text-slate-900 mt-1">{row.status || "Draft"}</p></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-bold">Updated</p><p className="font-bold text-slate-900 mt-1">{row.updatedAt || "—"}</p></div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-bold">Submitted</p><p className="font-bold text-slate-900 mt-1">{row.submittedAt || "—"}</p></div>
          </div>
        </div>
        <ExportCafeCard row={row} />
      </div>
    </div>
  );
}

function openMenuPacketPrintWindow() {
  const printContent = document.getElementById("doppler-generated-menu-packet")?.innerHTML;
  if (!printContent) return;
  const printWindow = window.open("", "_blank", "width=980,height=760");
  if (!printWindow) return;
  printWindow.document.write(`
    <html>
      <head>
        <title>Doppler Generated Menu Packet</title>
        <style>
          body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; background: #f8fafc; }
          .menu-page { page-break-inside: avoid; background: #fff; border: 1px solid #dbe3ea; border-radius: 18px; padding: 24px; margin-bottom: 18px; }
          .eyebrow { color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; font-weight: 800; }
          .menu-title { font-size: 28px; font-weight: 900; margin: 8px 0; }
          .calories { display: inline-block; background: #fff; border: 1px solid #cbd5e1; border-radius: 999px; padding: 6px 12px; font-weight: 800; color: #334155; }
          .summary { background: #fff; border: 1px solid #e2e8f0; border-left: 5px solid #b99b55; border-radius: 14px; padding: 12px; color: #334155; font-weight: 700; }
          .entree { background: #fff; border: 1px solid #e2e8f0; border-left: 5px solid #0f172a; border-radius: 14px; padding: 12px; margin-top: 8px; }
          .side { display: inline-block; border: 1px solid #e2e8f0; border-radius: 999px; padding: 6px 10px; margin: 4px; font-weight: 700; }
          @media print { body { background: #fff; margin: 12px; } button { display: none; } }
        </style>
      </head>
      <body>${printContent}</body>
    </html>
  `);
  printWindow.document.close();
  printWindow.focus();
  setTimeout(() => printWindow.print(), 250);
}

function DopplerMenuPacketModal({ packet, onClose }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/75 p-4 print:hidden" role="dialog" aria-modal="true" aria-labelledby="doppler-menu-title">
      <div className="mx-auto max-w-5xl rounded-[2rem] border border-slate-200 bg-white p-5 shadow-2xl">
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-700">Generated Menu Preview</p>
            <h3 id="doppler-menu-title" className="mt-1 text-3xl font-black text-slate-950">Doppler Menu Packet</h3>
            <p className="mt-1 text-sm font-semibold text-slate-500">{packet.week}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => downloadDopplerTemplatePowerPoint(packet).catch((error) => window.alert(error?.message || "Doppler PowerPoint generation failed."))} className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm font-black text-emerald-900 hover:bg-emerald-100">Download PowerPoint</button>
            <button type="button" onClick={openMenuPacketPrintWindow} className="rounded-2xl bg-slate-950 px-5 py-3 text-sm font-black text-white hover:bg-slate-800">Print Preview</button>
            <button type="button" onClick={onClose} className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-black text-slate-700 hover:bg-slate-50"><X size={18} /> Close</button>
          </div>
        </div>
        <div id="doppler-generated-menu-packet" className="mt-5 space-y-4">
          {packet.sections.map((section, index) => <DopplerGeneratedMenuPage key={`${section.page}-${section.title}-${index}`} section={section} />)}
        </div>
      </div>
    </div>
  );
}

function DopplerGeneratedMenuPage({ section }) {
  const entrees = (section.items || []).filter((row) => selectionRole(row) === "entree");
  const sides = (section.items || []).filter((row) => selectionRole(row) === "side");
  const otherItems = (section.items || []).filter((row) => !["entree", "side"].includes(selectionRole(row)));
  const hasGlobalBlock = Boolean(section.block);
  return (
    <section className="menu-page rounded-[1.5rem] border border-slate-200 bg-slate-50 p-5 shadow-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <p className="eyebrow text-xs font-black uppercase tracking-[0.18em] text-slate-500">Page {section.page}</p>
          <h4 className="menu-title mt-2 text-2xl font-black text-slate-950">{section.title}</h4>
          <p className="mt-2 text-sm font-bold text-slate-500">{section.subtitle}</p>
        </div>
        {section.calories && <span className="calories self-start rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-black text-slate-700">{section.calories}</span>}
      </div>
      {section.summary && <div className="summary mt-4 rounded-2xl border border-slate-200 border-l-[5px] border-l-[#b99b55] bg-white p-4 text-sm font-bold text-slate-700">{section.summary}</div>}
      {section.note && <p className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 text-sm font-bold text-slate-500">{section.note}</p>}
      {section.items?.length ? (
        <div className="mt-4 space-y-3">
          {entrees.map((item) => (
            <div key={`entree-${getItemIdentity(item)}`} className="entree rounded-2xl border border-slate-200 border-l-[5px] border-l-slate-950 bg-white p-4">
              <p className="text-lg font-black text-slate-950">{titleCase(getDisplayName(item) || getItemIdentity(item))}{dietSuffix(item)}</p>
              {getDescription(item) && <p className="mt-1 text-sm font-semibold leading-6 text-slate-600">{getDescription(item)}</p>}
            </div>
          ))}
          {sides.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Sides 2.55</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {sides.map((item) => (
                  <span key={`side-${getItemIdentity(item)}`} className="side rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-sm font-black text-slate-800">
                    {titleCase(getDisplayName(item) || getItemIdentity(item))}{dietSuffix(item)}{getCalories(item) == null ? "" : ` - ${getCalories(item)} cal`}
                  </span>
                ))}
              </div>
            </div>
          )}
          {otherItems.map((item) => (
            <div key={`other-${getItemIdentity(item)}`} className="rounded-2xl border border-slate-200 bg-white p-3">
              <p className="font-black text-slate-900">{titleCase(getDisplayName(item) || getItemIdentity(item))}{dietSuffix(item)}</p>
              {getDescription(item) && <p className="mt-1 text-sm font-semibold text-slate-500">{getDescription(item)}</p>}
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm font-black text-amber-900">Selection pending.</p>
      )}
    </section>
  );
}

function ExportCafeCard({ row }) {
  const items = selectedItems(row);
  const trueCostRange = selectedTrueCostRange(items);
  const foodCostRange = selectedFoodCostRange(items);
  const cafeStations = cafeStationsForWeek(row.cafe, row.week);
  const hasGlobalStation = cafeHasGlobalStation(row.cafe);
  const dawsonOverride = row.__dawsonMobyGlobalOverride;
  const globalExport = dawsonOverride ? {
    ...normalizeMobyPopUp(dawsonOverride.selections),
    menu: dawsonOverride.menu,
    station: `Dawson Moby Pop-Up - ${dayListLabel(dawsonOverride.days)}`,
  } : row;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 break-inside-avoid">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold">{row.cafe}</h3>
          <p className="text-sm text-slate-500">{row.status || "Draft"}{row.submittedAt ? ` • Submitted ${row.submittedAt}` : ""}</p>
        </div>
        <div className="text-right text-sm">
          <p className="font-bold text-slate-900">{pctRange(foodCostRange)}</p>
          <p className="text-slate-500">{moneyRange(trueCostRange)}</p>
        </div>
      </div>

      {hasGlobalStation && (
        <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-bold">Global</p>
          <p className="font-semibold text-slate-900 mt-1">{globalExport.menu || "No Global Menu selected"}</p>
          {globalExport.station && <p className="text-sm text-slate-500">{globalExport.station}</p>}
          <ExportLine label="Entrées" values={globalExport.entrees} />
          <ExportLine label="Sides" values={globalExport.sides} />
          <ExportLine label="Sub Recipes" values={globalExport.subRecipes} />
          <ExportLine label="Extensions" values={globalExport.extensions} />
        </div>
      )}

      <div className="mt-3 space-y-2">
        {cafeStations.filter((stationKey) => stationKey !== "global").map((stationKey) => (
          <ExportStationBlock key={stationKey} stationKey={stationKey} cafe={row.cafe} row={row} />
        ))}
      </div>
    </div>
  );
}

function ExportStationBlock({ stationKey, cafe, row }) {
  if (stationKey === "grill") return <ExportLineCard title={stationLabel(cafe, stationKey)} values={[row.grill?.regionalSpecial, row.grill?.locationSpotlight, row.grill?.promoActive ? row.grill?.promoItem : ""]} />;
  if (stationKey === "carvery") {
    const promo = normalizeCarveryPromotionOverride(row.carveryPromotionOverride);
    return <ExportLineCard title={cafe === "Dawson" && promo.enabled ? `Carvery Promotion Override - ${promo.name || "Name pending"} (${dayListLabel(promo.days)})` : stationLabel(cafe, stationKey)} values={Object.values(cafe === "Dawson" && promo.enabled ? promo.selections : row.carvery || {})} />;
  }
  if (stationKey === "mobyPopUp") {
    const promo = normalizeMobyPopUpPromotionOverride(row.mobyPopUpPromotionOverride);
    const station = promo.enabled ? promo.selections : normalizeMobyPopUp(row.mobyPopUp);
    const title = promo.enabled
      ? `Moby Pop-Up Promotion Override - ${promo.name || "Name pending"} (${dayListLabel(promo.days)})`
      : `Moby Pop-Up - ${station.menu || "Menu pending"} (Tuesday-Thursday)`;
    return <ExportLineCard title={title} values={[...station.entrees, ...station.sides, ...station.subRecipes, ...station.extensions]} />;
  }
  if (stationKey === "wok") return <ExportLineCard title={stationLabel(cafe, stationKey)} values={[...(row.ltos?.wokEntrees || []), ...(row.ltos?.wokSides || []), ...(row.ltos?.wokBase || []), ...(row.ltos?.wokSubRecipes || [])]} />;
  return <ExportLineCard title={stationLabel(cafe, stationKey)} values={row.ltos?.[stationKey] || []} />;
}

function ExportLineCard({ title, values }) {
  const clean = (values || []).filter(Boolean);
  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-bold">{title}</p>
      {clean.length ? <ul className="mt-1 text-sm text-slate-700 space-y-1">{clean.map((value, index) => <li key={`${value}-${index}`}>• {titleCase(value)}</li>)}</ul> : <p className="mt-1 text-sm text-slate-400">No selection</p>}
    </div>
  );
}

function ExportLine({ label, values }) {
  const clean = (values || []).filter(Boolean);
  if (!clean.length) return null;
  return <p className="text-sm text-slate-600 mt-1"><span className="font-semibold text-slate-900">{label}:</span> {clean.map(titleCase).join(", ")}</p>;
}

function CopyWeekPanel({ copiedRotation, onCopy, onLoad }) {
  const copiedSummary = copiedRotation?.menu ? `${copiedRotation.menu}${copiedRotation.station ? ` • ${copiedRotation.station}` : ""}` : "No copied rotation saved";
  return (
    <div className="mt-4 rounded-3xl border border-sky-200 bg-sky-50/80 p-5 shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-sky-700 font-bold">Copy Week</p>
          <h3 className="text-2xl font-bold mt-1">Reuse a Saved Rotation</h3>
          <p className="text-sm text-slate-600 mt-1">Copy this café’s current rotation, switch to another week, then load it into that open week.</p>
          <p className="text-xs text-slate-500 mt-2">Saved copy: {copiedSummary}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={onCopy} className="rounded-2xl bg-white border border-sky-200 px-5 py-3 text-sm font-semibold text-sky-800 hover:bg-sky-100">Copy Current Rotation</button>
          <button onClick={onLoad} disabled={!copiedRotation} className={`rounded-2xl px-5 py-3 text-sm font-semibold ${copiedRotation ? "bg-slate-900 text-white hover:bg-slate-700" : "bg-slate-200 text-slate-400 cursor-not-allowed"}`}>Load Copied Rotation</button>
        </div>
      </div>
    </div>
  );
}

function WeekAtGlanceUpload({ cafe, preview, setPreview, applyPreview }) {
  const handleUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setPreview(weekAtGlancePreview(file.name));
    event.target.value = "";
  };

  return (
    <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-slate-400">PDF Import</p>
          <h3 className="text-2xl font-bold mt-1">Upload Week at a Glance</h3>
          <p className="text-sm text-slate-500 mt-1">Upload the MenuWorks Week at a Glance report. It applies only to the café and week currently open: <span className="font-semibold text-slate-900">{cafe}</span>.</p>
        </div>
        <label className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 text-white px-5 py-3 font-semibold hover:bg-slate-700 cursor-pointer text-sm">
          <Upload size={16} /> Upload PDF
          <input type="file" accept="application/pdf,.pdf" onChange={handleUpload} className="hidden" />
        </label>
      </div>
      {preview && (
        <div className="mt-5 rounded-3xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-amber-700 font-bold">Review before applying</p>
              <h4 className="text-xl font-bold text-amber-950 mt-1">{preview.reportType}</h4>
              <p className="text-sm text-amber-900 mt-1">Detected: {preview.detectedCafe} • {preview.detectedStation} • {preview.detectedDateRange}</p>
              <p className="text-xs text-amber-800 mt-2">Preview only. Production should parse the PDF through a Vercel API route and match items to the database.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setPreview(null)} className="rounded-2xl bg-white border border-amber-200 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100">Cancel</button>
              <button onClick={applyPreview} className="rounded-2xl bg-amber-900 text-white px-4 py-2 text-sm font-semibold hover:bg-amber-800">Apply to Open Café/Week</button>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
            <PreviewBox title="Global Entrees" items={preview.global.entrees} />
            <PreviewBox title="Global Sides" items={preview.global.sides} />
            <PreviewBox title="Station LTOs" items={[...preview.uploadedLtos.pizza, ...preview.uploadedLtos.salad, ...preview.uploadedLtos.deli, ...preview.uploadedLtos.fishMarket]} />
            <PreviewBox title="Station Mapping" items={preview.stationAliases.map((row) => `${row.source} → ${STATION_LABELS[row.mappedTo] || row.mappedTo}`)} />
          </div>
        </div>
      )}
    </div>
  );
}

function PreviewBox({ title, items }) {
  return <div className="rounded-2xl bg-white border border-amber-200 p-4"><p className="font-bold text-amber-950">{title}</p><ul className="mt-2 space-y-1 text-amber-900">{items.map((item) => <li key={item}>• {titleCase(item)}</li>)}</ul></div>;
}

function StationPills({ cafe, stations }) {
  const jumpToStation = (stationKey) => {
    document.getElementById(stationAnchorId(stationKey))?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mt-5 flex flex-wrap gap-2" aria-label="Jump to planner station">
      {stations.map((station) => (
        <button
          key={station}
          type="button"
          onClick={() => jumpToStation(station)}
          className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-900 focus:outline-none focus:ring-4 focus:ring-emerald-100 active:scale-[0.98]"
          aria-label={`Jump to ${stationLabel(cafe, station)}`}
        >
          {stationLabel(cafe, station)}
        </button>
      ))}
    </div>
  );
}

function CafeStationSection(props) {
  const { stationKey, district, cafe, week, rotation, previousRotation, previousWeek, menuOptions, stationOptions, categorized, updateRotation, updateSlot, updateGrill, updateLto, updateSoupRouting, updateCarvery, updateCustomStation, summary, selectedItems, dawsonMobyGlobalOverride } = props;
  let content = null;
  if (stationKey === "global") content = dawsonMobyGlobalOverride
    ? <DawsonMobyGlobalProjectionSection rotation={rotation} override={dawsonMobyGlobalOverride} week={week} />
    : <GlobalSection district={district} cafe={cafe} week={week} rotation={rotation} previousRotation={previousRotation} previousWeek={previousWeek} menuOptions={menuOptions} stationOptions={stationOptions} categorized={categorized} updateRotation={updateRotation} updateSlot={updateSlot} summary={summary} selectedItems={selectedItems} />;
  if (stationKey === "grill") content = <GrillSection cafe={cafe} week={week} rotation={rotation} updateGrill={updateGrill} />;
  if (stationKey === "salad") content = <SimpleLTOSection cafe={cafe} week={week} stationKey="salad" title={cafe === "Doppler" ? "Zane's Salad" : "Salad LTOs"} slots={Array.from({ length: stationSlots(cafe, "salad") }, (_, i) => cafe === "Doppler" ? `Fresh Five Salad ${i + 1}` : `Salad LTO ${i + 1}`)} values={rotation.ltos?.salad || EMPTY_ROTATION.ltos.salad} uploaded={rotation.uploadedLtos?.salad || []} updateLto={updateLto} complete={stationComplete(rotation, "salad")} />;
  if (stationKey === "pizza") content = <SimpleLTOSection cafe={cafe} week={week} stationKey="pizza" title={cafe === "Doppler" ? "Pizza LTOs" : "Pizza / Flatbread LTOs"} slots={cafe === "Doppler" ? ["Pizza LTO 1", "Pizza LTO 2"] : Array.from({ length: stationSlots(cafe, "pizza") }, (_, i) => `Pizza/Flatbread LTO ${i + 1}`)} values={rotation.ltos?.pizza || EMPTY_ROTATION.ltos.pizza} uploaded={rotation.uploadedLtos?.pizza || []} updateLto={updateLto} complete={stationComplete(rotation, "pizza")} slotPoolOverrides={cafe === "Doppler" ? [stationPool("pizza"), stationPool("pizza")] : null} optional={cafe === "Doppler"} />;
  if (stationKey === "deli") content = <DeliLTOSection cafe={cafe} week={week} rotation={rotation} updateLto={updateLto} updateRotation={updateRotation} />;
  if (stationKey === "fishMarket") content = <SimpleLTOSection cafe={cafe} week={week} stationKey="fishMarket" title="Fish Market LTO" slots={Array.from({ length: stationSlots(cafe, "fishMarket") }, (_, i) => `Fish Market LTO ${i + 1}`)} values={rotation.ltos?.fishMarket || EMPTY_ROTATION.ltos.fishMarket} uploaded={rotation.uploadedLtos?.fishMarket || []} updateLto={updateLto} complete={stationComplete(rotation, "fishMarket")} />;
  if (stationKey === "noodles") content = <SecondaryGlobalSection blockId="noodles" title="Noodle Station" eyebrow="Secondary Global" cafe={cafe} week={week} rotation={rotation} menuOptions={menuOptions} updateRotation={updateRotation} />;
  if (stationKey === "freshFive") content = <SimpleLTOSection cafe={cafe} week={week} stationKey="freshFive" title="Fresh $5" slots={Array.from({ length: stationSlots(cafe, "freshFive") }, (_, i) => `Fresh $5 Option ${i + 1}`)} values={rotation.ltos?.freshFive || EMPTY_ROTATION.ltos.freshFive} uploaded={rotation.uploadedLtos?.freshFive || []} updateLto={updateLto} complete={stationComplete(rotation, "freshFive")} />;
  if (stationKey === "grillFreshFive") content = <SimpleLTOSection cafe={cafe} week={week} stationKey="grillFreshFive" title="Grill Fresh $5" slots={Array.from({ length: stationSlots(cafe, "grillFreshFive") }, (_, i) => `Grill Fresh $5 ${i + 1}`)} values={rotation.ltos?.grillFreshFive || EMPTY_ROTATION.ltos.grillFreshFive} uploaded={rotation.uploadedLtos?.grillFreshFive || []} updateLto={updateLto} complete={stationComplete(rotation, "grillFreshFive")} poolOverride={stationPool("grillFreshFive")} />;
  if (stationKey === "saladFreshFive") content = <SimpleLTOSection cafe={cafe} week={week} stationKey="saladFreshFive" title="Salad Fresh $5" slots={["Salad Fresh $5"]} values={rotation.ltos?.saladFreshFive || EMPTY_ROTATION.ltos.saladFreshFive} uploaded={rotation.uploadedLtos?.saladFreshFive || []} updateLto={updateLto} complete={stationComplete(rotation, "saladFreshFive")} poolOverride={stationPool("saladFreshFive")} />;
  if (stationKey === "soup") content = <SoupSection cafe={cafe} week={week} values={rotation.ltos?.soup || EMPTY_ROTATION.ltos.soup} routing={rotation.soupRouting || EMPTY_ROTATION.soupRouting} uploaded={rotation.uploadedLtos?.soup || []} updateLto={updateLto} updateSoupRouting={updateSoupRouting} />;
  if (stationKey === "wok") content = <WokSection cafe={cafe} week={week} rotation={rotation} updateLto={updateLto} />;
  if (stationKey === "carvery") content = <CarverySection cafe={cafe} week={week} rotation={rotation} updateCarvery={updateCarvery} updateRotation={updateRotation} />;
  if (stationKey === "mobyPopUp") content = <MobyPopUpSection week={week} rotation={rotation} menuOptions={menuOptions} updateRotation={updateRotation} />;
  if (stationKey === "streetBeets") content = <StreetBeetsSection rotation={rotation} updateCustomStation={updateCustomStation} />;
  if (stationKey === "commissaryEverest") content = <CommissaryEverestSection cafe={cafe} week={week} rotation={rotation} updateCustomStation={updateCustomStation} />;
  if (stationKey === "lotusWp") content = <LotusWpSection cafe={cafe} week={week} rotation={rotation} updateCustomStation={updateCustomStation} />;
  if (stationKey === "stationTakeover") content = <StationTakeoverSection rotation={rotation} updateCustomStation={updateCustomStation} />;
  if (!content) return null;
  return <div id={stationAnchorId(stationKey)} className="scroll-mt-28">{content}</div>;
}

function DawsonMobyGlobalProjectionSection({ rotation, override, week }) {
  const rows = dawsonMobyGlobalSelectedRows(override, { unique: true });
  const groups = [
    ["Entrees", rotation.entrees],
    ["Sides", rotation.sides],
    ["Sub Recipes", rotation.subRecipes],
    ["Extensions", rotation.extensions],
  ];
  const schedule = dayListLabel(override.days);

  return (
    <CollapsibleStation title="Global Station" eyebrow="Dawson Moby Pop-Up Projection" complete defaultOpen>
      <div className="rounded-3xl border-2 border-emerald-300 bg-emerald-50/70 p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-emerald-700">Automatically supplied by Dawson</p>
            <h4 className="mt-1 text-xl font-black text-slate-950">{rotation.menu}</h4>
            <p className="mt-1 text-sm font-semibold text-slate-600">Dawson Moby Pop-Up runs {schedule}. This read-only Global projection updates when Dawson submits {week}.</p>
          </div>
          <span className="self-start rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-black text-emerald-800">Dawson override active</span>
        </div>
      </div>

      <LiveAnalytics summary={foodSummary(rows)} selectedItems={rows} />
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-4">
        {groups.map(([title, values]) => (
          <div key={title} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-slate-900">{title}</p>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">synced</span>
            </div>
            <div className="mt-3 space-y-2">
              {(values || []).filter(Boolean).map((value, index) => (
                <div key={`${title}-${value}-${index}`} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800">{titleCase(value)}</div>
              ))}
              {!(values || []).filter(Boolean).length && <p className="text-sm font-semibold text-slate-400">No selection supplied</p>}
            </div>
          </div>
        ))}
      </div>
      <PlannerReferencePlateCost week={week} menu={override.menu} items={rows} promotionActive={override.kind === "promotion"} scopeLabel="Moby Global · Dawson projection" />
      <StationSelectedList title="Items Description" items={rows} complete />
    </CollapsibleStation>
  );
}

function PromotionOverridePanel({ cafe, promo, updatePromo }) {
  const normalizedPromo = normalizePromotionOverride(promo);
  const updateSelection = (key, index, value) => {
    const selections = promotionSelections(normalizedPromo);
    selections[key][index] = value;
    updatePromo({ selections });
  };
  const clearOverride = () => updatePromo({ enabled: false, name: "", days: [], selections: defaultPromotionSelections() });

  return (
    <div className="mt-4 rounded-3xl border border-purple-200 bg-purple-50/80 p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-purple-700 font-bold">Promotion Override Active</p>
          <h4 className="mt-1 text-xl font-bold text-purple-950">Promo takeover for this week only</h4>
          <p className="mt-1 text-sm text-purple-900">Choose the weekdays the promo replaces. Standard Global selectors stay visible only for the remaining days.</p>
        </div>
        <button type="button" onClick={clearOverride} className="rounded-2xl border border-purple-200 bg-white px-4 py-2 text-sm font-bold text-purple-900 hover:bg-purple-100">Clear Override</button>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_2fr]">
        <div>
          <label className="mb-2 block text-sm font-semibold text-purple-900">Promotion / Takeover Name</label>
          <input value={normalizedPromo.name} onChange={(e) => updatePromo({ name: e.target.value })} placeholder={`${cafe || "Cafe"} promo menu`} className="w-full rounded-2xl border border-purple-200 bg-white px-4 py-3 font-semibold outline-none focus:border-purple-500" />
        </div>
        <DayToggleGroup title="Promo Days" values={normalizedPromo.days} onToggle={(day) => updatePromo({ days: updateArrayToggle(normalizedPromo.days, day) })} tone="purple" options={WEEKDAY_OPTIONS} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PromotionSlotGroup title="Promo Entrees" values={normalizedPromo.selections.entrees} onChange={(index, value) => updateSelection("entrees", index, value)} />
        <PromotionSlotGroup title="Promo Sides" values={normalizedPromo.selections.sides} onChange={(index, value) => updateSelection("sides", index, value)} />
        <PromotionSlotGroup title="Promo Extensions" values={normalizedPromo.selections.extensions} onChange={(index, value) => updateSelection("extensions", index, value)} />
      </div>
    </div>
  );
}

function PromotionSlotGroup({ title, values, onChange }) {
  return (
    <div className="rounded-2xl border border-purple-100 bg-white/80 p-3">
      <p className="text-xs font-black uppercase tracking-[0.14em] text-purple-700">{title}</p>
      <div className="mt-3 space-y-2">
        {values.map((value, index) => (
          <input
            key={`${title}-${index}`}
            value={value || ""}
            onChange={(event) => onChange(index, event.target.value)}
            placeholder={`${title.replace("Promo ", "").replace(/s$/, "")} ${index + 1}`}
            className="w-full rounded-xl border border-purple-100 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-purple-500"
          />
        ))}
      </div>
    </div>
  );
}

function GlobalSection({ district, cafe, week, rotation, previousRotation, previousWeek, menuOptions, stationOptions, categorized, updateRotation, updateSlot, summary, selectedItems }) {
  const globalTitle = cafe === "Doppler" ? "Wok Xahn" : "Global Station";
  const cycle = globalCycleConfig(cafe, week);
  const promo = normalizePromotionOverride(rotation.promotionOverride || EMPTY_ROTATION.promotionOverride);
  const updatePromo = (patch) => updateRotation({ promotionOverride: normalizePromotionOverride({ ...promo, ...patch }) });
  const referencePilotScope = isNessieGlobalPlateCostPilot(district, cafe, week);
  const referencePilot = usesNessieReferencePicker(district, cafe, week, rotation.menu);
  const referenceAnalytics = usesReferenceGlobalPlanner(week, rotation.menu);
  const pilotMenuOptions = referencePilotScope
    ? [...new Set([...foodCostReferenceMenus(), ...menuOptions.filter(menu => menu === "AMZ: Balti Pilot")])].sort()
    : menuOptions;
  const menuStationOptions = referencePilot ? foodCostReferenceStations(rotation.menu) : subConceptOptionsForMenu(rotation.menu);
  const menuCategorized = categorize(globalMenuRows(rotation.menu, rotation.station));
  const carryover = carryoverGlobalBlock(previousRotation);
  const referenceModel = referencePilot ? referencePickerModel(rotation.menu, rotation.station, rotation.entrees || []) : null;
  const referenceGroupValues = (group) => [...(rotation[group.storageGroup] || []), ...(group.storageGroup === "subRecipes" ? rotation.sides || [] : [])]
    .filter((id, index, values) => id && values.indexOf(id) === index && group.rows.some((row) => row.id === id));
  const updateReferenceGroup = (group, index, value) => {
    const groupIds = new Set(group.rows.map((row) => row.id));
    const targetGroup = group.storageGroup || "sides";
    const otherValues = (rotation[targetGroup] || []).filter((id) => id && !groupIds.has(id));
    const values = referenceGroupValues(group);
    values[index] = value;
    const otherGroup = targetGroup === "subRecipes" ? "sides" : "subRecipes";
    updateRotation({
      [targetGroup]: [...otherValues, ...values.filter(Boolean)],
      [otherGroup]: (rotation[otherGroup] || []).filter((id) => !groupIds.has(id)),
      status: "Draft",
      submittedAt: "",
      updatedAt: nowStamp(),
    });
  };
  const updateReferenceEntree = (index, value) => {
    const entrees = [...(rotation.entrees || EMPTY_ROTATION.entrees)];
    entrees[index] = value;
    const nextModel = referencePickerModel(rotation.menu, rotation.station, entrees);
    const validSideIds = new Set(nextModel.groups.filter((group) => group.storageGroup !== "subRecipes").flatMap((group) => group.rows.map((row) => row.id)));
    const validSubRecipeIds = new Set(nextModel.groups.filter((group) => group.storageGroup === "subRecipes").flatMap((group) => group.rows.map((row) => row.id)));
    updateRotation({
      entrees,
      sides: (rotation.sides || []).filter((id) => validSideIds.has(id)),
      subRecipes: [...(rotation.subRecipes || []), ...(rotation.sides || [])].filter((id, index, values) => validSubRecipeIds.has(id) && values.indexOf(id) === index),
      status: "Draft",
      submittedAt: "",
      updatedAt: nowStamp(),
    });
  };

  const selectMenu = (menu) => {
    updateRotation({
      menu,
      station: "",
      entrees: [...EMPTY_ROTATION.entrees],
      sides: [...EMPTY_ROTATION.sides],
      subRecipes: [...EMPTY_ROTATION.subRecipes],
      extensions: [...EMPTY_ROTATION.extensions],
      globalBlocks: {},
      promotionOverride: promo,
      status: "Draft",
      submittedAt: "",
      submittedBy: "Chef",
      updatedAt: nowStamp()
    });
  };

  const selectStation = (station) => {
    updateRotation({
      station,
      entrees: [...EMPTY_ROTATION.entrees],
      sides: [...EMPTY_ROTATION.sides],
      subRecipes: [...EMPTY_ROTATION.subRecipes],
      extensions: [...EMPTY_ROTATION.extensions],
      promotionOverride: promo,
      globalBlocks: rotation.globalBlocks || {},
      status: "Draft",
      submittedAt: "",
      submittedBy: "Chef",
      updatedAt: nowStamp()
    });
  };

  if (isSplitGlobalCafe(cafe)) {
    return <SplitGlobalSection cafe={cafe} week={week} rotation={rotation} previousRotation={previousRotation} previousWeek={previousWeek} menuOptions={menuOptions} stationOptions={stationOptions} categorized={categorized} updateRotation={updateRotation} updateSlot={updateSlot} summary={summary} selectedItems={selectedItems} promo={promo} updatePromo={updatePromo} />;
  }

  if (cafe === "Nitro") {
    return <NitroGlobalSection week={week} rotation={rotation} menuOptions={menuOptions} updateRotation={updateRotation} promo={promo} updatePromo={updatePromo} summary={summary} />;
  }

  return (
    <CollapsibleStation title={globalTitle} eyebrow="Global Rotation" complete={stationComplete(rotation, "global", cafe, week)} defaultOpen={!stationComplete(rotation, "global", cafe, week)}>
      <div className="rounded-3xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400 font-bold">Cycle Pattern</p>
            <h4 className="text-xl font-bold mt-1">{cycle.title}</h4>
            <p className="mt-1 text-sm text-slate-500 max-w-3xl">{cycle.summary}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {cycle.chips.map((chip) => (
                <span key={`${chip.label}-${chip.note}`} className={`rounded-full border px-3 py-1 text-xs font-bold ${cycleChipClass(chip.tone)}`}>{chip.label} · {chip.note}</span>
              ))}
            </div>
          </div>
          <div className="grid gap-2">
            <label className="inline-flex items-center gap-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm font-bold text-purple-900 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(promo.enabled)}
                onChange={(e) => updatePromo({ enabled: e.target.checked })}
              />
              Promotion Override
            </label>
          </div>
        </div>
      </div>

      {cycle.startedPreviousWeek && (
        <CarryoverPanel
          title="Monday + Tuesday Carryover"
          previousWeek={previousWeek}
          block={carryover}
          empty="No saved prior-week Global found yet. Once last week's rotation is saved, Monday and Tuesday will show here."
        />
      )}

      {promo.enabled && (
        <div className="mt-4 rounded-3xl border border-purple-200 bg-purple-50/80 p-4">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-purple-700 font-bold">Promotion Override Active</p>
              <h4 className="text-xl font-bold text-purple-950 mt-1">Break the normal cycle for this café/week only</h4>
              <p className="text-sm text-purple-900 mt-1">Use this for Global takeovers, promos, or one-off concepts for this week only.</p>
            </div>
            <button type="button" onClick={() => updatePromo({ enabled: false, name: "", days: [], selections: defaultPromotionSelections() })} className="rounded-2xl bg-white border border-purple-200 px-4 py-2 text-sm font-bold text-purple-900 hover:bg-purple-100">Clear Override</button>
          </div>
          <div className="mt-4 grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-purple-900 mb-2">Promotion / Takeover Name</label>
              <input value={promo.name || ""} onChange={(e) => updatePromo({ name: e.target.value })} placeholder="Example: Global Takeover / Promo" className="w-full rounded-2xl border border-purple-200 bg-white px-4 py-3 font-semibold outline-none focus:border-purple-500" />
            </div>
            <DayToggleGroup title="Promo Days" values={promo.days || []} onToggle={(day) => updatePromo({ days: updateArrayToggle(promo.days || [], day) })} tone="purple" options={WEEKDAY_OPTIONS} />
            <PromotionSlotGroup title="Promo Entrees" values={promotionSelections(promo).entrees} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.entrees[index] = value;
              updatePromo({ selections });
            }} />
            <PromotionSlotGroup title="Promo Sides" values={promotionSelections(promo).sides} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.sides[index] = value;
              updatePromo({ selections });
            }} />
            <PromotionSlotGroup title="Promo Extensions" values={promotionSelections(promo).extensions} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.extensions[index] = value;
              updatePromo({ selections });
            }} />
          </div>
        </div>
      )}

      <div className={`mt-5 grid grid-cols-1 lg:grid-cols-2 gap-4 ${promotionCoversWeek(promo) ? "hidden" : ""}`}>
        <div>
          <label className="block text-sm font-semibold text-slate-500 mb-2">Global Menu</label>
          <select value={rotation.menu} onChange={(e) => selectMenu(e.target.value)} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
            <option value="">Select Menu</option>
            {pilotMenuOptions.map((menu) => <option key={menu} value={menu}>{menu}</option>)}
          </select>
        </div>
        {rotation.menu && menuStationOptions.length > 1 && (
          <div>
            <label className="block text-sm font-semibold text-slate-500 mb-2">{referencePilot ? "Reference Station" : "Street Eats Option"}</label>
            <select value={rotation.station || ""} onChange={(e) => selectStation(e.target.value)} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
              <option value="">{referencePilot ? "Select Reference Station" : "Select Street Eats Option"}</option>
              {menuStationOptions.map((station) => <option key={station} value={station}>{station}</option>)}
            </select>
          </div>
        )}
      </div>
      {rotation.menu && !promo.enabled && (referenceAnalytics
        ? (referencePilot
            ? <ReferencePlateCostAnalytics rotation={rotation} model={referenceModel} scopeLabel={`${cafe} Global · ${week}`} />
            : <PlannerReferencePlateCost week={week} menu={rotation.menu} station={rotation.station} items={globalSelectedRows(rotation, { unique: true })} scopeLabel={`${cafe} Global · ${week}`} />)
        : <LiveAnalytics summary={summary} selectedItems={globalSelectedRows(rotation)} />)}
      {referencePilot ? (
        <div data-testid="food-cost-reference-pickers" className={`mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 ${promotionCoversWeek(promo) ? "hidden" : ""}`}>
          <PickerGroup title="Entrees" limit="up to 3 · plate sell price" items={referenceModel.entrees} values={Array.from({ length: Math.min(3, Math.max(1, referenceModel.entrees.length)) }, (_, index) => rotation.entrees?.[index] || "")} onChange={updateReferenceEntree} />
          {referenceModel.groups.map((group) => {
            const values = referenceGroupValues(group);
            const slotCount = Math.min(group.rows.length, Math.max(group.count, group.count + 2));
            return <PickerGroup key={group.key} title={group.label} limit={`${group.count} per plate · select extras for a range`} items={group.rows} values={Array.from({ length: slotCount }, (_, index) => values[index] || "")} onChange={(index, value) => updateReferenceGroup(group, index, value)} />;
          })}
          <PickerGroup title="Extensions" limit="priced separately · excluded from every plate" items={referenceModel.extensions} values={Array.from({ length: Math.min(2, Math.max(1, referenceModel.extensions.length)) }, (_, index) => rotation.extensions?.[index] || "")} onChange={(index, value) => updateSlot("extensions", index, value)} />
        </div>
      ) : (
        <div className={`mt-5 grid grid-cols-1 xl:grid-cols-4 gap-5 ${promotionCoversWeek(promo) ? "hidden" : ""}`}>
          <PickerGroup title="Entrees" limit="up to 3" items={menuCategorized.entrees} values={rotation.entrees || ["", "", ""]} onChange={(index, value) => updateSlot("entrees", index, value)} />
          <PickerGroup title="Sides" limit="up to 4" items={menuCategorized.sides} values={rotation.sides || ["", "", "", ""]} onChange={(index, value) => updateSlot("sides", index, value)} />
          <PickerGroup title="Sub Recipes" limit="up to 4" items={menuCategorized.subRecipes} values={rotation.subRecipes || ["", "", "", ""]} onChange={(index, value) => updateSlot("subRecipes", index, value)} />
          <PickerGroup title="Extensions" limit="up to 2" items={menuCategorized.extensions} values={rotation.extensions || ["", ""]} onChange={(index, value) => updateSlot("extensions", index, value)} />
        </div>
      )}
      <StationSelectedList title="Items Description" items={globalSelectedRows(rotation, { unique: true })} complete={stationComplete(rotation, "global", cafe, week)} />
    </CollapsibleStation>
  );
}

function NitroGlobalSection({ week, rotation, menuOptions, updateRotation, promo, updatePromo, summary }) {
  const cycle = globalCycleConfig("Nitro", week);
  const layout = nitroGlobalBlockLayout();
  const menuStationOptions = subConceptOptionsForMenu(rotation.menu);
  const setMenu = (menu) => {
    const blocks = Object.fromEntries(layout.map((block) => [block.id, blankGlobalBlock(menu, "")]));
    updateRotation({
      menu,
      station: "",
      entrees: [...EMPTY_ROTATION.entrees],
      sides: [...EMPTY_ROTATION.sides],
      subRecipes: [...EMPTY_ROTATION.subRecipes],
      extensions: [...EMPTY_ROTATION.extensions],
      globalBlocks: { ...(rotation.globalBlocks || {}), ...blocks },
      promotionOverride: promo,
      status: "Draft",
      submittedAt: "",
      submittedBy: "Chef",
      updatedAt: nowStamp()
    });
  };
  const setStation = (station) => {
    const blocks = Object.fromEntries(layout.map((block) => [block.id, blankGlobalBlock(rotation.menu, station)]));
    updateRotation({
      station,
      globalBlocks: { ...(rotation.globalBlocks || {}), ...blocks },
      promotionOverride: promo,
      status: "Draft",
      submittedAt: "",
      submittedBy: "Chef",
      updatedAt: nowStamp()
    });
  };
  const updateBlockSlot = (blockId, key, index, value) => {
    const current = getRotationGlobalBlock(rotation, blockId);
    const base = current.menu || blockHasSelections(current) ? current : hydrateNitroBlock(rotation, blockId);
    const nextValues = [...(base[key] || blankGlobalBlock()[key])];
    nextValues[index] = value;
    updateRotation({ globalBlocks: { ...(rotation.globalBlocks || {}), [blockId]: { ...base, [key]: nextValues } } });
  };

  return (
    <CollapsibleStation title="Global Station" eyebrow="Nitro Thursday-Wednesday Cycle" complete={stationComplete(rotation, "global", "Nitro")} defaultOpen={!stationComplete(rotation, "global", "Nitro")}>
      <div className="rounded-3xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400 font-bold">Cycle Pattern</p>
            <h4 className="text-xl font-bold mt-1">{cycle.title}</h4>
            <p className="mt-1 text-sm text-slate-500 max-w-3xl">{cycle.summary}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {layout.map((block) => (
                <span key={block.id} className={`rounded-full border px-3 py-1 text-xs font-bold ${cycleChipClass("sky")}`}>{block.title}</span>
              ))}
            </div>
          </div>
          <label className="inline-flex items-center gap-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm font-bold text-purple-900 cursor-pointer">
            <input type="checkbox" checked={Boolean(promo.enabled)} onChange={(e) => updatePromo({ enabled: e.target.checked })} />
            Promotion Override
          </label>
        </div>
      </div>

      {promo.enabled && (
        <div className="mt-4 rounded-3xl border border-purple-200 bg-purple-50/80 p-4">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-purple-700 font-bold">Promotion Override Active</p>
              <h4 className="text-xl font-bold text-purple-950 mt-1">Break Nitro's normal weekly pattern for this week only</h4>
            </div>
            <button type="button" onClick={() => updatePromo({ enabled: false, name: "", days: [], selections: defaultPromotionSelections() })} className="rounded-2xl bg-white border border-purple-200 px-4 py-2 text-sm font-bold text-purple-900 hover:bg-purple-100">Clear Override</button>
          </div>
          <div className="mt-4 grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-purple-900 mb-2">Promotion / Takeover Name</label>
              <input value={promo.name || ""} onChange={(e) => updatePromo({ name: e.target.value })} placeholder="Example: Global Takeover / Promo" className="w-full rounded-2xl border border-purple-200 bg-white px-4 py-3 font-semibold outline-none focus:border-purple-500" />
            </div>
            <DayToggleGroup title="Promo Days" values={promo.days || []} onToggle={(day) => updatePromo({ days: updateArrayToggle(promo.days || [], day) })} tone="purple" options={WEEKDAY_OPTIONS} />
            <PromotionSlotGroup title="Promo Entrees" values={promotionSelections(promo).entrees} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.entrees[index] = value;
              updatePromo({ selections });
            }} />
            <PromotionSlotGroup title="Promo Sides" values={promotionSelections(promo).sides} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.sides[index] = value;
              updatePromo({ selections });
            }} />
            <PromotionSlotGroup title="Promo Extensions" values={promotionSelections(promo).extensions} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.extensions[index] = value;
              updatePromo({ selections });
            }} />
          </div>
        </div>
      )}

      <div className={`mt-5 grid grid-cols-1 lg:grid-cols-2 gap-4 ${promotionCoversWeek(promo) ? "hidden" : ""}`}>
        <div>
          <label className="block text-sm font-semibold text-slate-500 mb-2">Global Menu</label>
          <select value={rotation.menu} onChange={(e) => setMenu(e.target.value)} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
            <option value="">Select Menu</option>
            {menuOptions.map((menu) => <option key={menu} value={menu}>{menu}</option>)}
          </select>
        </div>
        {rotation.menu && menuStationOptions.length > 1 && (
          <div>
            <label className="block text-sm font-semibold text-slate-500 mb-2">Street Eats Option</label>
            <select value={rotation.station || ""} onChange={(e) => setStation(e.target.value)} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
              <option value="">Select Street Eats Option</option>
              {menuStationOptions.map((station) => <option key={station} value={station}>{station}</option>)}
            </select>
          </div>
        )}
      </div>

      {rotation.menu && !promo.enabled && !usesReferenceGlobalPlanner(week, rotation.menu) && <LiveAnalytics summary={summary} selectedItems={globalSelectedRowsForCafe(rotation, "Nitro")} />}
      {rotation.menu && !promotionCoversWeek(promo) && (
        <div className="mt-5 grid grid-cols-1 gap-5">
          {layout.filter((blockInfo) => !promotionCoversBlock(promo, blockInfo)).map((blockInfo) => {
            const block = getRotationGlobalBlock(rotation, blockInfo.id);
            const hydratedBlock = block.menu || blockHasSelections(block) ? block : hydrateNitroBlock(rotation, blockInfo.id);
            const blockCategorized = categorize(globalMenuRows(rotation.menu, rotation.station));
            return (
              <div key={blockInfo.id} className="rounded-3xl border-2 border-sky-200 bg-sky-50/60 p-5">
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.18em] text-sky-700 font-bold">Nitro Global Split</p>
                    <h4 className="text-2xl font-bold mt-1">{blockInfo.title}</h4>
                    <p className="text-sm text-slate-600 mt-1">{blockInfo.help}</p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-xs font-bold ${blockComplete(hydratedBlock) ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-white border-sky-200 text-sky-800"}`}>{blockComplete(hydratedBlock) ? "complete" : "needs items"}</span>
                </div>
                <div className="mt-5 grid grid-cols-1 xl:grid-cols-4 gap-5">
                  <PickerGroup title="Entrees" limit="up to 3" items={blockCategorized.entrees} values={hydratedBlock.entrees || ["", "", ""]} onChange={(slot, value) => updateBlockSlot(blockInfo.id, "entrees", slot, value)} />
                  <PickerGroup title="Sides" limit="up to 4" items={blockCategorized.sides} values={hydratedBlock.sides || ["", "", "", ""]} onChange={(slot, value) => updateBlockSlot(blockInfo.id, "sides", slot, value)} />
                  <PickerGroup title="Sub Recipes" limit="up to 4" items={blockCategorized.subRecipes} values={hydratedBlock.subRecipes || ["", "", "", ""]} onChange={(slot, value) => updateBlockSlot(blockInfo.id, "subRecipes", slot, value)} />
                  <PickerGroup title="Extensions" limit="up to 2" items={blockCategorized.extensions} values={hydratedBlock.extensions || ["", ""]} onChange={(slot, value) => updateBlockSlot(blockInfo.id, "extensions", slot, value)} />
                </div>
                <PlannerReferencePlateCost
                  week={week}
                  menu={hydratedBlock.menu || rotation.menu}
                  station={hydratedBlock.station || rotation.station}
                  items={selectedRowsFromGlobalBlock(hydratedBlock, { unique: true })}
                  promotionActive={promo.enabled}
                  scopeLabel={`Nitro · ${blockInfo.title}`}
                />
              </div>
            );
          })}
        </div>
      )}
      <StationSelectedList title="Items Description" items={globalSelectedRowsForCafe(rotation, "Nitro", { unique: true })} complete={stationComplete(rotation, "global", "Nitro")} />
    </CollapsibleStation>
  );
}


function SplitGlobalSection({ cafe, week, rotation, previousRotation, previousWeek, menuOptions, stationOptions, categorized, updateRotation, selectedItems, promo, updatePromo }) {
  const cycle = globalCycleConfig(cafe, week);
  const layout = splitGlobalBlockLayout(cafe, week);
  const updateBlock = (blockId, patch) => {
    const current = getRotationGlobalBlock(rotation, blockId);
    const nextBlock = { ...current, ...patch };
    const nextBlocks = { ...(rotation.globalBlocks || {}), [blockId]: nextBlock };
    updateRotation({
      globalBlocks: Object.prototype.hasOwnProperty.call(patch, "menu")
        ? clearDuplicateSplitGlobalMenus(nextBlocks, layout, blockId, patch.menu)
        : nextBlocks
    });
  };
  const updateBlockSlot = (blockId, key, index, value) => {
    const current = getRotationGlobalBlock(rotation, blockId);
    const nextValues = [...(current[key] || blankGlobalBlock()[key])];
    nextValues[index] = value;
    updateBlock(blockId, { [key]: nextValues });
  };

  return (
    <CollapsibleStation title="Global Station" eyebrow={`${cafe} Global Rotation`} complete={stationComplete(rotation, "global", cafe, week)} defaultOpen={!stationComplete(rotation, "global", cafe, week)}>
      <div className="rounded-3xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-slate-400 font-bold">Cycle Pattern</p>
            <h4 className="text-xl font-bold mt-1">{cycle.title}</h4>
            <p className="mt-1 text-sm text-slate-500 max-w-3xl">{cafe} uses multiple Global selections in one week. Monday may be carryover information from last week, and selectable blocks change based on the alternating cycle.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {layout.map((block) => (
                <span key={block.id} className={`rounded-full border px-3 py-1 text-xs font-bold ${cycleChipClass(block.readOnly ? "indigo" : block.continuesNextWeek ? "amber" : "sky")}`}>{block.title}{block.readOnly ? " · carryover" : block.continuesNextWeek ? " · carries to next Monday" : " · select"}</span>
              ))}
            </div>
          </div>
          <label className="inline-flex items-center gap-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm font-bold text-purple-900 cursor-pointer">
            <input type="checkbox" checked={Boolean(promo.enabled)} onChange={(e) => updatePromo({ enabled: e.target.checked })} />
            Promotion Override
          </label>
        </div>
      </div>

      {promo.enabled && (
        <div className="mt-4 rounded-3xl border border-purple-200 bg-purple-50/80 p-4">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-purple-700 font-bold">Promotion Override Active</p>
              <h4 className="text-xl font-bold text-purple-950 mt-1">Break the normal {cafe} cycle for this week only</h4>
              <p className="text-sm text-purple-900 mt-1">Use this for Global takeovers, promos, or one-off concepts for this week only.</p>
            </div>
            <button type="button" onClick={() => updatePromo({ enabled: false, name: "", days: [], selections: defaultPromotionSelections() })} className="rounded-2xl bg-white border border-purple-200 px-4 py-2 text-sm font-bold text-purple-900 hover:bg-purple-100">Clear Override</button>
          </div>
          <div className="mt-4 grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-purple-900 mb-2">Promotion / Takeover Name</label>
              <input value={promo.name || ""} onChange={(e) => updatePromo({ name: e.target.value })} placeholder="Example: Global Takeover / Promo" className="w-full rounded-2xl border border-purple-200 bg-white px-4 py-3 font-semibold outline-none focus:border-purple-500" />
            </div>
            <DayToggleGroup title="Promo Days" values={promo.days || []} onToggle={(day) => updatePromo({ days: updateArrayToggle(promo.days || [], day) })} tone="purple" options={WEEKDAY_OPTIONS} />
            <PromotionSlotGroup title="Promo Entrees" values={promotionSelections(promo).entrees} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.entrees[index] = value;
              updatePromo({ selections });
            }} />
            <PromotionSlotGroup title="Promo Sides" values={promotionSelections(promo).sides} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.sides[index] = value;
              updatePromo({ selections });
            }} />
            <PromotionSlotGroup title="Promo Extensions" values={promotionSelections(promo).extensions} onChange={(index, value) => {
              const selections = promotionSelections(promo);
              selections.extensions[index] = value;
              updatePromo({ selections });
            }} />
          </div>
        </div>
      )}

      <div className="mt-5 space-y-5">
        {layout.filter((blockInfo) => !promotionCoversBlock(promo, blockInfo)).map((blockInfo, index) => {
          const block = getRotationGlobalBlock(rotation, blockInfo.id);
          const blockStationOptions = subConceptOptionsForMenu(block.menu);
          const blockCategorized = categorize(globalMenuRows(block.menu, block.station));
          if (blockInfo.closed) {
            return (
              <div key={blockInfo.id} className="rounded-3xl border border-amber-200 bg-amber-50 p-5">
                <p className="text-xs uppercase tracking-[0.18em] text-amber-700 font-bold">Holiday Closure</p>
                <h4 className="text-2xl font-bold text-amber-950 mt-1">{blockInfo.title}</h4>
                <p className="text-sm text-amber-900 mt-1">{blockInfo.help}</p>
                <div className="mt-3 rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm font-bold text-amber-900">
                  No Friday Global menu is required for this week.
                </div>
              </div>
            );
          }
          if (blockInfo.readOnly) {
            const carryover = carryoverGlobalBlock(previousRotation, "friCarry");
            return (
              <div key={blockInfo.id} className="rounded-3xl border border-indigo-200 bg-indigo-50 p-5">
                <p className="text-xs uppercase tracking-[0.18em] text-indigo-700 font-bold">Read Only Carryover</p>
                <h4 className="text-2xl font-bold text-indigo-950 mt-1">{blockInfo.title}</h4>
                <p className="text-sm text-indigo-900 mt-1">{blockInfo.help}</p>
                <CarryoverPanel
                  title="Prior Friday Global"
                  previousWeek={previousWeek}
                  block={carryover}
                  empty="No saved prior-Friday Global found yet. Once last week's Friday block is saved, Monday will show here."
                />
              </div>
            );
          }
          return (
            <div key={blockInfo.id} className="rounded-3xl border-2 border-sky-200 bg-sky-50/60 p-5">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-sky-700 font-bold">Global Block {index + 1}</p>
                  <h4 className="text-2xl font-bold mt-1">{blockInfo.title}</h4>
                  <p className="text-sm text-slate-600 mt-1">{blockInfo.help}</p>
                </div>
                <span className={`rounded-full border px-3 py-1 text-xs font-bold ${blockComplete(block) ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-white border-sky-200 text-sky-800"}`}>{blockComplete(block) ? "complete" : "needs global"}</span>
              </div>
              <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-500 mb-2">Global Menu</label>
                  <select value={block.menu || ""} onChange={(e) => updateBlock(blockInfo.id, { ...blankGlobalBlock(e.target.value, "") })} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
                    <option value="">Select Menu</option>
                    {splitGlobalMenuOptionsForBlock(menuOptions, rotation, layout, blockInfo.id).map((menu) => <option key={menu} value={menu}>{menu}</option>)}
                  </select>
                </div>
                {block.menu && blockStationOptions.length > 1 && (
                  <div>
                    <label className="block text-sm font-semibold text-slate-500 mb-2">Street Eats Option</label>
                    <select value={block.station || ""} onChange={(e) => updateBlock(blockInfo.id, { ...blankGlobalBlock(block.menu, e.target.value) })} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
                      <option value="">Select Street Eats Option</option>
                      {blockStationOptions.map((station) => <option key={station} value={station}>{station}</option>)}
                    </select>
                  </div>
                )}
              </div>
              {block.menu && (
                <div className="mt-5 grid grid-cols-1 xl:grid-cols-4 gap-5">
                  <PickerGroup title="Entrees" limit="up to 3" items={blockCategorized.entrees} values={block.entrees || ["", "", ""]} onChange={(slot, value) => updateBlockSlot(blockInfo.id, "entrees", slot, value)} />
                  <PickerGroup title="Sides" limit="up to 4" items={blockCategorized.sides} values={block.sides || ["", "", "", ""]} onChange={(slot, value) => updateBlockSlot(blockInfo.id, "sides", slot, value)} />
                  <PickerGroup title="Sub Recipes" limit="up to 4" items={blockCategorized.subRecipes} values={block.subRecipes || ["", "", "", ""]} onChange={(slot, value) => updateBlockSlot(blockInfo.id, "subRecipes", slot, value)} />
                  <PickerGroup title="Extensions" limit="up to 2" items={blockCategorized.extensions} values={block.extensions || ["", ""]} onChange={(slot, value) => updateBlockSlot(blockInfo.id, "extensions", slot, value)} />
                </div>
              )}
              <PlannerReferencePlateCost
                week={week}
                menu={block.menu}
                station={block.station}
                items={selectedRowsFromGlobalBlock(block, { unique: true })}
                promotionActive={promo.enabled}
                scopeLabel={`${cafe} · ${blockInfo.title}`}
              />
            </div>
          );
        })}
      </div>
      <StationSelectedList title="Items Description" items={globalSelectedRowsForCafe(rotation, cafe, { unique: true, week }, week)} complete={stationComplete(rotation, "global", cafe, week)} />
    </CollapsibleStation>
  );
}

function SecondaryGlobalSection({ blockId, title, eyebrow, cafe, week, rotation, menuOptions, updateRotation }) {
  const block = getRotationGlobalBlock(rotation, blockId);
  const blockStationOptions = subConceptOptionsForMenu(block.menu);
  const blockCategorized = categorize(globalMenuRows(block.menu, block.station));
  const updateBlock = (patch) => {
    const current = getRotationGlobalBlock(rotation, blockId);
    updateRotation({ globalBlocks: { ...(rotation.globalBlocks || {}), [blockId]: { ...current, ...patch } } });
  };
  const updateBlockSlot = (key, index, value) => {
    const current = getRotationGlobalBlock(rotation, blockId);
    const nextValues = [...(current[key] || blankGlobalBlock()[key])];
    nextValues[index] = value;
    updateBlock({ [key]: nextValues });
  };
  const blockItems = rowsForSelectedNames(
    [...(block.entrees || []), ...(block.sides || []), ...(block.subRecipes || []), ...(block.extensions || [])],
    { unique: true, candidateRows: globalMenuRows(block.menu, block.station) }
  );

  return (
    <CollapsibleStation title={title} eyebrow={eyebrow} complete={blockComplete(block)} defaultOpen={!blockComplete(block)}>
      <div className="rounded-3xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-slate-500 mb-2">Menu</label>
            <select value={block.menu || ""} onChange={(e) => updateBlock({ ...blankGlobalBlock(e.target.value, "") })} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
              <option value="">Select Menu</option>
              {menuOptions.map((menu) => <option key={menu} value={menu}>{menu}</option>)}
            </select>
          </div>
          {block.menu && blockStationOptions.length > 1 && (
            <div>
              <label className="block text-sm font-semibold text-slate-500 mb-2">Street Eats Option</label>
              <select value={block.station || ""} onChange={(e) => updateBlock({ ...blankGlobalBlock(block.menu, e.target.value) })} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
                <option value="">Select Street Eats Option</option>
                {blockStationOptions.map((station) => <option key={station} value={station}>{station}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>
      {block.menu && (
        <div className="mt-5 grid grid-cols-1 xl:grid-cols-4 gap-5">
          <PickerGroup title="Entrees" limit="up to 3" items={blockCategorized.entrees} values={block.entrees || ["", "", ""]} onChange={(slot, value) => updateBlockSlot("entrees", slot, value)} />
          <PickerGroup title="Sides" limit="up to 4" items={blockCategorized.sides} values={block.sides || ["", "", "", ""]} onChange={(slot, value) => updateBlockSlot("sides", slot, value)} />
          <PickerGroup title="Sub Recipes" limit="up to 4" items={blockCategorized.subRecipes} values={block.subRecipes || ["", "", "", ""]} onChange={(slot, value) => updateBlockSlot("subRecipes", slot, value)} />
          <PickerGroup title="Extensions" limit="up to 2" items={blockCategorized.extensions} values={block.extensions || ["", ""]} onChange={(slot, value) => updateBlockSlot("extensions", slot, value)} />
        </div>
      )}
      <PlannerReferencePlateCost week={week} menu={block.menu} station={block.station} items={blockItems} scopeLabel={`${cafe} · ${title}`} />
      <StationSelectedList title="Items Description" items={blockItems} complete={blockComplete(block)} />
    </CollapsibleStation>
  );
}

function CarryoverPanel({ title, previousWeek, block, empty }) {
  const itemCount = compactValues([...(block.entrees || []), ...(block.sides || []), ...(block.subRecipes || []), ...(block.extensions || [])]).length;
  return (
    <div className="mt-3 rounded-2xl bg-white border border-indigo-200 p-4 text-sm text-indigo-900">
      <p className="text-xs uppercase tracking-[0.16em] font-bold text-indigo-700">{title}</p>
      {block?.menu ? (
        <div className="mt-2">
          <p className="text-lg font-bold text-indigo-950">{block.menu}</p>
          {allowsSubConcept(block.menu) && block.station && <p className="mt-1 font-semibold">{block.station}</p>}
          <p className="mt-1 text-xs font-semibold text-indigo-700">
            {previousWeek ? `From ${previousWeek}` : "From prior week"}{itemCount ? ` - ${itemCount} selected item${itemCount === 1 ? "" : "s"}` : ""}
          </p>
        </div>
      ) : (
        <p className="mt-2 font-semibold">{empty}</p>
      )}
    </div>
  );
}

function DayToggleGroup({ title, values = [], onToggle, tone = "sky", options = GLOBAL_CYCLE_DAY_OPTIONS }) {
  return (
    <div>
      <p className={`block text-sm font-semibold mb-2 ${tone === "amber" ? "text-amber-900" : tone === "purple" ? "text-purple-900" : "text-slate-600"}`}>{title}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((day) => {
          const selected = values.includes(day);
          const selectedClass = tone === "amber" ? "bg-amber-500 border-amber-500 text-white" : tone === "purple" ? "bg-purple-600 border-purple-600 text-white" : "bg-sky-600 border-sky-600 text-white";
          return (
            <button key={day} type="button" onClick={() => onToggle(day)} className={`rounded-full border px-3 py-1 text-xs font-bold ${selected ? selectedClass : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
              {day.replace("Next ", "Next ")}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CollapsibleStation({ title, eyebrow, complete, optional = false, children }) {
  const statusLabel = optional ? "optional" : complete ? "complete" : "needs selection";
  const statusClass = optional
    ? "bg-sky-50 border-sky-200 text-sky-800"
    : complete ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-amber-50 border-amber-200 text-amber-800";
  return (
    <div className={`mt-5 rounded-lg border-2 p-5 shadow-md ${complete ? "border-emerald-300 bg-emerald-50/20" : "border-slate-300 bg-white"}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-slate-400">{eyebrow}</p>
          <h3 className="text-2xl font-bold mt-1">{title}</h3>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold border ${statusClass}`}>{statusLabel}</span>
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

function StationSelectedList({ title = "Items Description", items, complete = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const missingDetailCount = items.filter(isSourceDetailMissing).length;
  const descriptionMissingCount = items.filter((row) => !getDescription(row)).length;
  const reviewCount = Math.max(missingDetailCount, descriptionMissingCount);
  const attentionClass = complete && items.length ? "border-2 border-emerald-300 bg-emerald-50/80 shadow-sm" : "border border-slate-200 bg-white";
  const buttonClass = complete && items.length ? "bg-emerald-500 text-slate-950 ring-2 ring-emerald-200" : "bg-slate-900 text-white";
  return (
    <div className={`mt-4 rounded-lg p-4 ${attentionClass}`}>
      <button type="button" onClick={() => setIsOpen((value) => !value)} className="w-full flex items-center justify-between gap-3 text-left">
        <div>
          <p className="text-sm font-bold text-slate-900">{title}</p>
          <p className="text-xs text-slate-500 mt-1">
            {items.length} selected - descriptions, diet tags, and allergens
            {reviewCount ? ` - ${reviewCount} need source detail` : ""}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-bold inline-flex items-center gap-1 ${buttonClass}`}>
          {isOpen ? "Hide" : "View"} {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>
      {isOpen && (
        <div className="mt-4 space-y-2">
          {!items.length && <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500">No items selected yet.</div>}
          {Boolean(reviewCount) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <span className="font-bold">Source detail check:</span> {reviewCount} selected item{reviewCount === 1 ? "" : "s"} need MenuWorks detail review before using descriptions or allergen language externally.
            </div>
          )}
          {items.map((row, index) => {
            const diet = getDiet(row);
            const allergens = String(getAllergens(row) || "").split(",").map((value) => value.trim()).filter(Boolean);
            const allergenDataMissing = isAllergenDataMissing(row);
            const missingSourceDetail = isSourceDetailMissing(row);
            const description = getDescription(row) || "Description missing in source data.";
            return (
              <div key={`${getItemIdentity(row)}-${index}`} className={`rounded-lg border p-3 ${missingSourceDetail ? "border-amber-200 bg-amber-50/70" : "border-slate-200 bg-slate-50"}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{getDisplayName(row)}</p>
                    <div className="mt-2"><ItemBuildMeta item={row} /></div>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    {missingSourceDetail && <span className="rounded-full bg-amber-100 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-800">Source Detail Missing</span>}
                    {diet && <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-800">{diet}</span>}
                    {allergens.length ? allergens.map((allergen) => (
                      <span key={allergen} className="rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-xs font-bold text-rose-800">{titleCase(allergen)}</span>
                    )) : allergenDataMissing
                      ? <span className="rounded-full bg-amber-100 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-800">Allergen Data Missing</span>
                      : <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-bold text-slate-500">No Allergens Listed</span>}
                  </div>
                </div>
                <p className={`text-sm mt-1 ${missingSourceDetail ? "text-amber-900" : "text-slate-600"}`}>{description}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function referenceIdsForPlannerItems(menu, items = []) {
  return [...new Set(items.map((row) => {
    const rowMenu = getMenuName(row) || menu;
    if (normalizeItemName(rowMenu) !== normalizeItemName(menu)) return "";
    return foodCostReferenceRow(getItemIdentity(row))?.id || referenceIdForLoadedSelection({
      menu,
      station: getStationName(row),
      mrn: row.mrn || row.MRN || row["MRN"] || "",
      portion: row.portion || row.Portion || row["Portion"] || "",
      itemName: getDisplayName(row),
    });
  }).filter(Boolean))];
}

function referenceMenuForPlannerItems(items = []) {
  const menus = [...new Set(items.map(getMenuName).filter((menu) => isFoodCostReferenceMenu(menu)))];
  return menus.length === 1 ? menus[0] : "";
}

function PlannerReferencePlateCost({ week, menu, station = "", items = [], promotionActive = false, scopeLabel = "", calculationProfile = "" }) {
  const resolvedMenu = isFoodCostReferenceMenu(menu) ? menu : referenceMenuForPlannerItems(items);
  if (!isReferencePlateCostRolloutWeek(week) || promotionActive || !resolvedMenu) return null;
  return <ReferencePlateCostAnalytics menu={resolvedMenu} station={station} items={items} scopeLabel={scopeLabel} calculationProfile={calculationProfile} />;
}

function ReferencePlateCostAnalytics({ rotation = null, model = null, menu = rotation?.menu || "", station = rotation?.station || "", items = null, scopeLabel = "", calculationProfile = "" }) {
  const selectedPlateIds = items
    ? referenceIdsForPlannerItems(menu, items)
    : [...(rotation?.entrees || []), ...(rotation?.sides || []), ...(rotation?.subRecipes || []), ...(rotation?.extensions || [])].filter(Boolean);
  const ranges = calculateReferencePlateRanges(menu, station, selectedPlateIds, { profile: calculationProfile });
  const completeRanges = ranges.filter((range) => range.low != null);
  const calculatedOverall = completeRanges.length ? {
    low: Math.min(...completeRanges.map((range) => range.low)),
    high: Math.max(...completeRanges.map((range) => range.high)),
  } : null;
  const selectedReferenceRows = selectedPlateIds.map(foodCostReferenceRow).filter(Boolean);
  const extensions = selectedReferenceRows.filter((row) => normalizeItemName(row.componentType) === "extension");
  const unavailableReasons = ranges.flatMap((range) => range.missing || []).filter((reason) => /cost|sell price/i.test(reason));
  const hasUnresolvedSelections = Boolean(items?.length) && selectedPlateIds.length < items.length;
  const hasNonCalculablePrimary = selectedReferenceRows.some((row) => ["entree", "plate"].includes(normalizeItemName(row.componentType))
    && (row.sellPrice == null || !row.plateBuild || /NOT FOR INDIVIDUAL/i.test(row.plateBuild)));
  const referenceUnavailable = hasUnresolvedSelections || hasNonCalculablePrimary || unavailableReasons.length > 0;
  const overall = referenceUnavailable ? null : calculatedOverall;
  const summaryValue = referenceUnavailable
    ? "Reference data unavailable"
    : overall
      ? moneyRange(overall)
      : ranges.length
        ? "Complete plate selections required"
        : "Select an entrée";
  const automaticFishMarket = calculationProfile === REFERENCE_CALCULATION_PROFILES.fishMarketAutomatic;
  const automaticGrillSides = calculationProfile === REFERENCE_CALCULATION_PROFILES.grillSideExtremes;
  return (
    <div data-testid="nessie-global-reference-plate-cost" data-reference-plate-cost="true" className="mt-5 rounded-lg border border-sky-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-sky-700">Food Cost Reference</p>
          <h3 className="mt-1 text-2xl font-bold">Menu-Specific Plate Cost</h3>
          <p className="mt-1 text-sm text-slate-600">Uses Item + Waste Cost from the plate-cost reference. Items stay isolated by menu, station, and MRN.</p>
        </div>
        <span className="rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-black text-sky-800">{scopeLabel || menu}</span>
      </div>
      {referenceUnavailable && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900">Reference data unavailable. No plate-cost range is calculated until every selected plate item has complete reference identity, cost, and entrée sell price.</p>}
      {!model?.rows?.length && !items && <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900">Select the menu’s station option to load its plate-build reference.</p>}
      {automaticFishMarket && <p className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-semibold text-sky-900">Automatic plate build: entrée + 2 unique Fish Market sides + 1 sauce. No side or sauce selection is needed.</p>}
      {automaticGrillSides && <p className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-semibold text-sky-900">No side selection needed. Each selected Grill item is priced with the 2 lowest-cost and 2 highest-cost unique Grill Core reference sides.</p>}
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
        <Mini title="Selected Plate Cost Range" value={summaryValue} sub="entrée + every required plate-build component" emphasize />
        <Mini title="Plate Cost Source" value="Item + Waste Cost" sub="planner-only reference calculation" emphasize />
      </div>
      <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-3">
        {ranges.map((range) => (
          <div key={range.entree.id} className="rounded-2xl border border-sky-200 bg-sky-50 p-4" data-testid={`reference-plate-${range.entree.mrn}`}>
            <p className="font-black text-slate-950">{range.entree.displayName}</p>
            <p className="mt-1 text-xs text-slate-500">MRN {range.entree.mrn} · {range.entree.plateBuild}</p>
            {referenceUnavailable ? (
              <p className="mt-3 text-sm font-semibold text-amber-800">Reference data unavailable. No calculated range is shown while any selected plate item lacks complete reference data.</p>
            ) : range.missing?.length ? (
              <p className="mt-3 text-sm font-semibold text-amber-800">{/cost|sell price/i.test(range.missing.join(" ")) ? "Reference data unavailable — " : "Select "}{range.missing.join("; ")} to calculate every valid plate.</p>
            ) : range.profile === REFERENCE_CALCULATION_PROFILES.fishMarketAutomatic ? (
              <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
                {[{ label: "Lowest-cost plate", outcome: range.lowOutcome }, { label: "Highest-cost plate", outcome: range.highOutcome }].map(({ label, outcome }) => (
                  <div key={label} className="min-w-0 rounded-xl border border-sky-200 bg-white p-3" data-testid={`fish-market-${label.startsWith("Lowest") ? "lowest" : "highest"}-${range.entree.mrn}`}>
                    <p className="text-xs font-black uppercase tracking-wide text-sky-800">{label}</p>
                    <p className="mt-1 break-words text-sm font-bold text-slate-900">{outcome.items.map((row) => row.displayName).join(" · ")}</p>
                    <p className="mt-2 text-xs font-semibold text-slate-500">Plate true cost</p>
                    <p className="text-xl font-black">{money(outcome.cost)}</p>
                    <p className="mt-1 text-xs font-semibold text-slate-500">Food cost % (entrée sell price)</p>
                    <p className="text-lg font-black text-emerald-800">{pct(outcome.foodCostPct)}</p>
                  </div>
                ))}
              </div>
            ) : range.profile === REFERENCE_CALCULATION_PROFILES.grillSideExtremes ? (
              <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2" data-testid={`grill-side-options-${range.entree.mrn}`}>
                {range.automaticOptions.map((outcome) => (
                  <div key={outcome.items[0].id} className="min-w-0 rounded-xl border border-sky-200 bg-white p-3" data-testid={`grill-side-option-${range.entree.mrn}`}>
                    <p className="text-xs font-black uppercase tracking-wide text-sky-800">{outcome.tier}</p>
                    <p className="mt-1 break-words text-sm font-black text-slate-950">{outcome.items[0].displayName}</p>
                    <p className="mt-2 text-sm font-semibold text-slate-700">Plate true cost <span className="font-black tabular-nums text-slate-950">{money(outcome.cost)}</span></p>
                    <p className="text-sm font-semibold text-slate-700">Food cost <span className="font-black tabular-nums text-emerald-800">{pct(outcome.foodCostPct)}</span></p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div><p className="text-xs font-semibold text-slate-500">Plate cost range</p><p className="text-2xl font-black">{moneyRange(range)}</p></div>
                <div><p className="text-xs font-semibold text-slate-500">Food cost % (entrée sell price)</p><p className="text-xl font-black text-emerald-800">{pctRange({ low: range.lowPct, high: range.highPct })}</p><p className="text-xs text-slate-500">Sell {money(range.entree.sellPrice)}</p></div>
              </div>
            )}
          </div>
        ))}
        {!ranges.length && !referenceUnavailable && <p className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-600">Select an entrée to build plate-cost ranges.</p>}
      </div>
      <div className="mt-5 border-t border-slate-200 pt-4">
        <p className="text-sm font-black text-slate-900">Extensions · separate item economics</p>
        <p className="mt-1 text-xs text-slate-500">Extensions are excluded from every plate combination.</p>
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
          {extensions.map((row) => {
            const foodCost = extensionFoodCost(row);
            return <div key={row.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="font-bold">{row.displayName}</p><p className="mt-1 text-sm text-slate-600">Cost {row.itemWasteCost == null ? "—" : money(row.itemWasteCost)} · Sell {row.sellPrice == null ? "—" : money(row.sellPrice)} · Food cost {foodCost == null ? "—" : pct(foodCost)}</p></div>;
          })}
          {!extensions.length && <p className="text-sm text-slate-500">Select an extension to see its individual cost, sell price, and food cost.</p>}
        </div>
      </div>
    </div>
  );
}

function PerEntreePlateCostAnalytics({ items, menu }) {
  const ranges = perEntreePlateCostRanges(items, menu);
  return (
    <div data-testid="nessie-global-plate-cost" className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-slate-900">
      <p className="text-xs font-semibold opacity-75">Per-Plate Food Cost Range</p>
      <p className="mt-1 text-xs text-slate-600">Bases are identified automatically from selected starch/grain choices, including rice, noodles, and pasta; salads remain sides.</p>
      {!ranges.length && <p className="mt-2 text-sm font-semibold text-slate-600">Select an entrée to calculate each plate.</p>}
      <div className="mt-2 space-y-2">
        {ranges.map((range) => (
          <div key={range.name} className="rounded-xl border border-sky-200 bg-white/80 p-3" data-testid={`plate-cost-${normalizeItemName(range.name).replace(/\s+/g, "-")}`}>
            <p className="text-sm font-black text-slate-950">{range.name}</p>
            {range.issue ? (
              <p className="mt-1 text-sm font-semibold text-amber-800">{range.issue}</p>
            ) : (
              <>
                <p className="mt-2 text-xs font-semibold text-slate-500">Plate true cost</p>
                <p className="text-2xl font-bold">{moneyRange(range)}</p>
                <p className="mt-2 text-xs font-semibold text-slate-500">Food cost % (entrée retail)</p>
                <p className="text-lg font-black text-emerald-800">{pctRange({ low: range.lowPct, high: range.highPct })}</p>
                <p className="mt-1 text-xs text-slate-600">
                  {range.oneSideMenu ? "Entrée + 1 side" : "Entrée + 1 base + 2 sides"} + all selected sub recipes · entrée retail only
                </p>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function LiveAnalytics({ selectedItems, plateCostMenu = "" }) {
  const trueCostRange = selectedTrueCostRange(selectedItems);
  const foodCostRange = selectedFoodCostRange(selectedItems);
  const immediateSelectedCost = selectedItems.filter((row) => getTrueCost(row) != null).reduce((sum, row) => sum + Number(getTrueCost(row) || 0), 0);
  const foodCostDisplayValue = foodCostRange.low == null && immediateSelectedCost > 0 ? `Cost ${money(immediateSelectedCost)}` : pctRange(foodCostRange);
  const foodCostDisplayNote = foodCostRange.low == null && immediateSelectedCost > 0 ? "cost accepted; add priced entrée to calculate %" : foodCostRangeNote(foodCostRange);

  return (
    <div className="mt-5 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <p className="text-sm uppercase tracking-[0.18em] text-slate-400">Live Selection Analytics</p>
        <h3 className="text-2xl font-bold mt-1">Current Rotation Mix</h3>
        <p className="text-sm text-slate-500 mt-1">A quick planning read that updates as selections are made.</p>
      </div>
      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
        <Mini title="Selected True Cost Range" value={moneyRange(trueCostRange)} sub={trueCostRangeNote(trueCostRange)} emphasize />
        {plateCostMenu
          ? <PerEntreePlateCostAnalytics items={selectedItems} menu={plateCostMenu} />
          : <Mini title="Selected Mix Food Cost %" value={foodCostDisplayValue} sub={foodCostDisplayNote} emphasize />}
      </div>
    </div>
  );
}

function Mini({ title, value, sub, tone = "neutral", emphasize = false }) {
  const cls = tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-900" : tone === "green" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : emphasize ? "border-sky-200 bg-sky-50 text-slate-900" : "border-slate-200 bg-white text-slate-900";
  return <div className={`rounded-2xl border p-4 ${cls}`}><p className="text-xs font-semibold opacity-75">{title}</p><p className={`${emphasize ? "text-4xl" : "text-2xl"} font-bold mt-1`}>{value}</p><p className="text-xs opacity-70 mt-1">{sub}</p></div>;
}

function isValueFromItems(value = "", items = []) {
  const normalized = normalizeItemName(value);
  if (!normalized) return false;
  return items.some((row) => normalizeItemName(getItemIdentity(row)) === normalized);
}

const WRITE_IN_SENTINEL = "__write_in__";

function ItemPickerSlot({ value = "", items = [], onChange, selectClassName, inputClassName, placeholder = "Type item name", allowWriteIn = true, ariaLabel = "" }) {
  const [writeInOpen, setWriteInOpen] = useState(false);
  const optionItems = useMemo(() => uniqueOptionRows(items), [items]);
  const isKnownValue = isValueFromItems(value, optionItems);
  const isWriteIn = allowWriteIn && (writeInOpen || Boolean(value && !isKnownValue));

  if (isWriteIn) {
    return (
      <div className="space-y-2">
        <input
          value={value || ""}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          aria-label={ariaLabel ? `${ariaLabel} write-in` : undefined}
          className={inputClassName}
          autoFocus={!value}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-black text-emerald-800">Write-in item</span>
          <button
            type="button"
            onClick={() => {
              setWriteInOpen(false);
              if (!isKnownValue) onChange("");
            }}
            className="text-xs font-black text-sky-700 hover:text-sky-950"
          >
            Use list
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <select
        value={allowWriteIn || isKnownValue ? value || "" : ""}
        aria-label={ariaLabel || undefined}
        onChange={(event) => {
          if (event.target.value === WRITE_IN_SENTINEL) {
            setWriteInOpen(true);
            onChange("");
            return;
          }
          setWriteInOpen(false);
          onChange(event.target.value);
        }}
        className={selectClassName}
      >
        <option value="">&lt;Select Item&gt;</option>
        {allowWriteIn && <option value={WRITE_IN_SENTINEL}>Type if not listed</option>}
        {optionItems.map((row) => <option key={getItemIdentity(row)} value={getItemIdentity(row)}>{getDisplayName(row)}</option>)}
      </select>
    </div>
  );
}

function PickerGroup({ title, limit, items, values, onChange }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2"><p className="font-bold text-slate-900">{title}</p><span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600">select</span></div>
      <p className="text-xs text-slate-500 mt-1 font-semibold">{limit}</p>
      <div className="mt-3 space-y-2">
        {values.map((value, index) => (
          <ItemPickerSlot
            key={index}
            value={value}
            items={items}
            onChange={(nextValue) => onChange(index, nextValue)}
            selectClassName="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
            inputClassName="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
          />
        ))}
      </div>
    </div>
  );
}

function GrillSection({ cafe, week, rotation, updateGrill }) {
  const grillItems = stationPool("grillSpotlight");
  const grillTitle = cafe === "Doppler" ? "Salt + Char" : cafe === "Day 1" ? "Adelaide's" : "Core Grill Additions";
  const options = cafe === "Doppler" ? stationPool("grillFreshFive") : grillItems.length ? grillItems : stationPool("carveryProtein");
  const complete = stationComplete(rotation, "grill");
  const promoActive = Boolean(rotation.grill?.promoActive);
  return (
    <div className={`mt-6 rounded-3xl border-2 p-5 shadow-md ${complete ? "border-emerald-300 bg-emerald-50/20" : "border-slate-300 bg-slate-50"}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-slate-400">Grill Station</p>
          <h3 className="text-2xl font-bold mt-1">{grillTitle}</h3>
        </div>
        {cafe !== "Doppler" && (
          <label className={`inline-flex items-center gap-2 self-start rounded-full border px-4 py-2 text-sm font-black transition ${promoActive ? "border-emerald-300 bg-emerald-50 text-emerald-900 shadow-sm" : "border-slate-300 bg-white text-slate-700"}`}>
            <input type="checkbox" checked={promoActive} onChange={(event) => updateGrill("promoActive", event.target.checked)} />
            Activate Grill Promo
          </label>
        )}
      </div>
      {cafe === "Doppler" || cafe === "Bingo" ? (
        <div className="mt-4 grid grid-cols-1 gap-4">
          <GrillSelect label={cafe === "Doppler" ? "Grill Fresh Five" : "Location Spotlight"} value={rotation.grill?.regionalSpecial || ""} onChange={(value) => updateGrill("regionalSpecial", value)} items={options} />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          <GrillSelect label="Location Spotlight 1" value={rotation.grill?.regionalSpecial || ""} onChange={(value) => updateGrill("regionalSpecial", value)} items={options} />
          <GrillSelect label="Location Spotlight 2" value={rotation.grill?.locationSpotlight || ""} onChange={(value) => updateGrill("locationSpotlight", value)} items={options} />
        </div>
      )}
      {promoActive && (
        <div className="mt-4 rounded-3xl border-2 border-emerald-200 bg-emerald-50/80 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2">
            <label className="block text-sm font-bold text-slate-900">Promo LTO</label>
            <span className="rounded-full bg-white border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">type promo</span>
          </div>
          <input
            value={rotation.grill?.promoItem || ""}
            onChange={(event) => updateGrill("promoItem", event.target.value)}
            placeholder="Type promo item"
            className="w-full rounded-2xl border-2 border-emerald-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
          />
        </div>
      )}
      <PlannerReferencePlateCost
        week={week}
        items={grillSelectedRows(rotation, { unique: true })}
        promotionActive={promoActive}
        scopeLabel={`${cafe} · ${grillTitle}`}
        calculationProfile={REFERENCE_CALCULATION_PROFILES.grillSideExtremes}
      />
      <StationSelectedList title="Items Description" items={grillSelectedRows(rotation, { unique: true })} complete={complete} />
    </div>
  );
}

function GrillSelect({ label, value, onChange, items }) {
  return (
    <div className="rounded-3xl border-2 border-sky-200 bg-sky-50/80 p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-2"><label className="block text-sm font-bold text-slate-900">{label}</label><span className="rounded-full bg-white border border-sky-200 px-3 py-1 text-xs font-bold text-sky-700">select</span></div>
      <ItemPickerSlot
        value={value}
        items={items}
        onChange={onChange}
        selectClassName="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
        inputClassName="w-full rounded-2xl border-2 border-emerald-200 bg-white px-4 py-3 font-semibold outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
      />
    </div>
  );
}

function SimpleLTOSection({ cafe, week, stationKey, title, slots, values = [], uploaded = [], updateLto, complete, poolOverride = null, slotPoolOverrides = null, optional = false, allowWriteIn = true, requirementNote = "" }) {
  const pool = poolOverride || stationPool(stationKey);
  const selected = ltoSelectedRows({ ltos: { [stationKey]: values }, uploadedLtos: { [stationKey]: uploaded } }, stationKey, { unique: true });
  const referenceMenu = referenceMenuForPlannerItems(pool) || REFERENCE_MENU_BY_STATION[stationKey] || "";
  return (
    <CollapsibleStation title={title} eyebrow="Station Special" complete={complete} optional={optional}>
      {optional && <p className="mb-3 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-500">Optional for submission, included in generated menus when selected.</p>}
      {requirementNote && <p className="mb-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-bold text-sky-900">{requirementNote}</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {slots.map((slot, index) => {
          const slotPool = slotPoolOverrides?.[index] || pool;
          return (
            <div key={slot} className="rounded-3xl border-2 border-sky-200 bg-sky-50/80 p-4 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-2"><label className="block text-sm font-bold text-slate-900">{slot}</label><span className="rounded-full bg-white border border-sky-200 px-3 py-1 text-xs font-bold text-sky-700">choose here</span></div>
              <ItemPickerSlot
                value={values[index] || uploaded[index] || ""}
                items={slotPool}
                onChange={(nextValue) => updateLto(stationKey, index, nextValue)}
                allowWriteIn={allowWriteIn}
                ariaLabel={`${cafe} ${slot}`}
                selectClassName="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                inputClassName="w-full rounded-2xl border-2 border-emerald-200 bg-white px-4 py-3 font-semibold outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
              />
            </div>
          );
        })}
      </div>
      <PlannerReferencePlateCost
        week={week}
        menu={referenceMenu}
        items={selected}
        scopeLabel={`${cafe} · ${title}`}
        calculationProfile={stationKey === "fishMarket" ? REFERENCE_CALCULATION_PROFILES.fishMarketAutomatic : ""}
      />
      <StationSelectedList title="Items Description" items={selected} complete={complete} />
    </CollapsibleStation>
  );
}

function DeliLTOSection({ cafe, week, rotation, updateLto, updateRotation }) {
  const allDeliRows = stationPool("deli");
  const selectedValues = rotation.ltos?.deli || EMPTY_ROTATION.ltos.deli;
  const inferredMenu = selectedValues.map((value) => selectedRowForName(value, allDeliRows)).find(Boolean);
  const selectedMenu = rotation.deliMenu || getMenuName(inferredMenu) || "";
  const menuOptions = [...new Set(allDeliRows.map(getMenuName).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const menuRows = selectedMenu ? allDeliRows.filter((row) => getMenuName(row) === selectedMenu) : [];
  const slots = Array.from({ length: stationSlots(cafe, "deli") }, (_, index) => `Deli LTO ${index + 1}`);
  const title = cafe === "Doppler" ? "Paninoteca Deli" : "Deli LTOs";
  const requirementNote = cafe === "Cricket" ? "Select at least 3 distinct sandwiches to submit. Up to 6 selections are available." : "";
  return (
    <div>
      <div className="mb-3 rounded-3xl border-2 border-sky-200 bg-white p-4 shadow-sm">
        <label className="block text-xs font-black uppercase tracking-[0.12em] text-sky-800">
          Sandwich master menu
          <select
            aria-label={`${cafe} Deli master menu`}
            value={selectedMenu}
            onChange={(event) => updateRotation({
              deliMenu: event.target.value,
              ltos: { ...(rotation.ltos || EMPTY_ROTATION.ltos), deli: Array(stationSlots(cafe, "deli")).fill("") },
            })}
            className="mt-1 block w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 text-sm font-black normal-case tracking-normal text-slate-950"
          >
            <option value="">Select sandwich menu</option>
            {menuOptions.map((menu) => <option key={menu} value={menu}>{menu}</option>)}
          </select>
        </label>
        <p className="mt-2 text-xs font-semibold text-slate-600">Sandwich choices below are limited to the selected Supabase master menu.</p>
      </div>
      <SimpleLTOSection
        cafe={cafe}
        week={week}
        stationKey="deli"
        title={title}
        slots={slots}
        values={selectedValues}
        uploaded={rotation.uploadedLtos?.deli || []}
        updateLto={updateLto}
        complete={stationComplete(rotation, "deli", cafe, week)}
        poolOverride={menuRows}
        allowWriteIn={false}
        requirementNote={requirementNote || "Choose a master menu, then select sandwiches from that menu."}
      />
    </div>
  );
}

function WokSection({ cafe, week, rotation, updateLto }) {
  return (
    <CollapsibleStation title="Wok Station" eyebrow="Station Rotation" complete={stationComplete(rotation, "wok")}>
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        <PickerGroup title="Wok Entrees" limit="up to 3" items={stationPool("wokEntrees")} values={rotation.ltos?.wokEntrees || EMPTY_ROTATION.ltos.wokEntrees} onChange={(index, value) => updateLto("wokEntrees", index, value)} />
        <PickerGroup title="Wok Sides" limit="up to 2" items={stationPool("wokSides")} values={rotation.ltos?.wokSides || EMPTY_ROTATION.ltos.wokSides} onChange={(index, value) => updateLto("wokSides", index, value)} />
        <PickerGroup title="Wok Base" limit="1 base" items={stationPool("wokBase")} values={rotation.ltos?.wokBase || EMPTY_ROTATION.ltos.wokBase} onChange={(index, value) => updateLto("wokBase", index, value)} />
        <PickerGroup title="Wok Sub Recipes" limit="up to 2" items={stationPool("wokSubRecipes")} values={rotation.ltos?.wokSubRecipes || EMPTY_ROTATION.ltos.wokSubRecipes} onChange={(index, value) => updateLto("wokSubRecipes", index, value)} />
      </div>
      <PlannerReferencePlateCost week={week} menu="AMZ: Wok" items={wokSelectedRows(rotation, { unique: true })} scopeLabel={`${cafe} · Wok Station`} />
      <StationSelectedList title="Items Description" items={wokSelectedRows(rotation, { unique: true })} complete={stationComplete(rotation, "wok")} />
    </CollapsibleStation>
  );
}

const SOUP_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const SOUP_PORTIONS = [
  { ounces: 12, retail: 5 },
  { ounces: 16, retail: 6.10 },
];

function soupPortionCost(row, ounces) {
  const sourceCost = numericTrueCost(row);
  if (sourceCost == null) return null;
  return sourceCost * (ounces / 12);
}

function SoupPortionEconomics({ items }) {
  return (
    <div className="mt-5 rounded-lg border border-sky-200 bg-white p-4" data-testid="soup-portion-costing">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-sky-700">Soup Costing</p>
          <h4 className="mt-1 text-xl font-bold text-slate-950">12 oz and 16 oz portions</h4>
          <p className="mt-1 text-sm text-slate-500">True cost scales from the 12 oz Cafe Express Soup recipe. Retail is fixed at $5.00 and $6.10; a missing source cost stays unavailable.</p>
        </div>
        <span className="self-start rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-bold text-sky-800">AMZ: Cafe Express Soup</span>
      </div>
      {!items.length ? (
        <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-sm font-semibold text-slate-500">Select a soup to see portion costs.</p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-2">
          {items.map((row) => (
            <div key={getItemIdentity(row)} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="font-bold text-slate-950">{getDisplayName(row)}</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {SOUP_PORTIONS.map(({ ounces, retail }) => {
                  const cost = soupPortionCost(row, ounces);
                  const foodCost = cost == null ? null : cost / retail;
                  return (
                    <div key={ounces} className="rounded-lg border border-sky-200 bg-white p-3" data-testid={`soup-cost-${ounces}oz`}>
                      <p className="text-xs font-black uppercase tracking-[0.12em] text-sky-700">{ounces} oz</p>
                      <p className="mt-1 text-sm font-bold text-slate-950">Cost {cost == null ? "unavailable" : money(cost)}</p>
                      <p className="mt-1 text-xs font-semibold text-slate-600">Retail {money(retail)} · Food cost {foodCost == null ? "unavailable" : pct(foodCost)}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function SoupSection({ cafe, week, values = [], routing = EMPTY_ROTATION.soupRouting, uploaded = [], updateLto, updateSoupRouting }) {
  const pool = stationPool("soup");
  const selected = ltoSelectedRows({ ltos: { soup: values }, uploadedLtos: { soup: uploaded } }, "soup", { unique: true });
  return (
    <CollapsibleStation title="Soup LTOs" eyebrow="Weekly Soup Schedule" complete={selected.length > 0} optional>
      <p className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-bold text-sky-900">Optional for submission. Choose up to two soups per weekday from AMZ: Cafe Express Soup.</p>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        {SOUP_DAYS.map((day, dayIndex) => (
          <div key={day} className="rounded-lg border-2 border-sky-200 bg-sky-50/80 p-3 shadow-sm" data-testid={`soup-day-${day.toLowerCase()}`}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h4 className="font-bold text-slate-950">{day}</h4>
              <span className="rounded-full border border-sky-200 bg-white px-2 py-1 text-[11px] font-bold text-sky-700">up to 2</span>
            </div>
            <div className="space-y-2">
              {[0, 1].map((dailyIndex) => {
                const slotIndex = dayIndex * 2 + dailyIndex;
                return (
                  <div key={slotIndex} className="block text-xs font-bold text-slate-600">
                    Soup {dailyIndex + 1}
                    <span className="mt-1 block">
                      <ItemPickerSlot
                        value={values[slotIndex] || uploaded[slotIndex] || ""}
                        items={pool}
                        onChange={(nextValue) => updateLto("soup", slotIndex, nextValue)}
                        allowWriteIn={false}
                        ariaLabel={`${day} Soup ${dailyIndex + 1}`}
                        selectClassName="w-full min-w-0 rounded-lg border-2 border-sky-200 bg-white px-2 py-2 text-sm font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                        inputClassName="w-full min-w-0 rounded-lg border-2 border-emerald-200 bg-white px-2 py-2 text-sm font-semibold outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <SoupPortionEconomics items={selected} />
      <StationSelectedList title="Soup Information" items={selected} complete={selected.length > 0} />
    </CollapsibleStation>
  );
}

function MobyPopUpSection({ week, rotation, menuOptions, updateRotation }) {
  const station = normalizeMobyPopUp(rotation.mobyPopUp);
  const promo = normalizeMobyPopUpPromotionOverride(rotation.mobyPopUpPromotionOverride);
  const normalOptions = categorize(mobyPopUpMenuRows(station.menu));
  const promoOptions = categorize(allMobyPopUpRows());
  const updateStation = (patch) => updateRotation({ mobyPopUp: normalizeMobyPopUp({ ...station, ...patch }) });
  const updateStationSlot = (field, index, value) => {
    const values = [...station[field]];
    values[index] = value;
    updateStation({ [field]: values });
  };
  const updatePromo = (patch) => updateRotation({ mobyPopUpPromotionOverride: normalizeMobyPopUpPromotionOverride({ ...promo, ...patch }) });
  const updatePromoSlot = (field, index, value) => {
    const selections = normalizeMobyPopUp(promo.selections);
    selections[field][index] = value;
    updatePromo({ selections });
  };
  const setMenu = (menu) => updateRotation({ mobyPopUp: normalizeMobyPopUp({ menu }) });
  const clearPromo = () => updateRotation({ mobyPopUpPromotionOverride: normalizeMobyPopUpPromotionOverride() });
  const selectedRows = promo.enabled ? mobyPopUpPromotionSelectedRows(rotation, { unique: true }) : mobyPopUpSelectedRows(rotation, { unique: true });
  const slotGroups = [
    ["entrees", "Entrees", "2 slots"],
    ["sides", "Sides", "3 slots"],
    ["subRecipes", "Sub Recipes", "2 slots"],
    ["extensions", "Extensions", "1 slot"]
  ];

  return (
    <CollapsibleStation title="Moby Pop-Up" eyebrow="Dawson · Tuesday–Thursday" complete={stationComplete(rotation, "mobyPopUp", "Dawson", week)}>
      <div className="rounded-3xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">Required station starting September 1</p>
            <h4 className="mt-1 text-xl font-bold text-slate-950">Service runs Tuesday through Thursday only</h4>
            <p className="mt-1 text-sm text-slate-500">Choose a Global or Carvery menu, then build the Moby Pop-Up from its inherent menu items.</p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm font-bold text-purple-900">
            <input type="checkbox" checked={promo.enabled} onChange={(event) => updatePromo({ enabled: event.target.checked })} />
            Promotion Override
          </label>
        </div>
      </div>

      {promo.enabled ? (
        <div className="mt-4 rounded-3xl border border-purple-200 bg-purple-50/80 p-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-purple-700">Moby Pop-Up Promotion Override Active</p>
              <h4 className="mt-1 text-xl font-bold text-purple-950">Replace all normal Moby selections for this saved week</h4>
              <p className="mt-1 text-sm text-purple-900">Select one or more service days. A one-day promo is allowed; normal Moby selections stay hidden while the override is enabled.</p>
            </div>
            <button type="button" onClick={clearPromo} className="rounded-2xl border border-purple-200 bg-white px-4 py-2 text-sm font-bold text-purple-900 hover:bg-purple-100">Clear Override</button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_2fr]">
            <div>
              <label className="mb-2 block text-sm font-semibold text-purple-900">Promotion / Takeover Name</label>
              <input value={promo.name} onChange={(event) => updatePromo({ name: event.target.value })} placeholder="Moby Pop-Up promo" className="w-full rounded-2xl border border-purple-200 bg-white px-4 py-3 font-semibold outline-none focus:border-purple-500" />
            </div>
            <DayToggleGroup title="Promo Days" values={promo.days} onToggle={(day) => updatePromo({ days: updateArrayToggle(promo.days, day) })} tone="purple" options={MOBY_POP_UP_DAYS} />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-5 xl:grid-cols-4">
            {slotGroups.map(([field, title, limit]) => <PickerGroup key={`promo-${field}`} title={`Promo ${title}`} limit={limit} items={promoOptions[field]} values={promo.selections[field]} onChange={(index, value) => updatePromoSlot(field, index, value)} />)}
          </div>
        </div>
      ) : (
        <>
          <div className="mt-5">
            <label className="mb-2 block text-sm font-semibold text-slate-500">Moby Pop-Up Menu</label>
            <select aria-label="Moby Pop-Up Menu" value={station.menu} onChange={(event) => setMenu(event.target.value)} className="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100">
              <option value="">Select Global or Carvery Menu</option>
              {mobyPopUpMenuOptions(menuOptions).map((menu) => <option key={menu} value={menu}>{menu}</option>)}
            </select>
          </div>
          {station.menu && (
            <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-4">
              {slotGroups.map(([field, title, limit]) => <PickerGroup key={field} title={title} limit={limit} items={normalOptions[field]} values={station[field]} onChange={(index, value) => updateStationSlot(field, index, value)} />)}
            </div>
          )}
        </>
      )}
      <PlannerReferencePlateCost week={week} menu={station.menu} items={selectedRows} promotionActive={promo.enabled} scopeLabel="Dawson · Moby Pop-Up" />
      <StationSelectedList title={promo.enabled ? "Promotion Items Description" : "Items Description"} items={selectedRows} complete={stationComplete(rotation, "mobyPopUp", "Dawson", week)} />
    </CollapsibleStation>
  );
}

function CarverySection({ cafe, week, rotation, updateCarvery, updateRotation }) {
  const fields = [
    ["protein1", "Rotating Protein 1", stationPool("carveryProtein")],
    ["protein2", "Rotating Protein 2", stationPool("carveryProtein")],
    ["vegetable1", "Rotating Vegetable 1", stationPool("carveryVegetable")],
    ["vegetable2", "Rotating Vegetable 2", stationPool("carveryVegetable")],
    ["vegetable3", "Rotating Vegetable 3", stationPool("carveryVegetable")],
    ["starch", "Starch", potatoSides().length ? potatoSides() : stationPool("carverySide")],
    ["hotSide1", "Hot Side 1", carveryHotSides()],
    ["coldSide1", "Cold Side 1", carveryColdSides()],
    ["coldSide2", "Cold Side 2", carveryColdSides()]
  ];
  const promo = normalizeCarveryPromotionOverride(rotation.carveryPromotionOverride || EMPTY_ROTATION.carveryPromotionOverride);
  const updatePromo = (patch) => updateRotation({
    carveryPromotionOverride: normalizeCarveryPromotionOverride({ ...promo, ...patch })
  });
  const updatePromoSelection = (field, value) => updatePromo({
    selections: { ...promo.selections, [field]: value }
  });
  const clearPromo = () => updateRotation({
    carveryPromotionOverride: normalizeCarveryPromotionOverride(EMPTY_ROTATION.carveryPromotionOverride)
  });
  const selectedRows = cafe === "Dawson" && promo.enabled
    ? carveryPromotionSelectedRows(rotation, { unique: true })
    : carverySelectedRows(rotation, { unique: true });

  return (
    <CollapsibleStation title="Carvery Rotations" eyebrow="Carvery Station" complete={stationComplete(rotation, "carvery", cafe, week)}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <p className="text-sm text-slate-500">Carvery dropdowns follow MenuWorks notes: charred vegetable options, hot side choices, and cold side choices.</p>
        {cafe === "Dawson" && <div className="grid gap-2">
          <label className="inline-flex cursor-pointer items-center gap-3 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-3 text-sm font-bold text-purple-900">
            <input type="checkbox" checked={promo.enabled} onChange={(event) => updatePromo({ enabled: event.target.checked })} />
            Promotion Override
          </label>
        </div>}
      </div>

      {cafe === "Dawson" && promo.enabled && (
        <div className="mt-4 rounded-3xl border border-purple-200 bg-purple-50/80 p-4">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-purple-700">Carvery Promotion Override Active</p>
              <h4 className="mt-1 text-xl font-bold text-purple-950">Replace Dawson&apos;s normal Carvery rotation for selected promo days</h4>
              <p className="mt-1 text-sm text-purple-900">Any enabled Carvery promo replaces the normal Carvery selections for this entire saved week. Dawson&apos;s other stations are unchanged.</p>
            </div>
            <button type="button" onClick={clearPromo} className="rounded-2xl border border-purple-200 bg-white px-4 py-2 text-sm font-bold text-purple-900 hover:bg-purple-100">Clear Override</button>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_2fr]">
            <div>
              <label className="mb-2 block text-sm font-semibold text-purple-900">Promotion / Takeover Name</label>
              <input value={promo.name} onChange={(event) => updatePromo({ name: event.target.value })} placeholder="Dawson Carvery promo" className="w-full rounded-2xl border border-purple-200 bg-white px-4 py-3 font-semibold outline-none focus:border-purple-500" />
            </div>
            <DayToggleGroup title="Promo Days" values={promo.days} onToggle={(day) => updatePromo({ days: updateArrayToggle(promo.days, day) })} tone="purple" options={WEEKDAY_OPTIONS} />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {fields.map(([field, label, options]) => (
              <div key={`promo-${field}`} className="rounded-3xl border-2 border-purple-200 bg-white p-4 shadow-sm">
                <div className="mb-2 flex items-center justify-between gap-2"><label className="block text-sm font-bold text-purple-950">{label}</label><span className="rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-xs font-bold text-purple-700">promo</span></div>
                <ItemPickerSlot
                  value={promo.selections[field] || ""}
                  items={options}
                  onChange={(nextValue) => updatePromoSelection(field, nextValue)}
                  placeholder="Type if not listed"
                  selectClassName="w-full rounded-2xl border-2 border-purple-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-purple-500 focus:ring-4 focus:ring-purple-100"
                  inputClassName="w-full rounded-2xl border-2 border-purple-200 bg-white px-4 py-3 font-semibold outline-none focus:border-purple-500 focus:ring-4 focus:ring-purple-100"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {!(cafe === "Dawson" && promo.enabled) && (
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {fields.map(([field, label, options]) => (
            <div key={field} className="rounded-3xl border-2 border-sky-200 bg-sky-50/80 p-4 shadow-sm">
              <div className="mb-2 flex items-center justify-between gap-2"><label className="block text-sm font-bold text-slate-900">{label}</label><span className="rounded-full border border-sky-200 bg-white px-3 py-1 text-xs font-bold text-sky-700">choose here</span></div>
              <ItemPickerSlot
                value={rotation.carvery?.[field] || ""}
                items={options}
                onChange={(nextValue) => updateCarvery(field, nextValue)}
                placeholder="Type if not listed"
                selectClassName="w-full rounded-2xl border-2 border-sky-200 bg-white px-4 py-3 font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
                inputClassName="w-full rounded-2xl border-2 border-emerald-200 bg-white px-4 py-3 font-semibold outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
              />
            </div>
          ))}
        </div>
      )}
      <PlannerReferencePlateCost week={week} menu="AMZ: Carvery" items={selectedRows} promotionActive={cafe === "Dawson" && promo.enabled} scopeLabel={`${cafe} · Carvery Station`} />
      <StationSelectedList title={cafe === "Dawson" && promo.enabled ? "Promotion Items Description" : "Items Description"} items={selectedRows} complete={stationComplete(rotation, "carvery", cafe, week)} />
    </CollapsibleStation>
  );
}

function TextSlotGrid({ title, slots, values = [], onChange, calories = [], onCalorieChange = null, placeholder = "Type item name" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <p className="font-bold text-slate-900">{title}</p>
      <div className="mt-3 space-y-2">
        {slots.map((slot, index) => (
          <div key={`${title}-${slot}`} className="grid grid-cols-1 sm:grid-cols-[1fr_8rem] gap-2">
            <input
              value={values[index] || ""}
              onChange={(event) => onChange(index, event.target.value)}
              placeholder={`${slot} - ${placeholder}`}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
            />
            {onCalorieChange && (
              <input
                value={calories[index] || ""}
                onChange={(event) => onCalorieChange(index, event.target.value)}
                placeholder="cal"
                inputMode="numeric"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold outline-none shadow-sm focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SelectSlotGrid({ title, slots, values = [], items, onChange, writeInPlaceholder = "Type if not listed" }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <p className="font-bold text-slate-900">{title}</p>
      <div className="mt-3 space-y-3">
        {slots.map((slot, index) => (
          <div key={`${title}-${slot}`} className="rounded-2xl border border-sky-100 bg-sky-50/60 p-3">
            <label className="block text-xs font-bold text-slate-600 mb-2">{slot}</label>
            <ItemPickerSlot
              value={values[index] || ""}
              items={items}
              onChange={(nextValue) => onChange(index, nextValue)}
              placeholder={writeInPlaceholder}
              selectClassName="w-full rounded-lg border border-sky-200 bg-white px-3 py-2 text-sm font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
              inputClassName="w-full rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-emerald-400 focus:ring-4 focus:ring-emerald-100"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function StreetBeetsSection({ rotation, updateCustomStation }) {
  const custom = cloneCustomStations(rotation.customStations);
  const station = custom.streetBeets;
  const updateValues = (field, index, value) => {
    const next = [...station[field]];
    next[index] = value;
    updateCustomStation("streetBeets", { [field]: next });
  };
  const updateCalories = (field, index, value) => {
    const next = [...station.calories[field]];
    next[index] = value;
    updateCustomStation("streetBeets", { calories: { ...station.calories, [field]: next } });
  };
  const complete = stationComplete(rotation, "streetBeets");
  return (
    <CollapsibleStation title="Street Beets" eyebrow="Grace Write-In Station" complete={complete}>
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        <TextSlotGrid title="Entrees" slots={["Entree 1", "Entree 2"]} values={station.entrees} calories={station.calories.entrees} onChange={(index, value) => updateValues("entrees", index, value)} onCalorieChange={(index, value) => updateCalories("entrees", index, value)} />
        <TextSlotGrid title="Sides" slots={["Side 1", "Side 2", "Side 3"]} values={station.sides} calories={station.calories.sides} onChange={(index, value) => updateValues("sides", index, value)} onCalorieChange={(index, value) => updateCalories("sides", index, value)} />
        <TextSlotGrid title="Sub Recipes" slots={["Sub Recipe 1", "Sub Recipe 2"]} values={station.subRecipes} calories={station.calories.subRecipes} onChange={(index, value) => updateValues("subRecipes", index, value)} onCalorieChange={(index, value) => updateCalories("subRecipes", index, value)} />
        <TextSlotGrid title="Extensions" slots={["Extension 1"]} values={station.extensions} calories={station.calories.extensions} onChange={(index, value) => updateValues("extensions", index, value)} onCalorieChange={(index, value) => updateCalories("extensions", index, value)} />
      </div>
      <StationSelectedList title="Items Description" items={customStationSelectedRows(rotation, "streetBeets", { unique: true })} complete={complete} />
    </CollapsibleStation>
  );
}

function CommissaryEverestSection({ cafe, week, rotation, updateCustomStation }) {
  const custom = cloneCustomStations(rotation.customStations);
  const station = custom.commissaryEverest;
  const updateValues = (field, index, value) => {
    const next = [...station[field]];
    next[index] = value;
    updateCustomStation("commissaryEverest", { [field]: next });
  };
  const complete = stationComplete(rotation, "commissaryEverest");
  return (
    <CollapsibleStation title="Everest Commissary" eyebrow="Blueshift Commissary Station" complete={complete}>
      <div className="mb-5 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <label className="block text-sm font-bold text-slate-900 mb-2">Commissary Menu Name</label>
        <input value={station.menu || ""} onChange={(event) => updateCustomStation("commissaryEverest", { menu: event.target.value })} placeholder="Type menu name" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold outline-none shadow-sm focus:border-sky-500 focus:ring-4 focus:ring-sky-100" />
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        <TextSlotGrid title="Entrees" slots={["Entree 1", "Entree 2"]} values={station.entrees} onChange={(index, value) => updateValues("entrees", index, value)} />
        <TextSlotGrid title="Hot Side" slots={["Optional Hot Side"]} values={station.hotSides} onChange={(index, value) => updateValues("hotSides", index, value)} />
        <TextSlotGrid title="Cold Sides" slots={["Cold Side 1", "Cold Side 2", "Cold Side 3", "Cold Side 4"]} values={station.coldSides} onChange={(index, value) => updateValues("coldSides", index, value)} />
        <TextSlotGrid title="Rice Dish" slots={["Rice Dish"]} values={station.riceDishes} onChange={(index, value) => updateValues("riceDishes", index, value)} />
      </div>
      <PlannerReferencePlateCost week={week} menu={station.menu} items={customStationSelectedRows(rotation, "commissaryEverest", { unique: true })} scopeLabel={`${cafe} · Everest Commissary`} />
      <StationSelectedList title="Items Description" items={customStationSelectedRows(rotation, "commissaryEverest", { unique: true })} complete={complete} />
    </CollapsibleStation>
  );
}

function LotusWpSection({ cafe, week, rotation, updateCustomStation }) {
  const custom = cloneCustomStations(rotation.customStations);
  const station = custom.lotusWp;
  const updateValues = (field, index, value) => {
    const next = [...station[field]];
    next[index] = value;
    updateCustomStation("lotusWp", { [field]: next });
  };
  const complete = stationComplete(rotation, "lotusWp");
  return (
    <CollapsibleStation title="Lotus W&P" eyebrow="Blueshift Asian Global Rotation" complete={complete}>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <SelectSlotGrid title="Entrees" slots={["Entree 1", "Entree 2", "Entree 3", "Entree 4"]} values={station.entrees} items={stationPool("lotusEntrees")} onChange={(index, value) => updateValues("entrees", index, value)} />
        <SelectSlotGrid title="Sides" slots={["Side 1", "Side 2", "Side 3", "Side 4", "Side 5", "Side 6"]} values={station.sides} items={stationPool("lotusSides")} onChange={(index, value) => updateValues("sides", index, value)} />
      </div>
      <PlannerReferencePlateCost week={week} menu="AMZ: Lotus" items={customStationSelectedRows(rotation, "lotusWp", { unique: true })} scopeLabel={`${cafe} · Lotus W&P`} />
      <StationSelectedList title="Items Description" items={customStationSelectedRows(rotation, "lotusWp", { unique: true })} complete={complete} />
    </CollapsibleStation>
  );
}

function StationTakeoverSection({ rotation, updateCustomStation }) {
  const custom = cloneCustomStations(rotation.customStations);
  const station = custom.stationTakeover;
  const updateValues = (field, index, value) => {
    const next = [...station[field]];
    next[index] = value;
    updateCustomStation("stationTakeover", { [field]: next, active: station.active || Boolean(value) });
  };
  const complete = stationComplete(rotation, "stationTakeover");
  return (
    <CollapsibleStation title="Station Takeover" eyebrow="Eclipse Optional Override" complete={complete}>
      <div className="mb-5 rounded-lg border border-purple-200 bg-purple-50/80 p-4 shadow-sm">
        <label className="inline-flex items-center gap-3 text-sm font-bold text-purple-950">
          <input type="checkbox" checked={Boolean(station.active)} onChange={(event) => updateCustomStation("stationTakeover", { active: event.target.checked })} />
          Activate station takeover
        </label>
        {(station.active || station.menu) && (
          <input value={station.menu || ""} onChange={(event) => updateCustomStation("stationTakeover", { menu: event.target.value, active: true })} placeholder="Takeover menu name" className="mt-3 w-full rounded-lg border border-purple-200 bg-white px-3 py-2 text-sm font-semibold outline-none shadow-sm focus:border-purple-500 focus:ring-4 focus:ring-purple-100" />
        )}
      </div>
      {(station.active || station.menu || compactValues([...station.entrees, ...station.sides, ...station.subRecipes, ...station.extensions]).length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
          <TextSlotGrid title="Entrees" slots={["Entree 1", "Entree 2"]} values={station.entrees} onChange={(index, value) => updateValues("entrees", index, value)} />
          <TextSlotGrid title="Sides" slots={["Side 1", "Side 2", "Side 3", "Side 4"]} values={station.sides} onChange={(index, value) => updateValues("sides", index, value)} />
          <TextSlotGrid title="Sub Recipes" slots={["Sub Recipe 1", "Sub Recipe 2", "Sub Recipe 3"]} values={station.subRecipes} onChange={(index, value) => updateValues("subRecipes", index, value)} />
          <TextSlotGrid title="Extensions" slots={["Extension 1", "Extension 2"]} values={station.extensions} onChange={(index, value) => updateValues("extensions", index, value)} />
        </div>
      )}
      <StationSelectedList title="Items Description" items={customStationSelectedRows(rotation, "stationTakeover", { unique: true })} complete={complete} />
    </CollapsibleStation>
  );
}

function SubmitBar({ rotation, cafe, requirements, canSubmit, onSaveDraft, onSubmit }) {
  return (
    <div className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div>
        <p className="text-sm uppercase tracking-[0.18em] text-slate-400">Submission</p>
        <h3 className="text-2xl font-bold mt-1">{rotation.status || "Draft"}</h3>
        <p className="text-sm text-slate-500 mt-1">{rotation.updatedAt ? `Updated ${rotation.updatedAt} by ${rotation.submittedBy || "Chef"}` : "Not saved yet"}</p>
        {rotation.submittedAt && <p className="text-sm text-slate-500 mt-1">Submitted {rotation.submittedAt}</p>}
        {!canSubmit && <p className="text-sm text-amber-700 mt-2">Submit requires each assigned station to meet its selection requirement{requirements.requiresGlobal ? ", including a Global Menu and Global entree" : ""}.</p>}
        {requirements.requiresGlobal && !requirements.globalReady && <p className="text-xs text-amber-700 mt-1">Missing: Global Menu or one Global entree.</p>}
        {requirements.incompleteStations.length > 0 && <p className="text-xs text-amber-700 mt-1">Missing station selection: {requirements.incompleteStations.map((stationKey) => stationRequirementLabel(cafe, stationKey)).join(", ")}.</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={onSaveDraft} className="rounded-2xl bg-white border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Save Draft</button>
        <button onClick={onSubmit} disabled={!canSubmit} className={`rounded-2xl px-5 py-3 text-sm font-semibold ${canSubmit ? "bg-slate-900 text-white hover:bg-slate-700" : "bg-slate-200 text-slate-400 cursor-not-allowed"}`}>Submit Rotation</button>
      </div>
    </div>
  );
}

function LeadershipOverview({ district, week, rows, conflictMenus, onOpenPlanner }) {
  return (
    <div className="rounded-[2rem] bg-white border border-slate-200 p-6 shadow-2xl">
      <div className="flex items-start gap-3"><CalendarDays className="text-slate-400" /><div><p className="text-sm uppercase tracking-[0.2em] text-slate-400">Leadership Overview</p><h2 className="text-2xl font-bold mt-1">District At Large</h2><p className="mt-1 text-sm font-semibold text-slate-500">{district || "Select district"} • {week}</p></div></div>
      <div className="mt-5 space-y-3">{rows.map((row) => <SummaryCard key={row.cafe} row={row} conflict={rowHasMenuConflict(row, conflictMenus)} onOpenPlanner={onOpenPlanner} />)}</div>
    </div>
  );
}

function ExecutiveView({ week, setWeek, rows, conflictMenus, onOpenPlanner }) {
  const locked = rows.filter(isSubmittedRotation).length;
  const declared = rows.filter(hasSubmittedRotationMenu).length;
  const conflicts = rows.filter((row) => rowHasMenuConflict(row, conflictMenus)).length;
  const globalRows = rows.filter(hasSubmittedRotationMenu);
  const globalSummaries = globalRows.map((row) => ({ ...row, summary: foodSummary(submittedSelectedItems(row)) }));
  const pricedGlobalSummaries = globalSummaries.filter((row) => row.summary.fc != null);
  const averageGlobalFc = pricedGlobalSummaries.length
    ? pricedGlobalSummaries.reduce((sum, row) => {
      const range = selectedFoodCostRange(submittedSelectedItems(row));
      const midpoint = range.low != null && range.high != null ? (range.low + range.high) / 2 : row.summary.fc;
      return sum + midpoint;
    }, 0) / pricedGlobalSummaries.length
    : null;

  const districtNames = Object.keys(DISTRICTS);
  const selectedCount = rows.reduce((sum, row) => sum + submittedSelectedItems(row).length, 0);
  const districtSignals = districtNames.map((districtName) => {
    const districtRows = rows.filter((row) => row.district === districtName);
    const districtLocked = districtRows.filter(isSubmittedRotation).length;
    const districtDeclared = districtRows.filter(hasSubmittedRotationMenu).length;
    const districtConflicts = districtRows.filter((row) => rowHasMenuConflict(row, conflictMenus)).length;
    const pricedRows = districtRows
      .map((row) => {
        const range = selectedFoodCostRange(submittedSelectedItems(row));
        const midpoint = range.low != null && range.high != null ? (range.low + range.high) / 2 : null;
        return { row, midpoint };
      })
      .filter((entry) => entry.midpoint != null);
    const averageFc = pricedRows.length ? pricedRows.reduce((sum, entry) => sum + entry.midpoint, 0) / pricedRows.length : null;
    const lockPct = districtRows.length ? Math.round((districtLocked / districtRows.length) * 100) : 0;
    const declarationPct = districtRows.length ? Math.round((districtDeclared / districtRows.length) * 100) : 0;
    const score = Math.max(0, Math.min(100, Math.round((lockPct * 0.45) + (declarationPct * 0.35) + (districtConflicts ? 0 : 15) + (averageFc == null ? 5 : averageFc <= 0.34 ? 5 : -10))));
    return { district: districtName, total: districtRows.length, locked: districtLocked, declared: districtDeclared, conflicts: districtConflicts, averageFc, lockPct, declarationPct, score };
  });

  return (
    <div className="space-y-5">
      <LeadershipStatusBoard rows={rows} />
      <section className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <ControlCard label="Leadership Week View" value={week} setValue={setWeek} options={VISIBLE_ROTATION_WEEKS} />
        <ExecutiveMetric title="Locked In" value={`${locked}/${rows.length}`} sub="submitted rotations" tone={locked === rows.length ? "green" : "amber"} />
        <ExecutiveMetric title="Menu Items" value={selectedCount} sub="selected this week" />
        <ExecutiveMetric title="Declared" value={`${declared}/${rows.length}`} sub="cafés submitted" />
        <ExecutiveMetric title="Duplicate Menus" value={conflicts} sub="within district" tone={conflicts ? "amber" : "green"} />
        <ExecutiveMetric title="Projected Global FC%" value={pct(averageGlobalFc)} sub="based on selected rotation mix" tone={averageGlobalFc != null && averageGlobalFc > 0.34 ? "amber" : "green"} />
      </section>
      <LeadershipPulsePanel signals={districtSignals} rows={rows} conflictMenus={conflictMenus} />

      <section className="rounded-[2rem] bg-white border-2 border-slate-200 p-6 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.18em] text-emerald-500 font-bold">Executive Rotation View</p>
            <h2 className="text-3xl font-bold mt-1">Weekly Rotation Health</h2>
            <p className="text-sm text-slate-500 mt-1">One card per café showing rotation status, food cost signal, duplicate flags, and station completion gaps.</p>
          </div>
        </div>
        <div className="mt-5 space-y-6">
          {districtNames.map((districtName) => {
            const districtRows = rows.filter((row) => row.district === districtName);
            const districtLocked = districtRows.filter(isSubmittedRotation).length;
            const districtSelected = districtRows.reduce((sum, row) => sum + submittedSelectedItems(row).length, 0);
            return (
              <div key={districtName} className="rounded-3xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-bold">{districtName}</h3>
                    <p className="text-xs font-semibold text-slate-500 mt-1">{districtLocked}/{districtRows.length} locked - {districtSelected} selected items</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <p className="rounded-full bg-slate-100 border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">{districtRows.filter(hasSubmittedRotationMenu).length}/{districtRows.length} declared</p>
                    <p className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800">≤30% favorable</p>
                    <p className="rounded-full bg-slate-100 border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">30–34% monitor</p>
                    <p className="rounded-full bg-amber-100 border border-amber-200 px-3 py-2 text-xs font-semibold text-amber-800">&gt;34% watch</p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {districtRows.map((row) => (
                    <SummaryCard key={`${row.district}-${row.cafe}`} row={row} conflict={rowHasMenuConflict(row, conflictMenus)} showDistrict={false} onOpenPlanner={onOpenPlanner} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function LeadershipStatusBoard({ rows }) {
  const locked = rows.filter(isSubmittedRotation).length;
  return (
    <section className="rounded-[2rem] bg-white border-2 border-emerald-200 p-6 shadow-2xl text-slate-950">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-emerald-600 font-bold">Leadership Read</p>
          <h2 className="text-3xl font-bold mt-1">Cafe Lock Board</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-800">{locked} locked</span>
          <span className="rounded-full border border-rose-300 bg-rose-50 px-4 py-2 text-sm font-bold text-rose-800">{rows.length - locked} open</span>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        {rows.map((row) => {
          const isLocked = isSubmittedRotation(row);
          return (
            <span key={`${row.district}-${row.cafe}`} className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold shadow-sm ${isLocked ? "border-emerald-300 bg-emerald-100 text-emerald-900" : "border-rose-300 bg-rose-100 text-rose-900"}`}>
              <span className={`h-2.5 w-2.5 rounded-full ${isLocked ? "bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.18)]" : "bg-rose-500 shadow-[0_0_0_3px_rgba(244,63,94,0.18)]"}`} />
              {row.cafe}
            </span>
          );
        })}
      </div>
    </section>
  );
}

function LeadershipPulsePanel({ signals, rows, conflictMenus }) {
  const openRows = rows.filter((row) => !isSubmittedRotation(row));
  const missingMenuRows = rows.filter((row) => !hasSubmittedRotationMenu(row));
  const duplicateRows = rows.filter((row) => rowHasMenuConflict(row, conflictMenus));
  const highCostRows = rows.filter((row) => {
    const range = selectedFoodCostRange(submittedSelectedItems(row));
    const midpoint = range.low != null && range.high != null ? (range.low + range.high) / 2 : null;
    return midpoint != null && midpoint > 0.34;
  });
  const actionRows = [
    { label: "Open submissions", value: openRows.length, detail: openRows.slice(0, 4).map((row) => row.cafe).join(", ") || "clear", tone: openRows.length ? "amber" : "green" },
    { label: "Missing menus", value: missingMenuRows.length, detail: missingMenuRows.slice(0, 4).map((row) => row.cafe).join(", ") || "clear", tone: missingMenuRows.length ? "amber" : "green" },
    { label: "Duplicate menus", value: duplicateRows.length, detail: duplicateRows.slice(0, 4).map((row) => `${row.district}: ${rotationMenuLabel(row)}`).join(", ") || "clear", tone: duplicateRows.length ? "amber" : "green" },
    { label: "Food cost watch", value: highCostRows.length, detail: highCostRows.slice(0, 4).map((row) => row.cafe).join(", ") || "clear", tone: highCostRows.length ? "amber" : "green" },
  ];

  return (
    <section className="rounded-[2rem] border-2 border-emerald-200 bg-white p-6 shadow-2xl">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-emerald-600 font-bold">Leadership Pulse</p>
          <h2 className="mt-1 text-3xl font-bold">District operating signal</h2>
        </div>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600">submission, cost, and duplicate health</span>
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_420px]">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {signals.map((signal) => {
            const tone = signal.score >= 85 ? "border-emerald-300 bg-emerald-50" : signal.score >= 65 ? "border-sky-200 bg-sky-50" : "border-amber-300 bg-amber-50";
            const bar = signal.score >= 85 ? "bg-emerald-500" : signal.score >= 65 ? "bg-sky-500" : "bg-amber-500";
            return (
              <div key={signal.district} className={`rounded-3xl border-2 p-4 ${tone}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xl font-black text-slate-950">{signal.district}</p>
                    <p className="mt-1 text-xs font-bold text-slate-600">{signal.locked}/{signal.total} locked - {signal.declared}/{signal.total} declared</p>
                  </div>
                  <span className="rounded-full border border-white bg-white/80 px-3 py-1 text-xs font-black text-slate-700">{signal.score}</span>
                </div>
                <div className="mt-4 h-2 overflow-hidden rounded-full bg-white">
                  <div className={`h-full rounded-full ${bar}`} style={{ width: `${signal.score}%` }} />
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold text-slate-600">
                  <span className="rounded-full border border-white bg-white/80 px-3 py-1">{signal.lockPct}% locked</span>
                  <span className="rounded-full border border-white bg-white/80 px-3 py-1">{signal.conflicts} duplicate flags</span>
                  <span className="rounded-full border border-white bg-white/80 px-3 py-1">FC {pct(signal.averageFc)}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">Action Queue</p>
          <div className="mt-3 space-y-3">
            {actionRows.map((row) => (
              <div key={row.label} className={`rounded-2xl border p-3 ${row.tone === "green" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-black">{row.label}</p>
                    <p className="mt-1 text-xs font-semibold opacity-75">{row.detail}</p>
                  </div>
                  <span className="rounded-full border border-white bg-white/80 px-3 py-1 text-xs font-black">{row.value}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function ExecutiveMetric({ title, value, sub, tone = "neutral" }) {
  const toneClass = tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-900" : tone === "green" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-900";
  return (
    <div className={`rounded-3xl border p-5 shadow-xl ${toneClass}`}>
      <p className="text-sm font-semibold opacity-75">{title}</p>
      <p className="text-3xl font-bold mt-2">{value}</p>
      <p className="text-xs opacity-70 mt-2">{sub}</p>
    </div>
  );
}

function SummaryCard({ row, conflict, showDistrict = true, onOpenPlanner = null }) {
  const locked = isSubmittedRotation(row);
  const hasGlobalStation = cafeHasGlobalStation(row.cafe);
  const dawsonOverride = row.__dawsonMobyGlobalOverride;
  const rowItems = locked ? selectedItems(row) : dawsonOverride ? dawsonMobyGlobalSelectedRows(dawsonOverride, { unique: true }) : [];
  const summary = foodSummary(rowItems);
  const fcRange = selectedFoodCostRange(rowItems);
  const fcMidpoint = fcRange.low != null && fcRange.high != null ? (fcRange.low + fcRange.high) / 2 : summary.fc;
  const stationKeys = cafeStationsForWeek(row.cafe, row.week);
  const progressStationKeys = stationKeys.filter((stationKey) => !optionalStationKeys(row.cafe).has(stationKey));
  const completedStations = locked ? progressStationKeys.filter((stationKey) => stationComplete(row, stationKey, row.cafe, row.week)).length : 0;
  const progressPct = progressStationKeys.length ? Math.round((completedStations / progressStationKeys.length) * 100) : 0;
  const menuLabel = (locked || dawsonOverride) && hasGlobalStation ? rotationMenuLabel(row) : "";
  const summaryBlocks = locked || dawsonOverride ? cardSummaryBlockLabels(row, row.cafe, row.week, row.previousRotation || EMPTY_ROTATION) : [];
  const visibleGlobal = dawsonOverride ? normalizeMobyPopUp(dawsonOverride.selections) : row;
  const tone = !locked ? "border-slate-200 bg-white" : !hasGlobalStation ? "border-sky-200 bg-sky-50" : !menuLabel ? "border-slate-200 bg-white" : fcMidpoint == null ? "border-slate-300 bg-slate-50" : fcMidpoint > 0.34 ? "border-amber-300 bg-amber-50" : fcMidpoint <= 0.30 ? "border-emerald-300 bg-emerald-50" : "border-sky-200 bg-sky-50";
  const statusTone = locked ? "bg-emerald-500 text-white border-emerald-500" : "bg-rose-100 text-rose-900 border-rose-200";
  const CardShell = onOpenPlanner ? "button" : "div";

  return (
    <CardShell
      type={onOpenPlanner ? "button" : undefined}
      onClick={onOpenPlanner ? () => onOpenPlanner(row) : undefined}
      aria-label={onOpenPlanner ? `Open ${row.cafe} planner` : undefined}
      className={`w-full rounded-3xl border-2 p-4 text-left shadow-sm ${tone} ${onOpenPlanner ? "cursor-pointer transition hover:-translate-y-0.5 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-sky-100" : ""}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          {showDistrict && row.district && <p className="text-xs uppercase tracking-[0.16em] text-slate-400">{row.district}</p>}
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${locked ? "bg-emerald-500" : menuLabel ? "bg-amber-500" : "bg-rose-500"}`} />
            <p className="font-bold text-slate-900">{row.cafe}</p>
          </div>
          {row.copiedFrom ? <p className="text-xs text-slate-500 mt-1">Copied from {row.copiedFrom}</p> : row.cafe === "Nitro" ? <p className="text-xs text-slate-500 mt-1">Frontier follows Nitro</p> : null}
          {summaryBlocks.length ? (
            <div className="mt-2 space-y-1">
              {summaryBlocks.map((block) => (
                <p key={block.id} className={`rounded-2xl border px-3 py-2 text-sm font-black leading-snug ${block.isPending ? "border-amber-200 bg-amber-50 text-amber-900" : "border-white bg-white/80 text-slate-950"}`}>
                  <span className="text-xs uppercase tracking-[0.12em] text-slate-500">{block.title}</span>
                  <span className="block">{block.menu}</span>
                </p>
              ))}
            </div>
          ) : hasGlobalStation ? (
            <p className="text-base font-black text-slate-950 mt-1 leading-snug">{menuLabel || "No locked menu"}</p>
          ) : locked ? (
            <p className="text-base font-black text-slate-950 mt-1 leading-snug">Selections locked</p>
          ) : (
            <p className="text-base font-black text-slate-950 mt-1 leading-snug">No locked menu</p>
          )}
          {locked && row.updatedAt && <p className="text-xs text-slate-500 mt-1">Updated {row.updatedAt}</p>}
          {locked && row.station && <p className="text-xs text-slate-500 mt-1">{row.station}</p>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={`rounded-full border px-3 py-1 text-xs font-bold ${statusTone}`}>{locked ? "locked" : "open"}</span>
          {locked && <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-xs font-bold text-slate-700">{pctRange(fcRange)}</span>}
          {conflict ? <AlertTriangle className="text-amber-600" size={18} /> : locked ? <CheckCircle2 className="text-emerald-600" size={18} /> : null}
        </div>
      </div>
      <div className="mt-4">
        <div className="flex items-center justify-between text-xs font-bold text-slate-500">
          <span>Station Progress</span>
          <span>{completedStations}/{progressStationKeys.length || 0}</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full border border-slate-200 bg-white">
          <div className={`h-full rounded-full ${progressPct === 100 ? "bg-emerald-500" : "bg-sky-500"}`} style={{ width: `${progressPct}%` }} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
        {hasGlobalStation && menuLabel && <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-slate-600">{(visibleGlobal.entrees || []).filter(Boolean).length} entrees</span>}
        {hasGlobalStation && menuLabel && <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-slate-600">{(visibleGlobal.sides || []).filter(Boolean).length} sides</span>}
        {hasGlobalStation && menuLabel && <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-slate-600">{(visibleGlobal.subRecipes || []).filter(Boolean).length} sub recipes</span>}
        {progressStationKeys.length > 0 && <span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-slate-600">{completedStations}/{progressStationKeys.length} required stations</span>}
        {conflict && <span className="rounded-full bg-amber-100 border border-amber-200 px-3 py-1 text-amber-800">duplicate</span>}
      </div>
    </CardShell>
  );
}

function SummaryBucket({ title, value, details, empty, tone = "neutral" }) {
  const toneClass = tone === "amber" ? "border-amber-200 bg-amber-50 text-amber-900" : tone === "green" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-slate-50 text-slate-900";
  return (
    <div className={`rounded-2xl border p-4 ${toneClass}`}>
      <div className="flex items-start justify-between gap-3"><p className="text-sm font-bold">{title}</p><span className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-xs font-bold">{value}</span></div>
      <div className="mt-3 flex flex-wrap gap-2">{details.length ? details.map((detail) => <span key={detail} className="rounded-full bg-white/80 border border-slate-200 px-3 py-1 text-xs font-semibold">{detail}</span>) : <span className="text-xs opacity-70">{empty}</span>}</div>
    </div>
  );
}

function ResultsView({ rows, resultsDistrict, setResultsDistrict, resultsCafe, setResultsCafe }) {
  const [selectedResultRow, setSelectedResultRow] = useState(null);
  const allCafeOptions = Array.from(new Set(Object.values(DISTRICTS).flat())).sort();
  const submittedRows = rows.filter(isSubmittedRotation);
  const historyRows = submittedRows;
  const pricedRows = historyRows.map((row) => ({ ...row, summary: foodSummary(selectedItems(row)) })).filter((row) => row.summary.fc != null);
  const averageFc = pricedRows.length ? pricedRows.reduce((sum, row) => sum + row.summary.fc, 0) / pricedRows.length : null;
  const costRangeRows = historyRows.map((row) => ({ ...row, trueCostRange: selectedTrueCostRange(selectedItems(row)) })).filter((row) => row.trueCostRange.low != null);
  const mostUsedMenus = Object.entries(historyRows.reduce((acc, row) => { const menu = rotationMenuLabel(row); if (menu) acc[menu] = (acc[menu] || 0) + 1; return acc; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const allSelections = historyRows.flatMap((row) => selectedItems(row));
  const uniqueItems = new Set(allSelections.map((row) => normalizeItemName(getItemIdentity(row))).filter(Boolean));
  const selectedItemCounts = Object.entries(allSelections.reduce((acc, row) => {
    const name = getDisplayName(row) || titleCase(getItemIdentity(row));
    if (name) acc[name] = (acc[name] || 0) + 1;
    return acc;
  }, {})).sort((a, b) => b[1] - a[1]);
  const declaredRows = historyRows.filter(hasRotationMenu);
  const averageSelectedItems = historyRows.length ? allSelections.length / historyRows.length : 0;
  const highFoodCostRows = pricedRows.filter((row) => row.summary.fc > 0.34);
  const widestRange = costRangeRows
    .map((row) => ({ ...row, spread: row.trueCostRange.high - row.trueCostRange.low }))
    .sort((a, b) => b.spread - a.spread)[0];
  const tightRangeCount = costRangeRows.filter((row) => Math.abs(row.trueCostRange.high - row.trueCostRange.low) < 0.005).length;
  const topItems = selectedItemCounts.slice(0, 6).map(([item, count]) => `${item} (${count})`);
  const describedSelections = allSelections.filter((row) => getDescription(row) && !/no description/i.test(getDescription(row))).length;
  const allergenSelections = allSelections.filter((row) => getAllergens(row) && !/no allergens listed/i.test(getAllergens(row))).length;
  const costedSelections = allSelections.filter((row) => row.trueCost != null).length;
  const selectedDetailPct = allSelections.length ? Math.round((describedSelections / allSelections.length) * 100) : 0;
  const selectedAllergenPct = allSelections.length ? Math.round((allergenSelections / allSelections.length) * 100) : 0;
  const selectedCostPct = allSelections.length ? Math.round((costedSelections / allSelections.length) * 100) : 0;
  useEffect(() => {
    if (selectedResultRow && !historyRows.some((row) => resultRowKey(row) === resultRowKey(selectedResultRow))) {
      setSelectedResultRow(null);
    }
  }, [historyRows, selectedResultRow]);

  return (
    <div className="space-y-5">
      <section className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <ControlCard label="District Filter" value={resultsDistrict} setValue={setResultsDistrict} options={["All", ...Object.keys(DISTRICTS)]} />
        <ControlCard label="Café Filter" value={resultsCafe} setValue={setResultsCafe} options={["All", ...allCafeOptions]} />
        <ExecutiveMetric title="History Entries" value={historyRows.length} sub="submitted rotations only" tone="green" />
        <ExecutiveMetric title="Excluded Drafts" value={rows.length - historyRows.length} sub="hidden from history" />
        <ExecutiveMetric title="Menu Variety" value={uniqueItems.size} sub={`${allSelections.length} selections`} tone="green" />
        <ExecutiveMetric title="Projected FC%" value={pct(averageFc)} sub="based on saved rotation mix" tone={averageFc != null && averageFc > 0.34 ? "amber" : "green"} />
      </section>
      <section className="rounded-[2rem] bg-white border border-slate-200 p-6 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.18em] text-slate-400">Results Summary</p>
            <h2 className="text-3xl font-bold mt-1">Rotation History Health</h2>
            <p className="text-sm text-slate-500 mt-1">A quick read of saved declarations across the selected filter.</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          <SummaryBucket title="Rotation Coverage" value={`${declaredRows.length}/${historyRows.length || 0}`} details={[`${historyRows.length} submitted history entries`, "drafts excluded", `${historyRows.length - declaredRows.length} missing menu`]} empty="no submitted rotations yet" tone={historyRows.length && declaredRows.length === historyRows.length ? "green" : "amber"} />
          <SummaryBucket title="Item Variety" value={uniqueItems.size || "-"} details={[`${allSelections.length} total selected items`, `${averageSelectedItems.toFixed(1)} avg items per rotation`, `${costRangeRows.length} rotations with cost data`]} empty="no item selections yet" tone="green" />
          <SummaryBucket title="Food Cost Watch" value={pct(averageFc)} details={[`${highFoodCostRows.length} rotation${highFoodCostRows.length === 1 ? "" : "s"} above 34%`, `${pricedRows.length} priced rotation${pricedRows.length === 1 ? "" : "s"}`, averageFc == null ? "no food cost data yet" : averageFc > 0.34 ? "review mix" : "on track"]} empty="no priced rotations yet" tone={highFoodCostRows.length ? "amber" : "green"} />
          <SummaryBucket title="Most Used Menus" value={mostUsedMenus.length || "-"} details={mostUsedMenus.map(([menu, count]) => `${menu} (${count})`)} empty="no menu history yet" tone="green" />
          <SummaryBucket title="Most Picked Items" value={topItems.length || "-"} details={topItems} empty="no item selections yet" />
          <SummaryBucket title="Selection Range" value={widestRange ? moneyRange(widestRange.trueCostRange) : "-"} details={widestRange ? [`Widest: ${widestRange.cafe} - ${widestRange.week}`, `${tightRangeCount} single-cost rotation${tightRangeCount === 1 ? "" : "s"}`, `${averageSelectedItems.toFixed(1)} avg items per rotation`] : []} empty="no costed selections yet" tone={widestRange?.spread > 3 ? "amber" : "green"} />
          <SummaryBucket title="Data Confidence" value={`${selectedDetailPct}%`} details={[`${selectedDetailPct}% description coverage`, `${selectedAllergenPct}% allergen signal`, `${selectedCostPct}% cost coverage`]} empty="no selected item data yet" tone={selectedDetailPct >= 80 && selectedCostPct >= 80 ? "green" : "amber"} />
        </div>
      </section>
      {selectedResultRow && <ResultsSelectionDetail row={selectedResultRow} onClose={() => setSelectedResultRow(null)} />}
      <section className="overflow-hidden rounded-[2rem] bg-white border border-slate-200 shadow-2xl">
        <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div>
            <p className="text-sm uppercase tracking-[0.18em] text-slate-400">Rolling 6 Month Results</p>
            <h2 className="text-3xl font-bold mt-1">Rotation History</h2>
            <p className="text-sm text-slate-500 mt-1">Shows submitted rotations only. Click a row to open its saved selections.</p>
          </div>
        </div>
        <div className="overflow-auto max-h-[680px]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-100 text-slate-500 border-b border-slate-200">
              <tr className="text-left">
                <th className="px-4 py-3">Week</th>
                <th className="px-4 py-3">District</th>
                <th className="px-4 py-3">Café</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Global Menu</th>
                <th className="px-4 py-3">Food Cost %</th>
                <th className="px-4 py-3">Selected Cost Range</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {historyRows.length === 0 ? (
                <tr><td colSpan="9" className="px-4 py-8 text-center text-slate-500">No submitted rotations match this filter yet.</td></tr>
              ) : historyRows.map((row, index) => {
                const rowItems = selectedItems(row);
                const summary = foodSummary(rowItems);
                const trueCostRange = selectedTrueCostRange(rowItems);
                const foodCostRange = selectedFoodCostRange(rowItems);
                const fcMidpoint = foodCostRange.low != null && foodCostRange.high != null ? (foodCostRange.low + foodCostRange.high) / 2 : summary.fc;
                const fcTone = fcMidpoint == null ? "bg-slate-100 text-slate-600 border-slate-200" : fcMidpoint > 0.34 ? "bg-amber-100 text-amber-800 border-amber-200" : fcMidpoint <= 0.30 ? "bg-emerald-100 text-emerald-800 border-emerald-200" : "bg-white text-slate-700 border-slate-200";
                return (
                  <tr key={`${row.week}-${row.district}-${row.cafe}-${index}`} onClick={() => setSelectedResultRow(row)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setSelectedResultRow(row); }} tabIndex={0} role="button" className={`cursor-pointer align-top transition ${selectedResultRow && resultRowKey(row) === resultRowKey(selectedResultRow) ? "bg-emerald-50" : "hover:bg-slate-50"}`}>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">{row.week}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{row.district}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-semibold">{row.cafe}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><span className={`rounded-full px-3 py-1 text-xs font-bold border ${isSubmittedRotation(row) ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-slate-100 border-slate-200 text-slate-600"}`}>{row.status || "Draft"}</span></td>
                    <td className="px-4 py-3 min-w-[190px] font-semibold">{rotationMenuLabel(row)}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><span className={`rounded-full border px-3 py-1 text-xs font-bold ${fcTone}`}>{pctRange(foodCostRange)}</span></td>
                    <td className="px-4 py-3 whitespace-nowrap font-semibold text-slate-700">{moneyRange(trueCostRange)}</td>
                    <td className="px-4 py-3 min-w-[150px] text-slate-500">{row.updatedAt || "—"}{row.submittedBy ? <p className="text-xs">by {row.submittedBy}</p> : null}</td>
                    <td className="px-4 py-3 min-w-[150px] text-slate-500">{row.submittedAt || "—"}{row.submittedBy && row.submittedAt ? <p className="text-xs">by {row.submittedBy}</p> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function resultRowKey(row = {}) {
  return `${row.week || ""}|${row.district || ""}|${row.cafe || ""}`;
}

function ResultsSelectionDetail({ row, onClose }) {
  const stationRows = getStationSelectionRows(row, row.cafe, row.week).filter((stationRow) => stationRow.items.length);
  const rowItems = stationRows.flatMap((stationRow) => stationRow.items);
  const trueCostRange = selectedTrueCostRange(rowItems);
  const foodCostRange = selectedFoodCostRange(rowItems);
  const summaryBlocks = rotationSummaryBlockLabels(row, row.cafe, row.week, row.previousRotation || EMPTY_ROTATION);
  return (
    <section className="rounded-[2rem] border-2 border-emerald-200 bg-emerald-50/70 p-5 shadow-xl">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.18em] text-emerald-700 font-black">Saved Selection Detail</p>
          <h3 className="mt-1 text-2xl font-black text-slate-950">{row.cafe} - {row.week}</h3>
          <p className="mt-1 text-sm font-semibold text-slate-600">{row.district} / {row.status || "Submitted"}{row.submittedAt ? ` / submitted ${row.submittedAt}` : ""}</p>
        </div>
        <button type="button" onClick={onClose} className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-black text-slate-700 shadow-sm hover:bg-slate-50">
          <X size={16} /> Close
        </button>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-white p-3">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-black">Global Menu</p>
          <p className="mt-1 text-lg font-black text-slate-950">{rotationMenuLabel(row) || "Not listed"}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-3">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-black">Selections</p>
          <p className="mt-1 text-lg font-black text-slate-950">{rowItems.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-3">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-black">Cost Range</p>
          <p className="mt-1 text-lg font-black text-slate-950">{moneyRange(trueCostRange)}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-white p-3">
          <p className="text-xs uppercase tracking-[0.14em] text-slate-400 font-black">Food Cost</p>
          <p className="mt-1 text-lg font-black text-slate-950">{pctRange(foodCostRange)}</p>
        </div>
      </div>
      {summaryBlocks.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {summaryBlocks.map((block) => (
            <span key={block.id} className={`rounded-full border px-3 py-1 text-xs font-black ${block.isClosed ? "border-amber-200 bg-amber-50 text-amber-800" : block.isPending ? "border-slate-200 bg-white text-slate-500" : "border-emerald-200 bg-white text-emerald-800"}`}>
              {block.title}: {block.menu}
            </span>
          ))}
        </div>
      )}
      <div className="mt-5 space-y-4">
        {stationRows.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-500">No saved selections were found for this row.</div>
        ) : stationRows.map((stationRow) => (
          <div key={stationRow.key} className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-slate-400 font-black">Station</p>
                <h4 className="text-xl font-black text-slate-950">{stationRow.label}</h4>
                <p className="text-xs font-semibold text-slate-500">{stationRow.note}</p>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-black text-slate-600">{stationRow.items.length} item{stationRow.items.length === 1 ? "" : "s"}</span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {stationRow.items.map((item, index) => (
                <ResultSelectionItemCard key={`${stationRow.key}-${getItemIdentity(item)}-${index}`} item={item} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ResultSelectionItemCard({ item }) {
  const diet = getDiet(item);
  const allergens = String(getAllergens(item) || "").split(",").map((value) => value.trim()).filter(Boolean);
  const description = getDescription(item) || "Description missing in source data.";
  const allergenDataMissing = isAllergenDataMissing(item);
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-black text-slate-950">{getDisplayName(item)}</p>
          <div className="mt-2"><ItemBuildMeta item={item} /></div>
        </div>
        {diet && <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-black text-emerald-800">{diet}</span>}
      </div>
      <p className="mt-2 text-sm font-semibold text-slate-600">{description}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {allergens.length ? allergens.map((allergen) => (
          <span key={allergen} className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-black text-rose-800">{titleCase(allergen)}</span>
        )) : allergenDataMissing
          ? <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-black text-amber-800">Allergen Data Missing</span>
          : <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-black text-slate-500">No Allergens Listed</span>}
      </div>
    </div>
  );
}
