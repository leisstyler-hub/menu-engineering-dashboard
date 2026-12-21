import JSZip from "jszip";
import { isIngredientTransfer, ingredientTransferDescription, ingredientTransferCents } from "./ingredientTransferContract.js";

import { S4_MAX_ROWS, defaultTransferDescription, prepareTransferForExport, trimToLength, validateS4TransferWithOptions } from "./transferModel.js";

export const S4_TEMPLATE_URL = "/templates/ExpenseTransfer_Between_PC_Template.xlsx";
export const S4_TEMPLATE_SHA256 = "AD2AAA07280553F0FBB2B1F1A3DCE94101F478BB5A27AC7891A70F4BF80AE8E0";

const xmlEscape = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&apos;");

const styleAttribute = (styleIndex) => Number.isInteger(styleIndex) ? ` s="${styleIndex}"` : "";
const stringCell = (column, row, value, styleIndex) => `<c r="${column}${row}"${styleAttribute(styleIndex)} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
const numberCell = (column, row, value, styleIndex) => `<c r="${column}${row}"${styleAttribute(styleIndex)} t="n"><v>${Number(Number(value).toFixed(2))}</v></c>`;

export function transferExportFileName(title = "Transfer") {
  const safe = String(title).trim().replace(/[\\/:*?"<>|]+/g, "-").replace(/\s+/g, " ").slice(0, 90) || "Transfer";
  return `${safe} Expense Transfer.xlsx`;
}

export function transferZipFileName() {
  return `S4 Expense Transfers ${new Date().toISOString().slice(0, 10)}.zip`;
}

export function buildS4Rows(transfer = {}, descriptionOptions = {}) {
  const prepared = prepareTransferForExport(transfer);
  const errors = validateS4TransferWithOptions(prepared.transfer, { allowReviewRows: true });
  if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
  if (prepared.transfer.items.reduce((n, item) => n + (item.ingredientAllocations?.length || 0), 0) > S4_MAX_ROWS) throw new Error("Split this transfer into template copies before workbook generation; ingredient rows cannot be truncated.");
  return (prepared.transfer.items || []).filter((item) => item.catalogId).flatMap((line) => (
    reconcileLineAmounts(line).map(({ allocation, transferAmount }) => {
      const explicitDescription = line.description || allocation.description;
      const baseDescription = explicitDescription ? trimToLength(explicitDescription, 50) : defaultTransferDescription(`${line.item} ${allocation.ingredientName}`, transfer.title);
      return {
      fromGlAccount: String(allocation.glCode),
      receivingProfitCenter: String(transfer.receivingProfitCenter),
      toGlAccount: String(allocation.glCode),
      description: isIngredientTransfer(line) ? ingredientTransferDescription(allocation, line.quantity, descriptionOptions) : allocation.requiresVerification ? trimToLength(`NEEDS REVIEW - ${baseDescription}`, 50) : baseDescription,
      transferAmount,
      eventId: trimToLength(transfer.eventId, 18),
      requiresVerification: Boolean(allocation.requiresVerification),
      verificationReasons: allocation.verificationReasons || [],
      };
    })
  ));
}

export function splitIngredientTransfer(transfer) {
  if (!transfer.items?.every(isIngredientTransfer)) return [transfer];
  const chunks = [];
  let items = [], count = 0;
  for (const item of transfer.items) for (let start = 0; start < item.ingredientAllocations.length;) {
    const take = Math.min(S4_MAX_ROWS - count, item.ingredientAllocations.length - start);
    items.push({ ...item, ingredientAllocations: item.ingredientAllocations.slice(start, start + take) });
    count += take; start += take;
    if (count === S4_MAX_ROWS) { chunks.push(items); items = []; count = 0; }
  }
  if (items.length) chunks.push(items);
  return chunks.map((chunk, i) => ({ ...transfer, title: `${transfer.title}${chunks.length > 1 ? ` Part ${i + 1}` : ""}`, items: chunk }));
}

function reconcileLineAmounts(line) {
  const itemCost = Number(line.itemWasteCost);
  const amounts = line.ingredientAllocations.map((allocation) => ({
    allocation,
    cents: isIngredientTransfer(line) ? ingredientTransferCents(allocation, line.quantity) : Math.round(Number(line.quantity) * Number(allocation.allocationPerPortion) * 100),
  }));
  if (isIngredientTransfer(line)) return amounts.map(({ allocation, cents }) => ({ allocation, transferAmount: cents / 100 }));
  const allocatedCents = amounts.reduce((sum, amount) => sum + amount.cents, 0);
  const targetCents = Number.isFinite(itemCost) && itemCost > 0
    ? Math.round(Number(line.quantity) * itemCost * 100)
    : allocatedCents;
  let difference = targetCents - amounts.reduce((sum, amount) => sum + amount.cents, 0);
  const adjustmentOrder = amounts
    .map((amount, index) => ({ index, cents: amount.cents }))
    .sort((left, right) => right.cents - left.cents);
  let cursor = 0;
  while (difference !== 0 && adjustmentOrder.length) {
    const target = amounts[adjustmentOrder[cursor % adjustmentOrder.length].index];
    const step = difference > 0 ? 1 : -1;
    if (target.cents + step >= 0) {
      target.cents += step;
      difference -= step;
    }
    cursor += 1;
  }
  return amounts.map(({ allocation, cents }) => ({ allocation, transferAmount: cents / 100 }));
}

export async function buildS4Workbook(templateBytes, transfer, descriptionOptions = {}) {
  const rows = buildS4Rows(transfer, descriptionOptions);
  const zip = await JSZip.loadAsync(templateBytes);
  const reviewStyleIndex = rows.some(({ requiresVerification }) => requiresVerification)
    ? await addReviewStyle(zip)
    : null;
  const sheetPath = "xl/worksheets/sheet1.xml";
  const worksheet = await zip.file(sheetPath)?.async("string");
  if (!worksheet) throw new Error("The S4 template is missing its Template worksheet.");
  const header = worksheet.match(/<row r="1"[\s\S]*?<\/row>/)?.[0];
  if (!header) throw new Error("The S4 template header row could not be read.");
  const dataRows = rows.map((line, index) => {
    const row = index + 2;
    const styleIndex = line.requiresVerification ? reviewStyleIndex : null;
    return `<row r="${row}" spans="1:6">${stringCell("A", row, line.fromGlAccount, styleIndex)}${stringCell("B", row, line.receivingProfitCenter, styleIndex)}${stringCell("C", row, line.toGlAccount, styleIndex)}${stringCell("D", row, line.description, styleIndex)}${numberCell("E", row, line.transferAmount, styleIndex)}${stringCell("F", row, line.eventId, styleIndex)}</row>`;
  });
  const lastRow = Math.max(1, rows.length + 1);
  const patched = worksheet
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:F${lastRow}"/>`)
    .replace(/<sheetData>[\s\S]*?<\/sheetData>/, `<sheetData>${header}${dataRows.join("")}</sheetData>`);
  zip.file(sheetPath, patched, { createFolders: false });
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
}

async function addReviewStyle(zip) {
  const stylesPath = "xl/styles.xml";
  const source = await zip.file(stylesPath)?.async("string");
  if (!source) throw new Error("The S4 template is missing its style definitions.");
  const fillsMatch = source.match(/<fills count="(\d+)">/);
  const xfsMatch = source.match(/<cellXfs count="(\d+)">/);
  if (!fillsMatch || !xfsMatch) throw new Error("The S4 template style definitions could not be read.");
  const fillId = Number(fillsMatch[1]);
  const styleIndex = Number(xfsMatch[1]);
  const reviewFill = '<fill><patternFill patternType="solid"><fgColor rgb="FFFFE699"/><bgColor indexed="64"/></patternFill></fill>';
  const reviewXf = `<xf numFmtId="0" fontId="0" fillId="${fillId}" borderId="0" xfId="0" applyFill="1"/>`;
  const patched = source
    .replace(/<fills count="\d+">/, `<fills count="${fillId + 1}">`)
    .replace("</fills>", `${reviewFill}</fills>`)
    .replace(/<cellXfs count="\d+">/, `<cellXfs count="${styleIndex + 1}">`)
    .replace("</cellXfs>", `${reviewXf}</cellXfs>`);
  zip.file(stylesPath, patched, { createFolders: false });
  return styleIndex;
}

async function fetchTemplate() {
  const response = await fetch(S4_TEMPLATE_URL);
  if (!response.ok) throw new Error("The S4 expense-transfer template is unavailable.");
  return response.arrayBuffer();
}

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

export async function exportTransferWorkbook(transfer) {
  if (splitIngredientTransfer(transfer).length > 1) return exportTransferZip([transfer]);
  const templateBytes = await fetchTemplate();
  const workbookBytes = await buildS4Workbook(templateBytes, transfer);
  downloadBytes(workbookBytes, transferExportFileName(transfer.title), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
}

export async function exportTransferZip(transfers = []) {
  if (!transfers.length) throw new Error("Select at least one saved transfer.");
  const templateBytes = await fetchTemplate();
  const archive = new JSZip();
  const usedNames = new Set();
  for (const transfer of transfers.flatMap(splitIngredientTransfer)) {
    let fileName = transferExportFileName(transfer.title);
    let suffix = 2;
    while (usedNames.has(fileName.toLocaleLowerCase("en-US"))) {
      fileName = transferExportFileName(`${transfer.title} ${suffix}`);
      suffix += 1;
    }
    usedNames.add(fileName.toLocaleLowerCase("en-US"));
    archive.file(fileName, await buildS4Workbook(templateBytes, transfer));
  }
  const zipBytes = await archive.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
  downloadBytes(zipBytes, transferZipFileName(), "application/zip");
}
