
import test, { mock } from "node:test";
import assert from "node:assert/strict";
import storage from "../api/storage/records.js";
import { buildOrderRecord } from "../src/features/commissary-ordering/commissaryModel.js";
import { buildOrderReceipt } from "../src/features/commissary-ordering/commissaryOrderReceipt.js";
import { buildOrderReceiptPdfBytes } from "../src/features/commissary-ordering/commissaryPackout.js";

test("manual receipt uses the snapshot accepted by storage, with a server timestamp", async () => {
  const now = "2026-12-15T19:04:05.000Z";
  const weekStart = "2026-12-21";
  const existing = buildOrderRecord({ cafe: "Dawson", weekStart, now: new Date("2026-12-14T19:00:00Z") });
  existing.grill.core.items["5294.29"] = { mrn: "5294.29", item: "Grilled Vegetables", portion: "1/2 cup", itemWasteCost: 0.8757 };
  existing.grill.core.quantities["5294.29"].friday = 15;
  const recordId = existing["Record ID"];
  let persisted = existing;
  let conflict = false;
  const previous = [process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY];
  process.env.SUPABASE_URL = "https://commissary-test.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "synthetic-test-key";
  mock.timers.enable({ apis: ["Date"], now: new Date(now) });
  const api = mock.method(globalThis, "fetch", async (url, req = {}) => {
    assert.equal(new URL(url).hostname, "commissary-test.invalid");
    if (req.method === "PATCH") {
      if (conflict) return Response.json([]);
      persisted = JSON.parse(req.body).record_payload;
      return Response.json([{ record_id: recordId }]);
    }
    return Response.json([{ record_payload: persisted, updated_at: now }]);
  });
  const send = (includeReceipt, patch = {}, expectedUpdatedAt = existing.updatedAt) => storage({ method: "POST", body: {
    action: "patchCommissaryOrder", recordId, patch, includeReceipt, expectedUpdatedAt, context: { tool: "commissaryOrders" },
  } }, { status(code) { this.code = code; return this; }, json(body) { return { status: this.code, ...body }; } });
  try {
    const result = await send(true);
    assert.equal(result.status, 200, result.message);
    assert.equal(result.savedRecord.updatedAt, now);
    assert.deepEqual(result.savedRecord.grill, existing.grill);
    assert.deepEqual(result.savedRecord.quantities, existing.quantities);
    const receipt = buildOrderReceipt(result.savedRecord);
    assert.deepEqual(receipt.rows.map(({ name, quantity, schedule }) => [name, quantity, schedule]), [
      ["Grilled Vegetables", 15, "Delivery 2026-12-20 / Monday 12/21 service"],
    ]);
    assert.match(new TextDecoder().decode(buildOrderReceiptPdfBytes(receipt)), /Grilled Vegetables/);
    const autosave = await send(false, {grill:{}});
    assert.equal(autosave.status,403);
    assert.equal(autosave.savedRecord,undefined);
    const stale = await send(true,{grill:{}});
    assert.equal(stale.status,409);
    assert.deepEqual(persisted.grill,existing.grill);
    conflict = true;
    const rejected = await send(true);
    assert.equal(rejected.status, 409);
    assert.equal(rejected.savedRecord, undefined);
    mock.timers.setTime(Date.parse("2026-12-17T01:00:00Z"));
    const locked = await send(true);
    assert.equal(locked.status, 400);
    assert.equal(locked.savedRecord, undefined);
  } finally {
    api.mock.restore();
    mock.timers.reset();
    for (const [index, key] of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].entries()) {
      if (previous[index] === undefined) delete process.env[key]; else process.env[key] = previous[index];
    }
  }
});

test("multi-station receipt lists saved quantities, not derived prep or duplicated daily totals", () => {
  const record = {
    cafe: "Roxanne Coffee", weekStart: "2026-12-28", updatedAt: "2026-12-21T15:45:01.000Z",
    freshFive: { items: { salad: { name: "Sample Salad" } }, quantities: { salad: { friday: 3, monday: 8 } }, serviceDayQuantities: { salad: { monday: 3, tuesday: 5, wednesday: 3 } } },
    roxanneSoup: { items: { soup: { name: "Sample Soup", serviceDay: "tuesday", orderUnit: "6 qt bain" } }, quantities: { soup: { monday: 1.5 } } },
    roxanneDawson: { items: { popup: { name: "Sample Pop Up", sameDay: true } }, quantities: { popup: { thursday: 10 } } },
    dailyGlobal: { items: { "monday|animal": { item: "Sample Plate" } }, quantities: { monday: { lunch: { animal: 8 } } } },
  };
  const receipt = buildOrderReceipt(record);
  assert.deepEqual(receipt.rows.filter(({ name }) => name === "Sample Salad").map(({ quantity }) => quantity), [3, 5, 3]);
  assert.deepEqual(receipt.rows.find(({ name }) => name === "Sample Soup"), {
    name: "Sample Soup", station: "Soup", mrn: "", quantity: 1.5, schedule: "Same-day delivery / Service 2026-12-29", unit: "6 qt bain",
  });
  assert.equal(receipt.rows.find(({ name }) => name === "Sample Pop Up").schedule, "Same-day delivery / Service 2026-12-31");
  assert.equal(receipt.rows.find(({ name }) => name === "Sample Plate").quantity, 8);
  assert.equal(buildOrderReceipt({ ...record, freshFive: null, dailyGlobal: null, roxanneSoup: null, roxanneDawson: null }).rows.length, 0);
});
