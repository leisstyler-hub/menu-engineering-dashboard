import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";
import { compileIngredientCosting } from "./build-ingredient-costing-lookup.mjs";
import CATALOG from "../src/data/transferToolCatalog.json" with {type:"json"};
import { GLOBAL_ORDERING_PROGRAM } from "../src/features/commissary-ordering/globalCycleCatalog.js";
import { GLOBAL_COMMISSARY_PRODUCTION } from "../src/features/commissary-ordering/globalProductionCatalog.js";
import { GRILL_LTO_PROGRAM } from "../src/features/commissary-ordering/grillLtoCatalog.js";
import { COMMISSARY_ORDER_ITEMS } from "../src/features/commissary-ordering/commissaryCatalog.js";

const txt=x=>String(x??"").trim();
const id=x=>txt(x).replace(/^'/,"");
const out=fileURLToPath(new URL("../src/features/commissary-ordering/recipeTraceV2Evidence.json",import.meta.url));
const nodes=new Map(), wanted=new Set(CATALOG.items.map(x=>id(x.mrn)));
const amounts=(x)=>{
 const m=txt(x).match(/^(.+?)\s*x\s+(.+)$/i);
 const frac=m?.[1].match(/^(?:(\d+)[- ]+)?(\d+)\/(\d+)$/);
 const n=m&&(frac?Number(frac[1]||0)+Number(frac[2])/Number(frac[3]):Number(m[1]));
 return n>0?[n,txt(m[2]).toLowerCase()]:null;
};
function addSources(program) {
 for(const group of Object.values(program.itemTransferComponents||{}))for(const item of group||[])if(item.mrn)wanted.add(id(item.mrn));
}
addSources(GLOBAL_ORDERING_PROGRAM);addSources(GRILL_LTO_PROGRAM);
for(const row of COMMISSARY_ORDER_ITEMS)if(row.mrn)wanted.add(id(row.mrn));
for(const rule of Object.values(GLOBAL_COMMISSARY_PRODUCTION.rules))for(const field of ["outputs","transferOutputs","leoOutputs","leoTransferOutputs"]){
 for(const a of rule[field]||[]){if(a.mrn)wanted.add(id(a.mrn));for(const b of a.costComponents||[])if(b.mrn)wanted.add(id(b.mrn));}
}
const approvedUse={
 "37311.43|78326":[2,"floz","Deli Core Recipe Pack p. 6: 1/4 cup per wrap."],
};
// Scoped to TEST WEEK. These source recipes are single-ingredient, with an
// exact portion/form confirmed in the source records. Do not use menu totals,
// cross a G/L boundary, or generalize the cup weight or slice alias.
const reviewedSources=[
 {ingredient:"3767", recipe:"13404", sourceIngredient:"3767", name:"Ingredient: Lettuce, Iceberg, Shredded, Fresh",
  portion:"1 cup", unit:"cup", gl:"4111012", units:{ounce:28.349523125/72,pound:453.59237/72,g:1/72,gram:1/72,kg:1000/72},
  detail:"MenuWorks Recipe Index MRN 13404 (Dec. 14, row 328): 1 cup = 72 g."},
 {ingredient:"7552", recipe:"47955.4", sourceIngredient:"16479", name:'Ingredient: Tomatoes, Each Slice, 1/4", Fresh',
  portion:"1 slice", unit:"each", gl:"4111012", units:{each:1,slice:1},
  detail:"Named 1/4-inch, one-slice MenuWorks recipe MRN 47955.4 (Dec. 14, row 1943); its underlying thin-slice ingredient is MRN 16479."},
 {ingredient:"33154", recipe:"13404.16", sourceIngredient:"33154", name:"Ingredient: Pork, Mortadella, Sliced",
  portion:"1 ounce", unit:"ounce", gl:"4111003", units:{ounce:1,pound:16,g:1/28.349523125,gram:1/28.349523125,kg:1000/28.349523125},
  detail:"Standalone one-ingredient price with exact underlying mortadella MRN 33154."},
];
const reviewedRows=new Map(reviewedSources.map(s=>[s.recipe,[]]));
const payload=compileIngredientCosting({observeWorkbook(workbook){
 const tables=workbook.SheetNames.filter(s=>s!=="_Source Map").map(s=>{
   const rows=XLSX.utils.sheet_to_json(workbook.Sheets[s],{header:1,raw:false,blankrows:false});
   return {sheet:s,rows,ix:Object.fromEntries((rows[0]||[]).map((x,i)=>[txt(x),i]))};
 }).filter(({ix})=>ix["Recipe MRN"]!=null);
 const children=new Map();
 for(const {rows,ix} of tables)for(let i=1;i<rows.length;i++){
   const r=rows[i],p=id(r[ix["Recipe MRN"]]), child=id(r[ix["Item MRN"]]);
   if(!p||!child||p===child||Number(r[ix.Level])!==2)continue;
   if(!children.has(p))children.set(p,new Set());
   children.get(p).add(child);
 }
 const work=[...wanted];
 while(work.length)for(const mrn of children.get(work.pop())||[])if(!wanted.has(mrn)){wanted.add(mrn);work.push(mrn);}
 for(const {sheet,rows,ix} of tables)for(let i=1;i<rows.length;i++){
   const r=rows[i], g=k=>txt(r[ix[k]]), p=id(g("Recipe MRN"));
   reviewedRows.get(p)?.push({g,sheet,row:i+1});
   if(!wanted.has(p))continue;
   const level=Number(g("Level")), child=id(g("Item MRN")), ing=id(g("Ingredient MRN")), a=amounts(g("Ingredient Amount")), y=Number(g("Recipe Yield")),
     gl=g("S4 G/L Code")||g("G/L Code"),name=g("Ingredient Name");
   const node=nodes.get(p)||{name:g("Recipe Name"),portion:g("Recipe Portion Size"), direct:new Map(), children:new Map(), issues:new Set()};
   nodes.set(p,node);
   if(node.portion!==g("Recipe Portion Size")||!(y>0))node.issues.add("Conflicting portion or unsupported batch yield.");
   if(level===2&&child&&child!==p){
     const override=approvedUse[p+"|"+child];
     const edge=override||((a&&y>0)?[a[0]/y,a[1],"Ingredient Costing parent batch use ÷ yield"]:null);
     if(!edge)node.issues.add("Subrecipe quantity or yield is unavailable.");
     else if(node.children.has(child)&&JSON.stringify(node.children.get(child))!==JSON.stringify(edge))node.issues.add("Conflicting subrecipe usages for "+child);
     else node.children.set(child,edge);
   }else if(level===1&&/^ingredient$/i.test(g("Usage Type"))&&/^(AP|EP)$/i.test(g("AP/EP/Rec"))&&!/^(water|ice)$/i.test(name)){
     if(!a||!(y>0)||!ing)node.issues.add("Unusable ingredient quantity on "+(name||p));
     else node.direct.set(JSON.stringify([ing,a[0],a[1],y,gl]),[ing,name,a[0]/y,a[1],gl]);
   }else if(level<3 && !(level===1 && /^(water|ice)$/i.test(name)))node.issues.add("A workbook row could not be classified.");
 }
 return wanted;
}});
const reviewedPrices=new Map();
for(const s of reviewedSources){
 const matches=reviewedRows.get(s.recipe);
 if(matches.length!==1)continue;
 const [{g,sheet,row}]=matches;
 const amount=amounts(g("Ingredient Amount"));
 const cost=Number(g("Recipe Portion Cost").replace(/[$,]/g,""));
 if(g("Recipe Name")!==s.name||g("Recipe Portion Size")!==s.portion||Number(g("Recipe Yield"))!==1||
    !amount||amount[0]!==1||amount[1]!==s.unit||Number(g("Level"))!==1||
    !/^ingredient$/i.test(g("Usage Type"))||!/^(AP|EP)$/i.test(g("AP/EP/Rec"))||
    id(g("Ingredient MRN"))!==s.sourceIngredient||(g("S4 G/L Code")||g("G/L Code"))!==s.gl||
    !(Number.isFinite(cost)&&cost>0))continue;
 reviewedPrices.set(s.ingredient,{...s,cost,sheet,row});
}
const compressed={};
for(const [mrn,node] of nodes) {
 const v=payload.recipes[mrn];
 const prices=new Map([...(v?.components||[]),...(v?.unpricedComponents||[])].map(a=>[
   JSON.stringify([a.ingredientMrn,a.quantity,a.unit,a.recipeYield,a.glCode]),a
 ]));
 const l=[...node.direct].map(([key,v])=>{
   const p=prices.get(key);
   const type=!p?.allocationPerPortion?"missing":p.isSubstitutePrice?"substitute":/snapshot residual price/i.test(p.priceSourceNote||"")?"inferred":"canonical";
   const result=[...v,p?.allocationPerPortion||null,type,p?.priceSourceRecipeMrn||"",p?.priceSourceRow??null,p?.costReview||""];
   if(type==="canonical")return result;
   const basis=reviewedPrices.get(v[0]);
   if(!basis||basis.gl!==v[4]||!(basis.units[v[3]]>0))return result;
   const price=basis.cost*basis.units[v[3]], cost=Number((v[2]*price).toFixed(6));
   if(!(cost>0))return result;
   const sourceNote=basis.sheet+" row "+basis.row+": $"+basis.cost.toFixed(2)+" per "+basis.portion+". "+basis.detail;
   return [...v,cost,"canonical",basis.recipe,basis.row,"",price,sourceNote];
 });
 compressed[mrn]={n:node.name,u:node.portion,l,b:[...node.children].map(([mrn,edge])=>[mrn,...edge]),i:[...node.issues]};
}
const wb=fileURLToPath(new URL(".."+payload.resource.file.replace(/^\//,"/public/"),import.meta.url));
const body=JSON.stringify({source:payload.resource.title,sha:createHash("sha256").update(readFileSync(wb)).digest("hex"),nodes:compressed})+"\n";
if(process.argv.includes("--check")){
 if(readFileSync(out,"utf8").replace(/\r\n/g,"\n")!==body)throw new Error("Recipe Trace v2 source evidence is stale.");
}else writeFileSync(out,body);
console.log("Recipe Trace v2 recipe nodes:",Object.keys(compressed).length);
