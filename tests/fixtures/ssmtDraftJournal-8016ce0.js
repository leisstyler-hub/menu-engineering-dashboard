// Private device recovery store. No recipe/workspace content goes to telemetry.
const DB='ssmt-private-drafts-v1',STORE='drafts';
export async function openDraftJournal(identity,{indexedDB=globalThis.indexedDB,locks=globalThis.navigator?.locks,onlyExisting=false}={}){
 if(!indexedDB&&onlyExisting)return null;
 if(!indexedDB||(!locks&&!onlyExisting))throw new Error('Automatic draft protection is unavailable in this browser. Keep this tab open and download a private draft.');
 const db=await new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>{if(onlyExisting){req.transaction.abort();resolve(null);return;}req.result.createObjectStore(STORE,{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Draft storage is blocked.'));});
 if(!db)return null;
 if(!locks){db.close();throw new Error('Protected drafts need browser recovery support. Use the original browser to resume your pending work.');}
 const identityKey=JSON.stringify([identity.id,identity.role,identity.isAdmin]);
 const releases=new Map();let closed=false;
 async function acquire(id){
  return new Promise((resolve,reject)=>{locks.request(`ssmt-draft/${id}`,{ifAvailable:true},async lock=>{
   if(!lock||closed){resolve(false);return;}
   await new Promise(release=>{releases.set(id,release);resolve(true);});
  }).catch(reject);});
 }
 function transaction(mode,operation){
  if(closed)return Promise.reject(new Error('Draft storage is closed.'));
  return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE);let result;try{const req=operation(store);req.onsuccess=()=>{result=req.result;};req.onerror=()=>reject(req.error);}catch(e){reject(e);return;}tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Draft write was interrupted.'));});
 }
 const rows=await transaction('readonly',s=>s.getAll());const recovered=[];
 for(const row of rows.filter(r=>r.identityKey===identityKey).sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt)))if(await acquire(row.id))recovered.push(row);
 const id=crypto.randomUUID();await acquire(id);
 return {
  id,recovered,
  // Start immediately: put() snapshots its input before returning; transactions commit in order.
  async put(record){await transaction('readwrite',s=>s.put({...record,id,identityKey,updatedAt:new Date().toISOString()}));},
  async removeRecovered(){for(const row of recovered){await transaction('readwrite',s=>s.delete(row.id));releases.get(row.id)?.();releases.delete(row.id);}recovered.length=0;},
  async close(){closed=true;for(const release of releases.values())release();db.close();},
 };
}
