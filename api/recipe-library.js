import {compactWpRow} from '../src/features/menu-engineering/wpLibraryProjection.js';
import { Buffer } from "node:buffer";
import { gunzipSync } from "node:zlib";
import { getRecipeLibraryPhoto } from "../src/data/recipeLibraryAssets.js";
import { itemDescription, normalizeRecipeLibraryItem, recipeLibraryCategoryGroup, textValue } from "../src/features/recipe-database/recipeLibraryModel.js";
import { deriveSsmtOperatingRows, mergeSsmtRowsWithMenuWorksRows } from "../src/features/ssmt/ssmtDerivedMenuSource.js";
import { SSMT_WORKSPACE_RECORD_ID, workspaceFromRecord } from "../src/features/ssmt/ssmtWorkspaceStorage.js";

const DEFAULT_SUPABASE_URL = "https://pzilyzqhatthctgsjwtt.supabase.co";
const SUPABASE_BATCH_SIZE = 250;
const SUPABASE_READ_PAGE_SIZE = 1000;
const DEFAULT_SUPABASE_TIMEOUT_MS = 15000;
const SSMT_WORKSPACE_ENCODING = "gzip-base64-json-v1";
// SSMT is meant to eventually author Menu Library directly, but that wiring is not yet
// authorized (Tyler, 2026-09-04 and reaffirmed 2026-09-16): SSMT should not populate Menu
// Library until he explicitly turns this on. See ARCHITECTURE_RULES.md / AI_HANDOFF.md.
const ENABLE_SSMT_MENU_LIBRARY_SYNC = false;
const DOCUMENT_BUCKETS = {
  "item-photo": "item-photos",
  "plating-guide": "plating-guides",
  "recipe-file": "recipe-files",
};
let menuWorksFallbackRowsPromise = null;

async function loadMenuWorksFallbackRows() {
  if (!menuWorksFallbackRowsPromise) {
    menuWorksFallbackRowsPromise = import("../src/data/menuItems.json", { with: { type: "json" } })
      .then((module) => (Array.isArray(module.default) ? module.default : []));
  }
  return menuWorksFallbackRowsPromise;
}

function cleanUrl(value = "") {
  return String(value || "").trim().replace(/\/+$/, "");
}

function getSupabaseServerConfig() {
  const url = cleanUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL);
  const key = String(
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();
  return { url, key, configured: Boolean(url && key) };
}

function getAdminCode() {
  return String(process.env.RECIPE_LIBRARY_ADMIN_CODE || process.env.MENUWORKS_IMPORT_INITIATION_CODE || "410410").trim();
}

function supabaseTimeoutMs() {
  const value = Number(process.env.SUPABASE_API_TIMEOUT_MS || DEFAULT_SUPABASE_TIMEOUT_MS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_SUPABASE_TIMEOUT_MS;
}

function requestBody(req) {
  if (!req.body) return {};
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return req.body;
}

function isAuthorized(req, body = requestBody(req)) {
  const expected = getAdminCode();
  const provided = String(req.headers["x-admin-code"] || body?.adminCode || req.query.adminCode || "").trim();
  return Boolean(expected && provided && provided === expected);
}

async function supabaseFetch(path, options = {}) {
  const config = getSupabaseServerConfig();
  if (!config.configured) {
    const error = new Error("Supabase server key is not configured yet.");
    error.status = 503;
    throw error;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), supabaseTimeoutMs());
  let response;
  try {
    response = await fetch(`${config.url}/rest/v1/${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      const timeoutError = new Error("Supabase API request timed out.");
      timeoutError.status = 504;
      timeoutError.fallbackRecommended = true;
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(payload?.message || payload?.error || `Supabase API error ${response.status}`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

async function supabaseStorageFetch(path, options = {}) {
  const config = getSupabaseServerConfig();
  if (!config.configured) {
    const error = new Error("Supabase server key is not configured yet.");
    error.status = 503;
    throw error;
  }

  const response = await fetch(`${config.url}/storage/v1/${path}`, {
    ...options,
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  const payload = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(payload?.message || payload?.error || `Supabase Storage error ${response.status}`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}

function coveragePct(value, total) {
  return total ? Math.round((value / total) * 100) : 0;
}

function menuName(row) {
  return textValue(row, "menu") || "No menu assigned";
}

function nullableInteger(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.round(number) : null;
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(number) ? number : null;
}

function activeDocumentsForRow(row = {}) {
  return Array.isArray(row.recipe_documents)
    ? row.recipe_documents.filter((document) => document?.is_active !== false)
    : [];
}

function hasAttachedPhoto(row = {}) {
  return Boolean(getRecipeLibraryPhoto(row) || activeDocumentsForRow(row).some((document) => document.document_type === "item-photo"));
}

function recipeItemToRow(row = {}) {
  const recipeDocuments = activeDocumentsForRow(row);
  if (row.source_payload && typeof row.source_payload === "object" && Object.keys(row.source_payload).length) {
    return {
      ...row.source_payload,
      id: row.source_payload.id ?? row.source_row_id ?? row.item_key,
      item_key: row.item_key,
      recipeDocuments,
      dataSource: row.source_system || row.source_payload.dataSource || "supabase-recipe-library",
    };
  }
  return {
    id: row.source_row_id || row.item_key,
    item_key: row.item_key,
    mrn: row.mrn,
    menu: row.menu,
    station: row.station,
    meal: row.meal,
    category: row.category,
    recipeCategory: row.recipe_category,
    recipeName: row.recipe_name,
    displayName: row.display_name,
    shortName: row.short_name,
    item: row.display_name,
    enticingDescription: row.description,
    ingredients: row.ingredients,
    ingredientsCommonName: row.ingredients_common_name,
    menuItemNotes: row.menu_item_notes,
    portion: row.portion,
    portionOz: row.portion_oz,
    price: row.price,
    trueCost: row.true_cost,
    calories: row.calories,
    protein_g: row.protein_g,
    sodium_mg: row.sodium_mg,
    carbs_g: row.carbs_g,
    fiber_g: row.fiber_g,
    sugars_g: row.sugars_g,
    added_sugars_g: row.added_sugars_g,
    total_fat_g: row.total_fat_g,
    saturated_fat_g: row.saturated_fat_g,
    trans_fat_g: row.trans_fat_g,
    cholesterol_mg: row.cholesterol_mg,
    potassium_mg: row.potassium_mg,
    calcium_mg: row.calcium_mg,
    iron_mg: row.iron_mg,
    allergens: row.allergens || [],
    allergenSummary: row.allergen_summary,
    allergenDetails: row.allergen_details || {},
    veganTag: row.vegan_tag,
    vegetarianTag: row.vegetarian_tag,
    compassFit: row.compass_fit,
    ghgEmissions: row.ghg_emissions,
    dataSource: row.source_system || "supabase-recipe-library",
    sourceFileName: row.source_file_name,
    sourceTruthName: row.source_truth_name,
    menuWorksDescription: row.menuworks_description,
    primaryDescriptionSource: row.primary_description_source,
    effectiveDate: row.effective_date,
    effectiveNote: row.effective_note,
    stationStatus: row.station_status,
    nutrition: row.nutrition_payload || {},
    menuWorksRaw: row.menuworks_raw || {},
    recipeDocuments,
  };
}

function recipeItemPayload(row = {}) {
  const item = normalizeRecipeLibraryItem(row);
  return {
    item_key: item.item_key,
    mrn: item.mrn || "",
    source_row_id: item.source_row_id == null ? "" : String(item.source_row_id),
    menu: item.menu || "",
    station: item.station || "",
    meal: item.meal || "",
    category: item.category || "",
    recipe_category: item.recipe_category || "",
    recipe_name: item.recipe_name || "",
    display_name: item.display_name || "Unnamed item",
    short_name: item.short_name || "",
    description: item.description || "",
    ingredients: item.ingredients || "",
    ingredients_common_name: item.ingredients_common_name || "",
    menu_item_notes: item.menu_item_notes || "",
    portion: item.portion || "",
    portion_oz: item.portion_oz,
    price: item.price,
    true_cost: item.true_cost,
    calories: nullableInteger(item.calories),
    protein_g: item.protein_g,
    sodium_mg: item.sodium_mg,
    carbs_g: item.carbs_g,
    fiber_g: item.fiber_g,
    sugars_g: item.sugars_g,
    added_sugars_g: item.added_sugars_g,
    total_fat_g: item.total_fat_g,
    saturated_fat_g: item.saturated_fat_g,
    trans_fat_g: item.trans_fat_g,
    cholesterol_mg: item.cholesterol_mg,
    potassium_mg: item.potassium_mg,
    calcium_mg: item.calcium_mg,
    iron_mg: item.iron_mg,
    serving_size: item.serving_size || "",
    allergens: item.allergens || [],
    allergen_summary: item.allergen_summary || "",
    allergen_details: item.allergen_details || {},
    vegan_tag: item.vegan_tag || "",
    vegetarian_tag: item.vegetarian_tag || "",
    compass_fit: item.compass_fit || "",
    ghg_emissions: item.ghg_emissions || "",
    source_system: item.source_system || "menuworks",
    source_data_version: item.source_data_version || "",
    source_file_name: item.source_file_name || "",
    source_truth_name: item.source_truth_name || "",
    menuworks_description: item.menuworks_description || "",
    primary_description_source: item.primary_description_source || "",
    effective_date: item.effective_date || null,
    effective_note: item.effective_note || "",
    station_status: item.station_status || "",
    nutrition_payload: item.nutrition_payload || {},
    menuworks_raw: item.menuworks_raw || {},
    source_payload: row || {},
    visible_in_library: true,
    last_verified_at: new Date().toISOString(),
  };
}

// Scoped read for the same visible Menu Library records used by the app.
// No private documents, bulk recipe exports, or mutations are requested.
export async function readTransferMenuRecipeIdentity(mrn) {
  if (!/^[0-9]+(?:[.][0-9]+)?$/.test(String(mrn))) return {status:"not-found",rows:[]};
  try {
    const params = new URLSearchParams({select:"mrn,menu,portion,ingredients,source_payload,source_data_version",mrn:"eq."+mrn,visible_in_library:"eq.true",limit:"100"});
    const payload = await supabaseFetch("recipe_items?"+params.toString());
    if (!Array.isArray(payload) || payload.length >= 100) return {status:"unavailable",rows:[]};
    const rows = payload.filter(row=>String(row.mrn)===String(mrn)).map(row=>({
      mrn:row.mrn,menu:row.menu,portion:row.portion || row.source_payload?.portion || "",
      yield:row.source_payload?.yield ?? null, ingredientIdentity:row.ingredients || "",
      revision:row.source_payload?.recipeRevision || row.source_data_version || "",
    }));
    return {status:rows.length ? "live" : "not-found", rows};
  } catch { return {status:"unavailable",rows:[]}; }
}

async function loadSupabaseRecipeRows({includeDocuments=true}={}) {
  try {
    const rows = [];
    for (let offset = 0; offset < 50000; offset += SUPABASE_READ_PAGE_SIZE) {
      const params = new URLSearchParams({
        select: "item_key,source_row_id,source_system,source_payload",
        visible_in_library: "eq.true",
        order: "menu.asc,station.asc,display_name.asc",
      });
      const page = await supabaseFetch(`recipe_items?${params.toString()}`, {
        headers: {
          "Range-Unit": "items",
          Range: `${offset}-${offset + SUPABASE_READ_PAGE_SIZE - 1}`,
        },
      });
      let pageRows = Array.isArray(page) ? page : [];
      // Current imports carry the complete row in source_payload. Avoid transferring
      // duplicated raw/normalized columns; retain full-column compatibility for legacy rows.
      if (pageRows.some((row) => !row.source_payload || !Object.keys(row.source_payload).length)) {
        params.set("select", "*");
        const legacyPage = await supabaseFetch(`recipe_items?${params.toString()}`, {
          headers: { "Range-Unit": "items", Range: `${offset}-${offset + SUPABASE_READ_PAGE_SIZE - 1}` },
        });
        pageRows = Array.isArray(legacyPage) ? legacyPage : [];
      }
      rows.push(...pageRows);
      if (pageRows.length < SUPABASE_READ_PAGE_SIZE) break;
    }
    let documents = [];
    try {
      if(includeDocuments) documents = await loadSupabaseRecipeDocuments();
    } catch {
      documents = [];
    }
    return { ok: true, rows: attachDocumentsToRows(rows, documents), source: "supabase-recipe-items" };
  } catch (error) {
    return { ok: false, rows: [], source: "server-menuworks-json", message: error.message || "Supabase Recipe Library unavailable." };
  }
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
    return {
      ...metadata,
      ...JSON.parse(gunzipSync(Buffer.from(record.compressedWorkspace, "base64")).toString("utf8")),
    };
  } catch {
    return record;
  }
}

function appRecordToWorkspaceRecord(row = {}) {
  const payload = expandSsmtWorkspaceRecord(row.record_payload || {});
  return {
    ...payload,
    __supabaseRecordId: row.record_id,
    __supabaseUpdatedAt: row.updated_at || "",
    __supabaseRetainUntil: row.retain_until || "",
  };
}

async function loadSsmtOperatingRows() {
  try {
    const params = new URLSearchParams({
      select: "record_id,updated_at,retain_until,record_payload",
      tool: "eq.rotation",
      record_id: `eq.${SSMT_WORKSPACE_RECORD_ID}`,
      limit: "1",
    });
    const rows = await supabaseFetch(`app_records?${params.toString()}`);
    const record = Array.isArray(rows) ? rows[0] : null;
    const workspace = workspaceFromRecord(appRecordToWorkspaceRecord(record));
    return {
      ok: true,
      rows: deriveSsmtOperatingRows(workspace || {}),
      message: workspace ? "Loaded IT-complete SSMT operating rows." : "No shared SSMT workspace record was found.",
    };
  } catch (error) {
    return {
      ok: false,
      rows: [],
      message: error.message || "SSMT operating rows could not be loaded.",
    };
  }
}

function postgrestQuotedList(values = []) {
  return values
    .map((value) => `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`)
    .join(",");
}

async function loadSupabaseRecipeItemRefs({ visibleOnly = true } = {}) {
  const refs = [];
  for (let offset = 0; offset < 50000; offset += SUPABASE_READ_PAGE_SIZE) {
    const params = new URLSearchParams({
      select: "item_key,menu",
    });
    if (visibleOnly) params.set("visible_in_library", "eq.true");
    const page = await supabaseFetch(`recipe_items?${params.toString()}`, {
      headers: {
        "Range-Unit": "items",
        Range: `${offset}-${offset + SUPABASE_READ_PAGE_SIZE - 1}`,
      },
    });
    const pageRows = Array.isArray(page) ? page : [];
    pageRows.forEach((row) => {
      if (row?.item_key) refs.push({ itemKey: row.item_key, menu: row.menu || "" });
    });
    if (pageRows.length < SUPABASE_READ_PAGE_SIZE) break;
  }
  return refs;
}

function sameStringSet(left = [], right = []) {
  const a = [...new Set(left.map(String))].sort();
  const b = [...new Set(right.map(String))].sort();
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

async function guardedStaleSupabaseRecipeItemKeys(activeItemKeys = new Set(), menuScope = [], expectedCurrentKeys = []) {
  const scopedMenus = new Set(menuScope.filter(Boolean));
  const currentRefs = (await loadSupabaseRecipeItemRefs({ visibleOnly: false })).filter((ref) => scopedMenus.has(ref.menu));
  const currentKeys = currentRefs.map(({ itemKey }) => itemKey);
  if (!sameStringSet(currentKeys, expectedCurrentKeys)) {
    const error = new Error("The Recipe Library menu scope changed after the replacement was prepared. Refresh the snapshot before retrying.");
    error.status = 409;
    error.payload = { expectedCount: new Set(expectedCurrentKeys).size, currentCount: new Set(currentKeys).size };
    throw error;
  }
  return currentKeys.filter((itemKey) => !activeItemKeys.has(itemKey));
}

async function deleteRecipeItemsByKey(staleKeys = []) {
  for (let index = 0; index < staleKeys.length; index += 100) {
    const batch = staleKeys.slice(index, index + 100);
    await supabaseFetch(`recipe_items?item_key=in.(${postgrestQuotedList(batch)})`, {
      method: "DELETE",
      headers: { Prefer: "return=minimal" },
    });
  }
}

async function hideStaleSupabaseRecipeItems(activeItemKeys = new Set(), menuScope = []) {
  const currentRefs = await loadSupabaseRecipeItemRefs();
  const scopedMenus = new Set(menuScope.filter(Boolean));
  const staleKeys = currentRefs
    .filter((ref) => !scopedMenus.size || scopedMenus.has(ref.menu))
    .filter((ref) => !activeItemKeys.has(ref.itemKey))
    .map((ref) => ref.itemKey);
  for (let index = 0; index < staleKeys.length; index += 100) {
    const batch = staleKeys.slice(index, index + 100);
    await supabaseFetch(`recipe_items?item_key=in.(${postgrestQuotedList(batch)})`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        visible_in_library: false,
        last_verified_at: new Date().toISOString(),
      }),
    });
  }
  return staleKeys.length;
}

async function writeRecipeRowsToSupabase(sourceRows = [], menuScope = [], options = {}) {
  const rows = sourceRows.map(recipeItemPayload);
  const activeItemKeys = new Set(rows.map((row) => row.item_key).filter(Boolean));
  const deletedKeys = options.replaceMissing
    ? await guardedStaleSupabaseRecipeItemKeys(activeItemKeys, menuScope, options.expectedCurrentKeys || [])
    : [];
  for (let index = 0; index < rows.length; index += SUPABASE_BATCH_SIZE) {
    const batch = rows.slice(index, index + SUPABASE_BATCH_SIZE);
    await supabaseFetch("recipe_items?on_conflict=item_key", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify(batch),
    });
  }
  if (options.replaceMissing) {
    await deleteRecipeItemsByKey(deletedKeys);
    return { rowsWritten: rows.length, rowsHidden: 0, rowsDeleted: deletedKeys.length, deletedKeys, activeItemKeys };
  }
  const rowsHidden = await hideStaleSupabaseRecipeItems(activeItemKeys, menuScope);
  return { rowsWritten: rows.length, rowsHidden, rowsDeleted: 0, deletedKeys: [], activeItemKeys };
}

function attachDocumentsToRows(rows = [], documents = []) {
  const documentsByKey = new Map();
  documents.forEach((document) => {
    if (!document?.item_key) return;
    const current = documentsByKey.get(document.item_key) || [];
    current.push(document);
    documentsByKey.set(document.item_key, current);
  });
  return rows.map((row) => recipeItemToRow({ ...row, recipe_documents: documentsByKey.get(row.item_key) || [] }));
}

function encodeStoragePath(path = "") {
  return String(path).split("/").map((part) => encodeURIComponent(part)).join("/");
}

function absoluteSignedUrl(path = "") {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  const config = getSupabaseServerConfig();
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${config.url}/storage/v1${normalized}`;
}

async function addSignedUrlToDocument(document) {
  if (!document?.storage_bucket || !document?.storage_path) return document;
  try {
    const payload = await supabaseStorageFetch(`object/sign/${document.storage_bucket}/${encodeStoragePath(document.storage_path)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expiresIn: 60 * 60 }),
    });
    const signedPath = payload?.signedURL || payload?.signedUrl || payload?.signed_url || "";
    return { ...document, signed_url: absoluteSignedUrl(signedPath) };
  } catch {
    return document;
  }
}

async function loadSupabaseRecipeDocuments(itemKey = "") {
  const rows = [];
  for (let offset = 0; offset < 50000; offset += SUPABASE_READ_PAGE_SIZE) {
    const params = new URLSearchParams({
      select: "*",
      is_active: "eq.true",
      order: "uploaded_at.desc",
    });
    if (itemKey) params.set("item_key", `eq.${itemKey}`);
    const page = await supabaseFetch(`recipe_item_documents?${params.toString()}`, {
      headers: {
        "Range-Unit": "items",
        Range: `${offset}-${offset + SUPABASE_READ_PAGE_SIZE - 1}`,
      },
    });
    const pageRows = Array.isArray(page) ? page : [];
    rows.push(...pageRows);
    if (itemKey || pageRows.length < SUPABASE_READ_PAGE_SIZE) break;
  }
  return Promise.all(rows.map(addSignedUrlToDocument));
}

function buildQuality(rows = []) {
  const total = rows.length;
  const priced = rows.filter((row) => row.price != null && row.price > 0).length;
  const costed = rows.filter((row) => row.trueCost != null).length;
  const described = rows.filter((row) => itemDescription(row) !== "No description loaded yet.").length;
  const allergenRows = rows.filter((row) => row.allergens?.length || row.allergenSummary || Object.values(row.allergenDetails || {}).some(Boolean)).length;
  const photoRows = rows.filter(hasAttachedPhoto).length;

  return {
    total,
    priced,
    costed,
    described,
    allergenRows,
    photoRows,
    missingPhotoRows: Math.max(0, total - photoRows),
    priceCoverage: coveragePct(priced, total),
    costCoverage: coveragePct(costed, total),
    descriptionCoverage: coveragePct(described, total),
    allergenCoverage: coveragePct(allergenRows, total),
    photoCoverage: coveragePct(photoRows, total),
  };
}

function buildMenuSummaries(rows = []) {
  const grouped = new Map();
  rows.forEach((row) => {
    const key = menuName(row);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(row);
  });

  return Array.from(grouped.entries())
    .map(([menu, menuRows]) => ({
      menu,
      count: menuRows.length,
      categories: Array.from(new Set(menuRows.map((row) => recipeLibraryCategoryGroup(row)).filter(Boolean))).length,
      quality: buildQuality(menuRows),
    }))
    .sort((a, b) => a.menu.localeCompare(b.menu));
}

function sendJson(res, status, payload) {
  res.status(status).json(payload);
}

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    sendJson(res, 405, { ok: false, message: "Recipe Library only supports read and protected backfill requests." });
    return;
  }

  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=3600");

  if (req.method === "POST") {
    await handlePost(req, res);
    return;
  }

  await handleGet(req, res);
}

async function handleGet(req, res) {
  const wpView=req.query.view==='wp'&&req.query.scope==='all';
  const [supabaseRead, ssmtRead] = await Promise.all([
    loadSupabaseRecipeRows({includeDocuments:!wpView}),
    ENABLE_SSMT_MENU_LIBRARY_SYNC ? loadSsmtOperatingRows() : Promise.resolve({ ok: true, rows: [], message: "" }),
  ]);
  const usesSupabaseRows = supabaseRead.ok && supabaseRead.rows.length;
  if (!usesSupabaseRows) res.setHeader("Cache-Control", "private, no-store");
  const baseRows = usesSupabaseRows ? supabaseRead.rows : await loadMenuWorksFallbackRows();
  const rows = ssmtRead.rows.length ? mergeSsmtRowsWithMenuWorksRows(baseRows, ssmtRead.rows) : baseRows;
  const sourceBase = usesSupabaseRows ? supabaseRead.source : "server-menuworks-json";
  const source = ssmtRead.rows.length ? `${sourceBase}+ssmt-derived` : sourceBase;
  const scope = String(req.query.scope || "summary").toLowerCase();
  const menus = buildMenuSummaries(rows);
  const summary = buildQuality(rows);
  const fallbackMessage = [
    supabaseRead.ok ? "" : supabaseRead.message,
    ssmtRead.ok ? "" : ssmtRead.message,
  ].filter(Boolean).join(" ");

  if (scope === "summary") {
    sendJson(res, 200, {
      ok: true,
      source,
      scope,
      menus,
      summary,
      ssmtDerivedRows: ssmtRead.rows.length,
      fallbackMessage,
    });
    return;
  }

  if (scope === "menu") {
    const requestedMenu = String(req.query.menu || menus[0]?.menu || "");
    const selectedMenu = menus.some((entry) => entry.menu === requestedMenu) ? requestedMenu : menus[0]?.menu || "";
    const menuRows = selectedMenu ? rows.filter((row) => menuName(row) === selectedMenu) : [];
    sendJson(res, 200, {
      ok: true,
      source,
      scope,
      menus,
      summary,
      selectedMenu,
      selectedSummary: buildQuality(menuRows),
      rows: menuRows,
      ssmtDerivedRows: ssmtRead.rows.length,
      fallbackMessage,
    });
    return;
  }

  if (scope === "all") {
    sendJson(res, 200, {
      ok: true,
      source,
      scope,
      menus,
      summary,
      rows:wpView?rows.map(compactWpRow):rows,
      ssmtDerivedRows: ssmtRead.rows.length,
      fallbackMessage,
    });
    return;
  }

  sendJson(res, 400, { ok: false, message: `Unsupported Recipe Library scope: ${scope}` });
}

async function handlePost(req, res) {
  const body = requestBody(req);
  const action = String(body?.action || "").trim();

  if (action === "updateRecipeItem") {
    await handleUpdateRecipeItem(req, res, body);
    return;
  }

  if (action === "uploadRecipeDocument") {
    await handleUploadRecipeDocument(req, res, body);
    return;
  }

  if (action === "acceptMenuWorksImport") {
    await handleAcceptMenuWorksImport(req, res, body);
    return;
  }

  if (action === "auditRecipeMenuScope") {
    await handleAuditRecipeMenuScope(req, res, body);
    return;
  }

  if (action !== "backfillRecipeItems") {
    sendJson(res, 400, { ok: false, message: "Unsupported Recipe Library action." });
    return;
  }

  if (!isAuthorized(req, body)) {
    sendJson(res, 401, { ok: false, message: "Recipe Library backfill requires the admin code." });
    return;
  }

  try {
    const sourceRows = Array.isArray(body?.rows) && body.rows.length ? body.rows : await loadMenuWorksFallbackRows();
    const menuScope = Array.from(new Set(sourceRows.map((row) => row?.menu).filter(Boolean)));
    const { rowsWritten, rowsHidden } = await writeRecipeRowsToSupabase(sourceRows, menuScope);

    sendJson(res, 200, {
      ok: true,
      source: "supabase-recipe-items",
      message: `Backfilled ${rowsWritten.toLocaleString()} Recipe Library rows to Supabase and hid ${rowsHidden.toLocaleString()} stale rows.`,
      rowsWritten,
      rowsHidden,
      menus: buildMenuSummaries(sourceRows).length,
    });
  } catch (error) {
    sendJson(res, error.status || 500, {
      ok: false,
      source: "supabase-recipe-items",
      message: error.message || "Recipe Library Supabase backfill failed.",
      detail: error.payload || null,
    });
  }
}

async function handleAuditRecipeMenuScope(req, res, body) {
  if (!isAuthorized(req, body)) {
    sendJson(res, 401, { ok: false, message: "Auditing a Recipe Library menu scope requires the admin code." });
    return;
  }

  const menu = String(body?.menu || "").trim();
  if (!menu) {
    sendJson(res, 400, { ok: false, message: "Recipe Library menu-scope audit needs an exact menu name." });
    return;
  }

  try {
    const params = new URLSearchParams({
      select: "item_key,mrn,menu,station,display_name,visible_in_library,source_data_version,source_file_name,updated_at",
      menu: `eq.${menu}`,
      order: "item_key.asc",
    });
    const rows = await supabaseFetch(`recipe_items?${params.toString()}`);
    const normalizedRows = Array.isArray(rows) ? rows : [];
    const visibleCount = normalizedRows.filter((row) => row?.visible_in_library !== false).length;

    sendJson(res, 200, {
      ok: true,
      source: "supabase-recipe-items",
      menu,
      count: normalizedRows.length,
      visibleCount,
      hiddenCount: normalizedRows.length - visibleCount,
      rows: normalizedRows,
    });
  } catch (error) {
    sendJson(res, error.status || 500, {
      ok: false,
      source: "supabase-recipe-items",
      message: error.message || "Recipe Library menu-scope audit failed.",
      detail: error.payload || null,
    });
  }
}

async function handleAcceptMenuWorksImport(req, res, body) {
  if (!isAuthorized(req, body)) {
    sendJson(res, 401, { ok: false, message: "Accepting a MenuWorks import requires the admin code." });
    return;
  }

  try {
    const sourceRows = Array.isArray(body?.rows) ? body.rows : [];
    const menuScope = Array.isArray(body?.importedMenuNames)
      ? body.importedMenuNames.map((menu) => String(menu || "").trim()).filter(Boolean)
      : Array.from(new Set(sourceRows.map((row) => row?.menu).filter(Boolean)));
    if (!sourceRows.length || !menuScope.length) {
      sendJson(res, 400, { ok: false, message: "Accepted import needs parsed rows and at least one menu scope." });
      return;
    }

    const importBatch = {
      ...(body?.importBatch || {}),
      acceptedAt: new Date().toISOString(),
      rowCount: sourceRows.length,
      menuCount: menuScope.length,
    };
    const replaceMissing = body?.replaceMissing === true;
    if (replaceMissing && String(body?.replacementAuthority || "").trim() !== "authoritative-complete-menu-set") {
      sendJson(res, 400, { ok: false, message: "A hard menu replacement requires explicit authoritative-complete-menu-set authority." });
      return;
    }
    const expectedCurrentKeys = Array.isArray(body?.expectedCurrentKeys) ? body.expectedCurrentKeys.map(String) : [];
    if (replaceMissing && !expectedCurrentKeys.length) {
      sendJson(res, 400, { ok: false, message: "A hard menu replacement requires the exact pre-change item-key snapshot." });
      return;
    }
    const { rowsWritten, rowsHidden, rowsDeleted, deletedKeys } = await writeRecipeRowsToSupabase(sourceRows, menuScope, { replaceMissing, expectedCurrentKeys });

    sendJson(res, 200, {
      ok: true,
      source: "supabase-recipe-items",
      message: `Accepted import batch ${importBatch.id || "MenuWorks"}: wrote ${rowsWritten.toLocaleString()} rows, hid ${rowsHidden.toLocaleString()} stale rows, and deleted ${rowsDeleted.toLocaleString()} explicitly removed rows in ${menuScope.length.toLocaleString()} menus.`,
      rowsWritten,
      rowsHidden,
      rowsDeleted,
      deletedKeys,
      menus: menuScope.length,
      importBatch,
    });
  } catch (error) {
    sendJson(res, error.status || 500, {
      ok: false,
      source: "supabase-recipe-items",
      message: error.message || "MenuWorks import accept failed.",
      detail: error.payload || null,
    });
  }
}

async function getRecipeItemRecord(itemKey) {
  const params = new URLSearchParams({
    select: "*",
    item_key: `eq.${itemKey}`,
    limit: "1",
  });
  const rows = await supabaseFetch(`recipe_items?${params.toString()}`);
  return Array.isArray(rows) ? rows[0] : null;
}

async function handleUpdateRecipeItem(req, res, body) {
  try {
    const itemKey = String(body?.itemKey || "").trim();
    if (!itemKey) {
      sendJson(res, 400, { ok: false, message: "Recipe item update needs an item key." });
      return;
    }
    const current = await getRecipeItemRecord(itemKey);
    if (!current) {
      sendJson(res, 404, { ok: false, message: "Recipe item was not found in Supabase." });
      return;
    }

    const patch = body?.patch || {};
    const displayName = String(patch.display_name ?? current.display_name ?? "Unnamed item").trim() || "Unnamed item";
    const description = String(patch.description ?? current.description ?? "").trim();
    const allergenSummary = String(patch.allergen_summary ?? current.allergen_summary ?? "").trim();
    const calories = nullableInteger(patch.calories);
    const proteinG = nullableNumber(patch.protein_g);
    const price = nullableNumber(patch.price);
    const trueCost = nullableNumber(patch.true_cost);
    const sourcePayload = {
      ...(current.source_payload || {}),
      displayName,
      item: displayName,
      enticingDescription: description,
      allergenSummary,
      calories,
      protein_g: proteinG,
      price,
      trueCost,
      updatedFromRecipeLibrary: true,
      recipeLibraryUpdatedAt: new Date().toISOString(),
    };

    const params = new URLSearchParams({ item_key: `eq.${itemKey}` });
    const updated = await supabaseFetch(`recipe_items?${params.toString()}`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        display_name: displayName,
        description,
        allergen_summary: allergenSummary,
        calories,
        protein_g: proteinG,
        price,
        true_cost: trueCost,
        source_payload: sourcePayload,
        last_verified_at: new Date().toISOString(),
      }),
    });
    const updatedRecord = Array.isArray(updated) ? updated[0] : updated;
    const documents = await loadSupabaseRecipeDocuments(itemKey).catch(() => []);
    sendJson(res, 200, {
      ok: true,
      source: "supabase-recipe-items",
      message: "Recipe Library card saved to Supabase.",
      row: recipeItemToRow({ ...updatedRecord, recipe_documents: documents }),
    });
  } catch (error) {
    sendJson(res, error.status || 500, {
      ok: false,
      source: "supabase-recipe-items",
      message: error.message || "Recipe Library card save failed.",
      detail: error.payload || null,
    });
  }
}

function sanitizePathPart(value = "") {
  return String(value || "file")
    .trim()
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 140) || "file";
}

function base64ToBuffer(value = "") {
  const raw = String(value || "");
  const [, data = raw] = raw.includes(",") ? raw.split(",", 2) : ["", raw];
  return Buffer.from(data, "base64");
}

async function nextDocumentVersion(itemKey, documentType) {
  const params = new URLSearchParams({
    select: "id",
    item_key: `eq.${itemKey}`,
    document_type: `eq.${documentType}`,
  });
  const rows = await supabaseFetch(`recipe_item_documents?${params.toString()}`);
  return `v${(Array.isArray(rows) ? rows.length : 0) + 1}`;
}

async function handleUploadRecipeDocument(req, res, body) {
  try {
    const itemKey = String(body?.itemKey || "").trim();
    const documentType = String(body?.documentType || "").trim();
    const fileName = String(body?.fileName || "").trim();
    const mimeType = String(body?.mimeType || "application/octet-stream").trim();
    const fileBase64 = String(body?.fileBase64 || "");
    const bucket = DOCUMENT_BUCKETS[documentType];
    if (!itemKey || !bucket || !fileName || !fileBase64) {
      sendJson(res, 400, { ok: false, message: "Recipe file upload needs an item, file type, file name, and file contents." });
      return;
    }
    const current = await getRecipeItemRecord(itemKey);
    if (!current) {
      sendJson(res, 404, { ok: false, message: "Recipe item was not found in Supabase." });
      return;
    }

    const buffer = base64ToBuffer(fileBase64);
    if (!buffer.length) {
      sendJson(res, 400, { ok: false, message: "The uploaded file was empty." });
      return;
    }

    const versionLabel = await nextDocumentVersion(itemKey, documentType);
    const storagePath = `${sanitizePathPart(itemKey)}/${documentType}/${Date.now()}-${sanitizePathPart(fileName)}`;
    await supabaseStorageFetch(`object/${bucket}/${encodeStoragePath(storagePath)}`, {
      method: "POST",
      headers: {
        "Content-Type": mimeType,
        "x-upsert": "false",
      },
      body: buffer,
    });

    const activeParams = new URLSearchParams({
      item_key: `eq.${itemKey}`,
      document_type: `eq.${documentType}`,
      is_active: "eq.true",
    });
    await supabaseFetch(`recipe_item_documents?${activeParams.toString()}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ is_active: false }),
    });

    const inserted = await supabaseFetch("recipe_item_documents", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        item_key: itemKey,
        document_type: documentType,
        storage_bucket: bucket,
        storage_path: storagePath,
        file_name: fileName,
        mime_type: mimeType,
        file_size_bytes: buffer.length,
        uploaded_by: String(body?.uploadedBy || "Recipe Library").trim() || "Recipe Library",
        version_label: versionLabel,
        notes: String(body?.notes || "").trim(),
        is_active: true,
      }),
    });
    const document = await addSignedUrlToDocument(Array.isArray(inserted) ? inserted[0] : inserted);
    sendJson(res, 200, {
      ok: true,
      source: "supabase-recipe-documents",
      message: `${documentType === "item-photo" ? "Photo" : "File"} saved to Supabase Storage.`,
      document,
    });
  } catch (error) {
    sendJson(res, error.status || 500, {
      ok: false,
      source: "supabase-recipe-documents",
      message: error.message || "Recipe file upload failed.",
      detail: error.payload || null,
    });
  }
}
