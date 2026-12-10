import React,{useState} from 'react';
import SsmtSaveErrorActions from './SsmtSaveErrorActions.jsx';
function label(path,workspace){
 const menu=workspace?.menus?.find(m=>m.id===path[1]?.id),item=menu?.items?.find(i=>i.id===path[3]?.id);
 const fields={description:'description',price:'price',seaPrice:'SEA price',name:'name',label:'name',mrn:'MRN',fohColumn:'menu title',calories:'calories'};
 return [menu?.name,item?.label||item?.name,fields[path.at(-1)]||'menu change'].filter(Boolean).join(' / ');
}
function display(state){return !state?.exists?'Removed':typeof state.value==='object'?JSON.stringify(state.value):String(state.value??'Blank');}
function dependencyLabel(path,workspace){
 const collections={modifierGroups:'shared modifier groups',priceBook:'current pricing table',plannedPriceBook:'planned pricing table',priceBookEffectiveFrom:'pricing effective date'};
 if(collections[path[0]])return collections[path[0]];
 const menu=workspace?.menus?.find(m=>m.id===path[1]?.id);
 const fields={phase:'workflow stage',status:'menu status',phaseHistory:'workflow history',reviewApprovals:'review approvals',lockedForCentric:'item lock',stations:'stations'};
 return [menu?.name||'shared menu',fields[path.at(-1)]||'menu contents'].join(' / ');
}
export default function SsmtSaveConflict({session,onResolved,onClose,onDownload}){
 const [choices,setChoices]=useState({}),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const conflicts=session.conflict?.conflicts||[];
 const linked=conflicts.some(c=>c.dependency||typeof c.current?.value==='object'||typeof c.proposed?.value==='object'||c.path.at(-1)==='$order');
 return <div role="dialog" aria-modal="true" aria-label="Review competing changes" className="fixed inset-0 z-50 overflow-auto bg-slate-950/50 p-4"><section className="mx-auto my-8 max-w-2xl space-y-4 rounded-xl bg-white p-6 text-slate-950">
  <h2 className="text-xl font-black">Review competing changes</h2><p>Your pending changes overlap shared edits or changed dependencies. This may involve another menu or a shared modifier/price collection. Both versions are retained.</p>
  {onDownload&&<button className="rounded border px-3 py-2 font-bold" disabled={busy} onClick={onDownload}>Download private draft before choosing</button>}
  {onDownload&&<SsmtSaveErrorActions onDownload={onDownload} kind="Competing changes; save not confirmed"/>}
  {linked&&<ul className="space-y-1 rounded border p-3 text-sm">{conflicts.map((c,i)=><li key={i}><strong>{label(c.path,session.draft)}</strong>{c.dependency?` — changed dependency: ${dependencyLabel(c.dependency,session.draft)}`:' — competing shared value'}</li>)}</ul>}
  {linked&&<p className="text-sm">Choosing the shared version removes these conflicting edits from your active menu. Your earlier version stays in Drafts &amp; recovery on this device; it is not sent to the team.</p>}
  {linked?<><p role="alert">These edits affect linked menu, pricing or review data. You can continue with the shared version and retain your draft in recovery history, or keep both pending for an administrator to review.</p><button className="rounded border p-3" disabled={busy} onClick={async()=>{setBusy(true);try{const choices=Object.fromEntries(conflicts.map(c=>[JSON.stringify(c.path),'shared']));await onResolved(await session.resolve(choices));}catch(e){setError(e.message);}finally{setBusy(false);}}}>Use shared version; retain my draft</button></>:conflicts.map((c,i)=><fieldset key={i} className="rounded border p-3"><legend className="font-bold">{label(c.path,session.draft)}</legend>{[['mine','My change',c.proposed],['shared','Shared version',c.current]].map(([key,title,state])=><label key={key} className="my-2 block"><input type="radio" name={`conflict-${i}`} value={key} checked={choices[JSON.stringify(c.path)]===key} onChange={()=>setChoices(v=>({...v,[JSON.stringify(c.path)]:key}))}/> {title}: <span className="break-words">{display(state)}</span></label>)}</fieldset>)}
  {error&&<p role="alert">{error}</p>}
  {!linked&&<button disabled={busy||conflicts.some(c=>!choices[JSON.stringify(c.path)])} className="rounded bg-sky-700 p-3 font-bold text-white disabled:opacity-50" onClick={async()=>{setBusy(true);setError('');try{const workspace=await session.resolve(choices);await onResolved(workspace);}catch(e){setError(e.message);}finally{setBusy(false);}}}>Use selected versions</button>}
  <button className="ml-3 rounded border p-3" onClick={onClose}>Keep both for later</button>
 </section></div>;
}
