import {
  breakfastOrderLinesForCafe, composedSaladOrderLinesForCafe, dailyGlobalPrepLinesForCafe, dailyGlobalTransferLinesForCafe, deliOrderLinesForCafe,
  everestComposedSaladOrderLinesForCafe, freshFiveOrderLinesForCafe, globalPrepLinesForCafe, globalTransferLinesForCafe, grillTransferLinesForCafe,
  leoFreshFruitLinesForCafe, orderLinesForCafe, roundedProductionEquivalentQuantity,
} from "./commissaryModel.js";
import { buildCommissaryTransfer, buildEastsideSourceTransfers, buildRoxanneDawsonTransfer, commissaryTransferValue } from "./commissaryExport.js";
import { DEFAULT_COMMISSARY_METADATA } from "./commissaryMetadata.js";
import { isCommissaryTestWeek } from "./commissaryTestWeek.js";
import { roxanneDawsonOrderLines } from "./roxanneDawsonProjection.js";
import { roxanneFlatbreadOrderLines, roxanneSoupOrderLines, SOUP_BAIN_FL_OZ } from "./roxanneCricketPrograms.js";
import { S4_GL_ACCOUNT_CODES } from "../transfer-tool/s4GlAccounts.js";
import {portionRatio,selectPortionUnitPrice} from "./recipeTracePortionPrices.js";

export const RECIPE_TRACE_V2 = "Recipe Trace v2";
const positive = n => Number(n)>0 && Number.isFinite(Number(n));
const units = {
  weight:{gram:1,g:1,kg:1000,ounce:28.349523125,pound:453.59237},
  volume:{ml:1,liter:1000,tsp:4.92892159375,tbsp:14.78676478125,floz:29.5735295625,cup:236.5882365,pint:473.176473,quart:946.352946,gallon:3785.411784},
  count:{each:1,portion:1,sandwich:1,wrap:1,plate:1},
};
const normalize=u=>({oz:"ounce",ounces:"ounce",lb:"pound",lbs:"pound",pounds:"pound",grams:"g",liter:"liter",liters:"liter","fl oz":"floz","fluid ounce":"floz","fluid ounces":"floz",cups:"cup",tablespoon:"tbsp",tablespoons:"tbsp",teaspoon:"tsp",teaspoons:"tsp",ea:"each",gallons:"gallon",quarts:"quart",pints:"pint",serving:"portion","serving(s)":"portion",servings:"portion","plate portion":"portion"})[String(u||"").toLowerCase().trim()]||String(u||"").toLowerCase().trim();
export function traceUnitConversion(from,to){
 const f=normalize(from),t=normalize(to);
 if(!f||!t)return null;
 if(f===t)return 1;
 for(const map of Object.values(units))if(map[f]&&map[t])return map[f]/map[t];
 return null;
}
function parsePortion(text){
 const m=String(text||"").trim().match(/^((?:\d+[- ])?\d+\/\d+|\d+(?:\.\d+)?)\s*-?\s*([a-z].*)$/i);
 if(!m)return null;
 const frac=m[1].match(/^(?:(\d+)[- ])?(\d+)\/(\d+)$/);
 const qty=frac?Number(frac[1]||0)+Number(frac[2])/Number(frac[3]):Number(m[1]);
 const u=m[2].toLowerCase() .replace(/\s+(?:meat|portion(?: only)?)$/,"").trim();
 if(u==="ladle-1oz")return [qty,"floz"];
 return positive(qty)?[qty,normalize(u)]:null;
}
function suppliedMeasure(unit){
 const label=String(unit||"").trim();
 const pack=label.match(/^(\d+(?:\.\d+)?)[ -]+(pound|ounce|gallon|quart|pint)[ -]+(?:bag|container)$/i);
 return pack?[Number(pack[1]),normalize(pack[2])]:[1,normalize(label)];
}
function portionsFor(node,quantity,unit,portionSource){
 const [multiple,measure]=suppliedMeasure(unit);
 quantity*=multiple;
 const portion=parsePortion(node?.u);
 if(!portion)return null;
 const ratio=traceUnitConversion(measure,portion[1]);
 if(positive(ratio))return {count:quantity*ratio/portion[0],note:""};
 const grams=portionRatio(measure,"g");
 if(!positive(grams)||!positive(node.m?.[0]))return null;
 return {count:quantity*grams/node.m[0],note:(portionSource||"Measured recipe portion")+" row "+node.m[1]+": "+node.u+" weighs "+node.m[0]+" g"};
}
const fixed=n=>Math.round(n*100);
const dedup=rows=>[...new Set(rows)];
function distributeCents(rows) {
 const exact=rows.map(r=>r.orderAmount*100);
 const floors=exact.map(x=>Math.floor(x+1e-9));
 const delta=Math.round(exact.reduce((a,b)=>a+b,0))-floors.reduce((a,b)=>a+b,0);
 const order=exact.map((v,i)=>[i,v-floors[i]]).sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
 for(let i=0;i<delta;i++)floors[order[i][0]]+=1;
 return rows.map((r,i)=>({...r,cents:floors[i]}));
}
function sourcePrices(evidence){
 const result=new Map();
 for(const node of Object.values(evidence.nodes)) for(const l of node.l||[]){
   const [mrn,name,q,u,gl,amount,status,from,row]=l;
   if(status!=="canonical"||!positive(amount)||!positive(q)||!S4_GL_ACCOUNT_CODES.has(gl)||(evidence.strictMrn&&l[12]!==mrn))continue;
   const options=result.get(mrn)||[];
   options.push({mrn,name,unit:u,unitCost:positive(l[10])?l[10]:amount/q,gl,from,row,detail:l[11]});
   result.set(mrn,options);
 }
 return result;
}
const cache=new WeakMap(), mrnCache=new WeakMap();
const reviewLeaf=(name,path,issue,opts={})=>({mrn:"",name,unit:"",gl:"",quantity:null,amount:null,status:"Needs review",reference:"",path,issue,...opts});
function hasIngredientId(evidence,mrn){
 if(!mrnCache.has(evidence))mrnCache.set(evidence,new Set(evidence.ingredientIds||[]));
 return !!mrn&&mrnCache.get(evidence).has(String(mrn));
}
function getPrices(evidence){
 if(!cache.has(evidence))cache.set(evidence,sourcePrices(evidence));
 return cache.get(evidence);
}
function recipeLeaves(evidence,mrn,factor=1,path=[],seen=new Set()){
 const id=String(mrn||""), n=evidence.nodes[id], next=[...path,id];
 const fullPath=next.join(" → ");
 if(seen.has(id))return {leaves:[reviewLeaf("Circular subrecipe",fullPath,"Circular recipe link: "+fullPath)],issues:[]};
 if(!n)return {leaves:[reviewLeaf("Ingredients not available",fullPath,"Recipe "+(id||"(missing MRN)")+" has no matching ingredient definition.")],issues:[]};
 const issues=(n.i||[]).map(x=>`${id}: ${x}`);
 const leaves=(n.l||[]).map(([ingredientMrn,name,q,unit,gl,amount,state,from,row,reason,,detail,sourceMrn])=>{
   const ready=positive(factor)&&state==="canonical"&&positive(q)&&positive(amount)&&S4_GL_ACCOUNT_CODES.has(gl)&&Boolean(from)&&positive(row)
     &&(!evidence.strictMrn||sourceMrn===ingredientMrn);
   return {mrn:ingredientMrn,name,unit,gl,quantity:positive(q)&&positive(factor)?q*factor:null,amount:ready?amount*factor:null,sourceMrn:ready?sourceMrn||ingredientMrn:"",
     status:ready?"source-backed":"Needs review",reference:from?[ `MRN ${from} · row ${row}`,detail].filter(Boolean).join(" · "):"",path:next.join(" → "),
     issue:ready?"":(!positive(factor)?name+": ordered amount cannot be verified through this subrecipe.":reason||name+": missing verified ingredient price or G/L.")};
 });
 for(const [child,amount,unit,linkSource] of n.b||[]){
   const portion=portionsFor(evidence.nodes[child],amount,unit,evidence.portionSource);
   if(!positive(portion?.count))issues.push(id+" → "+child+": cannot verify usage "+(unit||"with an unspecified unit")+" against "+(evidence.nodes[child]?.u||"the missing child portion")+".");
   const sub=recipeLeaves(evidence,child,positive(factor)&&positive(portion?.count)?factor*portion.count:null,next,new Set([...seen,id]));
   for(const leaf of sub.leaves)leaves.push({...leaf,reference:[leaf.reference,linkSource,portion?.note].filter(Boolean).join(" · ")});
   issues.push(...sub.issues);
 }
 if(!leaves.length)leaves.push(reviewLeaf("No ingredient rows",fullPath,id+" has no usable ingredient rows."));
 return {leaves,issues};
}
function itemLeaf(evidence,spec){
 const [multiple,measure]=suppliedMeasure(spec.unit);
 const matches=(getPrices(evidence).get(String(spec.mrn))||[]).filter(p=>p.gl===spec.gl&&traceUnitConversion(measure,p.unit)!=null);
 const exact=matches.filter(p=>normalize(p.unit)===measure);
 const candidates=(exact.length?exact:matches).map(p=>({...p,total:multiple*p.unitCost*traceUnitConversion(measure,p.unit)}));
 const fallback=!candidates.length&&S4_GL_ACCOUNT_CODES.has(spec.gl)?
   selectPortionUnitPrice(evidence.measuredPrices?.[String(spec.mrn)]?.filter(p=>!evidence.strictMrn||p.ingredientMrn===String(spec.mrn)),measure,spec.gl):null;
 if(fallback)return {leaves:[{mrn:spec.mrn,name:spec.name,unit:spec.unit,quantity:1,gl:spec.gl,
   amount:multiple*fallback.rate,sourceMrn:String(spec.mrn),status:"source-backed",reference:"MRN "+fallback.source.recipe+" · "+fallback.source.note,path:String(spec.mrn)}],issues:[]};
 const amount=candidates[0]?.total;
 const stable=positive(amount)&&candidates.every(p=>Math.abs(p.total-amount)<=0.000100001);
 return stable?{leaves:[{mrn:spec.mrn,name:spec.name,unit:spec.unit,quantity:1,gl:spec.gl,amount,sourceMrn:String(spec.mrn),status:"source-backed",reference:[`MRN ${candidates[0].from} · row ${candidates[0].row}`,candidates[0].detail].filter(Boolean).join(" · "),path:String(spec.mrn)}],issues:[]}
 :{leaves:[reviewLeaf(spec.name,String(spec.mrn||""),candidates.length?"Conflicting prices for this exact ingredient MRN and unit."
   :evidence.strictMrn&&!hasIngredientId(evidence,spec.mrn)?"No exact ingredient MRN found in workbook column A."
   :"Exact ingredient MRN matched, but the supplied unit and G/L have no verified price.",
   {mrn:String(spec.mrn||""),unit:spec.unit,gl:spec.gl,quantity:1})],issues:[]};
}
const whole=(line,station,group="sonic",quantity=line.total,scale=1)=>({type:"recipe",station,sourceGroup:group,
 mrn:line.mrn,name:line.name,quantity,scale,target:line.orderUnitCost});
const partial=(line,station,group)=>({type:"scope",station,sourceGroup:group,mrn:line.mrn,name:line.name,
 quantity:line.quantity*Number(line.recipeTraceQuantityPerPortion||1),unit:line.orderUnit||line.recipeTraceUnit,gl:line.glCode,finishedMrn:line.finishedMrn,finishedName:line.finishedDish,
 holds:station==="Daily Global"&&line.id===`daily-global|${line.mrn}`});
function traceScope(record){
 const fullSoup=roxanneSoupOrderLines(record).map(line=>({...whole(line,"Soup"),bain:true}));
 return [
  ...orderLinesForCafe(record).map(line=>({type:"stock-or-recipe",station:"Salad Bar",sourceGroup:"sonic",mrn:line.mrn,name:line.name,
    quantity:roundedProductionEquivalentQuantity(line,null,"Salad Bar",record.weekStart),unit:line.orderUnit,target:line.orderUnitCost,gl:line.transferGlCode,
    stockRecipeVolume:true})),
  ...grillTransferLinesForCafe(record,{includeTraceQuantity:true}).map(l=>partial(l,"Grill","sonic")),
  ...deliOrderLinesForCafe(record).map(l=>whole(l,"Deli Core")),
  ...leoFreshFruitLinesForCafe(record).map(line=>({type:"stock",station:"LEO Hand Fruit",sourceGroup:"sonic",mrn:line.mrn,name:line.name,quantity:line.total,unit:"each",target:line.orderUnitCost,gl:line.glCode})),
  ...globalTransferLinesForCafe(record).map(l=>partial(l,"Global","blueshift")),
  ...dailyGlobalTransferLinesForCafe(record).map(l=>partial(l,"Daily Global","blueshift")),
  ...breakfastOrderLinesForCafe(record).map(l=>whole(l,"Breakfast")),
  ...fullSoup,
  ...roxanneFlatbreadOrderLines(record).map(l=>whole(l,"Flatbreads")),
  ...freshFiveOrderLinesForCafe(record).map(l=>whole(l,"Fresh Five")),
  ...composedSaladOrderLinesForCafe(record).map(l=>whole(l,"Composed Salads")),
  ...everestComposedSaladOrderLinesForCafe(record).map(l=>whole(l,"Everest Composed Salads")),
  ...roxanneDawsonOrderLines(record).map(l=>whole(l,"Dawson Pop-Up","dawson")),
 ].filter(s=>positive(s.quantity));
}
function pricedGroup(spec,evidence){
 const node=evidence.nodes[String(spec.mrn)];
 let priced;
 if(spec.holds)priced={leaves:[],issues:["A whole-plate fallback does not establish what the commissary supplies."]};
 else if(evidence.strictMrn&&(spec.type==="stock"||(spec.type==="stock-or-recipe"&&!node)))priced=itemLeaf(evidence,spec);
 else if(spec.type==="stock"||(spec.type==="stock-or-recipe"&&!node)){
   const valid=positive(spec.target)&&S4_GL_ACCOUNT_CODES.has(spec.gl);
   priced=valid?{leaves:[{mrn:spec.mrn,name:spec.name,unit:spec.unit,gl:spec.gl,quantity:1,amount:spec.target,status:"approved stock unit",reference:"Commissary order catalog",path:String(spec.mrn)}],issues:[]}
     :{leaves:[],issues:["No approved cost or G/L for the ordered stock unit."]};
 }else if(spec.type==="scope"&&!node)priced=itemLeaf(evidence,spec);
 else {
   let k=spec.scale||1, orderPortion;
   if(spec.bain||spec.type==="scope"||spec.stockRecipeVolume){
     const orderedUnit=spec.bain?"floz":spec.unit;
     orderPortion=portionsFor(node,spec.bain?SOUP_BAIN_FL_OZ:1,orderedUnit,evidence.portionSource);
     k=orderPortion?.count||0;
   }
   priced=recipeLeaves(evidence,spec.mrn,k);
   if(orderPortion?.note)priced.leaves=priced.leaves.map(row=>({...row,reference:[row.reference,orderPortion.note].filter(Boolean).join(" · ")}));
 }
 const subtotal=priced.leaves.reduce((s,l)=>s+(l.amount||0),0);
 const issues=[...priced.issues,...priced.leaves.flatMap(l=>l.issue?[l.issue]:[])];
 if(spec.type!=="scope" && !positive(spec.target))issues.push("Missing authoritative order-unit Item + Waste benchmark.");
 if(positive(spec.target)&&Math.abs(subtotal-spec.target)>0.00500001)issues.push("The verified ingredient subtotal does not match the order-unit benchmark on the same basis.");
 if(!priced.leaves.length&&!issues.length)issues.push("No verified source allocations.");
 // Resolve the only allowable difference (currency rounding within a half-cent) before the ordered quantity.
 let resolved=priced.leaves;
 if(!issues.length&&positive(spec.target)&&subtotal!==spec.target){
   const index=resolved.reduce((best,x,i)=>x.amount>resolved[best].amount?i:best,0);
   if(!(resolved[index].amount+spec.target-subtotal>0))issues.push("Invalid rounding adjustment.");
   else resolved=resolved.map((x,i)=>i===index?{...x,amount:x.amount+spec.target-subtotal}:x);
 }
 const verified=!issues.length;
 const traceRows=resolved.length?resolved:[reviewLeaf(spec.name,String(spec.mrn||""),issues.join(" ")||"No verified ingredient rows.")];
 const traced=traceRows.map(row=>({...row,orderAmount:positive(row.amount)?row.amount*spec.quantity:0}));
 const rounded=distributeCents(traced);
 const rows=rounded.map(row=>({...row,transferCents:row.cents,cents:verified?row.cents:null}));
 return {...spec,ready:verified,knownForOrder:rows.reduce((sum,row)=>sum+row.transferCents,0),
  targetForOrder:positive(spec.target)?fixed(Number(spec.target)*spec.quantity):null,issues:dedup(issues),rows};
}
export function buildRecipeTraceV2({testWeek,record,evidence,metadata=DEFAULT_COMMISSARY_METADATA}){
 if(!isCommissaryTestWeek(testWeek))throw new Error("Recipe Trace v2 is restricted to the reserved TEST WEEK.");
 const classic=buildCommissaryTransfer(record,metadata);
 const dawson=buildRoxanneDawsonTransfer(record,metadata);
 const splits=buildEastsideSourceTransfers(record,metadata);
 const prep=[...globalPrepLinesForCafe(record),...dailyGlobalPrepLinesForCafe(record)].filter(x=>x.productionPhase==="sauce"||x.productionPhase==="marinade"||/sauce|marinade/i.test(x.name)).map(({name,mrn,quantity,orderUnit,delivery})=>({name,mrn,quantity,orderUnit,delivery}));
 const routes=Object.fromEntries(splits.map(({sheetName,transfer})=>[sheetName.includes("Sonic")?"sonic":"blueshift",{name:sheetName,pc:transfer.departingProfitCenter}]));
 const groups=traceScope(record).map(spec=>{
   const route=spec.sourceGroup==="dawson"?{name:dawson.departingUnit,pc:dawson.departingProfitCenter}:routes[spec.sourceGroup]||{name:classic.departingUnit,pc:classic.departingProfitCenter};
   return {...pricedGroup(spec,evidence),source:route.name,sourcePC:route.pc,receivingPC:classic.receivingProfitCenter};
 });
 return { label:RECIPE_TRACE_V2,testWeek,cafe:record.cafe,policyWeek:record.weekStart,source:evidence.source,sha:evidence.sha,portionSource:evidence.portionSource,portionSourceSha:evidence.portionSourceSha,groups,prep,
  legacyCents:fixed(commissaryTransferValue(classic)+commissaryTransferValue(dawson)),
  transferCents:groups.reduce((n,g)=>n+g.knownForOrder,0),
  verifiedCents:groups.flatMap(g=>g.rows).reduce((n,row)=>n+(row.cents||0),0),
 };
}
