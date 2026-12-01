import {PAN_REFERENCE,PAN_FILL,portionCups} from './wpPanEstimate.js';
export const isDemoFood=food=>(food?.menus||[]).some(m=>m==='AMZ: Andes'||m==='AMZ: Pho');
const positive=n=>n!==''&&n!=null&&Number.isFinite(Number(n))&&Number(n)>0;
const mean=values=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
// Editable planning averages, never source values or qualification inputs.
export function demoPanEstimate(entry,food,catalog,source) {
 if(!isDemoFood(food)||food.conflict||!PAN_REFERENCE[entry.panSize]||!positive(entry.totalPans)||!Number.isInteger(Number(entry.totalPans)))return source;
 if(source?.pounds!=null&&source?.cost!=null&&!entry.demoLbPerPan&&!entry.demoCostPerLb)return source;
 const peers=catalog.filter(f=>!f.conflict&&f.category===food.category);
 const density=mean(peers.filter(f=>positive(f.massOz)&&portionCups(f.portion)).map(f=>f.massOz/16/portionCups(f.portion)));
 // Half a pound per cup is a water-density reference when no comparable yield exists.
 const lbPerCup=density??.5;
 const volume=PAN_REFERENCE[entry.panSize].quarts*4*PAN_FILL;
 const lbPerPan=entry.demoLbPerPan===undefined?volume*lbPerCup:Number(entry.demoLbPerPan);
 const sourceRate=positive(food.costPerLb)?food.costPerLb:positive(food.massOz)&&Number.isFinite(food.cost)&&food.cost>=0?food.cost/(food.massOz/16):null;
 const peerRate=mean(peers.filter(f=>positive(f.costPerLb)).map(f=>f.costPerLb));
 const allRate=mean(catalog.filter(f=>!f.conflict&&positive(f.costPerLb)).map(f=>f.costPerLb));
 const costPerLb=entry.demoCostPerLb===undefined?(sourceRate??peerRate??allRate):Number(entry.demoCostPerLb);
 if(!positive(lbPerPan)||costPerLb==null||!Number.isFinite(costPerLb)||costPerLb<0)return source;
 const pounds=lbPerPan*Number(entry.totalPans);
 const servings=positive(food.massOz)?pounds*16/food.massOz:volume*Number(entry.totalPans)/(portionCups(food.portion)||.5);
 if(![pounds,servings,pounds*costPerLb].every(Number.isFinite))return source;
 return {pounds,cost:pounds*costPerLb,servings,approximate:true,sourceSha256:null,reason:'',demoAverage:true,lbPerPan,costPerLb,basis:`Planning average: ${density==null?'water-density reference':'mean comparable category density'} at 80% fill; ${sourceRate!=null?'item cost per lb':'mean comparable cost per lb'}. Editable demo estimate; source serving retained.`};
}
