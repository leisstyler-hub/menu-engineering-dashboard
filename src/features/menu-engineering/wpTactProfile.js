import approved from '../../data/wpApprovedTact.json' with {type:'json'};
import planning from '../../data/wpPlanningTact.json' with {type:'json'};
import {predictPlanningColor} from './wpColorPrediction.js';
// Sensory proposals only. These rules never establish dietary or holding safety.
export const TACT_VERSION=2;
export const TACT_VOCABULARY=Object.freeze({
 taste:Object.freeze(['Sweet','Sour/Acidic','Salty','Bitter','Umami','Neutral','Spicy']),
 aroma:Object.freeze(['Herbal','Citrus','Floral','Toasted','Roasted','Smoky','Warm Spice','Earthy','Meaty','No aroma']),
 color:Object.freeze(['Green','Red','Orange','Yellow','Purple','Brown','White/Cream','Bright','Muted']),
 texture:Object.freeze(['Crisp/Crunchy','Creamy','Tender','Chewy','Firm','Soft','Juicy','Brothy'])
});
const rules={
 taste:[['Sweet',/\b(sweet|honey|maple|sugar|caramel)\b/i],['Sour/Acidic',/\b(lemon|lime|vinegar|pickled|acidic|sour)\b/i],['Salty',/\b(salty|salted|brined)\b/i],['Bitter',/\b(bitter|radicchio|endive)\b/i],['Umami',/\b(umami|miso|mushrooms?|beef|chicken|soy sauce|parmesan)\b/i]],
 aroma:[['Herbal',/\b(herbs?|herbal|parsley|cilantro|basil|rosemary|thyme|mint)\b/i],['Citrus',/\b(citrus|lemon|lime|orange zest)\b/i],['Floral',/\b(floral|rose water|rosewater|lavender|orange blossom)\b/i],['Toasted',/\b(toasted|toasty)\b/i],['Roasted',/\b(roasted|roast)\b/i],['Smoky',/\b(smoky|smoked|smoke)\b/i],['Warm Spice',/\b(cinnamon|cloves?|cardamom|allspice|nutmeg)\b/i]],
 // Explicit color language only: ingredient presence does not prove finished color.
 color:[['Green',/\bgreen\b/i],['Red',/\bred\b/i],['Orange',/\borange[ -]colo(?:u)?red\b/i],['Yellow',/\byellow\b/i],['Purple',/\bpurple\b/i],['Brown',/\bbrown\b/i],['White/Cream',/\b(white|cream[ -]colo(?:u)?red)\b/i]],
 texture:[['Crisp/Crunchy',/\b(crisp|crispy|crunchy|crunch|croutons?)\b/i],['Creamy',/\b(creamy|puree|pureed|mashed|hummus)\b/i],['Tender',/\btender\b/i],['Chewy',/\bchewy\b/i],['Firm',/\bfirm\b/i],['Soft',/\bsoft\b/i],['Juicy',/\bjuicy\b/i]]
};
const planningKey=(menu,mrn,portion)=>JSON.stringify([String(menu||'').trim().toLowerCase(),String(mrn??''),String(portion||'').trim().toLowerCase()]);
const planningByIdentity=new Map(planning.records.map(record=>[planningKey(record.menu,record.mrn,record.portion),record]));
export function tactProfile(food={}, {planningVisualization=false}={}) {
 const sources=[['Name',food.name??food.item],['Description',food.description]]
  .filter(([,value])=>typeof value==='string'&&value.trim());
 if(Array.isArray(food.ingredients))for(const ingredient of food.ingredients){
  const value=typeof ingredient==='string'?ingredient:ingredient?.name;
  if(typeof value==='string'&&value.trim())sources.push(['Ingredient',value]);
 }
 const matches=approved.records.filter(r=>r.mrn===String(food.mrn??'')&&(food.menus||[]).includes(r.menu));
 const reviewed=matches.find(r=>r.portion===food.portion);
 const proposal=(food.menus||[]).map(menu=>planningByIdentity.get(planningKey(menu,food.mrn,food.portion))).find(Boolean);
 const shared=food.culinaryProfile?.tact;
 const result={version:TACT_VERSION};
 for(const dimension of Object.keys(TACT_VOCABULARY)){
  const sharedField=shared?.[dimension];
  const missingHue=dimension==='color'&&Array.isArray(sharedField?.values)&&sharedField.values.length&&sharedField.values.every(v=>['Bright','Muted'].includes(v));
  const validShared=!missingHue&&sharedField?.status==='Reviewed'&&Array.isArray(sharedField.values)&&sharedField.reviewer&&sharedField.reviewedAt&&[1,TACT_VERSION].includes(shared.version)&&sharedField.values.every(v=>TACT_VOCABULARY[dimension].includes(v));
  const stored=validShared?shared:reviewed?.tact||shared;
  const saved=stored?.[dimension];
  if(['Reviewed','Planning'].includes(saved?.status)&&Array.isArray(saved.values)){
   const issues=[];
   if(![1,TACT_VERSION].includes(stored.version))issues.push('Sensory vocabulary version needs review.');
   if(saved.values.some(value=>!TACT_VOCABULARY[dimension].includes(value)))issues.push('Saved sensory value is outside the current vocabulary; preserved for review.');
   if(!saved.reviewer||!saved.reviewedAt)issues.push('Reviewer and review date are required.');
   if(dimension==='color'&&saved.values.length&&saved.values.every(v=>['Bright','Muted'].includes(v)))issues.push('Bright or muted requires a food color.');
   result[dimension]={...saved,values:[...saved.values],evidence:[...(saved.evidence||[])],status:issues.length?'Needs review':saved.status,issues};
   continue;
  }
  const planned=proposal?.tact?.[dimension];
  if(planned?.values?.length&&planned.values.every(value=>TACT_VOCABULARY[dimension].includes(value))){
   result[dimension]={...planned,values:[...planned.values],evidence:[...(planned.evidence||[])],issues:[...(planned.issues||[])]};
   continue;
  }
  const values=[],evidence=[];
  for(const [label,re] of rules[dimension])for(const [source,value] of (dimension==='color'?sources.filter(([kind])=>kind!=='Ingredient'):sources)){
   const match=value.match(re);if(!match)continue;
   if(!values.includes(label))values.push(label);
   evidence.push({tag:label,source,phrase:match[0]});break;
  }
  const predicted=dimension==='color'&&planningVisualization&&!values.length?predictPlanningColor(food):null;
  if(predicted){values.push(predicted.tag);evidence.push({tag:predicted.tag,source:'Name-based planning model',phrase:predicted.phrase});}
  result[dimension]={values:values.slice(0,3),status:values.length?'Proposed':'Needs review',evidence,
   basis:predicted?`Uncertain planning color estimate from food name (${predicted.rule}); not observed or chef-reviewed.`:'Text-derived proposal; verify the finished food.',issues:[]};
 }
 return result;
}
export function tactColumns(tact) {
 return Object.fromEntries(Object.keys(TACT_VOCABULARY).flatMap(d=>{
  const label=d[0].toUpperCase()+d.slice(1),field=tact[d];
  return [[`TACT ${label}`,field.values.join('; ')||(field.status==='Reviewed'?'None recorded':'Needs review')],
   [`TACT ${label} status`,field.status]];
 }));
}
