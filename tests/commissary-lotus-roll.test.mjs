import assert from 'node:assert/strict';
import {test} from 'node:test';
import {GLOBAL_ORDERING_PROGRAM} from '../src/features/commissary-ordering/globalCycleCatalog.js';
import {globalCycleForWeek,globalOrderLinesForCafe,globalPrepLinesForCafe,globalTransferLinesForCafe,buildTabbedPrepBoard,addDays} from '../src/features/commissary-ordering/commissaryModel.js';
import {buildPackoutPacket} from '../src/features/commissary-ordering/commissaryPackout.js';
import {buildCommissaryTransfer} from '../src/features/commissary-ordering/commissaryExport.js';
import {isExcludedGlobalOrderItem} from '../src/features/commissary-ordering/globalOrderingExclusions.js';
const lotus=GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(w=>w.menus).find(m=>m.menu==='AMZ: Lotus');
const egg=lotus.items.find(i=>i.mrn==='78386.13'),other=lotus.items.find(i=>i.category==='entree');
function order(cafe,weekStart,includeEgg){
 const items=includeEgg?[egg,other]:[other];
 return {cafe,weekStart,status:'submitted',global:{version:3,menu:'AMZ: Lotus',selections:{entrees:[other.id],sides:includeEgg?[egg.id]:[],sauces:[]},quantities:Object.fromEntries(items.map(i=>[i.id,{friday:10,monday:5,wednesday:3}])),items:Object.fromEntries(items.map(i=>[i.id,{id:i.id,mrn:i.mrn,item:i.name,menu:i.menu,portion:i.portion,category:i.category,itemWasteCost:2}]))}};
}
test('Lotus roll is excluded by exact identity, not broad roll names or numeric MRN aliases',()=>{
 assert.ok(egg);assert.equal(isExcludedGlobalOrderItem(egg),true);
 assert.equal(isExcludedGlobalOrderItem({menu:'AMZ: Wok',mrn:'78386.13'}),false);
 assert.equal(isExcludedGlobalOrderItem({menu:'AMZ: Lotus',mrn:'78386.130'}),false);
});
test('all cafes and recurring Lotus weeks omit old roll selections from every generated output without mutation',()=>{
 for(let week=0;week<18;week++){
 const date=addDays(GLOBAL_ORDERING_PROGRAM.anchorWeekStart,week*7);
 const cycle=globalCycleForWeek(date);
 assert.equal(cycle.menus.flatMap(m=>m.items).some(i=>i.id===egg.id),false);
 if(!cycle.menus.some(m=>m.menu==='AMZ: Lotus'))continue;
 for(const cafe of GLOBAL_ORDERING_PROGRAM.eligibleCafes){
 const withEgg=order(cafe,date,true),withoutEgg=order(cafe,date,false),before=JSON.stringify(withEgg);
 for(const project of [globalOrderLinesForCafe,globalPrepLinesForCafe,globalTransferLinesForCafe,buildCommissaryTransfer])assert.deepEqual(project(withEgg),project(withoutEgg),`${cafe} ${date} ${project.name}`);
 assert.deepEqual(buildTabbedPrepBoard([withEgg]),buildTabbedPrepBoard([withoutEgg]));
 assert.deepEqual(buildPackoutPacket([withEgg],date),buildPackoutPacket([withoutEgg],date));
 assert.equal(JSON.stringify(withEgg),before);
 if(cafe==='Nessie')assert.ok(globalOrderLinesForCafe(withEgg).some(i=>i.id===other.id),'unrelated entree survives');
 }
 }
});

