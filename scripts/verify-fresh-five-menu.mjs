import { readFileSync } from "node:fs";

import { buildTargetedMenuWorksRefresh } from "../src/features/recipe-database/menuWorksTargetedRefresh.js";

const expectedMrns = [
  "83821.10", "191329.1", "29091.10", "132011.3", "140744.1", "10908.11",
  "64175.3", "9888.16", "133954.1", "78426.3", "217792", "217792.1",
  "79691.32", "198522", "1424.40", "122676.3", "159013.1", "9268.7", "119416.1",
].sort();

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const rows = JSON.parse(readFileSync("src/data/menuItems.json", "utf8").replace(/^\uFEFF/, ""));
const freshFiveRows = rows.filter((row) => row.menu === "AMZ: Fresh Five");
const actualMrns = freshFiveRows.map((row) => String(row.mrn || "")).sort();

assert(freshFiveRows.length === 19, `Fresh Five active replacement must contain exactly 19 rows; found ${freshFiveRows.length}.`);
assert(JSON.stringify(actualMrns) === JSON.stringify(expectedMrns), "Fresh Five MRN scope does not match the approved 2026-11-27 replacement source.");
assert(new Set(freshFiveRows.map((row) => row.item_key)).size === freshFiveRows.length, "Fresh Five item keys must be unique.");
assert(new Set(actualMrns).size === freshFiveRows.length, "Fresh Five MRNs must be unique.");
assert(freshFiveRows.every((row) => row.sourceDataVersion === "menuworks-fresh-five-refresh-2026-12-08"), "Every Fresh Five row must use the approved targeted refresh version.");
assert(freshFiveRows.every((row) => row.sourceSha256 === "f83167fc9583124649e49387a382968f57b29bc2691ec7d8bfbd2043e6703104"), "Every Fresh Five row must retain the targeted refresh source hash.");
assert(freshFiveRows.every((row) => row.dataSource === "menuworks-targeted-refresh"), "Every Fresh Five row must identify the targeted refresh import.");
assert(freshFiveRows.every((row) => row.price === 5), "Every Fresh Five row must retain the supplied $5 sell price.");
assert(freshFiveRows.every((row) => Number.isFinite(row.itemCost) && Number.isFinite(row.trueCost)), "Every Fresh Five row needs complete cost metadata.");
assert(freshFiveRows.every((row) => Math.abs(row.trueCost - Number((row.itemCost * (1 + row.wastePct)).toFixed(4))) < 0.00001), "Fresh Five true cost must equal Item Cost plus Waste.");
assert(freshFiveRows.every((row) => row.enticingDescription && row.ingredients && row.ingredientsCommonName), "Every Fresh Five row needs descriptions and ingredient metadata.");
assert(freshFiveRows.every((row) => Number.isFinite(row.calories) && Number.isFinite(row.protein_g) && Number.isFinite(row.sodium_mg)), "Every Fresh Five row needs calories, protein, and sodium.");
assert(freshFiveRows.every((row) => row.culinaryProfile?.identity?.mrn === row.mrn && row.culinaryProfile?.identity?.itemKey === row.item_key && row.culinaryProfile?.reviewStatus === "Needs review" && row.culinaryProfile?.provenance?.sourceSha256 === row.sourceSha256), "Every Fresh Five row must carry the Culinary Tags profile, identity link, and refreshed evidence.");

const stationCounts = Object.fromEntries([...new Set(freshFiveRows.map((row) => row.station))].sort().map((station) => [station, freshFiveRows.filter((row) => row.station === station).length]));
assert(JSON.stringify(stationCounts) === JSON.stringify({ Deli: 6, Grill: 2, Salad: 11 }), "Fresh Five station counts do not match the source.");
assert(freshFiveRows.find((row) => row.mrn === "83821.10")?.item === "Chipotle Chicken Salad Sandwich", "MRN 83821.10 must use the updated Chipotle Chicken Salad Sandwich name.");

const candidate = JSON.parse(readFileSync("docs/menu-data/MenuWorks_Fresh_Five_Targeted_Refresh_Rows_2026-12-08.json", "utf8"));
const manifest = JSON.parse(readFileSync("docs/menu-data/MenuWorks_Fresh_Five_Targeted_Refresh_2026-12-08.json", "utf8"));
const replay = buildTargetedMenuWorksRefresh(candidate.incomingRows, freshFiveRows, candidate.source, { allowedStations: candidate.allowedStations });
assert(replay.updated.length === 19 && replay.untouched.length === 0, "The targeted refresh must match all 19 existing Fresh Five identities.");
assert(manifest.addedCount === 0 && manifest.removedCount === 0 && manifest.costChangeCount === 17, "The refresh manifest must record 17 cost changes with no additions or removals.");
assert(manifest.nameChangeCount === 1 && manifest.nameChanges?.[0]?.mrn === "83821.10", "The refresh manifest must record the one approved item-name change.");
assert(manifest.profiles?.storedProfiles === 19 && manifest.profiles?.missingProfiles === 0, "The refresh manifest must retain all 19 shared Culinary Tags profiles.");
let newIdentityRejected = false;
try {
  buildTargetedMenuWorksRefresh([{ ...candidate.incomingRows[0], mrn: "new-mrn" }], freshFiveRows, candidate.source, { allowedStations: candidate.allowedStations });
} catch (error) {
  newIdentityRejected = /cannot add new identities/i.test(error.message);
}
assert(newIdentityRejected, "The targeted refresh must reject unapproved new identities.");

console.log("Fresh Five targeted refresh verification passed (19 preserved identities; 17 cost changes; Deli 6, Grill 2, Salad 11).");
