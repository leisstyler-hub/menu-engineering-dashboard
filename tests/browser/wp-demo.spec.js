import {test,expect} from '@playwright/test';
import {openTool,collectUnexpectedPageErrors} from './smoke-helpers.js';
import fs from 'node:fs';
import * as XLSX from 'xlsx';
import {readFile} from 'node:fs/promises';
const payload=JSON.parse(fs.readFileSync('tests/fixtures/wp-demo-catalog.json','utf8'));
for(const width of [1440,390])test(`Andes Pho complete working demo ${width}`,async({page})=>{
 test.setTimeout(90000);
 const errors=collectUnexpectedPageErrors(page),writes=[];
 await page.route('**/api/**',r=>{if(process.env.WP_DEMO_LIVE==='1'&&r.request().method()==='GET'&&r.request().url().includes('recipe-library'))return r.continue();if(r.request().method()!=='GET'&&!r.request().url().includes('/traffic/'))writes.push(r.request().url());return r.fulfill({json:r.request().url().includes('recipe-library')?payload:{ok:true,rows:[],records:[]}});});
 await page.setViewportSize({width,height:1000});await openTool(page,/open menu analysis/i,/Menu Engineering/);await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 const picker=page.getByRole('group',{name:'Menu selection'}),view=page.getByRole('region',{name:'W&P qualifying portfolio'});
 for(const menu of ['Andes','Pho']){
  await picker.getByRole('checkbox',{name:`AMZ: ${menu}`}).check();
  const foods=view.getByTestId('portfolio-food');await expect(foods.first()).toBeVisible();
  const n=await foods.count();expect(n).toBeGreaterThan(5);
  for(let i=0;i<n;i++)await foods.nth(i).click();
  const station=view.getByRole('complementary',{name:'Station build'});
  const wheel=view.getByRole('region',{name:'Live TACT wheel'});
  await expect(station.getByTestId('station-finished-pounds')).not.toHaveText('-');
  for(const id of ['station-planned-food-cost','station-projected-sales','station-projected-fc-','station-remaining-for-labor-other-costs'])await expect(station.getByTestId(id)).not.toHaveText('-');
  await expect(wheel.getByTestId('tact-intensity-segment').first()).toBeVisible();
  await expect(foods.first()).not.toContainText('Taste:');await expect(station).not.toContainText('Taste:');
  await expect(station.getByText(/Serving size/).first()).toBeVisible();
  await expect(wheel).not.toContainText('Needs review');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  const download=page.waitForEvent('download');await station.getByRole('button',{name:'Export station selections'}).click();
  const book=XLSX.read(await readFile(await(await download).path()));
  const exported=XLSX.utils.sheet_to_json(book.Sheets['Station selections']);
  expect(exported).toHaveLength(n);for(const row of exported){expect(typeof row['Planned finished lb']).toBe('number');expect(typeof row['Planned food cost']).toBe('number');expect(row['Source serving size']).toBeTruthy();}
  await wheel.scrollIntoViewIfNeeded();await wheel.screenshot({path:`../../WORK_LOGS/WP_DEMO_WHEEL_${menu}_${width}_2026_12_01.png`});
  await page.screenshot({path:`../../WORK_LOGS/WP_DEMO_${menu}_${width}_2026_12_01.png`,fullPage:false});
  await station.getByRole('button',{name:'Clear selections',exact:true}).click();await picker.getByRole('checkbox',{name:`AMZ: ${menu}`}).uncheck();
 }
 expect(errors).toEqual([]);expect(writes).toEqual([]);
});
