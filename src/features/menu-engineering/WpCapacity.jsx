import React,{useEffect,useRef,useState} from 'react';
import {spreadProgress,planningProfileFor as profileFor} from './wpSmartModel.js';
import {planogramLayout} from './wpPlanningModel.js';
const fields=[['hot','Hot','Hot full-pan spaces'],['cold','Cold','Cold full-pan spaces'],['ambient','Ambient','Ambient display positions']];
export default function WpCapacity({entries,catalog,capacity,onChange,children}){
 const marker=useRef(null),[docked,setDocked]=useState(false),[height,setHeight]=useState(0);
 useEffect(()=>{const update=()=>{const rect=marker.current?.getBoundingClientRect();if(!rect)return;const shouldDock=rect.bottom<0;if(!shouldDock)setHeight(rect.height);setDocked(shouldDock);};update();window.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);return ()=>{window.removeEventListener('scroll',update);window.removeEventListener('resize',update);};},[]);
 const progress=spreadProgress(entries,catalog,capacity);
 const replacements=new Set(entries.filter(e=>e.lightning).map(e=>e.replacementKey).filter(Boolean));
 const diagrams=Object.fromEntries(['Hot','Cold'].map(type=>{
  const count=Math.max(0,Math.min(40,Number(capacity[type.toLowerCase()])||0));
  const selected=entries.filter(e=>{const p=profileFor(catalog.find(f=>f.key===e.key)||{});return !replacements.has(e.key)&&!['portions','cups'].includes(e.quantityMode)&&p.placements?.length===1&&p.placements[0]===type;}).map(e=>({...e,bay:undefined,panPosition:undefined}));
  return [type,planogramLayout(selected,count,Array(count).fill(type))];
 }));
 const unplaced=[...diagrams.Hot,...diagrams.Cold].filter(e=>!e.bay).map(e=>`${e.name}: no fitting bay; change the pan size or increase capacity.`);
 const bayDiagram=(type,index)=><div key={index} aria-label={`${type} bay ${index+1}`} className="wp-mini-bay"><span className="wp-mini-bay-label">{index+1}</span><div className="wp-mini-bay-grid">{diagrams[type].filter(e=>e.bay===index+1).map(e=><span key={e.key} title={`${e.name}: ${e.panSize}`} className="wp-mini-pan" style={{gridColumn:`${(e.panPosition-1)%2+1} / span ${e.width}`,gridRow:`${Math.floor((e.panPosition-1)/2)+1} / span ${e.height}`}}>{e.name}</span>)}</div></div>;
 return <section aria-label="Spread capacity" className="wp-capacity wp-bar-plan rounded-2xl border p-4 md:p-5">
 <div ref={marker} style={{minHeight:docked?height:undefined}} className="wp-bar-anchor"><div className={`wp-bar-settings ${docked?'wp-bar-docked':''}`}><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-xl font-bold">Plan your W&amp;P Bar</h3><strong role="status" className="text-xs">{progress.complete&&!unplaced.length?'Spread complete':'Fill the open slots'}</strong></div>
 <p className="mt-2 text-sm">One bay = one full pan. Half pans stack; bullet pans run lengthwise beside one another.</p><p className="mt-1 text-xs">4-inch pan reference at 80% fill: full 11.36 qt, half 5.36 qt, bullet estimate 2.68 qt. Each bullet occupies half a bay.</p><div className="wp-capacity-diagrams mt-3 grid grid-cols-3 gap-2">{fields.map(([key,label])=><div key={key} className="min-w-0 text-xs"><span className="block font-semibold">{label}: {Number(progress.used[label].toFixed(2))} / {capacity[key]||0} filled</span>{label==='Ambient'?<span aria-label="Ambient slots" className="mt-1 flex flex-wrap gap-1">{Array.from({length:Math.min(40,Math.max(0,Math.floor(Number(capacity[key])||0)))},(_,i)=><span key={i} className="h-6 w-6 rounded-sm border border-teal-700" style={{background:i<progress.used.Ambient?'#52725c':'#fff'}}/>)}</span>:<div aria-label={`${label} slots`} className="wp-mini-bays">{Array.from({length:Math.min(40,Math.max(0,Math.floor(Number(capacity[key])||0)))},(_,i)=>bayDiagram(label,i))}</div>}</div>)}</div>
 <details className="mt-2 text-xs"><summary className="cursor-pointer font-semibold">Edit capacity</summary><div className="mt-2 grid grid-cols-2 gap-2 md:grid-cols-3">{fields.map(([key,,aria])=><label key={key} className="min-w-0 font-semibold">{aria}<input aria-label={aria} type="number" min="0" max="40" step="1" className="mt-1 w-full rounded border p-1.5" value={capacity[key]} onChange={e=>onChange({...capacity,[key]:e.target.value})}/></label>)}</div><p className="mt-2 text-slate-500">Hot/cold slots measure display footprint, not reserve pans. Served portions are forecast on each food card.</p></details>
 {[...new Set([...progress.issues,...progress.quantityIssues,...unplaced])].map(issue=><p role="alert" key={issue} className="mt-1 text-xs text-amber-900">{issue}</p>)}
 </div></div><div className="wp-bar-sensory">{children}</div>
 </section>;
}
