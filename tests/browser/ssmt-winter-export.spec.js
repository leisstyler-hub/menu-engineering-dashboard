import {test,expect} from '@playwright/test';
import XLSX from 'xlsx';
for(const width of [1440,390]) test(`winter collection exports distinct groups and side MRNs at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});
 const choices=[{id:'one',label:'Potato salad',mrn:'35069.5',price:'2.55'},{id:'two',label:'Potato salad',mrn:'44855',price:'2.55'}];
 const shared={menus:[{id:'winter',name:'Winter Menu Collection',type:'Core',phase:'Culinary draft',items:[{id:'a',name:'MELT',label:'Melt',mrn:'001',seaPrice:'9',modifierGroups:['g1']},{id:'b',name:'NAANINI',label:'Naanini',mrn:'002',seaPrice:'9',modifierGroups:['g2']}]}],modifierGroups:[{id:'g1',name:'Add Side (Deli Sides)',minQty:'0',maxQty:'2',choices},{id:'g2',name:'Add Side (Deli Sides)',minQty:'0',maxQty:'2',choices:structuredClone(choices)}],priceBook:[],selectedMenuId:'winter'};
 const writes=[];
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()!=='GET'){writes.push(url.pathname);return route.fulfill({status:403,json:{ok:false,error:'No writes in export acceptance'}});}
  if(!url.pathname.endsWith('/ssmt'))return route.fulfill({json:{ok:true,records:[]}});
  const action=url.searchParams.get('action');
  return route.fulfill({json:({status:{ok:true,enabled:true},session:{ok:true,member:{id:'cal-fixture',role:'Chef',isAdmin:false}},calendar:{ok:true,menus:[]},workspace:{ok:true,workspace:shared,revision:'fixture'}})[action]||{ok:false}});
 });
 await page.goto('/');await page.getByRole('button',{name:/open ssmt/i}).click();
 await page.getByRole('button',{name:'Menu Selector / New Menu',exact:true}).click();
 await page.locator('[data-menu-name="Winter Menu Collection"]').click();
 const pending=page.waitForEvent('download');await page.getByRole('button',{name:'Export SSMT',exact:true}).click();
 const download=await pending,wb=XLSX.readFile(await download.path());
 const rows=s=>XLSX.utils.sheet_to_json(wb.Sheets[s],{defval:''});
 expect(rows('Modifier Groups')).toHaveLength(2);expect(new Set(rows('Modifier Groups').map(g=>g.name)).size).toBe(2);
 expect(rows('Modifiers').map(c=>c.mrn).sort()).toEqual(['35069.5','44855']);
 expect(rows('Modifiers').every(c=>c.label==='Potato salad')).toBe(true);
 expect(rows('Relationships').filter(r=>r['Record Type']==='Modifier')).toHaveLength(4);
 expect(writes.filter(path=>path.includes('/ssmt') || path.includes('/storage/'))).toEqual([]);
});
