import {suggestCommodityFamily} from './commodityIntelligenceModel.js';

export const MARKET_SERIES=Object.freeze([
  {id:'WPU0221',title:'Meats',family:'Meat'},
  {id:'WPU022101',title:'Beef and veal products, fresh or frozen',family:'Beef'},
  {id:'WPU022104',title:'Pork products, fresh, frozen or processed, except sausage',family:'Pork'},
  {id:'WPU0222',title:'Processed poultry',family:'Poultry'},
  {id:'WPU023',title:'Dairy products',family:'Dairy'},
  {id:'WPU027',title:'Fats and oils',family:'Oils'},
  {id:'WPU021203',title:'Wheat flour',family:'Wheat flour'},
  {id:'WPU0111',title:'Fresh fruits and melons',family:'Fruit'},
  {id:'WPU0113',title:'Fresh and dry vegetables',family:'Vegetables'},
]);
export function marketChange(observations,months=1) {
  if(![1,3,12].includes(Number(months)))return {change:null};
  const sorted=[...observations].sort((a,b)=>a.period.localeCompare(b.period));
  const latest=sorted.at(-1);if(!latest)return {change:null};
  const [year,month]=latest.period.split('-').map(Number);
  const date=new Date(Date.UTC(year,month-1-Number(months),1));
  const previousPeriod=date.toISOString().slice(0,7);
  const previous=sorted.find(row=>row.period===previousPeriod);
  return {period:latest.period,previousPeriod,change:previous?.value>0?(latest.value/previous.value-1)*100:null};
}
export function marketHistoryWindow(observations,months=24){
  if(![12,24,36].includes(Number(months))||!observations.length)return [];
  const rows=[...observations].sort((a,b)=>a.period.localeCompare(b.period));
  const index=period=>Number(period.slice(0,4))*12+Number(period.slice(5))-1;
  const earliest=index(rows.at(-1).period)-Number(months)+1;
  return rows.filter(row=>index(row.period)>=earliest);
}
export function sourceState(retrievedAt,latestPeriod,now=new Date().toISOString()) {
  const age=(Date.parse(now)-Date.parse(retrievedAt))/86400000;
  if(!Number.isFinite(age)||age<0||!/^\d{4}-(0[1-9]|1[0-2])$/.test(latestPeriod||''))return 'Unknown freshness';
  if(age>35)return 'Refresh overdue';
  const [year,month]=latestPeriod.split('-').map(Number);const today=new Date(now);
  const lag=(today.getUTCFullYear()-year)*12+today.getUTCMonth()+1-month;
  return lag<0?'Unknown freshness':lag>3?'Older observations':'Current snapshot';
}
export function ingredientBenchmark(label) {
  const text=String(label||'').toLowerCase();
  // Context is for the named commodity form, never a prepared food or substitute.
  if(/\b(vegan|vegetarian|plant[ -]based|imitation|substitute|gnocchi|soup|sauce|base|dressing|seasoning|blend|mix)\b/.test(text))return null;
  if(/\bflour\b/.test(text)){
    if(/\b(almond|rice|corn|chickpea|garbanzo|coconut|oat|cassava|tapioca|gluten[ -]free)\b/.test(text))return null;
    return /^(?:(?:all[ -]purpose|wheat|whole wheat|bread|cake|pastry) flour|flour, (?:all[ -]purpose|wheat|whole wheat|bread|cake|pastry))(?:,|$)/.test(text)?MARKET_SERIES.find(series=>series.family==='Wheat flour'):null;
  }

  const processed=/\b(canned|frozen|iqf|dried|juice|zest|zested|peel|cider|puree|paste|pickled|roasted|powder|ground|syrup|preserved)\b/.test(text);
  if(!processed&&!/\bleaves\b/.test(text)&&/\bfresh\b/.test(text)){
    const fruit=!/\b(tomatoes?)\b/.test(text)&&/\b(apples?|pears?|peaches?|nectarines?|plums?|cherries|strawberries|blueberries|raspberries|blackberries|grapes?|oranges?|lemons?|limes?|pineapples?|mango(?:es|s)?|papayas?|melons?|watermelons?|cantaloupes?|honeydew|bananas?)\b/.test(text);
    const vegetable=/\b(tomatoes?|carrots?|cabbage|onions?|potatoes?|lettuce|celery|asparagus|beets?|broccoli|cauliflower|cucumbers?|eggplants?|garlic|ginger|mushrooms?|radish|radishes|parsnips?|turnips?|squash|zucchini|kale|spinach|chard|okra|artichokes?|green beans|green peas|corn|bell peppers?)\b/.test(text);
    if(fruit!==vegetable)return MARKET_SERIES.find(series=>series.family===(fruit?'Fruit':'Vegetables'));
  }

  const family=suggestCommodityFamily(label);
  if(family==='Produce'&&(processed||/\b(bread|roll(?! cut))\b/.test(text)))return null;
  const mapped={Beef:'Beef',Pork:'Pork',Poultry:'Poultry',Dairy:'Dairy',Oils:'Oils',Produce:'Vegetables'}[family];
  // Broad analytical context only; wheat flour cannot stand in for all grains.
  return MARKET_SERIES.find(series=>series.family===mapped)||null;
}

const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(T.*Z)?$/.test(value)&&Number.isFinite(Date.parse(value));
const number=value=>typeof value==='number'&&Number.isFinite(value);
const period=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value);
function keys(value,allowed){if(!value||typeof value!=='object'||Object.keys(value).some(key=>!allowed.includes(key)))throw Error('Unexpected source fields');}
export function validateMarketSnapshot(snapshot) {
  keys(snapshot,['schemaVersion','retrievedAt','sources','series','outlook','excludedSources']);
  if(snapshot.schemaVersion!==1||!validDate(snapshot.retrievedAt)||!Array.isArray(snapshot.sources)||!Array.isArray(snapshot.series)||!snapshot.series.length||!Array.isArray(snapshot.outlook)||!Array.isArray(snapshot.excludedSources))throw Error('Invalid market snapshot');
  if(snapshot.sources.length!==2||new Set(snapshot.sources.map(row=>row.id)).size!==2||!snapshot.sources.some(row=>row.id==='bls')||!snapshot.sources.some(row=>row.id==='ers'))throw Error('Missing or duplicate source provenance');
  if(new Set(snapshot.series.map(row=>row.id)).size!==snapshot.series.length)throw Error('Duplicate market series');
  for(const source of snapshot.sources){
    keys(source,['id','url','downloadUrl','sha256','publishedAt','rights']);
    if(!['bls','ers'].includes(source.id)||!/^https:\/\/(www\.bls\.gov|api\.bls\.gov|www\.ers\.usda\.gov)\//.test(source.url)||!/^https:\/\/(api\.bls\.gov|www\.ers\.usda\.gov)\//.test(source.downloadUrl)||!/^[a-f0-9]{64}$/.test(source.sha256)||typeof source.rights!=='string'||(source.publishedAt!==null&&!validDate(source.publishedAt)))throw Error('Invalid source provenance');
  }
  for(const series of snapshot.series){
    keys(series,['id','title','family','source','unit','observations']);
    const meta=MARKET_SERIES.find(row=>row.id===series.id);
    if(!meta||series.source!=='bls'||series.title!==meta.title||series.family!==meta.family||typeof series.unit!=='string'||!Array.isArray(series.observations)||!series.observations.length||series.observations.length>120)throw Error('Invalid market series');
    let previous='';
    for(const observation of series.observations){keys(observation,['period','value','preliminary']);if(!period(observation.period)||observation.period<=previous||!number(observation.value)||observation.value<0||typeof observation.preliminary!=='boolean')throw Error('Invalid market point');previous=observation.period;}
  }
  if(new Set(snapshot.outlook.map(row=>`${row.category}:${row.year}`)).size!==snapshot.outlook.length)throw Error('Duplicate outlook');
  for(const row of snapshot.outlook){
    keys(row,['category','year','low','midpoint','high','publishedAt']);
    if(typeof row.category!=='string'||row.category.length>160||!Number.isInteger(row.year)||!validDate(row.publishedAt)||row.publishedAt!==snapshot.sources.find(source=>source.id==='ers').publishedAt||[row.low,row.midpoint,row.high].some(value=>value!==null&&!number(value))||(row.low!==null&&row.high!==null&&row.low>row.high)||(row.low!==null&&row.midpoint!==null&&row.low>row.midpoint)||(row.high!==null&&row.midpoint!==null&&row.midpoint>row.high))throw Error('Invalid outlook');
  }
  for(const row of snapshot.excludedSources){keys(row,['id','reason']);if(row.id!=='world-bank'||typeof row.reason!=='string')throw Error('Invalid excluded source');}
  return snapshot;
}
