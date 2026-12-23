import assert from "node:assert/strict";
import { test } from "node:test";
import { deliCycleForWeek, deliCycleForCafeWeek, isEastsideDeliRetired, increasesRetiredEastsideDeli, normalizeDeliOrder, deliOrderLinesForCafe, emptyDeliOrder } from "../src/features/commissary-ordering/commissaryModel.js";
import { COMMISSARY_HUB_ROUTING, COMMISSARY_STATIONS, commissaryHubFor } from "../src/features/commissary-ordering/commissaryRouting.js";
const mrn = "37001.21", weekStart = "2026-12-21";
test("exact MRN and dates apply to all active Sonic and Blueshift Deli routes",()=>{
  const cafes = new Set(Object.values(COMMISSARY_HUB_ROUTING).flatMap(h=>h.deli));
  for(const day of ["2026-11-23",weekStart,"2027-01-18","2027-02-15"]) {
    for(const cafe of cafes) {
      const hub = commissaryHubFor(cafe,COMMISSARY_STATIONS.DELI,day);
      const retired = day>=weekStart && ["Sonic","Blueshift"].includes(hub);
      assert.equal(isEastsideDeliRetired(mrn,cafe,day),retired);
      assert.deepEqual(deliCycleForCafeWeek(day,cafe).items,deliCycleForWeek(day).items.filter(x=>!retired||x.mrn!==mrn));
      assert.equal(isEastsideDeliRetired("37007.1",cafe,day),false);
    }
  }
});
test("existing orders preserved, only increases blocked by server guard",()=> {
  const deli = emptyDeliOrder(weekStart);
  deli.quantities[mrn]={friday:15,monday:25,wednesday:7};
  deli.items[mrn]={mrn,item:"Turkey Apple Brie Sandwich",portion:"1 sandwich",itemWasteCost:3};
  const rec={cafe:"Odyssey",weekStart,deli};
  const normalized=normalizeDeliOrder(deli,weekStart,"Odyssey");
  assert.deepEqual(normalized.quantities[mrn],deli.quantities[mrn]);
  assert.ok(normalized.standingOrderMrns.includes(mrn));
  assert.equal(deliOrderLinesForCafe(rec).find(x=>x.mrn===mrn).total,47);
  assert.equal(increasesRetiredEastsideDeli(null,rec),true);
  assert.equal(increasesRetiredEastsideDeli(rec,rec),false);
  const removed=structuredClone(rec);
  removed.deli.quantities[mrn]={friday:0,monday:0,wednesday:0};
  assert.equal(increasesRetiredEastsideDeli(rec,removed),false);
  assert.equal(increasesRetiredEastsideDeli(null,{...rec,cafe:"Cricket"}),false);
  assert.equal(normalizeDeliOrder(removed.deli,weekStart,"Odyssey").standingOrderMrns.includes(mrn),false);
});
