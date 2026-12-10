import React, {useEffect, useRef, useState} from 'react';
import {ssmtRequest} from './ssmtClient.js';

export default function SsmtPresence({member,bridge,panel}) {
  const [state,setState]=useState({message:'Connecting presence',peers:[]});
  const current=useRef({bridge,panel});current.current={bridge,panel};
  useEffect(()=>{
    if(!member.presenceEnabled){setState({message:'Presence unavailable',peers:[]});return;}
    const sessionId=crypto.randomUUID();
    let disposed=false,busy=false,lastActivity=Date.now(),editing=false,initialized=false;
    const activity=event=>{lastActivity=Date.now();editing=event.type==='input';};
    const payload=()=>{
      const label=(document.activeElement?.getAttribute('aria-label')||'').split(' for ')[0];
      const field=['Description','Item label','MRN','Fixy','Calories','SEA price','Category','Secondary category','Vegan or vegetarian','Scan and Pay UPC','Photo link','Modifier name','Modifier description','Modifier MRN','Modifier calories','Modifier price'].includes(label)?label:'';
      return {sessionId,initialize:!initialized,activity:document.hidden||Date.now()-lastActivity>90000?'idle':editing?'editing':'viewing',
        location:current.current.panel?{screen:current.current.panel,menuId:''}:{...(current.current.bridge.editor?.location?.()||{screen:'home',menuId:''}),field}};
    };
    const refresh=async()=>{
      if(busy||disposed||bridge.blocked)return;
      busy=true;
      try {const result=await ssmtRequest('presence',payload());initialized=true;if(!disposed)setState({message:result.enabled?'':'Presence unavailable',peers:result.peers||[]});}
      catch {if(!disposed)setState({message:'Presence disconnected',peers:[]});}
      finally {busy=false;}
    };
    document.addEventListener('pointerdown',activity,{passive:true});document.addEventListener('input',activity,{passive:true});
    void refresh();const timer=setInterval(refresh,15000);
    return()=>{disposed=true;clearInterval(timer);document.removeEventListener('pointerdown',activity);document.removeEventListener('input',activity);
      void ssmtRequest('presence',{...payload(),leaving:true}).catch(()=>{});};
  },[member.id,member.presenceEnabled,bridge]);
  const peers=state.peers.filter(peer=>Date.now()-Date.parse(peer.updatedAt)<60000);
  return <aside aria-label="People in SSMT" className="ssmt-presence">
    {state.message?<span role="status">{state.message}</span>:<><span className="text-slate-500">In SSMT</span>{peers.map(peer=><details key={peer.sessionId} className="ssmt-presence-person" onFocus={()=>setState(current=>({...current}))} onMouseEnter={event=>{event.currentTarget.open=true;setState(current=>({...current}));}} onMouseLeave={event=>{if(!event.currentTarget.contains(document.activeElement))event.currentTarget.open=false;}}><summary>{peer.name||'Team member'}{peer.userId===member.id?' (you)':''}<span aria-label={peer.activity} className={peer.activity==='idle'?'idle':'active'}/></summary><div className="ssmt-presence-detail"><strong>{peer.name||'Team member'}</strong><p>{peer.activity} · {peer.screen}{peer.field?` / ${peer.field}`: ""}</p><p>{bridge.editor?.menuName?.(peer.menuId)||peer.menuId}</p><small>Last signal {new Date(peer.updatedAt).toLocaleTimeString()}. Presence does not confirm a save.</small></div></details>)}</>}
  </aside>;
}
