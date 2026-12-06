import test from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/market-trends-refresh.js';
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(value){this.value=value;return this;}});
test('cron route authenticates, honors activation and never collects on a refused daily claim',async()=>{
 const names=['CRON_SECRET','MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED','SUPABASE_SERVICE_ROLE_KEY'];
 const old=Object.fromEntries(names.map(name=>[name,process.env[name]]));const originalFetch=global.fetch;let calls=0;
 try{
  delete process.env.CRON_SECRET;let res=response();await handler({method:'GET',headers:{}},res);assert.equal(res.code,401);
  process.env.CRON_SECRET='isolated-test-secret';res=response();await handler({method:'GET',headers:{authorization:'Bearer wrong'}},res);assert.equal(res.code,401);
  process.env.MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED='false';const request={method:'GET',headers:{authorization:'Bearer isolated-test-secret'}};
  res=response();await handler(request,res);assert.equal(res.code,503);
  process.env.MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED='true';process.env.SUPABASE_SERVICE_ROLE_KEY='isolated-test-service-key';
  global.fetch=async(url,options)=>{calls++;assert.match(url,/\/rpc\/claim_market_reference_refresh$/);assert.equal(options.method,'POST');return new Response(JSON.stringify({claimed:false}));};
  res=response();await handler(request,res);assert.equal(res.code,200);assert.equal(res.value.status,'already-checked');assert.equal(calls,1);
  res=response();await handler({method:'POST',headers:request.headers},res);assert.equal(res.code,405);
 }finally{global.fetch=originalFetch;for(const name of names){if(old[name]===undefined)delete process.env[name];else process.env[name]=old[name];}}
});
test('failed collection is generic and marks the shared claim failed without replacing its snapshot',async()=>{
 const names=['CRON_SECRET','MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED','SUPABASE_SERVICE_ROLE_KEY'];const old=Object.fromEntries(names.map(name=>[name,process.env[name]]));const originalFetch=global.fetch;let completion=null;
 try{
  process.env.CRON_SECRET='isolated-test-secret';process.env.MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED='true';process.env.SUPABASE_SERVICE_ROLE_KEY='isolated-test-service-key';
  global.fetch=async(url,options)=>{
   if(url.endsWith('/claim_market_reference_refresh'))return new Response(JSON.stringify({claimed:true}));
   if(url.endsWith('/finish_market_reference_refresh')){completion=JSON.parse(options.body);return new Response(JSON.stringify({saved:true}));}
   assert.equal(url,'https://www.ers.usda.gov/data-products/food-price-outlook');return new Response('private failure details',{status:503});
  };
  const res=response();await handler({method:'GET',headers:{authorization:'Bearer isolated-test-secret'}},res);assert.equal(res.code,503);assert.equal(res.value.status,'failed');assert.equal(completion.p_snapshot,null);assert.ok(!JSON.stringify(res.value).includes('private failure'));
 }finally{global.fetch=originalFetch;for(const name of names){if(old[name]===undefined)delete process.env[name];else process.env[name]=old[name];}}
});
