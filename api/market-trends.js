import {readFileSync} from 'node:fs';
import {validateMarketSnapshot} from './_lib/marketSources.js';
import {marketCacheEnabled,marketRpc} from './_lib/marketRefresh.js';

export default async function handler(req,res) {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({ok:false});}
  if(new URL(req.url||'/','https://local.invalid').search)return res.status(400).json({ok:false});
  try{
    let data=validateMarketSnapshot(JSON.parse(readFileSync(new URL('./data/marketTrends.json',import.meta.url),'utf8')));
    let refresh={status:'not-activated',lastAttemptAt:null,lastSuccessfulAt:null,schedule:'Once daily at 14:00 UTC; one claim per UTC day.'};
    if(marketCacheEnabled()){
      try{
        const cache=await marketRpc('read_market_reference_cache');
        if(cache?.snapshot)data=validateMarketSnapshot(cache.snapshot);
        refresh={...refresh,status:['checking','current','failed','not-checked'].includes(cache?.status)?cache.status:'unavailable',lastAttemptAt:cache?.lastAttemptAt||null,lastSuccessfulAt:cache?.lastSuccessfulAt||null};
      }catch{refresh={...refresh,status:'unavailable'};}
    }
    // Public source observations only. Browser traffic never triggers upstream collection.
    res.setHeader('Cache-Control','public, max-age=60, s-maxage=300');
    return res.status(200).json({ok:true,data,refresh});
  }catch{return res.status(503).json({ok:false,message:'Market sources are unavailable.'});}
}
