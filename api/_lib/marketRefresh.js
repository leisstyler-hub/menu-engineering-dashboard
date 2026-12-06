import {randomUUID} from 'node:crypto';
import {validateMarketSnapshot} from './marketSources.js';
import {buildMarketSnapshot} from '../../scripts/lib/marketSnapshotBuilder.mjs';

export function marketCacheEnabled(){return process.env.MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED==='true';}
export async function marketRpc(name,body={}) {
  if(!['read_market_reference_cache','claim_market_reference_refresh','finish_market_reference_refresh'].includes(name))throw Error('Unsupported market operation');
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
  const url=String(process.env.SUPABASE_URL||'https://pzilyzqhatthctgsjwtt.supabase.co').replace(/\/+$/,'');
  if(!key||!url.startsWith('https://'))throw Error('Reference cache unavailable');
  const response=await fetch(`${url}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'});
  if(!response.ok)throw Error('Reference cache unavailable');
  return response.json();
}
export async function attemptDailyMarketRefresh({rpc=marketRpc,collect=buildMarketSnapshot,token=randomUUID()}={}){
  const claim=await rpc('claim_market_reference_refresh',{p_token:token});
  if(claim?.claimed!==true)return {status:'already-checked'};
  try{
    const snapshot=validateMarketSnapshot(await collect());
    const result=await rpc('finish_market_reference_refresh',{p_token:token,p_snapshot:snapshot});
    if(result?.saved!==true)throw Error('Refresh claim no longer current');
    return {status:'updated',retrievedAt:snapshot.retrievedAt};
  }catch{
    await rpc('finish_market_reference_refresh',{p_token:token,p_snapshot:null});
    return {status:'failed'};
  }
}
