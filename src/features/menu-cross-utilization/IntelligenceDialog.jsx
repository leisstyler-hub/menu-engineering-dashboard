import React,{useEffect,useRef} from 'react';

export default function IntelligenceDialog({title,closeLabel,onClose,children}){
  const dialog=useRef(null);
  useEffect(()=>{
    const node=dialog.current,previous=document.activeElement,overflow=document.body.style.overflow;
    node.showModal();document.body.style.overflow='hidden';
    return ()=>{node.close();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();};
  },[]);
  function containKeys(event){
    if(event.target.closest('dialog')!==event.currentTarget)return;
    if(event.key==='Escape'){event.stopPropagation();return;}
    if(event.key!=='Tab')return;
    const controls=[...dialog.current.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')].filter(node=>!node.disabled&&node.getClientRects().length);
    const first=controls[0],last=controls.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }
  return <dialog ref={dialog} aria-label={title} onCancel={event=>{event.preventDefault();event.stopPropagation();onClose();}} onKeyDown={containKeys} className="fixed inset-0 m-auto h-[94dvh] max-h-none w-[96vw] max-w-none rounded-xl border border-slate-200 bg-slate-50 p-0 text-slate-950 shadow-xl backdrop:bg-slate-950/30">
    <div className="flex h-full min-w-0 flex-col"><header className="flex shrink-0 items-center justify-between gap-3 border-b bg-white p-4"><h2 className="text-lg font-bold">{title}</h2><button autoFocus onClick={onClose} className="shrink-0 rounded-lg border bg-white px-3 py-2 text-sm font-bold">{closeLabel}</button></header><div className="min-h-0 flex-1 overflow-auto p-3 sm:p-5">{children}</div></div>
  </dialog>;
}
