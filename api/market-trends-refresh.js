import {timingSafeEqual} from 'node:crypto';
import {attemptDailyMarketRefresh,marketCacheEnabled} from './_lib/marketRefresh.js';
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false});}
  const expected=process.env.CRON_SECRET?Buffer.from(`Bearer ${process.env.CRON_SECRET}`):null;
  const supplied=Buffer.from(String(req.headers?.authorization||''));
  if(!expected||supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(401).json({ok:false});
  if(!marketCacheEnabled())return res.status(503).json({ok:false,message:'Daily source refresh is not activated.'});
  try{const result=await attemptDailyMarketRefresh();return res.status(result.status==='failed'?503:200).json({ok:result.status!=='failed',...result});}
  catch{return res.status(503).json({ok:false,message:'Daily source refresh failed. Previous validated data is retained.'});}
}
