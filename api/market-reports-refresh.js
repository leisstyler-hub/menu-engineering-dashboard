import {collectShippingReport} from '../scripts/lib/shippingReportCollector.mjs';
﻿import {timingSafeEqual} from 'node:crypto';
import {reportsEnabled,refreshReports} from './_lib/reportRefresh.js';
export const config={maxDuration:60};
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false});}
 const expected=process.env.CRON_SECRET?Buffer.from(`Bearer ${process.env.CRON_SECRET}`):null;
 const actual=Buffer.from(req.headers.authorization||'');
 if(!expected||expected.length!==actual.length||!timingSafeEqual(expected,actual))return res.status(401).json({ok:false});
 const params=new URL(req.url||'/','https://local.invalid').searchParams;
 if(params.size&&(params.size!==1||params.get('dryRun')!=='1'))return res.status(400).json({ok:false});
 if(!reportsEnabled())return res.status(200).json({status:'not-activated'});
 try{
  if(params.get('dryRun')==='1'){const report=await collectShippingReport();return res.status(200).json({status:'validated',publishedAt:report.publishedAt,count:report.rows.length,contentHash:report.contentHash});}
  return res.status(200).json(await refreshReports());
 }catch{return res.status(503).json({status:'unavailable'});}
}
