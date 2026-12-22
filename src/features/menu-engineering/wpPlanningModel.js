export const SELL_METHODS=['Sell by Weight','Scan and Pay'];
export const sellMethod=entry=>SELL_METHODS.includes(entry.sellMethod)?entry.sellMethod:'Sell by Weight';
export function scanPayRevenue(row) {
 const price=Number(row.scanPayPrice),boxes=Number(row.scanPayBoxes),perBox=Number(row.scanPayPortionsPerBox);
 const unresolved=reason=>({sales:null,reason});
 if(!Number.isFinite(price)||price<=0||!Number.isInteger(boxes)||boxes<=0||!Number.isFinite(perBox)||perBox<=0)return unresolved('Enter a positive fixed price, whole box count and source portions per box.');
 if(!row.food?.portion||!Number.isFinite(row.servings)||row.servings<=0||row.estimate?.basis?.startsWith('Planning assumption'))return unresolved('Compatible prepared source portions are required; generic pan serving assumptions cannot price boxes.');
 if(boxes*perBox>row.servings+1e-8)return unresolved('Box forecast exceeds the prepared source portions. Reduce boxes or plan more food.');
 return Number.isFinite(price*boxes)?{sales:price*boxes,reason:''}:unresolved('Box sales exceed the supported range.');
}
export function dietaryTags(food={}) {
 const raw=food.dietTags||food.culinaryProfile?.dietary||[];
 const values=Array.isArray(raw)?raw:String(raw).split(/[;,|]/);
 return [...new Set(values.map(v=>String(v).trim()).filter(v=>['Vegan','Vegetarian'].includes(v)))];
}
export function fitsDiet(food,requirement='All') {
 const tags=dietaryTags(food);
 return requirement==='All'||tags.includes(requirement)||(requirement==='Vegetarian'&&tags.includes('Vegan'));
}
export const PAN_SHAPES={full:[2,6],half:[2,3],longhalf:[1,6],bullet:[1,6]};
export function planRevision(entries,station,bays) {
 let hash=2166136261;
 for(const character of JSON.stringify([entries,station,bays]))hash=Math.imul(hash^character.charCodeAt(0),16777619);
 return `plan-${(hash>>>0).toString(16)}`;
}
export function planogramLayout(entries,bays=4,bayTypes=[]) {
 const occupied=new Set();
 return entries.map(entry=>{
  const [width,height]=PAN_SHAPES[entry.panSize]||PAN_SHAPES.half;
  let bay=Number(entry.bay),position=Number(entry.panPosition);
  const cellsAt=(b,p)=>{const x=(p-1)%2,y=Math.floor((p-1)/2);return Array.from({length:height},(_,dy)=>Array.from({length:width},(_,dx)=>({bay:b,x:x+dx,y:y+dy}))).flat();};
  if(!entry.bay&&!entry.panPosition){
   search:for(let b=1;b<=bays;b++)for(let p=1;p<=12;p++){
    if(entry.placement&&bayTypes.length&&bayTypes[b-1]!==entry.placement)continue;
    const cells=cellsAt(b,p);
    if(cells.every(c=>c.x<2&&c.y<6&&!occupied.has(`${b}:${c.x}:${c.y}`))){bay=b;position=p;break search;}
   }
  }
  const valid=Number.isInteger(bay)&&bay>=1&&bay<=bays&&Number.isInteger(position)&&position>=1&&position<=12;
  const cells=valid?cellsAt(bay,position):[];
  cells.forEach(c=>occupied.add(`${c.bay}:${c.x}:${c.y}`));
  return {...entry,mrn:String(entry.mrn??''),bay:valid?bay:null,panPosition:valid?position:null,bayType:valid?bayTypes[bay-1]:undefined,width,height,cells};
 });
}
// Validate a drag before committing it; rejected moves preserve the current arrangement.
export function movePlanogramPan(layout,key,bay,position,bayTypes,targetKey) {
 const source=layout.find(e=>e.key===key);
 const fail=error=>({entries:layout,error});
 if(!source)return fail('Choose a displayed pan to move.');
 if(source.placement&&bayTypes[bay-1]!==source.placement)return fail(`${source.name} needs a ${source.placement} bay.`);
 const target=targetKey&&layout.find(e=>e.key===targetKey);
 if(target?.placement&&bayTypes[source.bay-1]!==target.placement)return fail(`${target.name} needs a ${target.placement} bay.`);
 const next=layout.map(e=>e.key===key?{...e,bay,panPosition:position}:e.key===targetKey?{...e,bay:source.bay,panPosition:source.panPosition}:e);
 const placed=planogramLayout(next,bayTypes.length,bayTypes);
 if(planogramWarnings(placed).length)return fail('Pans do not fit there. Choose an open space or a matching pan to swap.');
 return {entries:next,error:''};
}
export function planogramWarnings(layout) {
 const warnings=[],seen=new Map();
 for(const row of layout){
  if(row.bayType&&row.placement&&row.bayType!==row.placement)warnings.push(`${row.name}: needs a ${row.placement} bay, not ${row.bayType}.`);
  if(!row.cells.length)warnings.push(`${row.name}: no fitting bay location.`);
  if(row.cells.some(c=>c.x>=2||c.y>=6))warnings.push(`${row.name}: pan extends beyond its bay.`);
  for(const c of row.cells){const key=`${c.bay}:${c.x}:${c.y}`;if(seen.has(key))warnings.push(`${row.name} and ${seen.get(key)} overlap.`);else seen.set(key,row.name);}
 }
 return [...new Set(warnings)];
}
export function lightningIssues(entry,entries) {
 if(!entry.lightning)return [];
 const issues=[];
 if(![11,12,13,14].includes(Number(entry.launchHour||11)))issues.push('Choose a launch hour from 11 AM to 2 PM.');
 const backup=entries?.find(e=>e.key===entry.replacementKey&&!e.lightning);
 if(!entry.replacementKey||entry.replacementKey===entry.key||(entries&&!backup))issues.push('Select an extra replacement food for when the LTO sells out.');
 if(backup&&entry.placement&&backup.placement&&backup.placement!==entry.placement)issues.push(`Select a ${entry.placement} replacement for this bay.`);
 if(entries?.some(e=>e.key!==entry.key&&e.lightning&&e.replacementKey===entry.replacementKey))issues.push('Each Lightning LTO needs its own extra replacement food.');
 return issues;
}
export function exclusionHelp(reason='') {
 if(/Handheld/i.test(reason))return 'Built to sell as an individual item. Plan a Scan and Pay offer; it is not part of weight-price qualification.';
 if(/Plain single/i.test(reason))return 'A plain ingredient is not a finished menu component. Choose its prepared recipe instead.';
 if(/dessert|beverage|Non-core/i.test(reason))return 'Outside the core weight-bar assortment. Plan a separate daily offer with its own price.';
 return 'Review the linked recipe and serving format before adding this food to the bar.';
}
