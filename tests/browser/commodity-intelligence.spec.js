import {expect,test} from '@playwright/test';
import {openTool} from './smoke-helpers.js';
import {buildRecipePairwiseData,projectRecipePresence} from '../../src/features/menu-cross-utilization/recipePairwiseModel.js';
const data=projectRecipePresence(buildRecipePairwiseData([
 {menu:'Andes',version:'fixture',validated:true,recipes:[{variantKey:'1',ingredients:[{kind:'ingredient',name:'Carrots'},{kind:'ingredient',name:'Chicken Thigh'}]}]},
 {menu:'Balti',version:'fixture',validated:true,recipes:[{variantKey:'2',ingredients:[{kind:'ingredient',name:'Carrots'},{kind:'ingredient',name:'Sesame Oil'}]}]},
]));
test('ingredient intelligence shows membership and unknown market coverage without changing overlap',async({page})=>{
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data}}));
 await page.route('**/api/market-trends',r=>r.fulfill({json:{ok:true,data:{status:'not-configured',reports:[],retrievedAt:null}}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Ingredient intelligence',exact:true})).toBeVisible();
 await expect(page.getByText('Market sources are unavailable. Ingredient-level market change and dollar impact remain unknown.')).toBeVisible();
 await page.getByRole('combobox',{name:'Ingredient coverage'}).selectOption('all');
 await expect(page.getByRole('row',{name:/Chicken Thigh/})).toContainText('Poultry');
 await expect(page.getByRole('row',{name:/Carrots/})).toContainText('Both menus');
 await expect(page.getByText(/including some cooking oils/)).toBeVisible();
 await page.getByRole('textbox',{name:'Find an ingredient'}).fill('sesame');
 await expect(page.getByRole('row',{name:/Sesame Oil/})).toContainText('Unreviewed');
 await expect(page.getByRole('row',{name:/Chicken Thigh/})).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
 await page.getByRole('button',{name:/open pairwise matrix/i}).click();
 await expect(page.getByTitle(/Andes .* Balti:/).first()).toContainText('33%');
});
test('catalog source failure is visible and historical source cannot claim ingredient intelligence',async({page})=>{
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data}}));
 await page.route('**/api/market-trends',r=>r.fulfill({status:503,json:{ok:false}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 await expect(page.getByText('Market sources are unavailable. Ingredient-level market change and dollar impact remain unknown.')).toBeVisible();
 await page.getByRole('combobox',{name:'Comparison source'}).selectOption('history');
 await expect(page.getByText('Choose Recipe ingredient records to use ingredient intelligence.')).toBeVisible();
});
