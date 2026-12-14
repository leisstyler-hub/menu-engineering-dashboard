import React, { useMemo, useState } from "react";
import { COMMISSARY_TEST_WEEK_START } from "./commissaryTestWeek.js";
import { RECIPE_TRACE_V2, buildRecipeTraceV2 } from "./recipeTraceV2.js";
import { TRACE_CAFES, TRACE_POLICY_WEEKS, buildTraceTestRecord, listTraceChoices } from "./recipeTraceV2Fixtures.js";

const dollars=cents=>cents==null?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(cents/100);
const box="rounded-xl border border-slate-200 bg-white p-4 shadow-sm";
const action="rounded-lg bg-sky-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50";
const plain="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold";
const field="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm";
const groupTitle = g => g.finishedName ? g.name+" for "+g.finishedName : g.name;

async function downloadTest(out) {
 const XLSX=await import("xlsx");
 const wb=XLSX.utils.book_new();
 const metadata=[["RECIPE TRACE v2 · TEST WEEK ONLY · DO NOT POST"],
  ["Café",out.cafe],["Reserved test week",out.testWeek],["Policy/menu reference week",out.policyWeek],
  ["Source",out.source],["Source SHA-256",out.sha],["Measured portions",out.portionSource||""],["Measured portions SHA-256",out.portionSourceSha||""],["Legacy comparator (USD)",out.legacyCents/100],
  ["Test transfer total (USD)",out.transferCents/100],["Fully reconciled groups only (USD)",out.verifiedCents/100],["Use","Review/design only. This file is deliberately not in the S4 upload format."]];
 const rows=[["Station","Source","Source PC","Receiver PC","Finished MRN","Supplied item","Ingredient MRN","Ingredient","G/L reference","Supplied units","Ingredient units per supplied unit","Unit","Ingredient cost per supplied unit","Verified test amount","MRN path","Source evidence"]];
 const transfer=[[...rows[0].slice(0,13),"Test amount (USD)",...rows[0].slice(14),"Line status","Source ingredient MRN","Review issue"]];
 const review=[["Station","Finished MRN","Supplied item MRN","Supplied item","Quantity","Known per order (not approved)","Benchmark total (when comparable)","Held reasons"]];
 const trace=[["Station","Source","Finished MRN","Ingredient MRN","Ingredient","G/L reference","Units per supplied unit","Unit","Source cost per supplied unit (USD)","Source status","MRN path","Evidence","Review issue","Test amount (USD)","Source ingredient MRN"]];
 for(const g of out.groups) {
  if(!g.ready)review.push([g.station,g.finishedMrn||g.mrn,g.mrn,groupTitle(g),g.quantity,g.knownForOrder/100,g.targetForOrder==null?null:g.targetForOrder/100,g.issues.join(" | ")]);
  for(const row of g.rows){
    if(g.ready)rows.push([g.station,g.source,g.sourcePC,g.receivingPC,g.finishedMrn||g.mrn,groupTitle(g),row.mrn,row.name,row.gl,g.quantity,row.quantity,row.unit,row.amount,row.cents/100,row.path,row.reference]);
    transfer.push([g.station,g.source,g.sourcePC,g.receivingPC,g.finishedMrn||g.mrn,groupTitle(g),row.mrn,row.name,row.gl,g.quantity,row.quantity,row.unit,row.amount,row.transferCents/100,row.path,row.reference,row.status,row.sourceMrn||"",row.issue||""]);
    trace.push([g.station,g.source,g.finishedMrn||g.mrn,row.mrn,row.name,row.gl,row.quantity,row.unit,row.amount,row.status,row.path,row.reference,row.issue||"",row.transferCents/100,row.sourceMrn||""]);
  }
 }
 transfer.push(["TOTAL (TEST ONLY)",...Array(12).fill(null),out.transferCents/100]);
 for(const [name,data] of [["TEST ONLY",metadata],["Test transfer",transfer],["Verified simulation",rows],["Held for review",review],["Ingredient trace",trace]]){
   const sheet=XLSX.utils.aoa_to_sheet(data);sheet["!cols"]=data[0].map((_,i)=>({wch:i===data[0].length-1?65:20}));
   if(name==="Test transfer"||name==="Ingredient trace")for(let r=2;r<=data.length;r++)if(sheet["N"+r])sheet["N"+r].z='"$"0.00';
   XLSX.utils.book_append_sheet(wb,sheet,name);
 }
 XLSX.writeFile(wb,`TEST ONLY - Recipe Trace v2 - ${out.cafe.replace(/[^\w .-]/g,"-")}.xlsx`);
}

export default function RecipeTraceV2TestWeek({initialCafe="Cricket",onBack,onShowPrep}={}){
 const [cafe,setCafe]=useState(TRACE_CAFES.some(c=>c.name===initialCafe)?initialCafe:"Cricket");
 const [week,setWeek]=useState(TRACE_POLICY_WEEKS[0]);
 const [station,setStation]=useState("");
 const [picked,setPicked]=useState("");
 const [lines,setLines]=useState({});
 const [result,setResult]=useState(null);
 const [skipped,setSkipped]=useState([]);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const choices=useMemo(()=>listTraceChoices(cafe,week),[cafe,week]);
 const stations=[...new Set(choices.map(o=>o.station))];
 const options=choices.filter(o=>!station||o.station===station);
 const choiceMap=new Map(choices.map(o=>[o.id,o]));
 const reset=()=>{setLines({});setPicked("");setStation("");setResult(null);setSkipped([]);setError("");};
 const invalidate=()=>{setResult(null);setSkipped([]);setError("");};
 const loadSamples=()=>{
   const seen=new Set();const picked={};
   for(const o of choices){
     if(seen.has(o.station))continue;
     seen.add(o.station);picked[o.id]=o.kind==="deli"?10:o.kind==="soup"?0.5:2;
   }
   setLines(picked);invalidate();
 };
 const generate=async()=>{
  setError("");setBusy(true);setResult(null);
  try{
   const {default:evidence}=await import("./recipeTraceV2Evidence.json");
   const sample=buildTraceTestRecord(cafe,week,choices,lines);
   setSkipped(sample.skipped);
   setResult(buildRecipeTraceV2({testWeek:COMMISSARY_TEST_WEEK_START,record:sample.record,evidence}));
  }catch(e){setError(String(e.message||e));}
  finally{setBusy(false);}
 };
 return <main className="mx-auto min-h-screen max-w-6xl space-y-4 bg-slate-50 px-3 py-5 text-slate-900 md:px-6">
   <header className="rounded-2xl bg-slate-900 p-5 text-white md:p-7">
     <p className="text-xs font-bold uppercase tracking-widest text-sky-200">Commissary Ordering Tool · TEST WEEK {COMMISSARY_TEST_WEEK_START}</p>
     <h1 className="mt-2 text-3xl font-black">{RECIPE_TRACE_V2}</h1>
     <p className="mt-2 text-sm text-slate-200">All-café transfer sandbox. Test quantities stay in this page. Nothing is saved to shared orders or sent to S4.</p>
     {onBack&&<button type="button" onClick={onBack} className="mt-3 rounded border border-slate-500 px-3 py-1 text-sm">Back to regular weeks</button>}
     {onShowPrep&&<button type="button" onClick={()=>onShowPrep(cafe)} className="ml-2 mt-3 rounded border border-slate-500 px-2 py-1 text-sm">Open TEST WEEK Prep Board</button>}
   </header>
   <section className={box}>
     <div className="grid gap-3 sm:grid-cols-2">
       <label className="text-sm font-semibold">Sandbox café<select aria-label="Sandbox café" className={field} value={cafe} onChange={e=>{setCafe(e.target.value);reset();}}>{TRACE_CAFES.map(x=><option key={x.name}>{x.name}</option>)}</select></label>
       <label className="text-sm font-semibold">Policy and menu reference week<select className={field} value={week} onChange={e=>{setWeek(e.target.value);reset();}}>{TRACE_POLICY_WEEKS.map(w=><option key={w}>{w}</option>)}</select></label>
     </div>
     <p className="mt-2 text-xs text-slate-600">The reserved test date stays fixed. This reference selects the menu rotation and the existing station rules; sample quantities are fictitious.</p>
     <div className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_2fr_auto]">
       <label className="text-sm font-semibold">Station<select aria-label="Station" className={field} value={station} onChange={e=>{setStation(e.target.value);setPicked("");}}><option value="">All enabled stations</option>{stations.map(s=><option key={s}>{s}</option>)}</select></label>
       <label className="text-sm font-semibold">Add a test item<select aria-label="Add a test item" className={field} value={picked} onChange={e=>setPicked(e.target.value)}><option value="">Choose an item</option>{options.map(o=><option key={o.id} value={o.id}>{o.station} · {o.label?o.label+" · ":""}{o.name} ({o.mrn})</option>)}</select></label>
       <button className={action} disabled={!picked} type="button" onClick={()=>{setLines({...lines,[picked]:lines[picked]||1});invalidate();}}>Add item</button>
     </div>
     <div className="mt-3 flex flex-wrap gap-2"><button type="button" className={plain} onClick={loadSamples}>Load sample items for this café</button><button type="button" className={plain} onClick={reset}>Clear test quantities</button></div>
   </section>
   <section className={box}>
     <h2 className="text-lg font-bold">Test quantities</h2>
     {!Object.keys(lines).length&&<p className="my-2 text-sm text-slate-600">Add an item or load sample items to start.</p>}
     {Object.entries(lines).map(([id,q])=>{
       const o=choiceMap.get(id);
       if(!o)return null;
       return <div key={id} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
         <div><p className="font-semibold">{o.name}</p><p className="text-xs text-slate-600">{o.station} · MRN {o.mrn}{o.label?" · "+o.label:""}</p></div>
         <div className="flex items-center gap-2"><input aria-label={"Quantity for "+o.name} className="w-24 rounded border border-slate-300 p-2" type="number" min="0" max="5000" step={o.kind==="soup"?0.5:o.allowFraction?0.25:1} value={q} onChange={e=>{setLines({...lines,[id]:e.target.value});invalidate();}}/><button type="button" className={plain} onClick={()=>{const next={...lines};delete next[id];setLines(next);invalidate();}}>Remove</button></div>
       </div>;
     })}
     <button type="button" className={action+" mt-3"} disabled={busy||!Object.values(lines).some(q=>Number(q)>0)} onClick={generate}>{busy?"Tracing recipes…":"Generate Recipe Trace v2"}</button>
     {error&&<p role="alert" className="mt-2 text-red-800">{error}</p>}
   </section>
   {result&&<section className={box} aria-label="Recipe Trace v2 results">
     <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">{RECIPE_TRACE_V2} · simulated transfer</h2>
       <button type="button" className={plain} onClick={()=>downloadTest(result).catch(e=>setError(e.message))}>Download test workbook</button>
     </div>
     <p className="mt-1 text-xs text-slate-600">{result.source} · source {result.sha.slice(0,10)} · no posting</p>
     <div className="my-3 grid gap-2 sm:grid-cols-3">
       <div className="rounded bg-slate-100 p-2">Legacy comparison <b className="block">{dollars(result.legacyCents)}</b></div>
       <div className="rounded bg-emerald-50 p-2">Test transfer total <b className="block">{dollars(result.transferCents)}</b></div>
       <div className="rounded bg-amber-50 p-2">Held groups <b className="block">{result.groups.filter(g=>!g.ready).length}</b></div>
     </div>
     {!!result.prep.length&&<details className="rounded border border-sky-200 bg-sky-50 p-2"><summary className="text-sm font-semibold">Existing Global sauce and marinade prep</summary><ul className="mt-2 list-disc pl-5 text-xs">{result.prep.map((row,i)=><li key={i}>{row.name} · {row.quantity} {row.orderUnit} · {row.delivery}</li>)}</ul></details>}
     {skipped.map(s=><p key={s} className="my-1 text-sm text-amber-900">{s}</p>)}
     {!result.groups.length&&<p className="text-sm">No commissary-supplied lines for this selection.</p>}
     {result.groups.map((g,i)=><details key={i} className="my-2 rounded border border-slate-200 p-2">
       <summary className="cursor-pointer text-sm font-semibold">{g.station} · {groupTitle(g)} · {g.ready?"Verified in test":"Review required"}</summary>
       <p className="mt-2 text-xs text-slate-600">{g.source} ({g.sourcePC}) → {result.cafe} ({g.receivingPC}) · {g.quantity} {g.unit||"portion(s)"} · MRN {g.mrn}</p>
       <p className="text-xs text-slate-600">Known source amounts: {dollars(g.knownForOrder)}{g.targetForOrder!=null?" · finished/ordered-unit benchmark: "+dollars(g.targetForOrder):""}</p>
       {!!g.issues.length&&<ul className="my-2 list-disc pl-5 text-xs text-amber-950">{g.issues.map(x=><li key={x}>{x}</li>)}</ul>}
       {g.rows.map((r,n)=><div key={n} className="my-1 border-t border-slate-100 pt-1 text-xs"><b>{r.name}</b> · G/L {r.gl||"—"} · {r.status}{" · "+dollars(r.transferCents)}{r.amount!=null?" · $"+r.amount.toFixed(4)+" per supplied unit":""}<div className="break-words text-slate-600">{r.path}{r.reference?" · "+r.reference:""}</div></div>)}
     </details>)}
   </section>}
 </main>;
}
