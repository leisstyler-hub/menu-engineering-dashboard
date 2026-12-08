import React,{useState} from 'react';
import {buildTactBalance,weightedTact,TACT_DIMENSIONS} from './wpTactBalance.js';
import {TACT_VOCABULARY} from './wpTactProfile.js';
import {buildTactWheel} from './wpTactWheelModel.js';
import WpTactGraphic from './WpTactGraphic.jsx';
const colors=['#d58a53','#7e9b72','#b59a54','#8d83b2'];
const labels=['Taste','Aroma','Color','Texture'];
export default function WpTactWheel({rows,onChange,entries}) {
 const [active,setActive]=useState(null);
 const wheel=buildTactWheel(rows);
 const currentSegment=active&&(active.dimension==='color'?wheel.colors.find(s=>s.tag===active.tag&&s.foodKey===active.contributors[0]):wheel.rings.find(r=>r.dimension===active.dimension)?.segments.find(s=>s.tag===active.tag));
 const validActive=currentSegment?{...active,contributors:currentSegment.contributors}:null;
 const [basis,setBasis]=useState('items'),[selected,setSelected]=useState(''),[editing,setEditing]=useState('');
 const coverage=buildTactBalance(rows).coverage;
 const balance=buildTactBalance(rows,basis),focus=rows.find(r=>r.key===selected),edit=rows.find(r=>r.key===editing);
 const update=(row,patch)=>onChange(entries.map(e=>e.key===row.key?{...e,...patch}:e));
 return <section aria-label="Live TACT wheel" className="wp-tact-panel min-w-0">
  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="wp-step">Your bar, coming together</p><h3 className="text-2xl font-bold text-teal-950">Your TACT wheel</h3></div></div>
  <div className="wp-tact-display">
   <WpTactGraphic wheel={wheel} highlighted={validActive?.contributors||(focus?[focus.key]:[])} onSelect={setActive}/>
   <div className="wp-wheel-key" aria-label="TACT ring key"><span><i style={{background:'#d8b16b'}}/>Food colors</span><span><i style={{background:'#f3d58e'}}/>Taste</span><span><i style={{background:'#b7d6aa'}}/>Aroma</span><span><i style={{background:'#b6d3e9'}}/>Texture</span></div>
  </div>
  <p role="status" className="mt-2 text-xs text-slate-600">{coverage.included}/{coverage.selected} foods represented | {wheel.colors.length} color contributions{wheel.missingColors?` | ${wheel.missingColors} without mapped color`:''}</p>
  <p className="mt-1 text-xs text-slate-500">Equal color slices, clockwise in food addition order. Tap any segment or food to explore.</p>
  {validActive&&<div role="status" className="wp-wheel-selection"><div className="flex items-center justify-between gap-2"><strong>{validActive.label}</strong><button type="button" aria-label="Clear wheel highlight" onClick={()=>{setActive(null);setSelected('');}}>Clear</button></div><p>{rows.filter(r=>validActive.contributors.includes(r.key)).map(r=>r.name).join(' | ')}</p></div>}

  <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">How to read your balance</summary><p className="mt-2">Each selected food gets equal space in addition order. Modeled hues and mixed-dish accents are uncertain planning estimates, not observed or chef-reviewed finished-food colors. Reviewed colors take precedence; unresolved colors appear gray. Repeated colors remain separate. Outer rings show unique Taste, Aroma and Texture attributes in first-addition order. Angles show composition, not intensity or quantity. Tap a segment to see all contributing foods. Use the quantity basis below for weighted contribution details.</p><select aria-label="TACT representation basis" value={basis} onChange={e=>setBasis(e.target.value)} className="rounded-lg border p-2 text-xs"><option value="items">Selected items</option><option value="mass">Planned prepared lb</option></select><div className="mt-3 grid grid-cols-2 gap-3">{TACT_DIMENSIONS.map((d,i)=><div key={d}><h4 className="font-bold" style={{color:colors[i]}}>{labels[i]}</h4>{balance.dimensions[d].map(t=><p key={t.tag}>{t.tag}: {t.value.toFixed(1)} contribution | intensity {t.intensity.toFixed(1)}/3</p>)}</div>)}</div></details>
  <div className="mt-3 flex flex-wrap gap-2">{rows.map(row=><button type="button" key={row.key} aria-pressed={selected===row.key} className={`rounded-full border px-3 py-1 text-xs ${selected===row.key?'bg-teal-100':'bg-white'}`} onClick={()=>{setActive(null);setSelected(selected===row.key?'':row.key);}}>{row.name}</button>)}</div>
  {focus&&<div className="mt-2 rounded-lg bg-teal-50 p-3 text-xs"><strong>{focus.name} | MRN {focus.mrn}</strong>{TACT_DIMENSIONS.map(d=><p key={d}>{d}: {weightedTact(focus.food,focus)[d].map(t=>`${t.tag} — ${['','subtle','supporting','defining'][t.importance]}, ${['','mild','medium','high'][t.intensity]} (${t.importance}/${t.intensity})`).join('; ')||'No mapped attribute'}</p>)}</div>}
  <details className="mt-3 text-xs"><summary className="cursor-pointer font-bold">Adjust planning tags and weights</summary><p className="my-2 text-slate-500">Session scenario only. At most three tags per dimension. Importance3 = defining,2 = supporting,1 = subtle. Intensity1 = low,2 = medium,3 = high. Catalog reviews remain unchanged.</p><select aria-label="Food to adjust TACT" className="w-full rounded border p-2" value={editing} onChange={e=>setEditing(e.target.value)}><option value="">Choose selected food</option>{rows.filter(r=>r.food).map(r=><option key={r.key} value={r.key}>{r.name}</option>)}</select>
   {edit&&TACT_DIMENSIONS.map(d=>{const tags=weightedTact(edit.food,edit)[d];return <fieldset className="mt-3 rounded border p-2" key={d}><legend className="font-bold">{d}</legend><select aria-label={`Add ${d} tag`} value="" onChange={e=>{if(!e.target.value||tags.length>=3)return;update(edit,{tactTags:{...edit.tactTags,[d]:[...tags.map(t=>t.tag),e.target.value]}});}} className="my-1 w-full rounded border p-1" disabled={tags.length>=3}><option value="">Add tag ({tags.length}/3)</option>{TACT_VOCABULARY[d].filter(t=>!tags.some(x=>x.tag===t)).map(t=><option key={t}>{t}</option>)}</select>{tags.map(t=><div key={t.tag} className="mt-1 flex flex-wrap items-center gap-2"><span className="min-w-20 flex-1">{t.tag}</span>{['importance','intensity'].map(k=><label key={k}>{k}<select aria-label={`${d} ${t.tag} ${k}`} className="ml-1 rounded border p-1" value={t[k]} onChange={e=>update(edit,{tactWeights:{...edit.tactWeights,[d]:{...edit.tactWeights?.[d],[t.tag]:{...edit.tactWeights?.[d]?.[t.tag],[k]:Number(e.target.value)}}}})}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label>)}<button type="button" aria-label={`Remove ${d} tag ${t.tag}`} onClick={()=>update(edit,{tactTags:{...edit.tactTags,[d]:tags.filter(x=>x.tag!==t.tag).map(x=>x.tag)}})} className="rounded border px-2">Remove</button></div>)}</fieldset>;})}
  </details>
 </section>;
}
