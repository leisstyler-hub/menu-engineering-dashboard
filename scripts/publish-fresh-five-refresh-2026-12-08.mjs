import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { buildTargetedMenuWorksRefresh } from "../src/features/recipe-database/menuWorksTargetedRefresh.js";

const root = resolve(import.meta.dirname, "..");
const baseUrl = String(process.env.CULINARY_PLATFORM_URL || "https://project-d8v25.vercel.app").replace(/\/$/, "");
const adminCode = String(process.env.RECIPE_LIBRARY_ADMIN_CODE || "").trim();
const evidenceDir = resolve(process.env.FRESH_FIVE_EVIDENCE_DIR || resolve(root, "tmp/menuworks-fresh-five-refresh-2026-12-08"));
const candidate = JSON.parse(readFileSync(resolve(root, "docs/menu-data/MenuWorks_Fresh_Five_Targeted_Refresh_Rows_2026-12-08.json"), "utf8"));
if (!adminCode) throw new Error("Set RECIPE_LIBRARY_ADMIN_CODE for the protected Fresh Five refresh.");
mkdirSync(evidenceDir, { recursive: true });

async function jsonFetch(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) throw new Error(payload.message || `${path} failed with HTTP ${response.status}.`);
  return payload;
}
const post = (body) => jsonFetch("/api/recipe-library", { method: "POST", headers: { "Content-Type": "application/json", "x-admin-code": adminCode }, body: JSON.stringify(body) });
const save = (name, value) => writeFileSync(resolve(evidenceDir, name), `${JSON.stringify(value, null, 2)}\n`);
const cleanRow = (row) => ({ ...row, recipeDocuments: (row.recipeDocuments || []).map(({ signed_url, ...document }) => document) });
const stableRows = (rows) => [...rows].map(cleanRow).sort((a, b) => String(a.item_key).localeCompare(String(b.item_key)));
const digest = (rows) => createHash("sha256").update(JSON.stringify(stableRows(rows))).digest("hex");

const before = await jsonFetch(`/api/recipe-library?scope=all&freshFiveRefresh=${Date.now()}`);
const beforeRows = before.rows.filter((row) => row.menu === candidate.menu);
const beforeOtherRows = before.rows.filter((row) => row.menu !== candidate.menu);
if (beforeRows.length !== 19) throw new Error(`Expected 19 visible production Fresh Five rows, found ${beforeRows.length}.`);
const auditBefore = await post({ action: "auditRecipeMenuScope", menu: candidate.menu });
save("before-visible-rows.json", { source: before.source, rows: stableRows(beforeRows) });
save("before-exact-audit.json", auditBefore);

const refresh = buildTargetedMenuWorksRefresh(candidate.incomingRows, beforeRows, candidate.source, { allowedStations: candidate.allowedStations });
if (refresh.updated.length !== 19 || refresh.untouched.length !== 0) throw new Error("The targeted production refresh did not match all 19 existing Fresh Five identities.");
const result = await post({
  action: "acceptMenuWorksImport",
  rows: refresh.rows,
  importedMenuNames: [candidate.menu],
  importBatch: {
    id: `${candidate.version}:${candidate.menu}`,
    source: `${candidate.source.fileName} sha256:${candidate.source.sha256}`,
    approvedBy: "Alex",
    mode: "targeted-existing-identities-only",
  },
});
if (result.rowsWritten !== 19 || result.rowsHidden !== 0 || result.rowsDeleted !== 0) throw new Error("Fresh Five targeted refresh returned unexpected write/hide/delete counts.");
save("refresh-response.json", result);

const after = await jsonFetch(`/api/recipe-library?scope=all&freshFiveRefresh=${Date.now()}`);
const afterRows = after.rows.filter((row) => row.menu === candidate.menu);
const afterOtherRows = after.rows.filter((row) => row.menu !== candidate.menu);
if (afterRows.length !== 19) throw new Error(`Expected 19 visible Fresh Five rows after refresh, found ${afterRows.length}.`);
if (digest(beforeOtherRows) !== digest(afterOtherRows)) throw new Error("A non-Fresh-Five Recipe Library row changed during the targeted refresh.");
for (const incoming of candidate.incomingRows) {
  const row = afterRows.find((current) => String(current.mrn) === String(incoming.mrn) && current.station === incoming.station && current.portion === incoming.portion);
  if (!row) throw new Error(`Fresh Five readback is missing ${incoming.station} MRN ${incoming.mrn} ${incoming.portion}.`);
  if (row.itemCost !== incoming.itemCost || row.trueCost !== incoming.trueCost || row.wastePct !== incoming.wastePct) throw new Error(`Fresh Five cost readback failed for MRN ${incoming.mrn}.`);
  if (row.sourceDataVersion !== candidate.version || row.sourceSha256 !== candidate.source.sha256) throw new Error(`Fresh Five provenance readback failed for MRN ${incoming.mrn}.`);
  if (!row.culinaryProfile || row.culinaryProfile.identity?.itemKey !== row.item_key || row.culinaryProfile.provenance?.sourceSha256 !== candidate.source.sha256) {
    throw new Error(`Fresh Five culinary profile readback failed for MRN ${incoming.mrn}.`);
  }
}
const auditAfter = await post({ action: "auditRecipeMenuScope", menu: candidate.menu });
if (auditAfter.visibleCount !== auditBefore.visibleCount || auditAfter.hiddenCount !== auditBefore.hiddenCount || auditAfter.count !== auditBefore.count) {
  throw new Error("Fresh Five exact-menu record counts changed during the targeted refresh.");
}
save("after-visible-rows.json", { source: after.source, rows: stableRows(afterRows) });
save("after-exact-audit.json", auditAfter);
console.log(JSON.stringify({
  baseUrl,
  version: candidate.version,
  rowsWritten: result.rowsWritten,
  rowsHidden: result.rowsHidden,
  rowsDeleted: result.rowsDeleted,
  activeRows: afterRows.length,
  otherRowsPreserved: afterOtherRows.length,
  profileRowsVerified: afterRows.filter((row) => row.culinaryProfile).length,
  evidenceDir,
}, null, 2));
