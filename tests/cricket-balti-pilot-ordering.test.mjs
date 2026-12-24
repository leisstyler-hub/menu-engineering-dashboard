import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {commissaryWriteValidation} from '../api/storage/records.js';
import {resolveIngredientRecipe} from '../api/_lib/ingredientMappingMaster.js';
import {BALTI_PILOT_MENU} from '../src/features/commissary-ordering/baltiPilotCatalog.js';
import {buildOrderRecord,buildTabbedPrepBoard,emptyGlobalOrder,globalCycleForWeek,globalOrderLinesForCafe,globalPrepLinesForCafe,prepVolumeCupsPerUnit,increasesRetiredCricketBalti,standingOrderReductions} from '../src/features/commissary-ordering/commissaryModel.js';
import {commissaryIngredientRequests,hydrateCommissaryIngredientTransfer} from '../src/features/commissary-ordering/commissaryIngredientTransfer.js';
import {buildPackoutPacket,buildReceivingPackoutPacket} from '../src/features/commissary-ordering/commissaryPackout.js';
import {isGlobalUnitProteinIngredient,isGlobalUnitRiceOrNaanIngredient} from '../src/features/commissary-ordering/ingredientResponsibility.js';
const weekStart='2027-01-18',now=new Date('2027-01-10T22:00:00Z');
const pilot='AMZ: Balti Pilot',legacy='AMZ: Balti';
const setOrder=(cafe,item,menu,qty=13)=>{
 const global=emptyGlobalOrder(weekStart,cafe);
 global.menu=menu;
 global.selections[item.category==='entree'?'entrees':item.category==='side'?'sides':'sauces'][0]=item.id;
 global.quantities[item.id]={friday:qty,monday:0,wednesday:0};
 global.items[item.id]={...item,item:item.name,itemWasteCost:item.itemWasteCost||2.5};
 return buildOrderRecord({cafe,weekStart,now,global});
};
const load=async(mrn,o)=>resolveIngredientRecipe(mrn,o.portion,{useWorkbook:true,quantityPackPreference:'global',menu:o.menu});
test('Cricket Global, not its other station routes, replaces only the scheduled Balti slot',()=>{
 for(const cafe of ['Cricket','Nessie','Dawson','Frontier']){
  const menus=globalCycleForWeek(weekStart,cafe).menus.map(x=>x.menu);
  assert.deepEqual(menus,[pilot,'AMZ: Street Eats']);
 }
 for(const cafe of ['Grace','Sonic','Blueshift','Everest','Gemini','Roxanne Coffee'])assert.deepEqual(globalCycleForWeek(weekStart,cafe).menus.map(x=>x.menu),[legacy,'AMZ: Street Eats']);
 assert.equal(globalCycleForWeek('2026-12-07','Cricket').menus[0].menu,legacy);
 assert(!globalCycleForWeek('2027-01-11','Cricket').menus.some(x=>x.menu===pilot));
 assert.equal(BALTI_PILOT_MENU.items.length,22);
 assert(!BALTI_PILOT_MENU.items.some(x=>/\b(?:jeera rice|basmati rice|grilled naan|garlic butter naan)\b/i.test(x.name)));
});
test('Existing legacy Balti stays intact, cannot increase and can be manually reduced',()=>{
 const item=globalCycleForWeek(weekStart,'Grace').menus[0].items[0];
 const previous=setOrder('Cricket',item,legacy,10);
 assert.equal(globalOrderLinesForCafe(previous)[0].total,10);
 assert(!standingOrderReductions(previous,buildOrderRecord({...previous,now})).length);
 assert(globalCycleForWeek(weekStart,'Cricket',{savedGlobal:previous.global}).menus.find(x=>x.menu===legacy).retired);
 assert(increasesRetiredCricketBalti(null,previous));
 assert(!increasesRetiredCricketBalti(previous,previous));
 assert(!increasesRetiredCricketBalti(previous,setOrder('Cricket',item,legacy,9)));
 assert(increasesRetiredCricketBalti(previous,setOrder('Cricket',item,legacy,11)));
 assert(!increasesRetiredCricketBalti(null,{...previous,cafe:'Grace'}));
});
test('22 orderable Pilot selections save, reconcile full recipe and apply existing exclusions after costing', async()=>{
 for(const item of BALTI_PILOT_MENU.items){
  const record=setOrder('Nessie',item,pilot);
  assert.equal(commissaryWriteValidation([record],{tool:'commissaryOrders'},{now}),'',item.mrn);
  const requests=commissaryIngredientRequests(record);
  assert.equal(requests.length,1,item.mrn);
  const out=await hydrateCommissaryIngredientTransfer({items:requests},record,{load});
  const task=out.items[0];
  assert(task.fullReconciliationComplete,item.mrn);
  assert.equal(task.fullAllocatedOrderCents,Math.round(item.itemWasteCost*13*100),item.mrn);
  assert.equal(task.allocationStatus,'ready',item.mrn);
  assert.equal(task.ingredientAllocations.filter(x=>x.isWasteAllocation).length,1);
  assert(task.ingredientAllocations.every(x=>x.exportQuantity===13));
  assert(!task.ingredientAllocations.some(x=>isGlobalUnitProteinIngredient(x.ingredientName)||isGlobalUnitRiceOrNaanIngredient(x.ingredientName)),item.mrn);
 }
});
test('Cricket receives Pilot prep outputs, not a duplicate finished plate or in-unit components',()=>{
 const butter=BALTI_PILOT_MENU.items.find(x=>x.mrn==='212486.23');
 const record=setOrder('Nessie',butter,pilot);
 const board=buildTabbedPrepBoard([record],{hub:'Cricket'});
 assert.equal(board.assembly.length,0,'Balti marinade and curry ship without assembly');
 for(const phase of ['production','packout']){
  const rows=board[phase];
  assert(rows.some(x=>x.mrn==='165741.109'&&x.friday>0));
  assert(rows.some(x=>x.mrn==='165741.108'&&x.friday>0));
  assert(!rows.some(x=>[butter.mrn,'155592','165741.21','165741.115'].includes(x.mrn)));
 }
 assert.equal(buildTabbedPrepBoard([record],{hub:'Sonic'}).packout.length,0);
 const packet=buildReceivingPackoutPacket(record,weekStart,'Nessie');
 const packed=JSON.stringify(packet);
 assert(packed.includes('Makhni Sauce'));
 assert(!packed.includes('Butter Chicken Plate')||packed.includes('165741.108'));
});


test('Pilot gallons round once per cafe and delivery; Production and Pack Out packets agree', () => {
 const item=BALTI_PILOT_MENU.items.find(x=>x.mrn==='212486.23');
 const records=[setOrder('Nessie',item,pilot,2),setOrder('Dawson',item,pilot,3)];
 const before=JSON.stringify(records);
 const board=buildTabbedPrepBoard(records,{hub:'Cricket'});
 const specific=records.flatMap(globalPrepLinesForCafe).filter(x=>x.mrn==='165741.108');
 assert.equal(specific.length,2);
 const totals=new Map(specific.map(x=>[x.cafe,Math.ceil(x.quantity*prepVolumeCupsPerUnit(x,{displayOnly:true,forceProductionVolume:true})/4-1e-9)/4]));
 const expected=[...totals.values()].reduce((a,b)=>a+b);
 const production=board.production.find(x=>x.mrn==='165741.108');
 assert.equal(board.assembly.some(x=>x.mrn==='165741.108'),false);
 assert.equal(production.orderUnit,'gallon');
 assert.equal(production.friday,expected);
 assert.equal(production.monday,0);
 const hub=buildPackoutPacket(records,weekStart,undefined,{selectedCafe:'Cricket'});
 for(const record of records){
  const cafe=record.cafe;
  const packed=board.packout.find(x=>x.mrn==='165741.108'&&x.cafe===cafe);
  assert.equal(packed.orderUnit,'gallon');
  assert.equal(packed.friday,totals.get(cafe));
  assert(packed.dependencyIds.includes(production.id));
  for(const packet of [hub,buildReceivingPackoutPacket(record,weekStart,cafe)]){
   const page=packet.pages.find(x=>(x.cafe??cafe)===cafe&&x.deliveryKey==='friday');
   const line=page.stations.flatMap(x=>x.lines).find(x=>x.mrn==='165741.108');
   assert.equal(line.orderUnit,'gallon');
   assert.equal(line.quantity,totals.get(cafe));
  }
 }
 assert.equal(JSON.stringify(records),before);
});

test('Pilot uses exact serving volumes when available and keeps count-only items in eaches', () => {
 const side=BALTI_PILOT_MENU.items.find(x=>x.mrn==='165741.123');
 const record=setOrder('Nessie',side,pilot,7);
 const recipes=JSON.parse(readFileSync(new URL('../api/data/baltiPilotQuantityPack.json',import.meta.url),'utf8')).recipes;
 const source=recipes.find(x=>x.mrn===side.mrn).portion;
 const expected=Math.ceil(7*source.split(' ')[0].split('/').map(Number).reduce((a,b)=>a/b)/4)/4;
 const piece=BALTI_PILOT_MENU.items.find(x=>x.name==='Vegetarian Samosa');
 const pieceOrder=setOrder('Nessie',piece,pilot,7);
 const piecePrep=globalPrepLinesForCafe(pieceOrder).find(x=>x.orderUnit==='each');
 assert(piecePrep);
 const pieceBoard=buildTabbedPrepBoard([pieceOrder],{hub:'Cricket'});
 const sideBoard=buildTabbedPrepBoard([record],{hub:'Cricket'});
 assert.equal(sideBoard.assembly.length,0);
 assert.equal(pieceBoard.assembly.length,0);
 for(const phase of ['production','packout']){
  assert(sideBoard[phase].some(x=>x.mrn===side.mrn&&x.orderUnit==='gallon'&&x.friday===expected));
  assert(pieceBoard[phase].some(x=>x.mrn===piecePrep.mrn&&x.orderUnit==='each'&&x.friday===piecePrep.quantity));
 }
});