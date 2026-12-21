import {parseReferenceQuantity, convertReferenceQuantity, referenceUnit} from "../../src/features/transfer-tool/ingredientTransferContract.js";
const words={one:"1",two:"2",three:"3",four:"4",five:"5",six:"6",seven:"7",eight:"8",nine:"9",ten:"10",eleven:"11",twelve:"12"};
// Format normalization only. Keep brand, prep, thickness, fractions and decimals.
export function exactNameKey(value){
 return String(value??"").normalize("NFKC").toLowerCase().replace(/\u2044/g,"/")
  .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[-\s]+(?=inch(?:es)?\b)/g,(_,n)=>words[n]+" ")
  .replace(/(\d)\s*(?:"{1,2}|″|”|“|inch(?:es)?\b)/g,"$1 inch")
  .replace(/([a-z])['’](?=[a-z])/g,"$1").replace(/(\d),(\d{3})\b/g,"$1$2")
  .replace(/[^a-z0-9./]+/g," ").replace(/\.(?!\d)/g," ").trim().replace(/\s+/g," ");
}
const slicedCheeses=new Map([["1605",[exactNameKey("Cheese, American, Pre-Sliced, .5 oz, Great Lakes"),0.5]],["1688",[exactNameKey("Cheese, Swiss, Pre-Sliced, .75 oz, Great Lakes"),0.75]]]);
const timedSprays=new Set(["174705","7952"]);
export function productBasis(mrn,name,amount){
 if(!amount || !(amount.quantity>=0))return null;
 const unit=referenceUnit(amount.unit).replace(/^can\s*#\s*10$/,"can #10").replace(/^bnch$/,"bunch");
 const product=exactNameKey(name);
 if(String(mrn)==="7582" && product===exactNameKey('Tortilla Wrap, Tomato Basil, 12", Ole Mexican')){
  if(unit==="each"||unit==="wrap")return {quantity:amount.quantity,unit:"each"};
  const oz=convertReferenceQuantity(amount.quantity,unit,"ounce");
  if(oz!==null)return {quantity:oz/0.25,unit:"each"};
 }
 if(String(mrn)==="85222" && product===exactNameKey("Cheese, Mozzarella, Balls, Ciliegine, 0.33oz, Fresh")){
  if(unit==="each")return {quantity:amount.quantity,unit:"each"};
  const oz=convertReferenceQuantity(amount.quantity,unit,"ounce");
  if(oz!==null)return {quantity:oz/0.33,unit:"each"};
 }
 if(String(mrn)==="2105" && product===exactNameKey("Cucumbers, Fresh, Scored, Sliced, Thin, Each Slice") && (unit==="slice"||unit==="each"))return {quantity:amount.quantity,unit:"each"};
 const cheese=slicedCheeses.get(String(mrn));
 if(cheese && exactNameKey(name)===cheese[0]){
  if(unit==="slice"||unit==="each")return {quantity:amount.quantity,unit:"each"};
  const oz=convertReferenceQuantity(amount.quantity,unit,"ounce");
  if(oz!==null)return {quantity:oz/cheese[1],unit:"each"};
 }
 // For these exact products, a recipe spray counts as one spray at the sole documented standard. Never convert between seconds and spray or from another product.
 if(timedSprays.has(String(mrn)) && /^(?:spray|sprays)(?:\s*\(\s*1\s*sec(?:ond)?\s*\/\s*spray\s*\))?$/.test(unit))
   return {quantity:amount.quantity,unit:"spray-1-second"};
 for(const target of ["ounce","floz"]){
  const q=convertReferenceQuantity(amount.quantity,unit,target);
  if(q!==null)return {quantity:q,unit:target};
 }
 return {quantity:amount.quantity,unit};
}
export function convertSameProduct(mrn,name,value,to){
 const a=productBasis(mrn,name,value),b=productBasis(mrn,name,{quantity:1,unit:to});
 return a&&b&&a.unit&&a.unit===b.unit&&b.quantity>0?a.quantity/b.quantity:null;
}
const normalizeAmount = (mrn,value) => {
 const x=parseReferenceQuantity(value);
 // A single source typo repeats the full amount twice. Only remove a byte-equivalent repeat.
 const repeated=String(value??"").trim().match(/^(.+?)\s+\1$/);
 const repaired=repeated&&parseReferenceQuantity(repeated[1]);
 return String(mrn)==="74620" && repaired?.unit==="cup" ? repaired : x;
};
export function attachReference(row){return {...row,parsed:normalizeAmount(row.mrn,row.amount)};}
export function averageCompetingPrices(rawRows){
 // Keep Kikkoman $0.4012/4 oz plus its independently measured cup price.
 const rows=rawRows.filter(r=>!(r.mrn==="48655"&&[3482,3484].includes(r.sourceRow))).map(attachReference),groups=new Map(), adjusted=[];
 for(const r of rows){
  if(!Number.isFinite(r.cost)||r.cost<0)continue;
  const basis=productBasis(r.mrn,r.name,r.parsed);
  const product=exactNameKey(r.name);
  if(!basis?.unit||!product||!(basis.quantity>0))continue;
  if(/\d/.test(basis.unit)&&!["spray-1-second","can #10"].includes(basis.unit))continue;
  const key=JSON.stringify([r.mrn,product,basis.unit]);
  const a=groups.get(key)||[];
  a.push({r,basis,rate:r.cost/basis.quantity,rounding:0.00005/basis.quantity});groups.set(key,a);
 }
 for(const pool of groups.values()){
  if(pool.length<2||pool.some(x=>x.rate===0))continue;
  const bins=[];
  for(const x of [...pool].sort((a,b)=>a.rate-b.rate||a.rounding-b.rounding||a.r.sourceRow-b.r.sourceRow)){
   const b=bins.at(-1);
   if(!b||x.rate-b.first.rate>x.rounding+b.first.rounding+1e-12)bins.push({first:x,best:x});
   else if(x.rounding<b.best.rounding) b.best=x;
  }
  if(bins.length<2)continue;
  // One vote per distinct rate, not per duplicate workbook row. Prefer the least-rounded observation.
  const variants=bins.map(x=>x.best.rate);
  const mean=variants.reduce((a,b)=>a+b,0)/variants.length;
  for(const x of pool){
   x.r.originalCost=x.r.cost;
   x.r.cost=Number((mean*x.basis.quantity).toFixed(10));
   x.r.rateAverage={basis:x.basis.unit,rate:mean,variantCount:variants.length};
  }
  adjusted.push({mrn:pool[0].r.mrn,product:pool[0].r.name,basis:pool[0].basis.unit,variants,mean,sourceRows:pool.map(x=>x.r.sourceRow)});
 }
 return {rows,adjusted};
}
