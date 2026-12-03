import assert from "node:assert/strict";
import { test } from "node:test";

import { composedSaladCycleForWeek } from "../src/features/commissary-ordering/composedSaladCatalog.js";
import { freshFiveCycleForWeek } from "../src/features/commissary-ordering/freshFiveCatalog.js";
import { buildCricketSoupProjection, normalizeRoxanneSoupOrder, roxanneSoupOrderLines } from "../src/features/commissary-ordering/roxanneCricketPrograms.js";
import { COMMISSARY_STATIONS, commissaryHubFor, isCafeStationEnabled } from "../src/features/commissary-ordering/commissaryRouting.js";

test("Cricket-region Fresh Five anchors December 7 as cycle week 4", () => {
  const cycle = freshFiveCycleForWeek("Cricket", "2026-12-07");
  assert.equal(cycle.week, 4);
  assert.deepEqual(cycle.items.map(({ mrn }) => mrn), ["9268.7", "133954.1", "64175.3", "217792", "198522"]);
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
