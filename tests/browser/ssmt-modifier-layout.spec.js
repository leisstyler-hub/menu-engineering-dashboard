import {test,expect} from '@playwright/test';
test('modifier header fields stay separate across desktop and phone widths',async({page},testInfo)=>{
 let shared={menus:[{id:'fixture',name:'Modifier Fixture',type:'Core',phase:'Culinary draft',items:[{id:'dish',name:'Fixture Dish',label:'Fixture Dish',mrn:'000123.10',modifierGroups:['group']}]}],priceBook:[{id:'paid',category:'Fixture paid',selectorLabel:'Fixture paid',areas:{SEA:'2.50',AUS:'3.00'}}],modifierGroups:[{id:'group',name:'Fixture group',modifierType:'Addition',minQty:'0',maxQty:'2',choices:[{id:'choice',label:'sauce',mrn:'000001.00',priceSelectorId:'paid',price:'2.50',areaPrices:{SEA:'2.50',AUS:'3.00'}},{id:'blank',label:'blank',mrn:'',price:'',priceSelectorId:'paid',areaPrices:{SEA:'',AUS:0}},{id:'zero',label:'zero',mrn:'0000',price:0,priceSelectorId:'',areaPrices:{SEA:0}}]}],selectedMenuId:'fixture'};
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
 await open();

 for(const width of [1198,1024,1440,390]){
 await page.setViewportSize({width,height:900});
 for(const type of ['Addition','Remove','Force','Custom']){
 await page.getByLabel('Modifier group type',{exact:true}).selectOption(type);
 const fields=await page.locator('[data-testid="ssmt-modifier-group-group"] > div').first().locator('label').evaluateAll(labels=>labels.map(label=>{const c=label.querySelector('input,select');const r=c.getBoundingClientRect();const l=label.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,labelRight:l.right};}));
 for(let i=0;i<fields.length;i++){
 expect(fields[i].right).toBeLessThanOrEqual(fields[i].labelRight+1);
 for(let j=i+1;j<fields.length;j++)expect(fields[i].right<=fields[j].x || fields[j].right<=fields[i].x || fields[i].bottom<=fields[j].y || fields[j].bottom<=fields[i].y).toBe(true);
 }
 }
 await page.screenshot({path:testInfo.outputPath(`modifier-${width}.png`),fullPage:true});
 }
 expect(saves).toEqual([]);
});
