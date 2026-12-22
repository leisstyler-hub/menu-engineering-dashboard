import {cpSync,mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const output=resolve(process.argv[2]||'.vercel/output');
const fixture=resolve('tests/fixtures/shipping-report-2026-12-01.pdf');
const names=['market-trends','market-trends-refresh','market-reports','market-reports-refresh'];
const check=String.raw`
 import {registerHooks} from 'node:module';
 import {fileURLToPath,pathToFileURL} from 'node:url';
 import {resolve,relative,isAbsolute} from 'node:path';
 import {readFileSync} from 'node:fs';
 import assert from 'node:assert/strict';
 const [root,name,fixture]=process.argv.slice(1);
 registerHooks({resolve(specifier,context,nextResolve){
  const result=nextResolve(specifier,context);
  if(result.url.startsWith('file:')){const path=relative(root,fileURLToPath(result.url));if(path.startsWith('..')||isAbsolute(path))throw Error('Dependency escaped packaged function: '+specifier);}
  return result;
 },load(url,context,nextLoad){if(url.endsWith('.node'))throw Error('Native binaries unavailable in text-only verification');return nextLoad(url,context);}});
 globalThis.fetch=()=>{throw Error('Artifact verification blocks network');};
 delete process.env.MENU_INTELLIGENCE_REPORTS_ENABLED;delete process.env.MENU_INTELLIGENCE_DAILY_REFRESH_ENABLED;delete process.env.CRON_SECRET;
 delete process.env.SUPABASE_SERVICE_ROLE_KEY;delete process.env.SUPABASE_SECRET_KEY;
 const {default:handler}=await import(pathToFileURL(resolve(root,'api/'+name+'.js')));
 const res={code:200,headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
 await handler({method:'GET',url:'/',headers:{}},res);
 if(name.endsWith('-refresh'))assert.equal(res.code,401);
 else {assert.equal(res.code,200);if(name==='market-trends')assert(res.body.ok);else assert(res.body.releases.length);}
 if(name==='market-trends'||name==='market-trends-refresh'){
  const {parseErsOutlook}=await import(pathToFileURL(resolve(root,'api/_lib/marketSources.js')));
  const csv='Producer Price Index item,Attribute,Unit,Value\nBeef,Midpoint of forecast interval 2026,Percent change,3';
  assert.equal(parseErsOutlook(csv,'2026-12-01')[0].midpoint,3);
 }
 if(name==='market-reports-refresh'){
  const {collectShippingReport}=await import(pathToFileURL(resolve(root,'scripts/lib/shippingReportCollector.mjs')));
  const bytes=readFileSync(fixture);
  const report=await collectShippingReport({fetchImpl:async()=>new Response(bytes),now:'2026-12-08T00:00:00Z'});
  assert.equal(report.rows.length,192);assert.equal(report.publishedAt,'2026-12-01');
  assert.equal(report.contentHash,'3696943fc0f109e1df1d3f0ae5074fb8bdeaa10179558c724adc869d1fd34d83');
  process.env.MENU_INTELLIGENCE_REPORTS_ENABLED='true';process.env.CRON_SECRET='fixture-artifact-secret';
  globalThis.fetch=async url=>{assert.equal(String(url),'https://www.ams.usda.gov/mnreports/fvwtrds.pdf');return new Response(bytes);};
  const preview={...res};await handler({method:'GET',url:'/?dryRun=1',headers:{authorization:'Bearer fixture-artifact-secret'}},preview);assert.equal(preview.code,200);assert.equal(preview.body.status,'validated');assert.equal(preview.body.count,192);
 }
 console.log(JSON.stringify({function:name,status:res.code,isolated:true}));
`;
const directory=mkdtempSync(join(tmpdir(),'culinary-mi-artifact-'));
try{
 for(const name of names){
  const source=join(output,'functions','api',name+'.func');if(!existsSync(source))throw Error('Missing function artifact '+name);
  const target=join(directory,name);cpSync(source,target,{recursive:true,dereference:true});
  const result=spawnSync(process.execPath,['--input-type=module','-e',check,target,name,fixture],{cwd:directory,env:{...process.env,NODE_PATH:''},encoding:'utf8',timeout:30000});
  if(result.status!==0)throw Error(name+' artifact failed: '+(result.stderr||result.error?.message||result.stdout).slice(-4000));
  console.log(result.stdout.trim());
 }
 console.log('All four Menu Intelligence functions passed isolated artifact checks with network blocked.');
}finally{rmSync(directory,{recursive:true,force:true});}
