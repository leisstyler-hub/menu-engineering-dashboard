import { expect, test } from "@playwright/test";
import { collectUnexpectedPageErrors, expectNoAppProtection, expectNoUnexpectedPageErrors, openTool as openPlatformTool } from "./smoke-helpers.js";

async function openTool(page, buttonName, headingName) {
  await openPlatformTool(page, buttonName, headingName);
  await page.getByRole("combobox", { name: "Comparison source" }).selectOption("history");
  await page.getByRole("checkbox",{name:"Include RA menus",exact:true}).check();
  await page.getByText('Browse pillars and all menus',{exact:true}).click();
}

test("Menu Cross Utilization Tool opens with pillar strategy and the full menu list", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);

  await openTool(page, /open menu intelligence/i, /^Menu Intelligence$/);

  await expect(page.getByText("Amazon Region (FBE000)", { exact: true })).toBeVisible();
  await expect(page.getByText("Report date 2026-08-03", { exact: true })).toBeVisible();
  await page.getByText('About the comparison source',{exact:true}).click();
  await expect(page.getByText(/guidance only, not an automatic rotation rule/i)).toBeVisible();

  await expect(page.getByRole("heading", { name: "Cuisine pillar groupings" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Core Stations Pillar" })).toBeVisible();

  await expect(page.getByRole("heading", { name: "Menu cross-utilization list" })).toBeVisible();
  const chickleRow = page.getByRole("row", { name: /Chickle/ });
  await expect(chickleRow).toBeVisible();
  await expect(chickleRow.getByText("no ingredient data")).toBeVisible();
  await expect(page.getByRole("row", { name: /^Andes/ })).toBeVisible();

  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Menu Cross Utilization Tool pairwise matrix shows overlap detail in the required field order", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);

  await openTool(page, /open menu intelligence/i, /^Menu Intelligence$/);
  await page.getByRole("button", { name: /open pairwise matrix/i }).click();await page.getByRole("button",{name:"Restore",exact:true}).click();

  await expect(page.getByRole("heading", { name: "Ingredient overlap by menu pair" })).toBeVisible();
  await expect(page.getByText("Chickle has no ingredient data and is excluded from this grid.")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Chickle" })).toHaveCount(0);
  await expect(page.getByText("Pillar cross-utilization %").first()).toBeVisible();
  await page.getByText("Pillar cross-utilization %",{exact:true}).first().click();
  await expect(page.getByTestId("pillar-cross-use-Latin").getByText(/\d+%/)).toBeVisible();

  await page.getByTitle(/Andes × Cevicheria:/).click();

  const andesCevicheriaCell = page.getByTitle(/Andes .* Cevicheria:/).first();
  await expect(andesCevicheriaCell).toContainText(/\d+%/);
  const cellBox = await andesCevicheriaCell.boundingBox();
  expect(cellBox?.width).toBeGreaterThanOrEqual(34);
  expect(cellBox?.height).toBeGreaterThanOrEqual(34);
  const background = await andesCevicheriaCell.evaluate((element) => getComputedStyle(element).backgroundColor);
  const channels = background.match(/\d+(\.\d+)?/g)?.map(Number) ?? [];
  expect(channels[0]).toBeGreaterThan(channels[1]);
  expect(channels[0]).toBeGreaterThan(channels[2]);

  const detail = page.locator("aside", { hasText: "Pair Detail" });
  await expect(detail.getByRole("heading", { name: "Andes × Cevicheria" })).toBeVisible();
  await expect(detail.getByText("% Overlap")).toBeVisible();
  await expect(detail.getByText(/shared ingredients \(ingredient\/purchasing overlap only\)/i)).toBeVisible();
  await expect(detail.getByText(/Shared ingredients \(\d+\)/)).toBeVisible();
  await expect(detail.getByText(/Ordering \/ reuse opportunity/i)).toBeVisible();
  await expect(detail.getByText(/not proof of a shared recipe/i)).toBeVisible();

  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Menu Cross Utilization Tool gives long pair details more shared-ingredient space", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);

  await openTool(page, /open menu intelligence/i, /^Menu Intelligence$/);
  await page.getByRole("button", { name: /open pairwise matrix/i }).click();await page.getByRole("button",{name:"Restore",exact:true}).click();

  await page.getByTitle(/Curated Sandwiches .* Deli Core:/).click();

  const detail = page.getByTestId("pair-detail-panel");
  const sharedList = page.getByTestId("pair-detail-shared-ingredients");
  const reuseNote = page.getByTestId("pair-detail-reuse-opportunity");

  await expect(detail.getByRole("heading", { name: /Curated Sandwiches .* Deli Core/ })).toBeVisible();
  await detail.getByText(/Shared ingredients \(\d+\)/).click();
  await expect(sharedList.getByText(/Anchovy Fillets/)).toBeVisible();
  await expect(sharedList).toHaveCSS("overflow-y", "auto");

  const sharedListBox = await sharedList.boundingBox();

  expect(sharedListBox?.height).toBeGreaterThanOrEqual(100);
  await reuseNote.scrollIntoViewIfNeeded();
  await expect(reuseNote).toBeVisible();

  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Menu Cross Utilization Tool groups the pairwise matrix by pillar with self-match diagonal cells", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);

  await openTool(page, /open menu intelligence/i, /^Menu Intelligence$/);
  await expect(page.getByText("Pillar cross-utilization %").first()).toBeVisible();
  await expect(page.getByTestId("pillar-overview-Latin").getByText("Pillar cross-utilization %")).toBeVisible();
  await expect(page.getByTestId("pillar-overview-Latin").getByText(/Andes/)).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Pillar Cross-Use %" })).toBeVisible();
  await expect(page.getByRole("row", { name: /^Andes/ }).getByText(/\d+%/)).toHaveCount(2);

  await page.getByRole("button", { name: /open pairwise matrix/i }).click();await page.getByRole("button",{name:"Restore",exact:true}).click();

  await expect(page.getByTestId("pairwise-pillar-group-Latin")).toBeVisible();
  await expect(page.getByTestId("pairwise-self-cell-Andes")).toContainText("100%");
  await expect(page.getByTestId("pairwise-self-cell-Andes")).toHaveCSS("cursor", "default");
  await expect(page.getByTitle(/Andes .* Andes:/)).toHaveCount(0);

  const latinHeaderColor = await page.getByTestId("pairwise-pillar-group-Latin").evaluate((element) => getComputedStyle(element).borderLeftColor);
  expect(latinHeaderColor).not.toBe("rgb(226, 232, 240)");

  const matrixBox = await page.getByTestId("pairwise-matrix-grid").boundingBox();
  expect(matrixBox?.width).toBeGreaterThanOrEqual(1200);

  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

for(const viewport of [{width:1366,height:768},{width:1440,height:900},{width:390,height:844},{width:1920,height:1080},{width:2560,height:1440}]){
 test(`expanded Pairwise keeps the full grid and opens an accessible popup at ${viewport.width}px`,async({page})=>{
  const errors=collectUnexpectedPageErrors(page);
  await page.setViewportSize(viewport);await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
  await page.getByRole('button',{name:/open pairwise matrix/i}).click();await page.getByRole("button",{name:"Restore",exact:true}).click();
  const grid=page.getByTestId('pairwise-matrix-grid');const collapsed=await grid.boundingBox();
  await page.getByRole('button',{name:/^expand$/i}).click();
  const expanded=await grid.boundingBox();expect(expanded.width).toBeGreaterThan(viewport.width*0.9);expect(expanded.height).toBeGreaterThan(viewport.height*0.7);
  if(viewport.width===1440)await page.screenshot({path:'../../.scratch/PAIRWISE_LARGE_1440.png'});
  const cell=page.getByTitle(/Andes .* Cevicheria:/).first();await cell.click();
  const popup=page.getByRole('dialog',{name:'Pair commodity analytics'});await expect(popup).toBeVisible();
  await expect(popup.getByTestId('pair-detail-panel')).toContainText('% Overlap');
  expect(Math.abs((await grid.boundingBox()).width-expanded.width)).toBeLessThan(1);
  for(let i=0;i<8;i++){await page.keyboard.press('Tab');expect(await popup.evaluate(node=>node.contains(document.activeElement))).toBe(true);}
  for(let i=0;i<8;i++){await page.keyboard.press('Shift+Tab');expect(await popup.evaluate(node=>node.contains(document.activeElement))).toBe(true);}
  if(viewport.width===1440){for(const width of [1920,390,1440]){await page.setViewportSize({width,height:900});await expect(popup).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}}
  const back=page.getByRole('button',{name:/back to platform/i,includeHidden:true});await back.evaluate(node=>node.focus());expect(await popup.evaluate(node=>node.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');await expect(popup).toHaveCount(0);await expect(cell).toBeFocused();
  await expect(page.getByRole('button',{name:/^restore$/i})).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.getByRole('button',{name:/^expand$/i})).toBeFocused();
  expect((await grid.boundingBox()).width).toBe(collapsed.width);expect(await page.evaluate(()=>document.body.style.overflow)).toBe('');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expectNoUnexpectedPageErrors(errors);
 });
}

test("Menu Cross Utilization Tool stays usable on tablet and mobile viewports", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);

  await page.setViewportSize({ width: 820, height: 1180 });
  await openTool(page, /open menu intelligence/i, /^Menu Intelligence$/);
  await expect(page.getByRole("heading", { name: "Cuisine pillar groupings" })).toBeVisible();
  let horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(horizontalOverflow).toBeLessThanOrEqual(8);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Menu Intelligence" })).toBeVisible();
  await expect(page.getByRole("button", { name: /open pairwise matrix/i })).toBeVisible();
  horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(horizontalOverflow).toBeLessThanOrEqual(8);

  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

for(const width of [1440,2638,390])test(`Pairwise has bounded two-axis scrolling at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:/open pairwise matrix/i}).click();await page.getByRole("button",{name:"Restore",exact:true}).click();
 const grid=page.getByTestId('pairwise-matrix-grid');
 expect((await grid.boundingBox()).height).toBeLessThanOrEqual(720);
 for(const expanded of [false,true]){
  if(expanded)await page.getByRole('button',{name:'Expand',exact:true}).click();
  await grid.scrollIntoViewIfNeeded();
  const geometry=await grid.evaluate(n=>{n.scrollTo(n.scrollWidth,n.scrollHeight);return {x:n.scrollLeft,y:n.scrollTop,w:n.clientWidth,h:n.clientHeight,sw:n.scrollWidth,sh:n.scrollHeight,overflow:getComputedStyle(n).overflow};});
  expect(geometry.overflow).toBe('scroll');expect(geometry.y).toBeGreaterThan(0);
  if(geometry.sw>geometry.w)expect(geometry.x).toBeGreaterThan(0);
  const last=grid.locator('tbody tr:last-child td:last-child');await expect(last).toBeInViewport();
 }
});

for(const width of [4517,2675,1440,390])test(`opening Pairwise fills the browser by default at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:1000});await openTool(page,/open menu intelligence/i,/^Menu Intelligence$/);
 await page.getByRole('button',{name:/open pairwise matrix/i}).click();
 const matrix=page.getByRole('dialog',{name:'Ingredient overlap by menu pair',exact:true});await expect(matrix).toBeVisible();
 const cell=page.getByTitle(/Ciudad .* Chiang Mai:/).first();await cell.hover();await expect(page.getByRole('tooltip')).toHaveText('Ciudad x Chiang Mai');await expect(cell).toHaveCSS('outline-style','solid');await cell.focus();await expect(page.getByRole('tooltip')).toHaveText('Ciudad x Chiang Mai');
 const box=await matrix.boundingBox();expect(box.x).toBe(0);expect(box.y).toBe(0);expect(box.width).toBe(width);expect(box.height).toBe(1000);
 const grid=page.getByTestId('pairwise-matrix-grid');const g=await grid.boundingBox();expect(g.width).toBeGreaterThan(width*.85);expect(g.height).toBeGreaterThan(800);
 await grid.evaluate(n=>n.scrollTo(0,0));
 const label=await grid.locator('tbody tr:first-child th').boundingBox();
 expect(label.width).toBeLessThanOrEqual(180);
 const first=await grid.locator('tbody tr:first-child td').first().boundingBox();
 expect(first.x-g.x).toBeLessThanOrEqual(185);
 if(width===4517){const last=await grid.locator('tbody tr:first-child td').last().boundingBox();expect(last.x+last.width-g.x).toBeGreaterThan(g.width-30);expect(first.width).toBeGreaterThan(56);}
 await grid.evaluate(n=>n.scrollTo(n.scrollWidth,n.scrollHeight));await expect(grid.locator('tbody tr:last-child td:last-child')).toBeInViewport();
 await page.keyboard.press('Escape');await expect(matrix).toHaveCount(0);
});
