import { ssmtRequest } from "./ssmtClient.js";
// Canonical shared-workspace record id. This is the live row that actually holds
// the SSMT workspace; the app reads and writes it as the single source of truth.
export const SSMT_WORKSPACE_RECORD_ID = "ssmt|workspace|current";
// Legacy/alternate id from an abandoned "compact v2" migration that never
// materialized a row. Still accepted on read in case any client wrote it, but we
// no longer write to it. See ARCHITECTURE_RULES.md (SSMT workspace record id).
export const SSMT_LEGACY_WORKSPACE_RECORD_ID = "ssmt|workspace|current-v2";
export const SSMT_WORKSPACE_RECORD_TYPE = "SSMT Workspace";
const SHARED_LOAD_TIMEOUT_MS = 3000;
const SHARED_SAVE_TIMEOUT_MS = 30000;

async function readJson(response) {
  return response.json().catch(() => ({}));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = SHARED_LOAD_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Shared SSMT workspace request timed out.");
    }
    throw error;
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

export function buildSsmtWorkspaceRecord(workspace = {}, updatedAt = new Date().toISOString()) {
  return {
    "Record ID": SSMT_WORKSPACE_RECORD_ID,
    "Parent Record ID": "",
    "Record Type": SSMT_WORKSPACE_RECORD_TYPE,
    Status: "Shared",
    "Updated At": updatedAt,
    "Visible In Dashboard": true,
    menus: Array.isArray(workspace.menus) ? workspace.menus : [],
    deletedMenuKeys: Array.isArray(workspace.deletedMenuKeys) ? workspace.deletedMenuKeys : [],
    priceBook: Array.isArray(workspace.priceBook) ? workspace.priceBook : [],
    priceBookEffectiveFrom: workspace.priceBookEffectiveFrom || "",
    plannedPriceBook: workspace.plannedPriceBook || null,
    priceBookArchives: Array.isArray(workspace.priceBookArchives) ? workspace.priceBookArchives : [],
    modifierGroups: Array.isArray(workspace.modifierGroups) ? workspace.modifierGroups : [],
    modifierClipboardSlots: Array.isArray(workspace.modifierClipboardSlots) ? workspace.modifierClipboardSlots : [],
    selectedMenuId: workspace.selectedMenuId || "",
    seedMenuTypeCorrectionsApplied: Boolean(workspace.seedMenuTypeCorrectionsApplied),
    updatedAt,
  };
}

export function workspaceFromRecord(record = null) {
  if (
    !record ||
    ![SSMT_WORKSPACE_RECORD_ID, SSMT_LEGACY_WORKSPACE_RECORD_ID].includes(record["Record ID"])
  ) return null;
  return {
    menus: Array.isArray(record.menus) ? record.menus : [],
    deletedMenuKeys: Array.isArray(record.deletedMenuKeys) ? record.deletedMenuKeys : [],
    priceBook: Array.isArray(record.priceBook) ? record.priceBook : [],
    priceBookEffectiveFrom: record.priceBookEffectiveFrom || "",
    plannedPriceBook: record.plannedPriceBook && typeof record.plannedPriceBook === "object" ? record.plannedPriceBook : null,
    priceBookArchives: Array.isArray(record.priceBookArchives) ? record.priceBookArchives : [],
    modifierGroups: Array.isArray(record.modifierGroups) ? record.modifierGroups : [],
    modifierClipboardSlots: Array.isArray(record.modifierClipboardSlots) ? record.modifierClipboardSlots : [],
    selectedMenuId: record.selectedMenuId || "",
    seedMenuTypeCorrectionsApplied: Boolean(record.seedMenuTypeCorrectionsApplied),
    updatedAt: record.updatedAt || record["Updated At"] || record.__supabaseUpdatedAt || "",
  };
}

export async function loadSsmtWorkspaceFromSharedStorage({ accounts = false } = {}) {
  if (accounts) {
    const result = await ssmtRequest("workspace");
    if (!result.revision || !Array.isArray(result.workspace?.menus)) throw new Error("Shared workspace is unavailable. Saving is blocked.");
    return { ok: true, source: "supabase", workspace: result.workspace, revision: result.revision, quietSave: result.quietSave === true };
  }
  const response = await fetchWithTimeout("/api/storage/records?tool=SSMT&includeHidden=1", {}, SHARED_LOAD_TIMEOUT_MS);
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) {
    const error = new Error(payload.message || "Shared SSMT workspace could not be loaded.");
    error.payload = payload;
    throw error;
  }
  const record = (payload.records || []).find((candidate) => candidate?.["Record ID"] === SSMT_WORKSPACE_RECORD_ID)
    || (payload.records || []).find((candidate) => candidate?.["Record ID"] === SSMT_LEGACY_WORKSPACE_RECORD_ID);
  return {
    ok: true,
    source: payload.source || "supabase",
    workspace: workspaceFromRecord(record),
    message: payload.message || "Loaded shared SSMT workspace.",
  };
}

export async function saveSsmtWorkspaceToSharedStorage(workspace = {}, { accounts = false, revision = "", expectedIdentity = null } = {}) {
  if (accounts) {
    if (!revision) throw new Error("Load the shared workspace successfully before saving.");
    const result = await ssmtRequest("save", { workspace, revision, ...(expectedIdentity?{expectedIdentity}:{}) });
    if(typeof result.revision!=="string"||!result.revision.trim())throw new Error("Save acknowledgment did not include a revision. Your draft remains unsaved in this tab.");
    return { ...result, source: "supabase" };
  }
  const record = buildSsmtWorkspaceRecord(workspace);
  const response = await fetchWithTimeout("/api/storage/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "upsertRecords",
      records: [record],
      context: { tool: "SSMT" },
    }),
  }, SHARED_SAVE_TIMEOUT_MS);
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) {
    const error = new Error(payload.message || "Shared SSMT workspace could not be saved.");
    error.payload = payload;
    throw error;
  }
  return {
    ...payload,
    record,
  };
}

// Public Platform Home needs calendar metadata only, never private drafts or history.
export async function loadSsmtPublicCalendar() {
  const status = await ssmtRequest("status");
  if (!status.enabled) return loadSsmtWorkspaceFromSharedStorage();
  const result = await ssmtRequest("calendar");
  return { workspace: { menus: result.menus || [] } };
}
