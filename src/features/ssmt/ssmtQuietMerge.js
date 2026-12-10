// Shared pure logic. JSON values only; IDs and MRNs are never normalized.
const roots=new Set(['menus','deletedMenuKeys','priceBook','priceBookEffectiveFrom','plannedPriceBook','priceBookArchives','modifierGroups','modifierClipboardSlots','seedMenuTypeCorrectionsApplied']);
// Ignore editor-only selection/timestamps when checking whether a save rebased the draft.
export function sameWorkspaceContent(a,b){
 return [...roots].every(root=>equalJson(a?.[root]===undefined?defaults[root]:a[root],b?.[root]===undefined?defaults[root]:b[root]));
}
export function snapshotWorkspaceContent(current,next,previousSource){
 const snapshot={...current};
 for(const root of roots){
  const before=current?.[root]===undefined?defaults[root]:current[root],after=next?.[root]===undefined?defaults[root]:next[root];
  // React's protection effect tracks these immutable root references directly.
  if(previousSource&&previousSource[root]===next?.[root])continue;
  if(!equalJson(before,after))snapshot[root]=snapshotJson(before,after,previousSource?.[root]);
 }
 return snapshot;
}
function snapshotJson(before,after,previousSource){
 if(previousSource!==undefined&&previousSource===after)return before;
 if(equalJson(before,after))return before;
 if(Array.isArray(before)&&Array.isArray(after))return after.map((value,index)=>snapshotJson(before[index],value,previousSource?.[index]));
 if(object(before)&&object(after))return Object.fromEntries(Object.entries(after).map(([key,value])=>[key,snapshotJson(before[key],value,previousSource?.[key])]));
 return structuredClone(after);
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
const value=v=>v===undefined?{exists:false}:{exists:true,value:structuredClone(v)};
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
function at(workspace,path){
 let node=workspace;
 for(const part of path){if(part==='$order')return value(Array.isArray(node)?node.map(r=>r.id):undefined);node=typeof part==='string'?(object(node)&&Object.hasOwn(node,part)?node[part]:node===workspace?defaults[part]:undefined):Array.isArray(node)?node.find(r=>r?.id===part.id):undefined;}
 return value(node);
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
export function diffWorkspace(base,next,{localJournal=false}={}){
 const changes=[];
 function walk(a,b,path){
  if(equalJson(a,b))return;
  if(Array.isArray(a)&&Array.isArray(b)&&(keyed(a)||!a.length)&&(keyed(b)||!b.length)){
   for(const id of new Set([...a.map(r=>r.id),...b.map(r=>r.id)]))walk(a.find(r=>r.id===id),b.find(r=>r.id===id),[...path,{id}]);
   if(!equalJson(a.map(r=>r.id),b.map(r=>r.id)))changes.push({path:[...path,'$order'],before:value(a.map(r=>r.id)),after:value(b.map(r=>r.id))});
  }else if(object(a)&&object(b)){
   for(const key of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[key],b[key],[...path,key]);
  }else changes.push({path,before:value(a),after:value(b)});
 }
 for(const root of roots)walk(base?.[root]===undefined?defaults[root]:base[root],next?.[root]===undefined?defaults[root]:next[root],[root]);
 // Local replay is bound to an exact immutable checkpoint, never a shared merge.
 if(localJournal)return changes;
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
  change.guards=guards;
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
 for(const change of changes){
  validPath(change.path);
  const required=[];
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
 const conflicts=[];
 for(const change of changes){
  validPath(change.path);
  for(const state of [change.before,change.after])if(!object(state)||typeof state.exists!=='boolean'||(state.exists&&!Object.hasOwn(state,'value')))throw new Error('Invalid change value.');
  const actual=at(current,change.path);
  if(equalJson(actual,change.after))continue;
  const guards=change.guards||[];if(!Array.isArray(guards)||guards.length>12)throw new Error('Invalid dependency guards.');
  const dependency=guards.find(guard=>{validPath(guard.path);return !equalJson(at(current,guard.path),guard.before);});
  const missingParent=change.path.length>1&&!at(current,change.path.slice(0,-1)).exists;
  if(!equalJson(actual,change.before)||dependency||missingParent)conflicts.push({path:change.path,before:change.before,proposed:change.after,current:actual,dependency:dependency?.path||(missingParent?change.path.slice(0,-1):null)});
 }
 if(conflicts.length)return {workspace:structuredClone(current),conflicts};
 const workspace=structuredClone(current);
 try{for(const change of changes)if(!equalJson(at(workspace,change.path),change.after))set(workspace,change.path,change.after);}catch{
  return {workspace:structuredClone(current),conflicts:[{path:['menus'],dependency:['menus'],message:'A row was removed or its order changed.'}]};
 }
 return {workspace,conflicts:[]};
}
