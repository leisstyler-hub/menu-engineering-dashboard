import {weightedTact} from './wpTactBalance.js';
export const FOOD_COLORS={Green:'#67a44e',Red:'#cd524b',Orange:'#e99645',Yellow:'#edcb55',Purple:'#946da9',Brown:'#9a7050','White/Cream':'#f3e8c9',Bright:'#b7db70',Muted:'#a5aaa0'};
const sectors=segments=>segments.map((s,i)=>({...s,start:-90+i*360/segments.length,end:-90+(i+1)*360/segments.length}));
// Visual angle means equal contribution, independent of economic/mass weights.
export function buildTactWheel(rows){
 const colors=[],rings=['taste','aroma','texture'].map(dimension=>({dimension,segments:[]}));
 let missingColors=0;
 for(const row of rows){
  const profile=row.food?weightedTact(row.food,row):null;
  if(!profile?.color.length)missingColors++;
  for(const t of profile?.color||[])colors.push({...t,foodKey:row.key,foodName:row.name,contributors:[row.key],fill:FOOD_COLORS[t.tag]});
  for(const ring of rings)for(const t of profile?.[ring.dimension]||[]){
   const existing=ring.segments.find(s=>s.tag===t.tag);
   if(existing){if(!existing.contributors.includes(row.key))existing.contributors.push(row.key);}
   else ring.segments.push({...t,contributors:[row.key]});
  }
 }
 return {colors:sectors(colors),rings:rings.map(r=>({...r,segments:sectors(r.segments)})),missingColors};
}
