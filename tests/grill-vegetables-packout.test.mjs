
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildOrderRecord, buildTabbedPrepBoard, emptyGrillOrder, grillPrepLinesForCafe, grillTransferLinesForCafe } from "../src/features/commissary-ordering/commissaryModel.js";
import { buildPackoutPacket, buildReceivingPackoutPacket, buildPackoutPdfBytes } from "../src/features/commissary-ordering/commissaryPackout.js";
const mrn = "5294.29", weekStart = "2026-12-28";
function order(cafe, counts, burger = 0) {
  const grill = emptyGrillOrder(weekStart);
  grill.core.items[mrn] = { mrn, item: "Grilled Vegetables", portion: "1/2 cup", itemWasteCost: 0.8 };
  grill.core.quantities[mrn] = { friday: counts[0], monday: counts[1], wednesday: counts[2] };
  grill.core.items["83088.1"] = { mrn: "83088.1", item: "Santa Fe Black Bean Burger", portion: "1 sandwich", itemWasteCost: 3.11 };
  grill.core.quantities["83088.1"] = { friday: burger, monday: 0, wednesday: 0 };
  return buildOrderRecord({ cafe, weekStart, grill });
}
const onlyGrill = rows => rows.filter(x => x.station === "Grill");
const dollars = r => grillTransferLinesForCafe(r);
test("finished Grill vegetables are one shipment per cafe and run; mise remains linked and shared mise stays independently shippable", () => {
  const records = [order("Nessie", [10, 17, 0], 8), order("Dawson", [0, 25, 9]), order("Bingo", [10, 20, 10])];
  const baseline = structuredClone(records);
  const transfers = records.map(dollars);
  const cricket = buildTabbedPrepBoard(records, { hub: "Cricket" });
  const sonic = buildTabbedPrepBoard(records, { hub: "Sonic" });
  const assembled = onlyGrill(cricket.assembly).filter(x => x.mrn === mrn);
  assert.equal(assembled.length, 1);
  const inputIds = new Set(cricket.production.map(x => x.id));
  assert.ok(assembled[0].dependencyIds.length >= 5);
  assert.ok(assembled[0].dependencyIds.every(id => inputIds.has(id)));
  const actual = onlyGrill(cricket.packout).filter(x => x.mrn === mrn);
  assert.equal(actual.length, 2);
  const quantities = row => [row.friday,row.monday,row.wednesday];
  assert.deepEqual(quantities(actual.find(x => x.cafe === "Nessie")), [0.5,0.75,0]);
  assert.deepEqual(quantities(actual.find(x => x.cafe === "Dawson")), [0,1,0.5]);
  assert.deepEqual(quantities(assembled[0]), [0.5,1.75,0.5]);
  assert.ok(actual.every(row => row.orderUnit === "gallon" && row.dependencyIds.includes(assembled[0].id)));
  const burgerOnly = buildTabbedPrepBoard([order("Nessie", [0,0,0], 8)], { hub:"Cricket" });
  assert.deepEqual(onlyGrill(cricket.packout).filter(x => x.mrn !== mrn), onlyGrill(burgerOnly.packout));
  assert.equal(onlyGrill(sonic.packout).filter(x => x.mrn === mrn).length, 1);
  assert.deepEqual(quantities(sonic.packout.find(x=>x.mrn===mrn)), [0.5,0.75,0.5]);
  assert.ok(onlyGrill(sonic.packout).every(x => x.mrn === mrn));
  assert.ok(grillPrepLinesForCafe(records[0]).some(x=>x.mrn==="4123"),"mushroom prep retained");
  assert.deepEqual(records, baseline);
  assert.deepEqual(records.map(dollars), transfers);
  for (const record of records) {
    const hub = record.cafe === "Bingo" ? "Sonic" : "Cricket";
    const board = hub === "Cricket" ? cricket : sonic;
    const boardRow = board.packout.find(r=>r.cafe===record.cafe && r.mrn===mrn);
    for (const packet of [buildPackoutPacket([record],weekStart,undefined,{selectedCafe:hub}),buildReceivingPackoutPacket(record,weekStart,record.cafe)]) {
      const pages = packet.pages;
      for (const page of pages) {
        const lines = page.stations.flatMap(s=>s.lines);
        const finished = lines.filter(x=>x.mrn===mrn);
        assert.equal(finished.length,Number(boardRow[page.deliveryKey]>0));
        if(finished.length) assert.deepEqual([finished[0].quantity,finished[0].orderUnit],[boardRow[page.deliveryKey],"gallon"]);
        assert.ok(!lines.some(x=>x.mrn==="4123"),"recipe-only mushroom has no separate shipment");
      }
      const actualDays = pages.filter(page=>page.stations.flatMap(s=>s.lines).some(x=>x.mrn===mrn)).map(p=>p.deliveryKey).sort();
      assert.deepEqual(actualDays,["friday","monday","wednesday"].filter(d=>boardRow[d]>0).sort());
      const bytes = Buffer.from(buildPackoutPdfBytes(packet)).toString("latin1");
      assert.ok(bytes.includes("Grilled Vegetables"));
      assert.ok(!bytes.includes("Mushrooms, Portobello"));
    }
  }
});
