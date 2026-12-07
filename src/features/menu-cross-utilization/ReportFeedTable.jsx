import React,{useEffect,useState} from 'react';
import {validateReportRelease} from './reportFeedValidation.js';
import {currentReportRows,reportMatchesLabel} from './reportFeedModel.js';
const arrows={Up:'\u2191',Down:'\u2193',Steady:'\u2192',Context:'\u2022'};
export default function ReportFeedTable({labels}){
 const [feed,setFeed]=useState({status:'loading',releases:[]}),[query,setQuery]=useState(''),[history,setHistory]=useState(false),[limit,setLimit]=useState(30),[clock,setClock]=useState(()=>new Date().toISOString());
 useEffect(()=>{
  const abort=new AbortController();
  const read=()=>fetch('/api/market-reports',{signal:abort.signal}).then(async response=>{
   if(!response.ok)throw Error();const data=await response.json();
   if(!Array.isArray(data.releases)||data.releases.length>12)throw Error();
   data.releases=data.releases.map(validateReportRelease);setFeed(data);
  }).catch(()=>{if(!abort.signal.aborted)setFeed(previous=>({...previous,status:'unavailable'}));});
  read();const id=setInterval(read,15*60*1000);
  return()=>{abort.abort();clearInterval(id);};
 },[]);
 useEffect(()=>{const id=setInterval(()=>setClock(new Date().toISOString()),60000);return()=>clearInterval(id);},[]);
 const rows=(history?feed.releases.flatMap(r=>r.rows):currentReportRows(feed.releases,clock)).filter(row=>(!labels||labels.some(label=>reportMatchesLabel(row,label)))&&`${row.commodity} ${row.geography} ${row.summary}`.toLowerCase().includes(query.toLowerCase()));
 return <section aria-label="Reported market signals" className="min-w-0 space-y-4 rounded-xl border bg-white p-4 sm:p-5">
  <h2 className="text-xl font-bold">Reported market signals</h2>
  <p className="text-sm text-slate-600">Official shipping-point reporting, separated by commodity and region. Arrows describe explicit price commentary for the named market; Context preserves mixed or qualified statements. These are not your supplier prices.</p>
  <p role="status" className="text-sm">{feed.status==='not-activated'?'Automatic updates are not active. Showing a dated report snapshot collected for this release.':feed.status==='loading'?'Loading collected reports...':feed.status==='unavailable'?'Report storage is unavailable. Retained entries still expire by publication date.':feed.status==='failed'?'Last collection failed. Showing retained reports within their publication window.':`Collection status: ${feed.status}.`} {feed.lastSuccessfulAt&&`Last successful check: ${feed.lastSuccessfulAt}.`}</p>
  <p className="text-xs text-slate-500">{feed.releases.length>0&&`${feed.releases[0].skipped} incomplete or unidentified blocks excluded from the latest collection. `}The current table keeps the latest regional entry and removes weekly reports 14 days after publication, even if collection fails. Archived releases are retained; up to the latest 12 collected releases are available here. Source links open the publisher's latest PDF; the dated text below is the collected record.</p>
  <div className="flex flex-wrap items-center gap-4"><label className="text-sm">Find commodity or region <input aria-label="Find report" value={query} onChange={e=>{setQuery(e.target.value);setLimit(30);}} className="rounded border p-2"/></label><label className="text-sm"><input type="checkbox" checked={history} onChange={e=>{setHistory(e.target.checked);setLimit(30);}}/> Include archived reports</label><span className="text-sm">{rows.length} report entries</span></div>
  <div className="max-w-full overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Signal','Commodity / region','Published','Report evidence'].map(name=><th key={name} className="border-b p-2">{name}</th>)}</tr></thead><tbody>{rows.slice(0,limit).map(row=><tr key={`${row.contentHash}-${row.id}`}><td className="border-b p-2 align-top whitespace-nowrap">{arrows[row.direction]} {row.direction}</td><td className="border-b p-2 align-top"><strong>{row.commodity}</strong><p className="min-w-40 text-xs">{row.geography}</p></td><td className="border-b p-2 align-top whitespace-nowrap">{row.publishedAt}{Date.parse(row.expiresAt)<=Date.parse(clock)&&<span className="block">Archived</span>}</td><td className="border-b p-2 align-top"><details><summary className="cursor-pointer font-bold">Read market context</summary><p className="min-w-48 py-2 leading-6">{row.summary}</p><p className="text-xs">{row.period} / Collected {row.collectedAt}</p><a className="underline" href={row.url} target="_blank" rel="noreferrer">{row.source}, page {row.page}</a></details></td></tr>)}</tbody></table></div>
  {!rows.length&&<p>No current reports match this view.</p>}{rows.length>limit&&<button className="rounded border px-4 py-2" onClick={()=>setLimit(limit+30)}>Show more reports</button>}
 </section>;
}
