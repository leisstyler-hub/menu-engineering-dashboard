import {test,expect} from '@playwright/test';
import XLSX from 'xlsx';
import {readFileSync} from 'node:fs';

async function fixture(page,planned=false,reassign=false,extraPrices=[],extraMenus=[],freezeClock=true){
 // Keep scheduled pricing deterministic rather than activating it as wall time advances.
 if(freezeClock) await page.clock.setFixedTime(new Date('2026-11-30T12:00:00'));
 const priceBook=[{id:'burger',category:'Burger',selectorLabel:'$12.00 - Burger',areas:{SEA:'$12.00',AUS:'$10.40',BNA:'$11.00'}}];
 const item={id:'linked',label:'Linked Burger',name:'Linked Burger',mrn:'000123',fohColumn:'R | GRILL | BURGER',lockedForCentric:true,priceSelectorId:'burger',seaPrice:'$99.00',areaPrices:{SEA:'$99.00',AUS:'$99.00',BNA:'$99.00'},modifierGroups:['extras']};
 const original={menus:[{id:'complete',name:'Completed Pricing Menu',type:'Core',phase:'IT complete',completedAt:'2026-10-01',fixyDesignation:'GRILL',items:[item]}],priceBook,modifierGroups:[{id:'extras',name:'Extras',modifierType:'Addition',choices:[{id:'cheese',label:'Cheese',mrn:'000124',priceSelectorId:'burger',price:'$99.00',areaPrices:{SEA:'$99.00',AUS:'$99.00',BNA:'$99.00'}}]}],selectedMenuId:'complete',priceBookArchives:[],plannedPriceBook:planned?{effectiveDate:'2026-12-01',priceBook:[{...priceBook[0],areas:{SEA:'$14.00',AUS:'$13.00',BNA:'$13.50'}}]}:null};
 if(reassign){
  original.priceBook.push({id:'replacement',category:'Replacement',selectorLabel:'$0.00 - Replacement',areas:{SEA:'$0.00',AUS:'',BNA:'$2.00'}});
  original.menus[0].items[0].modifierGroups.push(structuredClone(original.modifierGroups[0]));
  original.modifierClipboardSlots=[{id:'slot-1',label:'Slot 1',group:structuredClone(original.modifierGroups[0]),savedAt:'2026-11-01'}];
 }
 original.priceBook.push(...extraPrices);
 original.menus.push(...extraMenus);
 let shared=structuredClone(original);const saves=[];
 await page.addInitScript(()=>{localStorage.clear();sessionStorage.clear();});
 // Intercept every API request, including all writes, on local and production hosts.
 await page.route('**/api/**',async r=>{
  const request=r.request(),url=new URL(request.url());
  if(!url.pathname.endsWith('/ssmt'))return r.fulfill({json:{ok:true,records:[]}});
  const body=request.method()==='POST'?request.postDataJSON():null;
  const action=body?.action||url.searchParams.get('action');
  if(action==='status')return r.fulfill({json:{ok:true,enabled:true}});
  if(action==='session')return r.fulfill({json:{ok:true,member:{id:'isolated-chef',name:'Test Chef',role:'Chef',isAdmin:true}}});
  if(action==='calendar')return r.fulfill({json:{ok:true,menus:[]}});
  if(action==='workspace')return r.fulfill({json:{ok:true,workspace:shared,revision:'fixture-1'}});
  if(action==='save'){saves.push(body.workspace);shared=structuredClone(body.workspace);return r.fulfill({json:{ok:true,revision:`fixture-${saves.length+1}`}});}
  return r.fulfill({status:400,json:{ok:false,message:`Unexpected isolated action ${action}`}});
 });
 await page.goto('/');await page.getByRole('button',{name:/open ssmt/i}).click();
 await expect(page.getByRole('button',{name:'Pricing Structure',exact:true})).toBeVisible();
 return {original,saves};
}
async function openMenu(page){
 await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();
 await page.locator('[data-menu-name="Completed Pricing Menu"]').click();
}
async function verifyExport(page,aus,bna){
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Export SSMT',exact:true}).click();
 const file=await download,wb=XLSX.read(readFileSync(await file.path()));
 const items=XLSX.utils.sheet_to_json(wb.Sheets.Items),mods=XLSX.utils.sheet_to_json(wb.Sheets.Modifiers);
 expect(items[0]['$$AUS']).toBe(Number(aus));expect(items[0]['$$BNA']).toBe(Number(bna));expect(mods[0]['$$AUS']).toBe(Number(aus));
 expect(items[0].mrn).toBe('000123');
}
test('current pricing edits update completed menu display and item/modifier exports without rewriting saved menu data',async({page})=>{
 const {original,saves}=await fixture(page);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await page.getByLabel('AUS price for $12.00 - Burger',{exact:true}).fill('$9.99');
 await openMenu(page);
 await expect(page.getByLabel('Copy AUS price for Linked Burger',{exact:true})).toContainText('$9.99');
 await expect(page.getByLabel('Copy BNA price for Linked Burger',{exact:true})).toContainText('$11.00');
 await verifyExport(page,'9.99','11.00');
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>saves.length).toBeGreaterThan(0);
 for(const saved of saves){expect(saved.menus).toEqual(original.menus);expect(saved.modifierGroups).toEqual(original.modifierGroups);}
});

test('reassign and delete moves menu, shared and inline modifier and clipboard links together and persists after reload',async({page})=>{
 const {original,saves}=await fixture(page,false,true);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Delete current pricing row',exact:true});
 await expect(dialog).toContainText('Menu items using this row: 1');
 await expect(dialog).toContainText('Modifier choices using this row: 2');
 await expect(dialog).toContainText('Saved clipboard choices using this row: 1');
 await expect(dialog.getByRole('button',{name:'Delete pricing row',exact:true})).toBeDisabled();
 await dialog.getByLabel('Replacement pricing row',{exact:true}).selectOption('replacement');
 await page.setViewportSize({width:390,height:844});
 await expect(dialog.getByRole('button',{name:'Reassign and delete',exact:true})).toBeInViewport();
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true}).click();
 await expect(dialog.getByLabel('Replacement pricing row',{exact:true})).toHaveValue('');
 await dialog.getByLabel('Replacement pricing row',{exact:true}).selectOption('replacement');
 await dialog.getByRole('button',{name:'Reassign and delete',exact:true}).click();
 await expect(page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>saves.at(-1)?.priceBook.length).toBe(1);
 const saved=saves.at(-1),item=saved.menus[0].items[0];
 expect(item.priceSelectorId).toBe('replacement');expect(item.mrn).toBe('000123');expect(item.lockedForCentric).toBe(true);expect(item.areaPrices).toEqual(original.priceBook[1].areas);
 for(const g of [item.modifierGroups[1],saved.modifierGroups[0],saved.modifierClipboardSlots[0].group]){expect(g.choices[0].priceSelectorId).toBe('replacement');expect(g.choices[0].price).toBe('$0.00');}
 expect(saved.priceBookArchives).toEqual(original.priceBookArchives);
 await page.reload();await page.getByRole('button',{name:/open ssmt/i}).click();
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await expect(page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Delete price row $0.00 - Replacement',exact:true})).toBeVisible();
});
test('scheduled activation updates a completed menu while the editor stays open and preserves historical prices',async({page})=>{
 await page.clock.install({time:new Date('2026-11-30T12:00:00')});
 const {original,saves}=await fixture(page,true,false,[],[],false);
 await openMenu(page);
 await expect(page.getByLabel('Copy AUS price for Linked Burger',{exact:true})).toContainText('$10.40');
 await page.clock.setSystemTime(new Date('2026-12-01T00:01:00'));
 await page.clock.runFor(31_000);
 await expect(page.getByLabel('Copy AUS price for Linked Burger',{exact:true})).toContainText('$13.00');
 await verifyExport(page,'13.00','13.50');
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>saves.some(s=>s.priceBookArchives.length===1)).toBe(true);
 const activated=saves.find(s=>s.priceBookArchives.length===1);
 expect(activated.priceBookArchives[0].priceBook).toEqual(original.priceBook);
 expect(activated.menus).toEqual(original.menus);expect(activated.modifierGroups).toEqual(original.modifierGroups);
});


test('one workspace save stays above navigation on selector, builder and price increase screens', async ({page}) => {
 const {saves}=await fixture(page);
 const checkSave=async()=>{
  const save=page.getByRole('button',{name:'Save SSMT workspace',exact:true});
  await expect(save).toHaveCount(1);
  const saveBox=await save.boundingBox(),navBox=await page.getByRole('navigation',{name:'SSMT sections',exact:true}).boundingBox();
  expect(saveBox.y+saveBox.height).toBeLessThanOrEqual(navBox.y);
  expect(saveBox.x+saveBox.width).toBeGreaterThan(navBox.x+navBox.width-25);
  await expect(page.getByRole('button',{name:'Save menu',exact:true})).toHaveCount(0);
 };
 await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();
 await checkSave();
 await page.locator('[data-menu-name="Completed Pricing Menu"]').click();
 await checkSave();
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>saves.length).toBeGreaterThan(0);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await checkSave();
 await page.getByRole('button',{name:/Planning New Price Increase/}).click();
 await checkSave();
 const environment=process.env.PLAYWRIGHT_BASE_URL?.includes('vercel.app')?'PRODUCTION':'LOCAL';
 await page.screenshot({path:`../../WORK_LOGS/SSMT_SAVE_${environment}_DESKTOP.png`});
 await page.setViewportSize({width:390,height:844});
 await checkSave();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:`../../WORK_LOGS/SSMT_SAVE_${environment}_PHONE.png`});
});

test('current price deletion warns with linked counts, blocks used rows and preserves saved data when deleting an unused row',async({page})=>{
 const {original,saves}=await fixture(page);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true}).click();
 let dialog=page.getByRole('dialog',{name:'Delete current pricing row',exact:true});
 await expect(dialog).toContainText('Menu items using this row: 1');
 await expect(dialog).toContainText('Modifier choices using this row: 1');
 await expect(dialog.getByRole('button',{name:'Delete pricing row',exact:true})).toBeDisabled();
 await expect(dialog).toContainText('Reassign these links before deleting');
 const environment=process.env.PLAYWRIGHT_BASE_URL?.includes('vercel.app')?'PRODUCTION':'LOCAL';
 await page.screenshot({path:`../../WORK_LOGS/SSMT_PRICE_DELETE_${environment}_DESKTOP.png`});
 await page.setViewportSize({width:390,height:844});
 await expect(dialog.getByRole('button',{name:'Cancel',exact:true})).toBeInViewport();
 await page.screenshot({path:`../../WORK_LOGS/SSMT_PRICE_DELETE_${environment}_PHONE.png`});
 await page.setViewportSize({width:1280,height:720});
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 await page.getByText('Add pricing rows, export audit & source guidance',{exact:true}).click();
 await page.getByLabel('New pricing category',{exact:true}).fill('Test Row');
 await page.getByLabel('New SEA price',{exact:true}).fill('1.25');
 await page.getByRole('button',{name:'Add pricing row',exact:true}).click();
 const remove=page.getByRole('button',{name:/Delete price row.*Test Row/});
 await remove.click();
 dialog=page.getByRole('dialog',{name:'Delete current pricing row',exact:true});
 await expect(dialog).toContainText('Menu items using this row: 0');
 await expect(dialog).toContainText('Modifier choices using this row: 0');
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(remove).toBeVisible();
 await remove.click();
 await dialog.getByRole('button',{name:'Delete pricing row',exact:true}).click();
 await expect(remove).toHaveCount(0);
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>saves.length).toBeGreaterThan(0);
 expect(saves.at(-1).priceBook).toEqual(original.priceBook);
 expect(saves.at(-1).menus).toEqual(original.menus);
 expect(saves.at(-1).modifierGroups).toEqual(original.modifierGroups);
 expect(saves.at(-1).priceBookArchives).toEqual(original.priceBookArchives);
 await page.reload();await page.getByRole('button',{name:/open ssmt/i}).click();
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await expect(remove).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true})).toBeVisible();
});

test('legacy deletion of the final unused price row stays empty after save and reload',async({page})=>{
 let shared={'Record ID':'ssmt|workspace|current','Record Type':'SSMT Workspace',menus:[],modifierGroups:[],seedMenuTypeCorrectionsApplied:true,priceBook:[{id:'last-test-row',category:'Last Test',selectorLabel:'$1.00 - Last Test',areas:{SEA:'1.00'}}]};
 await page.addInitScript(()=>{localStorage.clear();sessionStorage.clear();});
 await page.route('**/api/**',async r=>{
  const req=r.request(),url=new URL(req.url());
  if(url.pathname.endsWith('/ssmt'))return r.fulfill({json:{ok:true,enabled:false,menus:[]}});
  if(url.pathname.endsWith('/storage/records')){
   if(req.method()==='POST')shared=structuredClone(req.postDataJSON().records[0]);
   return r.fulfill({json:{ok:true,source:'supabase',records:[shared],synced:1}});
  }
  return r.fulfill({json:{ok:true,records:[]}});
 });
 const open=async()=>{
  await page.goto('/');await page.getByRole('button',{name:/open ssmt/i}).click();
  await page.getByLabel('SSMT passcode',{exact:true}).fill('0411');
  await page.getByRole('button',{name:'Unlock SSMT',exact:true}).click();
  await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
  await expect(page.getByRole('button',{name:'Save SSMT workspace',exact:true})).toBeVisible();
 };
 await open();
 await page.getByRole('button',{name:'Delete price row $1.00 - Last Test',exact:true}).click();
 await page.getByRole('dialog',{name:'Delete current pricing row',exact:true}).getByRole('button',{name:'Delete pricing row',exact:true}).click();
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>shared.priceBook).toEqual([]);
 await open();
 await expect(page.getByRole('button',{name:/Delete price row/})).toHaveCount(0);
});


test('replacement chooser sorts prices high to low and equal prices alphabetically',async({page})=>{
 const rows=[
  {id:'z',category:'Zulu',selectorLabel:'Zulu',areas:{SEA:'$5.00',AUS:'$99.00'}},
  {id:'a',category:'Alpha',selectorLabel:'Alpha',areas:{SEA:'$5.00',AUS:'$1.00'}},
  {id:'highest',category:'Highest',selectorLabel:'Highest',modifierOnly:true,areas:{SEA:'$20.00'}},
  {id:'zero',category:'Zero',selectorLabel:'Zero',areas:{SEA:'$0.00'}}
 ];
 await fixture(page,false,false,rows);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true}).click();
 const chooser=page.getByLabel('Replacement pricing row',{exact:true});
 await expect(chooser.locator('option')).toHaveText(['Choose a replacement before deleting','Highest','Alpha','Zulu','Zero']);
 await chooser.selectOption('a');
 await expect(chooser).toHaveValue('a');
});


test('Pricing Structure shows muted exact linked-item counts beside each price',async({page})=>{
 const {original,saves}=await fixture(page,false,true,[],[{id:'historical',hidden:true,name:'Historical',phase:'IT complete',items:[{id:'h1',priceSelectorId:'burger'},{id:'h2',priceSelectorId:'burger'},{id:'unlinked',seaPrice:'$12.00'}]}]);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 const count=page.getByLabel('3 linked menu items for $12.00 - Burger',{exact:true});
 await expect(count).toHaveText('3');
 await expect(count).toHaveCSS('color','rgb(100, 116, 139)');
 const price=page.getByText('$12.00 - Burger',{exact:true}).first();
 const a=await price.boundingBox(),b=await count.boundingBox();
 expect(b.x).toBeGreaterThanOrEqual(a.x+a.width);
 await expect(page.getByLabel('0 linked menu items for $0.00 - Replacement',{exact:true})).toHaveText('0');
 await page.setViewportSize({width:390,height:844});
 await count.scrollIntoViewIfNeeded();
 await expect(count).toBeInViewport();
 await page.screenshot({path:'../../.scratch/SSMT_COUNTS_TABLE_PHONE.png'});
 await page.getByRole('button',{name:'Delete price row $12.00 - Burger',exact:true}).click();
 await page.getByLabel('Replacement pricing row',{exact:true}).selectOption('replacement');
 await page.getByRole('button',{name:'Reassign and delete',exact:true}).click();
 await expect(page.getByLabel('3 linked menu items for $0.00 - Replacement',{exact:true})).toHaveText('3');
 await page.getByRole('button',{name:'Save SSMT workspace',exact:true}).click();
 await expect.poll(()=>saves.length).toBeGreaterThan(0);
 expect(saves.at(-1).menus.map(m=>m.items.map(i=>i.mrn))).toEqual(original.menus.map(m=>m.items.map(i=>i.mrn)));
 await page.reload();await page.getByRole('button',{name:/open ssmt/i}).click();
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await expect(page.getByLabel('3 linked menu items for $0.00 - Replacement',{exact:true})).toHaveText('3');
});

test('finance pricing audit downloads current prices and modifier parents on desktop and phone',async({page})=>{
 const {saves}=await fixture(page,true,true,[{id:'unused',category:'Unused',selectorLabel:'$20.00 - Unused',areas:{SEA:'$20.00',AUS:'',BNA:0}}],[{id:'hidden',name:'Hidden Menu',hidden:true,phase:'IT complete',items:[{id:'h',label:'Hidden Burger',mrn:'000125',priceSelectorId:'burger',modifierGroups:['extras']}]}]);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await page.getByText('Add pricing rows, export audit & source guidance',{exact:true}).click();
 const button=page.getByRole('button',{name:'Export Pricing Audit',exact:true});
 await expect(button).toBeVisible();
 const downloadPromise=page.waitForEvent('download');await button.click();const file=await downloadPromise;
 expect(file.suggestedFilename()).toMatch(/^SSMT_Pricing_Audit_\d{4}-\d{2}-\d{2}\.xlsx$/);
 const wb=XLSX.read(readFileSync(await file.path()),{type:'buffer'}),rows=name=>XLSX.utils.sheet_to_json(wb.Sheets[name],{range:5,defval:''});
 expect(wb.SheetNames).toEqual(['Pricing Summary','Items by Price','Modifiers','Exceptions']);
 expect(rows('Pricing Summary').find(r=>r['Price row ID']==='burger')['Attached menu items']).toBe(2);
 expect(rows('Pricing Summary').find(r=>r['Price row ID']==='burger')['Modifier attachments']).toBe(3);
 expect(rows('Pricing Summary').find(r=>r['Price row ID']==='unused')['Attached menu items']).toBe(0);
 expect(rows('Items by Price').find(r=>r.MRN==='000123')['Price AUS']).toBe(10.4);
 const mods=rows('Modifiers').filter(r=>r.Scope==='Menu attachment');
 expect(mods.map(r=>r['Parent menu'])).toEqual(['Completed Pricing Menu','Completed Pricing Menu','Hidden Menu']);
 expect(mods.find(r=>r['Parent menu']==='Hidden Menu')['Parent item']).toBe('Hidden Burger');
 expect(rows('Pricing Summary').find(r=>r['Price row ID']==='burger')['Price SEA']).toBe(12);
 await page.setViewportSize({width:390,height:844});await expect(button).toBeVisible();await button.scrollIntoViewIfNeeded();
 const box=await button.boundingBox();expect(box.x+box.width).toBeLessThanOrEqual(390);
 await page.screenshot({path:'.scratch/ssmt-pricing-audit-phone.png',fullPage:false});
 // No save is triggered by the export itself.
 expect(saves).toHaveLength(0);
});

// Literal workbook presentation preview from the downloaded XLSX; isolated sample only.
test('finance workbook presentation is legible and preserves styled summary headers',async({page})=>{
 await fixture(page,false,true);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await page.getByText('Add pricing rows, export audit & source guidance',{exact:true}).click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export Pricing Audit',exact:true}).click();
 const file=await pending;await file.saveAs('.scratch/SSMT_PRICING_AUDIT_SAMPLE.xlsx');
 const wb=XLSX.read(readFileSync(await file.path()),{cellStyles:true});
 const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 for(const name of ['Pricing Summary','Modifiers']){
  const sheet=wb.Sheets[name],data=XLSX.utils.sheet_to_json(sheet,{header:1,defval:''});
  const html='<style>body{font:14px Calibri,Arial;margin:20px;color:#203b35}table{border-collapse:collapse;table-layout:fixed}td{padding:8px;border:1px solid #dce5df;vertical-align:middle;overflow-wrap:anywhere}tr:nth-child(even){background:#f0f5f2}.title,.header{background:#234d3b;color:white;font-weight:bold}.title{font-size:22px}.header td{background:#234d3b} .note{background:#e8f1ed}</style><table style="width:'+data[5].reduce((sum,_,c)=>sum+((sheet['!cols']?.[c]?.wch||24)*7),0)+'px"><colgroup>'+data[5].map((_,c)=>'<col style="width:'+((sheet['!cols']?.[c]?.wch||24)*7)+'px">').join('')+'</colgroup>'+data.map((row,r)=>'<tr class="'+(r===0?'title':r===5?'header':r<5?'note':'')+'">'+(r<5?'<td colspan="'+data[5].length+'">'+escape(row[0])+'</td>':row.map((cell,c)=>'<td style="width:'+((sheet['!cols']?.[c]?.wch||24)*7)+'px">'+escape(sheet[XLSX.utils.encode_cell({r,c})]?.w ?? cell)+'</td>').join(''))+'</tr>').join('')+'</table>';
  await page.setViewportSize({width:1800,height:800});await page.setContent(html);
  await expect(page.locator('tr').nth(5)).toContainText(name==='Pricing Summary'?'Attached menu items':'Parent menu');
  await page.screenshot({path:`.scratch/SSMT_AUDIT_${name.replaceAll(' ','_')}.png`,fullPage:false});
 }
});

test('menu and modifier selectors star E-S workbook brackets while keeping old selections',async({page})=>{
 const source={id:'workbook-source',category:'New workbook',selectorLabel:'$8.00 - New workbook',areas:{SEA:'$8.00'},sourceGuide:{range:'E:S'}};
 const {saves}=await fixture(page,false,false,[source]);
 await openMenu(page);
 const item=page.getByLabel('SEA price for Linked Burger',{exact:true});
 await expect(item).toHaveValue('burger');
 await expect(item.locator('option[value="workbook-source"]')).toHaveText('\u2605 $8.00 - New workbook');
 await expect(item.locator('option[value="burger"]')).toHaveText('$12.00 - Burger');
 await page.getByRole('button',{name:/View modifiers Mods/}).first().click();
 const modifier=page.getByLabel('Modifier price',{exact:true}).first();
 await expect(modifier.locator('option[value="workbook-source"]')).toHaveText('\u2605 $8.00 - New workbook');
 await expect(modifier.locator('option[value="ssmt-modifier-zero"]')).toHaveText('$0.00 - Modifier Free');
 expect(saves).toHaveLength(0);
});

for(const width of [1440,390]) test(`pricing workspace compact layout at ${width}`,async({page})=>{
 await page.setViewportSize({width,height:900});
 const {saves}=await fixture(page);
 await page.getByRole('button',{name:'Pricing Structure',exact:true}).click();
 await expect(page.getByRole('button',{name:'Current table',exact:true})).toHaveCount(1);
 await expect(page.getByRole('button',{name:'Archived tables',exact:true})).toHaveCount(1);
 const region=page.getByRole('region',{name:'All pricing brackets'});
 await expect(region).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 const first=region.locator('tbody td').first(),before=await first.boundingBox();
 await region.evaluate(e=>e.scrollLeft=350);
 expect(Math.abs((await first.boundingBox()).x-before.x)).toBeLessThan(2);
 await page.screenshot({path:`test-results/pricing-ui-${width}.png`,fullPage:true});
 await page.getByRole('button',{name:'Archived tables',exact:true}).click();
 await expect(page.getByTestId('ssmt-price-archives')).toBeVisible();
 await expect(region).not.toBeVisible();
 await page.getByRole('button',{name:'Planning New Price Increase',exact:true}).click();
 await expect(region).toBeVisible();
 await expect(page.getByRole('button',{name:'Planned changes',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.getByRole('button',{name:'Current table',exact:true}).click();
 await expect(region).toBeVisible();
 expect(saves).toHaveLength(0);
});
