import {test,expect} from '@playwright/test';
import {openTool,collectUnexpectedPageErrors} from './smoke-helpers.js';
const rows=['Farro','Quinoa salad','Pita bread'].map((item,i)=>({menu:'AMZ: Balti',item,mrn:`000${i}.20`,portion:'1/2 cup',portionOz:4,trueCost:.5}));
for(const width of [390,768,1440])test(`food filters preserve station and remain usable at ${width}`,async({page})=>{
 const errors=collectUnexpectedPageErrors(page);
 await page.setViewportSize({width,height:950});
 await page.route('**/api/**',r=>r.fulfill({json:r.request().url().includes('recipe-library')?{ok:true,source:'supabase-recipe-items',rows}:{ok:true,rows:[],records:[]}}));
 await openTool(page,/open menu analysis/i,/Menu Engineering/);
 await page.getByRole('button',{name:'W&P Guidance',exact:true}).click();
 const view=page.getByRole('region',{name:'W&P qualifying portfolio'});
 const farro=view.getByRole('button',{name:'Select Farro',exact:true});
 await farro.click();
 await view.getByLabel('Portfolio category',{exact:true}).selectOption('Starches / grains');
 await view.getByLabel('Dietary priority',{exact:true}).selectOption('Vegetarian');
 await view.getByLabel('Service placement',{exact:true}).selectOption('Cold');
 await view.getByLabel('Search portfolio foods').fill('no-such-food');
 await expect(view.getByText('No foods match these filters')).toBeVisible();
 const clear=view.getByRole('button',{name:'Clear food filters',exact:true});
 await clear.click();
 await expect(view.getByLabel('Service placement',{exact:true})).toHaveValue('All');
 await expect(view.getByLabel('Search portfolio foods')).toHaveValue('');
 await expect(view.getByLabel('Portfolio category',{exact:true})).toHaveValue('All');
 await expect(view.getByLabel('Dietary priority',{exact:true})).toHaveValue('All');
 await expect(farro).toHaveAttribute('aria-pressed','true');
 await expect(view.locator('.wp-results-toolbar').getByRole('status')).toContainText('1 selected in your station');
 await expect(clear).toBeDisabled();
 for(const label of ['Portfolio category','Dietary priority','Service placement','Search portfolio foods']){
  const control=view.getByLabel(label,{exact:true});
  const box=await control.boundingBox();expect(box.height).toBeGreaterThanOrEqual(44);
  expect(await control.evaluate(el=>el.closest('label').innerText.trim().length)).toBeGreaterThan(0);
 }
 const station=page.getByRole('complementary',{name:'Station build'});
 await expect(station.getByTestId('station-food')).toHaveCount(1);
 await view.locator('.wp-browse').scrollIntoViewIfNeeded();
 await page.screenshot({path:`test-results/wp-ui-browse-${width}.png`});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBeTruthy();
 expect(errors).toEqual([]);
});
