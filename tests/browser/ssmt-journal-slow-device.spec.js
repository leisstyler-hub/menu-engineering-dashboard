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
  const rows=await new Promise((resolve,reject)=>{const r=db.transaction('drafts').objectStore('drafts').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return rows.some(r=>(r.record?.draft||r.draft)?.menus?.some(m=>m.items?.some(i=>i.description===text))||(r.format==='ssmt-edits-v2'&&rows.some(p=>p.id===r.parentId&&p.generation===r.generation)&&r.changes?.some(c=>c.path.at(-1)==='description'&&c.after?.value===text)));
 },text)).toBe(true);
}
for(const width of [1440,390])test(`large workspace typing and touch remain responsive and protected at ${width}px`,async({browser,baseURL})=>{
 const context=await browser.newContext({baseURL,viewport:{width,height:900},hasTouch:true});
 const page=await context.newPage(),initial=fixture();
 try{
 initial.menus=Array.from({length:102},(_,m)=>({...initial.menus[0],id:`large-${m}`,name:`Large ${m}`,items:Array.from({length:25},(_,i)=>({...initial.menus[0].items[0],id:`large-${m}-${i}`,mrn:`000${m}.${i}`,description:'Synthetic description '.repeat(12),notes:'Synthetic option '.repeat(22)}))}));
 initial.modifierGroups=Array.from({length:100},(_,g)=>({id:`group-${g}`,name:`Synthetic group ${g}`,choices:Array.from({length:25},(_,i)=>({id:`choice-${g}-${i}`,label:`Synthetic choice ${i}`,mrn:`000${g}.${i}`,price:'1.00',description:'Synthetic modifier description '.repeat(20),notes:'Synthetic option '.repeat(22)}))}));
 const backend=server(initial);await backend.attach(page);await open(page,'Large 0');
 const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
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
 expect(frames.length).toBeGreaterThan(15);expect.soft(median).toBeLessThan(10);
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).tap();
 await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('typing stays responsive');
 expect(backend.shared.menus[101].items[24].mrn).toBe('000101.24');
 const expected=structuredClone(initial.menus);expected[0].items[0].description='typing stays responsive';expect(backend.shared.menus).toEqual(expected);
 expect(backend.shared.modifierGroups).toEqual(initial.modifierGroups);
 await page.reload();await page.getByRole('button',{name:/open ssmt/i}).click();await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();await page.locator('[data-menu-name="Large 0"]').click();await expect(page.locator('textarea[aria-label="Description"]').first()).toHaveValue('typing stays responsive');
 }finally{await context.close();}
});

test('memoized rows keep current actions after another row edit and menu switch',async({page})=>{
 const initial=fixture();initial.menus[0].items.push({...initial.menus[0].items[0],id:'second-A',label:'SECOND A',description:'Second original',mrn:'0009'});
 const backend=server(initial);await backend.attach(page);await open(page);
 const descriptions=page.getByRole('textbox',{name:'Description',exact:true});
 await descriptions.nth(0).fill('first updated');await protectedDraft(page,'first updated');
 await descriptions.nth(1).fill('second updated');await protectedDraft(page,'second updated');
 await descriptions.nth(1).press('Home');await descriptions.nth(1).press('ArrowUp');await expect(descriptions.nth(0)).toBeFocused();
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();await expect.poll(()=>backend.shared.menus[0].items[1].description).toBe('second updated');
 await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();await page.locator('[data-menu-name="Quiet B"]').click();
 await descriptions.nth(0).fill('b updated');await protectedDraft(page,'b updated');await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>backend.shared.menus[1].items[0].description).toBe('b updated');
 expect(backend.shared.menus[0].items.map(i=>[i.description,i.mrn])).toEqual([['first updated','000123.10'],['second updated','0009']]);
});
