import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOrderRecord, emptyQuantities, cutoffDateForWeek, firstOpenWeek, isWeekLocked } from "../src/features/commissary-ordering/commissaryModel.js";

import { commissaryWriteValidation } from "../api/storage/records.js";
import { isExpiredCommissaryRecord, mondayForDate, retentionCutoffWeekStart } from "../api/commissary/retention-cleanup.js";

test("November 2 exception closes exactly Thursday October 29 at 5 PM Pacific", () => {
  assert.equal(cutoffDateForWeek("2026-11-02"), "2026-10-29");
  assert.equal(isWeekLocked("2026-11-02", new Date("2026-10-29T23:59:59.999Z")), false);
  assert.equal(firstOpenWeek(new Date("2026-10-29T16:45:00Z")), "2026-11-02");
  assert.equal(isWeekLocked("2026-11-02", new Date("2026-10-30T00:00:00Z")), true);
  assert.equal(firstOpenWeek(new Date("2026-10-30T00:00:00Z")), "2026-11-09");
});

test("orders close Wednesday at 5 PM Pacific before the selected service week", () => {
  assert.equal(cutoffDateForWeek("2026-11-09"), "2026-11-04");
  assert.equal(isWeekLocked("2026-11-09", new Date("2026-11-05T00:59:59.999Z")), false);
  assert.equal(isWeekLocked("2026-11-09", new Date("2026-11-05T01:00:00Z")), true);
  assert.equal(cutoffDateForWeek("2026-12-07"), "2026-12-02");
  assert.equal(isWeekLocked("2026-12-07", new Date("2026-12-03T00:59:59.999Z")), false);
  assert.equal(isWeekLocked("2026-12-07", new Date("2026-12-03T01:00:00Z")), true);
  assert.equal(isWeekLocked("2026-12-14", new Date("2026-12-03T01:00:00Z")), false);
});


test("server rejects direct order writes at each effective cutoff", (t) => {
  const record = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-11-02", quantities: emptyQuantities() });
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-10-29T23:59:59.999Z") });
  assert.equal(commissaryWriteValidation([record], { tool: "commissaryOrders" }), "");
  t.mock.timers.setTime(new Date("2026-10-30T00:00:00Z").getTime());
  assert.match(commissaryWriteValidation([record], { tool: "commissaryOrders" }), /order is locked/i);
  const next = buildOrderRecord({ cafe: "Nessie", weekStart: "2026-11-09", quantities: emptyQuantities() });
  t.mock.timers.setTime(new Date("2026-11-05T00:59:59.999Z").getTime());
  assert.equal(commissaryWriteValidation([next], { tool: "commissaryOrders" }), "");
  t.mock.timers.setTime(new Date("2026-11-05T01:00:00Z").getTime());
  assert.match(commissaryWriteValidation([next], { tool: "commissaryOrders" }), /order is locked/i);
});

test("commissary retention keeps six service weeks and deletes only older tool records", () => {
  const now = new Date("2026-11-30T18:00:00Z");
  assert.equal(mondayForDate(now), "2026-11-30");
  assert.equal(retentionCutoffWeekStart(now), "2026-10-19");
  assert.equal(isExpiredCommissaryRecord({ record_id: "commissaryOrder|nessie|2026-10-19", record_type: "Commissary Order", record_payload: { weekStart: "2026-10-19" } }, "2026-10-19"), true);
  assert.equal(isExpiredCommissaryRecord({ record_id: "commissaryOrder|nessie|2026-10-26", record_type: "Commissary Order", record_payload: { weekStart: "2026-10-26" } }, "2026-10-19"), false);
  assert.equal(isExpiredCommissaryRecord({ record_id: "commissaryOrder|metadata|current", record_type: "Commissary Metadata", record_payload: { weekStart: "2026-01-01" } }, "2026-10-19"), false);
  assert.equal(isExpiredCommissaryRecord({ record_id: "rotation|2026-10-12|North|Nessie", record_type: "Rotation Header", record_payload: { weekStart: "2026-10-12" } }, "2026-10-19"), false);
});

test("Dawson Dec. 21 service week is read-only again; Dec. 28 remains open", () => {
  const now=new Date("2026-12-21T19:22:00Z"), context={tool:"commissaryOrders"};
  const validate=(weekStart)=>commissaryWriteValidation([buildOrderRecord({cafe:"Dawson",weekStart,now})],context,{now});
  assert.match(validate("2026-12-21"),/order is locked/i);
  assert.equal(validate("2026-12-28"),"");
});
