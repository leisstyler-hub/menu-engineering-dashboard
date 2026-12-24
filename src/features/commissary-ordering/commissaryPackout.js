import {
  COMMISSARY_PACKOUT_PACKET_VERSION,
  COMMISSARY_STATION_ORDER,
  PREP_DELIVERY_KEYS,
  EVEREST_FRIDAY_SERVICE_DELIVERY,
  EVEREST_SAME_DAY_PACKET_DELIVERIES,
  usesEverestSameDayDelivery,
  LEO_SITE_CAFES,
  addDays,
  dailyGlobalOrderLinesForCafe,
  leoFreshFruitLinesForCafe,
  deliOrderLinesForCafe,
  breakfastPrepLinesForCafe,
  buildTabbedPrepBoard,
  isCricketSundayDelivery,
  isTabbedPrepBoardForHub,
  physicalDeliveryForHub,
  formatShortDate,
  globalPrepLinesForCafe,
  cricketFinishedSlawPackoutLines,
  globalWeekOptOutLine,
  dailyGlobalPrepLinesForCafe,
  grillPackoutLinesForCafe,
  roxanneSoupPrepLinesForCafe,
  roxanneFlatbreadPrepLinesForCafe,
  roxanneFreshFiveDeliveryLinesForCafe,
  roxanneSameDayDeliverySlots,
  roxanneDawsonDailySaladLinesForCafe,
  composedSaladOrderLinesForCafe,
  everestComposedSaladPrepLinesForCafe,
  orderLinesForCafe,
  prepDisplayQuantity,
  baltiPilotPrepDisplayQuantity,
  weekLabel,
} from "./commissaryModel.js";
import { DEFAULT_COMMISSARY_METADATA } from "./commissaryMetadata.js";
import { COMMISSARY_HUBS, COMMISSARY_STATIONS, cafeRoutesToPackoutHub, commissaryHubFor } from "./commissaryRouting.js";

import { COMMISSARY_TEST_WEEK_DELIVERIES, isCommissaryTestWeek } from "./commissaryTestWeek.js";
import { usesRoxanneSameDayDelivery } from "./roxanneDailyDelivery.js";
import { roxanneFlatbreadOrderLines } from "./roxanneCricketPrograms.js";
import { roxanneDawsonDeliveryKeysForItem, roxanneDawsonOrderLines } from "./roxanneDawsonProjection.js";

const PACKING_CHECKS = Object.freeze([
  "Labels and date dots",
  "Lidded food containers",
  "Transport cart",
  "Towels and sanitizer",
  "Serving utensils",
  "Thermometer",
]);

const ascii = (value = "") => String(value)
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[–—]/g, "-")
  .replace(/[‘’]/g, "'")
  .replace(/[“”]/g, '"')
  .replace(/[^\x20-\x7E]/g, "");

const quantityText = (value, precision = 2) => Number(value).toLocaleString("en-US", { maximumFractionDigits: precision });

function packoutSourceLines(record, delivery, { receiving = false } = {}) {
  const salad = orderLinesForCafe(record)
    .filter((line) => Number(line[delivery]) > 0)
    .map((line) => ({
      id: `salad|${line.id}`,
      station: "Salad Bar",
      name: line.name,
      mrn: line.mrn,
      orderUnit: line.orderUnit,
      finishedDish: line.name,
      quantity: Number(line[delivery]),
    }));
  return [
    ...salad,
    ...deliOrderLinesForCafe(record).filter((line) => Number(line[delivery]) > 0).map((line) => ({
      id: line.id,
      station: "Deli",
      name: line.name,
      mrn: line.mrn,
      orderUnit: "sandwich",
      finishedDish: line.name,
      quantity: Number(line[delivery]),
    })),
    ...grillPackoutLinesForCafe(record).filter((line) => line.delivery === delivery),
    ...globalPrepLinesForCafe(record).filter((line) => line.delivery === delivery && !line.packoutPrepOnly),
    ...cricketFinishedSlawPackoutLines(record, delivery),
    ...dailyGlobalPrepLinesForCafe(record).filter((line) => line.delivery === delivery),
    ...breakfastPrepLinesForCafe(record).filter((line) => line.delivery === delivery),
    ...roxanneSoupPrepLinesForCafe(record).filter((line) => line.delivery === delivery),
    ...(receiving ? roxanneFlatbreadOrderLines(record).filter((line) => Number(line[delivery]) > 0).map((line) => ({
      ...line, station: "Flatbreads", quantity: Number(line[delivery]),
    })) : roxanneFlatbreadPrepLinesForCafe(record).filter((line) => line.delivery === delivery)),
    ...roxanneFreshFiveDeliveryLinesForCafe(record).filter((line) => Number(line[delivery]) > 0).map((line) => ({ ...line, quantity: Number(line[delivery]), orderUnit: receiving ? line.orderUnit : "each", serviceDayBreakdown: line.serviceDayBreakdown?.[delivery] || [], finishedDish: line.name })),
    ...composedSaladOrderLinesForCafe(record).filter((line) => Number(line[delivery]) > 0).map((line) => ({ ...line, station: "Salad Bar", quantity: Number(line[delivery]), orderUnit: "each", finishedDish: line.name })),
    ...everestComposedSaladPrepLinesForCafe(record).filter((line) => line.delivery === delivery),
    ...(receiving ? [] : roxanneDawsonDailySaladLinesForCafe(record).filter((line) => Number(line[delivery]) > 0)
      .map((line) => ({ ...line, quantity: Number(line[delivery]), finishedDish: line.name }))),
  ];
}

const STATION_KEY_BY_LABEL = Object.freeze({
  "Salad Bar": COMMISSARY_STATIONS.SALAD_BAR,
  Breakfast: COMMISSARY_STATIONS.BREAKFAST,
  Deli: COMMISSARY_STATIONS.DELI,
  Grill: COMMISSARY_STATIONS.GRILL,
  Global: COMMISSARY_STATIONS.GLOBAL,
  "Daily Global": COMMISSARY_STATIONS.DAILY_GLOBAL,
  Soups: COMMISSARY_STATIONS.SOUPS,
  Flatbreads: COMMISSARY_STATIONS.FLATBREADS,
  "Everest Composed Salads": COMMISSARY_STATIONS.EVEREST_COMPOSED_SALADS,
});

export function packoutLineHub(cafe, line, weekStart) {
  if (cafe === "Roxanne Coffee" && /^roxanne-dawson\|composedSalad\|/.test(line.id || "") && usesRoxanneSameDayDelivery(cafe, weekStart)) return "Dawson";
  const station = String(line.id || "").includes("fresh-five") ? COMMISSARY_STATIONS.FRESH_FIVE : STATION_KEY_BY_LABEL[line.station];
  return COMMISSARY_HUBS.find(({ key }) => cafeRoutesToPackoutHub(cafe, station, key, weekStart))?.key;
}

function scopePackoutLines(lines, cafe, selectedCafe, weekStart = "") {
  if (selectedCafe === "Dawson" && usesRoxanneSameDayDelivery("Roxanne Coffee", weekStart)) return lines.filter((line) => line.sourceCafe === "Dawson");
  if (!selectedCafe || selectedCafe === cafe && !COMMISSARY_HUBS.some(({ key }) => key === selectedCafe)) return selectedCafe && selectedCafe !== cafe ? [] : lines;
  const isHub = COMMISSARY_HUBS.some(({ key }) => key === selectedCafe);
  if (!isHub) return selectedCafe === cafe ? lines : [];
  return lines.filter((line) => line.sourceCafe !== "Dawson" && cafeRoutesToPackoutHub(cafe, String(line.id || "").includes("fresh-five") ? COMMISSARY_STATIONS.FRESH_FIVE : STATION_KEY_BY_LABEL[line.station], selectedCafe, weekStart));
}

function rollupPackoutLines(lines = [], delivery, { receiving = false } = {}) {
  const map = new Map();
  lines.forEach((line) => {
    const mrn = String(line.mrn || "").trim();
    const identity = mrn ? `mrn:${mrn}` : `name:${String(line.name || "").trim().toLowerCase()}`;
    const mealIdentity = (line.station === "Daily Global" || receiving) ? `${line.serviceDay || ""}|${line.meal || ""}` : "";
    const baseKey = `${line.station}|${identity}|${String(line.orderUnit || "").trim().toLowerCase()}|${mealIdentity}`;
    const scopedKey = line.pilotNativeQuantity ? `${baseKey}|balti-pilot-native` : baseKey;
    const key = receiving ? `${scopedKey}|${line.sourceCafe || ""}|${line.kind || ""}` : scopedKey;
    const current = map.get(key) || {
      id: line.id,
      station: line.station,
      name: line.name,
      mrn: line.mrn || "",
      orderUnit: line.orderUnit,
      ...((line.cricketFinishedSlaw || (line.station === "Grill" && String(line.mrn) === "5294.29" && line.productionVolumeRounded)) ? { productionVolumeRounded: true } : {}),
      ...(line.pilotNativeQuantity ? { pilotNativeQuantity: true, category: line.category } : {}),
      finishedDishes: new Set(),
      quantity: 0,
      sourceCafe: line.sourceCafe,
      kind: line.kind,
      meal: line.meal || "",
      serviceDay: line.serviceDay || "",
      serviceDayBreakdown: line.serviceDayBreakdown || [],
    };
    current.finishedDishes.add(line.finishedDish || line.name);
    current.quantity = Number((current.quantity + Number(line.quantity || 0)).toFixed(4));
    map.set(key, current);
  });
  return [...map.values()].map((line) => {
    const displayQuantity = line.pilotNativeQuantity ? baltiPilotPrepDisplayQuantity : prepDisplayQuantity;
    const display = displayQuantity({
      ...line,
      finishedDish: [...line.finishedDishes].sort().join("; "),
      total: line.quantity,
      [delivery]: line.quantity,
      cafes: {},
    });
    return {
      id: display.id,
      station: display.station,
      name: display.name,
      mrn: display.mrn,
      orderUnit: display.orderUnit,
      quantity: display[delivery],
      finishedDish: display.finishedDish,
      ...(receiving ? { sourceCafe: line.sourceCafe, kind: line.kind } : {}),
      meal: line.meal,
      serviceDay: line.serviceDay,
      serviceDayBreakdown: line.serviceDayBreakdown,
    };
  }).sort((a, b) => COMMISSARY_STATION_ORDER.indexOf(a.station) - COMMISSARY_STATION_ORDER.indexOf(b.station)
    || a.name.localeCompare(b.name));
}

function addWeekOptOut(pages, notice, fallbackPage, station = notice?.station) {
  if (!notice) return pages;
  const [first, ...rest] = pages;
  const page = first || { ...fallbackPage, weekNotice: true, stations: [] };
  const stations = [...page.stations];
  const index = stations.findIndex((group) => group.station === station);
  if (index >= 0) stations[index] = { ...stations[index], lines: [...stations[index].lines, notice] };
  else stations.push({ station, lines: [notice] });
  if (station !== notice.station) {
    // Receiving PDF groups Global and Daily Global under one heading.
    stations.find((group) => group.station === station).lines = stations.find((group) => group.station === station).lines
      .map((line) => line.weekOptOut ? { ...line, kind: "Week notice" } : line);
    const sortKey = (name) => RECEIVING_SECTIONS.includes(name) ? RECEIVING_SECTIONS.indexOf(name) : RECEIVING_SECTIONS.length;
    stations.sort((a, b) => sortKey(a.station) - sortKey(b.station));
  }
  // Daily Global sorts before Global in a source packet that has both.
  if (station === notice.station) stations.sort((a, b) => COMMISSARY_STATION_ORDER.indexOf(a.station) - COMMISSARY_STATION_ORDER.indexOf(b.station));
  return [{ ...page, stations }, ...rest];
}

export function buildPackoutPacket(records = [], weekStart, metadata = DEFAULT_COMMISSARY_METADATA, options = {}) {
  const selectedCafe = options.selectedCafe || "";
  const cafes = [...new Set(records.map(({ cafe }) => cafe).filter(Boolean))].sort();
  const deliveries = [
    ...metadata.deliveries,
    ...(records.some((record) => packoutSourceLines(record, "tuesday").length) ? [{ key: "tuesday", day: "Tuesday", detail: "Wednesday service" }] : []),
    ...(records.some((record) => packoutSourceLines(record, "thursday").length) ? [{ key: "thursday", day: "Thursday", detail: "Friday service" }] : []),
    ...(records.some((record) => packoutSourceLines(record, EVEREST_FRIDAY_SERVICE_DELIVERY.key).length) ? [EVEREST_FRIDAY_SERVICE_DELIVERY] : []),
  ];
  const pages = cafes.flatMap((cafe) => {
    const record = records.find((candidate) => candidate.cafe === cafe && candidate.weekStart === weekStart);
    if (!record) return [];
    const cafePages = deliveries.flatMap((slot) => {
      const roxanneSlot = usesRoxanneSameDayDelivery(cafe, weekStart) && !metadata.deliveries.some(({ key }) => key === slot.key) ? roxanneSameDayDeliverySlots(weekStart).find(({ key }) => key === slot.key) : null;
      const everestSlot = usesEverestSameDayDelivery(cafe, weekStart) && EVEREST_SAME_DAY_PACKET_DELIVERIES.find(({ key }) => key === slot.key);
      const delivery = physicalDeliveryForHub(roxanneSlot || everestSlot || slot, weekStart, selectedCafe);
      const lines = rollupPackoutLines(scopePackoutLines(packoutSourceLines(record, delivery.key), cafe, selectedCafe, record.weekStart), delivery.key);
      if (!lines.length) return [];
      return [{
        cafe,
        deliveryKey: delivery.key,
        deliveryDay: delivery.day,
        deliveryDate: delivery.date,
        deliveryDetail: delivery.detail,
        stations: COMMISSARY_STATION_ORDER.flatMap((station) => {
          const stationLines = lines.filter((line) => line.station === station);
          return stationLines.length ? [{ station, lines: stationLines }] : [];
        }),
      }];
    });
    const notice = globalWeekOptOutLine(record, COMMISSARY_HUBS.some(({ key }) => key === selectedCafe) ? selectedCafe : undefined);
    const first = physicalDeliveryForHub(deliveries[0], weekStart, selectedCafe || notice?.sourceCafe);
    return addWeekOptOut(cafePages, !selectedCafe || selectedCafe === cafe || COMMISSARY_HUBS.some(({ key }) => key === selectedCafe) ? notice : null, { cafe, deliveryKey: first.key, deliveryDay: first.day, deliveryDate: first.date, deliveryDetail: first.detail });
  });
  return {
    version: COMMISSARY_PACKOUT_PACKET_VERSION,
    weekStart,
    weekLabel: weekLabel(weekStart),
    packingChecks: [...PACKING_CHECKS],
    pages,
  };
}

const RECEIVING_SECTIONS = [
  "Deli items", "Grill mise", "Salad mise", "Global items + mise",
  "Soups", "Flatbreads", "Breakfast", "Carvery",
];

function receivingSection(station) {
  if (station === "Deli") return "Deli items";
  if (station === "Grill") return "Grill mise";
  if (["Salad Bar", "Composed Salads", "Everest Composed Salads"].includes(station)) return "Salad mise";
  if (["Global", "Daily Global"].includes(station)) return "Global items + mise";
  return station;
}

function receivingLines(record, delivery) {
  const leo = LEO_SITE_CAFES.includes(record.cafe) && !isCommissaryTestWeek(record.weekStart);
  const dailyOrders = dailyGlobalOrderLinesForCafe(record).filter((line) => Number(line[delivery]) > 0);
  const everestSameDay = usesEverestSameDayDelivery(record.cafe, record.weekStart);
  const finishedDaily = dailyOrders.filter((line) => leo || line.lineType === "component" || everestSameDay);
  const finishedOrderIds = new Set(finishedDaily.map(({ id }) => id));
  const finishedDailyLines = finishedDaily.map((line) => ({
    ...line, station: "Daily Global", name: (line.finishedDish || line.name) + (everestSameDay && line.proteinType ? " (with recipe sauce)" : ""), kind: "Item",
    serviceDay: line.serviceDayLabel, quantity: Number(line[delivery]),
  }));
  const deliFruit = leoFreshFruitLinesForCafe(record).filter((line) => Number(line[delivery]) > 0).map((line) => ({
    ...line, station: "Deli", quantity: Number(line[delivery]),
  }));
  const dawson = roxanneDawsonOrderLines(record)
    .filter((line) => roxanneDawsonDeliveryKeysForItem(line).includes(delivery) && Number(line[delivery]) > 0)
    .map((line) => ({
      ...line, sourceCafe: "Dawson", quantity: Number(line[delivery]),
      station: line.source === "composedSalad" ? "Salad Bar" : line.source === "global" ? "Global" : "Carvery",
      kind: "Item",
    }));
  // LEO receives the complete plate; its recipe inputs are not extra deliveries.
  // Standalone Everest Hot Toppers are finished orders, not an extra mise line.
  const prep = packoutSourceLines(record, delivery, { receiving: true }).filter((line) =>
    line.station !== "Daily Global" || (!leo && !line.everestFinishedProtein
      && (!finishedOrderIds.has(line.sourceOrderLineId) || (everestSameDay && line.meal))));
  return [...prep, ...finishedDailyLines, ...deliFruit, ...dawson].map((line) => {
    const sourceCafe = line.sourceCafe || packoutLineHub(record.cafe, line, record.weekStart);
    return {
      ...line, sourceCafe,
      kind: line.kind || (["Global", "Daily Global"].includes(line.station) ? "Mise" : ""),
    };
  });
}

function matchingHubPackout(record) {
  const result = new Map();
  for (const hub of [...COMMISSARY_HUBS.map(({ key }) => key), "Dawson"]) {
    if (!isTabbedPrepBoardForHub(record.weekStart, hub)) continue;
    if (hub === "Dawson" && !usesRoxanneSameDayDelivery(record.cafe, record.weekStart)) continue;
    const rows = buildTabbedPrepBoard([record], { hub }).packout.filter((row) =>
      row.cafe === record.cafe && !row.weekOptOut && row.mrn);
    result.set(hub, rows);
  }
  return result;
}

function receivingDisplayLines(rawLines, key, boardByHub, cafe, weekStart) {
  const fallback = [];
  const matched = new Map();
  const normalize = (value) => String(value || "").trim().toLowerCase();
  for (const line of rawLines) {
    // Standard Global can be prepped by Blueshift and shipped by Sonic.
    const boardHub = line.station === "Global" && line.sourceCafe !== "Dawson"
      ? commissaryHubFor(cafe, COMMISSARY_STATIONS.GLOBAL, weekStart) || line.sourceCafe
      : line.sourceCafe;
    const candidates = (boardByHub.get(boardHub) || []).filter((row) =>
      row.station === line.station && normalize(line.mrn) && normalize(row.mrn) === normalize(line.mrn)
      && Number(row[key]) > 0);
    const sameUnit = candidates.filter((row) => normalize(row.nativeMeasurement?.orderUnit || row.nativeOrderUnit || row.orderUnit) === normalize(line.orderUnit));
    const row = sameUnit.length === 1 ? sameUnit[0] : candidates.length === 1 ? candidates[0] : null;
    if (!row) {
      // Some shipments, such as Dawson Pop-Up, have no tabbed Pack Out row.
      // Keep those deliveries and their existing order units.
      fallback.push(line);
      continue;
    }
    const rowKey = JSON.stringify([boardHub, row.id]);
    const previous = matched.get(rowKey);
    if (previous) {
      if (previous.meal !== line.meal) previous.meal = "";
      if (previous.serviceDay !== line.serviceDay) previous.serviceDay = "";
      continue;
    }
    matched.set(rowKey, {
      ...line,
      id: row.id,
      orderUnit: row.orderUnit,
      quantity: row[key],
      finishedDish: row.uses?.join("; ") || line.finishedDish || line.name,
      serviceDayBreakdown: row.serviceDayBreakdown?.[key] || [],
      matchesHubBoard: true,
    });
  }
  return [...rollupPackoutLines(fallback, key, { receiving: true }), ...matched.values()]
    .sort((a, b) => COMMISSARY_STATION_ORDER.indexOf(a.station) - COMMISSARY_STATION_ORDER.indexOf(b.station)
      || a.name.localeCompare(b.name));
}

export function buildReceivingPackoutPacket(record, weekStart, cafe, metadata = DEFAULT_COMMISSARY_METADATA) {
  const packet = {
    version: COMMISSARY_PACKOUT_PACKET_VERSION,
    weekStart, weekLabel: weekLabel(weekStart),
    receivingCafe: cafe, packingChecks: [...PACKING_CHECKS], pages: [],
  };
  if (!cafe || record?.cafe !== cafe || record?.weekStart !== weekStart) return packet;
  const testWeek = isCommissaryTestWeek(weekStart);
  const baseDeliveries = testWeek ? COMMISSARY_TEST_WEEK_DELIVERIES : metadata.deliveries;
  const deliveries = new Map(baseDeliveries.map((delivery) => [delivery.key, delivery]));
  if (!testWeek) {
    for (const [key, day] of [["tuesday", "Tuesday"], ["thursday", "Thursday"]]) {
      if (!deliveries.has(key)) deliveries.set(key, { key, day });
    }
  }
  if (usesRoxanneSameDayDelivery(cafe, weekStart)) deliveries.set("friday-service", roxanneSameDayDeliverySlots(weekStart).find(({ key }) => key === "friday-service"));
  if (usesEverestSameDayDelivery(cafe, weekStart)) {
    EVEREST_SAME_DAY_PACKET_DELIVERIES.forEach((slot) => deliveries.set(slot.key, slot));
  }
  const boardByHub = matchingHubPackout(record);
  packet.pages = [...deliveries.values()].flatMap((slot) => {
    const byDate = new Map();
    for (const line of receivingLines(record, slot.key)) {
      const sunday = isCricketSundayDelivery(weekStart, slot.key, line.sourceCafe);
      const group = byDate.get(sunday) || [];
      group.push(line);
      byDate.set(sunday, group);
    }
    return [...byDate].flatMap(([sunday, rawLines]) => {
      const delivery = physicalDeliveryForHub(slot, weekStart, sunday ? "Cricket" : "");
      const lines = receivingDisplayLines(rawLines, delivery.key, boardByHub, cafe, weekStart);
      if (!lines.length) return [];
      const bySection = new Map();
      for (const line of lines) {
        const section = receivingSection(line.station);
        if (!bySection.has(section)) bySection.set(section, []);
        bySection.get(section).push(line);
      }
      bySection.get("Global items + mise")?.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
      const sectionOrder = [...new Set([...RECEIVING_SECTIONS, ...bySection.keys()])];
      return [{
        cafe, deliveryKey: delivery.key, deliveryDay: delivery.day,
        deliveryDate: testWeek ? addDays(weekStart, delivery.deliveryOffset) : delivery.date,
        deliveryDetail: delivery.detail || (testWeek ? `${delivery.serviceDay} service` : "Receiving checklist"),
        stations: sectionOrder.filter((section) => bySection.has(section)).map((station) => ({
          station, lines: bySection.get(station),
        })),
      }];
    });
  }).sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  const notice = globalWeekOptOutLine(record);
  const first = physicalDeliveryForHub(baseDeliveries[0], weekStart, notice?.sourceCafe);
  packet.pages = addWeekOptOut(packet.pages, notice, {
    cafe, deliveryKey: first.key, deliveryDay: first.day,
    deliveryDate: testWeek ? addDays(weekStart, first.deliveryOffset) : first.date,
    deliveryDetail: first.detail || "Weekly Global notice",
  }, "Global items + mise");
  return packet;
}

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 28;
const ROW_HEIGHT = 28;
const STATION_HEIGHT = 24;
const TABLE_TOP = 590;
const TABLE_BOTTOM = 52;

const pdfText = (value) => `(${ascii(value).replace(/([\\()])/g, "\\$1")})`;
const text = (value, x, y, size = 10, bold = false, color = "0.12 0.18 0.27") => `${color} rg BT /${bold ? "F2" : "F1"} ${size} Tf 1 0 0 1 ${x} ${y} Tm ${pdfText(value)} Tj ET\n`;
const fillRect = (x, y, width, height, color) => `${color} rg ${x} ${y} ${width} ${height} re f\n`;
const strokeRect = (x, y, width, height, color = "0.75 0.82 0.88") => `${color} RG 0.8 w ${x} ${y} ${width} ${height} re S\n`;
const line = (x1, y1, x2, y2, color = "0.75 0.82 0.88") => `${color} RG 0.8 w ${x1} ${y1} m ${x2} ${y2} l S\n`;

function wrap(value, maxChars) {
  const words = ascii(value).split(/\s+/).filter(Boolean);
  const rows = [];
  words.forEach((word) => {
    if (!rows.length || `${rows.at(-1)} ${word}`.length > maxChars) rows.push(word);
    else rows[rows.length - 1] += ` ${word}`;
  });
  return rows.length ? rows : [""];
}

function drawHeader(packet, part, pageNumber, pageCount) {
  let commands = fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, "1 1 1");
  commands += fillRect(0, 700, PAGE_WIDTH, 92, "0.09 0.21 0.36");
  commands += text(packet.receivingCafe ? "RECEIVING PACK OUT" : "COMMISSARY PACK-OUT CHECKLIST", MARGIN, 758, 17, true, "1 1 1");
  commands += text(part.cafe, MARGIN, 730, 25, true, "1 1 1");
  commands += text(part.weekNotice ? "Weekly Global notice" : `${part.deliveryDay} ${formatShortDate(part.deliveryDate)} delivery`, 364, 750, 12, true, "0.73 0.88 0.98");
  commands += text(`Service week ${packet.weekLabel}`, 364, 731, 10, false, "1 1 1");
  commands += text(`${part.weekNotice ? "No shipment on this notice" : part.deliveryDetail}  |  Page ${pageNumber} of ${pageCount}`, 364, 714, 8, false, "0.84 0.88 0.92");
  commands += fillRect(MARGIN, 620, PAGE_WIDTH - (MARGIN * 2), 62, "0.91 0.95 0.98");
  commands += text("PACKING CHECK", MARGIN + 8, 660, 8, true, "0.09 0.21 0.36");
  packet.packingChecks.forEach((label, index) => {
    const column = index % 3;
    const row = Math.floor(index / 3);
    const x = MARGIN + 105 + (column * 148);
    const y = 657 - (row * 24);
    commands += strokeRect(x, y, 9, 9, "0.35 0.61 0.82");
    commands += text(label, x + 14, y + 1, 6.8, index < 3, "0.18 0.25 0.35");
  });
  commands += fillRect(MARGIN, TABLE_TOP, PAGE_WIDTH - (MARGIN * 2), 25, "0.36 0.61 0.82");
  const columns = [MARGIN, MARGIN + 28, MARGIN + 100, MARGIN + 332, MARGIN + 472, PAGE_WIDTH - MARGIN];
  ["", packet.receivingCafe ? "Source / Type" : "Station", "Item / Recipe Number", "Used In", "Qty"].forEach((label, index) => {
    commands += text(label, columns[index] + 5, TABLE_TOP + 8, 8, true, "1 1 1");
  });
  columns.forEach((column) => { commands += line(column, TABLE_BOTTOM, column, TABLE_TOP + 25, "0.78 0.84 0.89"); });
  commands += line(columns.at(-1), TABLE_BOTTOM, columns.at(-1), TABLE_TOP + 25, "0.78 0.84 0.89");
  commands += text("Completed by: ______________________________", MARGIN, 25, 8, false, "0.33 0.40 0.48");
  commands += text("Generated from saved Culinary Platform orders", 360, 25, 7, false, "0.44 0.50 0.58");
  return commands;
}

function paginate(page) {
  const capacity = (TABLE_TOP - TABLE_BOTTOM) / ROW_HEIGHT;
  const chunks = [];
  let current = [];
  let used = 0;
  const stationUnits = STATION_HEIGHT / ROW_HEIGHT;
  const pushChunk = () => {
    if (current.length) chunks.push(current);
    current = [];
    used = 0;
  };
  page.stations.forEach(({ station, lines }) => {
    const minimumStationBlock = stationUnits + Math.min(2, lines.length);
    if (current.length && (capacity - used) < minimumStationBlock) pushChunk();
    current.push({ type: "station", station });
    used += stationUnits;
    lines.forEach((row) => {
      if (used + 1 > capacity) {
        pushChunk();
        current.push({ type: "station", station: `${station} - continued` });
        used += stationUnits;
      }
      current.push({ type: "item", ...row });
      used += 1;
    });
  });
  if (current.length) chunks.push(current);
  return chunks;
}

function drawRows(commands, rows, receiving = false) {
  let y = TABLE_TOP;
  rows.forEach((row, index) => {
    if (row.type === "station") {
      y -= STATION_HEIGHT;
      commands += fillRect(MARGIN, y, PAGE_WIDTH - (MARGIN * 2), STATION_HEIGHT, "0.85 0.92 0.97");
      commands += text(row.station, MARGIN + 8, y + 8, 10, true, "0.09 0.34 0.55");
      commands += line(MARGIN, y, PAGE_WIDTH - MARGIN, y, "0.36 0.61 0.82");
      return;
    }
    y -= ROW_HEIGHT;
    if (row.weekOptOut) {
      commands += fillRect(MARGIN, y, PAGE_WIDTH - (MARGIN * 2), ROW_HEIGHT, "1 0.97 0.86");
      commands += text(row.name, MARGIN + 105, y + 11, 9, true);
      commands += text("No Global items to pack this week.", MARGIN + 337, y + 11, 7);
      return;
    }
    if (row.meal === "lunch") commands += fillRect(MARGIN, y, PAGE_WIDTH - (MARGIN * 2), ROW_HEIGHT, "1 0.97 0.86");
    else if (row.meal === "dinner") commands += fillRect(MARGIN, y, PAGE_WIDTH - (MARGIN * 2), ROW_HEIGHT, "0.88 0.95 1");
    else if (index % 2) commands += fillRect(MARGIN, y, PAGE_WIDTH - (MARGIN * 2), ROW_HEIGHT, "0.97 0.98 0.99");
    commands += strokeRect(MARGIN + 8, y + 9, 10, 10, "0.35 0.45 0.55");
    if (receiving) {
      commands += text(row.sourceCafe || "", MARGIN + 33, y + 17, 7, true);
      commands += text(row.kind || "", MARGIN + 33, y + 7, 7);
    }
    const itemLines = receiving ? wrap(row.name, 41).slice(0, 2) : wrap(`${row.name}${row.mrn ? ` - ${row.mrn}` : ""}`, 40).slice(0, 2);
    const usedIn = wrap(row.finishedDish || row.name, 24).slice(0, 2);
    itemLines.forEach((value, lineIndex) => { commands += text(value, MARGIN + 105, y + (receiving ? 20 - (lineIndex * 8) : 17 - (lineIndex * 10)), 7.5, lineIndex === 0, "0.12 0.18 0.27"); });
    if (receiving && row.mrn) commands += text(`MRN ${row.mrn}`, MARGIN + 105, y + 4, 6.5, false);
    usedIn.forEach((value, lineIndex) => { commands += text(value, MARGIN + 337, y + 17 - (lineIndex * 10), 7, false, "0.27 0.34 0.42"); });
    const serviceDayDetail = (row.serviceDayBreakdown || []).filter(({ quantity }) => Number(quantity) > 0).map(({ label, quantity }) => `${label} ${quantityText(quantity)}`).join(" / ");
    commands += text(`${quantityText(row.quantity, receiving && !row.matchesHubBoard ? 4 : 2)} ${row.orderUnit}`, MARGIN + 477, y + (serviceDayDetail ? 16 : 11), 8, true, "0.03 0.40 0.30");
    if (serviceDayDetail) commands += text(`(${serviceDayDetail})`, MARGIN + 477, y + 5, 5.5, false, "0.27 0.34 0.42");
    commands += line(MARGIN, y, PAGE_WIDTH - MARGIN, y, "0.82 0.86 0.90");
  });
  return commands;
}

function serializePdf(pageStreams) {
  const objects = [];
  const add = (body) => { objects.push(body); return objects.length; };
  const catalogId = add("");
  const pagesId = add("");
  const regularFontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const boldFontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  const pageIds = [];
  pageStreams.forEach((stream) => {
    const contentLength = new TextEncoder().encode(stream).length;
    const contentId = add(`<< /Length ${contentLength} >>\nstream\n${stream}endstream`);
    const pageId = add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${regularFontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  });
  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] >>`;
  let output = "%PDF-1.4\n% Culinary Platform Packout\n";
  const offsets = [0];
  objects.forEach((body, index) => {
    offsets.push(new TextEncoder().encode(output).length);
    output += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = new TextEncoder().encode(output).length;
  output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  output += offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  output += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(output);
}

export function buildPackoutPdfBytes(packet) {
  if (!packet?.pages?.length) throw new Error("No saved commissary quantities are available for this packout packet.");
  const streams = packet.pages.flatMap((page) => {
    const chunks = paginate(page);
    return chunks.map((rows, index) => drawRows(drawHeader(packet, page, index + 1, chunks.length), rows, Boolean(packet.receivingCafe)));
  });
  return serializePdf(streams);
}

export function downloadPdf(bytes, filename) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export const PACKOUT_DELIVERY_KEYS = PREP_DELIVERY_KEYS;

export function buildOrderReceiptPdfBytes({ cafe, weekStart, weekEnd, updatedAt, rows, globalWeekOptOut }) {
  const saved = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles", dateStyle: "long", timeStyle: "medium",
  }).format(new Date(updatedAt));
  const pages = [[]];
  let lastStation = "";
  let y = 648;
  const nextPage = () => { pages.push([]); lastStation = ""; y = 648; };
  for (const row of rows) {
    const nameLines = wrap(`${row.name}${row.mrn ? ` (MRN ${row.mrn})` : ""}`, 49);
    const qtyLines = wrap(`${row.quantity} ${row.unit}`, 19);
    const scheduleLines = wrap(row.schedule, 34);
    const height = Math.max(nameLines.length, qtyLines.length, scheduleLines.length) * 11 + 9;
    if (y - height - (lastStation === row.station ? 0 : 19) < 47) nextPage();
    const commands = pages.at(-1);
    if (lastStation !== row.station) {
      commands.push(fillRect(MARGIN, y - 16, PAGE_WIDTH - 2 * MARGIN, 17, "0.88 0.93 0.98"), text(row.station, MARGIN + 5, y - 11, 9, true));
      y -= 20;
      lastStation = row.station;
    }
    nameLines.forEach((part, i) => commands.push(text(part, MARGIN + 5, y - 10 - i * 11, 9)));
    qtyLines.forEach((part, i) => commands.push(text(part, 303, y - 10 - i * 11, 9, true)));
    scheduleLines.forEach((part, i) => commands.push(text(part, 410, y - 10 - i * 11, 8)));
    y -= height;
    commands.push(line(MARGIN, y + 4, PAGE_WIDTH - MARGIN, y + 4));
  }
  if (!rows.length) pages[0].push(text("No quantities ordered for this service week.", MARGIN + 5, 625, 11, true));
  return serializePdf(pages.map((commands, index) =>
    fillRect(0, 710, PAGE_WIDTH, 82, "0.09 0.21 0.36") +
    text("COMMISSARY ORDER RECEIPT", MARGIN, 759, 16, true, "1 1 1") +
    text(cafe, MARGIN, 728, 22, true, "1 1 1") +
    text(`Service week: ${weekStart} to ${weekEnd}`, MARGIN, 693, 11, true) +
    text(`Saved: ${saved} Pacific  |  ${updatedAt} UTC`, MARGIN, 677, 9) +
    (globalWeekOptOut ? text("Global: Week Opt Out", 433, 693, 9, true) : "") +
    text("ORDERED ITEM", MARGIN + 5, 654, 8, true) +
    text("QUANTITY", 303, 654, 8, true) +
    text("DELIVERY / SERVICE", 410, 654, 8, true) +
    commands.join("") + text("Saved order snapshot, not a packing list", MARGIN, 28, 8) +
    text(`Page ${index + 1} of ${pages.length}`, 502, 28, 8)));
}

export function downloadPackoutPdf(bytes, weekStart, receivingCafe = "") {
  downloadPdf(bytes, receivingCafe
    ? receivingCafe.replace(/[^a-z0-9 -]/gi, "-") + " Receiving Pack Out " + weekStart + ".pdf"
    : "Commissary Packout Packet " + weekStart + ".pdf");
}
