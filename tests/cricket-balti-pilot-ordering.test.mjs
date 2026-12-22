import assert from 'node:assert/strict';
import test from 'node:test';
import {commissaryWriteValidation} from '../api/storage/records.js';
import {resolveIngredientRecipe} from '../api/_lib/ingredientMappingMaster.js';
import {BALTI_PILOT_MENU} from '../src/features/commissary-ordering/baltiPilotCatalog.js';
import {buildOrderRecord,buildTabbedPrepBoard,emptyGlobalOrder,globalCycleForWeek,globalOrderLinesForCafe,increasesRetiredCricketBalti,standingOrderReductions} from '../src/features/commissary-ordering/commissaryModel.js';
import {commissaryIngredientRequests,hydrateCommissaryIngredientTransfer} from '../src/features/commissary-ordering/commissaryIngredientTransfer.js';
import {buildReceivingPackoutPacket} from '../src/features/commissary-ordering/commissaryPackout.js';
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
 for(const phase of ['production','assembly','packout']){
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
