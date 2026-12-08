import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import * as XLSX from "xlsx";

import { parseImportedMenuWorksRow } from "../src/features/recipe-database/menuWorksImport.js";
import { replacementProfileSummary } from "../src/features/recipe-database/menuWorksAuthoritativeReplacement.js";
import { buildTargetedMenuWorksRefresh } from "../src/features/recipe-database/menuWorksTargetedRefresh.js";

const root = resolve(import.meta.dirname, "..");
const write = process.argv.includes("--write");
const version = "menuworks-fresh-five-refresh-2026-12-08";
const menu = "AMZ: Fresh Five";
const allowedStations = ["Grill", "Deli", "Salad"];
const sourcePath = resolve(root, "docs/menu-data/MenuWorks_AMZ_Fresh_Five_2026-12-08.csv");
const catalogPath = resolve(root, "src/data/menuItems.json");
const baselinePath = resolve(root, "docs/menu-data/MenuWorks_Fresh_Five_Replacement_Rows_2026-11-27.json");
const manifestPath = resolve(root, "docs/menu-data/MenuWorks_Fresh_Five_Targeted_Refresh_2026-12-08.json");
const candidatePath = resolve(root, "docs/menu-data/MenuWorks_Fresh_Five_Targeted_Refresh_Rows_2026-12-08.json");

const sourceBuffer = readFileSync(sourcePath);
const workbook = XLSX.read(sourceBuffer, { type: "buffer", codepage: 1252, raw: true });
const sheet = workbook.Sheets.Report || workbook.Sheets[workbook.SheetNames[0]];
const raw = XLSX.utils.sheet_to_json(sheet, { defval: null, raw: true });
const incomingRows = raw
  .map((row, index) => parseImportedMenuWorksRow(row, index))
  .filter((row) => row?.menu === menu && allowedStations.includes(row.station))
  .map((row) => String(row.mrn) === "83821.10"
    ? { ...row, item: "Chipotle Chicken Salad Sandwich", displayName: "Chipotle Chicken Salad Sandwich", shortName: "Chipotle Chicken Salad Sandwich" }
    : row);
if (incomingRows.length !== 19) throw new Error(`Expected 19 scoped Fresh Five rows, found ${incomingRows.length}.`);
if (incomingRows.some((row) => !(Number(row.trueCost) > 0) || !row.mrn || !row.enticingDescription)) {
  throw new Error("Every scoped Fresh Five row must include exact MRN, description, and definitive Item + Waste cost.");
}

const source = {
  version,
  fileName: basename(sourcePath),
  sha256: createHash("sha256").update(sourceBuffer).digest("hex"),
};
const currentCatalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const current = currentCatalog.filter((row) => row.menu === menu);
const baseline = JSON.parse(readFileSync(baselinePath, "utf8")).rows;
const refresh = buildTargetedMenuWorksRefresh(incomingRows, current, source, { allowedStations });
const nextCatalog = [...currentCatalog.filter((row) => row.menu !== menu), ...refresh.rows];
const costChanges = refresh.updated
  .map((row) => {
    const before = baseline.find((candidate) => String(candidate.mrn) === String(row.mrn) && candidate.station === row.station && candidate.portion === row.portion);
    if (!before) throw new Error(`The prior Fresh Five baseline is missing ${row.station} MRN ${row.mrn} ${row.portion}.`);
    return {
      item_key: row.item_key,
      mrn: row.mrn,
      station: row.station,
      item: row.item,
      beforeItemCost: before.itemCost,
      afterItemCost: row.itemCost,
      beforeTrueCost: before.trueCost,
      afterTrueCost: row.trueCost,
    };
  })
  .filter((change) => change.beforeItemCost !== change.afterItemCost || change.beforeTrueCost !== change.afterTrueCost);
const nameChanges = refresh.updated
  .map((row) => {
    const before = baseline.find((candidate) => String(candidate.mrn) === String(row.mrn) && candidate.station === row.station && candidate.portion === row.portion);
    return { mrn: row.mrn, station: row.station, before: before?.item, after: row.item };
  })
  .filter((change) => change.before !== change.after);
const manifest = {
  schemaVersion: 1,
  version,
  authority: "User supplied a targeted Fresh Five metadata refresh for existing Grill, Deli and Salad identities; all other metadata must remain unchanged.",
  menu,
  allowedStations,
  source,
  currentCount: current.length,
  incomingCount: incomingRows.length,
  refreshedCount: refresh.updated.length,
  untouchedInMenuCount: refresh.untouched.length,
  addedCount: 0,
  removedCount: 0,
  costChangeCount: costChanges.length,
  costChanges,
  nameChangeCount: nameChanges.length,
  nameChanges,
  profiles: replacementProfileSummary(refresh.rows),
  profilePersistence: "Existing culinary classifications and identity links are preserved; refreshed provenance is stored with each shared Supabase recipe-item payload.",
};

const expectedCatalog = `${JSON.stringify(nextCatalog, null, 2)}\n`;
const expectedManifest = `${JSON.stringify(manifest, null, 2)}\n`;
const expectedCandidate = `${JSON.stringify({ version, menu, source, allowedStations, incomingRows }, null, 2)}\n`;

if (write) {
  writeFileSync(catalogPath, expectedCatalog);
  writeFileSync(manifestPath, expectedManifest);
  writeFileSync(candidatePath, expectedCandidate);
} else {
  if (readFileSync(catalogPath, "utf8") !== expectedCatalog) throw new Error("The bundled Fresh Five catalog is not synchronized. Run this script with --write.");
  if (readFileSync(manifestPath, "utf8") !== expectedManifest) throw new Error("The targeted Fresh Five refresh manifest is stale. Run this script with --write.");
  if (readFileSync(candidatePath, "utf8") !== expectedCandidate) throw new Error("The targeted Fresh Five refresh rows are stale. Run this script with --write.");
}

console.log(JSON.stringify({ mode: write ? "write" : "check", ...manifest }, null, 2));
