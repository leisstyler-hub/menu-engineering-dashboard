import test from 'node:test';
import assert from 'node:assert/strict';
import {createAmsCatalogReader} from '../api/_lib/amsMarketNews.js';
import handler from '../api/commodity-market-news.js';
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(value){this.value=value;return this;}});
test('missing credentials makes no outbound call',async()=>{
 const read=createAmsCatalogReader({fetchImpl:()=>{throw Error('must not fetch');}});
 assert.equal((await read('')).status,'not-configured');
});
test('fixed catalog request strips arbitrary fields and shares cache across readers',async()=>{
 let calls=0;let clock=1000;
 const read=createAmsCatalogReader({now:()=>clock,fetchImpl:async(url,options)=>{
  calls++;assert.equal(url,'https://marsapi.ams.usda.gov/services/v1.2/reports');
  assert.match(options.headers.Authorization,/^Basic /);assert.equal(options.redirect,'error');
  return new Response(JSON.stringify({results:[{slug_id:'1034',slug_name:'MD_DA105',report_name:'Dairy Individual Commodity Report',secret:'hidden'}]}));
 }});
 const [a,b]=await Promise.all([read('test-key'),read('test-key')]);assert.equal(calls,1);
 assert.deepEqual(a,b);assert.equal(a.reports.length,1);assert.ok(!JSON.stringify(a).includes('hidden'));
 assert.ok(!JSON.stringify(a).includes('test-key'));await read('test-key');assert.equal(calls,1);
 clock+=6*60*60*1000+1;await read('test-key');assert.equal(calls,2);
});
test('upstream failures retain original successful retrieval date and expose stale state',async()=>{
 let fail=false;let clock=1000;
 const read=createAmsCatalogReader({now:()=>clock,fetchImpl:async()=>{
  if(fail)throw Error('private error');
  return new Response(JSON.stringify({results:[{slug_id:'1',slug_name:'ONE',report_name:'One'}]}));
 }});
 const good=await read('k');fail=true;clock+=6*60*60*1000+1;
 const stale=await read('k');assert.equal(stale.status,'stale');assert.equal(stale.retrievedAt,good.retrievedAt);
 assert.ok(!JSON.stringify(stale).includes('private error'));
});
test('malformed, oversized and failed responses cannot be advertised as fresh',async()=>{
 for(const reply of [new Response('{}'),new Response('{bad'),new Response('x',{status:403}),new Response('x'.repeat(2_000_001)),new Response(JSON.stringify({results:[{slug_id:'1',slug_name:'ONE',report_name:42}]}))]){
  const read=createAmsCatalogReader({fetchImpl:async()=>reply});assert.equal((await read('k')).status,'unavailable');
 }
});
test('route refuses writes and does not accept caller-selected upstream URLs',async()=>{
 let res=response();await handler({method:'POST'},res);assert.equal(res.code,405);
 res=response();await handler({method:'GET',url:'/api/commodity-market-news?url=https://evil.test'},res);assert.equal(res.code,400);
 assert.match(res.headers['Cache-Control'],/no-store/);
});
