import {test,expect} from '@playwright/test';
import {decodeSaveWorkspace} from '../../lib/ssmtSaveTransport.js';
import {mergeWorkspaceChanges,expandChanges,validateCommandGuards} from '../../src/features/ssmt/ssmtQuietMerge.js';
import {gzipSync} from 'node:zlib';
const fixture=()=>({menus:['A','B'].map(id=>({id,name:`Quiet ${id}`,type:'Core',phase:'Culinary draft',items:[{id:`item-${id}`,label:`DISH ${id}`,name:`DISH ${id}`,mrn:`000${id==='A'?'123.10':'456'}`,description:`Original ${id}`,modifierGroups:[],seaPrice:0}]})),modifierGroups:[],priceBook:[],deletedMenuKeys:[],priceBookArchives:[],seedMenuTypeCorrectionsApplied:true});
function server(initial=fixture()){
 let shared=initial,revision=1,lost=false,hold=null,commands=0,offline=false,enabled=true;const receipts=new Map();
 const reply=extra=>({ok:true,workspaceEncoding:'gzip-base64-json-v1',compressedWorkspace:gzipSync(JSON.stringify(shared)).toString('base64'),revision:String(revision),...extra});
 return {get shared(){return shared;},get commands(){return commands;},get receipts(){return receipts.size;},setEnabled(value){enabled=value;},setOffline(value){offline=value;},loseNext(){lost=true;},holdNext(){return new Promise(resolve=>hold=resolve);},async attach(page,id='chef'){
  await page.route('**/api/**',async route=>{
   const req=route.request(),url=new URL(req.url());if(!url.pathname.endsWith('/ssmt'))return route.fulfill({json:{ok:true,records:[]}});
   const body=req.method()==='POST'?req.postDataJSON():null,action=body?.action||url.searchParams.get('action');
   if(offline&&['workspace','command'].includes(action))return route.abort('failed');
   if(action==='workspace')return route.fulfill({json:reply({quietSave:enabled})});
   if(action==='command'){
    if(!enabled)return route.fulfill({status:503,json:{ok:false,message:'Background collaboration is not activated. Your draft remains protected on this device.'}});
    commands++;let result=receipts.get(body.commandId);
    if(!result){
     const changes=expandChanges(decodeSaveWorkspace(body));validateCommandGuards(changes);
     const merged=mergeWorkspaceChanges(shared,changes);
     if(merged.conflicts.length)return route.fulfill({status:409,json:{...reply({conflicts:merged.conflicts}),ok:false,message:'Both versions are retained.'}});
     shared=merged.workspace;shared.updatedAt=new Date().toISOString();revision++;result=reply({commandId:body.commandId,committedAt:shared.updatedAt});receipts.set(body.commandId,result);
    }
    if(lost){lost=false;return route.abort('failed');}
    if(hold){const notify=hold;hold=null;await new Promise(release=>notify(release));}
    return route.fulfill({json:result});
   }
   return route.fulfill({json:({status:{ok:true,enabled:true},calendar:{ok:true,menus:[]},session:{ok:true,member:{id,role:'Chef',isAdmin:false,name:'Synthetic Chef'}}})[action]||{ok:true}});
  });
 }};
}
async function open(page,name='Quiet A'){
 await page.goto('/');await page.getByRole('button',{name:/open ssmt/i}).click();await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();await page.locator(`[data-menu-name="${name}"]`).click();await expect(page.locator('textarea[aria-label="Description"]').first()).toBeVisible();
}
async function protectedDraft(page,text){
 await expect.poll(()=>page.evaluate(async text=>{
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('ssmt-private-drafts-v1');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  const rows=await new Promise((resolve,reject)=>{const r=db.transaction('drafts').objectStore('drafts').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return rows.some(r=>(r.record?.draft||r.draft)?.menus?.some(m=>m.items?.some(i=>i.description===text))||(r.format==='ssmt-edits-v2'&&rows.some(p=>p.id===r.parentId&&p.generation===r.generation)&&r.changes?.some(c=>c.path.at(-1)==='description'&&c.after?.value===text)));
 },text)).toBe(true);
}
test('a newer item lock blocks a stale MRN save and exports the exact unsent value',async({page})=>{
 const backend=server();await backend.attach(page);await open(page);
 await page.getByRole('textbox',{name:'MRN for DISH A',exact:true}).fill('000999.00');
 backend.shared.menus[0].items[0].lockedForCentric=true;
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Review competing changes'});await expect(dialog).toContainText('item lock');
 expect(backend.shared.menus[0].items[0].mrn).toBe('000123.10');expect(backend.shared.menus[0].items[0].lockedForCentric).toBe(true);
 const downloadPromise=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download private draft before choosing',exact:true}).click();const download=await downloadPromise;
 const {readFile}=await import('node:fs/promises');const exported=JSON.parse(await readFile(await download.path(),'utf8'));
 expect(JSON.stringify(exported)).toContain('000999.00');await expect(page.getByRole('textbox',{name:'MRN for DISH A',exact:true})).toHaveValue('000999.00');
});

test('linked conflict names its dependency and allows private export without discarding work',async({page})=>{
 const backend=server();await backend.attach(page);await open(page);
 await page.getByLabel('Description',{exact:true}).first().fill('private description to retain');
 backend.shared.menus[0].items[0].lockedForCentric=true;
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Review competing changes'});
 await expect(dialog).toContainText('Quiet A / item lock');
 await expect(dialog).toContainText('not sent to the team');
 const reportDownload=page.waitForEvent('download');await dialog.getByRole('button',{name:'Download draft & prepare email'}).click();await reportDownload;
 const reportLink=dialog.getByRole('link',{name:'Open prepared email to Tyler'});const href=await reportLink.getAttribute('href');
 expect(href).toContain('mailto:tyler.leiss@compass-usa.com');expect(decodeURIComponent(href)).toContain('Attach the private JSON');expect(decodeURIComponent(href)).not.toContain('private description to retain');
 const download=page.waitForEvent('download');
 await dialog.getByRole('button',{name:'Download private draft before choosing'}).click();
 const exported=await download;expect(exported.suggestedFilename()).toMatch(/^SSMT_PRIVATE_DRAFT_/);
 await dialog.getByRole('button',{name:'Keep both for later'}).click();
 await expect(page.getByLabel('Description',{exact:true}).first()).toHaveValue('private description to retain');
 expect(backend.shared.menus[0].items[0].description).toBe('Original A');
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await dialog.getByRole('button',{name:'Use shared version; retain my draft'}).click();
 await page.getByRole('button',{name:'Drafts & recovery',exact:true}).click();
 const recovery=page.getByRole('dialog',{name:'Drafts and recovery'});
 await expect(recovery.locator('pre')).toHaveCount(0);
 await recovery.locator('summary').filter({hasText:/^Retained /}).first().click();
 await expect(recovery.locator('pre')).toHaveCount(0);
 await recovery.locator('summary').filter({hasText:/^Quiet A/}).click();
 await expect(recovery.locator('pre')).toContainText('private description to retain');
});
test('two separate browser sessions add modifiers to different menus and save without a conflict',async({browser,baseURL})=>{
 const a=await browser.newContext({baseURL}),b=await browser.newContext({baseURL});
 try{
  const first=await a.newPage(),second=await b.newPage(),backend=server();await backend.attach(first,'first');await backend.attach(second,'second');
  await open(first,'Quiet A');await open(second,'Quiet B');
  for(const [page,name,mrn] of [[first,'First private group','00001.10'],[second,'Second private group','00002.20']]){
   await page.getByRole('button',{name:/View modifiers Mods/}).click();
   const dialog=page.getByRole('dialog',{name:'Modifier detail',exact:true});
   await dialog.getByRole('button',{name:'Add modifier group',exact:true}).click();
   await dialog.getByLabel('Modifier group name',{exact:true}).fill(name);
   await dialog.getByRole('button',{name:'Add modifier item line',exact:true}).click();
   await dialog.getByLabel('Modifier MRN',{exact:true}).first().fill(mrn);
  }
  await first.getByRole('button',{name:'Save modifiers',exact:true}).click();await expect.poll(()=>backend.shared.modifierGroups.length).toBe(1);
  await second.getByRole('button',{name:'Save modifiers',exact:true}).click();await expect.poll(()=>backend.shared.modifierGroups.length).toBe(2);
  expect(backend.shared.modifierGroups.map(g=>g.choices[0].mrn)).toEqual(['00001.10','00002.20']);
  expect(backend.shared.menus[0].items[0].modifierGroups).toEqual([backend.shared.modifierGroups[0].id]);
  expect(backend.shared.menus[1].items[0].modifierGroups).toEqual([backend.shared.modifierGroups[1].id]);
  await expect(first.getByRole('dialog',{name:'Review competing changes'})).toHaveCount(0);await expect(second.getByRole('dialog',{name:'Review competing changes'})).toHaveCount(0);
  await open(first,'Quiet B');await first.getByRole('button',{name:/View modifiers Mods/}).click();await expect(first.getByLabel('Modifier MRN',{exact:true}).first()).toHaveValue('00002.20');
 }finally{await a.close();await b.close();}
});
for(const width of [1440,390]){
 test(`two active accounts save independent menus without data loss at ${width}px`,async({page,context})=>{
  await page.setViewportSize({width,height:900});const backend=server();await backend.attach(page,'leo');const other=await context.newPage();await backend.attach(other,'tyler');
  await open(page);await open(other,'Quiet B');await page.getByLabel('Description',{exact:true}).first().fill('leo description');await other.getByLabel('Description',{exact:true}).first().fill('tyler description');
  await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('leo description');await other.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
  await expect.poll(()=>backend.shared.menus[1].items[0].description).toBe('tyler description');expect(backend.shared.menus[0].items[0].description).toBe('leo description');expect(backend.shared.menus[0].items[0].mrn).toBe('000123.10');expect(backend.shared.menus[0].items[0].seaPrice).toBe(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`.scratch/quiet-save-${width}.png`});await other.close();
 });
 test(`same-field conflict is focused and user choice saves at ${width}px`,async({page,context})=>{
  await page.setViewportSize({width,height:900});const backend=server();await backend.attach(page,'leo');const other=await context.newPage();await backend.attach(other,'tyler');await open(page);await open(other);
  await page.getByLabel('Description',{exact:true}).first().fill('leo choice');await other.getByLabel('Description',{exact:true}).first().fill('tyler choice');
  await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('leo choice');await other.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
  const dialog=other.getByRole('dialog',{name:'Review competing changes'});await expect(dialog).toBeVisible();await expect(dialog).toContainText('leo choice');await expect(dialog).toContainText('tyler choice');await dialog.getByRole('radio',{name:/My change/}).check();await dialog.getByRole('button',{name:'Use selected versions'}).click();await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('tyler choice');await expect(other.getByTestId('ssmt-workspace-sync')).toContainText('Saved');await other.close();
 });
}
test('closing an unsaved tab restores protected draft automatically and preserves another active tab',async({page,context})=>{
 const backend=server();await backend.attach(page);const other=await context.newPage();await backend.attach(other);await open(page);await open(other,'Quiet B');
 await page.getByLabel('Description',{exact:true}).first().fill('recovered after close');await protectedDraft(page,'recovered after close');await other.getByLabel('Description',{exact:true}).first().fill('other active draft');await protectedDraft(other,'other active draft');await page.close();
 const reopened=await context.newPage();await backend.attach(reopened);await open(reopened);await expect(reopened.getByLabel('Description',{exact:true}).first()).toHaveValue('recovered after close');await expect(other.getByLabel('Description',{exact:true}).first()).toHaveValue('other active draft');expect(backend.commands).toBe(0);
 await reopened.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('recovered after close');expect(backend.shared.menus[1].items[0].description).toBe('Original B');await other.close();
});
test('lost acknowledgment retries without duplicates and never calls newer edits Saved',async({page})=>{
 const backend=server();await backend.attach(page);await open(page);await page.getByLabel('Description',{exact:true}).first().fill('first submission');backend.loseNext();await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();await expect.poll(()=>backend.commands).toBe(1);
 await page.getByLabel('Description',{exact:true}).first().fill('newer pending');const released=backend.holdNext();await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();const release=await released;release();await expect(page.getByTestId('ssmt-workspace-sync').locator('span').first()).toHaveText('Saving pending changes');await expect(page.getByLabel('Description',{exact:true}).first()).toHaveValue('newer pending');
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('newer pending');await expect(page.getByTestId('ssmt-workspace-sync')).toContainText('Saved');
});
test('offline reopening resumes the protected draft and syncs automatically after reconnect',async({page,context})=>{
 const backend=server();await backend.attach(page);await open(page);await page.getByLabel('Description',{exact:true}).first().fill('offline protected');await protectedDraft(page,'offline protected');await page.close();backend.setOffline(true);
 const reopened=await context.newPage();await backend.attach(reopened);await open(reopened);await expect(reopened.getByLabel('Description',{exact:true}).first()).toHaveValue('offline protected');await expect(reopened.getByTestId('ssmt-workspace-sync').locator('span').first()).not.toHaveText('Saved');backend.setOffline(false);await reopened.evaluate(()=>window.dispatchEvent(new Event('online')));await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('offline protected');await expect(reopened.getByTestId('ssmt-workspace-sync')).toContainText('Saved');
});
test('a different account cannot recover another account private draft',async({page,context})=>{
 const backend=server();await backend.attach(page,'leo');await open(page);await page.getByLabel('Description',{exact:true}).first().fill('private leo');await protectedDraft(page,'private leo');await page.close();const other=await context.newPage();await backend.attach(other,'tyler');await open(other);await expect(other.getByLabel('Description',{exact:true}).first()).toHaveValue('Original A');await other.close();const recovered=await context.newPage();await backend.attach(recovered,'leo');await open(recovered);await expect(recovered.getByLabel('Description',{exact:true}).first()).toHaveValue('private leo');
});
test('device quota failure blocks save and never claims the edits are protected',async({page})=>{
 const backend=server();await backend.attach(page);await open(page);await page.evaluate(()=>{IDBObjectStore.prototype.put=function(){throw new DOMException('Synthetic quota failure','QuotaExceededError');};});await page.getByLabel('Description',{exact:true}).first().fill('must stay visible');await expect(page.getByRole('alert')).toContainText('Automatic draft protection failed');await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();expect(backend.commands).toBe(0);await expect(page.getByLabel('Description',{exact:true}).first()).toHaveValue('must stay visible');await expect(page.getByTestId('ssmt-workspace-sync').locator('span').first()).not.toHaveText('Saved');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Download draft & prepare email'}).click();const file=await download;
 const {readFile}=await import('node:fs/promises');const exported=JSON.parse(await readFile(await file.path(),'utf8'));
 expect(exported.workspace.menus[0].items[0].description).toBe('must stay visible');
 const href=await page.getByRole('link',{name:'Open prepared email to Tyler'}).getAttribute('href');expect(decodeURIComponent(href)).not.toContain('must stay visible');
});

test('activation pause retains an ambiguous save and later edits across reopening',async({page,context})=>{
 const backend=server();await backend.attach(page);await open(page);
 await page.getByLabel('Description',{exact:true}).first().fill('committed before lost response');await protectedDraft(page,'committed before lost response');
 backend.loseNext();await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>backend.receipts).toBe(1);
 backend.setEnabled(false);
 await page.getByLabel('Description',{exact:true}).first().fill('later protected edit');await protectedDraft(page,'later protected edit');
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect(page.getByTestId('ssmt-workspace-sync').locator('span').first()).not.toHaveText('Saved');
 await page.close();const paused=await context.newPage();await backend.attach(paused);await open(paused);
 await expect(paused.getByLabel('Description',{exact:true}).first()).toHaveValue('later protected edit');
 await expect(paused.getByTestId('ssmt-workspace-sync').locator('span').first()).not.toHaveText('Saved');
 await protectedDraft(paused,'later protected edit');await paused.close();backend.setEnabled(true);
 const resumed=await context.newPage();await backend.attach(resumed);await open(resumed);
 await expect(resumed.getByLabel('Description',{exact:true}).first()).toHaveValue('later protected edit');
 expect(backend.receipts).toBe(1);
 await resumed.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('later protected edit');
 await expect(resumed.getByTestId('ssmt-workspace-sync').locator('span').first()).toHaveText('Saved');
 expect(backend.receipts).toBe(2);expect(backend.shared.menus[0].items[0].mrn).toBe('000123.10');expect(backend.shared.menus[0].items[0].seaPrice).toBe(0);
});

test('disabled collaboration without a prior journal keeps the legacy editor and creates no draft database',async({page})=>{
 const backend=server();backend.setEnabled(false);await backend.attach(page);await open(page);
 await expect(page.getByLabel('Description',{exact:true}).first()).toHaveValue('Original A');
 expect(await page.evaluate(async()=>(await indexedDB.databases()).some(db=>db.name==='ssmt-private-drafts-v1'))).toBe(false);
});

test('activation pause never exposes another account protected draft',async({page,context})=>{
 const backend=server();await backend.attach(page,'leo');await open(page);
 await page.getByLabel('Description',{exact:true}).first().fill('private paused leo');await protectedDraft(page,'private paused leo');await page.close();
 backend.setEnabled(false);const other=await context.newPage();await backend.attach(other,'tyler');await open(other);
 await expect(other.getByLabel('Description',{exact:true}).first()).toHaveValue('Original A');await other.close();
 const owner=await context.newPage();await backend.attach(owner,'leo');await open(owner);
 await expect(owner.getByLabel('Description',{exact:true}).first()).toHaveValue('private paused leo');
 await expect(owner.getByTestId('ssmt-workspace-sync').locator('span').first()).not.toHaveText('Saved');
});

for(const menuIndex of [0,101])for(const width of [1440,390])test(`large workspace typing and touch remain responsive and protected at ${width}px in menu ${menuIndex}`,async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,viewport:{width,height:900},hasTouch:true});
 const page=await context.newPage(),initial=fixture();
 try{
 initial.menus=Array.from({length:102},(_,m)=>({...initial.menus[0],id:`large-${m}`,name:`Large ${m}`,items:Array.from({length:25},(_,i)=>({...initial.menus[0].items[0],id:`large-${m}-${i}`,mrn:`000${m}.${i}`,description:'Synthetic description '.repeat(12),notes:'Synthetic option '.repeat(22)}))}));
 initial.modifierGroups=Array.from({length:100},(_,g)=>({id:`group-${g}`,name:`Synthetic group ${g}`,choices:Array.from({length:25},(_,i)=>({id:`choice-${g}-${i}`,label:`Synthetic choice ${i}`,mrn:`000${g}.${i}`,price:'1.00',description:'Synthetic modifier description '.repeat(20),notes:'Synthetic option '.repeat(22)}))}));
 const backend=server(initial);await backend.attach(page);await open(page,`Large ${menuIndex}`);
 const input=page.locator('textarea[aria-label="Description"]').first();await input.tap();
 await page.evaluate(()=>{
  window.inputFrames=[];
  document.addEventListener('input',()=>{const start=performance.now();requestAnimationFrame(()=>window.inputFrames.push(performance.now()-start));},true);
 });
 await input.press('ControlOrMeta+A');await input.pressSequentially('typing stays responsive',{delay:35});
 await protectedDraft(page,'typing stays responsive');
 const frames=await page.evaluate(()=>window.inputFrames);
 const median=frames.sort((a,b)=>a-b)[Math.floor(frames.length/2)];
 console.log(JSON.stringify({width,menuIndex,fixtureBytes:JSON.stringify(initial).length,inputFrames:frames.length,medianInputToFrameMs:median,p95InputToFrameMs:frames[Math.floor((frames.length-1)*.95)],maxInputToFrameMs:frames.at(-1)}));
 expect(frames.length).toBeGreaterThan(15);expect(median).toBeLessThan(10);
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).tap();
 await expect.poll(()=>backend.shared.menus[menuIndex].items[0].description).toBe('typing stays responsive');
 expect(backend.shared.menus[101].items[24].mrn).toBe('000101.24');
 const expected=structuredClone(initial.menus);expected[menuIndex].items[0].description='typing stays responsive';expect(backend.shared.menus).toEqual(expected);
 expect(backend.shared.modifierGroups).toEqual(initial.modifierGroups);
 await page.reload();await page.getByRole('button',{name:/open ssmt/i}).click();await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();await page.locator(`[data-menu-name="Large ${menuIndex}"]`).click();await expect(page.locator('textarea[aria-label="Description"]').first()).toHaveValue('typing stays responsive');
 }finally{await context.close();}
});


// Use the production modules with native browser IndexedDB, isolated from app data.
test('native journal captures queued draft snapshots immediately and storage failure blocks saves',async({page})=>{
 const {readFile}=await import('node:fs/promises');
 const modules=['ssmtDraftJournal.js','ssmtQuietSession.js','ssmtQuietMerge.js','ssmtSaveDependencies.js','ssmtAudit.js'];
 for(const name of modules)await page.route(`**/__ssmt-test/${name}`,async route=>route.fulfill({contentType:'text/javascript',body:await readFile(new URL(`../../src/features/ssmt/${name}`,import.meta.url),'utf8')}));
 const backend=server();await backend.attach(page);await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {openDraftJournal}=await import('/__ssmt-test/ssmtDraftJournal.js');
  const {QuietSaveSession}=await import('/__ssmt-test/ssmtQuietSession.js');
  const journal=await openDraftJournal({id:'native-regression',role:'Chef',isAdmin:false});
  let requests=0;
  const session=new QuietSaveSession({identity:{id:'native-regression'},journal,request:async()=>{requests++;throw Error('must not send');}});
  await session.initialize({menus:[{id:'m',name:'initial',items:[]}],priceBook:[],modifierGroups:[]},'base');
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('ssmt-private-drafts-v1');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  const read=()=>new Promise((resolve,reject)=>{const r=db.transaction('drafts').objectStore('drafts').get(journal.id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
  session.draft.menus[0].name='first queued draft';
  session.resolvedDrafts.push({draft:'first history'});
  const first=session.protect(),firstSnapshot=read();
  session.draft.menus[0].name='second queued draft';
  session.resolvedDrafts.push({draft:'second history'});
  const second=session.protect();
  await Promise.all([first,second]);
  const earlier=await firstSnapshot,latest=await read();
  const originalPut=IDBObjectStore.prototype.put;
  let failed=false,tagged=false;
  try{
   IDBObjectStore.prototype.put=function(){throw new DOMException('synthetic quota failure','QuotaExceededError');};
   try{await session.save();}catch(error){failed=true;tagged=error.draftProtectionFailed===true;}
  }finally{IDBObjectStore.prototype.put=originalPut;db.close();await session.close();}
  return {earlierName:earlier.record.draft.menus[0].name,earlierHistory:earlier.record.resolvedDrafts.length,latestName:latest.record.draft.menus[0].name,latestHistory:latest.record.resolvedDrafts.length,failed,tagged,requests};
 });
 expect(result).toEqual({earlierName:'first queued draft',earlierHistory:1,latestName:'second queued draft',latestHistory:2,failed:true,tagged:true,requests:0});
});

test('incremental journal durably recovers cumulative edits and blocks stale generations',async({page})=>{
 const {readFile}=await import('node:fs/promises');
 for(const name of ['ssmtDraftJournal.js','ssmtQuietMerge.js','ssmtSaveDependencies.js','ssmtAudit.js'])await page.route(`**/__ssmt-test/${name}`,async route=>route.fulfill({contentType:'text/javascript',body:await readFile(new URL(`../../src/features/ssmt/${name}`,import.meta.url),'utf8')}));
 const backend=server();await backend.attach(page);await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {openDraftJournal}=await import('/__ssmt-test/ssmtDraftJournal.js');
  const identity={id:'incremental-native',role:'Chef',isAdmin:false};
  const journal=await openDraftJournal(identity);
  const base={menus:[{id:'m',name:'initial',items:[{id:'i',mrn:'000123'}]}],priceBook:[],modifierGroups:[]};
  const record={base,draft:structuredClone(base),pending:null,revision:'r',recoveryConflicts:[],resolvedDrafts:[]};
  await journal.put(record);
  if(!journal.edit)throw Error('Missing incremental edit writer');
  const first={...record,draft:structuredClone(base)};first.draft.menus[0].name='first';const a=journal.edit(first);
  const second={...record,draft:structuredClone(base)};second.draft.menus[0].name='latest';const b=journal.edit(second);second.draft.menus[0].name='caller mutation';
  await Promise.all([a,b]);
  const db=await new Promise(resolve=>{const r=indexedDB.open('ssmt-private-drafts-v1');r.onsuccess=()=>resolve(r.result);});
  const rows=await new Promise(resolve=>{const r=db.transaction('drafts').objectStore('drafts').getAll();r.onsuccess=()=>resolve(r.result);});
  const parent=rows.find(r=>r.id===journal.id),delta=rows.find(r=>r.parentId===journal.id&&r.format==='ssmt-edits-v2');
  const oldReaderStops=!parent.base&&!parent.draft;
  const small=JSON.stringify(delta).length<1500;
  await journal.close();
  const recovered=await openDraftJournal(identity);
  const name=recovered.recovered[0].draft.menus[0].name;
  const mrn=recovered.recovered[0].draft.menus[0].items[0].mrn;
  await recovered.removeRecovered();await recovered.close();db.close();
  return {name,mrn,oldReaderStops,small};
 });
 expect(result).toEqual({name:'latest',mrn:'000123',oldReaderStops:true,small:true});
});

test('oversized cumulative edits remain recoverable through a full checkpoint',async({page})=>{
 const {readFile}=await import('node:fs/promises');
 for(const name of ['ssmtDraftJournal.js','ssmtQuietMerge.js','ssmtSaveDependencies.js','ssmtAudit.js'])await page.route(`**/__ssmt-test/${name}`,async route=>route.fulfill({contentType:'text/javascript',body:await readFile(new URL(`../../src/features/ssmt/${name}`,import.meta.url),'utf8')}));
 const backend=server();await backend.attach(page);await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {openDraftJournal}=await import('/__ssmt-test/ssmtDraftJournal.js');
  const identity={id:'large-recovery',role:'Chef',isAdmin:false},journal=await openDraftJournal(identity);
  const base={menus:Array.from({length:201},(_,m)=>({id:`m${m}`,items:Array.from({length:100},(_,i)=>({id:`i${i}`,description:'old',mrn:`000${m}.${i}`}))})),priceBook:[],modifierGroups:[]};
  const record={base,draft:base,pending:null,revision:'r',recoveryConflicts:[],resolvedDrafts:[]};await journal.put(record);
  const draft=structuredClone(base);for(const menu of draft.menus)for(const item of menu.items)item.description='new';
  await journal.edit({...record,draft});await journal.close();
  const reopened=await openDraftJournal(identity);
  const restored=reopened.recovered[0].draft;
  await reopened.close();return {count:restored.menus.flatMap(m=>m.items).filter(i=>i.description==='new').length,mrn:restored.menus[200].items[99].mrn};
 });
 expect(result).toEqual({count:20100,mrn:'000200.99'});
});

test('actual legacy reader refuses new drafts and an already-open legacy session stays isolated',async({page})=>{
 const {readFile}=await import('node:fs/promises');
 for(const name of ['ssmtDraftJournal.js','ssmtQuietSession.js','ssmtQuietMerge.js','ssmtSaveDependencies.js','ssmtAudit.js'])await page.route(`**/__ssmt-test/${name}`,async route=>route.fulfill({contentType:'text/javascript',body:await readFile(new URL(`../../src/features/ssmt/${name}`,import.meta.url),'utf8')}));
 await page.route('**/__ssmt-test/legacy.js',async route=>route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../fixtures/ssmtDraftJournal-8016ce0.js',import.meta.url),'utf8')}));
 const backend=server();await backend.attach(page);await page.goto('/');
 const result=await page.evaluate(async()=>{
  const {openDraftJournal}=await import('/__ssmt-test/ssmtDraftJournal.js');
  const {openDraftJournal:legacy}=await import('/__ssmt-test/legacy.js');
  const {QuietSaveSession}=await import('/__ssmt-test/ssmtQuietSession.js');
  const identity={id:'mixed-version',role:'Chef',isAdmin:false};
  const base={menus:[{id:'m',name:'base',items:[{id:'i',mrn:'000123'}]}],priceBook:[],modifierGroups:[]};
  const record={base,draft:base,pending:null,revision:'r',recoveryConflicts:[],resolvedDrafts:[]};
  const older=await legacy(identity);await older.put(record);
  const modern=await openDraftJournal(identity);const activeExcluded=modern.recovered.length===0;
  await modern.put(record);await modern.edit({...record,draft:{...base,menus:[{...base.menus[0],name:'modern latest'}]}});
  await modern.close();
  // The old tab keeps writing only its own locked row after the newer version opens.
  await older.put({...record,draft:{...base,menus:[{...base.menus[0],name:'legacy latest'}]}});await older.close();
  const db=await new Promise(resolve=>{const r=indexedDB.open('ssmt-private-drafts-v1');r.onsuccess=()=>resolve(r.result);});
  const all=()=>new Promise(resolve=>{const r=db.transaction('drafts').objectStore('drafts').getAll();r.onsuccess=()=>resolve(r.result);});
  const before=JSON.stringify(await all());const oldReader=await legacy(identity);let sends=0,rejected=false;
  const oldSession=new QuietSaveSession({identity,journal:oldReader,request:async()=>{sends++;throw Error('must not send');}});
  try{await oldSession.initialize(base,'r');}catch(error){rejected=/retained/.test(error.message);}
  await oldSession.close();const retained=before===JSON.stringify(await all());db.close();
  const recovered=await openDraftJournal(identity);const names=recovered.recovered.map(r=>r.draft.menus[0].name).sort();
  await recovered.close();return {activeExcluded,rejected,retained,sends,names};
 });
 expect(result).toEqual({activeExcluded:true,rejected:true,retained:true,sends:0,names:['legacy latest','modern latest']});
});

test('large native pricing and modifier edits use small immediately captured recovery records',async({page,context})=>{
 const {readFile}=await import('node:fs/promises');
 for(const name of ['ssmtDraftJournal.js','ssmtQuietMerge.js','ssmtSaveDependencies.js','ssmtAudit.js'])await page.route(`**/__ssmt-test/${name}`,async route=>route.fulfill({contentType:'text/javascript',body:await readFile(new URL(`../../src/features/ssmt/${name}`,import.meta.url),'utf8')}));
 const backend=server();await backend.attach(page);await page.goto('/');
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 const result=await page.evaluate(async()=>{
  const {openDraftJournal}=await import('/__ssmt-test/ssmtDraftJournal.js');
  const identity={id:'pricing-native',role:'Chef',isAdmin:false},j=await openDraftJournal(identity);
  const base={menus:[{id:'m',items:[{id:'i',mrn:'000123',notes:'x'.repeat(4737000)}]}],priceBook:[{id:'p',price:'1.00'}],modifierGroups:[{id:'g',choices:[{id:'c',mrn:'0009',price:'0.50'}]}]};
  const record={base,draft:base,pending:null,revision:'r',recoveryConflicts:[],resolvedDrafts:[]};await j.put(record);
  const timings=[];let draft={...base,priceBook:[{...base.priceBook[0],price:'2.00'}]};
  let start=performance.now(),write=j.edit({...record,draft},{immutableDraft:true});timings.push(performance.now()-start);await write;
  draft={...draft,modifierGroups:[{...base.modifierGroups[0],choices:[{...base.modifierGroups[0].choices[0],price:'0.75'}]}]};
  start=performance.now();write=j.edit({...record,draft},{immutableDraft:true});timings.push(performance.now()-start);await write;
  const db=await new Promise(resolve=>{const r=indexedDB.open('ssmt-private-drafts-v1');r.onsuccess=()=>resolve(r.result);});
  const delta=await new Promise(resolve=>{const r=db.transaction('drafts').objectStore('drafts').get(`${j.id}/edits`);r.onsuccess=()=>resolve(r.result);});db.close();
  await j.close();const reopened=await openDraftJournal(identity),restored=reopened.recovered[0].draft;await reopened.close();
  return {timings,bytes:JSON.stringify(delta).length,price:restored.priceBook[0].price,modifier:restored.modifierGroups[0].choices[0].price,mrn:restored.modifierGroups[0].choices[0].mrn};
 });
 console.log(JSON.stringify({nativePricingModifierJournal:result}));
 expect(result.bytes).toBeLessThan(1500);expect(Math.max(...result.timings)).toBeLessThan(5);
 expect(result.price).toBe('2.00');expect(result.modifier).toBe('0.75');expect(result.mrn).toBe('0009');
});



test('native journal aborts partial checkpoints and refuses malformed recovery units without deleting data',async({page})=>{
 const {readFile}=await import('node:fs/promises');
 for(const name of ['ssmtDraftJournal.js','ssmtQuietMerge.js','ssmtSaveDependencies.js','ssmtAudit.js'])await page.route(`**/__ssmt-test/${name}`,async route=>route.fulfill({contentType:'text/javascript',body:await readFile(new URL(`../../src/features/ssmt/${name}`,import.meta.url),'utf8')}));
 const backend=server();await backend.attach(page);await page.goto('/');
 const results=await page.evaluate(async()=>{
  const {openDraftJournal}=await import('/__ssmt-test/ssmtDraftJournal.js');
  const db=await new Promise(resolve=>{const r=indexedDB.open('ssmt-private-drafts-v1',1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);});
  const all=()=>new Promise(resolve=>{const r=db.transaction('drafts').objectStore('drafts').getAll();r.onsuccess=()=>resolve(r.result);});
  const mutate=fn=>new Promise((resolve,reject)=>{const tx=db.transaction('drafts','readwrite');fn(tx.objectStore('drafts'));tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
  const base={menus:[{id:'m',name:'base',items:[]}],priceBook:[],modifierGroups:[]};
  const record={base,draft:structuredClone(base),pending:null,revision:'r',recoveryConflicts:[],resolvedDrafts:[]};
  const identity={id:'abort-regression',role:'Chef',isAdmin:false},journal=await openDraftJournal(identity);
  await journal.put(record);const next={...record,draft:structuredClone(base)};next.draft.menus[0].name='durable';await journal.edit(next);
  const originalDelete=IDBObjectStore.prototype.delete;let aborted=false,dependentFailed=false;
  IDBObjectStore.prototype.delete=function(){throw Error('synthetic delete failure');};
  const checkpoint=journal.put(next).catch(()=>{aborted=true;});
  IDBObjectStore.prototype.delete=originalDelete;
  const dependent=journal.edit({...next,draft:{...next.draft,menus:[{...next.draft.menus[0],name:'must not claim durable'}]}}).catch(()=>{dependentFailed=true;});
  await Promise.all([checkpoint,dependent]);await journal.close();
  const resumed=await openDraftJournal(identity),surviving=resumed.recovered[0].draft.menus[0].name;
  await resumed.put({...record,draft:resumed.recovered[0].draft});await resumed.removeRecovered();
  const active=await openDraftJournal(identity),activeExcluded=active.recovered.length===0;await active.close();await resumed.close();
  const cases=[];
  for(const kind of ['generation','before','path','shape','pendingIdentity','orphan','format','companionIdentity','nestedRecovery','nestedHistory','pendingPayload']){
   const who={...identity,id:`malformed-${kind}`},j=await openDraftJournal(who);await j.put(record);await j.edit(next);const id=j.id;await j.close();
   const rows=await all(),parent=rows.find(r=>r.id===id),delta=rows.find(r=>r.parentId===id&&r.format==='ssmt-edits-v2');
   if(kind==='generation')delta.generation='wrong';
   if(kind==='before')delta.changes[0].before.value='wrong';
   if(kind==='path')delta.changes[0].path=['menus','__proto__'];
   if(kind==='shape')delta.changes=[{path:['menus'],before:{exists:true,value:base.menus},after:{exists:true,value:[null]}}];
   if(kind==='pendingIdentity')parent.record.pending={commandId:'unchanged',expectedIdentity:{...who,id:'another'},submitted:base};
   if(kind==='nestedRecovery')parent.record.recoveryConflicts=[{draft:base,conflicts:[]}];
   if(kind==='nestedHistory')parent.record.resolvedDrafts=[{base,draft:null,choices:{},at:'2026-12-04T00:00:00Z'}];
   if(kind==='pendingPayload')parent.record.pending={commandId:'same',expectedIdentity:who,submitted:base,workspace:{changes:'broken'}};
   if(kind==='format')delta.format='future-format';
   if(kind==='companionIdentity')delta.identityKey=JSON.stringify(['another','Chef',false]);
   await mutate(s=>{if(kind==='orphan')s.delete(id);else s.put(parent);s.put(delta);});
   const before=JSON.stringify(await all());let rejected=false;try{const opened=await openDraftJournal(who);await opened.close();}catch{rejected=true;}
   cases.push({kind,rejected,retained:before===JSON.stringify(await all())});
  }
  db.close();return {aborted,dependentFailed,surviving,activeExcluded,cases};
 });
 expect(results.aborted).toBe(true);expect(results.dependentFailed).toBe(true);expect(results.surviving).toBe('durable');expect(results.activeExcluded).toBe(true);
 for(const row of results.cases){expect(row.rejected,row.kind).toBe(true);expect(row.retained,row.kind).toBe(true);}
});
