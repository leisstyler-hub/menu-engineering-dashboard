import React,{useState} from 'react';
function label(path,workspace){
 const menu=workspace?.menus?.find(m=>m.id===path[1]?.id),item=menu?.items?.find(i=>i.id===path[3]?.id);
 const fields={description:'description',price:'price',seaPrice:'SEA price',name:'name',label:'name',mrn:'MRN',fohColumn:'menu title',calories:'calories'};
 return [menu?.name,item?.label||item?.name,fields[path.at(-1)]||'menu change'].filter(Boolean).join(' / ');
}
function display(state){return !state?.exists?'Removed':typeof state.value==='object'?JSON.stringify(state.value):String(state.value??'Blank');}
export default function SsmtSaveConflict({session,onResolved,onClose}){
 const [choices,setChoices]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const conflicts=session.conflict?.conflicts||[];
 const linked=conflicts.some(c=>c.dependency||typeof c.current?.value==='object'||typeof c.proposed?.value==='object'||c.path.at(-1)==='$order');
 return <div role="dialog" aria-modal="true" aria-label="Review competing changes" className="fixed inset-0 z-50 overflow-auto bg-slate-950/50 p-4"><section className="mx-auto my-8 max-w-2xl space-y-4 rounded-xl bg-white p-6 text-slate-950">
  <h2 className="text-xl font-black">Review competing changes</h2><p>Someone else changed the same part of this menu. Both versions are protected.</p>
  {linked?<><p role="alert">These edits affect linked menu, pricing or review data. You can continue with the shared version and retain your draft in recovery history, or keep both pending for an administrator to review.</p><button className="rounded border p-3" disabled={busy} onClick={async()=>{setBusy(true);try{const choices=Object.fromEntries(conflicts.map(c=>[JSON.stringify(c.path),'shared']));await onResolved(await session.resolve(choices));}catch(e){setError(e.message);}finally{setBusy(false);}}}>Use shared version; retain my draft</button></>:conflicts.map((c,i)=><fieldset key={i} className="rounded border p-3"><legend className="font-bold">{label(c.path,session.draft)}</legend>{[['mine','My change',c.proposed],['shared','Shared version',c.current]].map(([key,title,state])=><label key={key} className="my-2 block"><input type="radio" name={`conflict-${i}`} value={key} checked={choices[JSON.stringify(c.path)]===key} onChange={()=>setChoices(v=>({...v,[JSON.stringify(c.path)]:key}))}/> {title}: <span className="break-words">{display(state)}</span></label>)}</fieldset>)}
  {error&&<p role="alert">{error}</p>}
  {!linked&&<button disabled={busy||conflicts.some(c=>!choices[JSON.stringify(c.path)])} className="rounded bg-sky-700 p-3 font-bold text-white disabled:opacity-50" onClick={async()=>{setBusy(true);setError('');try{const workspace=await session.resolve(choices);await onResolved(workspace);}catch(e){setError(e.message);}finally{setBusy(false);}}}>Use selected versions</button>}
  <button className="ml-3 rounded border p-3" onClick={onClose}>Keep both for later</button>
 </section></div>;
}
