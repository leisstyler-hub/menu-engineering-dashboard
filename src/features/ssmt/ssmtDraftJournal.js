import {diffWorkspace,mergeWorkspaceChanges,equalJson,expandChanges,validateCommandGuards} from './ssmtQuietMerge.js';
import {validateWorkspaceShape} from './ssmtAudit.js';
// Private device recovery store. No recipe/workspace content goes to telemetry.
const DB='ssmt-private-drafts-v1',STORE='drafts';
const CHECKPOINT='ssmt-checkpoint-v2',DELTA='ssmt-edits-v2',GENERATION='ssmt-generation-v2';
const retained=()=>Object.assign(new Error('A protected draft needs support to recover. It has been retained.'),{deviceDraftBlocked:true});
const keyOf=identity=>JSON.stringify([identity.id,identity.role,identity.isAdmin]);
function validRecord(record,identityKey){
 if(!record?.base||validateWorkspaceShape(record.base)||validateWorkspaceShape(record.draft))throw retained();
 for(const field of ['recoveryConflicts','resolvedDrafts']){
  if(record[field]!==undefined&&!Array.isArray(record[field]))throw retained();
  for(const row of record[field]||[]){
   if(!row?.base||validateWorkspaceShape(row.base)||validateWorkspaceShape(row.draft))throw retained();
   if(field==='recoveryConflicts'&&!Array.isArray(row.conflicts))throw retained();
   if(field==='resolvedDrafts'&&(!row.choices||typeof row.choices!=='object'||Array.isArray(row.choices)||!Number.isFinite(Date.parse(row.at))))throw retained();
  }
 }
 if(record.pending){
  const pending=record.pending;
  if(typeof pending.commandId!=='string'||!pending.commandId||keyOf(pending.expectedIdentity||{})!==identityKey||validateWorkspaceShape(pending.submitted))throw retained();
  try{validateCommandGuards(expandChanges(pending.workspace));}catch{throw retained();}
 }
}
function recover(parent,companion,identityKey){
 if(parent.identityKey!==identityKey)throw retained();
 if(!parent.format){if(companion)throw retained();validRecord(parent,identityKey);return parent;}
 if(parent.format!==CHECKPOINT||typeof parent.generation!=='string'||!parent.generation)throw retained();
 validRecord(parent.record,identityKey);
 if(!companion)return {...parent.record,id:parent.id};
 if(companion.format!==DELTA||companion.parentId!==parent.id||companion.id!==`${parent.id}/edits`||companion.identityKey!==identityKey||companion.generation!==parent.generation)throw retained();
 // Replaying the exact named checkpoint needs no shared dependency guards.
 const merged=mergeWorkspaceChanges(parent.record.draft,companion.changes);
 if(merged.conflicts.length||validateWorkspaceShape(merged.workspace))throw retained();
 // Require the canonical cumulative diff, including all expected before-values.
 if(!equalJson(diffWorkspace(parent.record.draft,merged.workspace,{localJournal:true}),companion.changes))throw retained();
 return {...parent.record,id:parent.id,draft:merged.workspace};
}
export async function openDraftJournal(identity,{indexedDB=globalThis.indexedDB,locks=globalThis.navigator?.locks,onlyExisting=false}={}){
 if(!indexedDB&&onlyExisting)return null;
 if(!indexedDB||(!locks&&!onlyExisting))throw new Error('Automatic draft protection is unavailable in this browser. Keep this tab open and download a private draft.');
 const db=await new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{if(onlyExisting){req.transaction.abort();resolve(null);return;}req.result.createObjectStore(STORE,{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Draft storage is blocked.'));});
 if(!db)return null;
 if(!locks){db.close();throw new Error('Protected drafts need browser recovery support. Use the original browser to resume your pending work.');}
 const identityKey=keyOf(identity),releases=new Map();let closed=false,checkpoint=null;
 async function acquire(id){
  return new Promise((resolve,reject)=>{locks.request(`ssmt-draft/${id}`,{ifAvailable:true},async lock=>{
   if(!lock||closed){resolve(false);return;}
   await new Promise(release=>{releases.set(id,release);resolve(true);});
  }).catch(reject);});
 }
 function transaction(mode,operation){
  if(closed)return Promise.reject(new Error('Draft storage is closed.'));
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let result,failure;
   const abort=error=>{failure=error;try{tx.abort();}catch{};};
   tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(failure||tx.error);tx.onabort=()=>reject(failure||tx.error||new Error('Draft write was interrupted.'));
   try{operation(store,value=>{result=value;},abort);}catch(error){abort(error);}
  });
 }
 const readAll=()=>transaction('readonly',(s,done)=>{s.getAll().onsuccess=e=>done(e.target.result);});
 const close=async()=>{closed=true;for(const release of releases.values())release();releases.clear();db.close();};
 const recovered=[];
 try{
  const initial=await readAll();
  const owned=initial.filter(r=>r.identityKey===identityKey);
  const parents=[...new Set(owned.map(r=>r.parentId||r.id))];
  for(const parentId of parents){
   if(typeof parentId!=='string'||!parentId)throw retained();
   if(!await acquire(parentId))continue;
   // Lock first, then read the entire recovery unit in one consistent transaction.
   const rows=await readAll(),parent=rows.find(r=>r.id===parentId),marker=rows.find(r=>r.id===`${parentId}/checkpoint`),companions=rows.filter(r=>(r.parentId===parentId||r.id===`${parentId}/edits`)&&r!==marker);
   if(!parent||companions.length>1)throw retained();
   if(parent.format===CHECKPOINT&&(!marker||marker.format!==GENERATION||marker.parentId!==parentId||marker.identityKey!==identityKey||marker.generation!==parent.generation))throw retained();
   let row;
   try{row=recover(parent,companions[0],identityKey);}catch{throw retained();}
   if(typeof parent.updatedAt!=='string'||!Number.isFinite(Date.parse(parent.updatedAt))||companions.some(r=>typeof r.updatedAt!=='string'||!Number.isFinite(Date.parse(r.updatedAt))))throw retained();
   recovered.push({...row,updatedAt:companions[0]?.updatedAt||parent.updatedAt});
  }
  recovered.sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt));
  const id=crypto.randomUUID();if(!await acquire(id))throw retained();
  const stamp=()=>({identityKey,updatedAt:new Date().toISOString()});
  function put(record){
   const generation=crypto.randomUUID();
   // Retain a private baseline; callers can change their objects after this call.
   const snapshot=structuredClone(record);
   const write=transaction('readwrite',(s)=>{s.put({id,format:CHECKPOINT,generation,record:snapshot,...stamp()});s.put({id:`${id}/checkpoint`,parentId:id,format:GENERATION,generation,...stamp()});s.delete(`${id}/edits`);});
   checkpoint={generation,record:snapshot,source:record};
   return write;
  }
  return {
   id,recovered,put,
   edit(record,{immutableDraft=false}={}){
    const current=checkpoint;
    if(!current||['base','pending','revision','recoveryConflicts','resolvedDrafts'].some(k=>record[k]!==current.source[k]))return put(record);
    // Session snapshots are private and immutable, so unchanged branches share identity.
    const changes=diffWorkspace(immutableDraft?current.source.draft:current.record.draft,record.draft,{localJournal:true});
    if(changes.length>20000)return put(record);
    // Capture small values before the async parent lookup, never mutable editor state.
    const delta={id:`${id}/edits`,parentId:id,format:DELTA,generation:current.generation,changes,...stamp()};
    return transaction('readwrite',(s,done,abort)=>{
     // Read only the atomic generation marker; reading the full parent clones it.
     s.get(`${id}/checkpoint`).onsuccess=e=>{try{
      const parent=e.target.result;
      if(parent?.format!==GENERATION||parent.parentId!==id||parent.identityKey!==identityKey||parent.generation!==delta.generation)throw new Error('Draft checkpoint did not commit. Keep this tab open and retry protection.');
      s.put(delta);
     }catch(error){abort(error);}};
    });
   },
   async removeRecovered(){
    for(const row of recovered){await transaction('readwrite',s=>{s.delete(row.id);s.delete(`${row.id}/edits`);s.delete(`${row.id}/checkpoint`);});releases.get(row.id)?.();releases.delete(row.id);}
    recovered.length=0;
   },
   close,
  };
 }catch(error){await close();throw error;}
}
