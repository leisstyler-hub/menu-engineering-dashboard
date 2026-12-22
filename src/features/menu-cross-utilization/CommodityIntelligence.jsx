import {groupIngredientRows,commonGroupBenchmark} from './ingredientCommonNames.js';
import IngredientMovementIndicator from './IngredientMovementIndicator.jsx';
import {IngredientReportSignal} from './ReportedMarketSignals.jsx';
import React,{useMemo,useState} from 'react';
import {compareIngredientPresence} from './commodityIntelligenceModel.js';
import {ingredientBenchmark,marketChange} from './marketTrendModel.js';
import {changeLabel} from './MarketExposureTrends.jsx';

export default function CommodityIntelligence({data,market,pair=null,onViewTrend}) {
  const names=data.menus.filter(menu=>menu.hasIngredientData).map(menu=>menu.name).sort();
  const [a,setA]=useState(names[0]||'');const [b,setB]=useState(names[1]||'');
  const [search,setSearch]=useState('');const [filter,setFilter]=useState('shared');const [months,setMonths]=useState(1);
  const selectedA=pair?.a||a,selectedB=pair?.b||b;
  const comparison=useMemo(()=>compareIngredientPresence(data,selectedA,selectedB),[data,selectedA,selectedB]);
  const grouped=groupIngredientRows(comparison.rows||[]);
  const rows=grouped.filter(row=>[row.label,...row.variants.map(v=>v.label)].join(' ').toLowerCase().includes(search.trim().toLowerCase())&&(filter==='all'||(filter==='shared'?row.menus.length===2:row.menus.length===1)));
  if(comparison.status==='unsupported')return <section className="rounded-lg border bg-white p-5">Choose Recipe ingredient records to use ingredient intelligence.</section>;
  return <section data-testid="ingredient-evidence" className="min-w-0 space-y-4 rounded-lg border border-sky-200 bg-white p-5 shadow-sm">
    <div><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Commodity Intelligence / Ingredient evidence</p><h2 className="mt-2 text-2xl font-black">{pair?'What is driving this comparison?':'Ingredient intelligence'}</h2><p className="mt-2 text-sm text-slate-600">{pair?`${selectedA} / ${selectedB}. `:''}Explore shared ingredients and differences, with available category context.</p></div>
    {!pair&&<div className="grid gap-3 sm:grid-cols-2">{[[a,setA,'Menu A'],[b,setB,'Menu B']].map(([value,setValue,label])=><label key={label} className="min-w-0 text-sm font-bold">{label}<select aria-label={label} value={value} onChange={event=>setValue(event.target.value)} className="mt-1 block w-full min-w-0 rounded-lg border p-2">{names.map(name=><option key={name}>{name}</option>)}</select></label>)}</div>}
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5">
      {market?.loading?'Loading published market snapshot...':market?.error||!market?.data?'Market sources are unavailable. Ingredient-level market change and dollar impact remain unknown.':`BLS / Snapshot ${market.data.retrievedAt.slice(0,10)}. Unreviewed category suggestions, not supplier prices or measured ingredient-price changes.`}
    </div>
    {comparison.status!=='available'?<p>Select two different menus with verified ingredient presence.</p>:<>
      <p className="text-xs leading-5 text-slate-600">{comparison.coverageNote}</p><details className="text-xs leading-5 text-slate-500"><summary className="cursor-pointer font-semibold">Comparison source details</summary><p className="mt-2 break-all">Recipe presence release: {data.releaseVersion}</p><p>Common names combine simple fresh preparation variants in this drill-down only. Original names and menu membership remain available below. Pairwise overlap scores still use exact source names.</p></details>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block min-w-0 text-sm font-bold">Find an ingredient<input aria-label="Find an ingredient" value={search} onChange={event=>setSearch(event.target.value)} className="mt-1 block w-full rounded-lg border p-2"/></label>
        <label className="block min-w-0 text-sm font-bold">Ingredient coverage<select aria-label="Ingredient coverage" value={filter} onChange={e=>setFilter(e.target.value)} className="mt-1 w-full rounded-lg border p-2"><option value="shared">Shared ingredients</option><option value="unique">Unique to either menu</option><option value="all">All ingredients</option></select></label>
        <label className="block min-w-0 text-sm font-bold">Category comparison<select aria-label="Category comparison" value={months} onChange={e=>setMonths(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-2"><option value={1}>1 month</option><option value={3}>3 months</option><option value={12}>12 months</option></select></label>
      </div>
      <p className="text-sm font-bold">Showing {rows.length} common-name groups / {comparison.rows.length} source names in this pair's union / Financial exposure unknown</p>
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Ingredient</th><th className="p-2">Presence</th><th className="p-2">Suggested category context</th><th className="p-2">Category movement</th></tr></thead><tbody>{rows.map(row=>{
        const hint=commonGroupBenchmark(row,v=>ingredientBenchmark(v.label));const series=market?.data?.series.find(value=>value.id===hint?.id);
        const change=series?marketChange(series.observations,months):{change:null};
        return <tr key={row.key} className="border-t align-top"><td className="p-2 font-semibold"><IngredientMovementIndicator benchmark={hint} market={market} months={months}/>{row.label}<details className="mt-2 text-xs font-normal"><summary className="cursor-pointer">Source names ({row.variants.length})</summary>{row.variants.map(v=><p key={v.key} className="mt-1">{v.label} / {v.menus.join(' / ')}</p>)}</details><IngredientReportSignal label={row.label} hideEmpty/></td><td className="p-2">{row.menus.length===2?'Both menus':row.menus[0]}</td><td className="p-2">{hint?.title||'Unmapped'}{hint&&<span className="mt-1 block text-xs text-slate-500">{hint.family} / Candidate only</span>}</td><td className="p-2 font-bold">{changeLabel(change.change)}{change.period&&<span className="mt-1 block text-xs font-normal text-slate-500">{change.previousPeriod} to {change.period}{series.observations.at(-1).preliminary?' / Preliminary':''}</span>}{series&&onViewTrend&&<button type="button" aria-label={`View ${series.title} market history`} onClick={()=>onViewTrend(series.id,{a:selectedA,b:selectedB})} className="mt-2 block min-h-11 text-left text-xs font-bold text-sky-800 underline">View history / BLS</button>}</td></tr>;
      })}</tbody></table></div>
      {!rows.length&&<p>No ingredients match this selection.</p>}
    </>}
  </section>;
}
