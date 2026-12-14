import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import XLSX from "xlsx";
import {priceUnit,pricePortion,portionRatio,sameMeasuredPortion,portionUnitPrice,selectPortionUnitPrice} from "../src/features/commissary-ordering/recipeTracePortionPrices.js";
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
const portionFile=fileURLToPath(new URL("../src/features/commissary-ordering/recipeTraceV2MeasuredPortions.json",import.meta.url));
const portionInputArg=process.argv.indexOf("--recipe-index");
const portionInput=portionInputArg>=0?process.argv[portionInputArg+1]:null;
if(portionInputArg>=0&&(!portionInput||process.argv.includes("--check")))throw new Error("Use --recipe-index <MenuWorks CSV> to refresh the measured-portion projection.");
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
// Scoped to TEST WEEK. Workbook column A is the identity, never a similar name.
// A reviewed standalone recipe title can differ only when column A is identical.
const reviewedAliases=new Map([
 ["13404.16",{source:"33154",name:"Ingredient: Pork, Mortadella, Sliced"}],
]);
const form=x=>txt(x).replace(/^Ingredient:\s*/i,"").toLowerCase().match(/[a-z0-9/]+/g)?.sort().join("|");
const candidateRows=new Map(), ingredientIds=new Set();
const portionRows=new Map();
let portionSnapshot;
if(portionInput){
 const bytes=readFileSync(portionInput), book=XLSX.read(bytes,{raw:true,type:"buffer"});
 const rows=XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]],{raw:false,defval:""});
 for(const r of rows){
   const key=id(r["Recipe Number"]);
   if(!key||!r["Recipe Name"])continue;
   const grams=Number(r["Portion Weight (g)"]);
   const portion=txt(r["Portion Size"]);
   if(!(grams>0)||!pricePortion(portion))continue;
   const entry=[portion,grams,r.__rowNum__+1,form(r["Recipe Name"])];
   const old=portionRows.get(key);
   if(!portionRows.has(key))portionRows.set(key,entry);
   else if(old&&(!sameMeasuredPortion(old[0],portion)||old[1]!==grams||old[3]!==entry[3]))portionRows.set(key,null);
 }
 portionSnapshot={source:"MenuWorks Recipe Index (Dec. 14)",sha:createHash("sha256").update(bytes).digest("hex"),rows:{}};
}else {
 portionSnapshot=JSON.parse(readFileSync(portionFile,"utf8"));
 for(const [k,v] of Object.entries(portionSnapshot.rows))portionRows.set(k,v);
}
const payload=compileIngredientCosting({observeWorkbook(workbook){
 const tables=workbook.SheetNames.filter(s=>s!=="_Source Map").map(s=>{
   const rows=XLSX.utils.sheet_to_json(workbook.Sheets[s],{header:1,raw:false,blankrows:false});
   return {sheet:s,rows,ix:Object.fromEntries((rows[0]||[]).map((x,i)=>[txt(x),i]))};
 }).filter(({ix})=>ix["Recipe MRN"]!=null);
 if(!tables.length||tables.some(({ix})=>ix["Ingredient MRN"]!==0))
   throw new Error("Recipe Trace requires Ingredient MRN in workbook column A.");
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
   if(id(r[0]))ingredientIds.add(id(r[0]));
   const leaf={
     sheet,row:i+1,recipe:p,name:g("Recipe Name"),portion:g("Recipe Portion Size"),
     yield:Number(g("Recipe Yield")),mrn:id(r[0]),identity:g("Ingredient Name"),
     amount:amounts(g("Ingredient Amount")),gl:g("S4 G/L Code")||g("G/L Code"),
     cost:Number(g("Recipe Portion Cost").replace(/[$,]/g,"")),
     level:Number(g("Level")),usage:g("Usage Type"),kind:g("AP/EP/Rec"),
   };
   if(leaf.name.startsWith("Ingredient:")){
     const list=candidateRows.get(p)||[];
     list.push(leaf);
     candidateRows.set(p,list);
   }
   if(!wanted.has(p))continue;
   const level=Number(g("Level")), child=id(g("Item MRN")), ing=id(r[0]), a=amounts(g("Ingredient Amount")), y=Number(g("Recipe Yield")),
     gl=g("S4 G/L Code")||g("G/L Code"),name=g("Ingredient Name");
   const node=nodes.get(p)||{name:g("Recipe Name"),portion:g("Recipe Portion Size"), direct:new Map(), children:new Map(), unresolved:new Map(), issues:new Set()};
   nodes.set(p,node);
   if(node.portion!==g("Recipe Portion Size")||!(y>0))node.issues.add("Conflicting portion or unsupported batch yield.");
   if(level===2&&child&&child!==p){
     const override=approvedUse[p+"|"+child];
     const edge=override||((a&&y>0)?[a[0]/y,a[1],"Ingredient Costing parent batch use ÷ yield"]:null);
     if(!edge||(node.children.has(child)&&JSON.stringify(node.children.get(child))!==JSON.stringify(edge))){
       node.children.set(child,[null,edge?.[1]||"","Workbook subrecipe usage missing or conflicting."]);
     }else node.children.set(child,edge);
   }else if(level===1&&/^ingredient$/i.test(g("Usage Type"))&&/^(AP|EP)$/i.test(g("AP/EP/Rec"))&&!/^(water|ice)$/i.test(name)){
     if(!a||!(y>0)||!ing){
       const reason=!ing?"No ingredient MRN in workbook column A.":"Ingredient quantity or batch yield is unavailable.";
       node.unresolved.set(JSON.stringify([ing,name,a,y,gl]),[ing,name||"Unidentified ingredient",a&&y>0?a[0]/y:null,a?.[1]||"",gl,null,"missing",p,i+1,reason]);
     }else node.direct.set(JSON.stringify([ing,a[0],a[1],y,gl]),[ing,name,a[0]/y,a[1],gl]);
   }else if(level<3 && !(level===1 && /^(water|ice)$/i.test(name)))node.issues.add("A workbook row could not be classified.");
 }
 return wanted;
}});
// Only keep portion records for verified single-ingredient source recipes.
const measuredPrices=new Map();
const supported=new Set([...nodes.values()].flatMap(node=>[...node.direct.values()].map(a=>a[0])));
for(const [recipe,rows] of candidateRows){
 const s=rows[0], alias=reviewedAliases.get(recipe), target=s.mrn;
 if(!supported.has(target)||!s.mrn||rows.some(r=>JSON.stringify([
   r.name,r.portion,r.yield,r.mrn,r.identity,r.amount,r.gl,r.cost,r.level,r.usage,r.kind
 ])!==JSON.stringify([s.name,s.portion,s.yield,s.mrn,s.identity,s.amount,s.gl,s.cost,s.level,s.usage,s.kind])))continue;
 if(alias?alias.name!==s.name||alias.source!==s.mrn:form(s.name)!==form(s.identity))continue;
 if(s.level!==1||!/^ingredient$/i.test(s.usage)||!/^(AP|EP)$/i.test(s.kind)||!/^\d{7}$/.test(s.gl)
    ||!s.amount||!(s.cost>0&&s.yield>0))continue;
 const portion=pricePortion(s.portion);
 const scale=portion&&portionRatio(s.amount[1],portion[1],alias?.sliceAlias);
 if(!(scale>0)||Math.abs(s.amount[0]/s.yield*scale-portion[0])>1e-7)continue;
 const weight=portionRows.get(recipe);
 const measured=weight&&sameMeasuredPortion(s.portion,weight[0])&&weight[3]===form(s.name)?weight:null;
 if(portionInput&&measured)portionSnapshot.rows[recipe]=measured;
 const detail=[];
 if(alias?.sliceAlias)detail.push('Named 1/4-inch, one-slice recipe; underlying thin-slice ingredient MRN '+s.mrn+'.');
 if(measured)detail.push(portionSnapshot.source+" MRN "+recipe+" row "+measured[2]+": "+measured[0]+" = "+measured[1]+" g.");
 const data={recipe,row:s.row,ingredientMrn:s.mrn,gl:s.gl,quantity:portion[0],unit:portion[1],grams:measured?.[1]||null,
   sliceAlias:Boolean(alias?.sliceAlias),cost:s.cost,note:s.sheet+" row "+s.row+": $"+s.cost.toFixed(2)+" per "+s.portion+". "+detail.join(" ")};
 const prices=measuredPrices.get(target)||[];
 prices.push(data);
 measuredPrices.set(target,prices);
}
const childIds=new Set([...nodes.values()].flatMap(n=>[...n.children.keys()]));
const compressed={};
for(const [mrn,node] of nodes) {
 const weight=portionRows.get(mrn);
 // Do not carry the full Recipe Index; include only exact used child measures.
 const nodeWeight=childIds.has(mrn)&&weight&&sameMeasuredPortion(node.portion,weight[0])&&weight[3]===form(node.name)?weight:null;
 if(portionInput&&nodeWeight)portionSnapshot.rows[mrn]=nodeWeight;
 const v=payload.recipes[mrn];
 const prices=new Map([...(v?.components||[]),...(v?.unpricedComponents||[])].map(a=>[
   JSON.stringify([a.ingredientMrn,a.quantity,a.unit,a.recipeYield,a.glCode]),a
 ]));
 const l=[...node.direct].map(([key,v])=>{
   const p=prices.get(key);
   const exact=Boolean(p?.priceSourceMrn)&&p.priceSourceMrn===v[0];
   const inferred=exact&&/snapshot residual price/i.test(p?.priceSourceNote||"");
   const native=exact&&!inferred&&!p.isSubstitutePrice&&p.allocationPerPortion>0;
   const type=native?"canonical":inferred?"inferred":"missing";
   const reason=native?"":inferred?v[1]+": exact MRN "+v[0]+" has a recipe remainder estimate, not a verified ingredient price."
     :p?.allocationPerPortion&&!exact?v[1]+": available reference uses a different ingredient MRN."
     :v[1]+": exact MRN "+v[0]+" is in column A, but there is no verified price for "+v[3]+".";
   const result=[...v,native?p.allocationPerPortion:null,type,exact?p.priceSourceRecipeMrn||"":"",exact?p.priceSourceRow??null:null,reason,
     native?p.unitPrice:null,native?p.priceSourceConversion||"":"",exact?p.priceSourceMrn:""];
   if(native&&priceUnit(p.priceSourceUnit)===priceUnit(v[3]))return result;
   if(/^Conflicting canonical prices/.test(p?.costReview||"")){result[9]=p.costReview;return result;}
   const sources=(measuredPrices.get(v[0])||[]).filter(s=>s.gl===v[4]);
   const match=selectPortionUnitPrice(sources,v[3],v[4]);
   if(native&&(!match||priceUnit(match.source.unit)!==priceUnit(v[3])))return result;
   if(!match){
     if(sources.length&&type==="missing"){
       const units=sources.map(s=>s.quantity+" "+s.unit).join(" or ");
       result[9]=sources.some(s=>portionUnitPrice(s,v[3])!=null)?"Conflicting portion prices for "+v[1]+"."
       :v[1]+": source price exists per "+units+"; no verified conversion to "+v[3]+".";
     }
     return result;
   }
   const cost=Number((v[2]*match.rate).toFixed(6));
   if(!(cost>0))return result;
   return [...v,cost,"canonical",match.source.recipe,match.source.row,"",match.rate,match.source.note,match.source.ingredientMrn];
 });
 compressed[mrn]={n:node.name,u:node.portion,l:[...l,...node.unresolved.values()],b:[...node.children].map(([mrn,edge])=>[mrn,...edge]),i:[...node.issues],...(nodeWeight?{m:[nodeWeight[1],nodeWeight[2]]}:{})};
}
if(portionInput)writeFileSync(portionFile,JSON.stringify(portionSnapshot)+"\n");
const wb=fileURLToPath(new URL(".."+payload.resource.file.replace(/^\//,"/public/"),import.meta.url));
const body=JSON.stringify({strictMrn:true,ingredientIds:[...ingredientIds].sort(),source:payload.resource.title,sha:createHash("sha256").update(readFileSync(wb)).digest("hex"),portionSource:portionSnapshot.source,portionSourceSha:portionSnapshot.sha,measuredPrices:Object.fromEntries(measuredPrices),nodes:compressed})+"\n";
if(process.argv.includes("--check")){
 if(readFileSync(out,"utf8").replace(/\r\n/g,"\n")!==body)throw new Error("Recipe Trace v2 source evidence is stale.");
}else writeFileSync(out,body);
console.log("Recipe Trace v2 recipe nodes:",Object.keys(compressed).length);
