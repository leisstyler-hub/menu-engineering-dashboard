import React,{useMemo,useState} from 'react';
import { useSsmtDialog } from './ssmtDialog.js';
import {equalJson} from './ssmtQuietMerge.js';
import SsmtBlockedDraftRecovery from './SsmtBlockedDraftRecovery.jsx';
function MenuSnapshot({menu}){
 const [open,setOpen]=useState(false);
 return <details onToggle={event=>setOpen(event.currentTarget.open)}><summary>{menu.name} · {(menu.items||[]).length} rows · {menu.phase}</summary>{open&&<pre className="max-h-64 overflow-auto whitespace-pre-wrap text-xs">{JSON.stringify(menu,null,2)}</pre>}</details>;
}
function RetainedVersion({version,index}){
 const [open,setOpen]=useState(false);
 const changed=useMemo(()=>{
  if(!open)return [];
  const base=new Map((version.base?.menus||[]).map(menu=>[menu.id,menu]));
  return (version.draft?.menus||[]).filter(menu=>!equalJson(menu,base.get(menu.id)));
 },[open,version]);
 return <details className="rounded border p-3" onToggle={event=>{if(event.target===event.currentTarget)setOpen(event.currentTarget.open);}}><summary className="cursor-pointer font-bold">Retained {version.at ? new Date(version.at).toLocaleString() : `version ${index+1}`}</summary>{open&&<><p className="my-2 text-sm">This is an older private snapshot. Applying it requires comparing with current shared changes.</p><ul className="space-y-1">{changed.map(menu=><li key={menu.id}><MenuSnapshot menu={menu}/></li>)}</ul></>}</details>;
}
export default function SsmtDraftRecovery({session,identity,loaded=true,onDownload,onClose}){
 const dialogRef=useSsmtDialog(onClose);
 const versions=session?.resolvedDrafts||[];
 return <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Drafts and recovery" className="fixed inset-0 z-50 overflow-auto bg-slate-950/50 p-4"><section className="mx-auto my-6 max-w-3xl space-y-3 rounded-lg bg-white p-4 text-slate-950">
  <div className="flex items-center justify-between"><h2 className="text-lg font-bold">Drafts &amp; recovery</h2><button onClick={onClose} className="rounded border px-3 py-1">Close</button></div>
  <p>Private device copies are separate from shared saved menus. Keep downloaded files private.</p>
  {loaded?<><p>Download includes your current draft, pending save and retained versions.</p><button className="rounded bg-sky-800 px-3 py-2 font-bold text-white" onClick={onDownload}>Download private draft and history</button></>:<p>The workspace has not loaded. Its current-draft download is unavailable; use device recovery on the startup notice if offered.</p>}
  {identity&&<SsmtBlockedDraftRecovery identity={identity}/>}
  <p>{versions.length} retained conflict {versions.length===1?'version':'versions'}. Nothing here is deleted automatically.</p>
  {versions.map((version,index)=><RetainedVersion key={index} version={version} index={index}/>)}
  {session?.recoveryConflicts?.length>0&&<p role="alert">Additional recovered drafts need comparison. They are included in the private download.</p>}
 </section></div>;
}
