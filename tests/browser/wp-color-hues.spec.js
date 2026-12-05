import {test,expect} from '@playwright/test';
import {openTool,collectUnexpectedPageErrors} from './smoke-helpers.js';
for(const width of [390,1440])test(`Pho and Andes show named shades at ${width}px`,async({page})=>{
 const errors=collectUnexpectedPageErrors(page),writes=[];
 const rows=[{menu:'AMZ: Andes',item:'Salsa Criolla',mrn:'122262',portion:'4 ounce',portionOz:4,trueCost:1},{menu:'AMZ: Pho',item:'Beef Pho',mrn:'176645.2',portion:'1 serving(s)',portionOz:4,trueCost:1}];
 await page.route('**/api/**',r=>{
  if(r.request().method()!=='GET'&&!r.request().url().includes('/traffic/'))writes.push(r.request().url());
  return r.fulfill({json:r.request().url().includes('recipe-library')?{ok:true,source:'supabase-recipe-items',rows}:{ok:true,records:[],rows:[]}});
 });
 await page.setViewportSize({width,height:1000});
 await openTool(page,/open menu analysis/i,/Menu Engineering/);
 await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 for(const menu of ['AMZ: Andes','AMZ: Pho'])await page.getByRole('group',{name:'Menu selection'}).getByRole('checkbox',{name:menu,exact:true}).check();
 for(const item of ['Salsa Criolla','Beef Pho'])await page.getByRole('region',{name:'W&P qualifying portfolio'}).getByRole('button',{name:`Select ${item}`,exact:true}).click();
 const wheel=page.getByRole('region',{name:'Live TACT wheel'});
 await expect(wheel.getByRole('button',{name:/Salsa Criolla: Bright purple/})).toBeVisible();
 await expect(wheel.getByRole('button',{name:/Beef Pho: Muted brown/})).toBeVisible();
 await expect(wheel).toContainText('2 color contributions');
 expect(errors).toEqual([]);expect(writes).toEqual([]);
});
