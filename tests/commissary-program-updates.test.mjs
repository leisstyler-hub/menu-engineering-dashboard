import assert from "node:assert/strict";
import { test } from "node:test";

import { composedSaladCycleForWeek } from "../src/features/commissary-ordering/composedSaladCatalog.js";
import { freshFiveCycleForWeek } from "../src/features/commissary-ordering/freshFiveCatalog.js";
import { buildOrderRecord, emptyQuantities, normalizeFreshFiveOrder } from "../src/features/commissary-ordering/commissaryModel.js";
import { buildCommissaryOrderPatch } from "../src/features/commissary-ordering/commissaryStorage.js";
import { buildCricketSoupProjection, normalizeRoxanneSoupOrder, roxanneSoupOrderLines } from "../src/features/commissary-ordering/roxanneCricketPrograms.js";
import { COMMISSARY_STATIONS, commissaryHubFor, isCafeStationEnabled } from "../src/features/commissary-ordering/commissaryRouting.js";

test("Cricket-region Fresh Five anchors December 7 as cycle week 4", () => {
  const cycle = freshFiveCycleForWeek("Cricket", "2026-12-07");
  assert.equal(cycle.week, 4);
  assert.deepEqual(cycle.items.map(({ mrn }) => mrn), ["9268.7", "133954.1", "64175.3", "217792", "198522"]);
  assert.deepEqual(freshFiveCycleForWeek("Nessie", "2026-12-07").items.map(({ mrn }) => mrn), cycle.items.map(({ mrn }) => mrn));
  assert.equal(freshFiveCycleForWeek("Nessie", "2026-11-30"), null);
  assert.equal(isCafeStationEnabled("Nessie", COMMISSARY_STATIONS.FRESH_FIVE), true);
  assert.equal(commissaryHubFor("Nessie", COMMISSARY_STATIONS.FRESH_FIVE), "Cricket");
  assert.equal(freshFiveCycleForWeek("Roxanne Coffee", "2026-12-14").week, 5);
});

test("Blueshift, Grace and Astra use Sonic-routed composed salads instead of Salad Bar ordering", () => {
  for (const cafe of ["Blueshift", "Grace", "Astra"]) {
    assert.equal(isCafeStationEnabled(cafe, COMMISSARY_STATIONS.SALAD_BAR), false);
    assert.equal(isCafeStationEnabled(cafe, COMMISSARY_STATIONS.COMPOSED_SALADS), true);
    assert.equal(commissaryHubFor(cafe, COMMISSARY_STATIONS.COMPOSED_SALADS), "Sonic");
    assert.equal(composedSaladCycleForWeek(cafe, "2026-12-07").week, 2);
  }
});

test("submitted Cricket soups project dated service labels and preserve half-bain quantities", () => {
  const parentId = "rotation|2026-12-07|North|Cricket";
  const records = [
    { "Record ID": parentId, "Record Type": "Rotation Header", Status: "Submitted", "Submitted At": "2026-12-02T18:00:00.000Z" },
    { "Record ID": `${parentId}|soup|1`, "Parent Record ID": parentId, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 1, "Menu Item / Selection": "Tomato Soup", MRN: "100", Portion: "12 fl oz", "True Cost": 1.2 },
  ];
  const projection = buildCricketSoupProjection(records, "2026-12-07", "Roxanne Coffee");
  assert.equal(projection.items[0].serviceDateLabel, "Monday 12/7 service");
  const order = normalizeRoxanneSoupOrder({ quantities: { [projection.items[0].id]: { friday: 0.5 } } }, projection);
  assert.equal(order.quantities[projection.items[0].id].friday, 0.5);
  assert.equal(roxanneSoupOrderLines({ cafe: "Roxanne Coffee", weekStart: "2026-12-07", roxanneSoup: order })[0].total, 0.5);
});

test("Beef Chili uses its authoritative MenuWorks cost when the submitted rotation omits cost", () => {
  const parentId = "rotation|2026-12-07|North|Cricket";
  const records = [
    { "Record ID": parentId, "Record Type": "Rotation Header", Status: "Submitted", "Submitted At": "2026-12-02T18:00:00.000Z" },
    { "Record ID": `${parentId}|soup|5`, "Parent Record ID": parentId, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 5, "Menu Item / Selection": "Beef Chili", MRN: "163498", Portion: "12 ounce", "True Cost": 0 },
  ];
  const item = buildCricketSoupProjection(records, "2026-12-07", "Brazil Coffee").items[0];
  assert.equal(item.sourceItemWasteCost, 2.1039);
  assert.equal(item.itemWasteCost, 33.31175);
});

test("explicit saved Fresh Five items remain attached to their locked-week order", () => {
  const order = normalizeFreshFiveOrder({
    quantities: { "fresh-five|83821.10": { friday: 5, monday: 10, wednesday: 10 } },
  }, "Roxanne Coffee", "2026-12-07");
  assert.equal(order.items["fresh-five|83821.10"].mrn, "83821.10");
  assert.deepEqual(order.quantities["fresh-five|83821.10"], { friday: 5, monday: 10, wednesday: 10 });
});

test("Commissary autosave patches only changed top-level order sections", () => {
  const baseline = buildOrderRecord({
    cafe: "Dawson",
    weekStart: "2026-12-14",
    quantities: emptyQuantities("2026-12-14"),
    now: new Date("2026-12-01T18:00:00.000Z"),
  });
  const quantities = structuredClone(baseline.quantities);
  quantities[Object.keys(quantities)[0]].monday = 1;
  const next = buildOrderRecord({
    cafe: "Dawson",
    weekStart: "2026-12-14",
    quantities,
    grill: baseline.grill,
    deli: baseline.deli,
    global: baseline.global,
    breakfast: baseline.breakfast,
    dailyGlobal: baseline.dailyGlobal,
    freshFive: baseline.freshFive,
    composedSalads: baseline.composedSalads,
    everestComposedSalads: baseline.everestComposedSalads,
    roxanneDawson: baseline.roxanneDawson,
    roxanneSoup: baseline.roxanneSoup,
    roxanneFlatbreads: baseline.roxanneFlatbreads,
    now: new Date("2026-12-01T18:01:00.000Z"),
  });
  const patch = buildCommissaryOrderPatch(baseline, next);
  assert.deepEqual(Object.keys(patch).sort(), ["quantities", "updatedAt"]);
  assert.equal(patch.quantities[Object.keys(quantities)[0]].monday, 1);
});
