import React, {useState} from "react";
import * as XLSX from "xlsx";
import {parseCentricIds,previewCentricIds,applyCentricIds,centricIdentity} from "./ssmtCentricIds.js";

export function CentricIdBadge({menu,type,localId}) {
  const identity=centricIdentity(menu,type,localId);
  return <span className={`block text-xs font-bold ${identity.id?"text-emerald-800":"text-slate-600"}`} title={identity.id ? `Centric ID: ${identity.id}\nPOS ID: ${identity.posid || "—"}\nUnique ID: ${identity.unique_id ?? "—"}` : "No Centric ID attached for this menu"}>{identity.id?"✓ Centric ID":"✕ No Centric ID"}</span>;
}
export default function CentricIdPanel({menu,groups,onApply,onClose}) {
  const [preview,setPreview]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const upload=async event=>{
    const file=event.target.files?.[0];setPreview(null);setError("");
    if(!file)return;
    if(file.size>5*1024*1024){setError("Use a Centric workbook smaller than 5 MB.");return;}
    setBusy(true);
    try{
      const workbook=XLSX.read(await file.arrayBuffer(),{type:"array"});
      setPreview(previewCentricIds(menu,groups,parseCentricIds(workbook,file.name)));
    }catch(e){setError(e.message || "Could not read this workbook.");}
    finally{setBusy(false);}
  };
  const apply=()=>{
    try{onApply(applyCentricIds(menu,groups,preview));onClose();}
    catch(e){setError(e.message);}
  };
  return <div role="dialog" aria-modal="true" aria-label="Import Centric IDs" className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3">
    <section className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-xl bg-white p-4 text-slate-950 shadow-xl">
      <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-black">Import Centric IDs</h2><button type="button" onClick={onClose} className="rounded border px-3 py-2 font-bold">Close</button></div>
      <p className="my-3">Attach IDs to {menu.name}. Prices, MRNs, names and modifier assignments stay as entered in SSMT. Use Save SSMT workspace after applying.</p>
      <label className="grid gap-2 font-bold">Centric export workbook<input type="file" accept=".xlsx" onChange={upload} disabled={busy} className="w-full min-w-0 rounded border p-2" /></label>
      {busy && <p role="status">Reading workbook…</p>}
      {error && <p role="alert" className="my-3 font-bold text-red-800">{error}</p>}
      {preview && <>
        <p className="my-3 font-black">{preview.matches.length} matched identities</p>
        <p>{preview.missing.length} missing local matches; {preview.unmatched.length} unmatched source records.</p>
        {!!preview.errors.length && <div role="alert" className="my-3 rounded border border-red-300 bg-red-50 p-3"><p className="font-black">Resolve these conflicts before applying:</p><ul>{preview.errors.map((e,i)=><li key={i}>{e}</li>)}</ul></div>}
        <div className="my-3 overflow-x-auto"><table style={{minWidth:0}} className="w-full table-fixed text-left text-sm"><thead><tr><th className="w-1/2">Type / record</th><th className="w-1/2">Centric ID</th></tr></thead><tbody>{preview.matches.map(m=><tr key={`${m.type}/${m.localId}`}><td className="break-words border-b p-2">{m.type}: {m.label}</td><td className="max-w-xs break-all border-b p-2 font-mono">{m.identity.id}<br/>POS: {m.identity.posid || "—"} · Unique: {m.identity.unique_id ?? "—"}</td></tr>)}</tbody></table></div>
        {!!preview.missing.length && <details className="my-2"><summary>Missing IDs in SSMT</summary><ul>{preview.missing.map((m,i)=><li key={i}>{m}</li>)}</ul></details>}
        {!!preview.unmatched.length && <details className="my-2"><summary>Unmatched Centric records</summary><ul>{preview.unmatched.map((m,i)=><li key={i}>{m}</li>)}</ul></details>}
        <button type="button" onClick={apply} disabled={busy || !!preview.errors.length || !preview.matches.some(m=>m.type==="Items")} className="mt-3 rounded bg-emerald-800 px-4 py-2 font-black text-white disabled:opacity-40">Apply matched IDs</button>
      </>}
    </section>
  </div>;
}
