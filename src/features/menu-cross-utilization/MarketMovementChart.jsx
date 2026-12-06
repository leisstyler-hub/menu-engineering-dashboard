import React from 'react';
import {changeLabel} from './MarketExposureTrends.jsx';

export default function MarketMovementChart({categories,months=1,onSelect}){
  const rows=[...categories].filter(row=>row.change!==null).sort((a,b)=>b.change-a.change);
  const limit=Math.max(1,...rows.map(row=>Math.abs(row.change)));
  return <section aria-label="Category market movement chart" className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-5 text-slate-950 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-widest text-sky-700">Market pulse</p><span className="rounded-full border border-slate-200 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-600">BLS / {months} month{months===1?'':'s'}</span></div>
    <h3 className="mt-3 text-xl font-semibold">Category movement</h3><p className="mt-2 text-xs leading-5 text-slate-500">Published index change. Bars share a scale; values are not supplier prices.</p>
    <div className="mt-5 space-y-3">{rows.map(row=><div key={row.id}>
      <div className="mb-1 flex items-baseline justify-between gap-3"><button disabled={!onSelect} onClick={()=>onSelect?.(row.id)} className="max-w-[80%] text-left text-xs leading-5 text-slate-700 enabled:hover:text-sky-700">{row.title}</button><span className={`shrink-0 text-sm font-bold tabular-nums ${row.change>0?'text-amber-700':'text-emerald-700'}`}>{changeLabel(row.change)}</span></div>
      <svg role="img" aria-label={`${row.title}: ${changeLabel(row.change)}, ${row.previousPeriod} to ${row.period}`} viewBox="0 0 400 16" className="h-4 w-full" preserveAspectRatio="none"><rect x="0" y="0" width="400" height="16" rx="3" fill="#f1f5f9"/><line x1="200" x2="200" y1="0" y2="16" stroke="#64748b"/><rect x={row.change<0?200-Math.abs(row.change)/limit*198:200} y="3" width={Math.abs(row.change)/limit*198} height="10" rx="2" fill={row.change>0?'#d97706':'#059669'}/></svg>
      <p className="mt-1 text-[10px] tabular-nums text-slate-500">{row.previousPeriod} to {row.period}</p>
    </div>)}</div>
    {!rows.length&&<p className="py-8 text-sm text-slate-500">Comparable market observations unavailable.</p>}
    <div className="mt-5 flex justify-between border-t border-slate-200 pt-3 text-[10px] uppercase tracking-wider text-slate-500"><span>Decline / lower index</span><span>Rise / higher index</span></div>
  </section>;
}
