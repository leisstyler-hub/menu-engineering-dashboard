import React,{useEffect,useRef,useState} from 'react';
import {openDraftArchive} from './ssmtDraftArchive.js';
import {ssmtRequest} from './ssmtClient.js';

export default function SsmtBlockedDraftRecovery({identity,blocked}){
 const [review,setReview]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[downloaded,setDownloaded]=useState(false),[confirmed,setConfirmed]=useState(false);
 const archiveRef=useRef(null),mounted=useRef(true),busyRef=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;archiveRef.current?.close();};},[]);
 async function verifyIdentity(){
  const {member}=await ssmtRequest('session');
  if(!member||member.id!==identity.id||member.role!==identity.role||member.isAdmin!==identity.isAdmin)throw new Error('Your signed-in account changed. Reopen SSMT before recovering device drafts.');
 }
 async function run(action){
  if(busyRef.current)return;
  busyRef.current=true;
  setBusy(true);setError('');
  try{await verifyIdentity();if(mounted.current)await action();}
  catch(error){if(mounted.current)setError(error.message||'Device recovery failed. Your drafts remain retained.');}
  finally{busyRef.current=false;if(mounted.current)setBusy(false);}
 }
 async function inspect(){
  archiveRef.current?.close();archiveRef.current=await openDraftArchive(identity);
  const next=await archiveRef.current.inspect();
  if(mounted.current){setReview(next);setDownloaded(false);setConfirmed(false);}
 }
 function download(content){
  const text=JSON.stringify(content,null,2);
  const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=`SSMT_PRIVATE_DEVICE_BACKUP_${Date.now()}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <section className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-slate-950" aria-label="Device draft recovery">
  <h3 className="font-bold">{blocked?'Open saved menus while keeping your device drafts':'Set-aside device drafts'}</h3>
  <p>{blocked?'An unreadable device draft is blocking startup. You can keep a private backup, then set aside your inactive device drafts and open the latest shared saved menus. Unsynced edits will not be applied.':'Previously set-aside drafts stay on this device and are not applied automatically. Download them privately for administrator-assisted recovery.'}</p>
  {!review&&<button disabled={busy} className="rounded border border-slate-400 bg-white px-3 py-2 font-bold" onClick={()=>void run(inspect)}>{busy?'Checking device drafts…':blocked?'Review device drafts':'Check retained device archives'}</button>}
  {review&&<>
   {blocked&&<>
    <p>{review.snapshot.records.length} active device records found. Other accounts are excluded. Nothing has been set aside.</p>
    <button disabled={busy||!review.snapshot.records.length} className="rounded bg-sky-800 px-3 py-2 font-bold text-white" onClick={()=>void run(async()=>{download({format:'ssmt-raw-device-backup-v1',identity,exportedAt:new Date().toISOString(),records:review.snapshot.records});setDownloaded(true);})}>Download private device backup</button>
    {downloaded&&<p>Download requested. Check that the private JSON file is saved before continuing; this page cannot verify your Downloads folder.</p>}
    <label className="flex items-start gap-2"><input type="checkbox" disabled={busy||!downloaded} checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/><span>I saved the backup and want to open shared saved menus without applying these device edits. The originals will remain archived on this device.</span></label>
    <div className="flex flex-wrap gap-2">
     <button disabled={busy||!downloaded||!confirmed} className="rounded bg-amber-900 px-3 py-2 font-bold text-white disabled:opacity-50" onClick={()=>void run(async()=>{await archiveRef.current.setAside(review.snapshot);window.location.reload();})}>Set aside device drafts and open saved menus</button>
     <button disabled={busy} className="rounded border bg-white px-3 py-2" onClick={()=>{setReview(null);setDownloaded(false);setConfirmed(false);archiveRef.current?.close();archiveRef.current=null;}}>Cancel; keep drafts active</button>
    </div>
   </>}
   <p>{review.archives.length} retained device {review.archives.length===1?'archive':'archives'}. No shared menus are changed by these controls.</p>
   {review.archives.map(archive=><button key={archive.id} disabled={busy} className="block rounded border bg-white px-3 py-2" onClick={()=>void run(async()=>download(archive))}>Download retained archive {new Date(archive.at).toLocaleString()}</button>)}
  </>}
  {error&&<p role="alert">{error}</p>}
 </section>;
}
