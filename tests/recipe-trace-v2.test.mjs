import test from "node:test";
import assert from "node:assert/strict";
import E from "../src/features/commissary-ordering/recipeTraceV2Evidence.json" with {type:"json"};
import { buildRecipeTraceV2, traceUnitConversion } from "../src/features/commissary-ordering/recipeTraceV2.js";
import { portionUnitPrice, selectPortionUnitPrice } from "../src/features/commissary-ordering/recipeTracePortionPrices.js";
import { TRACE_CAFES,TRACE_POLICY_WEEKS,listTraceChoices,buildTraceTestRecord } from "../src/features/commissary-ordering/recipeTraceV2Fixtures.js";

const preview="2099-12-07";
const w="2026-12-14";
const choice=(c,week,predicate)=>{const l=listTraceChoices(c,week);const option=l.find(predicate);assert.ok(option,`No required fixture for ${c} ${week}`);return {option,l};};
function actual(c,week,predicate,n=10){
 const {option,l}=choice(c,week,predicate);
 const {record}=buildTraceTestRecord(c,week,l,{[option.id]:n});
 return buildRecipeTraceV2({testWeek:preview,record,evidence:E});
}

test("all configured cafés and implemented station branches can build a TEST WEEK result without writes",()=>{
 const stations=new Set();
 for(const {name:c} of TRACE_CAFES){
   const l=listTraceChoices(c,w);
   const picks=[...new Map(l.map(x=>[x.kind,x])).values()];
   assert.ok(picks.length,c);
   const {record}=buildTraceTestRecord(c,w,l,Object.fromEntries(picks.map(x=>[x.id,2])));
   const before=structuredClone(record);
   const out=buildRecipeTraceV2({testWeek:preview,record,evidence:E});
   assert.ok(out.groups.length,c);
   for(const g of out.groups){
      stations.add(g.station);
      assert.match(g.sourcePC,/^\d{5}$/);
      assert.match(g.receivingPC,/^\d{5}$/);
      if(!g.ready)assert.ok(g.rows.every(r=>r.cents==null));
   }
   assert.deepEqual(record,before);
 }
 for(const station of ["Salad Bar","Grill","Deli Core","Global","Daily Global","Breakfast","Soup","Flatbreads","Fresh Five","Composed Salads","Everest Composed Salads","Dawson Pop-Up","LEO Hand Fruit"]) assert.ok(stations.has(station),station);
});

test("real Caesar dressing traces through 78326 but not into verified dollars when prices are unresolved",()=>{
 const a=actual("Cricket",w,x=>x.kind==="deli"&&x.mrn==="37311.43");
 assert.equal(a.groups[0].quantity,10);
 assert.ok(a.groups[0].rows.some(r=>r.path==="37311.43 → 78326"&&r.mrn==="71089"));
 assert.ok(a.groups[0].rows.some(r=>r.path==="37311.43 → 16856.56"&&r.mrn==="1712"));
 assert.equal(a.groups[0].ready,false);
 assert.equal(a.verifiedCents,0);
});

test("Cricket Italian Grinder uses the exact lettuce MRN and rejects different tomato or onion MRNs",()=>{
 const a=actual("Cricket",w,x=>x.kind==="deli"&&x.mrn==="76623.4");
 const group=a.groups[0];
 const lettuce=group.rows.find(x=>x.mrn==="3767");
 const tomato=group.rows.find(x=>x.mrn==="7552");
 const mortadella=group.rows.find(x=>x.mrn==="33154");
 assert.equal(lettuce.status,"source-backed");
 assert.equal(lettuce.quantity,.5);
 assert.equal(lettuce.amount,.055124);
 assert.match(lettuce.reference,/13404.*181781.*72 g/);
 assert.equal(tomato.status,"Needs review");
 assert.equal(tomato.quantity,2);
 assert.equal(tomato.amount,null);
 assert.equal(tomato.transferCents,0);
 assert.ok(!tomato.reference.includes("16479"));
 assert.equal(mortadella.amount,.675);
 assert.match(mortadella.reference,/13404\.16.*251005/);
 const onion=group.rows.find(r=>r.mrn==="52271");
 assert.equal(onion.status,"Needs review");
 assert.equal(onion.transferCents,0);
 assert.match(onion.issue,/exact MRN 52271.*column A/i);
 assert.ok(group.rows.filter(r=>r.transferCents>0).every(r=>r.sourceMrn===r.mrn));
 assert.ok(a.transferCents>0&&a.verifiedCents===0);
 assert.ok(!group.ready&&group.rows.every(r=>r.cents==null));
});

test("verified nested leaf amounts scale once, not a duplicate subrecipe subtotal",()=>{
 const {option,l}=choice("Cricket",w,x=>x.kind==="deli"&&x.mrn==="37311.43");
 const {record}=buildTraceTestRecord("Cricket",w,l,{[option.id]:10});
 record.deli.items["37311.43"].itemWasteCost=.66;
 const e={source:"Synthetic fixture",sha:"test",nodes:{
  "37311.43":{l:[],b:[["78326",2,"floz","Fixture"]] },
  "78326":{u:"1 floz",l:[["mayo","Mayo",1,"oz","4111005",.11,"canonical","M",2],["cheese","Parmesan",1,"oz","4111006",.11,"canonical","C",3],["fish","Anchovy",1,"oz","4111005",.11,"canonical","A",4]],b:[]}
 }};
 const out=buildRecipeTraceV2({testWeek:preview,record,evidence:e});
 assert.equal(out.verifiedCents,660);
 assert.deepEqual(out.groups[0].rows.map(r=>r.cents),[220,220,220]);
 assert.ok(!out.groups[0].rows.some(r=>r.mrn==="78326"));
 assert.throws(()=>buildRecipeTraceV2({testWeek:w,record,evidence:e}),/restricted/);
 assert.equal(traceUnitConversion("oz","floz"),null);
});

test("local Grill buns, Global prep, and LEO plate exceptions remain independently scoped",()=>{
 const grill=actual("Nessie",w,x=>x.kind==="grill"||x.kind==="grillCore");
 assert.ok(grill.groups.length);
 assert.ok(!grill.groups.some(x=>/\bbun\b|patty/i.test(x.name)));
 const balti=actual("Day 1","2026-12-07",x=>x.kind==="global"&&x.mrn==="212486.1");
 assert.ok(balti.prep.some(x=>/marinade/i.test(x.name)));
 assert.ok(balti.prep.some(x=>/Butter Chicken Sauce/i.test(x.name)));
 assert.ok(!balti.groups.some(x=>/Chicken, Thigh/i.test(x.name)));
 const leo=actual("Gemini",w,x=>x.kind==="daily"&&x.type==="animal");
 assert.ok(leo.groups.some(x=>x.station==="Daily Global"&&/chicken|pork|steak|fish|beef|salmon/i.test(x.name)));
 assert.ok(leo.groups.some(x=>x.station==="Daily Global"&&/rice/i.test(x.name)));
 assert.ok(leo.groups.filter(g=>g.station==="Daily Global").every(g=>g.sourcePC==="56746"));
 const rox=actual("Roxanne Coffee",w,x=>x.kind==="dawson");
 assert.ok(rox.groups.every(g=>g.sourcePC==="28675"&&g.receivingPC==="28671"));
 const soup=actual("Roxanne Coffee",w,x=>x.kind==="soup",0.5);
 assert.equal(soup.groups[0].quantity,.5);
 assert.equal(soup.groups[0].sourcePC,"22472");
});

test("all four reference weeks open for each café without inventing earlier soup service",()=>{
 for(const {name} of TRACE_CAFES)for(const week of TRACE_POLICY_WEEKS)assert.ok(listTraceChoices(name,week).length,name+" "+week);
 assert.ok(!listTraceChoices("Brazil Coffee","2026-11-30").some(x=>x.kind==="soup"));
 assert.ok(listTraceChoices("Roxanne Coffee",w).some(x=>x.kind==="soup"));
});

test("measured portion conversion is exact-unit, MRN scoped, and rejects conflicts",()=>{
 const lettuce={recipe:"13404",row:181781,gl:"4111012",quantity:1,unit:"cup",grams:72,cost:.28};
 assert.equal(portionUnitPrice(lettuce,"ounce"),.28/72*28.349523125);
 assert.equal(portionUnitPrice(lettuce,"tbsp"),.28/16);
 assert.equal(portionUnitPrice({...lettuce,grams:null},"ounce"),null);
 assert.equal(selectPortionUnitPrice([lettuce],"ounce","4111003"),null);
 assert.equal(selectPortionUnitPrice([lettuce,{...lettuce,recipe:"other",grams:48}],"ounce","4111012"),null);
 const sliced={...lettuce,quantity:1,unit:"slice",cost:.12};
 assert.equal(portionUnitPrice(sliced,"each"),null);
 assert.equal(portionUnitPrice({...sliced,sliceAlias:true},"each"),.12);
 assert.ok(Object.keys(E.measuredPrices).length>=190);
 const jalapeno=E.nodes["11315"].l.find(x=>x[0]==="7700");
 assert.equal(jalapeno[6],"canonical");
 assert.match(jalapeno[11],/14891\.1.*7\.5 g/);
 const provolone=E.nodes["46859.23"].l.find(x=>x[0]==="148538");
 assert.equal(provolone[6],"canonical");
 assert.match(provolone[11],/228019.*14\.175 g/);
});

test("subrecipe weight converts to the exact measured child portion, not a summary cost",()=>{
 const {option,l}=choice("Cricket",w,x=>x.kind==="deli"&&x.mrn==="37311.43");
 const {record}=buildTraceTestRecord("Cricket",w,l,{[option.id]:10});
 record.deli.items["37311.43"].itemWasteCost=.24;
 const evidence={source:"Fixture",sha:"test",portionSource:"Measured child fixture",nodes:{
   "37311.43":{l:[],b:[["78326",30,"g","Fixture"]]},
   "78326":{u:"1 cup",m:[60,2],l:[["leaf","Dressing oil",1,"oz","4111005",.48,"canonical","L",2]],b:[]},
 }};
 let group=buildRecipeTraceV2({testWeek:preview,record,evidence}).groups[0];
 assert.equal(group.ready,true);
 assert.equal(group.rows[0].cents,240);
 assert.match(group.rows[0].reference,/Measured child fixture row 2: 1 cup weighs 60 g/);
 delete evidence.nodes["78326"].m;
 group=buildRecipeTraceV2({testWeek:preview,record,evidence}).groups[0];
 assert.equal(group.ready,false);
 assert.ok(group.issues.some(i=>/cannot verify usage g/.test(i)));
 assert.equal(group.rows[0].name,"Dressing oil");
 assert.equal(group.rows[0].transferCents,0);
});

test("a missing ingredient MRN survives two subrecipe layers as a named $0 transfer row",()=>{
 const {option,l}=choice("Cricket",w,x=>x.kind==="deli"&&x.mrn==="37311.43");
 const {record}=buildTraceTestRecord("Cricket",w,l,{[option.id]:10});
 record.deli.items["37311.43"].itemWasteCost=.5;
 const evidence={strictMrn:true,ingredientIds:["known"],source:"Fixture",sha:"test",nodes:{
   "37311.43":{l:[["known","Verified leaf",1,"oz","4111005",.22,"canonical","source",2,"",.22,"", "known"]],b:[["S",1,"cup","Parent"]]},
   S:{u:"1 cup",l:[],b:[["T",1,"tbsp","Child"]]},
   T:{u:"1 tbsp",l:[["","Named missing leaf",1,"tsp","4111005",null,"missing","T",5,"No ingredient MRN in workbook column A."],
     ["known","Wrong source example",1,"oz","4111005",.7,"canonical","different ingredient",8,"",.7,"","wrong"]],b:[]}
 }};
 const a=buildRecipeTraceV2({testWeek:preview,record,evidence});
 assert.equal(a.transferCents,220);
 assert.equal(a.verifiedCents,0);
 const missing=a.groups[0].rows.find(x=>x.name==="Named missing leaf");
 assert.equal(missing.transferCents,0);
 assert.equal(missing.amount,null);
 assert.equal(missing.status,"Needs review");
 assert.equal(missing.path,"37311.43 → S → T");
 assert.match(missing.issue,/column A/);
 assert.equal(a.groups[0].rows.find(r=>r.name==="Wrong source example").transferCents,0);
});

test("every eligible Cricket TEST WEEK choice generates a nonnegative reviewed transfer without cross-MRN charges",()=>{
 const l=listTraceChoices("Cricket",w);
 assert.equal(l.length,100);
 const {record:pack}=buildTraceTestRecord("Cricket",w,l,{[l.find(x=>x.name==="Pickled Red Onions").id]:1});
 const group=buildRecipeTraceV2({testWeek:preview,record:pack,evidence:E}).groups[0];
 const onion=group.rows.find(row=>row.mrn==="52271");
 assert.equal(onion.quantity,48);
 assert.equal(onion.transferCents,0);
 assert.match(onion.issue,/exact MRN 52271/);
 for(const option of l){
   const {record}=buildTraceTestRecord("Cricket",w,l,{[option.id]:1});
   const out=buildRecipeTraceV2({testWeek:preview,record,evidence:E});
   assert.ok(Number.isInteger(out.transferCents)&&out.transferCents>=0,option.name);
   for(const g of out.groups)for(const row of g.rows){
     if(row.status==="Needs review")assert.equal(row.transferCents,0,option.name);
     else assert.equal(row.sourceMrn,row.mrn,option.name);
   }
 }
});
