import {test,expect} from '@playwright/test';

async function setup(page,{role='Experience',failures=1,status=503}={}) {
  let loads=0,writes=0;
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
    return route.fulfill({json:({status:{ok:true,enabled:true},session:{ok:true,member:{id:'isolated-load',name:'Synthetic reviewer',role,isAdmin:false}},calendar:{ok:true,menus:[]}})[action]||{ok:true}});
  });
  await page.goto('/');
  await page.getByRole('button',{name:/open ssmt/i}).click();
  return {get loads(){return loads;},get writes(){return writes;}};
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
