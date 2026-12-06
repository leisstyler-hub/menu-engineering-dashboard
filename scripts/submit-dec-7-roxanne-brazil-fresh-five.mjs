import assert from "node:assert/strict";

import { normalizeFreshFiveOrder } from "../src/features/commissary-ordering/commissaryModel.js";
import { safeJsonFetch } from "./safe-json-fetch.mjs";

const appBaseUrl = String(process.env.APP_BASE_URL || "https://project-d8v25.vercel.app").replace(/\/$/, "");
const apply = process.argv.includes("--apply");
const supabaseUrl = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/$/, "");
const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "");
assert(!apply || (supabaseUrl && serviceKey), "Apply requires the production Supabase URL and service-role key in the environment.");

const weekStart = "2026-12-07";
const dayKeys = Object.freeze(["monday", "tuesday", "wednesday", "thursday", "friday"]);
const zeroDays = () => Object.fromEntries(dayKeys.map((day) => [day, 0]));
const daily = (quantity) => Object.fromEntries(dayKeys.map((day) => [day, quantity]));
const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };

const migrations = Object.freeze([
  {
    cafe: "Roxanne Coffee",
    recordId: "commissaryOrder|roxanne coffee|2026-12-07",
    baselineUpdatedAt: "2026-12-03T02:16:14.032Z",
    requested: {
      "fresh-five|9268.7": 5,
      "fresh-five|198522": 3,
      "fresh-five|133954.1": 2,
    },
  },
  {
    cafe: "Brazil Coffee",
    recordId: "commissaryOrder|brazil coffee|2026-12-07",
    baselineUpdatedAt: "2026-12-03T02:16:14.015Z",
    requested: {
      "fresh-five|217792": 3,
    },
  },
]);

function buildFreshFive(existing, migration) {
  const freshFive = normalizeFreshFiveOrder(existing.freshFive, migration.cafe, weekStart);
  for (const itemId of Object.keys(freshFive.items || {})) {
    freshFive.serviceDayQuantities[itemId] = zeroDays();
  }
  for (const [itemId, quantity] of Object.entries(migration.requested)) {
    assert(freshFive.items?.[itemId], `${migration.cafe} is missing ${itemId} from the active Fresh Five rotation.`);
    freshFive.serviceDayQuantities[itemId] = daily(quantity);
  }
  return normalizeFreshFiveOrder(freshFive, migration.cafe, weekStart);
}

function assertExactFreshFive(freshFive, migration) {
  for (const itemId of Object.keys(freshFive.items || {})) {
    const quantity = migration.requested[itemId] || 0;
    assert.deepEqual(freshFive.serviceDayQuantities?.[itemId], daily(quantity), `${migration.cafe} daily quantity mismatch for ${itemId}.`);
    assert.deepEqual(freshFive.quantities?.[itemId], {
      friday: quantity,
      monday: quantity * 2,
      wednesday: quantity * 2,
    }, `${migration.cafe} prep-path rollup mismatch for ${itemId}.`);
  }
}

function isAlreadyApplied(existing, migration) {
  try {
    assertExactFreshFive(existing.freshFive, migration);
    return true;
  } catch {
    return false;
  }
}

const publicRecords = apply
  ? null
  : (await safeJsonFetch(`${appBaseUrl}/api/storage/records?tool=commissaryOrders&includeHidden=1`)).records || [];

const plans = [];
for (const migration of migrations) {
  const rowQuery = `record_id=eq.${encodeURIComponent(migration.recordId)}&select=record_id,record_payload,updated_at`;
  const existing = apply
    ? await (async () => {
      const rows = await safeJsonFetch(`${supabaseUrl}/rest/v1/app_records?${rowQuery}`, { headers });
      assert.equal(rows.length, 1, `Missing or duplicated ${migration.recordId}.`);
      return rows[0].record_payload;
    })()
    : publicRecords.find((record) => record["Record ID"] === migration.recordId);
  assert(existing, `Missing ${migration.recordId}.`);

  if (apply && isAlreadyApplied(existing, migration)) {
    plans.push({ migration, existing, rowQuery, alreadyApplied: true });
    continue;
  }
  if (apply && existing.updatedAt !== migration.baselineUpdatedAt) {
    console.log(JSON.stringify({
      ok: true,
      skipped: true,
      recordId: migration.recordId,
      reason: "The standing order changed after the approved baseline; no production row was written.",
      expectedUpdatedAt: migration.baselineUpdatedAt,
      actualUpdatedAt: existing.updatedAt,
    }, null, 2));
    process.exit(0);
  }

  const normalizedFreshFive = buildFreshFive(existing, migration);
  assertExactFreshFive(normalizedFreshFive, migration);
  const updated = structuredClone(existing);
  for (const key of ["__supabaseRecordId", "__supabaseUpdatedAt", "__supabaseRetainUntil"]) delete updated[key];
  updated.freshFive = normalizedFreshFive;
  updated.updatedAt = new Date().toISOString();
  const untouchedKeys = Object.keys(updated).filter((key) => !["freshFive", "updatedAt"].includes(key));
  for (const key of untouchedKeys) assert.deepEqual(updated[key], existing[key], `Unexpected ${migration.cafe} change outside Fresh Five: ${key}`);
  plans.push({ migration, existing, updated, untouchedKeys, rowQuery, alreadyApplied: false });
}

if (!apply) {
  console.log(JSON.stringify({
    ok: true,
    dryRun: true,
    plans: plans.map(({ migration, existing, updated }) => ({
      cafe: migration.cafe,
      recordId: migration.recordId,
      preservedUpdatedAt: existing.updatedAt,
      serviceDayQuantities: updated.freshFive.serviceDayQuantities,
      prepPathRollup: updated.freshFive.quantities,
    })),
  }, null, 2));
  process.exit(0);
}

for (const plan of plans) {
  if (plan.alreadyApplied) {
    console.log(JSON.stringify({ ok: true, recordId: plan.migration.recordId, alreadyApplied: true, updatedAt: plan.existing.updatedAt }, null, 2));
    continue;
  }
  const beforeRows = await safeJsonFetch(`${supabaseUrl}/rest/v1/app_records?${plan.rowQuery}`, { headers });
  assert.equal(beforeRows.length, 1, `The production ${plan.migration.cafe} row is missing or duplicated.`);
  assert.equal(beforeRows[0].record_payload.updatedAt, plan.existing.updatedAt, `${plan.migration.cafe} changed after migration preparation; aborting without writing.`);
  await safeJsonFetch(`${supabaseUrl}/rest/v1/app_records?record_id=eq.${encodeURIComponent(plan.migration.recordId)}`, {
    method: "PATCH",
    headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({ record_payload: plan.updated, status: plan.updated.Status, updated_at_text: plan.updated.updatedAt }),
  });
  const afterRows = await safeJsonFetch(`${supabaseUrl}/rest/v1/app_records?${plan.rowQuery}`, { headers });
  assert.equal(afterRows.length, 1, `The updated production ${plan.migration.cafe} row did not read back.`);
  const saved = afterRows[0].record_payload;
  assertExactFreshFive(saved.freshFive, plan.migration);
  for (const key of plan.untouchedKeys) assert.deepEqual(saved[key], plan.existing[key], `Production readback changed ${plan.migration.cafe} outside Fresh Five: ${key}`);
  console.log(JSON.stringify({ ok: true, recordId: plan.migration.recordId, previousUpdatedAt: plan.existing.updatedAt, updatedAt: saved.updatedAt }, null, 2));
}
