import {readFileSync} from 'node:fs';
import {validateReportRelease} from '../src/features/menu-cross-utilization/reportFeedValidation.js';
import {reportsEnabled,reportRpc} from './_lib/reportRefresh.js';
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false});}
 if(new URL(req.url||'/','https://local.invalid').search)return res.status(400).json({ok:false});
 if(!reportsEnabled()){
  try{const release=validateReportRelease(JSON.parse(readFileSync(new URL('./data/shippingReports.json',import.meta.url),'utf8')));return res.status(200).json({status:'not-activated',delivery:'bundled-snapshot',lastSuccessfulAt:null,releases:[release]});}
  catch{return res.status(503).json({status:'unavailable',releases:[]});}
 }
 try{const data=await reportRpc('read_market_reports');if(!Array.isArray(data.releases)||data.releases.length>12)throw Error('Invalid report cache');data.releases=data.releases.map(validateReportRelease);while(JSON.stringify(data).length>3500000&&data.releases.length>1)data.releases.pop();return res.status(200).json(data);}catch{return res.status(503).json({status:'unavailable',releases:[]});}
}
