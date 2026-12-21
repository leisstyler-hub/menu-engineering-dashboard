import React, {useRef,useState} from "react";
import {loadTransferQuantityResources} from "./transferStorage.js";

export default function TransferQuantitySources() {
  const [data,setData]=useState(null);
  const pending=useRef(false);
  const onToggle=async event=>{
    if (!event.currentTarget.open || pending.current || data?.resources) return;
    pending.current=true;setData({loading:true});
    try {setData({resources:await loadTransferQuantityResources()});}
    catch {setData({error:true});}
    finally {pending.current=false;}
  };
  return <details onToggle={onToggle} className="mt-2 text-xs text-slate-700">
    <summary className="cursor-pointer font-bold">Recipe quantity sources</summary>
    {data?.loading && <p className="mt-1" role="status">Loading quantity sources…</p>}
    {data?.error && <p className="mt-1">Sources could not be loaded. Close and reopen to retry.</p>}
    {data?.resources && <div className="mt-1 space-y-1">
      {data.resources.map(source=><p key={source.id}><strong>{source.name}</strong>: {source.distinctRecipeMrns} recipe MRNs, {source.pages} pages. {source.scope}</p>)}
      <p>Batch quantities are scaled to one recipe portion. The ingredient reference supplies prices and G/L codes.</p>
    </div>}
  </details>;
}
