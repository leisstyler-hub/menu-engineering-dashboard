import {createHash} from 'node:crypto';
import {parseBlsHistory,parseErsOutlook,validateMarketSnapshot} from '../../api/_lib/marketSources.js';
import {MARKET_SERIES} from '../../src/features/menu-cross-utilization/marketTrendModel.js';
export const BLS_URL='https://api.bls.gov/publicAPI/v1/timeseries/data/';
export const ERS_URL='https://www.ers.usda.gov/media/6468/changes-in-producer-price-indexes-2024-through-2027.csv?v=45757';
export function discoverErsRelease(html){
  const blocks=[...html.matchAll(/<h3[^>]*>Changes in Producer Price Indexes[^<]*<\/h3>([\s\S]*?)<\/div>/g)];
  if(blocks.length!==1)throw Error('ERS producer outlook not uniquely identified');
  const body=blocks[0][1];
  const path=/href="(\/media\/\d+\/changes-in-producer-price-indexes-[^"<>]+\.csv(?:\?[^"<>]*)?)"/.exec(body)?.[1];
  const publishedAt=/<time datetime="(\d{4}-\d{2}-\d{2})">Last Updated/.exec(body)?.[1];
  if(!path||!publishedAt)throw Error('ERS current CSV or release missing');
  return {url:new URL(path.replaceAll('&amp;','&'),'https://www.ers.usda.gov').href,publishedAt};
}

async function readBounded(response) {
  if(!response.ok||Number(response.headers.get('content-length'))>2_000_000)throw Error('Market source unavailable or too large');
  const reader=response.body.getReader();let size=0;const chunks=[];
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2_000_000)throw Error('Market source too large');chunks.push(value);}}
  finally{await reader.cancel();}
  return Buffer.concat(chunks);
}
export async function buildMarketSnapshot({fetchImpl=fetch,now=()=>new Date(),ersRelease}={}) {
  let ersUrl=ERS_URL;
  if(!ersRelease){const page=await readBounded(await fetchImpl('https://www.ers.usda.gov/data-products/food-price-outlook',{redirect:'error',signal:AbortSignal.timeout(20000)}));const release=discoverErsRelease(page.toString('utf8'));ersUrl=release.url;ersRelease=release.publishedAt;}
  if(!/^\d{4}-\d{2}-\d{2}$/.test(ersRelease)||!Number.isFinite(Date.parse(ersRelease)))throw Error('Confirm ERS publication date before refresh');
  const date=now();
  const options={redirect:'error',signal:AbortSignal.timeout(20000)};
  const bls=await readBounded(await fetchImpl(BLS_URL,{...options,method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({seriesid:MARKET_SERIES.map(row=>row.id),startyear:String(date.getUTCFullYear()-2),endyear:String(date.getUTCFullYear())})}));
  const ers=await readBounded(await fetchImpl(ersUrl,{redirect:'error',signal:AbortSignal.timeout(20000),headers:{Accept:'text/csv'}}));
  const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
  return validateMarketSnapshot({schemaVersion:1,retrievedAt:date.toISOString(),sources:[
    {id:'bls',url:'https://www.bls.gov/ppi/',downloadUrl:BLS_URL,sha256:hash(bls),publishedAt:null,rights:'Bureau of Labor Statistics public-domain numerical data; source attribution retained.'},
    {id:'ers',url:'https://www.ers.usda.gov/data-products/food-price-outlook',downloadUrl:ersUrl,sha256:hash(ers),publishedAt:ersRelease,rights:'USDA ERS published numerical outlook; source and release retained.'},
  ],series:parseBlsHistory(JSON.parse(bls.toString('utf8')),MARKET_SERIES.map(row=>row.id)),outlook:parseErsOutlook(ers.toString('utf8'),ersRelease),excludedSources:[{id:'world-bank',reason:'Not connected: workbook mismatch-audit content and third-party series rights require further validation.'}]});
}
