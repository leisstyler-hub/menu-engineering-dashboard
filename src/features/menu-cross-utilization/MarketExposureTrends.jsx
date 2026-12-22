import React,{useEffect,useId,useRef,useState} from 'react';
import {ingredientBenchmark,marketChange,sourceState,marketHistoryWindow} from './marketTrendModel.js';

export const changeLabel=value=>value===null?'Unknown':`${value>0?'+':''}${value.toFixed(1)}%`;
export function HistoryChart({series,months=24,selectedPeriod}){
  const [showHelp,setShowHelp]=useState(false);
  const helpId=useId();
  useEffect(()=>{
    if(!showHelp)return;
    const dismiss=event=>{if(event.key==='Escape'){setShowHelp(false);event.stopPropagation();}};
    document.addEventListener('keydown',dismiss,true);
    return ()=>document.removeEventListener('keydown',dismiss,true);
  },[showHelp]);
  const rows=marketHistoryWindow(series.observations,months);if(!rows.length)return null;
  const values=rows.map(row=>row.value);
  const min=Math.min(...values),max=Math.max(...values),spread=max-min||1;
  const index=period=>Number(period.slice(0,4))*12+Number(period.slice(5))-1;
  const first=index(rows[0].period),span=Math.max(1,index(rows.at(-1).period)-first);
  const groups=[];let previous=null;
  const x=row=>20+(index(row.period)-first)/span*720,y=row=>210-(row.value-min)/spread*180;
  for(const row of rows){if(previous===null||index(row.period)-previous!==1)groups.push([]);groups.at(-1).push(`${x(row)},${y(row)}`);previous=index(row.period);}
  return <div className="mt-4 min-w-0 rounded-lg bg-slate-50 p-3 text-slate-500">
    <div className="relative mb-3" onMouseEnter={()=>setShowHelp(true)} onMouseLeave={event=>{if(!event.currentTarget.contains(document.activeElement))setShowHelp(false);}}>
      <button type="button" aria-expanded={showHelp} aria-describedby={showHelp?helpId:undefined} onFocus={()=>setShowHelp(true)} onBlur={()=>setShowHelp(false)} onClick={()=>setShowHelp(true)} className="min-h-11 rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-bold text-sky-800">What does index mean?</button>
      {showHelp&&<div id={helpId} role="tooltip" className="absolute left-0 top-[calc(100%-1px)] z-10 w-full max-w-md rounded-xl border border-sky-200 bg-white p-4 text-xs leading-5 text-slate-700 shadow-lg"><p>An index tracks price movement relative to a base period set to 100. A move from 100 to 110 means a 10% rise; 110 to 121 is also a 10% rise.</p><p className="mt-2">Each series has its own base period. An index of 150 is not a dollar price, and levels across categories are not directly comparable. This graph shows a BLS producer-price benchmark, not your supplier quote or menu cost.</p><p className="mt-2">Hover a dot for its month and value. Where available, use the monthly slider to inspect observations. Press Escape or move focus away to close.</p></div>}
    </div>
    <p className="text-xs">Index range {min.toFixed(1)} - {max.toFixed(1)} (not dollars)</p>
    <div className="mt-3 flex gap-2"><div aria-hidden="true" className="flex w-10 shrink-0 flex-col justify-between py-5 text-[10px] tabular-nums"><span>{max.toFixed(1)}</span><span>{((min+max)/2).toFixed(1)}</span><span>{min.toFixed(1)}</span></div>
    <svg role="img" aria-label={`${series.title} historical index chart`} viewBox="0 0 760 240" preserveAspectRatio="none" className="h-52 min-w-0 flex-1 sm:h-64">
      {[30,120,210].map(y=><line key={y} x1="20" x2="740" y1={y} y2={y} stroke={'#cbd5e1'} strokeDasharray="4 4"/>)}
      {groups.map((points,i)=><polyline key={i} points={points.join(' ')} fill="none" stroke={'#0284c7'} strokeWidth="3" vectorEffect="non-scaling-stroke"/>)}
      {rows.map(row=><g key={row.period}>{row.period===selectedPeriod&&<line x1={x(row)} x2={x(row)} y1="15" y2="225" stroke="#d97706" strokeDasharray="4 4"/>}<circle cx={x(row)} cy={y(row)} r={row.period===selectedPeriod?6:3} fill={row.period===selectedPeriod?'#d97706':'#0284c7'}><title>{row.period}: {row.value}{row.preliminary?' (preliminary)':''}</title></circle></g>)}
    </svg></div><div className="ml-12 flex justify-between text-[10px] tabular-nums"><span>{rows[0].period}</span><span>{rows.at(-1).period}</span></div>
  </div>;
}

export default function MarketExposureTrends({market,recipeData,categoryId,pair,onBackToPair}){
  const [id,setId]=useState(categoryId||'WPU0222');const [months,setMonths]=useState(1);const [menu,setMenu]=useState('all');
  const [historyMonths,setHistoryMonths]=useState(24),[period,setPeriod]=useState('');const heading=useRef(null);
  useEffect(()=>{heading.current?.focus();},[market.loading]);
  if(market.loading)return <div role="status" className="rounded-lg border bg-white p-5">Loading published market snapshot...</div>;
  if(market.error||!market.data)return <div role="status" className="rounded-lg border border-amber-200 bg-white p-5">{market.error||'Market sources are unavailable. No market change can be determined.'}</div>;
  const snapshot=market.data;
  const selected=snapshot.series.find(series=>series.id===id)||snapshot.series[0];
  const change=marketChange(selected.observations,months);
  const latest=selected.observations.at(-1);
  const history=marketHistoryWindow(selected.observations,historyMonths),observation=history.find(row=>row.period===period)||history.at(-1);
  const menus=(recipeData?.menus||[]).filter(row=>row.hasIngredientData&&(!pair||[pair.a,pair.b].includes(row.name)));
  const keys=new Set(menus.filter(row=>menu==='all'||row.name===menu).flatMap(row=>row.matchKeys));
  const counts=new Map();
  for(const key of keys){const candidate=ingredientBenchmark(recipeData?.ingredientLabels?.[key]);if(candidate)counts.set(candidate.id,(counts.get(candidate.id)||0)+1);}
  return <section className="min-w-0 space-y-4 rounded-lg border border-sky-200 bg-white p-5 shadow-sm">
    <div><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Menu Intelligence / Observed market context</p><h2 ref={heading} tabIndex={-1} className="mt-2 text-2xl font-black">Market Trends</h2><p className="mt-2 text-sm text-slate-600">Monthly producer-price indexes, not supplier prices.</p><p className="mt-1 text-xs text-slate-500">Source snapshot collected {snapshot.retrievedAt}. Refreshed centrally, not on each browser visit.</p><p className="mt-2 text-xs text-slate-500">Last successful check: {market.refresh?.lastSuccessfulAt||'Not recorded'}.</p><details className="mt-2 rounded-lg bg-slate-100 p-3 text-xs"><summary className="cursor-pointer font-bold">Update details</summary><p className="mt-2">Daily check: {market.refresh?.status||'not-activated'} / Last attempt: {market.refresh?.lastAttemptAt||'Not recorded'} / Last successful check: {market.refresh?.lastSuccessfulAt||'Not activated'}. Schedule: 14:00 UTC once per day. A failed check retains the last validated snapshot.</p></details></div>
    {pair&&<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3"><p className="text-sm font-semibold">Context: {pair.a} / {pair.b}</p><button type="button" onClick={onBackToPair} className="min-h-11 rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-bold text-emerald-900">Back to {pair.a} / {pair.b} comparison</button></div>}
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="min-w-0 text-sm font-bold">Trend category<select aria-label="Trend category" value={selected.id} onChange={e=>{setId(e.target.value);setPeriod('');}} className="mt-1 w-full min-w-0 rounded-lg border p-2">{snapshot.series.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      <label className="text-sm font-bold">Comparison period<select aria-label="Comparison period" value={months} onChange={e=>setMonths(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-2"><option value={1}>1 month</option><option value={3}>3 months</option><option value={12}>12 months</option></select></label>
      <label className="min-w-0 text-sm font-bold">Candidate ingredient scope<select aria-label="Candidate ingredient scope" value={menu} onChange={e=>setMenu(e.target.value)} disabled={!menus.length} className="mt-1 w-full min-w-0 rounded-lg border p-2"><option value="all">{menus.length?(pair?'Both compared menus':'All verified recipe menus'):'Recipe menus unavailable'}</option>{menus.map(row=><option key={row.name}>{row.name}</option>)}</select></label>
    </div>
    <div className="rounded-lg border bg-slate-50 p-4"><h3 className="text-lg font-black">{selected.title}</h3><div className="mt-2 flex flex-wrap items-center gap-3"><strong className="text-3xl">{changeLabel(change.change)}</strong><span className="text-sm text-slate-600">{change.previousPeriod} to {change.period} / {sourceState(snapshot.retrievedAt,latest.period)}{latest.preliminary?' / Preliminary, subject to revision':''}</span></div><div className="mt-4"><label className="text-xs font-bold text-slate-600">History window<select aria-label="History window" value={historyMonths} onChange={e=>{setHistoryMonths(Number(e.target.value));setPeriod('');}} className="ml-2 rounded-lg border bg-white p-2"><option value={12}>12 months</option><option value={24}>24 months</option><option value={36}>36 months</option></select></label></div><HistoryChart series={selected} months={historyMonths} selectedPeriod={observation?.period}/>{observation&&<><label className="mt-3 block text-xs text-slate-600">Inspect a monthly observation<input aria-label="Inspect monthly observation" type="range" min="0" max={history.length-1} value={history.indexOf(observation)} onChange={e=>setPeriod(history[Number(e.target.value)].period)} className="mt-2 block w-full accent-sky-600"/></label><p data-testid="selected-observation" aria-live="polite" className="mt-2 text-sm font-semibold text-sky-800">{observation.period} / {observation.value.toFixed(1)} index points{observation.preliminary?' / Preliminary':''}</p></>}<p className="mt-2 text-xs text-slate-600">{selected.unit}. Non-seasonally adjusted. This category is broad market context, not a verified ingredient-price mapping.</p>
    <details className="mt-3"><summary className="cursor-pointer text-sm font-bold">View observed index values and revisions</summary><div className="max-h-64 overflow-auto"><table className="mt-2 w-full text-left text-xs"><thead><tr><th>Month</th><th>Index</th><th>Revision status</th></tr></thead><tbody>{[...selected.observations].reverse().map(row=><tr key={row.period}><td className="py-1">{row.period}</td><td>{row.value}</td><td>{row.preliminary?'Preliminary':'Published; may be revised'}</td></tr>)}</tbody></table></div></details></div>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Category benchmark</th><th className="p-2">{months}-month change</th><th className="p-2">Candidate ingredient names</th></tr></thead><tbody>{snapshot.series.map(series=><tr key={series.id} className="border-t"><td className="p-2"><button className="font-semibold text-sky-800 underline" onClick={()=>setId(series.id)}>{series.title}</button></td><td className="p-2">{changeLabel(marketChange(series.observations,months).change)}</td><td className="p-2">{menus.length?(counts.get(series.id)||0):'Unknown'}</td></tr>)}</tbody></table></div>
    <p className="text-xs text-slate-600">Candidate counts use unreviewed food-family hints, not measured financial exposure. Pantry exclusions and unmapped names prevent a total-exposure claim.</p>
    <section className="rounded-lg border border-amber-200 bg-amber-50 p-4"><h3 className="text-lg font-black">Published ERS outlook</h3><p className="mt-1 text-sm">Annual percentage change, not a next-month prediction or a forecast of our supplier prices. ERS uses BLS inputs; it is not an independent second price observation.</p><div className="mt-3 max-h-80 overflow-auto"><table className="w-full text-left text-xs"><thead><tr><th className="p-2">Category / release</th><th className="p-2">Year</th><th className="p-2">Source midpoint</th><th className="p-2">Source interval</th></tr></thead><tbody>{snapshot.outlook.map(row=><tr key={`${row.category}:${row.year}`} className="border-t border-amber-200"><td className="p-2">{row.category}<span className="block text-slate-500">Published {row.publishedAt}</span></td><td className="p-2">{row.year}</td><td className="p-2">{changeLabel(row.midpoint)}</td><td className="p-2">{row.low===null||row.high===null?'Not provided':`${changeLabel(row.low)} to ${changeLabel(row.high)}`}</td></tr>)}</tbody></table></div></section>
    <details className="rounded-lg border p-3"><summary className="cursor-pointer font-bold">Sources, attribution and unavailable coverage</summary>{snapshot.sources.map(source=><div key={source.id} className="mt-3 break-words text-xs"><a href={source.url} target="_blank" rel="noreferrer" className="font-bold text-sky-800 underline">{source.id==='bls'?'U.S. Bureau of Labor Statistics':'USDA Economic Research Service'}</a><p>{source.rights}</p><p className="break-all">Source checksum {source.sha256}</p></div>)}{snapshot.excludedSources.map(row=><p key={row.id} className="mt-3 text-xs text-slate-600">{row.id}: {row.reason}</p>)}<p className="mt-3 text-xs">No Sysco prices or ingredient-level financial model are connected. Price, recipe and operational records are unchanged.</p></details>
  </section>;
}
