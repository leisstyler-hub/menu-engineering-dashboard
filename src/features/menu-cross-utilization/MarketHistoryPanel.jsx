import React,{useState} from 'react';
import {HistoryChart,changeLabel} from './MarketExposureTrends.jsx';
import {marketChange,marketHistoryWindow} from './marketTrendModel.js';

export default function MarketHistoryPanel({categories,onSelect,categoryId}){
  const [id,setId]=useState('WPU0222'),[months,setMonths]=useState(24),[period,setPeriod]=useState('');
  const available=categories.filter(row=>row.observations.length);
  const series=available.find(row=>row.id===(categoryId||id))||available.find(row=>row.id===id)||available[0];
  if(!series)return <section aria-label="Market history over time" className="rounded-xl border border-slate-200 bg-white p-6 text-slate-950"><h3 className="text-xl font-semibold">Market history over time</h3><p className="mt-3 text-sm text-slate-500">Monthly observations unavailable. No history is estimated.</p></section>;
  const rows=marketHistoryWindow(series.observations,months),latest=rows.at(-1),selected=rows.find(row=>row.period===period)||latest;
  const change=marketChange(series.observations,1);
  return <section aria-label="Market history over time" className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 text-slate-950 sm:p-6">
    <p className="text-xs font-bold uppercase tracking-widest text-sky-700">Market history / Monthly observations</p><h3 className="mt-3 text-xl font-semibold">How the market is changing</h3>
    <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto]"><label className="min-w-0 text-xs font-semibold text-slate-500">Category<select aria-label="History category" value={series.id} onChange={e=>{setId(e.target.value);setPeriod('');onSelect?.(e.target.value);}} className="mt-2 block w-full min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm text-slate-950">{available.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select></label><label className="text-xs font-semibold text-slate-500">Time range<select aria-label="History window" value={months} onChange={e=>{setMonths(Number(e.target.value));setPeriod('');}} className="mt-2 block w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-sm text-slate-950"><option value={12}>12 months</option><option value={24}>24 months</option><option value={36}>36 months</option></select></label></div>
    <div className="mt-5 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs text-slate-500">Latest published index / {latest.period}</p><p className="mt-1 text-3xl font-semibold tabular-nums">{latest.value.toFixed(1)} <span className="text-xs font-normal text-slate-500">index points</span></p></div><div className="text-right"><p className={`text-xl font-bold ${change.change>0?'text-amber-700':'text-emerald-700'}`}>{changeLabel(change.change)}</p><p className="mt-1 text-[10px] text-slate-500">{change.previousPeriod} to {change.period}</p></div></div>
    <HistoryChart series={series} months={months} selectedPeriod={selected.period}/>
    <label className="mt-4 block text-xs text-slate-500">Inspect a monthly observation<input aria-label="Inspect monthly observation" type="range" min="0" max={rows.length-1} value={rows.indexOf(selected)} onChange={e=>setPeriod(rows[Number(e.target.value)].period)} className="mt-2 block w-full accent-sky-600"/></label>
    <p data-testid="selected-observation" aria-live="polite" className="mt-2 text-sm font-semibold text-sky-800">{selected.period} / {selected.value.toFixed(1)} index points{selected.preliminary?' / Preliminary':''}</p>
    <p className="mt-4 text-xs leading-5 text-slate-500">{rows.length} published observations in the selected window. Gaps stay empty. BLS indexes use a series-specific base; they are not supplier prices or dollar costs.</p>
  </section>;
}
