import {test,expect} from '@playwright/test';

test('two isolated SSMT sessions show locations, remove exits and disclose lost presence',async({browser,baseURL})=>{
  const contexts=await Promise.all([browser.newContext({baseURL}),browser.newContext({baseURL})]);
  const peers=new Map(),writes=[];let disconnected=false;
  const workspace={menus:[{id:'menu',name:'Presence fixture',type:'Core',phase:'Culinary draft',items:[{id:'item',name:'Dish',label:'Dish',mrn:'0001',description:'Original',modifierGroups:[]}]}],modifierGroups:[],priceBook:[],seedMenuTypeCorrectionsApplied:true};
  try {
    const pages=await Promise.all(contexts.map(context=>context.newPage()));
    for(const [index,page] of pages.entries()) {
      await page.clock.install();
      await page.route('**/api/**',async route=>{
        const req=route.request(),url=new URL(req.url()),body=req.method()==='POST'?req.postDataJSON():null,action=body?.action||url.searchParams.get('action');
        if(!url.pathname.endsWith('/ssmt'))return route.fulfill({json:{ok:true,records:[]}});
        if(action==='presence') {
          if(disconnected)return route.abort('failed');
          if(body.leaving)peers.delete(body.sessionId);
          else peers.set(body.sessionId,{userId:String(index),sessionId:body.sessionId,name:`Person ${index}`,screen:body.location.screen,menuId:body.location.menuId,field:body.location.field,activity:body.activity,updatedAt:new Date().toISOString()});
          return route.fulfill({json:{ok:true,enabled:true,peers:[...peers.values()]}});
        }
        if(['save','command'].includes(action))writes.push(body);
        return route.fulfill({json:({status:{ok:true,enabled:true},calendar:{ok:true,menus:[]},session:{ok:true,member:{id:String(index),role:'Chef',name:`Person ${index}`,presenceEnabled:true}},workspace:{ok:true,workspace,revision:'fixture'}})[action]||{ok:true}});
      });
      await page.goto('/');await page.getByRole('button',{name:/open ssmt/i}).click();await expect(page.getByTestId('ssmt-menu-selector')).toBeVisible();
    }
    const [a,b]=pages;
    await b.locator('[data-menu-name="Presence fixture"]').click();await b.getByLabel('Description',{exact:true}).focus();
    await b.clock.runFor(15001);await a.clock.runFor(15001);
    const strip=a.getByRole('complementary',{name:'People in SSMT'});await strip.locator('summary').filter({hasText:'Person 1'}).hover();
    await expect(strip).toContainText('Presence fixture');await expect(strip).toContainText('Description');
    await b.getByRole('button',{name:'Exit SSMT',exact:true}).first().click();await expect.poll(()=>peers.size).toBe(1);
    await a.clock.runFor(15001);await expect(strip.locator('summary').filter({hasText:'Person 1'})).toHaveCount(0);
    disconnected=true;await a.clock.runFor(15001);await expect(strip).toContainText('Presence disconnected');await expect(strip.locator('summary')).toHaveCount(0);
    expect(writes).toEqual([]);
  } finally {await Promise.all(contexts.map(context=>context.close()));}
});
