import {test,expect} from '@playwright/test';
import {openTool} from './smoke-helpers.js';
import * as XLSX from 'xlsx';
import {readFile} from 'node:fs/promises';
for(const width of [390,1440])test(`compact controls, bay dragging, replacement and staff export ${width}`,async({page})=>{
 await page.setViewportSize({width,height:950});
 const rows=['Roasted carrots','Steamed rice','Grilled chicken'].map((item,i)=>({menu:'AMZ: Test',item,mrn:`000${i}.20`,portion:'1/2 cup',portionOz:4,trueCost:.4}));
 await page.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('recipe-library')?{ok:true,source:'supabase-recipe-items',rows}:{ok:true,rows:[],records:[]}}));
 await openTool(page,/open menu analysis/i,/Menu Engineering/);await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 const view=page.getByRole('region',{name:'W&P qualifying portfolio'}),station=page.getByRole('complementary',{name:'Station build'});
 await expect(view.getByLabel('Season preference')).toHaveCount(0);
 await view.getByText('Edit capacity',{exact:true}).click();await view.getByLabel('Hot full-pan spaces').fill('2');await view.getByLabel('Cold full-pan spaces').fill('1');await view.getByLabel('Ambient display positions').fill('0');await view.getByText('Edit capacity',{exact:true}).click();
 for(const row of rows)await view.getByRole('button',{name:`Select ${row.item}`,exact:true}).click();
 await station.scrollIntoViewIfNeeded();await expect(page.locator('.wp-bar-docked')).toBeVisible();const box=await page.locator('.wp-bar-docked').boundingBox();expect(box.height).toBeLessThan(220);expect(Math.abs(box.y+box.height-(width<768?794:950))).toBeLessThan(2);
 const card=station.getByTestId('station-food').filter({has:page.getByRole('button',{name:'Details for Roasted carrots',exact:true})});await card.getByText(/Daily offer & replenishment/).click();await card.getByLabel('Lightning LTO for Roasted carrots').check();await card.getByLabel('Lightning launch for Roasted carrots').selectOption('13');await card.getByLabel('Lightning replacement for Roasted carrots').selectOption({label:'Grilled chicken'});await expect(card.getByLabel('Lightning timezone for Roasted carrots')).toHaveCount(0);
 await station.getByRole('button',{name:'Open planogram builder',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Pan planogram builder'});await expect(dialog.getByRole('region',{name:/Planogram bay/})).toHaveCount(3);await expect(dialog.getByTestId('planogram-pan')).toHaveCount(2);await expect(dialog).toContainText('Bay 3 - Cold');
 const pans=dialog.getByTestId('planogram-pan');await pans.first().dragTo(pans.last());await expect(dialog.getByLabel('Position for Roasted carrots')).toHaveValue('7');
 await dialog.getByRole('button',{name:'Unlock bays',exact:true}).click();await expect(dialog.getByLabel('Bay for Roasted carrots')).toBeDisabled();await dialog.getByRole('region',{name:'Planogram bay 1',exact:true}).dragTo(dialog.getByRole('region',{name:'Planogram bay 3',exact:true}));await expect(dialog).toContainText('Bay 2 - Cold');await dialog.getByRole('button',{name:'Lock bays',exact:true}).click();
 await dialog.screenshot({path:`test-results/wp-dec5-planogram-${width}.png`});await dialog.getByRole('button',{name:'Close planogram',exact:true}).click();
 const pending=page.waitForEvent('download');await station.getByRole('button',{name:'Export station selections',exact:true}).click();const book=XLSX.read(await readFile(await(await pending).path()));const staff=XLSX.utils.sheet_to_json(book.Sheets['Staff plan']);expect(staff).toHaveLength(3);expect(staff[0].MRN).toBe('0000.20');expect(staff[0]['MRN serving size']).toBe('1/2 cup');expect(staff[2]['Replacement for']).toBe('Roasted carrots');
 await station.getByRole('button',{name:'Open planogram builder',exact:true}).click();await expect(dialog).toContainText('Bay 2 - Cold');await expect(dialog.getByLabel('Position for Roasted carrots')).toHaveValue('7');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
});

test('spinach and peas each contribute one readable specific shade',async({page})=>{
 const rows=['Cooked spinach','Peas'].map((item,i)=>({menu:'AMZ: Test',item,mrn:`shade-${i}`,portion:'1/2 cup',portionOz:4,trueCost:.4}));
 await page.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('recipe-library')?{ok:true,source:'supabase-recipe-items',rows}:{ok:true,rows:[],records:[]}}));
 await openTool(page,/open menu analysis/i,/Menu Engineering/);await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 for(const row of rows)await page.getByRole('button',{name:`Select ${row.item}`,exact:true}).click();
 const segments=page.getByTestId('tact-color-segment');await expect(segments).toHaveCount(2);await expect(segments.first().locator('path').first()).toHaveAttribute('fill','#285238');await expect(segments.first().locator('text')).toHaveAttribute('fill','#fff');await expect(segments.last().locator('path').first()).toHaveAttribute('fill','#99c85b');
});
