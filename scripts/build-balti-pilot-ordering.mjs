import fs from 'node:fs';
import assert from 'node:assert/strict';
import { buildMenuWorksImportReview } from '../src/features/recipe-database/menuWorksImport.js';
import { transferPackRecipeTree, convertGlobalRecipeOutput } from '../api/_lib/globalRecipeQuantities.js';
import { exactNameKey } from '../api/_lib/ingredientPriceNormalization.js';
import { parseReferenceQuantity as parse } from '../src/features/transfer-tool/ingredientTransferContract.js';
import { isGlobalUnitProteinIngredient, isGlobalUnitRiceOrNaanIngredient } from '../src/features/commissary-ordering/ingredientResponsibility.js';
import { isExcludedLoosePrepItem } from '../src/features/commissary-ordering/commissaryPrepPolicy.js';
import db from '../api/data/ingredientMappingMaster.json' with {type:'json'};
const bytes=fs.readFileSync(process.argv[2]);
const {importedRows}=await buildMenuWorksImportReview({name:'Balti Pilot Index.csv',arrayBuffer:async()=>new TextEncoder().encode(new TextDecoder('windows-1252').decode(bytes)).buffer},[]);
const menu='AMZ: Balti Pilot', unitSupplied=new Set(['165741.34','165741.21','155592','97343.4','158745']);
assert.equal(importedRows.length,28);
const ids = new Map();
for(const {mrn,name,cost} of db.references){
 if(cost==null)continue;
 const k=exactNameKey(name);if(!ids.has(k)) ids.set(k,new Set());ids.get(k).add(mrn);
}
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const mixed=new Set(['104707.7','153947.2','212486.23','212486.24','212486.25','212486.26','212486.27','165741.114']);
const cookedInUnit=new Set(['165741.115','165741.112','165741.117','165741.116']);
const omittedEdges=new Set([...unitSupplied,'38424.5']);
const items=importedRows.filter(r=>!unitSupplied.has(String(r.mrn))&&r.category!=='extension').map(r=>{
 const mrn=String(r.mrn),id='global|amz-balti-pilot|'+mrn+'|'+slug(r.portion);
 const category=r.category==='subRecipe'?'subRecipe':r.station==='Side'?'side':r.category;
 assert(Number(r.trueCost)>0);
 return {id,menu,mrn,name:r.item,portion:r.portion,category,itemWasteCost:r.trueCost};
});
function outputs(item){
 const {mrn,portion,name}=item;
 if(!mixed.has(mrn)){
   const measure=parse(portion);
   const count=measure?.unit==='each';
   const quant=measure?.unit==='serving'?1:measure?.quantity;
   assert(quant>0,[mrn,portion].join(' '));
   return [{mrn,name,quantity:quant,unit:count?'each':measure.unit==='serving'?'portion':measure.unit,productionPhase:item.category==='subRecipe'?'Sauces':''}];
 }
 const p=transferPackRecipeTree(mrn,portion,db.drilldown.recipes[mrn],db.drilldown.subrecipes,{preferred:'balti-pilot',menu,exactIngredientIds:ids,repair:true});
 const root=p.instances[p.root], r=parse(portion), native=parse(root.portion);
 const q=convertGlobalRecipeOutput(r,native.unit,root.packOutputBridges);
 assert(q!=null,mrn);
 function walk(node,portions,top){
   const leaves=node.ingredients.flatMap(row=>{
      if(/^water(?:,.*)?$/i.test(row.name)||isGlobalUnitProteinIngredient(row.name)||isGlobalUnitRiceOrNaanIngredient(row.name)||isExcludedLoosePrepItem(row.name)||!row.mrn) return [];
      assert(row.quantity>0&&row.yield>0,row.name);
      return [{mrn:row.mrn,name:row.name,quantity:row.quantity/row.yield*portions,unit:row.unit,productionPhase:''}];
   });
   return [...leaves,...node.edges.flatMap(edge=>{
     if(omittedEdges.has(edge.mrn))return [];
     const child=p.instances[edge.sourceId], amount=parse(edge.amount);
     assert(child&&amount&&node.batchServings>0,edge.name);
     const x=portions/(edge.parentYield||node.batchServings);
     if(cookedInUnit.has(edge.mrn)){
       const cp=parse(child.portion), cv=convertGlobalRecipeOutput(amount,cp.unit,child.packOutputBridges);
       assert(cv!=null,edge.name);
       return walk(child,x*cv/cp.quantity,false);
     }
     return [{mrn:edge.mrn,name:child.name.replace(/^(?:AMZ|EURNA?|THJV)[: ]+|\s*\(Commissary\)\s*$/gi,''),quantity:amount.quantity*x,unit:amount.unit,productionPhase:/marinade|sauce|chutney|raita|mustard|stock/i.test(edge.name)?'Sauces':''}];
   })];
 }
 return walk(root,q/native.quantity,true);
}
const prep=Object.fromEntries(items.map(item=>[item.id,outputs(item).map(r=>({...r,id:'global-prep|balti-pilot|'+r.mrn+'|'+r.unit,quantity:Number(r.quantity.toFixed(8))}))]));
assert.equal(items.length,22);
const out='// From Balti Pilot Index and Recipe Pack 1; orderable portions and shipment components only.\nexport const BALTI_PILOT_MENU = Object.freeze('+JSON.stringify({menu,label:'Balti Pilot',items},null,2)+');\nexport const BALTI_PILOT_PREP = Object.freeze('+JSON.stringify(prep,null,2)+');\n';
fs.writeFileSync('src/features/commissary-ordering/baltiPilotCatalog.js',out);
console.log(JSON.stringify({items:items.length,prep:prep[items.find(x=>x.mrn==='212486.23').id]},null,2));
