import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {openTool,collectUnexpectedPageErrors} from './smoke-helpers.js';
import {buildRecipePairwiseData,projectRecipePresence} from '../../src/features/menu-cross-utilization/recipePairwiseModel.js';
const market=JSON.parse(readFileSync(new URL('../../api/data/marketTrends.json',import.meta.url),'utf8'));
const recipes=projectRecipePresence(buildRecipePairwiseData([
 {menu:'Andes',version:'fixture',validated:true,recipes:[{variantKey:'1',ingredients:[{kind:'ingredient',name:'Chicken Thigh'},{kind:'ingredient',name:'Carrots'},{kind:'ingredient',name:'Coriander'}]}]},
 {menu:'Balti',version:'fixture',validated:true,recipes:[{variantKey:'2',ingredients:[{kind:'ingredient',name:'Chicken Thigh'},{kind:'ingredient',name:'Coriander'}]}]},
]));
test('renamed entry opens heat map and every shared ingredient has real category evidence or an unknown state',async({page})=>{
 const errors=collectUnexpectedPageErrors(page);
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data:recipes}}));
 await page.route('**/api/market-trends',r=>r.fulfill({json:{ok:true,data:market}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:/open pairwise matrix/i}).click();
 await page.getByTitle(/Andes .* Balti:/).first().click();
 const panel=page.getByTestId('ingredient-evidence');
 await expect(panel.getByRole('heading',{name:'What is driving this comparison?'})).toBeVisible();
 await expect(panel.getByRole('row',{name:/Chicken Thigh/})).toContainText('Processed poultry');
 await expect(panel.getByRole('row',{name:/Coriander/})).toContainText('Unmapped');
 await expect(panel.getByRole('row',{name:/Carrots/})).toHaveCount(0);
 await page.getByRole('button',{name:'Close pair analytics',exact:true}).click();
 await page.getByRole('button',{name:'Restore',exact:true}).click();
 await page.getByRole('button',{name:'Market Exposure Trends',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Market Exposure Trends',exact:true})).toBeVisible();
 await expect(page.getByText('Monthly producer-price indexes, not supplier prices.')).toBeVisible();
 await expect(page.getByRole('img',{name:/historical index chart/i})).toBeVisible();
 await page.getByRole('combobox',{name:'Trend category'}).selectOption('WPU0222');
 await expect(page.getByRole('heading',{name:'Processed poultry',exact:true})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Published ERS outlook',exact:true})).toBeVisible();
 await expect(page.getByText(/Annual percentage change/).first()).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
 expect(errors).toEqual([]);
});
test('market trends remain usable when recipe service fails and malformed market responses fail visibly',async({page})=>{
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({status:503,json:{ok:false}}));
 await page.route('**/api/market-trends',r=>r.fulfill({json:{ok:true,data:{unexpected:'bad'}}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Market Exposure Trends',exact:true}).click();
 await expect(page.getByText('Market sources are unavailable. No market change can be determined.')).toBeVisible();
 await expect(page.getByText('Demo')).toHaveCount(0);
});
