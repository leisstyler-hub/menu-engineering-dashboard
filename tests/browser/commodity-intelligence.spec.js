import {reportFeedFixture} from './report-feed-fixture.js';
import {expect,test} from '@playwright/test';
import {openTool} from './smoke-helpers.js';
import {buildRecipePairwiseData,projectRecipePresence} from '../../src/features/menu-cross-utilization/recipePairwiseModel.js';
const data=projectRecipePresence(buildRecipePairwiseData([
 {menu:'Andes',version:'fixture',validated:true,recipes:[{variantKey:'1',ingredients:[{kind:'ingredient',name:'Carrots'},{kind:'ingredient',name:'Chicken Thigh'}]}]},
 {menu:'Balti',version:'fixture',validated:true,recipes:[{variantKey:'2',ingredients:[{kind:'ingredient',name:'Carrots'},{kind:'ingredient',name:'Sesame Oil'}]}]},
]));

test('fresh fruit and wheat flour connect to source history while substitutes remain unmatched',async({page})=>{
 const coverage=projectRecipePresence(buildRecipePairwiseData([{menu:'Andes',version:'fixture',validated:true,recipes:[{variantKey:'coverage',ingredients:['Fresh Lime','All Purpose Flour','Almond Flour','Plum Tomatoes, Fresh'].map(name=>({kind:'ingredient',name}))}]}]));
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data:coverage}}));
 const {default:snapshot}=await import('../../api/data/marketTrends.json',{with:{type:'json'}});
 await page.route('**/api/market-trends',r=>r.fulfill({json:{ok:true,data:snapshot}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 const portfolio=page.getByRole('region',{name:'Commodity portfolio'});
 await expect(portfolio.getByRole('row',{name:/Fresh Lime/})).toContainText('Fresh fruits and melons / Candidate only');
 await expect(portfolio.getByRole('row',{name:/All Purpose Flour/})).toContainText('Wheat flour / Candidate only');
 await expect(portfolio.getByRole('button',{name:'Active signals (3)',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(portfolio.getByRole('row',{name:/Almond Flour/})).toHaveCount(0);
 await portfolio.getByText('Coverage details',{exact:true}).click();
 await portfolio.getByRole('button',{name:'Without category context (1)',exact:true}).click();
 await expect(portfolio.getByRole('row',{name:/Almond Flour/})).toContainText('No category suggestion');
 await portfolio.getByRole('button',{name:'Active signals (3)',exact:true}).click();
 await expect(portfolio.getByRole('row',{name:/Plum Tomatoes/})).toContainText('Fresh and dry vegetables / Candidate only');
 await portfolio.getByRole('button',{name:'Explore Fresh fruits and melons'}).click();
 await expect(portfolio.getByRole('row',{name:/Fresh Lime/})).toBeVisible();
 await expect(portfolio.getByRole('row',{name:/All Purpose Flour/})).toHaveCount(0);
});
test('ingredient intelligence shows membership and unknown market coverage without changing overlap',async({page})=>{
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data}}));
 await page.route('**/api/market-trends',r=>r.fulfill({json:{ok:true,data:{status:'not-configured',reports:[],retrievedAt:null}}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 await page.getByText('Compare two menus ingredient by ingredient',{exact:true}).click();
 await expect(page.getByRole('heading',{name:'Ingredient intelligence',exact:true})).toBeVisible();
 await expect(page.getByText('Market sources are unavailable. Ingredient-level market change and dollar impact remain unknown.')).toBeVisible();
 await page.getByRole('combobox',{name:'Ingredient coverage'}).selectOption('all');
 await expect(page.getByTestId('ingredient-evidence').getByRole('row',{name:/Chicken Thigh/})).toContainText('Poultry');
 await expect(page.getByTestId('ingredient-evidence').getByRole('row',{name:/Carrots/})).toContainText('Both menus');
 await expect(page.getByText(/including some cooking oils/)).toBeVisible();
 await page.getByRole('textbox',{name:'Find an ingredient'}).fill('sesame');
 await expect(page.getByTestId('ingredient-evidence').getByRole('row',{name:/Sesame Oil/})).toBeVisible();
 await expect(page.getByTestId('ingredient-evidence').getByRole('columnheader',{name:'Mapping',exact:true})).toHaveCount(0);
 await expect(page.getByTestId('ingredient-evidence').getByRole('row',{name:/Chicken Thigh/})).toHaveCount(0);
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
 await page.getByText('Compare two menus ingredient by ingredient',{exact:true}).click();
 await expect(page.getByText('Market sources are unavailable. Ingredient-level market change and dollar impact remain unknown.')).toBeVisible();
 await page.getByRole('combobox',{name:'Comparison source'}).selectOption('history');
 await expect(page.getByText('Choose Recipe ingredient records to use ingredient intelligence.')).toBeVisible();
});

test('common names retain original membership, exact overlap and accessible unknown movement',async({page})=>{
 const grouped=projectRecipePresence(buildRecipePairwiseData([
 {menu:'Andes',version:'fixture',validated:true,recipes:[{variantKey:'a',ingredients:[{kind:'ingredient',name:'Cilantro'}]}]},
 {menu:'Balti',version:'fixture',validated:true,recipes:[{variantKey:'b',ingredients:[{kind:'ingredient',name:'Cilantro, Fresh Chopped'}]}]},
 ]));
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data:grouped}}));
 await page.route('**/api/market-trends',r=>r.fulfill({status:503,json:{ok:false}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 await page.getByText('Compare two menus ingredient by ingredient',{exact:true}).click();
 const evidence=page.getByTestId('ingredient-evidence');
 await expect(evidence.getByRole('row',{name:/Cilantro/})).toContainText('Both menus');
 await expect(evidence.getByRole('columnheader',{name:'Reported market signals',exact:true})).toHaveCount(0);
 await evidence.getByText('Source names (2)',{exact:true}).click();
 await expect(evidence.getByText('Cilantro, Fresh Chopped / Balti',{exact:true})).toBeVisible();
 await evidence.getByRole('textbox',{name:'Find an ingredient'}).fill('fresh chopped');
 await expect(evidence.getByRole('row',{name:/Cilantro/})).toHaveCount(1);
 await page.setViewportSize({width:390,height:844});
 const badge=evidence.getByRole('button',{name:/Unknown \/ Category/});
 await badge.focus();await page.keyboard.press('Enter');
 await expect(page.getByRole('dialog',{name:'Category movement context'})).toContainText('No matched observations');
 await page.getByRole('button',{name:'Close movement context'}).click();
 await badge.click();await expect(page.getByRole('dialog',{name:'Category movement context'})).toBeVisible();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:/open pairwise matrix/i}).click();
 await expect(page.getByTitle(/Andes .* Balti:/).first()).toContainText('0%');
});

test('expired reporting stays in the archive instead of appearing current',async({page})=>{
 await page.clock.setFixedTime(new Date('2027-02-01T12:00:00Z'));
 await page.route('**/api/market-reports',r=>r.fulfill({json:reportFeedFixture}));
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data}}));
 await page.route('**/api/market-trends',r=>r.fulfill({status:503,json:{ok:false}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 const reports=page.getByRole('region',{name:'Reported market signals',exact:true});
 await expect(reports.locator('tbody tr')).toHaveCount(0);
 await reports.getByRole('checkbox',{name:'Include archived reports'}).check();
 await expect(reports.locator('tbody tr')).toHaveCount(30);
 await expect(reports.locator('tbody tr').first()).toContainText('Archived');
});
