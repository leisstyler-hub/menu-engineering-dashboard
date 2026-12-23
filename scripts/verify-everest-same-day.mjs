
import { commissaryWriteValidation } from "../api/storage/records.js";
import { OPERATIONAL_METADATA_VERSION } from "../src/shared/operationalMetadata.js";
import assert from "node:assert/strict";
import { addDays, buildOrderRecord, buildPackoutPacketRecord, buildTabbedPrepBoard, dailyGlobalCycleForWeek, dailyGlobalDeliveryKeyForDay, dailyGlobalDeliveryScheduleForServiceDay, dailyGlobalOrderLinesForCafe, dailyGlobalPrepLinesForCafe, dailyGlobalTransferLinesForCafe, emptyDailyGlobalOrder } from "../src/features/commissary-ordering/commissaryModel.js";
import { buildPackoutPacket, buildReceivingPackoutPacket } from "../src/features/commissary-ordering/commissaryPackout.js";
import { buildCommissaryBomWorkbook } from "../src/features/commissary-ordering/commissaryExport.js";

const week = "2026-12-21";
const order = emptyDailyGlobalOrder(week, "Everest");
const days = dailyGlobalCycleForWeek(week, "Everest").days;
const keys = ["monday", "tuesday", "wednesday", "thursday", "friday-service"];
const fill = (day, index) => {
  const protein = day.proteinOptions[0];
  const side = day.componentOptions[0];
  const option = (choice) => ({ id: choice.id, menu: choice.menu, mrn: choice.mrn, item: choice.name, portion: choice.portion, itemWasteCost: choice.itemWasteCost || 2.5 });
  order.proteinSelections[day.key].animal = protein.id;
  order.items[day.key + "|animal"] = { ...option(protein), proteinType: "animal" };
  order.quantities[day.key].lunch.animal = 10 + index;
  order.componentSelections[day.key] = [side.id];
  order.componentQuantities[day.key][side.id] = 20 + index;
  order.componentItems[day.key + "|" + side.id] = { ...option(side), category: "side" };
};
days.forEach(fill);
const record = buildOrderRecord({ cafe: "Everest", weekStart: week, dailyGlobal: order, now: new Date("2026-12-16T22:00:00Z") });
const before = JSON.stringify(record);
const board = buildTabbedPrepBoard([record], { hub: "Blueshift" });
const orderLines = dailyGlobalOrderLinesForCafe(record);
const prepLines = dailyGlobalPrepLinesForCafe(record);
const hub = buildPackoutPacket([record],week,undefined,{selectedCafe:"Blueshift"});
const receiving = buildReceivingPackoutPacket(record,week,"Everest");
const packetRecord = buildPackoutPacketRecord({weekStart:week, records:[record], packet:hub, metadataVersion:OPERATIONAL_METADATA_VERSION});
assert.equal(commissaryWriteValidation([{...packetRecord, packet:hub}], {tool:"commissaryOrders"}),"");
const priced = dailyGlobalTransferLinesForCafe(record);
days.forEach((day, index)=>{
  const key = keys[index];
  const date = addDays(week,index);
  assert.equal(dailyGlobalDeliveryKeyForDay("Everest",day.key,week),key);
  assert.equal(dailyGlobalDeliveryScheduleForServiceDay(week,index,"Everest").deliveryDate,date);
  const protein = orderLines.find(line=>line.proteinType && line.id.split("|")[1]===day.key);
  const side = orderLines.find(line=>line.lineType==="component" && line.serviceDay===day.key);
  assert.equal(protein[key],10+index);
  assert.equal(side[key],20+index);
  for (const phase of ["production","packout"]) {
    assert.ok(board[phase].some(row=>row.mrn===protein.mrn && row[key]>0),phase+" protein "+day.key);
    assert.ok(board[phase].some(row=>row.mrn===side.mrn && row[key]>0),phase+" side "+day.key);
  }
  assert.ok(board.assembly.some(row=>row.mrn===protein.mrn && row[key]>0 && row.dependencyIds.length>0), "Everest protein with recipe inputs remains in Assembly.");
  assert.ok(board.packout.some(row=>row.mrn===protein.mrn && row[key]===10+index && row.includesRecipeSauce));
  for (const packet of [hub,receiving]) {
    const page=packet.pages.find(x=>x.deliveryKey===key);
    assert.equal(page?.deliveryDate,date);
    const lines=page.stations.flatMap(x=>x.lines);
    assert.ok(lines.some(x=>x.mrn===protein.mrn && x.quantity>0));
    assert.ok(lines.some(x=>x.mrn===side.mrn && x.quantity>0));
  }
  assert.ok(priced.some(({mrn,quantity})=>mrn===side.mrn && quantity===20+index));
});
const productionById = new Map(board.production.map(row=>[row.id,row]));
assert.ok(board.assembly.every(row=>row.dependencyIds.length>1 || row.dependencyIds.some(id=>productionById.get(id)?.mrn!==row.mrn)), "Single self-dependent production rows must skip Assembly.");
const sauce=prepLines.find(x=>/sauce|marinade|salsa|dressing/i.test(x.name) && x.sourceOrderLineId);
assert.ok(sauce,"Expected a recipe-native sauce fixture");
assert.ok(board.production.some(x=>x.mrn===sauce.mrn && x[sauce.delivery]>0));
const sauceAssembly=board.assembly.find(x=>x.includesRecipeSauce && x[sauce.delivery]>0);
assert.ok(sauceAssembly?.dependencyIds.some(id=>board.production.some(row=>row.id===id && row.mrn===sauce.mrn)));
assert.equal(JSON.stringify(record),before,"Read-only projections must preserve the saved order");
assert.equal(buildTabbedPrepBoard([record],{hub:"Sonic"}).packout.length,0);
assert.equal(dailyGlobalDeliveryKeyForDay("Everest","monday","2026-12-14"),"friday");
assert.equal(dailyGlobalDeliveryKeyForDay("Everest","monday","2099-12-07"),"sunday");
assert.equal(dailyGlobalDeliveryKeyForDay("Gemini","friday",week),"thursday");
assert.ok(buildCommissaryBomWorkbook([record],week,undefined,{hub:"Blueshift"}).SheetNames.includes("Service Friday Prep List"));
console.log("Everest service-day delivery verified through all phases and both Pack Out packets");
