import path from "node:path";

export const DAWSON_MENU_TEMPLATE = Object.freeze({
  id: "neighborhood-rotation|north|dawson|2026-12-07|warehouse-menu|authoritative",
  title: "Warehouse Menu Dec 7-11",
  sourceFileId: "file_0000000078e881fd9d8e35108457828f",
  sourceAccount: "7bd49fe0-7621-4395-ba78-06219bd15e71",
  sourceSha256: "8b44509e3e7fe486f45d6525ccc2036b7e4c788156161ffcdf40dddcff1f72be",
  templatePath: path.join(process.cwd(), "api", "neighborhood-rotations", "templates", "dawson-warehouse-menu-2026-12-07.pptx"),
  visibility: "server-only",
  connection: Object.freeze({ district: "North", cafe: "Dawson", effectiveWeekStart: "2026-12-07" }),
  authority: "supplied-powerpoint",
  enrichment: "exact-ssmt-mrn-with-regional-pricing",
  output: "pptx",
});

const selection = (station, selectionType, name, mrn, description, sortOrder, calories = "", price = "", dietTags = "") => Object.freeze({
  "Record Type": "Station Selection", Status: "Submitted", "Station Key": station, "Selection Type": selectionType,
  "Menu Item / Selection": name, MRN: mrn || "—", "Enticing Description": description, "Menu Item Sort Order": sortOrder,
  Calories: calories, Price: price, "Diet Tags": dietTags,
});

export const DAWSON_POC_SUBMITTED_ROTATION = Object.freeze([
  Object.freeze({ "Record Type": "Rotation Header", Status: "Submitted" }),
  selection("grill", "LTO", "Blackened Steelhead Sandwich", "78211.2", "blackened steelhead fillet with lettuce, tomatoes, onions and pickles on a toasted brioche bun", 1, 580, 10.75),
  selection("grill", "LTO", "Teriyaki Bacon Burger", "63517.3", "beef patty topped with bacon, lettuce, tomatoes, provolone cheese, bread and butter pickles, sliced pineapple, teriyaki sauce and chipotle mayonnaise on a brioche bun", 2, 980, 9.2),
  selection("carvery", "Carvery Protein", "Monster Meatloaf", "76432", "beef, panko bread crumb, egg, honey, soy, worcestershire, spices and hot sauce served with your choice of two sides", 1, 340, 11.75),
  selection("carvery", "Carvery Protein", "Stuffed Butternut Squash", "31917.5", "butternut squash stuffed with seasonal vegetables, wild rice, and lentils served with your choice of two sides", 2, 110, 11.75, "VN"),
  selection("carvery", "Carvery Vegetable", "Succotash", "27385.2", "", 3, 230, 2.55, "VN"),
  selection("carvery", "Carvery Vegetable", "Roasted Brussels Sprouts", "75314.6", "", 4, 50, 2.55, "VN"),
  selection("carvery", "Carvery Starch", "Mushroom + Pecan Rice Pilaf", "24686", "", 5, 140, 2.55, "VN"),
  selection("freshFive", "LTO", "Blackened Chicken Caesar Wrap", "9268.7", "blackened chicken with mixed greens, parmesan, and creamy caesar dressing in a spinach herb tortilla", 1, 600, 5),
  selection("freshFive", "LTO", "Chicken Quinoa & Roasted Beet Salad", "217792.1", "grilled chicken, arugula, roasted beets, mandarins, quinoa, garbanzo beans, dried cranberries, carrots, red onion, arugula and citrus herb vinaigrette", 2, 390, 5),
  selection("freshFive", "LTO", "Tofu Yakisoba Crunch Salad", "78426.3", "yakisoba noodles tossed with tofu, cabbage, carrots, sesame seeds and kale with a sesame soy vinaigrette", 3, 540, 5, "VN"),
  selection("freshFive", "LTO", "Thai Chicken Rice Noodle Salad with Peanuts", "88266.1", "rice noodles with chicken, cucumber, radish, chilies, cilantro, peanuts and sweet chili peanut vinaigrette", 4, 490, 5),
  selection("salad", "LTO", "Asian Cashew Salad", "87152", "napa cabbage, mandarin oranges, crispy noodles, cashews and soy ginger vinaigrette", 1, 500, 9.2, "VN"),
  selection("salad", "LTO", "Classic Caesar Salad", "76761.18", "romaine, olives, parmesan cheese, croutons and creamy caesar dressing", 2, 550, 9.2, "V"),
  selection("global", "Entrée", "Matar Paneer Plate", "", "cubed paneer cheese and green pea curry in a creamy tomato and onion gravy, served over rice with naan, raita, and chutney and your choice of two sides", 1, 995, 11.75, "V"),
  selection("global", "Entrée", "Chicken Palak Plate", "221989", "marinated and roasted chicken in a spinach curry seasoned with fenugreek, ginger, garlic and spices, served over rice with naan, raita, and chutney and your choice of two sides", 2, 890, 11.75),
  selection("global", "Side", "Jeera Rice", "", "", 3, 230, "", "VN"),
  selection("global", "Side", "Spinach Dal", "165741.9", "", 4, 90, "", "VN"),
  selection("global", "Side", "Punjabi Rajma", "", "", 5, 200, "", "VN"),
  selection("global", "Side", "Grilled Naan", "155592", "", 6, 400, "", "V"),
]);

const STATION_ORDER = Object.freeze(["grill", "carvery", "freshFive", "salad", "global", "soup"]);
const TABLE_SLOTS = Object.freeze([
  Object.freeze({ slide: 2, table: "Table 1", row: 2, group: "grill", index: 0 }),
  Object.freeze({ slide: 2, table: "Table 9", row: 1, group: "grill", index: 1 }),
  Object.freeze({ slide: 3, table: "Table 10", row: 2, group: "salad", index: 0 }),
  Object.freeze({ slide: 3, table: "Table 10", row: 3, group: "salad", index: 1 }),
  Object.freeze({ slide: 4, table: "Table 25", row: 1, group: "carveryEntree", index: 0 }),
  Object.freeze({ slide: 4, table: "Table 25", row: 2, group: "carveryEntree", index: 1 }),
  Object.freeze({ slide: 4, table: "Table 27", row: 1, group: "carverySide", index: 0 }),
  Object.freeze({ slide: 4, table: "Table 27", row: 2, group: "carverySide", index: 1 }),
  Object.freeze({ slide: 4, table: "Table 27", row: 3, group: "carverySide", index: 2 }),
  ...[0, 1, 2, 3].map((index) => Object.freeze({ slide: 5, table: "Table 14", row: index + 2, group: "freshFive", index, prefix: "Fresh 5: " })),
  Object.freeze({ slide: 6, table: "Table 25", row: 1, group: "globalEntree", index: 0 }),
  Object.freeze({ slide: 6, table: "Table 25", row: 2, group: "globalEntree", index: 1 }),
  ...[1, 2, 3, 5].map((row, index) => Object.freeze({ slide: 6, table: "Table 27", row, group: "globalSide", index })),
  ...Array.from({ length: 10 }, (_, index) => Object.freeze({ slide: 7, table: "Table 11", row: Math.floor(index / 2) + 1, cell: (index % 2) + 1, group: "soup", index })),
]);

function cleanText(value = "") { return String(value ?? "").normalize("NFKC").trim().replace(/\s+/g, " "); }
function normalizeName(value = "") {
  const normalized = cleanText(value).replace(/^fresh\s*5\s*:\s*/i, "").toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, " ").trim();
  return normalized === "stuffed squash" ? "stuffed butternut squash" : normalized;
}
function positiveNumber(value) { const number = Number.parseFloat(String(value ?? "").replace(/[$,]/g, "")); return Number.isFinite(number) && number > 0 ? number : null; }
function dietCode(value = "") { const normalized = cleanText(value).toLocaleLowerCase("en-US"); if (/\bvn\b|\bvegan\b/.test(normalized)) return "VN"; if (/\bv\b|\bvegetarian\b/.test(normalized)) return "V"; return ""; }
export function normalizeExactMrn(value = "") { const normalized = cleanText(value); return normalized && normalized !== "—" ? normalized : ""; }

const PRICING_AREA_BY_DISTRICT = Object.freeze({ North: "SEA", South: "SEA", East: "SEA", LAX: "LAX" });
const PRICING_AREA_BY_CAFE = Object.freeze({ SNA3: "SNA" });

export function menuPricingArea({ district = "", cafe = "" } = {}) {
  return PRICING_AREA_BY_CAFE[cleanText(cafe)] || PRICING_AREA_BY_DISTRICT[cleanText(district)] || "";
}

export function supportsDawsonMenuConnection({ district, cafe, weekStart } = {}) {
  const expected = DAWSON_MENU_TEMPLATE.connection;
  return district === expected.district && cafe === expected.cafe && /^\d{4}-\d{2}-\d{2}$/.test(String(weekStart || "")) && weekStart >= expected.effectiveWeekStart;
}

export function buildDawsonMenuItems(records = []) {
  return records.filter((record) => ["Global Selection", "Station Selection"].includes(cleanText(record?.["Record Type"])))
    .filter((record) => cleanText(record?.Status).toLocaleLowerCase("en-US") === "submitted")
    .filter((record) => STATION_ORDER.includes(cleanText(record?.["Station Key"])))
    .map((record) => ({ station: cleanText(record["Station Key"]), selectionType: cleanText(record["Selection Type"]), name: cleanText(record["Menu Item / Selection"]), mrn: normalizeExactMrn(record.MRN || record["Recipe Number / MRN"]), description: cleanText(record["Enticing Description"]), sortOrder: Number(record["Menu Item Sort Order"] || 0), slotNumber: Number(record["Slot Number"] || 0), price: positiveNumber(record.Price), calories: positiveNumber(record.Calories), diet: dietCode(record["Diet Tags"]) }))
    .filter((item) => item.name)
    .sort((left, right) => STATION_ORDER.indexOf(left.station) - STATION_ORDER.indexOf(right.station) || left.sortOrder - right.sortOrder || left.slotNumber - right.slotNumber || left.name.localeCompare(right.name));
}

function uniqueValue(values = []) {
  const unique = [...new Set(values.map(cleanText).filter(Boolean))];
  return unique.length === 1 ? unique[0] : "";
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

export function exactSsmtItems(workspace = {}, requestedMrns = [], pricingArea = "SEA") {
  const wanted = new Set(requestedMrns.map(normalizeExactMrn).filter(Boolean));
  const candidates = new Map();
  const priceRows = exactPriceIndex(workspace.priceBook || []);

  for (const menu of workspace.menus || []) {
    for (const item of menu?.items || []) {
      if (!item || item.recordType === "divider" || item.rowType === "divider") continue;
      const mrn = normalizeExactMrn(item.mrn);
      if (!wanted.has(mrn)) continue;
      const values = candidates.get(mrn) || [];
      const priceRow = priceRows.get(cleanText(item.priceSelectorId));
      values.push({
        name: cleanText(item.label || item.name),
        description: cleanText(item.description),
        price: positiveNumber(priceRow?.areas?.[pricingArea]),
      });
      candidates.set(mrn, values);
    }
  }

  const resolved = new Map();
  for (const [mrn, values] of candidates) {
    const name = uniqueValue(values.map(({ name }) => name));
    const description = uniqueValue(values.map(({ description }) => description));
    const prices = [...new Set(values.map(({ price }) => price).filter((value) => value != null))];
    const identities = [...new Set(values.map((value) => JSON.stringify([value.name, value.description])))];
    resolved.set(mrn, {
      mrn,
      name,
      description,
      price: prices.length === 1 ? prices[0] : null,
      ambiguous: identities.length > 1 || !name,
    });
  }
  return resolved;
}

export function exactMenuLibraryCalories(rows = [], requestedMrns = []) {
  const wanted = new Set(requestedMrns.map(normalizeExactMrn).filter(Boolean));
  const values = new Map();
  for (const row of rows) {
    const mrn = normalizeExactMrn(row?.mrn);
    if (!wanted.has(mrn)) continue;
    const calories = row?.calories === null || cleanText(row?.calories) === "" ? null : Number(row.calories);
    const current = values.get(mrn) || [];
    current.push(Number.isFinite(calories) && calories >= 0 ? calories : null);
    values.set(mrn, current);
  }
  return new Map([...values].map(([mrn, candidates]) => {
    const distinct = [...new Set(candidates.filter((value) => value !== null))];
    return [mrn, candidates.every((value) => value !== null) && distinct.length === 1 ? distinct[0] : null];
  }));
}

export function enrichDawsonMenuItems(records = [], workspace = {}, connection = DAWSON_MENU_TEMPLATE.connection, menuLibraryRows = []) {
  const pricingArea = menuPricingArea(connection);
  if (!pricingArea) throw new Error(`No SSMT pricing area is mapped to ${cleanText(connection?.cafe) || "this cafe"}.`);
  const selected = buildDawsonMenuItems(records);
  const exact = exactSsmtItems(workspace, selected.map(({ mrn }) => mrn), pricingArea);
  const libraryCalories = exactMenuLibraryCalories(menuLibraryRows, selected.map(({ mrn }) => mrn));
  const diagnostics = { pricingArea, matched: 0, unmatched: 0, ambiguous: 0, missingPrice: 0, missingDescription: 0, missingCalories: 0 };
  const items = selected.map((item) => {
    const match = item.mrn ? exact.get(item.mrn) : null;
    if (!match || match.ambiguous) {
      diagnostics.unmatched += 1;
      if (match?.ambiguous) diagnostics.ambiguous += 1;
      return { ...item, description: "ENTER DESCRIPTION HERE", calories: null, price: null, caloriesDisplay: "KCALS", priceDisplay: "PRICE", ssmtMatch: "unmatched" };
    }
    diagnostics.matched += 1;
    const calories = libraryCalories.get(item.mrn) ?? null;
    if (!match.description) diagnostics.missingDescription += 1;
    if (calories == null) diagnostics.missingCalories += 1;
    if (match.price == null) diagnostics.missingPrice += 1;
    return {
      ...item,
      name: match.name,
      description: match.description || "ENTER DESCRIPTION HERE",
      calories,
      price: match.price,
      caloriesDisplay: calories == null ? "KCALS" : String(Math.round(calories)),
      priceDisplay: match.price == null ? "PRICE" : `$${match.price.toFixed(2)}`,
      ssmtMatch: "exact-mrn",
    };
  });
  return { items, diagnostics };
}

function xmlDecode(value = "") { return String(value).replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'"); }
function xmlEscape(value = "") { return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;"); }
function textValues(xml = "") { return [...String(xml).matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((match) => xmlDecode(match[1])); }
function rowName(rowXml = "", prefix = "", cellNumber = 1) { const cells = [...rowXml.matchAll(/<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g)]; const firstCell = cells[Math.max(0, cellNumber - 1)]?.[1] || ""; const firstParagraph = firstCell.match(/<a:p\b[\s\S]*?<\/a:p>/)?.[0] || ""; const beforeBreak = firstParagraph.split(/<a:br\b[^>]*>[\s\S]*?<\/a:br>/)[0]; return cleanText(textValues(beforeBreak).join(" ")).replace(new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"), "").replace(/\s+(?:V|VN)$/i, ""); }

function replaceTextNodes(xml = "", value = "", { diet = "", preserveDietSlot = false } = {}) {
  let used = false;
  return String(xml).replace(/<a:t>([\s\S]*?)<\/a:t>/g, (_match, raw) => {
    const existing = cleanText(xmlDecode(raw));
    if (!used) { used = true; return `<a:t>${xmlEscape(value)}</a:t>`; }
    if (preserveDietSlot && /^(?:V|VN)$/.test(existing)) return `<a:t>${xmlEscape(diet)}</a:t>`;
    return "<a:t></a:t>";
  });
}

function replaceNameAndDescription(cellXml, item, prefix = "") {
  const paragraphs = [...cellXml.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)];
  if (!paragraphs.length) throw new Error(`The authoritative Dawson template has no editable text for ${item.name}.`);
  const first = paragraphs[0][0];
  const breakMatch = first.match(/<a:br\b[^>]*>[\s\S]*?<\/a:br>/);
  let firstReplacement;
  if (breakMatch) {
    const split = breakMatch.index + breakMatch[0].length;
    firstReplacement = replaceTextNodes(first.slice(0, split), `${prefix}${item.name}`, { diet: item.diet, preserveDietSlot: true }) + replaceTextNodes(first.slice(split), item.description);
  } else firstReplacement = replaceTextNodes(first, `${prefix}${item.name}`, { diet: item.diet, preserveDietSlot: true });
  let result = cellXml.replace(first, firstReplacement);
  if (!breakMatch && item.description) {
    const descriptionParagraph = paragraphs.slice(1).find(({ 0: paragraph }) => { const text = cleanText(textValues(paragraph).join(" ")); return text && !/\bcal\b|\$/.test(text); });
    if (descriptionParagraph) result = result.replace(descriptionParagraph[0], replaceTextNodes(descriptionParagraph[0], item.description));
  }
  return result;
}

function replaceMetrics(xml, item) {
  const nodes = [...String(xml).matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)];
  const values = nodes.map((match) => xmlDecode(match[1]));
  const replacements = new Map();
  const caloriesDisplay = cleanText(item.caloriesDisplay || (item.calories != null ? Math.round(item.calories) : "KCALS"));
  if (caloriesDisplay) {
    const calIndex = values.findIndex((value) => /\bcal\b/i.test(cleanText(value)));
    if (calIndex >= 0 && /\d.*\bcal\b|\bcal\b.*\d/i.test(cleanText(values[calIndex]))) replacements.set(calIndex, caloriesDisplay);
    else {
      for (let index = calIndex - 1; calIndex >= 0 && index >= 0; index -= 1) if (/\d/.test(values[index])) { replacements.set(index, caloriesDisplay); replacements.set(calIndex, ""); break; }
    }
  }
  const priceDisplay = cleanText(item.priceDisplay || (item.price != null ? `$${item.price.toFixed(2)}` : "PRICE"));
  if (priceDisplay) {
    const combined = values.findIndex((value) => /\$\s*\d/.test(value));
    if (combined >= 0) replacements.set(combined, priceDisplay);
    else { const dollar = values.findIndex((value) => cleanText(value) === "$"); const amount = values.findIndex((value, index) => index > dollar && /\d/.test(value)); if (dollar >= 0 && amount >= 0) { replacements.set(dollar, priceDisplay.startsWith("$") ? "$" : ""); replacements.set(amount, priceDisplay.replace(/^\$/, "")); } }
  }
  let index = -1;
  return String(xml).replace(/<a:t>([\s\S]*?)<\/a:t>/g, (match) => { index += 1; return replacements.has(index) ? `<a:t>${xmlEscape(replacements.get(index))}</a:t>` : match; });
}

function rewriteRow(rowXml, item, slot) {
  let cellIndex = 0; let firstCell = true;
  let result = rowXml.replace(/<a:tc\b[^>]*>([\s\S]*?)<\/a:tc>/g, (cell) => {
    cellIndex += 1;
    if (slot.cell && cellIndex !== slot.cell) return cell;
    let next = cell;
    if (firstCell) { next = replaceNameAndDescription(next, item, slot.prefix || ""); firstCell = false; }
    return replaceMetrics(next, item);
  });
  return result;
}

function replaceTableRow(slideXml, slot, item) {
  let foundTable = false; let foundRow = false;
  const result = slideXml.replace(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g, (frame) => {
    const name = frame.match(/<p:cNvPr\s+id="[^"]+"\s+name="([^"]*)"/)?.[1];
    if (name !== slot.table) return frame;
    foundTable = true; let rowIndex = 0;
    return frame.replace(/<a:tr\b[\s\S]*?<\/a:tr>/g, (row) => { rowIndex += 1; if (rowIndex !== slot.row) return row; foundRow = true; return rewriteRow(row, item, slot); });
  });
  if (!foundTable || !foundRow) throw new Error(`The authoritative Dawson template is missing slide ${slot.slide}, ${slot.table}, row ${slot.row}.`);
  return result;
}

function itemGroups(items) {
  const carvery = items.filter(({ station }) => station === "carvery"); const global = items.filter(({ station }) => station === "global");
  return { grill: items.filter(({ station }) => station === "grill"), salad: items.filter(({ station }) => station === "salad"), freshFive: items.filter(({ station }) => station === "freshFive"), soup: items.filter(({ station }) => station === "soup"), carveryEntree: carvery.filter(({ selectionType }) => /protein|entree|entrée/i.test(selectionType)), carverySide: carvery.filter(({ selectionType }) => !/protein|entree|entrée/i.test(selectionType)), globalEntree: global.filter(({ selectionType }) => /entree|entrée/i.test(selectionType)), globalSide: global.filter(({ selectionType }) => !/entree|entrée/i.test(selectionType)) };
}

function authoredRow(slideXml, slot) {
  const frame = [...String(slideXml).matchAll(/<p:graphicFrame>[\s\S]*?<\/p:graphicFrame>/g)]
    .map((match) => match[0])
    .find((candidate) => candidate.match(/<p:cNvPr\s+id="[^"]+"\s+name="([^"]*)"/)?.[1] === slot.table);
  return frame ? [...frame.matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)][slot.row - 1]?.[0] || "" : "";
}

function assignTemplateSlots(sourceSlides, groups) {
  const assignments = new Map();
  for (const [group, values] of Object.entries(groups)) {
    const slots = TABLE_SLOTS.filter((slot) => slot.group === group);
    const used = new Set();
    for (const slot of slots) {
      const authoredName = normalizeName(rowName(authoredRow(sourceSlides[slot.slide - 1], slot), slot.prefix, slot.cell));
      const matchIndex = values.findIndex((item, index) => !used.has(index) && normalizeName(item.name) === authoredName);
      if (matchIndex >= 0) { assignments.set(slot, values[matchIndex]); used.add(matchIndex); }
    }
    const remainingItems = values.filter((_item, index) => !used.has(index));
    const remainingSlots = slots.filter((slot) => !assignments.has(slot));
    remainingItems.forEach((item, index) => assignments.set(remainingSlots[index], item));
  }
  return assignments;
}

export function assertDawsonAuthoritativeTemplate(sourceSlides = []) {
  const required = [[0, ["Season’s", "Turkey Pomegranate Burger", "Apple Cobbler"]], [1, ["Warehouse Café", "Santa Fe Black Bean Burger", "Customize", "Ranch Dipping Sauce"]], [2, ["Warehouse 345 Salad", "Enhancements", "Chilled Herb Chicken"]], [3, ["Warehouse 345", "Quarter Chicken", "Monday – Friday"]], [4, ["Fresh 5", "Featured Items", "Monday – Friday"]], [5, ["Warehouse 345 Global", "Kachumber", "Monday, Thursday – Friday"]], [6, ["Warehouse 345 Soup", "Chicken Noodle", "Beef Chili", "Cup", "Bowl"]]];
  if (sourceSlides.length !== 7 || sourceSlides.some((slide) => !slide)) throw new Error("The authoritative Dawson template must contain exactly seven slides.");
  for (const [index, tokens] of required) { const text = cleanText(textValues(sourceSlides[index]).join(" ")); if (tokens.some((token) => !text.includes(cleanText(token)))) throw new Error(`The authoritative Dawson template content check failed on slide ${index + 1}.`); }
  return true;
}

export function applyDawsonTemplateSelections(sourceSlides = [], items = []) {
  assertDawsonAuthoritativeTemplate(sourceSlides); const groups = itemGroups(items);
  for (const [group, values] of Object.entries(groups)) { const capacity = TABLE_SLOTS.filter((slot) => slot.group === group).length; if (values.length > capacity) throw new Error(`The authoritative Dawson template has ${capacity} ${group} slot${capacity === 1 ? "" : "s"}, but ${values.length} selections were submitted.`); }
  const slides = [...sourceSlides];
  const assignments = assignTemplateSlots(sourceSlides, groups);
  for (const slot of TABLE_SLOTS) { const item = assignments.get(slot); if (item) slides[slot.slide - 1] = replaceTableRow(slides[slot.slide - 1], slot, item); }
  return slides;
}

export function dawsonOutputFileName(weekStart = "2026-12-07") {
  const start = new Date(`${weekStart}T12:00:00Z`); const end = new Date(start); end.setUTCDate(end.getUTCDate() + 4);
  const month = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(start);
  return `Dawson-menu-${month}-${start.getUTCDate()}-${end.getUTCDate()}-${end.getUTCFullYear()}.pptx`;
}
