import React,{useState} from 'react';
import {ingredientBenchmark,marketChange,sourceState} from './marketTrendModel.js';

export const changeLabel=value=>value===null?'Unknown':`${value>0?'+':''}${value.toFixed(1)}%`;
export function HistoryChart({series}){
  const rows=series.observations.slice(-24);const values=rows.map(row=>row.value);
  const min=Math.min(...values),max=Math.max(...values),spread=max-min||1;
  const index=period=>Number(period.slice(0,4))*12+Number(period.slice(5))-1;
  const first=index(rows[0].period),span=Math.max(1,index(rows.at(-1).period)-first);
  const groups=[];let previous=null;
  for(const row of rows){if(previous===null||index(row.period)-previous!==1)groups.push([]);groups.at(-1).push(`${30+(index(row.period)-first)/span*700},${145-(row.value-min)/spread*110}`);previous=index(row.period);}
  return <svg role="img" aria-label={`${series.title} historical index chart`} viewBox="0 0 760 190" className="mt-4 w-full rounded-lg bg-slate-50">
    <line x1="30" x2="730" y1="145" y2="145" stroke="#cbd5e1"/>
    {groups.map((points,i)=><polyline key={i} points={points.join(' ')} fill="none" stroke="#0284c7" strokeWidth="3"/>)}
    {rows.map(row=><circle key={row.period} cx={30+(index(row.period)-first)/span*700} cy={145-(row.value-min)/spread*110} r="3" fill="#0284c7"><title>{row.period}: {row.value}{row.preliminary?' (preliminary)':''}</title></circle>)}
    <text x="30" y="177" fontSize="12" fill="#64748b">{rows[0].period}</text><text x="730" y="177" textAnchor="end" fontSize="12" fill="#64748b">{rows.at(-1).period}</text>
    <text x="30" y="20" fontSize="12" fill="#64748b">Index range {min.toFixed(1)} - {max.toFixed(1)} (not dollars)</text>
  </svg>;
}

export default function MarketExposureTrends({market,recipeData}){
  const [id,setId]=useState('WPU0222');const [months,setMonths]=useState(1);const [menu,setMenu]=useState('all');
  if(market.loading)return <div role="status" className="rounded-lg border bg-white p-5">Loading published market snapshot...</div>;
  if(market.error||!market.data)return <div role="status" className="rounded-lg border border-amber-200 bg-white p-5">{market.error||'Market sources are unavailable. No market change can be determined.'}</div>;
  const snapshot=market.data;
  const selected=snapshot.series.find(series=>series.id===id)||snapshot.series[0];
  const change=marketChange(selected.observations,months);
  const latest=selected.observations.at(-1);
  const menus=(recipeData?.menus||[]).filter(row=>row.hasIngredientData);
  const keys=new Set(menus.filter(row=>menu==='all'||row.name===menu).flatMap(row=>row.matchKeys));
  const counts=new Map();
  for(const key of keys){const candidate=ingredientBenchmark(recipeData?.ingredientLabels?.[key]);if(candidate)counts.set(candidate.id,(counts.get(candidate.id)||0)+1);}
  return <section className="min-w-0 space-y-4 rounded-lg border border-sky-200 bg-white p-5 shadow-sm">
    <div><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Menu Intelligence / Observed market context</p><h2 className="mt-2 text-2xl font-black">Market Exposure Trends</h2><p className="mt-2 text-sm text-slate-600">Monthly producer-price indexes, not supplier prices.</p><p className="mt-1 text-xs text-slate-500">Source snapshot collected {snapshot.retrievedAt}. Refreshed centrally, not on each browser visit.</p><p className="mt-2 rounded-lg bg-slate-100 p-3 text-xs">Daily check: {market.refresh?.status||'not-activated'} / Last attempt: {market.refresh?.lastAttemptAt||'Not recorded'} / Last successful check: {market.refresh?.lastSuccessfulAt||'Not activated'}. Schedule: 14:00 UTC once per day. A failed check retains the last validated snapshot.</p></div>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="min-w-0 text-sm font-bold">Trend category<select aria-label="Trend category" value={selected.id} onChange={e=>setId(e.target.value)} className="mt-1 w-full min-w-0 rounded-lg border p-2">{snapshot.series.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      <label className="text-sm font-bold">Comparison period<select aria-label="Comparison period" value={months} onChange={e=>setMonths(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-2"><option value={1}>1 month</option><option value={3}>3 months</option><option value={12}>12 months</option></select></label>
      <label className="min-w-0 text-sm font-bold">Candidate ingredient scope<select aria-label="Candidate ingredient scope" value={menu} onChange={e=>setMenu(e.target.value)} disabled={!menus.length} className="mt-1 w-full min-w-0 rounded-lg border p-2"><option value="all">{menus.length?'All verified recipe menus':'Recipe menus unavailable'}</option>{menus.map(row=><option key={row.name}>{row.name}</option>)}</select></label>
    </div>
    <div className="rounded-lg border bg-slate-50 p-4"><h3 className="text-lg font-black">{selected.title}</h3><div className="mt-2 flex flex-wrap items-center gap-3"><strong className="text-3xl">{changeLabel(change.change)}</strong><span className="text-sm text-slate-600">{change.previousPeriod} to {change.period} / {sourceState(snapshot.retrievedAt,latest.period)}{latest.preliminary?' / Preliminary, subject to revision':''}</span></div><HistoryChart series={selected}/><p className="mt-2 text-xs text-slate-600">{selected.unit}. Non-seasonally adjusted. This category is broad market context, not a verified ingredient-price mapping.</p>
    <details className="mt-3"><summary className="cursor-pointer text-sm font-bold">View observed index values and revisions</summary><div className="max-h-64 overflow-auto"><table className="mt-2 w-full text-left text-xs"><thead><tr><th>Month</th><th>Index</th><th>Revision status</th></tr></thead><tbody>{[...selected.observations].reverse().map(row=><tr key={row.period}><td className="py-1">{row.period}</td><td>{row.value}</td><td>{row.preliminary?'Preliminary':'Published; may be revised'}</td></tr>)}</tbody></table></div></details></div>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Category benchmark</th><th className="p-2">{months}-month change</th><th className="p-2">Candidate ingredient names</th></tr></thead><tbody>{snapshot.series.map(series=><tr key={series.id} className="border-t"><td className="p-2"><button className="font-semibold text-sky-800 underline" onClick={()=>setId(series.id)}>{series.title}</button></td><td className="p-2">{changeLabel(marketChange(series.observations,months).change)}</td><td className="p-2">{menus.length?(counts.get(series.id)||0):'Unknown'}</td></tr>)}</tbody></table></div>
    <p className="text-xs text-slate-600">Candidate counts use unreviewed food-family hints, not measured financial exposure. Pantry exclusions and unmapped names prevent a total-exposure claim.</p>
    <section className="rounded-lg border border-amber-200 bg-amber-50 p-4"><h3 className="text-lg font-black">Published ERS outlook</h3><p className="mt-1 text-sm">Annual percentage change, not a next-month prediction or a forecast of our supplier prices. ERS uses BLS inputs; it is not an independent second price observation.</p><div className="mt-3 max-h-80 overflow-auto"><table className="w-full text-left text-xs"><thead><tr><th className="p-2">Category / release</th><th className="p-2">Year</th><th className="p-2">Source midpoint</th><th className="p-2">Source interval</th></tr></thead><tbody>{snapshot.outlook.map(row=><tr key={`${row.category}:${row.year}`} className="border-t border-amber-200"><td className="p-2">{row.category}<span className="block text-slate-500">Published {row.publishedAt}</span></td><td className="p-2">{row.year}</td><td className="p-2">{changeLabel(row.midpoint)}</td><td className="p-2">{row.low===null||row.high===null?'Not provided':`${changeLabel(row.low)} to ${changeLabel(row.high)}`}</td></tr>)}</tbody></table></div></section>
    <details className="rounded-lg border p-3"><summary className="cursor-pointer font-bold">Sources, attribution and unavailable coverage</summary>{snapshot.sources.map(source=><div key={source.id} className="mt-3 break-words text-xs"><a href={source.url} target="_blank" rel="noreferrer" className="font-bold text-sky-800 underline">{source.id==='bls'?'U.S. Bureau of Labor Statistics':'USDA Economic Research Service'}</a><p>{source.rights}</p><p className="break-all">Source checksum {source.sha256}</p></div>)}{snapshot.excludedSources.map(row=><p key={row.id} className="mt-3 text-xs text-slate-600">{row.id}: {row.reason}</p>)}<p className="mt-3 text-xs">No Sysco prices or ingredient-level financial model are connected. Price, recipe and operational records are unchanged.</p></details>
  </section>;
}
