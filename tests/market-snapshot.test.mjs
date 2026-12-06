import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildMarketSnapshot} from '../scripts/lib/marketSnapshotBuilder.mjs';
import {MARKET_SERIES} from '../src/features/menu-cross-utilization/marketTrendModel.js';
import {validateMarketSnapshot} from '../api/_lib/marketSources.js';
const csv='Producer Price Index item,Attribute,Unit,Value\nWholesale poultry,Midpoint of forecast interval 2027,Percent change,1.5\n';
test('source refresh uses one fixed BLS batch and one ERS file with provenance',async()=>{
 const calls=[];
 const snapshot=await buildMarketSnapshot({now:()=>new Date('2026-12-06T00:00:00Z'),ersRelease:'2026-11-24',fetchImpl:async(url,options)=>{
  calls.push(url);assert.equal(options.redirect,'error');
  if(url.includes('bls.gov')){assert.deepEqual(JSON.parse(options.body).seriesid,MARKET_SERIES.map(row=>row.id));return new Response(JSON.stringify({status:'REQUEST_SUCCEEDED',Results:{series:MARKET_SERIES.map(row=>({seriesID:row.id,data:[{year:'2026',period:'M10',value:'100',footnotes:[]}]}))}}));}
  return new Response(csv);
 }});
 assert.equal(calls.length,2);assert.equal(snapshot.series.length,9);assert.equal(snapshot.outlook[0].midpoint,1.5);
 assert.equal(snapshot.retrievedAt,'2026-12-06T00:00:00.000Z');assert.equal(validateMarketSnapshot(snapshot),snapshot);
 assert.equal(snapshot.excludedSources[0].id,'world-bank');
});
test('source refresh rejects failed or oversized responses and missing publication date',async()=>{
 await assert.rejects(()=>buildMarketSnapshot({ersRelease:'2026-11-24',fetchImpl:async()=>new Response('x',{status:503})}));
 await assert.rejects(()=>buildMarketSnapshot({ersRelease:'2026-11-24',fetchImpl:async()=>new Response('x'.repeat(2_000_001))}));
 await assert.rejects(()=>buildMarketSnapshot({fetchImpl:()=>{throw Error('No requests allowed');}}));
});
