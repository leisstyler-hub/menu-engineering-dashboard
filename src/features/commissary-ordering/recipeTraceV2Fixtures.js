import CATALOG from "../../data/transferToolCatalog.json" with { type: "json" };
import {
  buildOrderRecord, deliCycleForWeek, emptyQuantities, emptyDeliOrder, emptyGrillOrder, emptyGlobalOrder, emptyDailyGlobalOrder,
  emptyBreakfastOrder, emptyFreshFiveOrder, emptyComposedSaladOrder, emptyEverestComposedSaladOrder,
  grillCycleForWeek, globalCycleForWeek, dailyGlobalCycleForWeek, dailyGlobalBuilderBlocksForWeek,
  isGrillEligibleCafe,isDeliEligibleCafe,isGlobalEligibleCafe,isDailyGlobalEligibleCafe,isTwoDayGlobalBuilderCafe,
  isBreakfastEligibleCafe, isGrillCoreAvailable,
} from "./commissaryModel.js";
import { COMMISSARY_ORDER_ITEMS } from "./commissaryCatalog.js";
import { COMMISSARY_STATIONS, isCafeStationEnabled } from "./commissaryRouting.js";
import { DEFAULT_COMMISSARY_METADATA } from "./commissaryMetadata.js";
import { GRILL_LTO_PROGRAM } from "./grillLtoCatalog.js";
import { BREAKFAST_ORDERING_PROGRAM } from "./breakfastCatalog.js";
import { usesDailyFreshFiveCadence } from "./freshFiveCatalog.js";
import {
  buildCricketSoupProjection, emptyRoxanneSoupOrder,emptyRoxanneFlatbreadOrder,roxanneFlatbreadCycleForWeek,
} from "./roxanneCricketPrograms.js";
import { emptyRoxanneDawsonOrder } from "./roxanneDawsonProjection.js";

export const TRACE_POLICY_WEEKS=["2026-12-14","2026-12-07","2026-12-21","2026-11-30"];
export const TRACE_CAFES=DEFAULT_COMMISSARY_METADATA.receivingCafes;
const catalogByMrn=new Map();
for(const row of CATALOG.items){
 const old=catalogByMrn.get(String(row.mrn))||[];
 old.push(row);catalogByMrn.set(String(row.mrn),old);
}
const source=(a,menu)=> {
 const eligible=catalogByMrn.get(String(a?.mrn||""))||[];
 const exact=eligible.find(x=>x.menu===menu)||eligible.find(x=>x.menu===a?.menu);
 const sameBasis=eligible.every(x=>x.itemWasteCost===eligible[0]?.itemWasteCost&&x.portion===eligible[0]?.portion);
 const row=exact||(sameBasis?eligible[0]:null);
 const c=Number(a?.itemWasteCost||row?.itemWasteCost||0);
 return c>0?{...a,item:a.item||row?.item||a.name,name:a.name||row?.item||a.item,portion:a.portion||row?.portion||"1 portion",itemWasteCost:c}:null;
};
const soupSource=CATALOG.items.filter(x=>/soup/i.test(x.menu)&&/12\s*fl\s*oz/i.test(x.portion||"")&&x.itemWasteCost>0).slice(0,10);
const dawsonSource=CATALOG.items.filter(x=>/carvery|composed salads/i.test(x.menu)&&x.itemWasteCost>0).slice(0,28);
const singleQty = (n,slot="monday")=>({friday:0,monday:0,wednesday:0,[slot]:n});
export function listTraceChoices(cafe,w){
 if(!TRACE_CAFES.some(x=>x.name===cafe)||!TRACE_POLICY_WEEKS.includes(w))return [];
 const result=[];
 const add=(kind,key,station,value,meta={})=>{if(value)result.push({id:kind+"|"+key,kind,key,station,name:value.name||value.item,mrn:String(value.mrn||""),item:value,...meta});};
 if(isCafeStationEnabled(cafe,COMMISSARY_STATIONS.SALAD_BAR,w))for(const a of COMMISSARY_ORDER_ITEMS) if(emptyQuantities(w,cafe)[a.id])add("salad",a.id,"Salad Bar",a,{allowFraction:true});
 if(isDeliEligibleCafe(cafe))for(const a of deliCycleForWeek(w)?.items||[])add("deli",a.mrn,"Deli Core",source(a,"AMZ: Deli Core"));
 if(isGrillEligibleCafe(cafe)){
   const cycle=grillCycleForWeek(w);
   for(const set of ["A","B"])for(const a of cycle?.["set"+set]||[])add("grill",set+":"+a.mrn,"Grill",source(a,GRILL_LTO_PROGRAM.menu),{set});
   // Core and rotating LTO selection use the same approved options as the live forms.
   if(isGrillCoreAvailable(cafe,w))for(const a of GRILL_LTO_PROGRAM.coreItems)add("grillCore",a.mrn,"Grill",source(a,GRILL_LTO_PROGRAM.menu),{core:true});
 }
 if(isGlobalEligibleCafe(cafe,w))for(const m of globalCycleForWeek(w)?.menus||[])for(const a of m.items)add("global",a.id,"Global",source(a,m.menu),{category:a.category,menu:m.menu});
 if(isDailyGlobalEligibleCafe(cafe,w)){
   const cycle=dailyGlobalCycleForWeek(w,cafe);
   if(isTwoDayGlobalBuilderCafe(cafe,w)){
     for(const block of dailyGlobalBuilderBlocksForWeek(w,cafe)){
       for(const day of block.days||[]){const options=[...(day.proteinOptions||[]).map(a=>({...a,buildCategory:"proteins"})),...(day.componentOptions||[]).map(a=>({...a,buildCategory:a.type==="side"?"sides":"sauces"}))];for(const a of options)add("dailyBuild",block.key+":"+day.key+":"+a.id,"Daily Global",source(a,block.menu),{day:day.key,block:block.key,category:a.buildCategory,label:day.label});}
     }
   }else for(const d of cycle?.days||[]){
     for(const type of ["animal","vegetarian"]){
       const a=d[type];
       add("daily",d.key+":"+type,"Daily Global",source(a,d.menu),{day:d.key,type,menu:d.menu,label:d.label});
     }
     if(cafe==="Everest")for(const a of d.componentOptions||[]) add("dailySide",d.key+":"+a.id,"Daily Global",source(a,d.menu),{day:d.key,label:d.label});
   }
 }
 if(isBreakfastEligibleCafe(cafe))for(const a of BREAKFAST_ORDERING_PROGRAM.items)add("breakfast",a.id,"Breakfast",source(a,BREAKFAST_ORDERING_PROGRAM.menu));
 for(const a of Object.values(emptyFreshFiveOrder(cafe,w).items))add("fresh",a.id,"Fresh Five",a);
 for(const a of Object.values(emptyComposedSaladOrder(cafe,w).items))add("composed",a.id,"Composed Salads",a);
 for(const [key,a] of Object.entries(emptyEverestComposedSaladOrder(w,cafe).items))add("everest",key,"Everest Composed Salads",a,{label:a.dayLabel});
 if(isCafeStationEnabled(cafe,COMMISSARY_STATIONS.FLATBREADS,w))for(const a of roxanneFlatbreadCycleForWeek(w)?.items||[])add("flatbread",a.id,"Flatbreads",a);
 if(isCafeStationEnabled(cafe,COMMISSARY_STATIONS.SOUPS,w)){
   const parent="rotation|"+w+"|North|Cricket";
   const sourceRows=[{"Record ID":parent,"Record Type":"Rotation Header","Status":"Submitted","Submitted At":w+"T12:00:00Z"},
   ...soupSource.map((a,i)=>({"Record ID":parent+"|soup|"+i,"Parent Record ID":parent,"Record Type":"Station Selection","Status":"Submitted","Station Key":"soup","Slot Number":i+1,
    "Menu Item / Selection":a.item,MRN:a.mrn,Portion:a.portion,"True Cost":a.itemWasteCost,"Roxanne Soup":true,"Brazil Soup":true}))];
   for(const a of buildCricketSoupProjection(sourceRows,w,cafe)?.items||[])add("soup",a.id,"Soup",a,{allowFraction:true});
 }
 if(cafe==="Roxanne Coffee")for(const a of dawsonSource)add("dawson",String(a.mrn),"Dawson Pop-Up",{...a,id:"trace-fixture|"+a.mrn,name:a.item,source:/composed salads/i.test(a.menu)?"composedSalad":"carvery"});
 return [...new Map(result.map(o=>[o.id,o])).values()];
}
export function buildTraceTestRecord(cafe,w,choices,quantities){
 const record={cafe,weekStart:w,quantities:emptyQuantities(w,cafe),deli:emptyDeliOrder(w),grill:emptyGrillOrder(w),global:emptyGlobalOrder(w),
  dailyGlobal:emptyDailyGlobalOrder(w,cafe),breakfast:emptyBreakfastOrder(),freshFive:emptyFreshFiveOrder(cafe,w),
  composedSalads:emptyComposedSaladOrder(cafe,w),everestComposedSalads:emptyEverestComposedSaladOrder(w,cafe),
  roxanneSoup:emptyRoxanneSoupOrder(),roxanneFlatbreads:emptyRoxanneFlatbreadOrder(w),roxanneDawson:emptyRoxanneDawsonOrder()};
 const skipped=[];
 const requireSlot=(array,id,option)=>{
   const free=array.indexOf("");
   if(free<0&&!array.includes(id)){skipped.push(option.name+" exceeds the existing selection slots.");return false}
   if(free>=0&&!array.includes(id))array[free]=id;return true;
 };
 const qById=new Map(choices.map(c=>[c.id,c]));
 for(const [key,raw] of Object.entries(quantities)){
   const o=qById.get(key), rawN=Number(raw);
   if(!o||!Number.isFinite(rawN)||rawN<=0)continue;
   const n=Math.min(5000,o.allowFraction?rawN:Math.floor(rawN));
   const {kind,item}=o,id=item.id||o.mrn;
   if(!n)continue;
   switch(kind){
    case "salad":record.quantities[id]=singleQty(n);break;
    case "deli":record.deli.items[o.mrn]={...item,mrn:o.mrn};record.deli.quantities[o.mrn]=singleQty(n);break;
    case "grill":
      if(record.grill.selections[o.set]&&record.grill.selections[o.set]!==o.mrn){skipped.push(o.name+" conflicts with the Grill set selection.");break;}
      record.grill.selections[o.set]=o.mrn;record.grill.items[o.set]={...item,mrn:o.mrn};record.grill.quantities[o.set]=singleQty(n);break;
    case "grillCore":record.grill.core.items[o.mrn]={...item,mrn:o.mrn};record.grill.core.quantities[o.mrn]=singleQty(n);break;
    case "global":{
      const cat={entree:"entrees",side:"sides",subRecipe:"sauces"}[o.category];
      if(!cat){skipped.push(o.name+" has no supported Global order slot.");break;}
      if(record.global.menu&&record.global.menu!==o.menu){skipped.push(o.name+" belongs to a different Global menu.");break;}
      if(!requireSlot(record.global.selections[cat],id,o))break;
      record.global.menu=o.menu;record.global.items[id]={...item,id};record.global.quantities[id]=singleQty(n);
      break;
    }
    case "dailyBuild":{
      const block=record.dailyGlobal.builds[o.block],selections=block?.selections[o.category];
      if(!selections){skipped.push(o.name+" has no active Daily Global build slot.");break;}
      if(!requireSlot(selections,id,o))break;
      block.items[id]={...item,id};block.quantities[id]={...block.quantities[id],[o.day]:n};break;
    }
    case "daily":{
      const day=record.dailyGlobal.quantities[o.day];
      if(!day)break;
      day.lunch[o.type]=n;
      record.dailyGlobal.items[o.day+"|"+o.type]={...item,mrn:o.mrn};break;
    }
    case "dailySide":
      record.dailyGlobal.componentQuantities[o.day][id]=n;
      record.dailyGlobal.componentItems[o.day+"|"+id]={...item,mrn:o.mrn};break;
    case "breakfast":record.breakfast.selections.push(id);record.breakfast.items[id]={...item,id};record.breakfast.quantities[id]=singleQty(n);break;
    case "fresh":
      record.freshFive.quantities[id]=singleQty(n);
      if(usesDailyFreshFiveCadence(cafe,w))record.freshFive.serviceDayQuantities[id].tuesday=n;break;
    case "composed":record.composedSalads.quantities[id]=singleQty(n);break;
    case "everest":record.everestComposedSalads.quantities[o.key]=n;break;
    case "soup":record.roxanneSoup.items[id]={...item,id};record.roxanneSoup.quantities[id]=singleQty(n,item.delivery);break;
    case "flatbread":record.roxanneFlatbreads.items[id]={...item,id};record.roxanneFlatbreads.quantities[id]=singleQty(n);break;
    case "dawson":record.roxanneDawson.items[id]={...item,id};record.roxanneDawson.quantities[id]=singleQty(n);break;
   }
 }
 return {record:buildOrderRecord(record),skipped};
}
