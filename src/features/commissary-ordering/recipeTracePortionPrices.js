// Used only by Recipe Trace v2 and its evidence compiler. A volume is never
// treated as a weight; an exact measured portion is required to bridge them.
const families=[
 {g:1,kg:1000,ounce:28.349523125,pound:453.59237},
 {ml:1,liter:1000,tsp:4.92892159375,tbsp:14.78676478125,floz:29.5735295625,cup:236.5882365,pint:473.176473,quart:946.352946,gallon:3785.411784},
 {each:1},
 {slice:1},
];
export function priceUnit(x){
 const u=String(x??"").trim().toLowerCase();
 return ({oz:"ounce",ounces:"ounce",lb:"pound",lbs:"pound",pounds:"pound",gram:"g",grams:"g",
 kilograms:"kg",kilogram:"kg","fl oz":"floz","fluid ounce":"floz","fluid ounces":"floz",
 milliliter:"ml",milliliters:"ml",litre:"liter",litres:"liter",liters:"liter",cups:"cup",
 teaspoon:"tsp",teaspoons:"tsp",tablespoon:"tbsp",tablespoons:"tbsp",pints:"pint",quarts:"quart",
 gallons:"gallon",slices:"slice",ea:"each"})[u]||u;
}
export function pricePortion(str){
 const m=String(str??"").trim().match(/^((?:\d+[- ]+)?\d+\/\d+|\d*\.\d+|\d+)\s+([a-z].*)$/i);
 if(!m)return null;
 const f=m[1].match(/^(?:(\d+)[- ]+)?(\d+)\/(\d+)$/);
 const n=f?Number(f[1]||0)+Number(f[2])/Number(f[3]):Number(m[1]);
 const u=m[2].toLowerCase()==="ladle-1oz"?"floz":priceUnit(m[2]);
 return Number.isFinite(n)&&n>0&&families.some(group=>Object.hasOwn(group,u))?[n,u]:null;
}
export function portionRatio(from,to,allowEachSlice=false){
 const f=priceUnit(from),t=priceUnit(to);
 for(const g of families)if(Object.hasOwn(g,f)&&Object.hasOwn(g,t))return g[f]/g[t];
 if(allowEachSlice&&((f==="each"&&t==="slice")||(f==="slice"&&t==="each")))return 1;
 return null;
}
export function sameMeasuredPortion(a,b){
 const f=pricePortion(a),t=pricePortion(b);
 const ratio=f&&t&&portionRatio(f[1],t[1]);
 return !!ratio&&Math.abs(f[0]*ratio-t[0])<=1e-7;
}
export function portionUnitPrice(source,requestedUnit){
 if(!(source.cost>0&&source.quantity>0))return null;
 const ratio=portionRatio(requestedUnit,source.unit,source.sliceAlias);
 if(ratio>0)return source.cost/source.quantity*ratio;
 const grams=portionRatio(requestedUnit,"g");
 if(grams>0&&source.grams>0)return source.cost/source.grams*grams;
 return null;
}
export function selectPortionUnitPrice(sources,unit,gl){
 const matches=(sources||[]).filter(s=>s.gl===gl).map(source=>({source,rate:portionUnitPrice(source,unit)}))
 .filter(({rate})=>Number.isFinite(rate)&&rate>0)
 .sort((a,b)=>String(a.source.recipe).localeCompare(String(b.source.recipe))||a.source.row-b.source.row);
 if(!matches.length)return null;
 const exact=matches.filter(({source})=>priceUnit(unit)===priceUnit(source.unit));
 const direct=matches.filter(({source})=>portionRatio(unit,source.unit,source.sliceAlias)>0);
 const pool=exact.length?exact:direct.length?direct:matches;
 return pool.every(({rate})=>Math.abs(rate-pool[0].rate)<=0.0001)?pool[0]:null;
}
