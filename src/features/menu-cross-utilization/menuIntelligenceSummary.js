import {ingredientBenchmark,marketChange,MARKET_SERIES} from './marketTrendModel.js';

export function summarizeMenuIntelligence(data,snapshot,months=1){
  const menus=data.menus.filter(menu=>menu.hasIngredientData);
  const eligible=new Set(menus.map(menu=>menu.name));
  const pairs=data.pairs.filter(pair=>eligible.has(pair.a)&&eligible.has(pair.b)&&pair.a!==pair.b);
  const recipeCoverage=data.source==='recipe-ingredient-presence';
  const byKey=new Map();
  if(recipeCoverage)for(const menu of menus)for(const key of new Set(menu.matchKeys)){
    if(!byKey.has(key))byKey.set(key,{key,label:data.ingredientLabels[key],menus:[],benchmark:ingredientBenchmark(data.ingredientLabels[key])});
    byKey.get(key).menus.push(menu.name);
  }
  const ingredients=[...byKey.values()].sort((a,b)=>b.menus.length-a.menus.length||a.label.localeCompare(b.label));
  const categories=MARKET_SERIES.map(category=>{
    const members=ingredients.filter(row=>row.benchmark?.id===category.id);
    const series=snapshot?.series.find(row=>row.id===category.id);
    return {...category,ingredients:members,ingredientCount:members.length,menuCount:new Set(members.flatMap(row=>row.menus)).size,...(series?marketChange(series.observations,months):{change:null}),observations:series?.observations||[]};
  });
  return {recipeCoverage,menuCount:data.menus.length,usableMenuCount:menus.length,comparisonCount:pairs.length,averageOverlap:pairs.length?pairs.reduce((sum,pair)=>sum+pair.overlapPercent,0)/pairs.length:null,
    topPairs:[...pairs].filter(pair=>pair.sharedCount>0).sort((a,b)=>b.overlapPercent-a.overlapPercent||b.sharedCount-a.sharedCount||a.a.localeCompare(b.a)||a.b.localeCompare(b.b)).slice(0,6),
    ingredients,sharedIngredientCount:ingredients.filter(row=>row.menus.length>1).length,unmatchedCount:ingredients.filter(row=>!row.benchmark).length,categories};
}
