import XLSX from "xlsx-js-style";
import { centricIdentity, centricCategoryKey } from "./ssmtCentricIds.js";
import { CENTRIC_TEMPLATE } from "./ssmtCentricTemplate.js";
import { resolveSsmtMenuPrices, resolveSsmtModifierPrices } from "./ssmtPricing.js";

const PLACEHOLDER = "[placeholder]";
const OPTIONAL_BLANK = "";


export const CENTRIC_EXPORT_SHEET_NAMES = [
  "Glossary",
  "Brand",
  "Menus",
  "Categories",
  "Items",
  "Modifier Groups",
  "Modifiers",
  "Relationships",
];

const BRAND_HEADERS = ["id", "name", "description", "is_active", "is_simplified_view", "frictionless_partner"];
const MENU_HEADERS = ["id", "name", "sequence", "name-fr", "name-es", "name-kvi"];
const CATEGORY_HEADERS = ["id", "name", "label", "is_active", "sequence", "name-fr", "name-es", "name-kvi"];
const ITEM_BASE_HEADERS = [
  "id",
  "unique_id",
  "posid",
  "name",
  "label",
  "name_on_kds",
  "name_on_receipt",
  "name_on_pos",
  "description",
  "price",
  "calories",
  "cost",
  "is_active",
  "barcode",
  "tags",
  "line_route",
  "reporting_category_primary",
  "reporting_category_secondary",
  "weight_unit",
  "weight_amount",
  "meal_value",
  "is_featured",
  "tax_tags",
  "tax_jwo_code",
  "tax_tag_code",
  "mrn",
  "name-fr",
  "name-es",
  "name-kvi",
  "description-fr",
  "description-es",
  "description-kvi",
];
const MODIFIER_BASE_HEADERS = [
  "id",
  "posid",
  "unique_id",
  "name",
  "label",
  "name_on_receipt",
  "name_on_kds",
  "name_on_pos",
  "description",
  "price",
  "calories",
  "cost",
  "is_active",
  "barcode",
  "tags",
  "line_route",
  "reporting_category_primary",
  "reporting_category_secondary",
  "weight_unit",
  "weight_amount",
  "price_for_none",
  "price_for_less",
  "price_for_more",
  "pre_surcharge",
  "post_surcharge",
  "tax_tags",
  "tax_tag_code",
  "mrn",
  "name-fr",
  "name-es",
  "name-kvi",
  "description-fr",
  "description-es",
  "description-kvi",
];
const MODIFIER_GROUP_HEADERS = ["id", "name", "label", "description", "is_active", "min", "max", "order_type", "limit", "sizing", "is_incremental", "name-fr", "name-es", "name-kvi"];
const RELATIONSHIP_HEADERS = ["Record Type", "Record Name", "Parent Name", "Record ID", "Parent ID", "Sequence"];

function cleanText(value) {
  return String(value ?? "").trim();
}

function requiredText(value) {
  const text = cleanText(value);
  if (!text || text.toLowerCase() === PLACEHOLDER) throw new Error("A required export name is blank. Complete it before export.");
  return text;
}

function optionalText(value) {
  return cleanText(value);
}

function centricName(value) {
  return requiredText(value).toUpperCase();
}

function priceText(value) {
  const text = cleanText(value);
  if (!text) return OPTIONAL_BLANK;
  return text.replace(/^\$/, "").replace(/,/g, "");
}

function areaHeaders(areaOrder = []) {
  return areaOrder.map((area) => `$$${area}`);
}

function areaValues(areaOrder = [], areaPrices = {}, fallback = "") {
  return areaOrder.map((area) => priceText(areaPrices?.[area] ?? (area === "SEA" ? fallback : "")));
}

function relatedModifierGroups(item, modifierGroups = []) {
  const itemGroupNames = item?.modifierGroups || [];
  return [...new Set(itemGroupNames.map((name) => {
    const ref = cleanText(name);
    if (!ref || /^n\s*\/\s*a$/i.test(ref)) return null;
    // Match only by exact id (fresh groups link by id) or exact name — mirrors the
    // SsmtTool badge fix (da8f91e). Substring matching was removed because it silently
    // attached template-artifact groups (names like "1", "NO", "FORCE", "Forced/Add/Remove?")
    // from the original seed import to unrelated items, injecting fabricated modifier
    // rows and literal placeholder text into the Centric export.
    const ids = modifierGroups.filter((group) => cleanText(group.id) === ref);
    const matches = ids.length ? ids : modifierGroups.filter((group) => !group.independentCopy && cleanText(group.name).toLowerCase() === ref.toLowerCase());
    if (matches.length !== 1) throw new Error(`${itemExportName(item)}: modifier group "${ref}" is ${matches.length ? "ambiguous (duplicate matches)" : "unresolved"}. Fix its mapping before export.`);
    return matches[0];
  }).filter(Boolean))];
}

function itemExportName(item = {}) {
  const name = cleanText(item.name);
  const label = cleanText(item.label);
  if (!name || /^new item$/i.test(name)) return requiredText(label);
  return name;
}

function uniqueByName(rows = []) {
  const seen = new Set();
  return rows.filter((row) => {
    const key = cleanText(row.name).toLowerCase();
    if (!key) throw new Error("An export record is missing its name.");
    if (seen.has(key)) throw new Error(`Duplicate export name "${row.name}". Centric name matching would be ambiguous.`);
    seen.add(key);
    return true;
  });
}

function selectedRowsWithCategories(selectedMenu = {}) {
  const rows = [];
  let activeCategory = "";
  let activeMenu = centricIdentity(selectedMenu,"Menus",selectedMenu.id).name || centricName(selectedMenu.centricMenuName || selectedMenu.name);
  const submenus = new Map((selectedMenu.items || []).filter((item) => item.recordType === "divider" && item.dividerKind === "submenu").map((item) => [item.id, centricName(item.title)]));
  (selectedMenu.items || []).forEach((item, index) => {
    if (item.recordType === "divider") {
      if (item.dividerKind === "submenu") {
        activeMenu = submenus.get(item.id);
        activeCategory = "";
        return;
      }
      activeCategory = centricName(item.title || "Items");
      return;
    }
    rows.push({
      item,
      index,
      categoryName: activeCategory || centricName(item.category || "Items"),
      menuNames: [...new Set([activeMenu, ...(item.additionalSubmenuIds || []).map((id) => {
        if (!submenus.has(id)) throw new Error(`${itemExportName(item)}: unresolved sub menu membership "${id}".`);
        return submenus.get(id);
      })])],
    });
  });
  return rows;
}

function appendSheet(workbook, name, rows) {
  const numberFields = new Set(["price", "calories", "cost", "sequence", "Sequence", "min", "max", "limit", "weight_amount", "meal_value", "price_for_none", "price_for_less", "price_for_more", "pre_surcharge", "post_surcharge"]);
  const boolFields = new Set(["is_active", "is_featured", "is_simplified_view", "is_incremental"]);
  const typedRows = rows.map((row, r) => row.map((value, c) => {
    if (!r || value === "" || value == null) return value;
    const field = rows[0][c];
    if (field === "calories" && /^n\s*\/\s*a$/i.test(String(value))) return "";
    if (boolFields.has(field)) return String(value).toLowerCase() === "true";
    if (numberFields.has(field) || field?.startsWith("$$")) {
      if (!/^-?\d+(?:\.\d+)?$/.test(String(value)) || !Number.isFinite(Number(value))) throw new Error(`${name} row ${r + 1}, ${field}: "${value}" is not a valid number.`);
      return Number(value);
    }
    return value;
  }));
  const sheet = XLSX.utils.aoa_to_sheet(typedRows);
  if (CENTRIC_TEMPLATE.columnWidths[name]) {
    sheet["!cols"] = [];
    for (const [first, last, width] of CENTRIC_TEMPLATE.columnWidths[name]) {
      for (let c = first; c <= last; c += 1) sheet["!cols"][c] = { width };
    }
  }
  for (const [address, cell] of Object.entries(sheet)) {
    if (address.startsWith("!")) continue;
    // Centric leaves the two tax-code headers and relationship Sequence unshaded.
    const col = XLSX.utils.decode_cell(address).c;
    const plain = ["tax_jwo_code", "tax_tag_code", "tax_tags"].includes(rows[0][col]) && ((name === "Items" && col >= 23) || (name === "Modifiers" && col >= 25));
    if (typeof cell.v === "number" && (rows[0][col] === "price" || rows[0][col]?.startsWith("$$"))) cell.z = "0.00";
    cell.s = structuredClone(XLSX.utils.decode_cell(address).r === 0 && !plain && !(name === "Relationships" && col === 5) ? CENTRIC_TEMPLATE.headerStyle : CENTRIC_TEMPLATE.bodyStyle);
  }
  XLSX.utils.book_append_sheet(workbook, sheet, name);
}

export function centricExportFileName(brandName) {
  const name = cleanText(brandName);
  return name ? `${name} SSMT Export.xlsx` : "SSMT Export.xlsx";
}

export function buildCentricExportWorkbook({ selectedMenu = {}, areaOrder = [], modifierGroups = [], priceBook = [] } = {}) {
  selectedMenu = resolveSsmtMenuPrices(selectedMenu, priceBook);
  modifierGroups = resolveSsmtModifierPrices(modifierGroups, priceBook);
  areaOrder = CENTRIC_TEMPLATE.areas;
  const workbook = XLSX.utils.book_new();
  const identity = (type, id) => centricIdentity(selectedMenu, type, id);
  const brand = identity("Brand",selectedMenu.id);
  const destination = identity("Menus",selectedMenu.id);
  const brandName = brand.name || requiredText(selectedMenu.name);
  const menuName = destination.name || centricName(selectedMenu.centricMenuName || selectedMenu.name);
  const itemRowsWithCategories = selectedRowsWithCategories(selectedMenu);
  const categories = [...new Set(itemRowsWithCategories.map(({ categoryName }) => categoryName))];
  // With no Centric IDs, a category name identifies one shared entity. Linking it
  // to different menus must not accidentally share all of its items with both.
  for (const category of categories) {
    const members = itemRowsWithCategories.filter((row) => row.categoryName === category);
    const membership = JSON.stringify([...members[0].menuNames].sort());
    if (members.some((row) => JSON.stringify([...row.menuNames].sort()) !== membership)) {
      throw new Error(`Category "${category}" has different sub menu memberships. Give separate categories distinct names before exporting by name.`);
    }
  }
  uniqueByName((selectedMenu.items || []).filter((item) => item.recordType === "divider" && item.dividerKind === "submenu").map((item) => ({ name: centricName(item.title) })));
  uniqueByName(itemRowsWithCategories.map(({ item }) => ({ name: itemExportName(item) })));
  const usedModifierGroups = uniqueByName([...new Set(itemRowsWithCategories.flatMap(({ item }) => relatedModifierGroups(item, modifierGroups)))]);
  const menus = [...new Set([
    ...(selectedMenu.items || []).filter((item) => item.recordType === "divider" && item.dividerKind === "submenu").map((item) => centricName(item.title)),
    ...itemRowsWithCategories.flatMap((row) => row.menuNames),
  ])];
  if (!menus.length) menus.push(menuName);
  if (selectedMenu.centricLink?.menuId === selectedMenu.id && (menus.length !== 1 || menus[0] !== menuName)) throw new Error("Centric-linked menus cannot change destination hierarchy. Review their ID mapping first.");
  for (const {item} of itemRowsWithCategories) {
    const linked=identity("Items",item.id);
    if(linked.id && linked.mrn !== cleanText(item.mrn)) throw new Error(`${itemExportName(item)}: MRN changed since Centric ID attachment. Review its mapping before export.`);
  }
  const modifiersById = new Map();
  const modifiersByName = new Map();
  for (const group of usedModifierGroups) for (const choice of group.choices || []) {
    const name = requiredText(choice.label || choice.name);
    const key = name.toLowerCase();
    // Compare exported content, not local choice IDs or price-selector metadata.
    const signature = JSON.stringify([optionalText(choice.description), priceText(choice.price ?? choice.priceSelector), optionalText(choice.calories), cleanText(choice.mrn), areaValues(areaOrder, choice.areaPrices, choice.price ?? choice.priceSelector)]);
    const existing = modifiersByName.get(key);
    if (existing && existing.signature !== signature) throw new Error(`Modifier "${name}" has conflicting values across groups. Resolve its mapping before export.`);
    const linked = identity("Modifiers",`${group.id}/${choice.id}`);
    if(linked.id && (linked.mrn || "") !== cleanText(choice.mrn)) throw new Error(`${name}: modifier MRN changed since Centric ID attachment.`);
    const prior=modifiersById.get(linked.id);
    if(linked.id && prior && (prior.name!==name || prior.signature!==signature)) throw new Error(`Modifier "${name}" has conflicting values or names for one Centric ID.`);
    if(linked.id)modifiersById.set(linked.id,{name,signature});
    if (existing && existing.linked.id !== linked.id) throw new Error(`Modifier "${name}" has conflicting destination IDs.`);
    if (!existing) modifiersByName.set(key, { choice, signature, linked });
  }
  const itemHeaders = [...ITEM_BASE_HEADERS, ...areaHeaders(areaOrder)];
  const modifierHeaders = [...MODIFIER_BASE_HEADERS, ...areaHeaders(areaOrder)];

  const glossary = structuredClone(CENTRIC_TEMPLATE.glossary);
  for (const [address, cell] of Object.entries(glossary)) {
    if (!address.startsWith("!")) cell.s = structuredClone(CENTRIC_TEMPLATE.styles[cell.s]);
  }
  glossary["!merges"] = CENTRIC_TEMPLATE.merges.map((range) => XLSX.utils.decode_range(range));
  glossary["!rows"] = CENTRIC_TEMPLATE.rows;
  glossary["!cols"] = [{ width: 15.36328125 }];
  XLSX.utils.book_append_sheet(workbook, glossary, "Glossary");
  appendSheet(workbook, "Brand", [
    BRAND_HEADERS,
    [brand.id || "", brandName, OPTIONAL_BLANK, brand.id ? "" : "TRUE", OPTIONAL_BLANK, OPTIONAL_BLANK],
  ]);
  appendSheet(workbook, "Menus", [
    MENU_HEADERS,
    ...menus.map((name, index) => [identity("Menus", selectedMenu.id).id || "", name, index + 1, "", "", ""]),
  ]);
  appendSheet(workbook, "Categories", [
    CATEGORY_HEADERS,
    ...categories.map((name, index) => [identity("Categories",centricCategoryKey(selectedMenu,name)).id || "", name, "", identity("Categories",centricCategoryKey(selectedMenu,name)).id ? "" : "TRUE", String(index + 1), "", "", ""]),
  ]);
  appendSheet(workbook, "Items", [
    itemHeaders,
    ...itemRowsWithCategories.map(({ item, categoryName }) => {
      const name = itemExportName(item);
      const label = requiredText(item.label || item.name);
      return [
        identity("Items",item.id).id || "",
        identity("Items",item.id).unique_id ?? "",
        identity("Items",item.id).posid ?? "",
        name,
        label,
        label,
        label,
        label,
        optionalText(item.description),
        priceText(item.seaPrice ?? item.price),
        optionalText(item.calories),
        OPTIONAL_BLANK,
        identity("Items",item.id).id ? "" : "TRUE",
        "",
        "",
        "",
        optionalText(item.category || "Food"),
        optionalText(item.secondaryCategory || item.reportingCategorySecondary),
        "",
        "",
        "",
        identity("Items",item.id).id ? "" : "FALSE",
        "",
        "",
        "",
        cleanText(item.mrn),
        "",
        "",
        "",
        "",
        "",
        "",
        ...areaValues(areaOrder, item.areaPrices, item.seaPrice ?? item.price),
      ];
    }),
  ]);
  appendSheet(workbook, "Modifier Groups", [
    MODIFIER_GROUP_HEADERS,
    ...usedModifierGroups.map((group) => [
      identity("Modifier Groups",group.id).id || "",
      requiredText(group.name),
      "",
      OPTIONAL_BLANK,
      identity("Modifier Groups",group.id).id ? "" : "TRUE",
      cleanText(group.minQty) || (identity("Modifier Groups",group.id).id ? "" : "0"),
      cleanText(group.maxQty) || "",
      "selection",
      "",
      "",
      identity("Modifier Groups",group.id).id ? "" : "FALSE",
      "",
      "",
      "",
    ]),
  ]);
  appendSheet(workbook, "Modifiers", [
    modifierHeaders,
    ...[...modifiersByName.values()].map(({ choice, linked }) => {
      const name = requiredText(choice.label || choice.name);
      return [
        linked.id || "",
        linked.posid ?? "",
        linked.unique_id ?? "",
        name,
        name,
        name,
        name,
        name,
        optionalText(choice.description),
        priceText(choice.price ?? choice.priceSelector),
        optionalText(choice.calories),
        OPTIONAL_BLANK,
        linked.id ? "" : "TRUE",
        "",
        "",
        "",
        "Food",
        "Modifier",
        "",
        "",
        linked.id ? "" : "0",
        linked.id ? "" : "0",
        linked.id ? "" : "0",
        priceText(choice.price ?? choice.priceSelector),
        priceText(choice.price ?? choice.priceSelector),
        "",
        "",
        cleanText(choice.mrn),
        "",
        "",
        "",
        "",
        "",
        "",
        ...areaValues(areaOrder, choice.areaPrices, choice.price ?? choice.priceSelector),
      ];
    }),
  ]);
  appendSheet(workbook, "Relationships", [
    RELATIONSHIP_HEADERS,
    ...menus.map((name, index) => ["Menu", name, brandName, identity("Menus",selectedMenu.id).id || "", brand.id || "", index]),
    ...menus.flatMap((parent) => categories.filter((category) => itemRowsWithCategories.some((row) => row.categoryName === category && row.menuNames.includes(parent))).map((name, index) => ["Category", name, parent, identity("Categories",centricCategoryKey(selectedMenu,name)).id || "", identity("Menus",selectedMenu.id).id || "", index])),
    ...itemRowsWithCategories.map(({ item, categoryName }, index) => ["Item", itemExportName(item), categoryName, identity("Items",item.id).id || "", identity("Categories",centricCategoryKey(selectedMenu,categoryName)).id || "", String(index)]),
    ...itemRowsWithCategories.flatMap(({ item }) => relatedModifierGroups(item, usedModifierGroups).map((group, index) => ["Modifier Group", requiredText(group.name), itemExportName(item), identity("Modifier Groups",group.id).id || "", identity("Items",item.id).id || "", String(index)])),
    ...usedModifierGroups.flatMap((group) => (group.choices || []).map((choice, index) => ["Modifier", requiredText(choice.label || choice.name), requiredText(group.name), identity("Modifiers",`${group.id}/${choice.id}`).id || "", identity("Modifier Groups",group.id).id || "", String(index)])),
  ]);

  return workbook;
}

export function downloadCentricExport({ selectedMenu, areaOrder, modifierGroups, priceBook }) {
  const workbook = buildCentricExportWorkbook({ selectedMenu, areaOrder, modifierGroups, priceBook });
  XLSX.writeFile(workbook, centricExportFileName(selectedMenu?.name), { themeXLSX: CENTRIC_TEMPLATE.theme });
}
