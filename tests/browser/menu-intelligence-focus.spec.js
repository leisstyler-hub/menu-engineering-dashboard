import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {openTool,collectUnexpectedPageErrors} from './smoke-helpers.js';
import {buildRecipePairwiseData,projectRecipePresence} from '../../src/features/menu-cross-utilization/recipePairwiseModel.js';
const market=JSON.parse(readFileSync(new URL('../../api/data/marketTrends.json',import.meta.url),'utf8'));
const recipes=projectRecipePresence(buildRecipePairwiseData([
 {menu:'Andes',version:'fixture',validated:true,recipes:[{variantKey:'1',ingredients:[{kind:'ingredient',name:'Chicken Thigh'},{kind:'ingredient',name:'Carrots'}]}]},
 {menu:'Balti',version:'fixture',validated:true,recipes:[{variantKey:'2',ingredients:[{kind:'ingredient',name:'Chicken Thigh'},{kind:'ingredient',name:'Coriander'}]}]},
 {menu:'Pho',version:'fixture',validated:true,recipes:[{variantKey:'3',ingredients:[{kind:'ingredient',name:'Chicken Thigh'}]}]},
]));
for(const width of [1440,390])test(`one history destination preserves pair context and scope at ${width}`,async({page})=>{
 const errors=collectUnexpectedPageErrors(page);await page.setViewportSize({width,height:900});
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data:recipes}}));
 await page.route('**/api/market-trends',r=>r.fulfill({json:{ok:true,data:market,refresh:{status:'current',lastSuccessfulAt:'2026-12-22T05:59:48Z'}}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await expect(page.getByRole('img',{name:/historical index chart/})).toHaveCount(0);
 await expect(page.getByRole('region',{name:'Market snapshot'})).toBeVisible();
 await page.screenshot({path:`../../.scratch/MI_FOCUS_OVERVIEW_${width}.png`,fullPage:true});
 await page.getByRole('button',{name:/open pairwise matrix/i}).click();await page.getByTitle(/Andes .* Balti:/).first().click();
 const pair=page.getByRole('dialog',{name:'Pair commodity analytics'}),evidence=pair.getByTestId('ingredient-evidence');
 await expect(pair.getByText('33%',{exact:true})).toBeVisible();
 await expect(pair.getByText('1 shared ingredients (ingredient name overlap only)',{exact:true})).toBeVisible();
 await expect(pair.getByRole('img',{name:/historical index chart/})).toHaveCount(0);
 await expect(evidence.getByRole('row',{name:/Chicken Thigh/})).toContainText('Both menus');
 await pair.screenshot({path:`../../.scratch/MI_FOCUS_PAIR_${width}.png`});
 await evidence.getByRole('combobox',{name:'Ingredient coverage'}).selectOption('unique');
 await expect(evidence.getByRole('row',{name:/Carrots/})).toContainText('Andes');
 await evidence.getByRole('combobox',{name:'Ingredient coverage'}).selectOption('shared');
 await evidence.getByRole('button',{name:'View Processed poultry market history',exact:true}).click();
 await expect(pair).toHaveCount(0);await expect(page.getByRole('heading',{name:'Market Trends',exact:true})).toBeVisible();
 await expect(page.getByRole('combobox',{name:'Trend category'})).toHaveValue('WPU0222');
 await expect(page.getByRole('combobox',{name:'Candidate ingredient scope'}).locator('option')).toHaveText(['Both compared menus','Andes','Balti']);
 await expect(page.getByRole('img',{name:'Processed poultry historical index chart'})).toBeVisible();
 await page.screenshot({path:`../../.scratch/MI_FOCUS_TRENDS_${width}.png`,fullPage:true});
 await expect(page.getByText(/Last attempt:/)).toBeHidden();
 await page.getByRole('combobox',{name:'History window'}).selectOption('12');
 await page.getByRole('slider',{name:'Inspect monthly observation'}).focus();await page.getByRole('slider',{name:'Inspect monthly observation'}).press('Home');
 await expect(page.getByTestId('selected-observation')).toContainText('2025-11');
 await page.getByRole('button',{name:'Back to Andes / Balti comparison',exact:true}).click();await expect(pair).toBeVisible();
 await expect(pair.getByText('33%',{exact:true})).toBeVisible();
 await expect(pair.getByText('1 shared ingredients (ingredient name overlap only)',{exact:true})).toBeVisible();
 await expect(pair.getByRole('heading',{name:/Andes.*Balti/})).toBeVisible();
 await evidence.getByRole('button',{name:'View Processed poultry market history',exact:true}).click();
 await page.getByRole('checkbox',{name:'Include RA menus'}).check();
 await expect(page.getByRole('button',{name:'Back to Andes / Balti comparison',exact:true})).toHaveCount(0);
 await page.getByRole('checkbox',{name:'Include RA menus'}).uncheck();
 await page.getByRole('button',{name:'Market Trends',exact:true}).click();
 await expect(page.getByRole('combobox',{name:'Candidate ingredient scope'}).locator('option')).toContainText(['All verified recipe menus','Andes','Balti','Pho']);
 await expect(page.getByRole('button',{name:'Back to Andes / Balti comparison',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();await expect(page.getByRole('img',{name:/historical index chart/})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(errors).toEqual([]);
});
