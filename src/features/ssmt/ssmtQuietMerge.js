import {dependencyScope,scopedGuardPair,appendedModifierIds} from './ssmtSaveDependencies.js';
// Shared pure logic. JSON values only; IDs and MRNs are never normalized.
const roots=new Set(['menus','deletedMenuKeys','priceBook','priceBookEffectiveFrom','plannedPriceBook','priceBookArchives','modifierGroups','modifierClipboardSlots','seedMenuTypeCorrectionsApplied']);
// Ignore editor-only selection/timestamps when checking whether a save rebased the draft.
export function sameWorkspaceContent(a,b){
 return [...roots].every(root=>equalJson(a?.[root]===undefined?defaults[root]:a[root],b?.[root]===undefined?defaults[root]:b[root]));
}
// UI-only comparison: React roots and retained save baselines are immutable.
// Save/rebase validation continues to use the uncached comparison above.
export function createImmutableWorkspaceComparator(){
 const pairs=new WeakMap();
 function matches(a,b){
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return equalJson(a,b);
  if(pairs.get(a)?.has(b))return true;
  let same;
  if(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length){
   same=true;
   for(let i=0;i<a.length;i++)if(!matches(a[i]===undefined?null:a[i],b[i]===undefined?null:b[i])){same=false;break;}
  }else same=equalJson(a,b);
  if(same){let targets=pairs.get(a);if(!targets){targets=new WeakSet();pairs.set(a,targets);}targets.add(b);}
  return same;
 }
 return (a,b)=>[...roots].every(root=>matches(a?.[root]===undefined?defaults[root]:a[root],b?.[root]===undefined?defaults[root]:b[root]));
}
export function snapshotWorkspaceContent(current,next,previousSource){
 const snapshot={...current};
 for(const root of roots){
  const before=current?.[root]===undefined?defaults[root]:current[root],after=next?.[root]===undefined?defaults[root]:next[root];
  // React's protection effect tracks these immutable root references directly.
  if(previousSource&&previousSource[root]===next?.[root])continue;
  snapshot[root]=snapshotJson(before,after,previousSource?.[root]);
 }
 return snapshot;
}
function snapshotJson(before,after,previousSource){
 if(previousSource!==undefined&&previousSource===after)return before;
 if(previousSource===undefined&&equalJson(before,after))return before;
 // Immutable editor references identify unchanged branches without a deep walk.
 if(Array.isArray(before)&&Array.isArray(after)){
  const snapshot=after.map((value,index)=>snapshotJson(before[index],value,previousSource?.[index]));
  return previousSource!==undefined&&equalJson(before,snapshot)?before:snapshot;
 }
 if(object(before)&&object(after)){
  const snapshot=Object.fromEntries(Object.entries(after).map(([key,value])=>[key,snapshotJson(before[key],value,previousSource?.[key])]));
  return previousSource!==undefined&&equalJson(before,snapshot)?before:snapshot;
 }
 return equalJson(before,after)?before:structuredClone(after);
}
const forbidden=new Set(['__proto__','prototype','constructor']);
const defaults={deletedMenuKeys:[],priceBook:[],priceBookEffectiveFrom:'',plannedPriceBook:null,priceBookArchives:[],modifierGroups:[],modifierClipboardSlots:[],seedMenuTypeCorrectionsApplied:false};
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
// Compare JSON values without rebuilding and serializing entire menus per keystroke.
export function equalJson(a,b){
 if(a===b)return true;
 if(typeof a==='number'&&!Number.isFinite(a))a=null;
 if(typeof b==='number'&&!Number.isFinite(b))b=null;
 if(a===b)return true;
 if(Array.isArray(a)||Array.isArray(b)){
  if(!Array.isArray(a)||!Array.isArray(b)||a.length!==b.length)return false;
  for(let i=0;i<a.length;i++)if(!equalJson(a[i]===undefined?null:a[i],b[i]===undefined?null:b[i]))return false;
  return true;
 }
 if(!object(a)||!object(b))return false;
 let count=0;
 for(const key in a)if(Object.hasOwn(a,key)&&a[key]!==undefined){
  if(!Object.hasOwn(b,key)||!equalJson(a[key],b[key]))return false;
  count++;
 }
 for(const key in b)if(Object.hasOwn(b,key)&&b[key]!==undefined)count--;
 return count===0;
}
const value=(v,copy=true)=>v===undefined?{exists:false}:{exists:true,value:copy?structuredClone(v):v};
function keyed(rows){
 if(!Array.isArray(rows)||!rows.length)return false;
 if(!rows.every(r=>object(r)&&typeof r.id==='string'&&r.id))return false;
 if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new Error('Duplicate row IDs cannot be reconciled.');
 return true;
}
function validPath(path){
 if(!Array.isArray(path)||!path.length||path.length>24||!roots.has(path[0]))throw new Error('Invalid change path.');
 for(const part of path){if(typeof part==='string'){if(forbidden.has(part)||part.length>300)throw new Error('Unsafe change path.');}else if(!object(part)||Object.keys(part).join()!=='id'||typeof part.id!=='string'||!part.id||part.id.length>300)throw new Error('Invalid row selector.');}
}
function at(workspace,path,copy=true){
 let node=workspace;
 for(const part of path){if(part==='$order')return value(Array.isArray(node)?node.map(r=>r.id):undefined,copy);node=typeof part==='string'?(object(node)&&Object.hasOwn(node,part)?node[part]:node===workspace?defaults[part]:undefined):Array.isArray(node)?node.find(r=>r?.id===part.id):undefined;}
 return value(node,copy);
}
function set(workspace,path,next){
 let node=workspace;
 for(const part of path.slice(0,-1)){
  if(node===workspace&&typeof part==='string'&&!Object.hasOwn(node,part)&&Object.hasOwn(defaults,part))node[part]=structuredClone(defaults[part]);
  node=typeof part==='string'?node?.[part]:node?.find?.(r=>r.id===part.id);if(node===undefined)throw new Error('A parent row was removed.');
 }
 const key=path.at(-1);
 if(key==='$order'){
  if(!Array.isArray(node)||!next.exists||!Array.isArray(next.value)||next.value.length!==node.length||new Set(next.value).size!==node.length||next.value.some(id=>!node.some(r=>r.id===id)))throw new Error('Row order is invalid.');
  const sorted=next.value.map(id=>node.find(r=>r.id===id));node.splice(0,node.length,...sorted);
 }else if(typeof key==='string'){
  if(!object(node))throw new Error('A parent value changed.');
  if(next.exists)node[key]=structuredClone(next.value);else delete node[key];
 }else{
  if(!Array.isArray(node))throw new Error('A parent list changed.');
  const i=node.findIndex(r=>r.id===key.id);
  if(next.exists){if(next.value?.id!==key.id)throw new Error('Row identity changed.');if(i<0)node.push(structuredClone(next.value));else node[i]=structuredClone(next.value);}else if(i>=0)node.splice(i,1);
 }
}
function independentItemText(path){return path.length===5&&path[0]==='menus'&&path[1]?.id&&path[2]==='items'&&path[3]?.id&&['description','photoLink'].includes(path[4]);}
function lockGuards(path){
 if(path.length<5||path[0]!=='menus'||!path[1]?.id||path[2]!=='items'||!path[3]?.id)return [];
 return [[...path.slice(0,4),'lockedForCentric'],...(path[4]==='lockedForCentric'?[path.slice(0,4)]:[])];
}
export function requiresGuardUpgrade(changes){return changes.some(change=>lockGuards(change.path).some(path=>!change.guards?.some(guard=>equalJson(guard.path,path))));}
export function diffWorkspace(base,next,{localJournal=false}={}){
 const changes=[];
 function walk(a,b,path){
  if(a===b||(!localJournal&&equalJson(a,b)))return;
  if(Array.isArray(a)&&Array.isArray(b)&&(keyed(a)||!a.length)&&(keyed(b)||!b.length)){
   const beforeById=new Map(a.map(row=>[row.id,row])),afterById=new Map(b.map(row=>[row.id,row]));
   for(const id of new Set([...beforeById.keys(),...afterById.keys()]))walk(beforeById.get(id),afterById.get(id),[...path,{id}]);
   if(!equalJson(a.map(r=>r.id),b.map(r=>r.id)))changes.push({path:[...path,'$order'],before:value(a.map(r=>r.id)),after:value(b.map(r=>r.id))});
  }else if(object(a)&&object(b)){
   for(const key of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[key],b[key],[...path,key]);
  }else if(!equalJson(a,b))changes.push({path,before:value(a),after:value(b)});
 }
 for(const root of roots)walk(base?.[root]===undefined?defaults[root]:base[root],next?.[root]===undefined?defaults[root]:next[root],[root]);
 // Local replay is bound to an exact immutable checkpoint, never a shared merge.
 if(localJournal)return changes;
 return guardWorkspaceChanges(base,changes);
}
// Keep cold local capture independent of shared-command guard setup.
function guardWorkspaceChanges(base,changes){
 // Dependency guards are conservative. Never infer intent across a shared price,
 // modifier, workflow or approval change. All guards compare against pre-commit data.
 const guardCache=new Map();
 const guard=path=>{const key=JSON.stringify(path);if(!guardCache.has(key))guardCache.set(key,{path,before:at(base,path)});return guardCache.get(key);};
 for(const change of changes){
  const guards=[];
  if(change.path[0]==='menus'){
   if(independentItemText(change.path))guards.push(guard([...change.path.slice(0,4),'lockedForCentric']));
   else for(const root of ['priceBook','plannedPriceBook','priceBookEffectiveFrom','modifierGroups'])guards.push(guard([root]));
   const id=change.path[1]?.id, menu=base?.menus?.find(m=>m.id===id);
   if(menu){
    const mp=['menus',{id}];
    const transition=['phase','status','phaseHistory','reviewApprovals','stations'].includes(change.path[2]);
    if(transition)guards.push(guard(mp));
    else for(const key of ['phase','status','phaseHistory','reviewApprovals'])guards.push(guard([...mp,key]));
   }
  }else if(['priceBook','plannedPriceBook','priceBookEffectiveFrom','modifierGroups'].includes(change.path[0])){
   for(const root of ['menus','priceBook','plannedPriceBook','priceBookEffectiveFrom','modifierGroups'])guards.push(guard([root]));
  }
  for(const path of lockGuards(change.path))if(!guards.some(g=>equalJson(g.path,path)))guards.push(guard(path));
  change.guardVersion=2;change.guards=guards;
 }
 return changes;
}
export function compactChanges(changes){
 const guards=[],indices=new Map();
 return {changes:changes.map(change=>({...change,guards:(change.guards||[]).map(guard=>{const key=JSON.stringify(guard.path);if(!indices.has(key)){indices.set(key,guards.length);guards.push(guard);}return indices.get(key);})})),guards};
}
export function expandChanges(payload){
 if(!Array.isArray(payload?.changes))throw new Error('Invalid change set.');
 if(payload.guards===undefined)return payload.changes;
 if(!Array.isArray(payload.guards)||payload.guards.length>20000)throw new Error('Invalid dependency set.');
 return payload.changes.map(change=>({...change,guards:(change.guards||[]).map(index=>{if(!Number.isInteger(index)||index<0||index>=payload.guards.length)throw new Error('Invalid dependency reference.');return payload.guards[index];})}));
}
// The API enforces the protocol independently of the client diff generator.
export function validateCommandGuards(changes){
 const paths=new Set();
 for(const change of changes){
  validPath(change.path);
  const pathKey=JSON.stringify(change.path);if(paths.has(pathKey))throw new Error('Duplicate change paths are not allowed.');paths.add(pathKey);
  const required=[];
  if(change.guardVersion!==undefined&&change.guardVersion!==2)throw new Error('Unsupported save guard version.');
  if(change.guardVersion===2)required.push(...lockGuards(change.path));
  if(change.path[0]==='menus'){
   // Old clients retain broad dependencies. New text-only commands must
   // explicitly protect the row lock instead; other fields remain conservative.
   const legacy=change.guards?.some(g=>equalJson(g.path,['modifierGroups']));
   if(independentItemText(change.path)&&!legacy)required.push([...change.path.slice(0,4),'lockedForCentric']);
   else for(const root of ['priceBook','plannedPriceBook','priceBookEffectiveFrom','modifierGroups'])required.push([root]);
   const id=change.path[1]?.id;
   if(id&&(change.path.length>2||change.before?.exists)){
    const menu=['menus',{id}];
    if(['phase','status','phaseHistory','reviewApprovals','stations'].includes(change.path[2]))required.push(menu);
    else for(const key of ['phase','status','phaseHistory','reviewApprovals'])required.push([...menu,key]);
   }
  }else if(['priceBook','plannedPriceBook','priceBookEffectiveFrom','modifierGroups'].includes(change.path[0])){
   for(const root of ['menus','priceBook','plannedPriceBook','priceBookEffectiveFrom','modifierGroups'])required.push([root]);
  }
  if(!Array.isArray(change.guards)||change.guards.length>12)throw new Error('Required save dependencies are missing.');
  for(const guard of change.guards){
   validPath(guard.path);
   if(!object(guard.before)||typeof guard.before.exists!=='boolean'||(guard.before.exists&&!Object.hasOwn(guard.before,'value')))throw new Error('Invalid dependency value.');
  }
  if(required.some(path=>!change.guards.some(guard=>equalJson(path,guard.path))))throw new Error('Required save dependencies are missing.');
 }
}
export function mergeWorkspaceChanges(current,changes){
 if(!Array.isArray(changes)||changes.length>20000)throw new Error('Invalid change set.');
 const conflicts=[],appendOrders=new Map(),scopeCache=new WeakMap(),guardCache=new WeakMap();
 // A completely satisfied replay is a no-op. A mixed command must still check
 // dependencies of its already-equal fields (for example a workflow handoff).
 const satisfied=changes.every(change=>{validPath(change.path);return equalJson(at(current,change.path,false),change.after);});
 for(const change of changes){
  validPath(change.path);
  for(const state of [change.before,change.after])if(!object(state)||typeof state.exists!=='boolean'||(state.exists&&!Object.hasOwn(state,'value')))throw new Error('Invalid change value.');
  const actual=at(current,change.path,false);
  if(satisfied)continue;
  const guards=change.guards||[];if(!Array.isArray(guards)||guards.length>12)throw new Error('Invalid dependency guards.');
  const snapshot=guards.find(g=>g.path.length===1&&g.path[0]==='modifierGroups')?.before?.value;
  const scopeKey=JSON.stringify(change.path.slice(0,2));
  let cache=object(snapshot)||Array.isArray(snapshot)?scopeCache.get(snapshot):null;
  if(!cache&&(object(snapshot)||Array.isArray(snapshot))){cache=new Map();scopeCache.set(snapshot,cache);}
  const scope=cache?.has(scopeKey)?cache.get(scopeKey):dependencyScope(current,change,changes);
  cache?.set(scopeKey,scope);
  const dependency=guards.find(guard=>{
   validPath(guard.path);
   // Wire compaction shares guard objects. Compare each snapshot/scope once,
   // avoiding repeated full-workspace copies and reverse-reference scans.
   let compared=guardCache.get(guard);if(!compared){compared=new Map();guardCache.set(guard,compared);}
   if(!compared.has(scope)){
    const actualGuard=at(current,guard.path,false),pair=scopedGuardPair(scope,guard,actualGuard);
    compared.set(scope,pair?!equalJson(pair[0],pair[1]):!equalJson(actualGuard,guard.before));
   }
   return compared.get(scope);
  });
  const additions=appendedModifierIds(change);
  if(additions&&scope&&actual.exists&&Array.isArray(actual.value)&&new Set(actual.value).size===actual.value.length&&change.before.value.every((id,index)=>actual.value[index]===id)){
   appendOrders.set(change,{exists:true,value:[...actual.value,...additions.filter(id=>!actual.value.includes(id))]});
  }
  const missingParent=change.path.length>1&&!at(current,change.path.slice(0,-1),false).exists;
  if((!equalJson(actual,change.before)&&!equalJson(actual,change.after)&&!appendOrders.has(change))||dependency||missingParent)conflicts.push({path:change.path,before:change.before,proposed:change.after,current:structuredClone(actual),dependency:dependency?.path||(missingParent?change.path.slice(0,-1):null)});
 }
 if(conflicts.length)return {workspace:structuredClone(current),conflicts};
 const workspace=structuredClone(current);
 try{for(const change of changes){const after=appendOrders.get(change)||change.after;if(!equalJson(at(workspace,change.path,false),after))set(workspace,change.path,after);}}catch{
  return {workspace:structuredClone(current),conflicts:[{path:['menus'],dependency:['menus'],message:'A row was removed or its order changed.'}]};
 }
 return {workspace,conflicts:[]};
}
