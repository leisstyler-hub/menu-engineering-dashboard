// Scope existing complete guard snapshots, never trust a client-supplied list of
// dependencies. Unknown/structural operations keep their original broad guard.
const key=value=>String(value??'').trim().toLowerCase();
const rows=value=>Array.isArray(value)?value:[];
function references(values){
 const refs=new Set(),prices=new Set();
 let embedded=false;
 function visit(value){
  if(!value||typeof value!=='object')return;
  if(Array.isArray(value)){value.forEach(visit);return;}
  if(typeof value.priceSelectorId==='string'&&value.priceSelectorId)prices.add(value.priceSelectorId);
  for(const ref of rows(value.modifierGroups)){
   if(typeof ref==='string'&&key(ref)&&key(ref)!=='n/a')refs.add(ref);
   else if(ref&&typeof ref==='object')embedded=true;
  }
  Object.values(value).forEach(visit);
 }
 values.forEach(visit);return {refs,prices,embedded};
}
function commandValues(changes,root,ids){
 return changes.filter(c=>c.path[0]===root&&ids.has(c.path[1]?.id)).flatMap(c=>
  [c.before,c.after].filter(s=>s?.exists).map(s=>typeof c.path.at(-1)==='string'?{[c.path.at(-1)]:s.value}:s.value));
}
function matches(group,ref){return group.id===String(ref).trim()||(!group.independentCopy&&key(group.name)===key(ref));}
function linkedGroups(groups,refs){return rows(groups).filter(g=>[...refs].some(ref=>matches(g,ref)));}
const state=value=>({exists:true,value});

export function appendedModifierIds(change){
 if(change.path.length!==2||change.path[0]!=='modifierGroups'||change.path[1]!=='$order')return null;
 const before=change.before?.value,after=change.after?.value;
 if(!Array.isArray(before)||!Array.isArray(after)||after.length<=before.length||new Set(after).size!==after.length||before.some((id,i)=>after[i]!==id))return null;
 return after.slice(before.length);
}

export function dependencyScope(current,change,changes){
 const root=change.path[0],id=change.path[1]?.id;
 if(root!=='menus'&&root!=='modifierGroups')return null;
 const appended=appendedModifierIds(change);
 if(!id&&!appended)return null;
 const oldGroups=change.guards?.find(g=>g.path.length===1&&g.path[0]==='modifierGroups')?.before;
 if(!oldGroups?.exists||!Array.isArray(oldGroups.value))return null;
 const allGroups=[...oldGroups.value,...rows(current.modifierGroups)];
 if(root==='menus'){
  const menu=current.menus?.find(m=>m.id===id);
  const context=references([menu,...commandValues(changes,'menus',new Set([id]))]);
  // Embedded and ambiguous legacy attachments retain the previous safeguards.
  if(context.embedded)return null;
  for(const ref of context.refs)for(const collection of [oldGroups.value,rows(current.modifierGroups)]){
   if(!collection.some(g=>g.id===String(ref).trim())&&collection.filter(g=>matches(g,ref)).length>1)return null;
  }
  const linked=linkedGroups(allGroups,context.refs);
  const prices=references(linked).prices;
  context.prices.forEach(p=>prices.add(p));
  return {groups:groups=>linkedGroups(groups,context.refs),prices};
 }
 const ids=new Set(appended||[id]);
 // A collection append is scoped only when each new identity has an explicit
 // addition in this command. Never infer group contents from an order vector.
 if(appended&&appended.some(id=>!changes.some(c=>c.path.length===2&&c.path[0]==='modifierGroups'&&c.path[1]?.id===id&&!c.before.exists&&c.after.exists)))return null;
 const values=[...allGroups.filter(g=>ids.has(g.id)),...commandValues(changes,'modifierGroups',ids)];
 const names=new Set(values.map(g=>key(g?.name)).filter(Boolean));
 // Include renamed-name candidates too, so legacy reference ambiguity is guarded.
 const affected=group=>ids.has(group.id)||(!group.independentCopy&&names.has(key(group.name)));
 const candidates=allGroups.filter(affected);
 const prices=references([...values,...candidates]).prices;
 const consumers=menus=>rows(menus).filter(menu=>{
  const context=references([menu]);
  return context.embedded||[...context.refs].some(ref=>ids.has(String(ref).trim())||names.has(key(ref)));
 });
 return {groups:groups=>rows(groups).filter(affected),prices,consumers};
}

export function scopedGuardPair(scope,guard,actual){
 if(!scope||guard.path.length!==1||!guard.before?.exists||!actual.exists)return null;
 const root=guard.path[0];
 if(root==='modifierGroups')return [state(scope.groups(guard.before.value)),state(scope.groups(actual.value))];
 if(root==='priceBook'){
  const project=book=>rows(book).filter(row=>scope.prices.has(row.id));
  return [state(project(guard.before.value)),state(project(actual.value))];
 }
 if(root==='menus'&&scope.consumers)return [state(scope.consumers(guard.before.value)),state(scope.consumers(actual.value))];
 return null;
}
