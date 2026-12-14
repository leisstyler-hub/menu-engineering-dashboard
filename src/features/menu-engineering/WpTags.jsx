import React from 'react';
import {planningProfileFor as profileFor} from './wpSmartModel.js';
import WpServiceBadge from './WpServiceBadge.jsx';
export default function WpTags({food}) {
 const p=profileFor(food);
 const tags=p;
 return <span className="mt-1 block break-words text-xs font-normal text-slate-500"><WpServiceBadge food={food}/><span className="mt-1 block">{[tags.role,...(tags.cuisines||[]),...(tags.flavors||[]),...(tags.textures||[]),...(tags.seasons||[])].filter(Boolean).join(' / ')||'Needs review'} / {p.reviewStatus}</span>
  <span className="mt-1 block text-slate-700" aria-label="TACT sensory tags">{['taste','aroma','color','texture'].map(d=>{
   const field=p.tact[d],label=d[0].toUpperCase()+d.slice(1);
   return <span key={d} className="block" title={field.evidence.map(e=>`${e.source}: ${e.phrase} (${e.tag})`).join('; ')}>{label}: {field.values.join(', ')||(field.status==='Reviewed'?'None recorded':'Needs review')} ({field.status})</span>;
  })}<span className="block text-slate-500">TACT proposals describe likely qualities; confirm the finished food.</span></span>
 </span>;
}
