import {weightedTact} from './wpTactBalance.js';
export const FOOD_COLORS={Green:'#67a44e',Red:'#cd524b',Orange:'#e99645',Yellow:'#edcb55',Purple:'#946da9',Brown:'#9a7050','White/Cream':'#f3e8c9',Bright:'#b7db70',Muted:'#a5aaa0'};
const sectors=segments=>segments.map((s,i)=>({...s,start:-90+i*360/segments.length,end:-90+(i+1)*360/segments.length}));
// Visual angle means equal contribution, independent of economic/mass weights.
export function foodColor(row,profile=row.food?weightedTact(row.food,row):null){
 const tags=profile?.color||[], hue=tags.filter(t=>!['Bright','Muted'].includes(t.tag)).sort((a,b)=>b.importance-a.importance)[0];
 const name=row.name||row.food?.name||'';
 if(!hue&&!/spinach|\bpeas?\b/i.test(name))return null;
 const tag=hue?.tag||'Green';
 let fill=FOOD_COLORS[tag],label=tag;
 if(/\bspinach\b/i.test(name)&&tag==='Green'){fill='#285238';label='Dark green';}
 else if(/\bpeas?\b/i.test(name)&&tag==='Green'){fill='#99c85b';label='Light green';}
 else if(tags.some(t=>t.tag==='Muted')&&hue){fill={Yellow:'#c5ac58',Green:'#778661',Red:'#b47b70',Orange:'#c19b68',Brown:'#9a8064',Purple:'#938197','White/Cream':'#d9d0b6'}[tag]||fill;label='Muted '+tag.toLowerCase();}
 else if(tags.some(t=>t.tag==='Bright')&&hue){label='Bright '+tag.toLowerCase();}
 return {...(hue||tags[0]),tag:label,fill};
}
export function buildTactWheel(rows){
 const colors=[],rings=['taste','aroma','texture'].map(dimension=>({dimension,segments:[]}));
 let missingColors=0;
 for(const row of rows){
  const profile=row.food?weightedTact(row.food,row):null;
  const color=foodColor(row,profile);if(!color)missingColors++;
  colors.push({...color||{tag:'Unmapped color',fill:'#c8ceca'},foodKey:row.key,foodName:row.name,contributors:[row.key]});
  for(const ring of rings)for(const t of profile?.[ring.dimension]||[]){
   const existing=ring.segments.find(s=>s.tag===t.tag);
   if(existing){if(!existing.contributors.includes(row.key))existing.contributors.push(row.key);}
   else ring.segments.push({...t,contributors:[row.key]});
  }
 }
 return {colors:sectors(colors),rings:rings.map(r=>({...r,segments:sectors(r.segments)})),missingColors};
}
