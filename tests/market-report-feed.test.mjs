import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {classifyPrice,collectShippingReport} from '../scripts/lib/shippingReportCollector.mjs';
import {currentReportRows} from '../src/features/menu-cross-utilization/reportFeedModel.js';
import {refreshReports} from '../api/_lib/reportRefresh.js';
import {execFileSync} from 'node:child_process';
test('collector supplies its PDF worker when runtime fallback resolution is unavailable',()=>{
 const output=execFileSync(process.execPath,['--input-type=module','-e',`
  import {readFileSync} from 'node:fs';
  import {GlobalWorkerOptions} from 'pdfjs-dist/legacy/build/pdf.mjs';
  import {collectShippingReport} from './scripts/lib/shippingReportCollector.mjs';
  GlobalWorkerOptions.workerSrc=new URL('./missing-serverless-pdf-worker.mjs',import.meta.url).href;
  const bytes=readFileSync('./tests/fixtures/shipping-report-2026-12-01.pdf');
  const report=await collectShippingReport({fetchImpl:async()=>new Response(bytes),now:'2026-12-08T00:00:00Z'});
  console.log(JSON.stringify({count:report.rows.length,publishedAt:report.publishedAt,hash:report.contentHash}));
 `],{cwd:new URL('..',import.meta.url),encoding:'utf8'});
 const report=JSON.parse(output.trim().split('\n').at(-1));
 assert.deepEqual(report,{count:192,publishedAt:'2026-12-01',hash:'3696943fc0f109e1df1d3f0ae5074fb8bdeaa10179558c724adc869d1fd34d83'});
});
test('price direction never uses shipment movement or flattens form qualifications',()=>{
 assert.equal(classifyPrice('Movement expected higher. Prices Generally Unchanged.'),'Steady');
 assert.equal(classifyPrice('Prices Conventional higher; Organic unchanged.'),'Context');
 assert.equal(classifyPrice('Prices Slightly Lower.'),'Down');
 assert.equal(classifyPrice('Prices Higher. Prices Lower.'),'Context');
 assert.equal(classifyPrice('Movement expected to increase.'),'Context');
});
test('publication expiry and newer regional entries override prior direction without deleting history',()=>{
 const row={commodity:'APPLES',geography:'MICHIGAN',publishedAt:'2026-12-01',expiresAt:'2026-12-15T00:00:00Z'};
 const releases=[{publishedAt:'2026-12-01',collectedAt:'2026-12-02',rows:[{...row,id:'older'}]},{publishedAt:'2026-12-08',collectedAt:'2026-12-09',rows:[{...row,id:'new',publishedAt:'2026-12-08',expiresAt:'2026-12-22T00:00:00Z'}]}];
 assert.deepEqual(currentReportRows(releases,'2026-12-10').map(r=>r.id),['new']);
 assert.equal(currentReportRows(releases,'2026-12-22').length,0);assert.equal(releases[0].rows.length,1);
});
test('collector rejects invalid bytes and refresh failure preserves snapshot',async()=>{
 await assert.rejects(()=>collectShippingReport({fetchImpl:async()=>new Response('not pdf')}),/Expected PDF/);
 const calls=[];const result=await refreshReports({token:'test',rpc:async(name,body)=>{calls.push([name,body]);return {claimed:true,saved:true};},collect:async()=>{throw Error('network');}});
 assert.equal(result.status,'failed');assert.equal(calls[1][1].p_snapshot,null);
});
test('isolated report storage preserves releases, excludes public roles, expires leases and keeps last success on failure',async()=>{
 const db=new PGlite();const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
 const query=async(sql,args=[])=>(await db.query(sql,args)).rows[0]?.result;
 try{
 await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;');
 const sql=readFileSync(new URL('../supabase/menu-intelligence-reports.sql',import.meta.url),'utf8').replace(/^\uFEFF/,'');await db.exec(sql);await db.exec(sql);
 assert.equal((await query('select public.claim_market_report_refresh($1::uuid) result',[a])).claimed,true);
 assert.equal((await query('select public.claim_market_report_refresh($1::uuid) result',[b])).claimed,false);
 const snapshot={sourceId:'usda-shipping-trends',schemaVersion:1,contentHash:'a'.repeat(64),publishedAt:'2026-12-01',collectedAt:'2026-12-07T00:00:00Z',rows:[]};
 assert.equal((await query('select public.finish_market_report_refresh($1::uuid,$2::jsonb) result',[b,JSON.stringify(snapshot)])).saved,false);
 await query('select public.finish_market_report_refresh($1::uuid,$2::jsonb) result',[a,JSON.stringify(snapshot)]);
 const first=await query('select public.read_market_reports() result');
 await db.exec("UPDATE public.market_report_runs SET next_attempt_at=now()-interval '1 minute'");await query('select public.claim_market_report_refresh($1::uuid)',[b]);
 await query('select public.finish_market_report_refresh($1::uuid,NULL)',[b]);
 const failed=await query('select public.read_market_reports() result');assert.equal(failed.status,'failed');assert.equal(failed.lastSuccessfulAt,first.lastSuccessfulAt);assert.equal(failed.releases.length,1);
 await db.exec("UPDATE public.market_report_runs SET token='11111111-1111-4111-8111-111111111111',lease_until=now()-interval '1 minute',next_attempt_at=now()-interval '1 minute'");
 assert.equal((await query('select public.claim_market_report_refresh($1::uuid) result',[b])).claimed,true);
 await query('select public.finish_market_report_refresh($1::uuid,$2::jsonb)',[b,JSON.stringify({...snapshot,collectedAt:'2026-12-08T00:00:00Z'})]);
 const duplicate=await query('select public.read_market_reports() result');assert.equal(duplicate.releases.length,1);assert.equal(duplicate.releases[0].collectedAt,snapshot.collectedAt);
 for(const role of ['anon','authenticated']){await db.exec(`SET ROLE ${role}`);await assert.rejects(()=>db.query('select public.read_market_reports()'));await assert.rejects(()=>db.query('select * from public.market_report_releases'));await db.exec('RESET ROLE');}
 await db.exec('SET ROLE service_role');assert.equal((await query('select public.read_market_reports() result')).releases.length,1);
 }finally{await db.close();}
});
import {parseShippingPages} from '../scripts/lib/shippingReportCollector.mjs';
import {validateReportRelease} from '../src/features/menu-cross-utilization/reportFeedValidation.js';
test('real public PDF layout preserves period, separates section headings and quarantines page continuations',()=>{
 const pages=JSON.parse(readFileSync(new URL('./fixtures/shipping-report-layout.json',import.meta.url)));
 const release=parseShippingPages(pages,{collectedAt:'2026-12-07T00:00:00Z',contentHash:'a'.repeat(64)});
 assert.match(release.rows[0].period,/November 30, 2026, compared to Monday, November 23, 2026/);
 assert.equal(release.rows.find(r=>r.commodity==='BLUEBERRIES'&&r.geography.startsWith('PERU')).direction,'Context');
 assert.ok(release.rows.every(r=>!r.summary.includes('ONIONS , DRY')));
 const partial=structuredClone(pages);partial[0].push({str:'UNIDENTIFIED REGION',x:29,y:90},{str:'Prices Higher. This complete sentence could continue on the next page.',x:29,y:85});
 const parsed=parseShippingPages(partial,{collectedAt:'2026-12-07T00:00:00Z',contentHash:'a'.repeat(64)});
 assert.ok(!parsed.rows.some(r=>r.geography==='UNIDENTIFIED REGION'));assert.ok(parsed.skipped>0);
 for(const mutate of [r=>r.rows[0].url='javascript:alert(1)',r=>r.rows[0].direction='Buy',r=>r.rows[0].expiresAt='2099-01-01',r=>r.rows[0].publishedAt='2026-11-01',r=>r.contentHash='bad',r=>r.privateField='not-public']){
 const bad=structuredClone(release);mutate(bad);assert.throws(()=>validateReportRelease(bad));
 }
});
import reportRead from '../api/market-reports.js';
import reportRefreshHandler from '../api/market-reports-refresh.js';
test('report routes reject writes, queries and unauthorized cron; disabled reads never collect',async()=>{
 const previousSecret=process.env.CRON_SECRET,previousFlag=process.env.MENU_INTELLIGENCE_REPORTS_ENABLED;
 const response=()=>({code:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(n){this.code=n;return this;},json(body){this.body=body;return this;}});
 try{
 delete process.env.MENU_INTELLIGENCE_REPORTS_ENABLED;process.env.CRON_SECRET='isolated-test-secret';
 let res=response();await reportRead({method:'POST',url:'/'},res);assert.equal(res.code,405);
 res=response();await reportRead({method:'GET',url:'/?url=untrusted'},res);assert.equal(res.code,400);
 res=response();await reportRead({method:'GET',url:'/'},res);assert.equal(res.body.status,'not-activated');assert.equal(res.body.delivery,'bundled-snapshot');assert.ok(res.body.releases[0].rows.length>10);assert.equal(res.body.lastSuccessfulAt,null);
 res=response();await reportRefreshHandler({method:'GET',headers:{}},res);assert.equal(res.code,401);
 res=response();await reportRefreshHandler({method:'GET',headers:{authorization:'Bearer wrong'}},res);assert.equal(res.code,401);
 res=response();await reportRefreshHandler({method:'GET',headers:{authorization:'Bearer isolated-test-secret'}},res);assert.equal(res.body.status,'not-activated');
 }finally{if(previousSecret===undefined)delete process.env.CRON_SECRET;else process.env.CRON_SECRET=previousSecret;if(previousFlag===undefined)delete process.env.MENU_INTELLIGENCE_REPORTS_ENABLED;else process.env.MENU_INTELLIGENCE_REPORTS_ENABLED=previousFlag;}
});


test('authenticated report dry run validates the public PDF without any Supabase operation',async()=>{
 const previous={fetch:globalThis.fetch,secret:process.env.CRON_SECRET,flag:process.env.MENU_INTELLIGENCE_REPORTS_ENABLED,url:process.env.SUPABASE_URL,key:process.env.SUPABASE_SERVICE_ROLE_KEY};
 const calls=[],bytes=readFileSync(new URL('./fixtures/shipping-report-2026-12-01.pdf',import.meta.url));
 const response=()=>({code:200,setHeader(){},status(n){this.code=n;return this;},json(body){this.body=body;return this;}});
 try{
  process.env.CRON_SECRET='fixture-dry-run-secret';process.env.MENU_INTELLIGENCE_REPORTS_ENABLED='true';process.env.SUPABASE_URL='https://fixture.invalid';process.env.SUPABASE_SERVICE_ROLE_KEY='fixture-key';
  globalThis.fetch=async url=>{calls.push(String(url));assert.equal(String(url),'https://www.ams.usda.gov/mnreports/fvwtrds.pdf');return new Response(bytes);};
  let res=response();await reportRefreshHandler({method:'GET',url:'/?dryRun=1',headers:{authorization:'Bearer fixture-dry-run-secret'}},res);
  assert.equal(res.code,200);assert.equal(res.body.status,'validated');assert.equal(res.body.count,192);assert.equal(res.body.publishedAt,'2026-12-01');assert.equal(calls.length,1);
  for(const query of ['?dryRun=0','?dryRun=1&dryRun=1','?dryRun=1&other=1']){res=response();await reportRefreshHandler({method:'GET',url:'/'+query,headers:{authorization:'Bearer fixture-dry-run-secret'}},res);assert.equal(res.code,400);}
  res=response();await reportRefreshHandler({method:'GET',url:'/?dryRun=1',headers:{}},res);assert.equal(res.code,401);assert.equal(calls.length,1);
  process.env.MENU_INTELLIGENCE_REPORTS_ENABLED='false';res=response();await reportRefreshHandler({method:'GET',url:'/?dryRun=1',headers:{authorization:'Bearer fixture-dry-run-secret'}},res);assert.equal(res.body.status,'not-activated');assert.equal(calls.length,1);
 }finally{
  globalThis.fetch=previous.fetch;
  for(const [key,value] of Object.entries({CRON_SECRET:previous.secret,MENU_INTELLIGENCE_REPORTS_ENABLED:previous.flag,SUPABASE_URL:previous.url,SUPABASE_SERVICE_ROLE_KEY:previous.key})){if(value===undefined)delete process.env[key];else process.env[key]=value;}
 }
});
