import XLSX from "xlsx-js-style";
import JSZip from "jszip";
import { usesIngredientTransfers, commissaryIngredientRequests, hydrateCommissaryIngredientTransfer } from "./commissaryIngredientTransfer.js";
import { isIngredientTransfer, ingredientTransferCents } from "../transfer-tool/ingredientTransferContract.js";

import { buildS4Workbook, transferExportFileName, splitIngredientTransfer } from "../transfer-tool/transferExport.js";
import { balanceIngredientAllocations, conciseS4Description, prepareTransferForExport } from "../transfer-tool/transferModel.js";
import { COMMISSARY_DEPARTING_UNIT } from "./commissaryCatalog.js";
import { DEFAULT_COMMISSARY_METADATA } from "./commissaryMetadata.js";
import { PREPARED_FOODS_RECIPES } from "./preparedFoodsRecipeCatalog.js";
import { EVEREST_FRIDAY_SERVICE_DELIVERY, FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK, PRODUCTION_SECTION_ORDER, breakfastOrderLinesForCafe, breakfastPrepLinesForCafe, composedSaladOrderLinesForCafe, composedSaladTransferLinesForCafe, dailyGlobalPrepLinesForCafe, dailyGlobalTransferLinesForCafe, deliOrderLinesForCafe, deliTransferLinesForCafe, physicalDeliveryForHub, everestComposedSaladOrderLinesForCafe, formatShortDate, freshFiveOrderLinesForCafe, freshFiveTransferLinesForCafe, globalPrepLinesForCafe, globalTransferLinesForCafe, grillPrepLinesForCafe, grillTransferLinesForCafe, leoFreshFruitLinesForCafe, orderLinesForCafe, prepDisplayQuantity, rolledUpPrepItems, roundedProductionEquivalentQuantity, roxanneFlatbreadPrepLinesForCafe, roxanneSoupPrepLinesForCafe, transferPeriod, weekLabel } from "./commissaryModel.js";
import { COMMISSARY_STATIONS, cafeRoutesToHub } from "./commissaryRouting.js";
import { usesRoxanneSameDayDelivery } from "./roxanneDailyDelivery.js";
import { roxanneSameDayDeliverySlots, roxanneFreshFiveDeliveryLinesForCafe, roxanneDawsonDailySaladLinesForCafe } from "./commissaryModel.js";
import { usesSonicGraceNonProteinTransfer } from "./sonicGraceNonProteinTransfer.js";
import { freshFiveProgramForCafe } from "./freshFiveCatalog.js";
import { roxanneDawsonOrderLines } from "./roxanneDawsonProjection.js";
import { roxanneFlatbreadOrderLines, roxanneSoupOrderLines } from "./roxanneCricketPrograms.js";

const S4_TEMPLATE_URL = "/templates/ExpenseTransfer_Between_PC_Template.xlsx";
const PREPARED_FOODS_GL = "4111011";
const EASTSIDE_DUAL_SOURCE_CAFES = new Set(["Sonic", "Blueshift", "Grace", "Bingo", "Eclipse", "Odyssey", "Gemini", "Everest", "Astra"]);
const EASTSIDE_TRANSFER_SOURCES = Object.freeze([
  Object.freeze({ key: "sonic", sheetName: "SEA112 Sonic", departingUnit: "SEA112 Sonic", departingProfitCenter: "62102" }),
  Object.freeze({ key: "blueshift", sheetName: "SEA106 Blueshift", departingUnit: "SEA106 Blueshift", departingProfitCenter: "56746" }),
]);

function downloadBytes(bytes, fileName, mimeType) {
  const url = URL.createObjectURL(new Blob([bytes], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

const GRILL_UNIT_SUPPLIED_BUN = /\bbun\b/i;
const PREP_LIST_COLORS = {
  navy: "17365D",
  blue: "5B9BD5",
  section: "D9EAF7",
  detail: "EAF2F8",
  detailAlt: "F3F8FC",
  border: "D7E1EA",
  text: "1F2937",
  muted: "4B5563",
  white: "FFFFFF",
};

const border = (color = PREP_LIST_COLORS.border, style = "thin") => ({
  top: { style, color: { rgb: color } },
  right: { style, color: { rgb: color } },
  bottom: { style, color: { rgb: color } },
  left: { style, color: { rgb: color } },
});

function setCellStyle(worksheet, row, column, style, valueFormat) {
  const address = XLSX.utils.encode_cell({ r: row, c: column });
  worksheet[address] ||= { t: "s", v: "" };
  worksheet[address].s = style;
  if (valueFormat) worksheet[address].z = valueFormat;
}

function titleStyle(size = 15) {
  return {
    font: { name: "Arial", sz: size, bold: true, color: { rgb: PREP_LIST_COLORS.white } },
    fill: { patternType: "solid", fgColor: { rgb: PREP_LIST_COLORS.navy } },
    alignment: { wrapText: true, vertical: "center" },
    border: border(PREP_LIST_COLORS.navy),
  };
}

const headerStyle = {
  font: { name: "Arial", sz: 10, bold: true, color: { rgb: PREP_LIST_COLORS.white } },
  fill: { patternType: "solid", fgColor: { rgb: PREP_LIST_COLORS.navy } },
  alignment: { wrapText: true, vertical: "center", horizontal: "center" },
  border: border(PREP_LIST_COLORS.white),
};

function bodyStyle(fill, isGroupStart = false) {
  return {
    font: { name: "Arial", sz: 10, color: { rgb: PREP_LIST_COLORS.text } },
    fill: { patternType: "solid", fgColor: { rgb: fill } },
    alignment: { vertical: "top", wrapText: true },
    border: {
      ...border(),
      ...(isGroupStart ? { top: { style: "medium", color: { rgb: PREP_LIST_COLORS.blue } } } : {}),
    },
  };
}

function buildDeliveryMapWorksheet(records, delivery, weekStart, options = {}) {
  const routed = (record, station) => !options.hub || cafeRoutesToHub(record.cafe, station, options.hub, record.weekStart);
  const prepLine = (line) => ({ cafe: line.cafe, station: line.station, name: line.name, mrn: line.mrn, quantity: line.quantity, unit: line.orderUnit, finishedDish: line.finishedDish, prepVolume: true });
  const rawDeliveryLines = records.flatMap((record) => [
    ...(routed(record, COMMISSARY_STATIONS.SALAD_BAR) ? orderLinesForCafe(record).filter((line) => Number(line[delivery.key]) > 0).map((line) => ({ cafe: record.cafe, station: "Salad Bar", name: line.name, mrn: line.mrn, quantity: line[delivery.key], unit: line.orderUnit, finishedDish: line.name, prepVolume: true })) : []),
    ...(routed(record, COMMISSARY_STATIONS.GRILL) ? grillPrepLinesForCafe(record).filter((line) => line.delivery === delivery.key && !GRILL_UNIT_SUPPLIED_BUN.test(line.name)).map(prepLine) : []),
    ...(routed(record, COMMISSARY_STATIONS.DELI) ? deliOrderLinesForCafe(record).filter((line) => Number(line[delivery.key]) > 0).map((line) => ({ cafe: record.cafe, station: "Deli", name: line.name, mrn: line.mrn, quantity: line[delivery.key], unit: "sandwich", finishedDish: line.name })) : []),
    ...(routed(record, COMMISSARY_STATIONS.GLOBAL) ? globalPrepLinesForCafe(record).filter((line) => line.delivery === delivery.key).map(prepLine) : []),
    ...(routed(record, COMMISSARY_STATIONS.DAILY_GLOBAL) ? dailyGlobalPrepLinesForCafe(record).filter((line) => line.delivery === delivery.key).map(prepLine) : []),
    ...(routed(record, COMMISSARY_STATIONS.BREAKFAST) ? breakfastPrepLinesForCafe(record).filter((line) => line.delivery === delivery.key).map(prepLine) : []),
    ...(routed(record, COMMISSARY_STATIONS.SOUPS) ? roxanneSoupPrepLinesForCafe(record).filter((line) => line.delivery === delivery.key).map(prepLine) : []),
    ...(usesRoxanneSameDayDelivery(record.cafe, weekStart) ? [
      ...(routed(record, COMMISSARY_STATIONS.FRESH_FIVE) ? roxanneFreshFiveDeliveryLinesForCafe(record) : []),
      ...(!options.hub || options.hub === "Dawson" ? roxanneDawsonDailySaladLinesForCafe(record) : []),
    ].filter((line) => Number(line[delivery.key]) > 0).map((line) => ({ cafe: record.cafe, station: line.station, name: line.name, mrn: line.mrn, quantity: line[delivery.key], unit: line.orderUnit, finishedDish: line.name })) : []),
    ...(routed(record, COMMISSARY_STATIONS.FLATBREADS) ? roxanneFlatbreadPrepLinesForCafe(record).filter((line) => line.delivery === delivery.key).map(prepLine) : []),
  ]);
  const consolidatedLines = new Map();
  rawDeliveryLines.forEach((line) => {
    const mrn = String(line.mrn || "").trim();
    const identity = mrn ? `mrn:${mrn}` : `name:${String(line.name || "").trim().toLowerCase()}`;
    const volumeUnit = line.prepVolume ? { cup: 1, quart: 4, gallon: 16 }[String(line.unit || "").trim().toLowerCase()] : null;
    const normalizedUnit = volumeUnit ? "volume-cups" : String(line.unit || "").trim().toLowerCase();
    const key = `${line.cafe}|${line.station}|${identity}|${normalizedUnit}`;
    const current = consolidatedLines.get(key) || { ...line, quantity: 0, finishedDishes: new Set() };
    current.quantity = Number((current.quantity + (Number(line.quantity) * (volumeUnit || 1))).toFixed(4));
    current.unit = volumeUnit ? "cup" : line.unit;
    current.finishedDishes.add(line.finishedDish || line.name);
    consolidatedLines.set(key, current);
  });
  const deliveryLines = [...consolidatedLines.values()].map((line) => {
    const finishedDish = [...line.finishedDishes].sort().join("; ");
    const display = line.prepVolume ? prepDisplayQuantity({ ...line, orderUnit: line.unit, finishedDish, total: line.quantity, [delivery.key]: line.quantity, cafes: {} }) : { ...line, [delivery.key]: line.quantity, orderUnit: line.unit };
    return { ...line, quantity: display[delivery.key], unit: display.orderUnit, finishedDish, finishedDishes: undefined, prepVolume: undefined };
  }).sort((a, b) => a.cafe.localeCompare(b.cafe) || a.station.localeCompare(b.station) || a.name.localeCompare(b.name) || String(a.mrn).localeCompare(String(b.mrn)));
  const rows = [
    [`${delivery.day} ${formatShortDate(delivery.date)} Cafe Delivery Map`, "", "", "", "", "", ""],
    [delivery.detail, "", "", "", "", "", ""],
    ["Cafe", "Station", "Ingredient / item", "MRN", "Quantity", "Order unit", "Finished dish"],
    ...deliveryLines.map((line) => [line.cafe, line.station, line.name, line.mrn, line.quantity, line.unit, line.finishedDish]),
  ];
  const worksheet = XLSX.utils.aoa_to_sheet(rows);
  worksheet["!merges"] = [XLSX.utils.decode_range("A1:G1"), XLSX.utils.decode_range("A2:G2")];
  worksheet["!cols"] = [18, 16, 30, 14, 12, 20, 30].map((wch) => ({ wch }));
  worksheet["!freeze"] = { xSplit: 0, ySplit: 3, topLeftCell: "A4", activePane: "bottomLeft", state: "frozen" };
  worksheet["!autofilter"] = { ref: `A3:H${Math.max(rows.length, 3)}` };
  worksheet["!margins"] = { left: 0.3, right: 0.3, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 };
  worksheet["!rows"] = rows.map((_, row) => ({ hpt: row === 0 ? 26 : row === 1 ? 21 : row === 2 ? 30 : 23 }));

  let previousGroup = null;
  let cafeBand = -1;
  for (let row = 0; row < rows.length; row += 1) {
    const group = row > 2 ? `${rows[row][0]}|${rows[row][1]}` : null;
    const isGroupStart = row > 2 && group !== previousGroup;
    if (isGroupStart) cafeBand += 1;
    const fill = isGroupStart ? PREP_LIST_COLORS.section : cafeBand % 2 === 0 ? PREP_LIST_COLORS.detailAlt : PREP_LIST_COLORS.detail;
    for (let column = 0; column < 7; column += 1) {
      let style;
      if (row === 0) style = titleStyle();
      else if (row === 1) style = {
        font: { name: "Arial", sz: 10, italic: true, color: { rgb: PREP_LIST_COLORS.muted } },
        fill: { patternType: "solid", fgColor: { rgb: PREP_LIST_COLORS.detail } },
        alignment: { vertical: "center" },
        border: border(PREP_LIST_COLORS.section),
      };
      else if (row === 2) style = headerStyle;
      else style = bodyStyle(fill, isGroupStart);
      if (row > 2 && isGroupStart && [0, 1].includes(column)) style = { ...style, font: { ...style.font, bold: true, color: { rgb: PREP_LIST_COLORS.navy } } };
      setCellStyle(worksheet, row, column, style);
    }
    if (row > 2) previousGroup = group;
  }
  return worksheet;
}

function buildPrepListWorksheet(rows, delivery, weekStart) {
  const dayRows = rows.filter((row) => Number(row[delivery.key]) > 0);
  const worksheetRows = [
    [`${delivery.key === EVEREST_FRIDAY_SERVICE_DELIVERY.key ? "Service Friday" : delivery.day} Prep List`, "", "", "", ""],
    [`${delivery.detail} · ${delivery.day} ${formatShortDate(delivery.date)}`, "", "", "", ""],
    ["Ingredient / item", "Total quantity", "Order unit", "Production section", "Finished dish"],
  ];
  const sectionRows = new Set();
  PRODUCTION_SECTION_ORDER.forEach((section) => {
    const items = dayRows.filter((row) => row.productionType === section);
    if (!items.length) return;
    sectionRows.add(worksheetRows.length);
    worksheetRows.push([section, "", "", "", ""]);
    worksheetRows.push(...items.map((row) => [row.name, row[delivery.key], row.orderUnit, row.productionType, row.finishedDish || row.name]));
  });
  const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);
  worksheet["!merges"] = [XLSX.utils.decode_range("A1:E1"), XLSX.utils.decode_range("A2:E2"), ...[...sectionRows].map((row) => ({ s: { r: row, c: 0 }, e: { r: row, c: 4 } }))];
  worksheet["!cols"] = [32, 14, 18, 24, 30].map((wch) => ({ wch }));
  worksheet["!freeze"] = { xSplit: 0, ySplit: 3, topLeftCell: "A4", activePane: "bottomLeft", state: "frozen" };
  worksheet["!autofilter"] = { ref: `A3:E${Math.max(worksheetRows.length, 3)}` };
  worksheet["!margins"] = { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 };
  worksheet["!rows"] = worksheetRows.map((_, row) => ({ hpt: row === 0 ? 28 : row === 1 ? 22 : row === 2 ? 34 : sectionRows.has(row) ? 27 : 25 }));
  let sectionBand = -1;
  for (let row = 0; row < worksheetRows.length; row += 1) {
    const isSection = sectionRows.has(row);
    if (isSection) sectionBand += 1;
    const fill = sectionBand % 2 === 0 ? PREP_LIST_COLORS.detailAlt : PREP_LIST_COLORS.detail;
    for (let column = 0; column < 5; column += 1) {
      let style;
      if (row === 0) style = titleStyle();
      else if (row === 1) style = { font: { name: "Arial", sz: 10, italic: true, color: { rgb: PREP_LIST_COLORS.muted } }, fill: { patternType: "solid", fgColor: { rgb: PREP_LIST_COLORS.detail } }, alignment: { vertical: "center" }, border: border(PREP_LIST_COLORS.section) };
      else if (row === 2) style = headerStyle;
      else if (isSection) style = { font: { name: "Arial", sz: 11, bold: true, color: { rgb: PREP_LIST_COLORS.navy } }, fill: { patternType: "solid", fgColor: { rgb: PREP_LIST_COLORS.section } }, alignment: { vertical: "center" }, border: { ...border(), top: { style: "medium", color: { rgb: PREP_LIST_COLORS.blue } }, bottom: { style: "medium", color: { rgb: PREP_LIST_COLORS.blue } } } };
      else style = bodyStyle(fill);
      setCellStyle(worksheet, row, column, style);
    }
  }
  return worksheet;
}

export function buildCommissaryBomWorkbook(records, weekStart, metadata = DEFAULT_COMMISSARY_METADATA, options = {}) {
  const rows = rolledUpPrepItems(records, { consolidateAcrossStations: true, hub: options.hub });

  const automationRows = [
    ["Portion Plan — Power Automate input area", "", "", "Calculation rows — maintain for Power Automate", "", "", "", ""],
    [`Commissary production · Week ${weekLabel(weekStart)}`, "", "", "", "", "", "", ""],
    ["Finished dish", "Planned portions", "Current status", "Technique key", "Finished dish", "Normalized unit", "Required qty", "Planning quantity"],
    ...rows.map((row) => [
      row.finishedDish || row.name,
      row.total,
      "Locked order",
      `${row.productionType}|${row.id}`,
      row.name,
      row.orderUnit,
      row.total,
      row.total,
    ]),
  ];
  const automationWorksheet = XLSX.utils.aoa_to_sheet(automationRows);
  automationWorksheet["!merges"] = [XLSX.utils.decode_range("A1:C1"), XLSX.utils.decode_range("D1:H1"), XLSX.utils.decode_range("A2:H2")];
  automationWorksheet["!cols"] = [28, 16, 18, 30, 28, 18, 14, 18].map((wch) => ({ wch }));
  automationWorksheet["!freeze"] = { xSplit: 0, ySplit: 3, topLeftCell: "A4", activePane: "bottomLeft", state: "frozen" };
  automationWorksheet["!autofilter"] = { ref: `A3:H${Math.max(automationRows.length, 3)}` };
  automationWorksheet["!margins"] = { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 };
  automationWorksheet["!rows"] = automationRows.map((_, row) => ({ hpt: row === 0 ? 28 : row === 1 ? 22 : row === 2 ? 34 : 25 }));

  let previousAutomationCategory = null;
  let automationBand = -1;
  for (let row = 0; row < automationRows.length; row += 1) {
    const category = row > 2 ? String(automationRows[row][3]).split("|")[0] : null;
    const isGroupStart = row > 2 && category !== previousAutomationCategory;
    if (isGroupStart) automationBand += 1;
    const fill = isGroupStart ? PREP_LIST_COLORS.section : automationBand % 2 === 0 ? PREP_LIST_COLORS.detailAlt : PREP_LIST_COLORS.detail;
    for (let column = 0; column < 8; column += 1) {
      let style;
      if (row === 0) style = titleStyle();
      else if (row === 1) style = {
        font: { name: "Arial", sz: 10, italic: true, color: { rgb: PREP_LIST_COLORS.muted } },
        fill: { patternType: "solid", fgColor: { rgb: PREP_LIST_COLORS.detail } },
        alignment: { vertical: "center" },
        border: border(PREP_LIST_COLORS.section),
      };
      else if (row === 2) style = headerStyle;
      else style = bodyStyle(fill, isGroupStart);
      if (row > 2 && isGroupStart && [0, 3].includes(column)) style = { ...style, font: { ...style.font, bold: true, color: { rgb: PREP_LIST_COLORS.navy } } };
      setCellStyle(automationWorksheet, row, column, style);
    }
    if (row > 2) previousAutomationCategory = category;
  }

  const workbook = XLSX.utils.book_new();
  const prepDeliveries = [
    ...metadata.deliveries,
    ...(rows.some((row) => Number(row.tuesday) > 0) ? [{ key: "tuesday", day: "Tuesday", detail: "Wednesday service" }] : []),
    ...(rows.some((row) => Number(row.thursday) > 0) ? [{ key: "thursday", day: "Thursday", detail: "Friday service" }] : []),
    ...(rows.some((row) => Number(row[EVEREST_FRIDAY_SERVICE_DELIVERY.key]) > 0) ? [EVEREST_FRIDAY_SERVICE_DELIVERY] : []),
  ];
  const dailySlots = usesRoxanneSameDayDelivery("Roxanne Coffee", weekStart) && ["Cricket", "Dawson"].includes(options.hub)
    ? roxanneSameDayDeliverySlots(weekStart) : [];
  const slots = dailySlots.length
    ? [...prepDeliveries.filter(({ key }) => options.hub === "Cricket" && key === "friday"), ...dailySlots.map((slot) => {
      const legacy = metadata.deliveries.find(({ key }) => key === slot.key);
      return options.hub === "Cricket" && legacy ? { ...slot, detail: slot.detail + " / " + legacy.detail } : slot;
    })]
    : prepDeliveries;
  const scheduledDeliveries = slots.map((delivery) => physicalDeliveryForHub(delivery, weekStart, options.hub));
  scheduledDeliveries.forEach((delivery) => XLSX.utils.book_append_sheet(workbook, buildPrepListWorksheet(rows, delivery, weekStart), `${delivery.key === EVEREST_FRIDAY_SERVICE_DELIVERY.key ? "Service Friday" : delivery.day} Prep List`));
  scheduledDeliveries.forEach((delivery) => XLSX.utils.book_append_sheet(workbook, buildDeliveryMapWorksheet(records, delivery, weekStart, options), `${delivery.key === EVEREST_FRIDAY_SERVICE_DELIVERY.key ? "Service Friday" : delivery.day} Delivery Map`));
  XLSX.utils.book_append_sheet(workbook, automationWorksheet, "Power Automate");
  workbook.Workbook ||= {};
  workbook.Workbook.Sheets = workbook.SheetNames.map((name) => ({ name, Hidden: name === "Power Automate" ? 1 : 0 }));
  return workbook;
}

export function exportCommissaryBom(records, weekStart, metadata = DEFAULT_COMMISSARY_METADATA, options = {}) {
  const bytes = XLSX.write(buildCommissaryBomWorkbook(records, weekStart, metadata, options), { type: "array", bookType: "xlsx", cellStyles: true });
  downloadBytes(bytes, `${options.hub ? `${options.hub} ` : ""}Commissary Prep List ${weekStart}.xlsx`, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

const REVIEW_COST_STATUS = /(?:unknown|needs review|unpriced|unreliable|missing)/i;

function componentPricingReview(line = {}) {
  const needsReview = !(Number(line.itemWasteCost) > 0) || REVIEW_COST_STATUS.test(String(line.costStatus || ""));
  const provenance = [line.priceSourceRecipeName, line.priceSourceRecipeMrn ? `MRN ${line.priceSourceRecipeMrn}` : "", line.priceSourceSheet && line.priceSourceRow ? `${line.priceSourceSheet} row ${line.priceSourceRow}` : ""].filter(Boolean).join(", ");
  const componentBasis = (line.costComponents || []).map(({ mrn, name, costPerPortion }) => `${name || mrn}${mrn ? ` (MRN ${mrn})` : ""}: $${Number(costPerPortion || 0).toFixed(4)}`).join("; ");
  const reasons = needsReview ? [line.costReview, !line.costReview ? "Component price is unavailable or requires review." : "", line.costBasis, componentBasis ? `Retained cost basis: ${componentBasis}.` : "", provenance ? `Price source: ${provenance}.` : ""].filter(Boolean) : [];
  return {
    costStatus: line.costStatus || (needsReview ? "Unknown / Needs review" : "Source backed"),
    requiresVerification: needsReview,
    verificationReasons: reasons,
  };
}

function componentAllocation(line = {}, ingredientName = line.name) {
  return {
    ingredientName,
    ingredientMrn: line.mrn,
    glCode: line.glCode || PREPARED_FOODS_GL,
    allocationPerPortion: Number(line.itemWasteCost) > 0 ? Number(line.itemWasteCost) : 0,
    ...componentPricingReview(line),
  };
}

// Keep the finished Deli item intact until the S4 export scales and
// reconciles its allocations to cents. Other cafes still transfer by component.
function cricketDeliTransferItems(record) {
  return deliOrderLinesForCafe(record).map((line) => {
    const ingredients = (PREPARED_FOODS_RECIPES[line.mrn]?.components || [])
      .filter((component) => Number(component.quantity) > 0)
      .map((component) => ({
        ...componentAllocation({ ...component, itemWasteCost: component.costPerPortion }),
        allocationPerPortion: Number(component.costPerPortion) > 0 ? Number(component.costPerPortion) : 0,
        quantity: component.quantity,
        recipeYield: 1,
        residualAttributionEligible: true,
      }));
    const balanced = balanceIngredientAllocations({
      components: ingredients.filter(({ allocationPerPortion }) => allocationPerPortion > 0),
      unpricedComponents: ingredients.filter(({ allocationPerPortion }) => !(allocationPerPortion > 0)),
      itemWasteCost: line.orderUnitCost,
    });
    return {
      sourceGroup: "sonic",
      catalogId: line.id,
      menu: line.menu,
      item: line.name,
      mrn: line.mrn,
      quantity: line.total,
      itemWasteCost: line.orderUnitCost,
      ingredientAllocations: [...balanced.ingredientAllocations, ...balanced.unpricedComponents].map((allocation) => ({
        ...allocation,
        description: conciseS4Description(allocation.ingredientName, line.name, line.mrn),
      })),
    };
  });
}

export function buildCommissaryTransfer(record, metadata = DEFAULT_COMMISSARY_METADATA, { legacy = false } = {}) {
  const receiver = metadata.receivingCafes.find(({ name }) => name === record.cafe);
  const period = transferPeriod(record.weekStart);
  const usesFinishedItemTransfers = String(record.weekStart || "") >= FINISHED_ITEM_TRANSFER_EFFECTIVE_WEEK;
  return {
    title: `Commissary Order ${record.cafe} ${period.start} to ${period.end}`,
    departingUnit: COMMISSARY_DEPARTING_UNIT.name,
    departingProfitCenter: COMMISSARY_DEPARTING_UNIT.profitCenter,
    receivingUnit: record.cafe,
    receivingProfitCenter: receiver?.profitCenter || "",
    transferDate: period.end,
    eventId: "",
    s4ExportVersion: 1,
    items: !legacy && usesIngredientTransfers(record) ? commissaryIngredientRequests(record) : [
      ...orderLinesForCafe(record).map((line) => {
        const transferQuantity = roundedProductionEquivalentQuantity(line, null, "Salad Bar", record.weekStart);
        return {
          sourceGroup: "sonic",
          catalogId: line.id,
          menu: "Commissary Salad Bar",
          item: `${line.name} (${transferQuantity} ${line.orderUnit}${transferQuantity === 1 ? "" : "s"})`,
          mrn: line.mrn,
          quantity: transferQuantity,
          itemWasteCost: line.orderUnitCost,
          ingredientAllocations: [{
            ingredientName: line.transferGlCategory || "Prepared Foods",
            ingredientMrn: line.mrn,
            glCode: line.transferGlCode || PREPARED_FOODS_GL,
            allocationPerPortion: line.orderUnitCost,
          }],
        };
      }),
      ...grillTransferLinesForCafe(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} for ${line.finishedDish}`,
        mrn: line.mrn,
        quantity: line.quantity,
        itemWasteCost: line.itemWasteCost,
        ...componentPricingReview(line),
        description: conciseS4Description(line.name, line.finishedDish, line.finishedMrn),
        ingredientAllocations: [componentAllocation(line)],
      })),
      ...(record.cafe === "Cricket" && !usesFinishedItemTransfers ? cricketDeliTransferItems(record) : deliTransferLinesForCafe(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} (${line.quantity} ${line.orderUnit}) for ${line.finishedDish}`,
        mrn: line.mrn,
        quantity: line.quantity,
        itemWasteCost: line.itemWasteCost,
        ...componentPricingReview(line),
        description: conciseS4Description(line.name, line.finishedDish, line.finishedMrn),
        ingredientAllocations: [componentAllocation(line)],
      }))),
      ...leoFreshFruitLinesForCafe(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} (${line.total} each)`,
        mrn: line.mrn,
        quantity: line.total,
        itemWasteCost: line.orderUnitCost,
        ingredientAllocations: [{
          ingredientName: line.name,
          ingredientMrn: line.mrn,
          glCode: usesFinishedItemTransfers ? PREPARED_FOODS_GL : line.glCode,
          allocationPerPortion: line.orderUnitCost,
        }],
      })),
      ...globalTransferLinesForCafe(record).map((line) => ({
        sourceGroup: "blueshift",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} for ${line.finishedDish}`,
        mrn: line.mrn,
        quantity: line.quantity,
        itemWasteCost: line.itemWasteCost,
        ...componentPricingReview(line),
        description: conciseS4Description(line.name, line.finishedDish, line.finishedMrn),
        ingredientAllocations: [componentAllocation(line)],
      })),
      ...dailyGlobalTransferLinesForCafe(record).map((line) => ({
        sourceGroup: "blueshift",
        catalogId: line.id,
        menu: line.menu,
        item: usesSonicGraceNonProteinTransfer(record.cafe, record.weekStart)
          ? `${line.name} (${line.quantity} ${line.orderUnit || "portion"})`
          : `${line.name} (${line.quantity} plate${line.quantity === 1 ? "" : "s"})`,
        mrn: line.mrn,
        quantity: line.quantity,
        itemWasteCost: line.itemWasteCost,
        ...componentPricingReview(line),
        ingredientAllocations: [componentAllocation(line)],
      })),
      ...breakfastOrderLinesForCafe(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} (${line.total} item${line.total === 1 ? "" : "s"})`,
        mrn: line.mrn,
        quantity: line.total,
        itemWasteCost: line.orderUnitCost,
        ingredientAllocations: [{
          ingredientName: "Prepared Foods",
          ingredientMrn: line.mrn,
          glCode: PREPARED_FOODS_GL,
          allocationPerPortion: line.orderUnitCost,
        }],
      })),
      ...roxanneSoupOrderLines(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} (${line.total} × 6 qt bain)`,
        mrn: line.mrn,
        quantity: line.total,
        itemWasteCost: line.orderUnitCost,
        description: conciseS4Description(line.name, `${line.serviceDayLabel} soup`, line.mrn),
        ingredientAllocations: [{ ingredientName: "Prepared Foods", ingredientMrn: line.mrn, glCode: PREPARED_FOODS_GL, allocationPerPortion: line.orderUnitCost }],
      })),
      ...roxanneFlatbreadOrderLines(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} (${line.total} each)`,
        mrn: line.mrn,
        quantity: line.total,
        itemWasteCost: line.orderUnitCost,
        description: conciseS4Description(line.name, "Roxanne Flatbread", line.mrn),
        ingredientAllocations: [{ ingredientName: "Prepared Foods", ingredientMrn: line.mrn, glCode: PREPARED_FOODS_GL, allocationPerPortion: line.orderUnitCost }],
      })),
      ...freshFiveTransferLinesForCafe(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} (${line.quantity} ${line.orderUnit}) for ${line.finishedDish}`,
        mrn: line.mrn,
        quantity: line.quantity,
        itemWasteCost: line.itemWasteCost,
        ...componentPricingReview(line),
        description: conciseS4Description(line.name, line.finishedDish, line.finishedMrn),
        ingredientAllocations: [componentAllocation(line)],
      })),
      ...composedSaladTransferLinesForCafe(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} (${line.quantity} ${line.orderUnit}) for ${line.finishedDish}`,
        mrn: line.mrn,
        quantity: line.quantity,
        itemWasteCost: line.itemWasteCost,
        ...componentPricingReview(line),
        description: conciseS4Description(line.name, line.finishedDish, line.finishedMrn),
        ingredientAllocations: [componentAllocation(line)],
      })),
      ...everestComposedSaladOrderLinesForCafe(record).map((line) => ({
        sourceGroup: "sonic",
        catalogId: line.id,
        menu: line.menu,
        item: `${line.name} (${line.total} finished salad${line.total === 1 ? "" : "s"})`,
        mrn: line.mrn,
        quantity: line.total,
        itemWasteCost: line.orderUnitCost,
        description: conciseS4Description(line.name, `${line.dayLabel} Everest salad`, line.mrn),
        ingredientAllocations: [{ ingredientName: "Prepared Foods", ingredientMrn: line.mrn, glCode: PREPARED_FOODS_GL, allocationPerPortion: line.orderUnitCost }],
      })),
    ],
  };
}

export function buildEastsideSourceTransfers(record, metadata = DEFAULT_COMMISSARY_METADATA, combined = null) {
  const existingDualSource = EASTSIDE_DUAL_SOURCE_CAFES.has(record.cafe);
  if (!existingDualSource && freshFiveProgramForCafe(record.cafe, record.weekStart)?.prepHub !== "Sonic") return [];
  combined ||= buildCommissaryTransfer(record, metadata);
  if (!existingDualSource) {
    const freshFiveItems = combined.items.filter(({ menu }) => menu === "AMZ: Fresh Five");
    if (!freshFiveItems.length) return [];
    // Keep the pre-existing accounting source for everything except the new Sonic program.
    const legacyItems = combined.items.filter(({ menu }) => menu !== "AMZ: Fresh Five");
    const sonic = EASTSIDE_TRANSFER_SOURCES[0];
    return [
      ...(legacyItems.length ? [{ sheetName: COMMISSARY_DEPARTING_UNIT.siteLabel, transfer: { ...combined, items: legacyItems } }] : []),
      { sheetName: sonic.sheetName, transfer: { ...combined, departingUnit: sonic.departingUnit, departingProfitCenter: sonic.departingProfitCenter, items: freshFiveItems } },
    ];
  }
  return EASTSIDE_TRANSFER_SOURCES.map((source) => ({
    sheetName: source.sheetName,
    transfer: {
      ...combined,
      title: `${source.sheetName} · ${combined.title}`,
      departingUnit: source.departingUnit,
      departingProfitCenter: source.departingProfitCenter,
      items: combined.items.filter(({ sourceGroup }) => sourceGroup === source.key),
    },
  }));
}

export function commissaryTransferValue(transfer = {}) {
  if ((transfer.items || []).some(item => isIngredientTransfer(item) && item.allocationStatus === "loading")) return null;
  return Number(((transfer.items || []).reduce((sum, item) => sum + (isIngredientTransfer(item) ? item.ingredientAllocations.reduce((n, row) => n + ingredientTransferCents(row, item.quantity), 0) : Math.round(Number(item.quantity || 0) * Number(item.itemWasteCost || 0) * 100)), 0) / 100).toFixed(2));
}

export function buildRoxanneDawsonTransfer(record, metadata = DEFAULT_COMMISSARY_METADATA, { legacy = false } = {}) {
  const receiver = metadata.receivingCafes.find(({ name }) => name === record.cafe);
  const period = transferPeriod(record.weekStart);
  return {
    title: `Dawson Pop-Up Order ${record.cafe} ${period.start} to ${period.end}`,
    departingUnit: "SEA27 - Dawson Cafe",
    departingProfitCenter: "28675",
    receivingUnit: record.cafe,
    receivingProfitCenter: receiver?.profitCenter || "",
    transferDate: period.end,
    eventId: "",
    s4ExportVersion: 1,
    items: !legacy && usesIngredientTransfers(record) ? commissaryIngredientRequests(record, { dawson: true }) : roxanneDawsonOrderLines(record).map((line) => ({
      catalogId: line.id,
      menu: line.menu || (line.source === "composedSalad" ? "Dawson Composed Salad" : "Dawson Pop-Up"),
      item: `${line.name} (${line.total} item${line.total === 1 ? "" : "s"})`,
      mrn: line.mrn,
      quantity: line.total,
      itemWasteCost: line.orderUnitCost,
      ingredientAllocations: [{
        ingredientName: "Prepared Foods",
        ingredientMrn: line.mrn,
        glCode: PREPARED_FOODS_GL,
        allocationPerPortion: line.orderUnitCost,
      }],
    })),
  };
}

async function buildSourceSeparatedRoxanneWorkbook(templateBytes, cricketTransfer, dawsonTransfer) {
  const sources = [
    ["SEA20 Cricket", cricketTransfer],
    ["SEA27 Dawson", dawsonTransfer],
  ].filter(([, transfer]) => transfer.items.length > 0);
  const workbook = XLSX.utils.book_new();
  for (const [sheetName, transfer] of sources) {
    const bytes = await buildS4Workbook(templateBytes, transfer);
    const sourceWorkbook = XLSX.read(bytes, { type: "array", cellStyles: true });
    const worksheet = sourceWorkbook.Sheets[sourceWorkbook.SheetNames[0]];
    XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  }
  return XLSX.write(workbook, { type: "array", bookType: "xlsx", cellStyles: true });
}

export async function buildEastsideSourceWorkbook(templateBytes, record, metadata = DEFAULT_COMMISSARY_METADATA) {
  const sources = buildEastsideSourceTransfers(record, metadata, buildCommissaryTransfer(record, metadata, { legacy: true }));
  const workbook = XLSX.utils.book_new();
  for (const { sheetName, transfer } of sources) {
    const bytes = await buildS4Workbook(templateBytes, transfer);
    const sourceWorkbook = XLSX.read(bytes, { type: "array", cellStyles: true });
    XLSX.utils.book_append_sheet(workbook, sourceWorkbook.Sheets[sourceWorkbook.SheetNames[0]], sheetName);
  }
  return XLSX.write(workbook, { type: "array", bookType: "xlsx", cellStyles: true });
}

export async function exportCommissaryTransfer(record, metadata = DEFAULT_COMMISSARY_METADATA) {
  if (usesIngredientTransfers(record)) return exportIngredientCommissaryTransfer(record, metadata);
  return exportLegacyCommissaryTransfer(record, metadata);
}

// Kept for old-format verification; dated UI requests use the ingredient path.
export async function exportLegacyCommissaryTransfer(record, metadata = DEFAULT_COMMISSARY_METADATA) {
  const transfer = buildCommissaryTransfer(record, metadata, { legacy: true });
  const dawsonTransfer = buildRoxanneDawsonTransfer(record, metadata, { legacy: true });
  const eastsideSources = buildEastsideSourceTransfers(record, metadata, transfer);
  const reviewTransfers = eastsideSources.length
    ? eastsideSources.map(({ transfer: sourceTransfer }) => sourceTransfer)
    : record.cafe === "Roxanne Coffee" && dawsonTransfer.items.length
      ? [transfer, dawsonTransfer]
      : [transfer];
  if (!reviewTransfers.some(({ items }) => items.length)) throw new Error("No items on this order are eligible for an S4 transfer.");
  const reviewCount = reviewTransfers.reduce((sum, sourceTransfer) => sum + prepareTransferForExport(sourceTransfer).issues.length, 0);
  if (reviewCount && typeof window !== "undefined" && !window.confirm(`${reviewCount} transfer row${reviewCount === 1 ? "" : "s"} use a Prepared Foods fallback or contain cost/G/L information that needs verification. They will be highlighted in the workbook. Generate the transfer anyway?`)) return;
  const response = await fetch(S4_TEMPLATE_URL);
  if (!response.ok) throw new Error("The required S4 transfer template is unavailable.");
  const templateBytes = await response.arrayBuffer();
  const bytes = eastsideSources.length
    ? await buildEastsideSourceWorkbook(templateBytes, record, metadata)
    : record.cafe === "Roxanne Coffee" && dawsonTransfer.items.length
    ? await buildSourceSeparatedRoxanneWorkbook(templateBytes, transfer, dawsonTransfer)
    : await buildS4Workbook(templateBytes, transfer);
  downloadBytes(bytes, transferExportFileName(transfer.title), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

export function buildIngredientCommissarySourceTransfers(record, metadata, combined) {
  const separated = buildEastsideSourceTransfers(record, metadata, combined);
  if (!separated.length) return [combined];
  return separated.map(({ sheetName, transfer }) => ({ ...transfer, title: sheetName + " " + combined.title }));
}

async function exportIngredientCommissaryTransfer(record, metadata) {
  const response = await fetch(S4_TEMPLATE_URL);
  if (!response.ok) throw new Error("The required S4 transfer template is unavailable.");
  const cache = new Map();
  const combined = await hydrateCommissaryIngredientTransfer(buildCommissaryTransfer(record, metadata), record, { cache });
  const sources = buildIngredientCommissarySourceTransfers(record, metadata, combined);
  if (record.cafe === "Roxanne Coffee") {
    const dawson = buildRoxanneDawsonTransfer(record, metadata);
    if (dawson.items.length) sources.push(await hydrateCommissaryIngredientTransfer(dawson, record, { cache }));
  }
  const count = sources.reduce((n, transfer) => n + prepareTransferForExport(transfer).issues.length, 0);
  if (count && typeof window !== "undefined" && !window.confirm(`${count} ingredient rows NEED REVIEW. Missing costs remain zero and affected rows will be amber. Generate the transfer?`)) return;
  const templateBytes = await response.arrayBuffer();
  const files = [];
  for (const transfer of sources.filter(source => source.items.length)) {
    for (const part of splitIngredientTransfer(transfer)) files.push({ name: transferExportFileName(part.title), bytes: await buildS4Workbook(templateBytes, part, { compactCommissary: true }) });
  }
  if (!files.length) throw new Error("No items on this order are eligible for an S4 transfer.");
  if (files.length === 1) return downloadBytes(files[0].bytes, files[0].name, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const zip = new JSZip();
  files.forEach(file => zip.file(file.name, file.bytes));
  downloadBytes(await zip.generateAsync({ type: "uint8array" }), `${combined.title}.zip`, "application/zip");
}
