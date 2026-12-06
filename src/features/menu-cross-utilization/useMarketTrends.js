import {useEffect,useState} from 'react';
import {validateMarketSnapshot} from './marketTrendModel.js';
export default function useMarketTrends(){
  const [state,setState]=useState({data:null,error:'',loading:true});
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>{controller.abort();setState({data:null,error:'Market sources are unavailable. No market change can be determined.',loading:false});},15000);
    fetch('/api/market-trends',{signal:controller.signal})
      .then(response=>{if(!response.ok)throw Error('Unavailable');return response.json();})
      .then(payload=>{
        if(!payload.ok)throw Error('Invalid source');
        const data=validateMarketSnapshot(payload.data);
        if(!controller.signal.aborted)setState({data,refresh:payload.refresh||null,error:'',loading:false});
      })
      .catch(()=>{if(!controller.signal.aborted)setState({data:null,error:'Market sources are unavailable. No market change can be determined.',loading:false});})
      .finally(()=>clearTimeout(timer));
    return()=>{clearTimeout(timer);controller.abort();};
  },[]);
  return state;
}
