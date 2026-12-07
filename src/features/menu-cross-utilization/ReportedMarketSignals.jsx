import ReportFeedTable from './ReportFeedTable.jsx';
import React,{useState} from 'react';
import IntelligenceDialog from './IntelligenceDialog.jsx';
import {REPORTED_MARKET_SIGNALS,reportsForIngredient,isCurrentReport} from './reportedMarketSignals.js';
const directionStyle={Up:'bg-red-50 text-red-800',Down:'bg-emerald-50 text-emerald-800',Steady:'bg-slate-100 text-slate-700'};
const arrows={Up:'\u2191',Down:'\u2193',Steady:'\u2192'};
function Report({row}){
  return <article aria-label={row.title} className="min-w-0 rounded-xl border bg-white p-4"><h3 className="font-bold">{row.title}</h3><p className={`mt-2 inline-flex rounded-full px-3 py-1 text-sm font-bold ${directionStyle[row.direction]}`}>{arrows[row.direction]} {row.direction} / Reported</p><p className="mt-3 text-sm leading-6">{row.summary}</p><p className="mt-3 text-xs leading-5 text-slate-600">{!isCurrentReport(row)&&'Archived / '}{row.geography} / {row.basis}<br/>Published {row.publishedAt} / Observation: {row.period}<br/>Manually collected {row.collectedAt}</p><a href={row.url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm font-bold text-sky-800 underline">{row.source}</a></article>;
}
function ReportingDialog({commodity,onClose}){
  return <IntelligenceDialog title={`${commodity} reporting`} closeLabel="Close reporting" onClose={onClose}><p className="mb-4 text-sm text-slate-600">Direction applies to each named market and form. These reports are not our purchase prices, forecasts or evidence of a nationwide movement. Ingredient relevance is a name-based suggestion, not a verified supplier match.</p><div className="grid gap-4 lg:grid-cols-2">{REPORTED_MARKET_SIGNALS.filter(row=>row.commodity===commodity&&isCurrentReport(row)).map(row=><Report key={row.id} row={row}/>)}</div></IntelligenceDialog>;
}
export function IngredientReportSignal({label,hideEmpty=false}){
  const [open,setOpen]=useState(false),reports=reportsForIngredient(label).filter(row=>isCurrentReport(row));
  if(!reports.length)return hideEmpty?null:<span className="text-xs text-slate-500">No collected report</span>;
  const commodity=reports[0].commodity;
  return <><button aria-haspopup="dialog" onClick={()=>setOpen(true)} className="space-y-2 text-left text-xs underline"><span className="block font-bold">Read {commodity.toLowerCase()} reporting</span>{reports.map(row=><span key={row.id} className={`block rounded p-2 ${directionStyle[row.direction]}`}>{arrows[row.direction]} {row.direction} / {row.title}</span>)}</button>{open&&<ReportingDialog commodity={commodity} onClose={()=>setOpen(false)}/>}</>;
}
export default function ReportedMarketSignals({labels}){return <ReportFeedTable labels={labels}/>;}
