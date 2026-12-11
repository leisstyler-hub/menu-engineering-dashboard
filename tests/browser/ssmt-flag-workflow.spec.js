import {validateFlagAuthors} from "../../src/features/ssmt/ssmtFlags.js";
import {test,expect} from '@playwright/test';
import {decodeSaveWorkspace} from '../../lib/ssmtSaveTransport.js';
import {mergeWorkspaceChanges,expandChanges,validateCommandGuards} from '../../src/features/ssmt/ssmtQuietMerge.js';
import {validateExperienceChange} from '../../src/features/ssmt/ssmtAudit.js';
const fixture=()=>({menus:[{id:'menu',name:'Review Fixture',type:'Core',phase:'Experience review',fixyDesignation:'GRILL',flags:[],items:[{id:'dish',name:'DISH',label:'DISH',mrn:'000123.10',description:'Original description',fohColumn:'R FBB | GRILL | DISH ENT BF',modifierGroups:[],seaPrice:0,lockedForCentric:true}]}],modifierGroups:[],priceBook:[],priceBookArchives:[],deletedMenuKeys:[],modifierClipboardSlots:[],seedMenuTypeCorrectionsApplied:true});
async function isolated(page,{role='Experience',email='experience@example.test',initial=fixture(),quiet=true}={}){
 let shared=initial,revision=1,offline=false,hold=null;const saves=[],denials=[];
 const reply=()=>({ok:true,workspace:shared,revision:String(revision),quietSave:quiet});
 await page.addInitScript(()=>{window.ticketOpens=[];window.open=url=>{window.ticketOpens.push(url);return null;};});
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());if(!url.pathname.endsWith('/ssmt'))return route.fulfill({json:{ok:true,records:[]}});
  const body=req.method()==='POST'?req.postDataJSON():null,action=body?.action||url.searchParams.get('action');
  if(action==='workspace')return route.fulfill({json:reply()});
  if(['save','command'].includes(action)){
   if(offline)return route.fulfill({status:503,json:{ok:false,message:'Temporary fixture outage'}});
   let next;
   if(action==='command'){const changes=expandChanges(decodeSaveWorkspace(body));validateCommandGuards(changes);const merged=mergeWorkspaceChanges(shared,changes);if(merged.conflicts.length)return route.fulfill({status:409,json:{...reply(),ok:false,conflicts:merged.conflicts}});next=merged.workspace;}else next=decodeSaveWorkspace(body);
   const denied=(role==='Experience'?validateExperienceChange(shared,next):'') || validateFlagAuthors(shared,next,{user_id:'reviewer',display_name:'Fixture Reviewer',email});
   if(denied){denials.push(denied);return route.fulfill({status:403,json:{ok:false,message:denied}});}
   shared=next;shared.updatedAt=new Date().toISOString();revision++;saves.push(structuredClone(next));
   const response={...reply(),commandId:body.commandId,committedAt:shared.updatedAt};
   if(hold){const notify=hold;hold=null;await new Promise(release=>notify(release));}
   return route.fulfill({json:response});
  }
  return route.fulfill({json:({status:{ok:true,enabled:true},calendar:{ok:true,menus:[]},session:{ok:true,member:{id:'reviewer',role,isAdmin:role==='Chef',name:'Fixture Reviewer',email}}})[action]||{ok:true}});
 });
 return {get shared(){return shared;},saves,denials,setOffline:v=>offline=v,holdNext:()=>new Promise(resolve=>hold=resolve)};
}
async function open(page,experience=true){await page.goto('/');await page.getByRole('button',{name:/open ssmt/i}).click();if(!experience)await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();await page.locator('[data-menu-name="Review Fixture"]').click();if(experience)await expect(page.getByRole('heading',{name:'SSMT - Experience review',exact:true})).toBeVisible();else await expect(page.locator('textarea[aria-label="Description"]').first()).toBeVisible();}
for(const width of [390,1440]) test(`Experience edits and attributed flags survive leaving and reopening at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:950});const backend=await isolated(page);await open(page);
 await page.getByLabel('Description for DISH',{exact:true}).fill('Updated review description');
 await page.getByRole('button',{name:'Flag for change',exact:true}).click();await page.getByRole('textbox',{name:'Note',exact:true}).fill('Please check the name');await page.getByRole('button',{name:'Save flag',exact:true}).click();
 await expect.poll(()=>backend.shared.menus[0].flags.length).toBe(1);
 expect(backend.shared.menus[0].flags[0].authorEmail).toBe('experience@example.test');expect(backend.shared.menus[0].items[0].description).toBe('Updated review description');expect(backend.denials).toEqual([]);
 await page.getByRole('button',{name:'Show Flags (1)',exact:true}).click();await expect(page.getByRole('dialog',{name:'Menu flags'})).toContainText('Fixture Reviewer');await expect(page.getByRole('dialog',{name:'Menu flags'})).toContainText('Please check the name');await page.getByRole('dialog',{name:'Menu flags'}).getByRole('button',{name:'Close Menu flags',exact:true}).click();
 await page.getByRole('button',{name:'Back to Menu Selector',exact:true}).click();await expect(page.getByText('Leave and clear flags',{exact:true})).toHaveCount(0);await open(page);await expect(page.getByLabel('Description for DISH',{exact:true})).toHaveValue('Updated review description');await expect(page.getByRole('button',{name:'Show Flags (1)',exact:true})).toBeVisible();
});
test('Experience handoff saves immediately and retains edits typed during its response',async({page})=>{
 const backend=await isolated(page);await open(page);await page.getByLabel('Description for DISH',{exact:true}).fill('Before handoff');const held=backend.holdNext();await page.getByRole('button',{name:'Send to IT programming',exact:true}).click();const release=await held;
 await page.getByLabel('Description for DISH',{exact:true}).fill('Typed during save');release();await expect.poll(()=>backend.shared.menus[0].phase).toBe('IT programming');await expect(page.getByLabel('Description for DISH',{exact:true})).toHaveValue('Typed during save');await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('Typed during save');expect(backend.denials).toEqual([]);expect(await page.evaluate(()=>window.ticketOpens.length)).toBe(1);
});

for (const quiet of [true,false]) test(`Experience names, FIXY and descriptions save on leave with quiet=${quiet}`,async({page})=>{
 const backend=await isolated(page,{quiet});await open(page);
 await page.getByLabel('Item name for dish',{exact:true}).fill('RENAMED DISH');await page.getByLabel('Experience FIXY designation',{exact:true}).fill('DELI');
 await page.getByLabel('Description for RENAMED DISH',{exact:true}).fill('Updated description before leaving');await page.getByRole('button',{name:'Back to Menu Selector',exact:true}).click();
 await expect.poll(()=>backend.shared.menus[0].items[0].description).toBe('Updated description before leaving');expect(backend.shared.menus[0].fixyDesignation).toBe('DELI');expect(backend.shared.menus[0].items[0].mrn).toBe('000123.10');expect(backend.denials).toEqual([]);
 await open(page);await expect(page.getByLabel('Item name for dish',{exact:true})).toHaveValue('RENAMED DISH');await expect(page.getByLabel('Experience FIXY designation',{exact:true})).toHaveValue('DELI');
 await expect(page.getByRole('button',{name:'Create new menu',exact:true})).toHaveCount(0);await expect(page.getByRole('button',{name:'Administration',exact:true})).toHaveCount(0);
});
test('Experience failed handoff keeps edits visible and reconnect saves the pending phase',async({page})=>{
 const backend=await isolated(page);await open(page);backend.setOffline(true);await page.getByLabel('Description for DISH',{exact:true}).fill('Keep me after outage');await page.getByRole('button',{name:'Send to IT programming',exact:true}).click();
 await expect(page.getByText(/Temporary fixture outage/)).toBeVisible();expect(backend.shared.menus[0].phase).toBe('Experience review');await expect(page.getByLabel('Description for DISH',{exact:true})).toHaveValue('Keep me after outage');
 backend.setOffline(false);await page.evaluate(()=>window.dispatchEvent(new Event('online')));await expect.poll(()=>backend.shared.menus[0].phase).toBe('IT programming');expect(backend.shared.menus[0].items[0].description).toBe('Keep me after outage');expect(backend.denials).toEqual([]);
});
for (const email of ['tyler.leiss@compass-usa.com','alexander.neuse@compass-usa.com']) test(`flag bucket and response recipients for ${email}`,async({page})=>{
 const initial=fixture();initial.menus[0].flags=[{id:'one',itemId:'dish',itemName:'DISH',reason:'Description correction',note:'First note',createdAt:'2026-12-11',authorName:'First Reporter',authorEmail:'first@example.test'},{id:'two',itemId:'dish',itemName:'DISH',reason:'Other',note:'Second note',createdAt:'2026-12-11',authorName:'Second Reporter',authorEmail:'second@example.test'},{id:'old',itemId:'dish',itemName:'DISH',reason:'Other',note:'Legacy note',createdAt:'2026-12-10'}];
 const backend=await isolated(page,{role:'Chef',email,initial});await page.goto('/');await page.getByRole('button',{name:/open ssmt/i}).click();await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();
 const bucket=page.getByRole('region',{name:'Flagged menus for Tyler and Alex'});await expect(bucket).toContainText('Review Fixture');await bucket.getByRole('button',{name:/Review Fixture/}).click();
 const link=page.getByRole('link',{name:'Address Flags',exact:true});const url=new URL(await link.getAttribute('href'));expect(url.pathname).toBe('first@example.test,second@example.test');expect(url.searchParams.get('cc')).toBe('tyler.leiss@compass-usa.com');expect(url.searchParams.get('body')).toContain('ANSWER TO FLAG 3:');
 await page.getByRole('button',{name:'Show Flags (3)',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Menu flags'});await expect(dialog).toContainText('First Reporter');await expect(dialog).toContainText('Author unknown');await expect(dialog).toContainText('Add their recipients manually');await dialog.getByRole('button',{name:'Close Menu flags',exact:true}).click();
 await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();expect(backend.shared.menus[0].flags).toHaveLength(3);
});
test('IT complete immediately saves its phase and completion timestamp',async({page})=>{
 const initial=fixture();initial.menus[0].phase='IT programming';const backend=await isolated(page,{role:'IT',initial});await open(page,false);await page.getByRole('combobox',{name:'Current SSMT phase',exact:true}).selectOption('IT complete');await expect.poll(()=>backend.shared.menus[0].phase).toBe('IT complete');expect(backend.shared.menus[0].completedAt).toBeTruthy();await page.reload();expect(backend.shared.menus[0].phase).toBe('IT complete');
});

test('another Experience member adds a separate flag without replacing the first author',async({page})=>{
 const initial=fixture();initial.menus[0].flags=[{id:'first',itemId:'dish',itemName:'DISH',reason:'Other',note:'First authors note',createdAt:'2026-12-10',authorId:'other',authorName:'Other Reviewer',authorEmail:'other@example.test'}];
 const backend=await isolated(page,{initial});await open(page);await page.getByRole('button',{name:'Edit or clear flag for DISH',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Add your flag'});await dialog.getByRole('textbox',{name:'Note',exact:true}).fill('My additional concern');await dialog.getByRole('button',{name:'Save flag',exact:true}).click();
 await expect.poll(()=>backend.shared.menus[0].flags.length).toBe(2);expect(backend.shared.menus[0].flags[0].note).toBe('First authors note');expect(backend.shared.menus[0].flags.map(f=>f.authorEmail)).toEqual(['other@example.test','experience@example.test']);expect(backend.denials).toEqual([]);
});
