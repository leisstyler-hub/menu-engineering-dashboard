import {validateReportRelease} from '../../src/features/menu-cross-utilization/reportFeedValidation.js';
import {randomUUID} from 'node:crypto';
import {collectShippingReport} from '../../scripts/lib/shippingReportCollector.mjs';
export const reportsEnabled=()=>process.env.MENU_INTELLIGENCE_REPORTS_ENABLED==='true';
export async function reportRpc(name,body={}){
 if(!['read_market_reports','claim_market_report_refresh','finish_market_report_refresh'].includes(name))throw Error('Unsupported report operation');
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.SUPABASE_SECRET_KEY;
 const url=process.env.SUPABASE_URL;
 if(!key||!url?.startsWith('https://'))throw Error('Report storage unavailable');
 const response=await fetch(`${url.replace(/\/+$/,'')}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!response.ok)throw Error('Report storage unavailable');return response.json();
}
export async function refreshReports({rpc=reportRpc,collect=collectShippingReport,token=randomUUID()}={}){
 const claim=await rpc('claim_market_report_refresh',{p_token:token});
 if(!claim?.claimed)return {status:'not-due'};
 try{
  const snapshot=validateReportRelease(await collect());
  const result=await rpc('finish_market_report_refresh',{p_token:token,p_snapshot:snapshot});
  if(!result?.saved)throw Error('Expired claim');return {status:'updated',publishedAt:snapshot.publishedAt,count:snapshot.rows.length};
 }catch(error){
  console.error('Market report refresh failed', {name:error?.name,code:error?.code,message:String(error?.message||'Unknown error').slice(0,500)});
  await rpc('finish_market_report_refresh',{p_token:token,p_snapshot:null});return {status:'failed'};
 }
}
