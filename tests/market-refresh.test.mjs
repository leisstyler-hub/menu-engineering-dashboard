import test from 'node:test';
import assert from 'node:assert/strict';
import {attemptDailyMarketRefresh} from '../api/_lib/marketRefresh.js';
import {discoverErsRelease} from '../scripts/lib/marketSnapshotBuilder.mjs';
import snapshot from '../api/data/marketTrends.json' with {type:'json'};

test('no successful daily claim means no source collection',async()=>{
 const result=await attemptDailyMarketRefresh({token:'test',rpc:async()=>({claimed:false}),collect:async()=>{throw Error('Must not collect');}});
 assert.equal(result.status,'already-checked');
});
test('a claimed refresh validates public data before publishing, and failures retain the old cache',async()=>{
 const calls=[];const rpc=async(name,body)=>{calls.push([name,body]);return name==='claim_market_reference_refresh'?{claimed:true}:{saved:true};};
 const success=await attemptDailyMarketRefresh({token:'test',rpc,collect:async()=>snapshot});assert.equal(success.status,'updated');assert.equal(calls[1][1].p_snapshot.schemaVersion,1);
 calls.length=0;const failed=await attemptDailyMarketRefresh({token:'test',rpc,collect:async()=>{throw Error('private raw error');}});assert.equal(failed.status,'failed');assert.equal(calls[1][1].p_snapshot,null);assert.ok(!JSON.stringify(failed).includes('private'));
});
test('ERS discovery uses only its current producer CSV link and exact release date',()=>{
 const html='<h3 class="heading">Changes in Producer Price Indexes, 2024 through 2027</h3><a href="/media/6468/changes-in-producer-price-indexes-2024-through-2027.csv?v=1">Download</a><time datetime="2026-11-24">Last Updated</time></div>';
 assert.deepEqual(discoverErsRelease(html),{url:'https://www.ers.usda.gov/media/6468/changes-in-producer-price-indexes-2024-through-2027.csv?v=1',publishedAt:'2026-11-24'});
 assert.throws(()=>discoverErsRelease(html.replace('/media/6468/','https://evil.test/')));
 assert.throws(()=>discoverErsRelease('not the source page'));
});
