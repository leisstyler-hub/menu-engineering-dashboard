import {reportFeedFixture} from './report-feed-fixture.js';
import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {openTool} from './smoke-helpers.js';
import {buildRecipePairwiseData,projectRecipePresence} from '../../src/features/menu-cross-utilization/recipePairwiseModel.js';
const market=JSON.parse(readFileSync(new URL('../../api/data/marketTrends.json',import.meta.url),'utf8'));
const data=projectRecipePresence(buildRecipePairwiseData([
 {menu:'Andes',version:'fixture',validated:true,recipes:[{variantKey:'1',ingredients:[{kind:'ingredient',name:'Chicken Thigh'},{kind:'ingredient',name:'Coriander'}]}]},
 {menu:'Balti',version:'fixture',validated:true,recipes:[{variantKey:'2',ingredients:[{kind:'ingredient',name:'Chicken Thigh'},{kind:'ingredient',name:'Carrots'}]}]},
],{expectedMenus:['Pho']}));
test.beforeEach(async({page})=>{
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data}}));
 await page.route('**/api/market-trends',r=>r.fulfill({json:{ok:true,data:market,refresh:{status:'not-activated'}}}));
});

for (const width of [1440,390]) test(`landing filters menus by pillar and clears the scope at ${width}px`, async ({page}) => {
 await page.setViewportSize({width,height:1000});
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 const menus=page.getByRole('region',{name:'Your menus',exact:true});
 await menus.getByRole('combobox',{name:'Filter menu cards by pillar'}).selectOption('Latin');
 await expect(menus.getByRole('article',{name:'Andes',exact:true})).toBeVisible();
 await expect(menus.getByRole('article',{name:'Balti',exact:true})).toHaveCount(0);
 await menus.getByRole('button',{name:'Clear menu filters'}).click();
 await expect(menus.getByRole('article',{name:'Balti',exact:true})).toBeVisible();
 await page.getByRole('combobox',{name:'Comparison source'}).selectOption('history');
 const firstCount=await menus.getByRole('article').count();
 expect(firstCount).toBe(9);
 await menus.getByRole('button',{name:/Show more menus/}).click();
 expect(await menus.getByRole('article').count()).toBeGreaterThan(firstCount);
 expect(await menus.getByRole('article').first().locator('..').evaluate(n=>getComputedStyle(n).overflowY)).toBe('visible');
 await page.screenshot({path:`../../.scratch/MENU_LANDING_ENHANCED_${width}.png`,fullPage:true});
});

for(const width of [1440,390])test(`menu cards lead the overview and index help supports hover focus and tap at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 const menus=page.getByRole('region',{name:'Your menus',exact:true});
 const andes=menus.getByRole('article',{name:'Andes',exact:true});
 await expect(andes).toContainText('1 recipe');await expect(andes).toContainText('2 ingredient names');
 await expect(andes).toContainText('1 shared with other menus');
 await expect(andes).not.toContainText('published market context');
 await expect(andes).not.toContainText('No published category context');
 await expect(menus.getByRole('article',{name:'Pho',exact:true})).toContainText('No supplied packet');
 await menus.getByRole('searchbox',{name:'Find your menu'}).fill('Balti');
 await expect(menus.getByRole('article',{name:'Andes',exact:true})).toHaveCount(0);
 await expect(menus.getByRole('article',{name:'Balti',exact:true})).toBeVisible();
 await menus.getByRole('searchbox',{name:'Find your menu'}).fill('missing menu');
 await expect(menus.getByRole('status')).toContainText('No menus match');
 await menus.getByRole('searchbox',{name:'Find your menu'}).fill('');
 await andes.getByRole('button',{name:/Compare with Balti/}).click();
 await expect(page.getByRole('dialog',{name:'Pair commodity analytics'})).toBeVisible();
 await page.getByRole('button',{name:'Close pair analytics'}).click();
 if(await page.getByRole('button',{name:'Restore',exact:true}).isVisible())await page.getByRole('button',{name:'Restore',exact:true}).click();
 await page.getByRole('button',{name:'Overview',exact:true}).click();
 await menus.screenshot({path:`../../.scratch/MENU_CARDS_DETAIL_${width}.png`});
 const help=page.getByRole('button',{name:'What does index mean?',exact:true});
 const tooltip=page.getByRole('tooltip');
 await help.hover();await expect(tooltip).toContainText('100 to 110 means a 10% rise');
 await tooltip.hover();await expect(tooltip).toBeVisible();
 await page.keyboard.press('Escape');await expect(tooltip).toBeHidden();
 await help.hover();await expect(tooltip).toBeVisible();
 await page.mouse.move(0,0);await expect(tooltip).toBeHidden();
 await help.focus();await expect(tooltip).toContainText('not a dollar price');
 await page.mouse.move(0,0);await expect(tooltip).toBeVisible();
 await help.press('Escape');await expect(tooltip).toBeHidden();
 await help.click();await expect(tooltip).toContainText('Each series has its own base period');
 await page.getByRole('region',{name:'Market history over time'}).screenshot({path:`../../.scratch/INDEX_HELP_DETAIL_${width}.png`});
 await page.screenshot({path:`../../.scratch/MENU_CARDS_INDEX_HELP_${width}.png`,fullPage:true});
 await help.press('Escape');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
test('overview leads with actual statistics, interactive monthly history and actionable pair rankings',async({page})=>{
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 const overview=page.getByRole('region',{name:'Menu intelligence overview'});
 await expect(overview.getByText('Available market signals',{exact:true})).toBeVisible();
 await expect(overview.getByText(/ingredient names have no category suggestion/)).toHaveCount(0);
 await expect(overview.getByRole('heading',{name:'Usable menu records'}).locator('..').locator('..')).toContainText('2 / 3');
 await expect(overview.getByRole('heading',{name:'Average ingredient overlap'}).locator('..').locator('..')).toContainText('33%');
 await expect(page.getByRole('heading',{name:'Cuisine pillar groupings'})).toBeHidden();
 await expect(page.getByRole('heading',{name:'Menu cross-utilization list'})).toBeHidden();
 const history=page.getByRole('region',{name:'Market history over time'});
 await expect(history).toHaveCSS('background-color','rgb(255, 255, 255)');
 await expect(history.getByRole('img',{name:'Processed poultry historical index chart'})).toBeVisible();
 await history.getByRole('combobox',{name:'History category'}).selectOption('WPU023');
 await expect(history.getByRole('img',{name:'Dairy products historical index chart'})).toBeVisible();
 await history.getByRole('combobox',{name:'History window'}).selectOption('12');
 await expect(history.getByRole('slider',{name:'Inspect monthly observation'})).toHaveAttribute('max','11');
 await history.getByRole('slider',{name:'Inspect monthly observation'}).focus();
 await history.getByRole('slider',{name:'Inspect monthly observation'}).press('Home');
 await expect(history.getByTestId('selected-observation')).toContainText('2025-11');
 await expect(overview.getByRole('img',{name:'Chicken Thigh appears in 2 of 2 menus',exact:true})).toBeVisible();
 await overview.getByRole('button',{name:/Andes.*Balti.*1 shared ingredient/}).click();
 await expect(page.getByTestId('ingredient-evidence')).toContainText('Chicken Thigh');
 await expect(page.getByTestId('ingredient-evidence').getByRole('columnheader',{name:'Mapping',exact:true})).toHaveCount(0);
 await expect(page.getByTitle(/Andes .* Balti:/).first()).toContainText('33%');
});
test('commodity portfolio links category bars to scoped ingredient names and menus',async({page})=>{
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 const portfolio=page.getByRole('region',{name:'Commodity portfolio'});
 await expect(portfolio.getByRole('img',{name:'Processed poultry: 1 candidate ingredient names in 2 menus',exact:true})).toBeVisible();
 await portfolio.getByRole('button',{name:'Explore Processed poultry',exact:true}).click();
 await expect(portfolio.getByRole('combobox',{name:'History category'})).toHaveValue('WPU0222');
 await expect(portfolio.getByRole('row',{name:/Chicken Thigh/})).toContainText('Andes / Balti');
 await expect(portfolio.getByRole('row',{name:/Carrots/})).toHaveCount(0);
 await portfolio.getByText('Coverage details',{exact:true}).click();
 await portfolio.getByRole('button',{name:'Without category context (1)',exact:true}).click();
 await expect(portfolio.getByRole('row',{name:/Coriander/})).toContainText('No category suggestion');
 await expect(portfolio.getByRole('row',{name:/Chicken Thigh/})).toHaveCount(0);
 await portfolio.getByRole('textbox',{name:'Search portfolio ingredients or menus'}).fill('missing');
 await expect(portfolio.getByText(/No ingredient names match/)).toBeVisible();
 for(const width of [1440,768,390,360]){await page.setViewportSize({width,height:900});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);}
 await portfolio.getByRole('textbox',{name:'Search portfolio ingredients or menus'}).fill('');
 await portfolio.getByRole('button',{name:'Explore Processed poultry',exact:true}).click();
 const card=portfolio.getByRole('article',{name:'Chicken Thigh',exact:true});
 await expect(card).toBeVisible();await card.getByText('View 2 menus',{exact:true}).click();
 await expect(card.getByText('Andes / Balti',{exact:true})).toBeVisible();
});
test('failed markets retain measured menu statistics and the directory still exposes coverage reasons',async({page})=>{
 await page.route('**/api/market-trends',r=>r.fulfill({status:503,json:{ok:false}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await expect(page.getByText('Market observations unavailable. Menu statistics remain usable.')).toBeVisible();
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 const portfolio=page.getByRole('region',{name:'Commodity portfolio'});
 await expect(portfolio.getByRole('button',{name:'Active signals (0)',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(portfolio.getByRole('row',{name:/Chicken Thigh/})).toHaveCount(0);
 await expect(portfolio.getByRole('status').filter({hasText:'No published market signals'})).toContainText('No published market signals');
 await portfolio.getByText('Coverage details',{exact:true}).click();
 await portfolio.getByRole('button',{name:'All ingredients (3)',exact:true}).click();
 await expect(portfolio.getByRole('row',{name:/Chicken Thigh/})).toBeVisible();
 await page.getByRole('button',{name:'Overview',exact:true}).click();
 await page.getByText('Browse pillars and all menus',{exact:true}).click();
 await expect(page.getByRole('row',{name:/Pho/})).toContainText('No supplied packet');
});

for(const width of [1440,390])test(`pair selection opens commodity analytics in a modal at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:/open pairwise matrix/i}).click();
 const grid=page.getByTestId('pairwise-matrix-grid');
 expect((await grid.boundingBox()).width).toBeGreaterThan(width*0.85);
 const cell=page.getByTitle(/Andes .* Balti:/).first();
 await cell.focus();await cell.press('Enter');
 const popup=page.getByRole('dialog',{name:'Pair commodity analytics'});
 await expect(popup).toBeVisible();
 await expect(popup.getByTestId('ingredient-evidence')).toContainText('Chicken Thigh');
 await expect(popup.getByRole('img',{name:'Processed poultry historical index chart'})).toBeVisible();
 const popupBox=await popup.boundingBox();expect(popupBox.width).toBeGreaterThan(width*0.85);
 await page.keyboard.press('Escape');await expect(popup).toHaveCount(0);await expect(cell).toBeFocused();
 await cell.click();await page.getByRole('button',{name:'Close pair analytics'}).click();
 if(await page.getByRole('button',{name:'Restore',exact:true}).isVisible())await page.getByRole('button',{name:'Restore',exact:true}).click();await expect(popup).toHaveCount(0);
});

test('collected report table preserves qualified direction and source evidence',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
 await page.route('**/api/market-reports',r=>r.fulfill({json:reportFeedFixture}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 const signals=page.getByRole('region',{name:'Reported market signals'});
 await expect(signals).toContainText('2026-12-01');
 await expect(signals.locator('tbody tr')).toHaveCount(30);
 await signals.evaluate(el=>el.scrollIntoView({block:'start'}));
 await page.screenshot({path:'../../.scratch/REPORT_FEED_PREVIEW.png'});
 await signals.getByRole('textbox',{name:'Find report'}).fill('blueberries');
 const apple=signals.getByRole('row',{name:/BLUEBERRIES.*PERU/});await expect(apple).toContainText('Context');
 await apple.getByText('Read market context').click();
 await expect(apple).toContainText('Prices Conventional slightly higher; Organic Unchanged.');
 await expect(apple.getByRole('link')).toHaveAttribute('href',/www.ams.usda.gov/);
 await signals.getByRole('textbox',{name:'Find report'}).fill('texas');
 await expect(signals.locator('tbody tr')).toHaveCount(30);
 await expect(signals).toContainText('Down');
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
});

for(const width of [1440,390])test(`tomato reporting drills through from Pairwise and returns to pair analytics at ${width}px`,async({page})=>{
 const tomato=projectRecipePresence(buildRecipePairwiseData([
 {menu:'Andes',version:'fixture',validated:true,recipes:[{variantKey:'1',ingredients:[{kind:'ingredient',name:'Tomatoes, Fresh'}]}]},
 {menu:'Balti',version:'fixture',validated:true,recipes:[{variantKey:'2',ingredients:[{kind:'ingredient',name:'Tomatoes, Fresh'}]}]}
 ]));
 await page.route('**/api/recipe-pairwise',r=>r.fulfill({json:{ok:true,data:tomato}}));
 await page.setViewportSize({width,height:900});await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:/open pairwise matrix/i}).click();await page.getByTitle(/Andes .* Balti:/).first().click();
 const pair=page.getByRole('dialog',{name:'Pair commodity analytics'});
 const row=pair.getByTestId('ingredient-evidence').getByRole('row',{name:/Tomatoes, Fresh/});
 await expect(row).toContainText('Up');await expect(row).toContainText('Down');
 await page.screenshot({path:`../../.scratch/PAIRWISE_ANALYTICS_${width}.png`});
 await row.getByRole('button',{name:/Read tomatoes reporting/}).click();
 const report=page.getByRole('dialog',{name:'Tomatoes reporting'});await expect(report).toBeVisible();
 await expect(report).toContainText('Nogales, Arizona');await expect(report).toContainText('2026-11-27');
 await expect(report.getByRole('article',{name:'Vine-ripe tomatoes, 5x5 and 5x6'})).toContainText('higher');
 const up=report.getByRole('article',{name:'Vine-ripe tomatoes, 5x5 and 5x6'}).getByText(/Up \/ Reported/);await expect(up).toHaveCSS('color','rgb(153, 27, 27)');
 for(let i=0;i<5;i++){await page.keyboard.press('Tab');expect(await report.evaluate(node=>node.contains(document.activeElement))).toBe(true);}
 await page.screenshot({path:`../../.scratch/TOMATO_REPORTING_${width}.png`});
 await page.keyboard.press('Escape');await expect(report).toHaveCount(0);await expect(pair).toBeVisible();
 await expect(row.getByRole('button',{name:/Read tomatoes reporting/})).toBeFocused();
 await page.getByRole('button',{name:'Close pair analytics'}).click();
 if(await page.getByRole('button',{name:'Restore',exact:true}).isVisible())await page.getByRole('button',{name:'Restore',exact:true}).click();await expect(pair).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

for(const width of [1440,390])test(`landing groups statistics and offers large Pairwise controls at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 const navigation=page.getByRole('navigation',{name:'Menu intelligence views'});
 const pairwise=navigation.getByRole('button',{name:/open pairwise matrix/i});
 expect((await pairwise.boundingBox()).height).toBeGreaterThanOrEqual(48);
 const overview=page.getByRole('region',{name:'Menu intelligence overview'});
 await expect(overview.getByRole('region',{name:'Menu coverage',exact:true})).toContainText('2 / 3');
 await expect(overview.getByRole('region',{name:'Ingredient reuse',exact:true})).toContainText('33%');
 const pair=overview.getByRole('button',{name:/Andes.*Balti.*1 shared ingredient/});
 expect((await pair.boundingBox()).height).toBeGreaterThanOrEqual(72);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.screenshot({path:`../../.scratch/MENU_INTELLIGENCE_LANDING_${width}.png`,fullPage:true});
 await page.getByText('Browse pillars and all menus',{exact:true}).click();
 const table=page.getByRole('table',{name:'Menu ingredient coverage'});
 await expect(table.getByRole('columnheader')).toHaveCount(7);
 await expect(table.getByRole('row',{name:/Andes/})).toContainText('50%');
 await page.getByRole('textbox',{name:'Search menus',exact:true}).fill('Balti');
 await expect(table.getByRole('row',{name:/Andes/})).toHaveCount(0);
 await expect(table.getByRole('row',{name:/Balti/})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.screenshot({path:`../../.scratch/MENU_INTELLIGENCE_TABLE_${width}.png`,fullPage:true});
});

test('bundled release snapshot is useful without claiming automatic updates',async({page})=>{
 await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
 await page.route('**/api/market-reports',r=>r.fulfill({json:{...reportFeedFixture,status:'not-activated',lastSuccessfulAt:null,delivery:'bundled-snapshot'}}));
 await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:'Commodity Intelligence',exact:true}).click();
 const signals=page.getByRole('region',{name:'Reported market signals'});
 await expect(signals).toContainText('Automatic updates are not active');
 await expect(signals.locator('tbody tr')).toHaveCount(30);
 await expect(signals).not.toContainText('Last successful check:');
});
