import React,{useState} from 'react';
import IntelligenceDialog from './IntelligenceDialog.jsx';
import {ingredientMovement} from './ingredientMovement.js';
export default function IngredientMovementIndicator({benchmark,market,months=1}){
  const [open,setOpen]=useState(false);
  const {current,direction,freshness,detail}=ingredientMovement(benchmark,market?.data,months);
  const arrow={Unknown:'?',Up:'↑',Down:'↓',Steady:'→'}[direction];
  const color=!current?'bg-slate-100 text-slate-600':direction==='Up'?'bg-red-50 text-red-800':direction==='Down'?'bg-emerald-50 text-emerald-800':'bg-slate-100 text-slate-700';
  return <><button type="button" aria-haspopup="dialog" onClick={()=>setOpen(true)} aria-label={`${direction} / Category. ${detail}`} title={detail} className={`mr-2 inline-flex flex-col rounded px-2 py-1 align-middle text-center text-xs font-bold ${color}`}><span>{arrow} {direction}</span><span className="text-[10px] font-normal">Category</span></button>{open&&<IntelligenceDialog title="Category movement context" closeLabel="Close movement context" onClose={()=>setOpen(false)}><p>{detail}</p><p className="mt-3 text-sm">{freshness}. Source: BLS category index. Actual supplier price movement remains unknown.</p></IntelligenceDialog>}</>;
}
