import {equalJson} from './ssmtQuietMerge.js';

const DB='ssmt-private-drafts-v1', STORE='drafts', FORMAT='ssmt-set-aside-drafts-v1';
const keyOf=identity=>JSON.stringify([identity.id,identity.role,identity.isAdmin]);
const blocked=()=>new Error('Device drafts changed or belong to another session. Nothing was set aside. Close other SSMT tabs and review again.');
function requireJson(value,seen=new Set()){
 if(value===null||typeof value==='string'||typeof value==='boolean'||(typeof value==='number'&&Number.isFinite(value)))return;
 if(typeof value!=='object'||seen.has(value)||(!Array.isArray(value)&&Object.getPrototypeOf(value)!==Object.prototype))throw new Error('These device records need administrator-assisted recovery. They cannot be safely backed up as JSON; nothing was set aside.');
 seen.add(value);
 if(Array.isArray(value)){
  if(Object.keys(value).some((key,index)=>key!==String(index))||Object.keys(value).length!==value.length)throw new Error('These device arrays need administrator-assisted recovery. Nothing was set aside.');
  for(let i=0;i<value.length;i++)requireJson(value[i],seen);
 }
 else for(const child of Object.values(value))requireJson(child,seen);
 seen.delete(value);
}

// Deliberately separate from validated workspace recovery: preserve raw records,
// including invalid ones, without interpreting them as edits or sending them.
export async function openDraftArchive(identity,{indexedDB=globalThis.indexedDB,locks=globalThis.navigator?.locks}={}){
 if(!identity?.id||!identity.role||typeof identity.isAdmin!=='boolean'||!indexedDB||!locks)throw new Error('Private device recovery is unavailable in this browser. Keep the original tab and contact your administrator.');
 const ownerKey=keyOf(identity);
 const db=await new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB,1);
  request.onupgradeneeded=()=>{request.transaction.abort();reject(new Error('No existing device drafts were found.'));};
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(new Error('Device recovery storage is busy. Close other SSMT tabs and try again.'));
 });
 let closed=false;
 function transact(mode,operation){
  if(closed)return Promise.reject(new Error('Device recovery is closed.'));
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,mode);let result,failure;
   const abort=error=>{failure=error;try{tx.abort();}catch{}};
   tx.oncomplete=()=>resolve(result);
   tx.onabort=tx.onerror=()=>reject(failure||tx.error||new Error('Device recovery was interrupted. Nothing was set aside.'));
   try{operation(tx.objectStore(STORE),value=>{result=value;},abort);}catch(error){abort(error);}
  });
 }
 const read=()=>transact('readonly',(store,done)=>{store.getAll().onsuccess=event=>done(event.target.result);});
 function capture(rows){
  const owned=rows.filter(row=>row.identityKey===ownerKey);
  const parents=[...new Set(owned.map(row=>row.parentId||row.id))].sort();
  if(parents.some(id=>typeof id!=='string'||!id))throw blocked();
  const records=rows.filter(row=>parents.some(id=>row.id===id||row.id===`${id}/edits`||row.id===`${id}/checkpoint`||row.parentId===id));
  if(records.some(row=>typeof row.id!=='string'||!row.id||row.identityKey!==ownerKey)||records.length!==owned.length)throw blocked();
  requireJson(records);
  return {parents,records};
 }
 async function withLocks(parents,operation,index=0){
  if(index===parents.length)return operation();
  return locks.request(`ssmt-draft/${parents[index]}`,{ifAvailable:true},lock=>{
   if(!lock)throw new Error('A device draft is open in another tab. Nothing was set aside. Close that tab and review again.');
   return withLocks(parents,operation,index+1);
  });
 }
 return {
  async inspect(){
   const rows=await read(),snapshot=capture(rows);
   const archives=rows.filter(row=>row.format===FORMAT&&row.ownerKey===ownerKey&&!row.identityKey&&!row.parentId);
   for(const archive of archives){
    if(!Array.isArray(archive.records)||archive.records.some(row=>row.identityKey!==ownerKey))throw blocked();
    requireJson(archive);
   }
   return {snapshot,archives};
  },
  async setAside(snapshot){
   if(!snapshot?.records?.length)throw new Error('No device drafts are available to set aside.');
   return withLocks(snapshot.parents,()=>transact('readwrite',(store,done,abort)=>{
    store.getAll().onsuccess=event=>{try{
     const current=capture(event.target.result);
     if(!equalJson(current,snapshot))throw blocked();
     const archive={id:`set-aside/${crypto.randomUUID()}`,format:FORMAT,ownerKey,at:new Date().toISOString(),records:structuredClone(current.records)};
     store.add(archive);
     for(const row of current.records)store.delete(row.id);
     done(archive);
    }catch(error){abort(error);}};
   }));
  },
  close(){closed=true;db.close();},
 };
}
