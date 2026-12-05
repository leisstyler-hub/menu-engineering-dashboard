import assert from "node:assert/strict";

import { normalizeFreshFiveOrder } from "../src/features/commissary-ordering/commissaryModel.js";
import { safeJsonFetch } from "./safe-json-fetch.mjs";

const recordId = "commissaryOrder|nessie|2026-12-07";
const migrationBaselineUpdatedAt = "2026-12-01T22:18:10.971Z";
const appBaseUrl = String(process.env.APP_BASE_URL || "https://project-d8v25.vercel.app").replace(/\/$/, "");
const apply = process.argv.includes("--apply");
const serviceDays = Object.freeze({ monday: 1, tuesday: 1, wednesday: 1, thursday: 1, friday: 1 });
const supabaseUrl = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "");
assert(!apply || (supabaseUrl && serviceKey), "Apply requires the production Supabase URL and service-role key in the environment.");
const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };
const rowQuery = `record_id=eq.${encodeURIComponent(recordId)}&select=record_id,record_payload,updated_at`;

const existing = apply
  ? await (async () => {
    const initialRows = await safeJsonFetch(`${supabaseUrl}/rest/v1/app_records?${rowQuery}`, { headers });
    assert.equal(initialRows.length, 1, `Missing or duplicated ${recordId}.`);
    return initialRows[0].record_payload;
  })()
  : (await safeJsonFetch(`${appBaseUrl}/api/storage/records?tool=commissaryOrders&includeHidden=1`)).records
    ?.find((record) => record["Record ID"] === recordId);
assert(existing, `Missing ${recordId}.`);

const freshFive = normalizeFreshFiveOrder(existing.freshFive, "Nessie", "2026-12-07");
freshFive.serviceDayQuantities["fresh-five|217792"] = Object.fromEntries(Object.keys(serviceDays).map((day) => [day, 3]));
freshFive.serviceDayQuantities["fresh-five|9268.7"] = Object.fromEntries(Object.keys(serviceDays).map((day) => [day, 8]));
const normalizedFreshFive = normalizeFreshFiveOrder(freshFive, "Nessie", "2026-12-07");
assert.deepEqual(normalizedFreshFive.quantities["fresh-five|217792"], { friday: 3, monday: 6, wednesday: 6 });
assert.deepEqual(normalizedFreshFive.quantities["fresh-five|9268.7"], { friday: 8, monday: 16, wednesday: 16 });

const alreadyApplied = (() => {
  try {
    assert.deepEqual(existing.freshFive?.serviceDayQuantities?.["fresh-five|217792"], { monday: 3, tuesday: 3, wednesday: 3, thursday: 3, friday: 3 });
    assert.deepEqual(existing.freshFive?.serviceDayQuantities?.["fresh-five|9268.7"], { monday: 8, tuesday: 8, wednesday: 8, thursday: 8, friday: 8 });
    assert.deepEqual(existing.freshFive?.quantities?.["fresh-five|217792"], { friday: 3, monday: 6, wednesday: 6 });
    assert.deepEqual(existing.freshFive?.quantities?.["fresh-five|9268.7"], { friday: 8, monday: 16, wednesday: 16 });
    return true;
  } catch {
    return false;
  }
})();

if (apply && alreadyApplied) {
  console.log(JSON.stringify({ ok: true, recordId, alreadyApplied: true, updatedAt: existing.updatedAt }, null, 2));
  process.exit(0);
}

if (apply) {
  assert.equal(existing.updatedAt, migrationBaselineUpdatedAt, "The Nessie standing order changed after the approved baseline; aborting without writing.");
}

const updated = structuredClone(existing);
for (const key of ["__supabaseRecordId", "__supabaseUpdatedAt", "__supabaseRetainUntil"]) delete updated[key];
updated.freshFive = normalizedFreshFive;
updated.updatedAt = new Date().toISOString();

const untouchedKeys = Object.keys(updated).filter((key) => !["freshFive", "updatedAt"].includes(key));
for (const key of untouchedKeys) assert.deepEqual(updated[key], existing[key], `Unexpected change outside Fresh Five: ${key}`);

if (!apply) {
  console.log(JSON.stringify({
    ok: true,
    dryRun: true,
    recordId,
    preservedUpdatedAt: existing.updatedAt,
    freshFive: {
      californiaChickenPastaSalad: normalizedFreshFive.serviceDayQuantities["fresh-five|217792"],
      blackenedChickenCaesarWrap: normalizedFreshFive.serviceDayQuantities["fresh-five|9268.7"],
      deliveryRollup: {
        "217792": normalizedFreshFive.quantities["fresh-five|217792"],
        "9268.7": normalizedFreshFive.quantities["fresh-five|9268.7"],
      },
    },
  }, null, 2));
  process.exit(0);
}

const beforeRows = await safeJsonFetch(`${supabaseUrl}/rest/v1/app_records?${rowQuery}`, { headers });
assert.equal(beforeRows.length, 1, "The production Nessie row is missing or duplicated.");
assert.equal(beforeRows[0].record_payload.updatedAt, existing.updatedAt, "The Nessie order changed after dry-run preparation; aborting without writing.");

await safeJsonFetch(`${supabaseUrl}/rest/v1/app_records?record_id=eq.${encodeURIComponent(recordId)}`, {
  method: "PATCH",
  headers: { ...headers, Prefer: "return=representation" },
  body: JSON.stringify({ record_payload: updated, status: updated.Status, updated_at_text: updated.updatedAt }),
});

const afterRows = await safeJsonFetch(`${supabaseUrl}/rest/v1/app_records?${rowQuery}`, { headers });
assert.equal(afterRows.length, 1, "The updated production Nessie row did not read back.");
const saved = afterRows[0].record_payload;
assert.deepEqual(saved.freshFive.serviceDayQuantities["fresh-five|217792"], { monday: 3, tuesday: 3, wednesday: 3, thursday: 3, friday: 3 });
assert.deepEqual(saved.freshFive.serviceDayQuantities["fresh-five|9268.7"], { monday: 8, tuesday: 8, wednesday: 8, thursday: 8, friday: 8 });
assert.deepEqual(saved.freshFive.quantities["fresh-five|217792"], { friday: 3, monday: 6, wednesday: 6 });
assert.deepEqual(saved.freshFive.quantities["fresh-five|9268.7"], { friday: 8, monday: 16, wednesday: 16 });
for (const key of untouchedKeys) assert.deepEqual(saved[key], existing[key], `Production readback changed outside Fresh Five: ${key}`);
console.log(JSON.stringify({ ok: true, recordId, previousUpdatedAt: existing.updatedAt, updatedAt: saved.updatedAt }, null, 2));
