import {test,expect} from '@playwright/test';

async function setup(page,{role='Experience',isAdmin=false,failures=1,status=503,rows=[]}={}) {
  let loads=0,writes=0,sessionId='isolated-load';
  await page.route('**/api/**',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(!url.pathname.endsWith('/ssmt'))return route.fulfill({json:{ok:true,records:[]}});
    const action=req.method()==='POST'?req.postDataJSON().action:url.searchParams.get('action');
    if(['save','command'].includes(action))writes++;
    if(action==='workspace'){
      loads++;
      if(loads<=failures)return route.fulfill({status,json:{ok:false,message:'Temporary workspace outage'}});
      return route.fulfill({json:{ok:true,revision:'1',quietSave:true,workspace:{menus:[{id:'recovered',name:'Recovered shared menu',type:'Core',phase:'Experience review',items:[]}],priceBook:[],modifierGroups:[],deletedMenuKeys:[],seedMenuTypeCorrectionsApplied:true}}});
    }
    return route.fulfill({json:({status:{ok:true,enabled:true},session:{ok:true,member:{id:sessionId,name:'Synthetic reviewer',role,isAdmin}},calendar:{ok:true,menus:[]}})[action]||{ok:true}});
  });
  await page.goto('/');
  if(rows.length)await page.evaluate(async rows=>{
    const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('ssmt-private-drafts-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('drafts',{keyPath:'id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    await new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');for(const row of rows)tx.objectStore('drafts').put(row);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
  },rows);
  await page.getByRole('button',{name:/open ssmt/i}).click();
  return {get loads(){return loads;},get writes(){return writes;},changeIdentity(){sessionId='changed-account';}};
}

for(const width of [1440,390])test(`Experience initial load recovers automatically at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});
  const backend=await setup(page);
  await expect(page.getByRole('status').filter({hasText:'Reconnecting to your shared workspace'})).toBeVisible();
  await page.screenshot({path:`.scratch/ssmt-load-reconnecting-${width}.png`});
  await expect(page.locator('[data-menu-name="Recovered shared menu"]')).toBeVisible({timeout:15000});
  expect(backend.loads).toBe(2);expect(backend.writes).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

const ownerKey=JSON.stringify(['isolated-load','Experience',false]);
const badDraft=(id='broken')=>({id,identityKey:ownerKey,format:'unrecognized-version',updatedAt:'2026-12-22T19:00:00Z',privateValue:'Unsynced exact MRN 000123.40'});
async function deviceRows(page){return page.evaluate(async()=>{
 const db=await new Promise((resolve,reject)=>{const req=indexedDB.open('ssmt-private-drafts-v1',1);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
 const rows=await new Promise((resolve,reject)=>{const req=db.transaction('drafts').objectStore('drafts').getAll();req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});db.close();return rows;
});}
async function backupAndConfirm(page){
 const recovery=page.getByRole('region',{name:'Device draft recovery'});
 await recovery.getByRole('button',{name:'Review device drafts',exact:true}).click();
 const pending=page.waitForEvent('download');await recovery.getByRole('button',{name:'Download private device backup',exact:true}).click();
 const {readFile}=await import('node:fs/promises');const file=await pending;
 const backup=JSON.parse(await readFile(await file.path(),'utf8'));
 await recovery.getByRole('checkbox').check();return {recovery,backup};
}
for(const width of [1440,390])test(`blocked raw draft can be backed up and set aside without shared writes at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});
 const foreign={...badDraft('foreign'),identityKey:JSON.stringify(['someone-else','Chef',false]),privateValue:'OTHER ACCOUNT'};
 const originals=[badDraft(),{id:'broken/edits',parentId:'broken',identityKey:ownerKey,format:'unknown-delta',changes:['exact private bytes']}];
 const backend=await setup(page,{failures:0,rows:[...originals,foreign]});
 await expect(page.getByText('Your workspace could not open safely',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Drafts & recovery',exact:true}).click();
 await expect(page.getByRole('button',{name:'Download private draft and history',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Close',exact:true}).click();
 const {recovery,backup}=await backupAndConfirm(page);expect(backup.records).toEqual(originals);expect(JSON.stringify(backup)).not.toContain('OTHER ACCOUNT');
 await recovery.getByRole('button',{name:'Cancel; keep drafts active'}).click();expect(await deviceRows(page)).toEqual([originals[0],originals[1],foreign]);
 const retry=await backupAndConfirm(page);
 await retry.recovery.getByRole('button',{name:'Set aside device drafts and open saved menus',exact:true}).click();
 await page.getByRole('button',{name:/open ssmt/i}).click();
 await expect(page.locator('[data-menu-name="Recovered shared menu"]')).toBeVisible();
 const rows=await deviceRows(page),archive=rows.find(row=>row.format==='ssmt-set-aside-drafts-v1');
 expect(archive.records).toEqual(originals);expect(archive.identityKey).toBeUndefined();expect(rows.find(row=>row.id==='foreign')).toEqual(foreign);expect(backend.writes).toBe(0);
 await page.getByRole('button',{name:'Drafts & recovery',exact:true}).click();await page.getByRole('button',{name:'Check retained device archives'}).click();
 await expect(page.getByRole('button',{name:/Download retained archive/})).toHaveCount(1);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('changed device records block set-aside instead of losing newer work',async({page})=>{
 const backend=await setup(page,{failures:0,rows:[badDraft()]});const {recovery}=await backupAndConfirm(page);
 await page.evaluate(async()=>{const req=indexedDB.open('ssmt-private-drafts-v1');await new Promise(resolve=>req.onsuccess=resolve);const db=req.result;const tx=db.transaction('drafts','readwrite');const row=tx.objectStore('drafts').get('broken');row.onsuccess=()=>tx.objectStore('drafts').put({...row.result,privateValue:'NEWER PRIVATE WORK'});await new Promise(resolve=>tx.oncomplete=resolve);db.close();});
 await recovery.getByRole('button',{name:'Set aside device drafts and open saved menus',exact:true}).click();
 await expect(recovery.getByRole('alert')).toContainText('Nothing was set aside');
 expect((await deviceRows(page))[0].privateValue).toBe('NEWER PRIVATE WORK');expect(backend.writes).toBe(0);
});
test('another tab lock prevents set-aside and preserves every raw record',async({page})=>{
 const original=badDraft();const backend=await setup(page,{failures:0,rows:[original]});const {recovery}=await backupAndConfirm(page);
 await page.evaluate(()=>new Promise(resolve=>{navigator.locks.request('ssmt-draft/broken',async()=>{resolve();await new Promise(release=>window.releaseDraftLock=release);});}));
 await recovery.getByRole('button',{name:'Set aside device drafts and open saved menus',exact:true}).click();
 await expect(recovery.getByRole('alert')).toContainText('open in another tab');expect(await deviceRows(page)).toEqual([original]);expect(backend.writes).toBe(0);
 await page.evaluate(()=>window.releaseDraftLock());
});
test('archive write failure aborts removals atomically',async({page})=>{
 const original=badDraft();const backend=await setup(page,{failures:0,rows:[original]});const {recovery}=await backupAndConfirm(page);
 await page.evaluate(()=>{const add=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(value,...args){if(value.format==='ssmt-set-aside-drafts-v1')throw new DOMException('Synthetic quota failure','QuotaExceededError');return add.call(this,value,...args);};});
 await recovery.getByRole('button',{name:'Set aside device drafts and open saved menus',exact:true}).click();
 await expect(recovery.getByRole('alert')).toContainText('quota failure');expect(await deviceRows(page)).toEqual([original]);expect(backend.writes).toBe(0);
});
test('account change blocks device backup and set-aside',async({page})=>{
 const original=badDraft();const backend=await setup(page,{failures:0,rows:[original]});const {recovery}=await backupAndConfirm(page);backend.changeIdentity();
 await recovery.getByRole('button',{name:'Set aside device drafts and open saved menus',exact:true}).click();
 await expect(recovery.getByRole('alert')).toContainText('account changed');expect(await deviceRows(page)).toEqual([original]);expect(backend.writes).toBe(0);
});
test('mixed ownership unit is never exported or set aside',async({page})=>{
 const rows=[badDraft(),{id:'broken/edits',parentId:'broken',identityKey:'another-account',privateValue:'foreign companion'}];
 const backend=await setup(page,{failures:0,rows});await page.getByRole('button',{name:'Review device drafts',exact:true}).click();
 await expect(page.getByRole('region',{name:'Device draft recovery'}).getByRole('alert')).toContainText('Nothing was set aside');
 await expect(page.getByRole('button',{name:'Download private device backup',exact:true})).toHaveCount(0);expect(await deviceRows(page)).toEqual(rows);expect(backend.writes).toBe(0);
});
test('malformed delta validation offers raw recovery instead of an untagged dead end',async({page})=>{
 const workspace={menus:[],priceBook:[],modifierGroups:[]},stamp={identityKey:ownerKey,updatedAt:'2026-12-22T19:00:00Z',generation:'g'};
 const rows=[{...stamp,id:'broken',format:'ssmt-checkpoint-v2',record:{base:workspace,draft:workspace}},{...stamp,id:'broken/checkpoint',parentId:'broken',format:'ssmt-generation-v2'},{...stamp,id:'broken/edits',parentId:'broken',format:'ssmt-edits-v2',changes:{malformed:true}}];
 const backend=await setup(page,{failures:0,rows});const {backup}=await backupAndConfirm(page);expect(backup.records).toEqual(rows);expect(backend.writes).toBe(0);
});
test('non-JSON array properties are retained and never silently dropped from backup',async({page})=>{
 const backend=await setup(page,{failures:0,rows:[badDraft()]});
 await page.evaluate(async()=>{const req=indexedDB.open('ssmt-private-drafts-v1');await new Promise(resolve=>req.onsuccess=resolve);const db=req.result;const tx=db.transaction('drafts','readwrite');const row=tx.objectStore('drafts').get('broken');row.onsuccess=()=>{const array=[];array.privateNote='EXTRA PRIVATE ARRAY PROPERTY';tx.objectStore('drafts').put({...row.result,unusual:array});};await new Promise(resolve=>tx.oncomplete=resolve);db.close();});
 await page.getByRole('button',{name:'Review device drafts',exact:true}).click();await expect(page.getByRole('region',{name:'Device draft recovery'}).getByRole('alert')).toContainText('arrays need administrator-assisted recovery');
 await expect(page.getByRole('button',{name:'Download private device backup',exact:true})).toHaveCount(0);
 expect(await page.evaluate(async()=>{const req=indexedDB.open('ssmt-private-drafts-v1');await new Promise(resolve=>req.onsuccess=resolve);const db=req.result;const row=await new Promise(resolve=>{const r=db.transaction('drafts').objectStore('drafts').get('broken');r.onsuccess=()=>resolve(r.result);});db.close();return row.unusual.privateNote;})).toBe('EXTRA PRIVATE ARRAY PROPERTY');expect(backend.writes).toBe(0);
});
test('Chef administrator can set aside a blocked device draft without a shared write',async({page})=>{
 const original={...badDraft(),identityKey:JSON.stringify(['isolated-load','Chef',true])};
 const backend=await setup(page,{role:'Chef',isAdmin:true,failures:0,rows:[original]});
 const {recovery,backup}=await backupAndConfirm(page);expect(backup.records).toEqual([original]);
 await page.screenshot({path:'.scratch/ssmt-blocked-draft-review-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:900});await page.screenshot({path:'.scratch/ssmt-blocked-draft-review-phone.png',fullPage:true});
 await recovery.getByRole('button',{name:'Set aside device drafts and open saved menus',exact:true}).click();await page.getByRole('button',{name:/open ssmt/i}).click();
 await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();await expect(page.locator('[data-menu-name="Recovered shared menu"]')).toBeVisible();
 expect((await deviceRows(page)).find(row=>row.format==='ssmt-set-aside-drafts-v1').records).toEqual([original]);expect(backend.writes).toBe(0);
});

test('several failed reads recover automatically without writing an empty workspace',async({page})=>{
  const backend=await setup(page,{failures:3});
  await expect(page.locator('[data-menu-name="Recovered shared menu"]')).toBeVisible({timeout:22000});
  expect(backend.loads).toBe(4);expect(backend.writes).toBe(0);
});

test('reconnect event resumes a failed initial load without duplicate requests',async({page})=>{
  const backend=await setup(page);
  await expect(page.getByText('Reconnecting to your shared workspace',{exact:true})).toBeVisible();
  await page.evaluate(()=>{for(let i=0;i<5;i++)window.dispatchEvent(new Event('online'));});
  await expect(page.locator('[data-menu-name="Recovered shared menu"]')).toBeVisible();
  expect(backend.loads).toBe(2);expect(backend.writes).toBe(0);
});

test('access denial stops automatic workspace retries',async({page})=>{
  const backend=await setup(page,{failures:100,status:403});
  await expect(page.getByText('Workspace access needs attention',{exact:true})).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  expect(backend.loads).toBe(1);expect(backend.writes).toBe(0);
});

test('device draft storage failure remains actionable instead of claiming reconnection',async({page})=>{
  await page.addInitScript(()=>{indexedDB.open=()=>{throw new Error('Device draft storage unavailable');};});
  const backend=await setup(page,{failures:0});
  await expect(page.getByText('Your workspace could not open safely',{exact:true})).toBeVisible();
  await expect(page.getByText(/Device draft storage unavailable/)).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event('online')));
  expect(backend.loads).toBe(1);expect(backend.writes).toBe(0);
});
