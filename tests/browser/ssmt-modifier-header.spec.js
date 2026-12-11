import {test,expect} from '@playwright/test';
async function fixture(page) {
 let shared={menus:[{id:'fixture',name:'Modifier Fixture',type:'Core',phase:'Culinary draft',items:[{id:'dish',name:'Fixture Dish',label:'Fixture Dish',mrn:'000123.10',modifierGroups:['group']}]}],priceBook:[{id:'paid',category:'Fixture paid',selectorLabel:'Fixture paid',areas:{SEA:'2.50',AUS:'3.00'}}],modifierGroups:[{id:'group',name:'Fixture group',modifierType:'Addition',minQty:'0',maxQty:'2',choices:[{id:'choice',label:'sauce',mrn:'000001.00',priceSelectorId:'paid',price:'2.50',areaPrices:{SEA:'2.50',AUS:'3.00'}},{id:'blank',label:'blank',mrn:'',price:'',priceSelectorId:'paid',areaPrices:{SEA:'',AUS:0}},{id:'zero',label:'zero',mrn:'0000',price:0,priceSelectorId:'',areaPrices:{SEA:0}}]}],selectedMenuId:'fixture'};
 shared.modifierGroups[0].choices.push(...Array.from({length:24},(_,i)=>({id:`extra-${i}`,label:`Extra choice ${i}`,mrn:`000${i}.10`,price:'0'})));
 const saves=[];
 await page.addInitScript(()=>{localStorage.clear();sessionStorage.clear();});
 await page.route('**/api/**',async route=>{
 const req=route.request(),url=new URL(req.url());
 if(!url.pathname.endsWith('/ssmt'))return route.fulfill({json:{ok:true,records:[]}});
 const body=req.method()==='POST'?req.postDataJSON():null,action=body?.action||url.searchParams.get('action');
 if(action==='save'){shared=structuredClone(body.workspace);saves.push(shared);return route.fulfill({json:{ok:true,revision:`save-${saves.length}`}});}
 return route.fulfill({json:({status:{ok:true,enabled:true},session:{ok:true,member:{id:'fixture-chef',name:'Fixture Chef',role:'Chef',isAdmin:true}},calendar:{ok:true,menus:[]},workspace:{ok:true,workspace:shared,revision:'fixture'}})[action]||{ok:false}});
 });
 const open=async()=>{await page.goto('/');await page.getByRole('button',{name:/open ssmt/i}).click();await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();await page.locator('[data-menu-name="Modifier Fixture"]').click();await page.getByRole('button',{name:/View modifiers Mods/}).click();};
 return {open,saves};

}
for(const width of [1440,390]) test(`modifier identity stays pinned and MRNs copy at ${width}px`,async({page,context},testInfo)=>{
 await page.setViewportSize({width,height:844});
 await context.grantPermissions(['clipboard-read','clipboard-write']);
 const {open,saves}=await fixture(page);await open();
 const dialog=page.getByRole('dialog',{name:'Modifier detail',exact:true});
 const heading=dialog.getByTestId('modifier-item-heading');
 const title=dialog.getByRole('heading',{name:'Modifier detail',exact:true});
 const before=await heading.boundingBox();
 const body=dialog.getByTestId('modal-scroll-body');
 await expect(body).toBeVisible();
 await body.evaluate(el=>el.scrollTop=el.scrollHeight);
 expect(await body.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
 expect(Math.abs((await heading.boundingBox()).y-before.y)).toBeLessThan(1);
 await expect(title).toBeInViewport();await expect(heading).toBeInViewport();
 await expect(heading).toContainText('Fixture Dish');await expect(heading).toContainText('000123.10');
 const mrn=dialog.getByLabel('Modifier MRN',{exact:true}).first();
 await mrn.click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe('000001.00');
 await expect(dialog.getByRole('status')).toContainText('Modifier MRN copied');
 await mrn.fill('000009.70');await mrn.click();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe('000009.70');
 await expect(mrn).toBeEditable();
 await dialog.getByRole('button',{name:'Lock modifier group Fixture group',exact:true}).click();
 await mrn.click();await expect(mrn).not.toBeEditable();
 await expect.poll(()=>page.evaluate(()=>navigator.clipboard.readText())).toBe('000009.70');
 await expect(title).toBeInViewport();await expect(heading).toBeInViewport();
 await page.screenshot({path:testInfo.outputPath(`pinned-${width}.png`)});
 expect(saves).toEqual([]);
});
test('modifier MRN copy failure gives selectable text without claiming success',async({page})=>{
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw new Error('denied');}}}));
 const {open,saves}=await fixture(page);await open();
 const dialog=page.getByRole('dialog',{name:'Modifier detail',exact:true});
 const mrn=dialog.getByLabel('Modifier MRN',{exact:true}).first();await mrn.click();
 await expect(dialog.getByRole('status')).toContainText('Modifier MRN ready for Centric copy: 000001.00');
 await expect(mrn).toHaveValue('000001.00');
 expect(await mrn.evaluate(el=>el.selectionEnd-el.selectionStart)).toBe(9);
 expect(saves).toEqual([]);
});
