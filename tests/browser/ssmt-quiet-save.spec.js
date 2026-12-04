import {test,expect} from '@playwright/test';
import {decodeSaveWorkspace} from '../../lib/ssmtSaveTransport.js';
import {mergeWorkspaceChanges,expandChanges} from '../../src/features/ssmt/ssmtQuietMerge.js';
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
     const merged=mergeWorkspaceChanges(shared,expandChanges(decodeSaveWorkspace(body)));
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
  const rows=await new Promise((resolve,reject)=>{const r=db.transaction('drafts').objectStore('drafts').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return rows.some(r=>r.draft?.menus?.some(m=>m.items?.some(i=>i.description===text)));
 },text)).toBe(true);
}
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

for(const width of [1440,390])test(`large workspace typing and touch remain responsive and protected at ${width}px`,async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,viewport:{width,height:900},hasTouch:true});
 const page=await context.newPage(),initial=fixture();
 try{
 initial.menus=Array.from({length:102},(_,m)=>({...initial.menus[0],id:`large-${m}`,name:`Large ${m}`,items:Array.from({length:25},(_,i)=>({...initial.menus[0].items[0],id:`large-${m}-${i}`,mrn:`000${m}.${i}`,description:'Synthetic description '.repeat(12),notes:'Synthetic option '.repeat(22)}))}));
 initial.modifierGroups=Array.from({length:100},(_,g)=>({id:`group-${g}`,name:`Synthetic group ${g}`,choices:Array.from({length:25},(_,i)=>({id:`choice-${g}-${i}`,label:`Synthetic choice ${i}`,mrn:`000${g}.${i}`,price:'1.00',description:'Synthetic modifier description '.repeat(20),notes:'Synthetic option '.repeat(22)}))}));
 const backend=server(initial);await backend.attach(page);await open(page,'Large 0');
 const input=page.locator('textarea[aria-label="Description"]').first();await input.tap();
 await page.evaluate(()=>{
  window.inputFrames=[];
  document.addEventListener('input',()=>{const start=performance.now();requestAnimationFrame(()=>window.inputFrames.push(performance.now()-start));},true);
 });
 await input.press('ControlOrMeta+A');await input.pressSequentially('typing stays responsive',{delay:35});
 await protectedDraft(page,'typing stays responsive');
 const frames=await page.evaluate(()=>window.inputFrames);
 const median=frames.sort((a,b)=>a-b)[Math.floor(frames.length/2)];
 console.log(JSON.stringify({width,fixtureBytes:JSON.stringify(initial).length,inputFrames:frames.length,medianInputToFrameMs:median,p95InputToFrameMs:frames[Math.floor((frames.length-1)*.95)],maxInputToFrameMs:frames.at(-1)}));
 expect(frames.length).toBeGreaterThan(15);expect(median).toBeLessThan(100);
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).tap();
 await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('typing stays responsive');
 expect(backend.shared.menus[101].items[24].mrn).toBe('000101.24');
 const expected=structuredClone(initial.menus);expected[0].items[0].description='typing stays responsive';expect(backend.shared.menus).toEqual(expected);
 expect(backend.shared.modifierGroups).toEqual(initial.modifierGroups);
 await page.reload();await page.getByRole('button',{name:/open ssmt/i}).click();await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();await page.locator('[data-menu-name="Large 0"]').click();await expect(page.locator('textarea[aria-label="Description"]').first()).toHaveValue('typing stays responsive');
 }finally{await context.close();}
});


// Use the production modules with native browser IndexedDB, isolated from app data.
test('native journal captures queued draft snapshots immediately and storage failure blocks saves',async({page})=>{
 const {readFile}=await import('node:fs/promises');
 const modules=['ssmtDraftJournal.js','ssmtQuietSession.js','ssmtQuietMerge.js'];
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
  return {earlierName:earlier.draft.menus[0].name,earlierHistory:earlier.resolvedDrafts.length,latestName:latest.draft.menus[0].name,latestHistory:latest.resolvedDrafts.length,failed,tagged,requests};
 });
 expect(result).toEqual({earlierName:'first queued draft',earlierHistory:1,latestName:'second queued draft',latestHistory:2,failed:true,tagged:true,requests:0});
});
