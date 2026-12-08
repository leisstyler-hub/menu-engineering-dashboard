import {test,expect} from '@playwright/test';
import {openTool,collectUnexpectedPageErrors} from './smoke-helpers.js';
import * as XLSX from 'xlsx';
import {readFile} from 'node:fs/promises';

for(const width of [390,1440])test(`new menu arrival receives TACT display and export at ${width}px`,async({page})=>{
 const writes=[],errors=collectUnexpectedPageErrors(page);
 const item='Crispy smoky lemon chicken with red peppers';
 const rows=[{menu:'AMZ: Andes',item,mrn:'0001.20',portion:'1/2 cup',portionOz:4,trueCost:1}];
 await page.route('**/api/**',r=>{
  if(r.request().method()!=='GET'&&!r.request().url().includes('/traffic/'))writes.push(r.request().url());
  return r.fulfill({json:r.request().url().includes('recipe-library')?{ok:true,source:'supabase-recipe-items',rows}:{ok:true,records:[],rows:[]}});
 });
 await page.setViewportSize({width,height:1000});
 await openTool(page,/open menu analysis/i,/Menu Engineering/);
 await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 await page.getByRole('group',{name:'Menu selection'}).getByRole('checkbox',{name:'AMZ: Andes',exact:true}).check();
 await page.getByRole('region',{name:'W&P qualifying portfolio'}).getByRole('button',{name:`Select ${item}`,exact:true}).click();
 const station=page.getByRole('complementary',{name:'Station build'});
 const wheel=page.getByRole('region',{name:'Live TACT wheel'});
 await expect(station).not.toContainText('Taste:');
 await expect(wheel.getByRole('button',{name:'Taste: Sour/Acidic',exact:true})).toBeVisible();
 await expect(wheel.getByRole('button',{name:'Texture: Crisp/Crunchy',exact:true})).toBeVisible();
 await wheel.getByRole('button',{name:'Texture: Crisp/Crunchy',exact:true}).focus();await page.keyboard.press('Space');
 await expect(wheel.getByText('Texture: Crisp/Crunchy',{exact:true})).toBeVisible();
 const download=page.waitForEvent('download');await station.getByRole('button',{name:'Export station selections'}).click();
 const book=XLSX.read(await readFile(await(await download).path()));
 const exported=XLSX.utils.sheet_to_json(book.Sheets['Station selections'])[0];
 expect(exported.MRN).toBe('0001.20');expect(exported['TACT Aroma']).toBe('Citrus; Smoky');
 expect(exported['TACT Texture status']).toBe('Proposed');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 expect(writes).toEqual([]);expect(errors).toEqual([]);
 await page.screenshot({path:`test-results/wp-tact-${width}.png`,fullPage:true});
});

test('recipe-backed planning tags contribute to the W&P wheel',async({page})=>{
 const writes=[],errors=collectUnexpectedPageErrors(page);
 const rows=[{menu:'AMZ: Yakisoba',item:'Beef Yakisoba',mrn:'130282.1',portion:'1 plate',portionOz:16,trueCost:4}];
 await page.route('**/api/**',r=>{
  if(r.request().method()!=='GET'&&!r.request().url().includes('/traffic/'))writes.push(r.request().url());
  return r.fulfill({json:r.request().url().includes('recipe-library')?{ok:true,source:'supabase-recipe-items',rows}:{ok:true,records:[],rows:[]}});
 });
 await openTool(page,/open menu analysis/i,/Menu Engineering/);
 await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 await page.getByRole('group',{name:'Menu selection'}).getByRole('checkbox',{name:'AMZ: Yakisoba',exact:true}).check();
 await page.getByRole('region',{name:'W&P qualifying portfolio'}).getByRole('button',{name:'Select Beef Yakisoba',exact:true}).click();
 const wheel=page.getByRole('region',{name:'Live TACT wheel'});
 await expect(wheel.getByRole('button',{name:'Beef Yakisoba: Brown'})).toBeVisible();
 await expect(wheel).toContainText('1 color contributions');
 expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('name-model color appears in wheel but not station export',async({page})=>{
 const rows=[{menu:'AMZ: Andes',item:'Spinach Dal',mrn:'0099.1',portion:'1 cup',portionOz:8,trueCost:1}];
 await page.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('recipe-library')?{ok:true,source:'supabase-recipe-items',rows}:{ok:true,records:[],rows:[]}}));
 await page.setViewportSize({width:390,height:1000});
 await openTool(page,/open menu analysis/i,/Menu Engineering/);
 await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 await page.getByRole('group',{name:'Menu selection'}).getByRole('checkbox',{name:'AMZ: Andes',exact:true}).check();
 await page.getByRole('region',{name:'W&P qualifying portfolio'}).getByRole('button',{name:'Select Spinach Dal',exact:true}).click();
 const wheel=page.getByRole('region',{name:'Live TACT wheel'});
 await expect(wheel.getByRole('button',{name:/Spinach Dal: Dark green|Spinach Dal: Green/})).toBeVisible();
 const download=page.waitForEvent('download');
 await page.getByRole('complementary',{name:'Station build'}).getByRole('button',{name:'Export station selections'}).click();
 const book=XLSX.read(await readFile(await(await download).path()));
 const exported=XLSX.utils.sheet_to_json(book.Sheets['Station selections'])[0];
 expect(exported['TACT Color']).toBe('Needs review');
});

test('exact catalog mixed-dish accent appears only in W&P wheel',async({page})=>{
 const rows=[{menu:'AMZ: Anisa',item:'Grilled Vegetables',mrn:'172546',portion:'4 ounce',portionOz:4,trueCost:1}];
 await page.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('recipe-library')?{ok:true,source:'supabase-recipe-items',rows}:{ok:true,records:[],rows:[]}}));
 await page.setViewportSize({width:390,height:1000});
 await openTool(page,/open menu analysis/i,/Menu Engineering/);
 await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 await page.getByRole('group',{name:'Menu selection'}).getByRole('checkbox',{name:'AMZ: Anisa',exact:true}).check();
 await page.getByRole('region',{name:'W&P qualifying portfolio'}).getByRole('button',{name:'Select Grilled Vegetables',exact:true}).click();
 const wheel=page.getByRole('region',{name:'Live TACT wheel'});
 await expect(wheel.getByRole('button',{name:'Grilled Vegetables: Green'})).toBeVisible();
 await expect(wheel).toContainText('1 color contributions');
});
