import path from "node:path";

export const DAWSON_MENU_TEMPLATE = Object.freeze({
  id: "neighborhood-rotation|north|dawson|2026-12-07|warehouse-menu",
  title: "Warehouse Menu",
  sourceFileId: "file_00000000be1c81fd932d7b1210229671",
  sourceAccount: "7bd49fe0-7621-4395-ba78-06219bd15e71",
  templatePath: path.join(process.cwd(), "api", "neighborhood-rotations", "templates", "dawson-warehouse-menu-2026-12-07.pptx"),
  visibility: "server-only",
  connection: Object.freeze({ district: "North", cafe: "Dawson", weekStart: "2026-12-07" }),
  output: "pptx",
  pricing: "proof-of-concept-price-points-from-supplied-template",
});

export const DAWSON_TEMPLATE_PROOF_PRICES = Object.freeze({
  "blackened steelhead sandwich": 10.75,
  "teriyaki bacon burger": 9.2,
  "monster meatloaf": 13,
  "roasted brussels sprouts": 2.55,
  "stuffed squash": 2.55,
  succotash: 2.55,
  "mushroom pecan rice pilaf": 2.55,
  "blackened chicken caesar wrap": 5,
  "chicken quinoa roasted beet salad": 5,
  "yakisoba crunch salad": 5,
  "thai chicken rice noodle salad with peanuts": 5,
  "asian cashew salad": 9.2,
  "classic caesar salad": 9.2,
  "chicken palak plate": 11.75,
  "matar paneer plate": 11.75,
  "grilled naan": 2.55,
  "jeera rice": 2.55,
  "spinach dal": 2.55,
  "punjabi rajma": 2.55,
});

const pocSelection = (station, name, mrn, description, sortOrder) => Object.freeze({
  "Record Type": "Station Selection",
  Status: "Submitted",
  "Station Key": station,
  "Selection Type": "Menu Item",
  "Menu Item / Selection": name,
  MRN: mrn || "—",
  "Enticing Description": description,
  "Menu Item Sort Order": sortOrder,
});

export const DAWSON_POC_SUBMITTED_ROTATION = Object.freeze([
  Object.freeze({ "Record Type": "Rotation Header", Status: "Submitted" }),
  pocSelection("grill", "Blackened Steelhead Sandwich", "78211.2", "Blackened steelhead fillet with lettuce, tomatoes, onions and pickles on a toasted brioche bun, with your choice of side.", 1),
  pocSelection("grill", "Teriyaki Bacon Burger", "63517.3", "Beef patty with bacon, provolone, pineapple, teriyaki sauce and chipotle mayonnaise on a brioche bun, with your choice of side.", 2),
  pocSelection("carvery", "Monster Meatloaf", "76432", "Beef meatloaf seasoned with panko, egg, honey, soy Worcestershire, spices and hot sauce.", 1),
  pocSelection("carvery", "Roasted Brussels Sprouts", "75314.6", "Roasted Brussels sprouts with oil, salt and pepper.", 2),
  pocSelection("carvery", "Stuffed Squash", "31917.5", "Rice- and miso-stuffed kabocha squash, roasted and carved into wedges.", 3),
  pocSelection("carvery", "Succotash", "27385.2", "Fresh corn and lima beans tossed with garlic and diced onion.", 4),
  pocSelection("carvery", "Mushroom Pecan Rice Pilaf", "24686", "Fresh mushroom, celery, onion, scallion and pecan rice pilaf.", 5),
  pocSelection("freshFive", "Blackened Chicken Caesar Wrap", "9268.7", "Blackened chicken, romaine, Parmesan and creamy Caesar dressing in a spinach-herb tortilla.", 1),
  pocSelection("freshFive", "Chicken Quinoa Roasted Beet Salad", "217792.1", "Grilled chicken, arugula, roasted beets, mandarins, quinoa, garbanzo beans, cranberries, carrots and citrus-herb vinaigrette.", 2),
  pocSelection("freshFive", "Yakisoba Crunch Salad", "78426.3", "Yakisoba noodles, cabbage, carrots, sesame seeds and kale with sesame-soy vinaigrette.", 3),
  pocSelection("freshFive", "Thai Chicken Rice Noodle Salad with Peanuts", "88266.1", "Chicken rice-noodle salad with lime, sesame, chile, corn, tomatoes, scallions, cilantro, peanuts and watercress.", 4),
  pocSelection("salad", "Asian Cashew Salad", "87152", "Napa cabbage, mandarin oranges, crispy noodles and cashews with soy-ginger vinaigrette.", 1),
  pocSelection("salad", "Classic Caesar Salad", "76761.18", "Chopped romaine, Parmesan, croutons and anchovies with Caesar dressing.", 2),
  pocSelection("global", "Chicken Palak Plate", "221989", "Chicken and spinach curry served with naan, chutney and a choice of two sides.", 1),
  pocSelection("global", "Matar Paneer Plate", "", "Paneer and green peas in creamy tomato-onion gravy, served with naan, chutney and a choice of two sides.", 2),
  pocSelection("global", "Grilled Naan", "155592", "Grilled stone-fired naan.", 3),
  pocSelection("global", "Jeera Rice", "", "Basmati rice seasoned with cumin, cinnamon and bay leaves, finished with caramelized onions.", 4),
  pocSelection("global", "Spinach Dal", "165741.9", "Masoor dal and spinach seasoned with tomatoes, garam masala and chiles.", 5),
  pocSelection("global", "Punjabi Rajma", "", "Punjabi-style red bean curry with garlic, ginger, chiles, tomatoes, cumin, garam masala, cilantro and fenugreek.", 6),
]);

const STATION_ORDER = Object.freeze(["grill", "carvery", "freshFive", "salad", "global"]);
const STATION_TITLES = Object.freeze({
  grill: "Grill Menu",
  carvery: "Featured Menu",
  freshFive: "Fresh 5 Menu",
  salad: "Lunch Menu",
  global: "Lunch Menu",
});
const STATION_LABELS = Object.freeze({
  grill: "Dawson Grill",
  carvery: "Dawson Carvery",
  freshFive: "Dawson Fresh 5",
  salad: "Dawson Salad",
  global: "Dawson Global",
});

function cleanText(value = "") {
  return String(value ?? "").normalize("NFKC").trim().replace(/\s+/g, " ");
}

export function normalizeExactMrn(value = "") {
  const normalized = cleanText(value);
  return normalized && normalized !== "—" ? normalized : "";
}

function positivePrice(value) {
  const number = Number.parseFloat(String(value ?? "").replace(/[$,]/g, ""));
  return Number.isFinite(number) && number > 0 ? number : null;
}

function exactPriceIndex(priceBook = []) {
  const index = new Map();
  for (const row of priceBook) {
    const id = cleanText(row?.id);
    if (!id) continue;
    index.set(id, index.has(id) ? null : row);
  }
  return index;
}

export function exactSsmtMatches(workspace = {}, requestedMrns = []) {
  const wanted = new Set(requestedMrns.map(normalizeExactMrn).filter(Boolean));
  const pricesByMrn = new Map();
  const descriptionsByName = new Map();
  const priceRows = exactPriceIndex(workspace.priceBook || []);

  for (const menu of workspace.menus || []) {
    for (const item of menu?.items || []) {
      if (!item || item.recordType === "divider" || item.rowType === "divider") continue;
      const labelKey = cleanText(item.label || item.name).toLocaleLowerCase("en-US");
      const description = cleanText(item.description);
      if (labelKey && description) {
        const values = descriptionsByName.get(labelKey) || new Set();
        values.add(description);
        descriptionsByName.set(labelKey, values);
      }

      const mrn = normalizeExactMrn(item.mrn);
      if (!wanted.has(mrn)) continue;
      const priceRow = priceRows.get(cleanText(item.priceSelectorId));
      const seaPrice = positivePrice(priceRow?.areas?.SEA);
      if (seaPrice == null) continue;
      const values = pricesByMrn.get(mrn) || new Set();
      values.add(seaPrice);
      pricesByMrn.set(mrn, values);
    }
  }

  return {
    priceByMrn: new Map([...pricesByMrn.entries()].map(([mrn, values]) => [mrn, values.size === 1 ? [...values][0] : null])),
    descriptionByExactName: new Map([...descriptionsByName.entries()].map(([name, values]) => [name, values.size === 1 ? [...values][0] : ""])),
  };
}

function isPlaceholderDescription(value = "") {
  return /imported from week at a glance|match to menuworks|description missing/i.test(String(value || ""));
}

export function buildDawsonMenuItems(records = [], workspace = {}) {
  const selected = records
    .filter((record) => ["Global Selection", "Station Selection"].includes(cleanText(record?.["Record Type"])))
    .filter((record) => cleanText(record?.Status).toLocaleLowerCase("en-US") === "submitted")
    .filter((record) => STATION_ORDER.includes(cleanText(record?.["Station Key"])))
    .map((record) => ({
      station: cleanText(record["Station Key"]),
      selectionType: cleanText(record["Selection Type"]),
      name: cleanText(record["Menu Item / Selection"]),
      mrn: normalizeExactMrn(record.MRN || record["Recipe Number / MRN"]),
      description: cleanText(record["Enticing Description"]),
      sortOrder: Number(record["Menu Item Sort Order"] || record["Slot Number"] || 0),
    }))
    .filter((item) => item.name);

  const match = exactSsmtMatches(workspace, selected.map(({ mrn }) => mrn));
  return selected
    .map((item) => {
      const exactName = item.name.toLocaleLowerCase("en-US");
      const description = !item.description || isPlaceholderDescription(item.description)
        ? match.descriptionByExactName.get(exactName) || "Description pending verified source match."
        : item.description;
      return {
        ...item,
        description,
        seaPrice: item.mrn ? match.priceByMrn.get(item.mrn) ?? null : null,
      };
    })
    .sort((left, right) => STATION_ORDER.indexOf(left.station) - STATION_ORDER.indexOf(right.station)
      || left.sortOrder - right.sortOrder
      || left.name.localeCompare(right.name));
}

export function buildDawsonTemplatePricedItems(records = []) {
  return buildDawsonMenuItems(records, {}).map((item) => ({
    ...item,
    seaPrice: DAWSON_TEMPLATE_PROOF_PRICES[item.name.toLocaleLowerCase("en-US")] ?? null,
  }));
}

function slideText(xml = "") {
  return [...String(xml).matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)]
    .map((match) => match[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"))
    .join(" ")
    .replace(/\s+/g, " ");
}

export function assertDawsonTemplatePriceEvidence(sourceSlides = []) {
  const expected = [
    [0, ["Blackened Steelhead Sandwich", "10.75", "Teriyaki Bacon Burger", "9.20", "2.55"]],
    [1, ["Jambalaya Plate", "13.00"]],
    [2, ["Fresh 5", "5.00"]],
    [3, ["Classic Salads", "9.20"]],
    [4, ["11.75"]],
  ];
  for (const [index, tokens] of expected) {
    const text = slideText(sourceSlides[index]);
    if (tokens.some((token) => !text.includes(token))) {
      throw new Error(`The supplied Dawson template price evidence is missing from slide ${index + 1}.`);
    }
  }
  return true;
}

function xmlEscape(value = "") {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function emu(inches) {
  return Math.round(Number(inches) * 914400);
}

function color(value = "111827") {
  return String(value).replace(/^#/, "").toUpperCase();
}

function textShape({ id, name, x, y, w, h, text, fontSize = 14, bold = false, textColor = "111827", align = "l", vertical = "ctr", fill = null, line = null, margin = 0.08 }) {
  const lines = String(text || " ").split("\n");
  const paragraphAlignment = align === "c" ? "ctr" : align;
  const paragraphs = lines.map((lineText) => `<a:p><a:pPr algn="${paragraphAlignment}"/><a:r><a:rPr lang="en-US" sz="${Math.round(fontSize * 100)}"${bold ? ' b="1"' : ""}><a:solidFill><a:srgbClr val="${color(textColor)}"/></a:solidFill><a:latin typeface="Aptos"/></a:rPr><a:t>${xmlEscape(lineText || " ")}</a:t></a:r><a:endParaRPr lang="en-US" sz="${Math.round(fontSize * 100)}"/></a:p>`).join("");
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xmlEscape(name || `Text ${id}`)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>${fill ? `<a:solidFill><a:srgbClr val="${color(fill)}"/></a:solidFill>` : "<a:noFill/>"}${line ? `<a:ln w="12700"><a:solidFill><a:srgbClr val="${color(line)}"/></a:solidFill></a:ln>` : "<a:ln><a:noFill/></a:ln>"}</p:spPr><p:txBody><a:bodyPr wrap="square" anchor="${vertical}" lIns="${emu(margin)}" rIns="${emu(margin)}" tIns="${emu(margin)}" bIns="${emu(margin)}"/><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`;
}

function slideXml(shapes = []) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="rId2"><a:lum/></a:blip><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(8.5)}" cy="${emu(11)}"/><a:chOff x="0" y="0"/><a:chExt cx="${emu(8.5)}" cy="${emu(11)}"/></a:xfrm></p:grpSpPr>${shapes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

function money(value) {
  return value == null ? "" : `$${Number(value).toFixed(2)}`;
}

function itemSlide({ title, label, items, weekLabel, needsHeaderPanel = false }) {
  let id = 2;
  const shapes = [
    ...(needsHeaderPanel ? [textShape({ id: id++, name: "Header Panel", x: 0.28, y: 0.12, w: 3.72, h: 0.92, text: " ", fill: "111827", line: "111827" })] : []),
    textShape({ id: id++, name: "Content Backdrop", x: 0.28, y: 1.1, w: 7.94, h: 8.92, text: " ", fill: "FFFFFF", line: "FFFFFF" }),
    textShape({ id: id++, name: "Cafe Label", x: 0.48, y: 0.18, w: 3.25, h: 0.28, text: label, fontSize: 10, textColor: "FFFFFF" }),
    textShape({ id: id++, name: "Menu Title", x: 0.48, y: 0.42, w: 3.35, h: 0.55, text: title, fontSize: 23, bold: true, textColor: "FFFFFF" }),
    textShape({ id: id++, name: "Week", x: 5.54, y: 0.29, w: 2.42, h: 0.6, text: `${weekLabel}\n11:00 AM – 2:00 PM`, fontSize: 10, bold: true, textColor: "F26522", align: "c" }),
  ];
  const count = Math.max(1, items.length);
  const available = 8.55;
  const gap = count >= 6 ? 0.12 : 0.18;
  const cardHeight = Math.min(2.55, (available - gap * (count - 1)) / count);
  const titleSize = count >= 6 ? 13 : count >= 4 ? 14 : 16;
  const descriptionSize = count >= 6 ? 8.4 : count >= 4 ? 9.2 : 10.5;
  items.forEach((item, index) => {
    const y = 1.34 + index * (cardHeight + gap);
    shapes.push(textShape({ id: id++, name: `Item Card ${index + 1}`, x: 0.55, y, w: 7.4, h: cardHeight, text: " ", fill: "FFFFFF", line: "E5E7EB", margin: 0.12 }));
    shapes.push(textShape({ id: id++, name: `Item Name ${index + 1}`, x: 0.75, y: y + 0.14, w: 5.9, h: Math.min(0.58, cardHeight * 0.34), text: item.name, fontSize: titleSize, bold: true, textColor: "111827", vertical: "t" }));
    if (item.seaPrice != null) shapes.push(textShape({ id: id++, name: `SEA Price ${index + 1}`, x: 6.65, y: y + 0.12, w: 1.02, h: 0.42, text: money(item.seaPrice), fontSize: titleSize, bold: true, textColor: "F26522", align: "r" }));
    shapes.push(textShape({ id: id++, name: `Description ${index + 1}`, x: 0.75, y: y + Math.min(0.62, cardHeight * 0.38), w: 6.9, h: Math.max(0.35, cardHeight - Math.min(0.82, cardHeight * 0.46)), text: item.description, fontSize: descriptionSize, textColor: "374151", vertical: "t" }));
  });
  return slideXml(shapes);
}

function summarySlide(items, weekLabel, pricingMode = "ssmt") {
  let id = 2;
  const shapes = [
    textShape({ id: id++, name: "Cafe Label", x: 0.48, y: 0.18, w: 3.25, h: 0.28, text: "Dawson Cafe", fontSize: 10, textColor: "FFFFFF" }),
    textShape({ id: id++, name: "Menu Title", x: 0.48, y: 0.42, w: 3.35, h: 0.55, text: "Week at a Glance", fontSize: 22, bold: true, textColor: "FFFFFF" }),
    textShape({ id: id++, name: "Week", x: 5.54, y: 0.29, w: 2.42, h: 0.6, text: `${weekLabel}\nExecutive Menu Packet`, fontSize: 10, bold: true, textColor: "F26522", align: "c" }),
    textShape({ id: id++, name: "Summary Intro", x: 0.65, y: 1.45, w: 7.2, h: 0.7, text: "Dawson’s submitted Neighborhood Rotation selections", fontSize: 19, bold: true, textColor: "111827", align: "c" }),
  ];
  const labels = { grill: "Grill", carvery: "Carvery", freshFive: "Fresh 5", salad: "Salad", global: "Global" };
  STATION_ORDER.forEach((station, index) => {
    const stationItems = items.filter((item) => item.station === station);
    const priced = stationItems.filter((item) => item.seaPrice != null).length;
    const y = 2.42 + index * 1.28;
    shapes.push(textShape({ id: id++, name: `Station ${station}`, x: 0.75, y, w: 7, h: 0.94, text: " ", fill: index % 2 ? "F9FAFB" : "FFFFFF", line: "E5E7EB" }));
    shapes.push(textShape({ id: id++, name: `Station Label ${station}`, x: 1.0, y: y + 0.15, w: 2.0, h: 0.42, text: labels[station], fontSize: 16, bold: true, textColor: "111827" }));
    shapes.push(textShape({ id: id++, name: `Station Count ${station}`, x: 3.1, y: y + 0.14, w: 2.15, h: 0.48, text: `${stationItems.length} selection${stationItems.length === 1 ? "" : "s"}`, fontSize: 13, textColor: "374151", align: "c" }));
    const coverageLabel = pricingMode === "template-proof" ? "priced" : "SEA-priced";
    shapes.push(textShape({ id: id++, name: `Station Price Coverage ${station}`, x: 5.5, y: y + 0.14, w: 1.95, h: 0.48, text: `${priced}/${stationItems.length} ${coverageLabel}`, fontSize: 12, bold: true, textColor: priced === stationItems.length ? "047857" : "B45309", align: "r" }));
  });
  const pricedCount = items.filter((item) => item.seaPrice != null).length;
  const noMrnCount = items.filter((item) => !item.mrn).length;
  const coverage = pricingMode === "template-proof"
    ? `${items.length} submitted selections • ${pricedCount} prices from the supplied Warehouse template • Proof of concept`
    : `${items.length} submitted selections • ${pricedCount} exact SSMT SEA prices • ${noMrnCount} selections without a verified MRN remain unpriced`;
  shapes.push(textShape({ id: id++, name: "Coverage", x: 0.75, y: 9.1, w: 7, h: 0.78, text: coverage, fontSize: 12, bold: true, textColor: "111827", align: "c", fill: "FFF7ED", line: "FDBA74" }));
  shapes.push(textShape({ id: id++, name: "Pricing Note", x: 0.55, y: 10.22, w: 7.4, h: 0.3, text: "Generated from submitted North / Dawson / 2026-12-07 Neighborhood Rotation data.", fontSize: 7.5, textColor: "6B7280", align: "c" }));
  return slideXml(shapes);
}

export function buildDawsonSlideXml(items = [], weekLabel = "December 7–11, 2026", pricingMode = "ssmt") {
  const byStation = (station) => items.filter((item) => item.station === station);
  return [
    itemSlide({ title: STATION_TITLES.grill, label: STATION_LABELS.grill, items: byStation("grill"), weekLabel }),
    itemSlide({ title: STATION_TITLES.carvery, label: STATION_LABELS.carvery, items: byStation("carvery"), weekLabel, needsHeaderPanel: true }),
    itemSlide({ title: STATION_TITLES.freshFive, label: STATION_LABELS.freshFive, items: byStation("freshFive"), weekLabel }),
    itemSlide({ title: STATION_TITLES.salad, label: STATION_LABELS.salad, items: byStation("salad"), weekLabel }),
    itemSlide({ title: STATION_TITLES.global, label: STATION_LABELS.global, items: byStation("global"), weekLabel }),
    summarySlide(items, weekLabel, pricingMode),
  ];
}

