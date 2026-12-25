import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import XLSX from "xlsx";
import JSZip from "jszip";

import { COMMISSARY_PREP_BOARD_PILOT_WEEK, buildOrderRecord, emptyGlobalOrder, dailyGlobalCycleForWeek, emptyDailyGlobalOrder, deliCycleForWeek, emptyDeliOrder, emptyFreshFiveOrder, emptyGrillOrder, emptyQuantities, firstOpenWeek } from "../../src/features/commissary-ordering/commissaryModel.js";
import { COMMISSARY_ORDER_ITEMS, COMMISSARY_PREVIOUS_ORDER_ITEMS } from "../../src/features/commissary-ordering/commissaryCatalog.js";
import { buildCommissaryMetadataRecord } from "../../src/features/commissary-ordering/commissaryMetadata.js";
import { GRILL_LTO_PROGRAM } from "../../src/features/commissary-ordering/grillLtoCatalog.js";
import { BALTI_PILOT_MENU } from "../../src/features/commissary-ordering/baltiPilotCatalog.js";
import { DELI_ORDERING_PROGRAM } from "../../src/features/commissary-ordering/deliCycleCatalog.js";
import { GLOBAL_ORDERING_PROGRAM } from "../../src/features/commissary-ordering/globalCycleCatalog.js";
import { BREAKFAST_ORDERING_PROGRAM } from "../../src/features/commissary-ordering/breakfastCatalog.js";
import { DAILY_GLOBAL_PROGRAMS } from "../../src/features/commissary-ordering/dailyGlobalCatalog.js";
import { collectUnexpectedPageErrors, expectNoAppProtection, expectNoUnexpectedPageErrors, openTool } from "./smoke-helpers.js";

async function mockOrders(page, records = [], rotationRecords = [], options = {}) {
  const writes = [];
  const storedRecords = new Map(records.map((record) => [record["Record ID"], record]));
  let failedOrderWritesRemaining = Number(options.failOrderWrites || 0);
  const grillItems = [...new Map([...GRILL_LTO_PROGRAM.cycleWeeks.flatMap((week) => [...week.setA, ...week.setB]), ...GRILL_LTO_PROGRAM.coreItems].map((item, index) => [item.mrn, {
    menu: GRILL_LTO_PROGRAM.menu,
    item: item.name,
    mrn: item.mrn,
    portion: item.category === "side" ? "1 serving" : "1 sandwich",
    trueCost: Number((3 + index / 10).toFixed(4)),
  }])).values()];
  const deliItems = [...new Map(DELI_ORDERING_PROGRAM.cycleWeeks.flatMap((week) => week.items).map((item, index) => [item.mrn, {
    menu: DELI_ORDERING_PROGRAM.menu,
    item: item.name,
    mrn: item.mrn,
    portion: "1 sandwich",
    trueCost: options.deliCostsByMrn?.[item.mrn] ?? Number((2.5 + index / 10).toFixed(4)),
  }])).values()];
  const globalItems = [...new Map(GLOBAL_ORDERING_PROGRAM.cycleWeeks.flatMap(({ menus }) => menus.flatMap(({ items }) => items)).map((item, index) => [`${item.menu}|${item.mrn}|${item.portion}`, {
    menu: item.menu,
    item: item.name,
    mrn: item.mrn,
    portion: item.portion,
    trueCost: Number((1.5 + index / 100).toFixed(4)),
  }])).values()];
  const breakfastItems = BREAKFAST_ORDERING_PROGRAM.items.map((item, index) => ({ menu: BREAKFAST_ORDERING_PROGRAM.menu, item: item.name, mrn: item.mrn, portion: item.portion, trueCost: Number((2 + index / 10).toFixed(4)) }));
  const dailyGlobalItems = [...new Map(Object.values(DAILY_GLOBAL_PROGRAMS).flatMap((program) => program.cycleWeeks.flatMap(({ days }) => days.flatMap((day) => [day.animal, day.vegetarian].map((item) => ({ menu: day.menu, item: item.name, mrn: item.mrn, portion: item.portion, trueCost: 4.25 }))))).map((item) => [`${item.menu}|${item.mrn}`, item])).values()];
  await page.route("**/api/recipe-library?scope=all", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, source: "supabase-recipe-items", rows: [...grillItems, ...deliItems, ...globalItems, ...breakfastItems, ...dailyGlobalItems] }) }));
  // Isolate the ingredient service; individual transfer-contract tests override this fixture.
  await page.route("**/api/transfer-breakdown?**", (route) => route.fulfill({ json: {
    ok: true, components: [{ ingredientMrn: "fixture-ingredient", ingredientName: "Fixture ingredient", quantity: 1, unit: "each", glCode: "4111005", allocationPerPortion: 1 }],
  } }));
  await page.route("**/api/commissary/draft-observation", route => {
    options.draftEvents?.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, json:{ok:true} });
  });
  await page.route("**/api/storage/records**", async (route) => {
    if (route.request().method() === "GET") {
      const requestedRecords = new URL(route.request().url()).searchParams.get("tool") === "rotation" ? rotationRecords : records;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, records: requestedRecords }) });
    }
    const body = route.request().postDataJSON();
    if (body.action === "setCommissaryGlobalWeekOptOut") {
      const key = `commissaryOrder|${body.cafe.toLowerCase()}|${body.weekStart}`;
      const previous = storedRecords.get(key) || buildOrderRecord(body);
      const record = { ...previous, globalWeekOptOut: body.optedOut };
      storedRecords.set(key, record);
      const index = records.findIndex((row) => row["Record ID"] === key);
      if (index < 0) records.push(record);
      else records[index] = record;
      writes.push(body);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, record }) });
    }
    const patchedRecord = body.action === "patchCommissaryOrder"
      ? { ...(storedRecords.get(body.recordId) || {}), ...(body.patch || {}), "Record ID": body.recordId }
      : null;
    const writtenRecords = patchedRecord ? [patchedRecord] : (body.records || []);
    if (failedOrderWritesRemaining > 0 && writtenRecords[0]?.["Record Type"] === "Commissary Order") {
      failedOrderWritesRemaining -= 1;
      return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ ok: false, message: "Temporary storage interruption" }) });
    }
    if (body.includeReceipt && patchedRecord) {
      patchedRecord.updatedAt = "2026-12-15T19:04:05.000Z";
      options.adjustReceiptSnapshot?.(patchedRecord);
    }
    writtenRecords.forEach((record) => storedRecords.set(record["Record ID"], record));
    writes.push({ ...body, records: writtenRecords });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, synced: 1, recordId: body.recordId, updatedAt: patchedRecord?.updatedAt, ...(body.includeReceipt ? { savedRecord: patchedRecord } : {}) }) });
  });
  return writes;
}

test("cafe and service-week controls stay separated at mobile, tablet, and desktop widths", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await mockOrders(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1024, height: 900 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(viewport);
    const cafeBox = await page.getByLabel("Your cafe").boundingBox();
    const weekBox = await page.getByLabel("Service week").boundingBox();
    expect(cafeBox).not.toBeNull();
    expect(weekBox).not.toBeNull();

    const overlapWidth = Math.min(cafeBox.x + cafeBox.width, weekBox.x + weekBox.width) - Math.max(cafeBox.x, weekBox.x);
    const overlapHeight = Math.min(cafeBox.y + cafeBox.height, weekBox.y + weekBox.height) - Math.max(cafeBox.y, weekBox.y);
    expect(overlapWidth > 0 && overlapHeight > 0, `${viewport.width}px controls overlap`).toBe(false);
    expect(cafeBox.x).toBeGreaterThanOrEqual(0);
    expect(weekBox.x).toBeGreaterThanOrEqual(0);
    expect(cafeBox.x + cafeBox.width).toBeLessThanOrEqual(viewport.width);
    expect(weekBox.x + weekBox.width).toBeLessThanOrEqual(viewport.width);
  }

  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("TEST WEEK stays first and exposes seven prior-day production tabs", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-04T20:00:00Z") });
  const writes = await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  const week = page.getByLabel("Service week");
  await expect(week.locator("option").first()).toHaveText("TEST WEEK");
  await week.selectOption("2099-12-07");
  await page.getByLabel("Your cafe").selectOption("Blueshift");
  await expect(page.getByTestId("commissary-two-day-global-builder")).toBeVisible();
  await expect(page.getByText("Delivery Sunday 12/6", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Monday 12/7 service", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Prep Board" }).click();
  const board = page.getByTestId("tabbed-prep-board");
  await expect(board).toBeVisible();
  await expect(board.locator("button").filter({ hasText: /^Delivery / })).toHaveCount(7);
  await expect(page.getByRole("heading", { name: "Recipe Trace v2", exact: true })).toHaveCount(0);
  expect(writes).toHaveLength(0);
});

test("ordering grid is the only horizontal slider and stops at the final item", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await mockOrders(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  const scroller = page.getByRole("table").locator("..");
  await expect(scroller).toBeVisible();

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1024, height: 900 },
    { width: 1440, height: 1000 },
  ]) {
    await page.setViewportSize(viewport);
    const metrics = await page.evaluate(() => {
      const horizontalScrollers = [...document.querySelectorAll("*")].filter((node) => {
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        return ["auto", "scroll"].includes(style.overflowX)
          && node.scrollWidth > node.clientWidth + 1
          && rect.width > 10
          && rect.height > 10;
      });
      return {
        viewportWidth: document.documentElement.clientWidth,
        documentWidth: document.documentElement.scrollWidth,
        horizontalScrollerCount: horizontalScrollers.length,
      };
    });
    expect(metrics.documentWidth, `${viewport.width}px document overflow`).toBe(metrics.viewportWidth);
    expect(metrics.horizontalScrollerCount, `${viewport.width}px horizontal sliders`).toBe(1);

    await scroller.evaluate((node) => { node.scrollLeft = node.scrollWidth - node.clientWidth; });
    const scrollerBox = await scroller.boundingBox();
    const finalHeaderBox = await page.getByRole("columnheader").last().boundingBox();
    expect(scrollerBox).not.toBeNull();
    expect(finalHeaderBox).not.toBeNull();
    expect(Math.abs((finalHeaderBox.x + finalHeaderBox.width) - (scrollerBox.x + scrollerBox.width))).toBeLessThanOrEqual(1.5);
  }

  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("every delivery control uses dated delivery and service labels from the 12/7 service week forward", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-10T20:00:00Z") });
  await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByLabel("Service week").selectOption("2026-12-07");
  await expect(page.getByText("Delivery Friday 12/4", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Monday 12/7 service", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Delivery Monday 12/7", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Tuesday 12/8–Wednesday 12/9 service", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Delivery Wednesday 12/9", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Thursday 12/10–Friday 12/11 service", { exact: true }).first()).toBeVisible();

  await page.getByLabel("Service week").selectOption("2026-11-30");
  await expect(page.getByText("Friday 11/27", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Delivery Friday 11/27", { exact: true })).toHaveCount(0);
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Commissary Ordering Tool saves separate delivery quantities only on click", async ({ page }) => {
  const now = new Date("2026-12-01T19:00:00Z");
  await page.clock.setFixedTime(now);
  const pageErrors = collectUnexpectedPageErrors(page);
  const writes = await mockOrders(page, [buildCommissaryMetadataRecord()]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await expect(page.getByText("Select your cafe to begin")).toBeVisible();
  await expect(page.getByLabel("Your cafe").locator("option")).toContainText([
    "Select cafe",
    "Nessie 30159",
    "Cricket 22472",
    "Dawson 28675",
    "Sonic",
    "Blueshift",
    "Bingo",
    "Grace",
    "Everest",
    "Dynamo",
    "Gemini",
    "Astra",
    "Eclipse",
    "Odyssey",
    "Doppler",
    "Day 1",
    "Nitro",
    "Re:Invent",
    "Brazil Coffee",
    "Roxanne Coffee",
    "Arizona Coffee",
    "Zoka Coffee",
  ]);
  await expect(page.getByLabel("Your cafe")).not.toContainText(/\bPC\s+\d{5}\b/);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await expect(page.getByText("Green Peas", { exact: true })).toBeVisible();
  await expect(page.getByText("Frozen Peas", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Blanched Green Beans", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/requires mixing/i)).toHaveCount(0);
  await expect(page.getByText(/new recipe/i)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /generate transfer/i })).toBeDisabled();
  await page.getByLabel("Grill Set A sandwich").selectOption({ index: 1 });
  await page.getByLabel("Grill Set B sandwich").selectOption({ index: 1 });
  await page.getByLabel(/^(?:Delivery )?Friday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/).fill("1");
  await page.getByLabel(/^(?:Delivery )?Monday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/).fill("2");
  await page.getByLabel(/^(?:Delivery )?Wednesday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/).fill("1");
  await page.getByLabel(/^(?:Delivery )?Monday \d+\/\d+ Green Peas quantity$/).fill("1.25");
  const cucumber = COMMISSARY_ORDER_ITEMS.find((row) => row.name === "English Cucumbers, Fresh, Sliced, Half");
  await expect(page.getByRole("button", { name: /^save order$/i })).toBeVisible();
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  const generateButton = page.getByRole("button", { name: /generate transfer/i });
  await expect(generateButton).toBeEnabled();
  const transferDownload = page.waitForEvent("download");
  await generateButton.click();
  const transferFile = await transferDownload;
  expect(transferFile.suggestedFilename()).toMatch(/Commissary Order Cricket.*Expense Transfer\.xlsx/);
  const transferWorkbook = XLSX.readFile(await transferFile.path());
  const transferRows = XLSX.utils.sheet_to_json(transferWorkbook.Sheets[transferWorkbook.SheetNames[0]], { header: 1, defval: "" });
  // The fixture expands each ordered item into an ingredient row plus separate waste.
  expect(transferRows).toContainEqual(expect.arrayContaining(["4111005", "22472", "4111005", "FIXTURE INGREDIENT, 1.25 EA, COMM", 11.35]));
  expect(transferRows).toContainEqual(expect.arrayContaining(["4111011", "22472", "4111011", "WASTE, 1.25 PORTION, COMM", 0.47]));
  const bomDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: /^prep list$/i }).click();
  const prepListFile = await bomDownload;
  expect(prepListFile.suggestedFilename()).toMatch(/Cricket Commissary Prep List.*\.xlsx/);
  const bomWorkbook = XLSX.readFile(await prepListFile.path(), { cellStyles: true });
  expect(bomWorkbook.SheetNames).toEqual(["Friday Prep List", "Monday Prep List", "Wednesday Prep List", "Friday Delivery Map", "Monday Delivery Map", "Wednesday Delivery Map", "Power Automate"]);
  expect(bomWorkbook.Sheets["Monday Prep List"].A1.s.fgColor.rgb).toBe("17365D");
  const prepRows = XLSX.utils.sheet_to_json(bomWorkbook.Sheets["Monday Prep List"], { header: 1, defval: "" });
  expect(prepRows[2].slice(0, 3)).toEqual(["Ingredient / item", "Total quantity", "Order unit"]);
  expect(bomWorkbook.Workbook.Sheets.find((sheet) => sheet.name === "Power Automate")?.Hidden).toBe(1);
  expect(bomWorkbook.Sheets["Monday Delivery Map"].A4.s.fgColor.rgb).toBe("D9EAF7");
  const fridayRows = XLSX.utils.sheet_to_json(bomWorkbook.Sheets["Friday Delivery Map"], { header: 1, defval: "" });
  const mondayRows = XLSX.utils.sheet_to_json(bomWorkbook.Sheets["Monday Delivery Map"], { header: 1, defval: "" });
  const wednesdayRows = XLSX.utils.sheet_to_json(bomWorkbook.Sheets["Wednesday Delivery Map"], { header: 1, defval: "" });
  expect(fridayRows).toContainEqual(expect.arrayContaining(["Cricket", "Salad Bar", "English Cucumbers, Fresh, Sliced, Half", cucumber.mrn, 1]));
  expect(mondayRows).toContainEqual(expect.arrayContaining(["Cricket", "Salad Bar", "English Cucumbers, Fresh, Sliced, Half", cucumber.mrn, 2]));
  expect(mondayRows).toContainEqual(expect.arrayContaining(["Cricket", "Salad Bar", "Green Peas", "62341", 1.5]));
  expect(wednesdayRows).toContainEqual(expect.arrayContaining(["Cricket", "Salad Bar", "English Cucumbers, Fresh, Sliced, Half", cucumber.mrn, 1]));
  expect(writes).toHaveLength(1);
  expect(writes[0].action).toBe("patchCommissaryOrder");
  expect(writes[0].context.tool).toBe("commissaryOrders");
  expect(writes[0].records[0].orderUnitVersion).toBe(2);
  expect(writes[0].records[0].commissaryMetadataVersion).toBe(buildCommissaryMetadataRecord().metadataVersion);
  expect(writes[0].records[0].quantities[cucumber.id]).toEqual({ friday: 1, monday: 2, wednesday: 1 });
  const packetDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: /packout packet/i }).click();
  const packetFile = await packetDownload;
  expect(packetFile.suggestedFilename()).toBe(`Commissary Packout Packet ${firstOpenWeek(now)}.pdf`);
  expect(new TextDecoder().decode((await readFile(await packetFile.path())).subarray(0, 8))).toBe("%PDF-1.4");
  expect(writes).toHaveLength(2);
  expect(writes[1].records[0]["Record Type"]).toBe("Commissary Packout Packet");
  expect(writes[1].records[0].packet.pages.length).toBeGreaterThan(0);
  expect(writes[1].records[0].packet.pages.every(({ cafe }) => cafe === "Cricket")).toBe(true);
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Historical Cricket Deli transfer includes every ingredient even if prepared in unit for Global", async ({ page }) => {
  const weekStart = "2026-12-14";
  const mrn = "37311.43";
  const itemWasteCost = 3.1234;
  const quantity = 10;
  const deli = emptyDeliOrder(weekStart);
  deli.items[mrn] = { mrn, item: "Chicken Caesar Wrap", portion: "1 wrap", itemWasteCost: 2.89 };
  deli.quantities[mrn] = { friday: 2, monday: 3, wednesday: 5 };
  const record = buildOrderRecord({ cafe: "Cricket", weekStart, quantities: emptyQuantities(weekStart), deli });
  const writes = await mockOrders(page, [buildCommissaryMetadataRecord(), record], [], { deliCostsByMrn: { [mrn]: itemWasteCost } });
  const queries = [];
  await page.route("**/api/transfer-breakdown?**", route => {
    queries.push(Object.fromEntries(new URL(route.request().url()).searchParams));
    return route.fulfill({json:{ok:true,components:[
      {ingredientMrn:"chicken",ingredientName:"Chicken Breast Raw",quantity:1,unit:"each",glCode:"4111003",allocationPerPortion:1},
      {ingredientMrn:"naan",ingredientName:"Bread, Naan",quantity:1,unit:"each",glCode:"4111005",allocationPerPortion:1},
      {ingredientMrn:"lettuce",ingredientName:"Lettuce",quantity:1,unit:"each",glCode:"4111012",allocationPerPortion:1}
    ]}});
  });
  await page.clock.install({ time: new Date("2026-12-14T16:00:00Z") });
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  const button = page.getByRole("button", { name: /^generate transfers$/i });
  await expect(button).toBeEnabled();
  const download = page.waitForEvent("download");
  await button.click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/Commissary Order Cricket.*Expense Transfer\.xlsx/);
  const wb = XLSX.readFile(await file.path(), { cellStyles: true });
  const data = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "" }).slice(1);
  expect(data).toHaveLength(4);
  expect(data.every((row) => row[1] === "22472" && row[0] === row[2])).toBe(true);
  expect(data.map(row=>row[0])).toEqual(["4111003","4111005","4111012","4111011"]);
  expect(queries).toContainEqual(expect.objectContaining({mrn,contract: "ingredient-reference-v1", quantity: "1", recipeSource: "menu-library-drilldown"}));
  expect(data.reduce((sum, row) => sum + Math.round(row[4] * 100), 0)).toBe(Math.round(quantity * deli.items[mrn].itemWasteCost * 100));
  expect(writes).toHaveLength(0);
});


test("manual Save Order immediately saves only the selected cafe and week", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-15T19:00:00Z"));
  await page.addInitScript(() => {
    const set = window.setTimeout.bind(window);
    // Give the test a deterministic window to click before the normal debounce and retry.
    window.setTimeout = (fn, delay, ...args) => set(fn, delay === 800 || delay === 1000 ? 5000 : delay, ...args);
  });
  const writes = await mockOrders(page, [buildCommissaryMetadataRecord()], [], { failOrderWrites: 1, adjustReceiptSnapshot: (record) => {
    const cucumber = COMMISSARY_ORDER_ITEMS.find(({ name }) => name === "English Cucumbers, Fresh, Sliced, Half");
    record.quantities[cucumber.id].wednesday = 13;
  } });
  const downloads = [];
  page.on("download", (download) => downloads.push(download));
  await page.setViewportSize({ width: 390, height: 844 });
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  const cafe = page.getByLabel("Your cafe");
  const week = page.getByLabel("Service week");
  const save = page.getByRole("button", { name: "Save Order", exact: true });
  await cafe.selectOption("Dawson");
  await week.selectOption("2026-12-14");
  await expect(save).toBeDisabled();
  await cafe.selectOption("Roxanne Coffee");
  await expect(save).toBeDisabled();
  await cafe.selectOption("Dawson");
  await week.selectOption("2026-12-21");
  const quantity = page.getByLabel(/^(?:Delivery )?Monday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/);
  await expect(quantity).toBeEditable();
  await quantity.fill("7");
  expect(writes).toHaveLength(0);
  await expect(save.locator("xpath=following-sibling::button[1]")).toHaveText("Generate transfers");
  await save.click();
  await expect(page.getByText("Save not confirmed. Use Save Order to retry.", { exact: true })).toBeVisible();
  await expect(quantity).toHaveValue("7");
  expect(downloads).toHaveLength(0);
  const downloadEvent = page.waitForEvent("download");
  await save.click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toMatch(/^Dawson Order Receipt 2026-12-21 .*\.pdf$/);
  const pdf = await readFile(await download.path(), "utf8");
  expect(pdf).toContain("2026-12-15T19:04:05.000Z");
  expect(pdf).toContain("English Cucumbers");
  expect(pdf).toMatch(/\(7 [^)]*\)/);
  expect(pdf).toMatch(/\(13 [^)]*\)/);
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  const cucumber = COMMISSARY_ORDER_ITEMS.find(({ name }) => name === "English Cucumbers, Fresh, Sliced, Half");
  expect(writes[0].records[0]).toMatchObject({ cafe: "Dawson", weekStart: "2026-12-21", quantities: { [cucumber.id]: { monday: 7 } } });
  await page.waitForTimeout(5200); // The canceled debounce and retry would both have fired by now.
  expect(writes).toHaveLength(1);
  const reSave = page.waitForEvent("download");
  await save.click();
  await reSave;
  expect(writes[1].includeReceipt).toBe(true);
  expect(writes[1].expectedUpdatedAt).toBe("2026-12-15T19:04:05.000Z");
  expect(writes[1].patch).toEqual({});
  await cafe.selectOption("Roxanne Coffee");
  await expect(page.getByRole("button", { name: "Download receipt" })).toHaveCount(0);
  await expect(save).toBeEnabled();
  await week.selectOption("2026-12-28");
  await expect(save).toBeEnabled();
});

test("Dawson keeps a manual draft when the operator changes cafes and returns", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  const writes = await mockOrders(page, [buildCommissaryMetadataRecord()]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Dawson");
  const mondayCucumber = page.getByLabel(/^(?:Delivery )?Monday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/);
  await mondayCucumber.fill("2");
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByLabel("Your cafe").selectOption("Dawson");
  await expect(mondayCucumber).toHaveValue("2");
  await page.waitForTimeout(1200);
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  expect(writes.at(-1)?.records?.[0]?.cafe).toBe("Dawson");
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Roxanne receives submitted Dawson Pop-Up and Salad items and exports separate source workbooks", async ({ page }) => {
  test.setTimeout(75000);
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-24T20:00:00Z") });
  const parent = "rotation|2026-11-30|North|Dawson";
  const breakfastItem = BREAKFAST_ORDERING_PROGRAM.items.find(({ mrn }) => mrn === "17350.24");
  const savedRoxanneOrder = buildOrderRecord({
    cafe: "Roxanne Coffee",
    weekStart: "2026-11-30",
    quantities: emptyQuantities("2026-11-30"),
    breakfast: {
      selections: [breakfastItem.id],
      quantities: { [breakfastItem.id]: { friday: 3, monday: 0, wednesday: 0 } },
      items: { [breakfastItem.id]: { ...breakfastItem, item: breakfastItem.name, itemWasteCost: 2.75 } },
    },
    now: new Date("2026-11-19T18:00:00.000Z"),
  });
  const rotationRecords = [
    { "Record ID": parent, "Record Type": "Rotation Header", Status: "Submitted", "Submitted At": "2026-11-24T18:00:00.000Z", "Roxanne Pop-Up Global": true, "Roxanne Pop-Up Carvery": true },
    { "Record ID": `${parent}|global|entree|1`, "Parent Record ID": parent, "Record Type": "Global Selection", Status: "Submitted", "Station Key": "global", "Selection Type": "Entrée", "Menu / Concept": "AMZ: Porto", "Menu Item / Selection": "Piri Piri Chicken", MRN: "121026", Portion: "1 piece", "True Cost": 3.25 },
    { "Record ID": `${parent}|carvery|protein|1`, "Parent Record ID": parent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "carvery", "Selection Type": "Rotating Protein", "Menu / Concept": "AMZ: Carvery", "Menu Item / Selection": "Herb Roasted Turkey", MRN: "9631", Portion: "5 oz portion", "True Cost": 3.8 },
    { "Record ID": `${parent}|salad|lto|1`, "Parent Record ID": parent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "salad", "Selection Type": "LTO", "Menu / Concept": "AMZ: Cafe Express Salad", "Menu Item / Selection": "Greek Salad", MRN: "144662", Portion: "1 salad", "True Cost": 4.1 },
  ];
  const writes = await mockOrders(page, [savedRoxanneOrder], rotationRecords);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Roxanne Coffee");
  await page.getByLabel("Service week").selectOption("2026-11-30");
  await expect(page.getByTestId("roxanne-dawson-order")).toContainText("Piri Piri Chicken");
  await expect(page.getByTestId("roxanne-dawson-order")).toContainText("Herb Roasted Turkey");
  await expect(page.getByTestId("roxanne-dawson-order")).toContainText("Greek Salad");
  await expect(page.getByTestId("roxanne-dawson-order").locator("h4")).toHaveText(["Pop-Up", "Composed Salad"]);
  await expect(page.getByLabel(/Piri Piri Chicken Friday .* Roxanne quantity/)).toHaveCount(0);
  await page.getByLabel(/Piri Piri Chicken Monday .* Roxanne quantity/).fill("4");
  await page.getByLabel(/Greek Salad Monday .* Roxanne quantity/).fill("2");
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  await expect.poll(() => writes.filter((write) => write.records?.[0]?.["Record Type"] === "Commissary Order").length).toBe(1);
  const saved = writes.find((write) => write.records?.[0]?.["Record Type"] === "Commissary Order").records[0];
  expect(Object.values(saved.roxanneDawson.quantities).some(({ monday }) => monday === 4)).toBe(true);
  expect(Object.values(saved.roxanneDawson.quantities).some(({ monday }) => monday === 2)).toBe(true);
  expect(Object.values(saved.roxanneDawson.quantities).every(({ friday }) => !friday)).toBe(true);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /generate transfers/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.zip$/);
  const archive = await JSZip.loadAsync(await readFile(await download.path()));
  const files = Object.values(archive.files).filter((file) => !file.dir);
  expect(files).toHaveLength(2);
  expect(files.map(({ name }) => name)).toEqual(expect.arrayContaining([
    expect.stringMatching(/^Commissary Order Roxanne Coffee.*\.xlsx$/),
    expect.stringMatching(/^Dawson Pop-Up Order Roxanne Coffee.*\.xlsx$/),
  ]));
  for (const file of files) {
    const workbook = XLSX.read(await file.async("nodebuffer"), { type: "buffer" });
    expect(workbook.SheetNames).toEqual(["Template", "Guidelines"]);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Template, { header: 1 });
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.slice(1).every((row) => Number(row[4]) > 0)).toBe(true);
  }
  rotationRecords.push({ "Record ID": parent + "-roxanne-items", excludedItemIds: ["roxanne-dawson|global|121026"] });
  const refresh = page.waitForResponse((response) => response.url().includes("tool=rotation") && response.url().includes("weekStart=2026-11-30") && response.ok());
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await refresh;
  await expect(page.getByLabel(/Piri Piri Chicken Monday .* Roxanne quantity/)).toHaveCount(0);
  await expect(page.getByTestId("roxanne-dawson-order")).toContainText("Herb Roasted Turkey");
  expect(writes.find((write) => write.records?.[0]?.["Record Type"] === "Commissary Order").records[0].roxanneDawson.quantities["roxanne-dawson|global|121026"].monday).toBe(4);
  await expect(page.getByRole("button", { name: "Prep List View" })).toHaveCount(0);
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Roxanne shows source-present soups, disables uncosted ordering, and keeps the current Flatbread cycle", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-24T20:00:00Z") });
  const parent = "rotation|2026-11-30|North|Cricket";
  const rotationRecords = [
    { "Record ID": parent, "Record Type": "Rotation Header", Status: "Submitted", "Submitted At": "2026-11-24T19:00:00.000Z" },
    { "Record ID": `${parent}|soup|1`, "Parent Record ID": parent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 1, "Menu Item / Selection": "Chicken Noodle Soup", MRN: "1001", Portion: "12 fl oz", "True Cost": 2.25 },
    { "Record ID": `${parent}|soup|2`, "Parent Record ID": parent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 2, "Menu Item / Selection": "Tomato Basil Soup", MRN: "1002", Portion: "12 oz", "True Cost": 1.75 },
    { "Record ID": `${parent}|soup|3`, "Parent Record ID": parent, "Record Type": "Station Selection", Status: "Submitted", "Station Key": "soup", "Slot Number": 3, "Menu Item / Selection": "Uncosted Soup", MRN: "62071.1", Portion: "12 oz", "True Cost": 0 },
  ];
  const writes = await mockOrders(page, [], rotationRecords);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Roxanne Coffee");
  await page.getByLabel("Service week").selectOption("2026-11-30");
  const soups = page.getByTestId("roxanne-soup-order");
  const flatbreads = page.getByTestId("roxanne-flatbread-order");
  await expect(soups).toContainText("Chicken Noodle Soup");
  await expect(soups).toContainText("Tomato Basil Soup");
  await expect(soups).toContainText("Uncosted Soup");
  await expect(soups).toContainText("Cost unavailable");
  await expect(flatbreads.getByText("Chicken Pesto Flatbread", { exact: true })).toBeVisible();
  await expect(flatbreads.getByText("Quattro Formaggi Flatbread", { exact: true })).toBeVisible();
  await page.getByLabel("Monday Soup 1 bain quantity").fill("8");
  await page.getByLabel(/Chicken Pesto Flatbread Monday .* quantity/).fill("5");
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  await expect.poll(() => writes.length).toBeGreaterThan(0);
  const saved = writes.at(-1).records[0];
  expect(Object.values(saved.roxanneSoup.items).map(({ mrn }) => mrn).sort()).toEqual(["1001", "1002", "62071.1"]);
  const uncostedId = Object.entries(saved.roxanneSoup.items).find(([, item]) => item.mrn === "62071.1")?.[0];
  expect(uncostedId).toBeTruthy();
  expect(Object.values(saved.roxanneSoup.quantities[uncostedId]).every((quantity) => quantity === 0)).toBe(true);
  expect(saved.roxanneFlatbreads.cycleWeek).toBe(1);
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("an edited order stays a draft across prep-board navigation until Save Order", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-10T20:00:00Z") });
  const writes = await mockOrders(page, [buildCommissaryMetadataRecord()]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByLabel("Service week").selectOption(COMMISSARY_PREP_BOARD_PILOT_WEEK);
  await page.getByLabel("Delivery Sunday 1/3 English Cucumbers, Fresh, Sliced, Half quantity").fill("3");
  await page.getByRole("button", { name: "Prep Board" }).click();
  await page.clock.runFor(1500);
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Cafe Orders", exact: true }).click();
  await expect(page.getByLabel("Delivery Sunday 1/3 English Cucumbers, Fresh, Sliced, Half quantity")).toHaveValue("3");
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  await expect.poll(() => writes.filter((write) => write.records?.[0]?.["Record Type"] === "Commissary Order").length).toBe(1);
  const orderWrite = writes.find((write) => write.records?.[0]?.["Record Type"] === "Commissary Order");
  const cucumber = COMMISSARY_ORDER_ITEMS.find((row) => row.name === "English Cucumbers, Fresh, Sliced, Half");
  expect(orderWrite.records[0].weekStart).toBe(COMMISSARY_PREP_BOARD_PILOT_WEEK);
  expect(orderWrite.records[0].quantities[cucumber.id].friday).toBe(3);
  await page.getByRole("button", { name: "Prep Board" }).click();
  await expect(page.getByTestId("tabbed-prep-board").getByText("English Cucumbers, Fresh, Sliced, Half", { exact: true })).toBeVisible();
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Grill LTO starts Cycle Week 1 on November 16 with Set A and Set B whole-sandwich orders", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-10T20:00:00Z") });
  const writes = await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByLabel("Service week").selectOption("2026-11-16");
  await expect(page.getByText("Green Peas", { exact: true })).toBeVisible();
  await expect(page.getByText("Frozen Peas", { exact: true })).toHaveCount(0);

  const global = page.getByTestId("commissary-global-order");
  await expect(global.getByText(/Cycle Week 1/i)).toBeVisible();
  await expect(page.getByLabel("Global menu").locator("option")).toContainText(["Select menu", "Porto", "Taco Total"]);
  const globalOption = GLOBAL_ORDERING_PROGRAM.cycleWeeks[0].menus[0].items[0];
  const globalSauce = GLOBAL_ORDERING_PROGRAM.cycleWeeks[0].menus[0].items.find(({ mrn }) => mrn === "120722");
  await page.getByLabel("Global menu").selectOption(globalOption.menu);
  await page.getByLabel("Entrees 1").selectOption(globalOption.id);
  await page.getByLabel(`${globalOption.name} Friday 11/13 portion quantity`).fill("4");
  await expect(global.getByText("Optional sauces", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Optional sauces 1").locator("option")).toContainText(["Piri Piri Dipping Sauce", "Piri-naise Dipping Sauce"]);
  await page.getByLabel("Optional sauces 1").selectOption(globalSauce.id);
  await page.getByLabel(`${globalSauce.name} Friday 11/13 portion quantity`).fill("4");

  const grill = page.getByTestId("commissary-grill-order");
  await expect(grill.getByText(/Cycle Week 1/i)).toBeVisible();
  await expect(grill).toHaveAttribute("data-density", "compact");
  await expect(page.getByLabel("Your cafe")).toContainText("Cricket 22472");
  await expect(page.getByLabel("Grill Set A sandwich").locator("option")).toContainText(["Select sandwich", "ATX Burger", "Mushroom Swiss Burger"]);
  await expect(page.getByLabel("Grill Set B sandwich").locator("option")).toContainText(["Select sandwich", "Diablo Burger", "Southwest Burger"]);
  await page.getByLabel("Grill Set A sandwich").selectOption("77139.72");
  await page.getByLabel("Grill Set B sandwich").selectOption("77139.68");
  const grillLto = page.getByTestId("commissary-grill-lto");
  const [grillLtoBox, setABox, setBBox] = await Promise.all([
    grillLto.boundingBox(),
    page.getByLabel("Grill Set A sandwich").locator("xpath=ancestor::section[1]").boundingBox(),
    page.getByLabel("Grill Set B sandwich").locator("xpath=ancestor::section[1]").boundingBox(),
  ]);
  expect(grillLtoBox?.height, "Grill LTO ordering should remain compact while retaining both sets").toBeLessThan(420);
  expect(Math.abs((setABox?.y ?? 0) - (setBBox?.y ?? 0)), "Set A and Set B should share the desktop row").toBeLessThan(3);
  await expect(grill).toContainText("Item + Waste");
  await expect(grill).toContainText("Friday 11/13");
  await expect(grill).toContainText("Monday 11/16");
  await expect(grill).toContainText("Wednesday 11/18");
  await page.getByLabel("Set A Friday 11/13 sandwich quantity").fill("10");
  await page.getByLabel("Set A Monday 11/16 sandwich quantity").fill("20");
  await page.getByLabel("Set B Wednesday 11/18 sandwich quantity").fill("15");
  const core = page.getByTestId("commissary-grill-core");
  await expect(core).toContainText("Optional core sandwiches and sides");
  await expect(core.locator("xpath=ancestor::*[@data-testid='commissary-grill-order']")).toHaveCount(1);
  expect(await grill.evaluate((node) => {
    const lto = node.querySelector('[data-testid="commissary-grill-lto"]');
    const coreSection = node.querySelector('[data-testid="commissary-grill-core"]');
    return Boolean(lto && coreSection && (lto.compareDocumentPosition(coreSection) & Node.DOCUMENT_POSITION_FOLLOWING));
  })).toBe(true);
  await page.getByLabel("Smashburger Monday 11/16 quantity").fill("6");
  await page.getByLabel("Santa Fe Black Bean Burger Monday 11/16 quantity").fill("6");
  await page.getByLabel("Grilled Chicken Sandwich Monday 11/16 quantity").fill("6");
  await page.getByLabel("Grilled Vegetables Monday 11/16 quantity").fill("6");
  const deli = page.getByTestId("commissary-deli-order");
  await expect(deli.getByText(/Cycle Week 1/i)).toBeVisible();
  await expect(deli.locator("section")).toHaveCount(5);
  await expect(deli).toContainText("Mediterranean Turkey Wrap");
  await expect(deli).not.toContainText("Shrimp Avocado Corn Wrap");
  await page.getByLabel("Mediterranean Turkey Wrap Monday 11/16 sandwich quantity").fill("12");
  await page.clock.runFor(600);
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0].records[0].grill.cycleWeek).toBe(1);
  expect(writes[0].records[0].grill.selections).toEqual({ A: "77139.72", B: "77139.68" });
  expect(writes[0].records[0].grill.quantities.A).toEqual({ friday: 10, monday: 20, wednesday: 0 });
  expect(writes[0].records[0].grill.quantities.B).toEqual({ friday: 0, monday: 0, wednesday: 15 });
  expect(writes[0].records[0].grill.core.quantities["147955.17"]).toEqual({ friday: 0, monday: 6, wednesday: 0 });
  expect(writes[0].records[0].deli.cycleWeek).toBe(1);
  expect(writes[0].records[0].deli.quantities["190990"]).toEqual({ friday: 0, monday: 12, wednesday: 0 });
  expect(writes[0].records[0].global.cycleWeek).toBe(1);
  expect(writes[0].records[0].global.menu).toBe(globalOption.menu);
  expect(writes[0].records[0].global.selections.entrees[0]).toBe(globalOption.id);
  expect(writes[0].records[0].global.quantities[globalOption.id]).toEqual({ friday: 4, monday: 0, wednesday: 0 });
  expect(writes[0].records[0].global.selections.sauces[0]).toBe(globalSauce.id);
  expect(writes[0].records[0].global.quantities[globalSauce.id]).toEqual({ friday: 4, monday: 0, wednesday: 0 });

  const prepDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: /^prep list$/i }).click();
  const workbook = XLSX.readFile(await (await prepDownload).path());
  const prepRows = XLSX.utils.sheet_to_json(workbook.Sheets["Monday Prep List"], { header: 1, defval: "" });
  const fridayPrepRows = XLSX.utils.sheet_to_json(workbook.Sheets["Friday Prep List"], { header: 1, defval: "" });
  expect(prepRows.some((row) => row[0] === "AMZ: Smashburger Patty")).toBe(false);
  expect(prepRows.some((row) => /black bean burger|grilled chicken breast|salt,?\s*kosher/i.test(String(row[0])))).toBe(false);
  expect(prepRows).toContainEqual(expect.arrayContaining(["Avocado, Hand Scooped, Wholly Avocado, Fresh", 0.5, "gallon"]));
  expect(prepRows).toContainEqual(expect.arrayContaining(["EUR: Pickled Red Onions", 0.5, "gallon"]));
  expect(prepRows).toContainEqual(expect.arrayContaining(["EURNA: Pickled Jalapenos", 0.5, "gallon"]));
  expect(prepRows).toContainEqual(expect.arrayContaining(["Turkey, Breast, Deli, Smoked, Butterball", 3, "pound"]));
  expect(prepRows[2]).toEqual(["Ingredient / item", "Total quantity", "Order unit", "Production section", "Finished dish"]);
  expect(prepRows.some((row) => row.includes("Production family"))).toBe(false);
  const marinade = fridayPrepRows.find((row) => row[0] === "Piri Piri Marinade/Base");
  expect(marinade.slice(1, 3)).toEqual([0.5, "gallon"]);
  expect(marinade[4].split("; ")).toEqual(["Piri Piri Chicken", "Piri Piri Dipping Sauce"]);
  const mondayRows = XLSX.utils.sheet_to_json(workbook.Sheets["Monday Delivery Map"], { header: 1, defval: "" });
  expect(mondayRows.some((row) => row[2] === "AMZ: Smashburger Patty")).toBe(false);
  const chowChowRows = mondayRows.filter((row) => row[0] === "Cricket" && row[1] === "Grill" && String(row[3]) === "168231");
  expect(chowChowRows).toHaveLength(1);
  expect(chowChowRows[0]).toEqual(expect.arrayContaining(["Cricket", "Grill", "EUR: Upcycled Chow Chow Aioli", "168231"]));
  expect(chowChowRows[0][4]).toBeGreaterThan(0);
  expect(chowChowRows[0][5]).toBe("gallon");
  expect(chowChowRows[0][6]).toContain("ATX Burger");
  expect(chowChowRows[0][6]).toContain("Smashburger");
  expect(mondayRows).toContainEqual(expect.arrayContaining(["Cricket", "Deli", "Mediterranean Turkey Wrap", "190990", 12, "sandwich", "Mediterranean Turkey Wrap"]));
  expect(mondayRows.some((row) => row[6] === "Mediterranean Turkey Wrap" && row[2] !== "Mediterranean Turkey Wrap")).toBe(false);
  expect(mondayRows.some((row) => /\bbun\b/i.test(String(row[2])))).toBe(false);
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Global Taco prep displays approved cut produce as rounded volume", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-10T20:00:00Z") });
  const writes = await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByLabel("Service week").selectOption("2026-11-16");
  const tacoMenu = GLOBAL_ORDERING_PROGRAM.cycleWeeks[0].menus.find(({ menu }) => menu === "AMZ: Taco Total");
  const pico = tacoMenu.items.find(({ name }) => name === "Pico De Gallo");
  await page.getByLabel("Global menu").selectOption(tacoMenu.menu);
  await page.getByLabel("Optional sauces 1").selectOption(pico.id);
  await page.getByLabel("Pico De Gallo Friday 11/13 portion quantity").fill("24");
  await page.clock.runFor(600);
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  const prepDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: /^prep list$/i }).click();
  const workbook = XLSX.readFile(await (await prepDownload).path());
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets["Friday Prep List"], { header: 1, defval: "" });
  expect(rows).toContainEqual(expect.arrayContaining(["Onions, Yellow, Fresh, Chopped, Fine", expect.any(Number), "gallon"]));
  expect(rows).toContainEqual(expect.arrayContaining(["Peppers, Chili, Jalapeno, Fresh, Chopped", expect.any(Number), "gallon"]));
  expect(rows).toContainEqual(expect.arrayContaining(["Tomatoes, Roma, Fresh, Small Diced, 1/4\"", expect.any(Number), "gallon"]));
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("each cafe sees only its assigned commissary stations", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-12-01T20:00:00Z") });
  const writes = await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption("2026-11-16");

  await page.getByLabel("Your cafe").selectOption("Grace");
  await expect(page.getByTestId("commissary-global-order")).toBeVisible();
  await expect(page.getByTestId("commissary-grill-order")).toBeVisible();
  await expect(page.getByTestId("commissary-deli-order")).toBeVisible();
  await expect(page.getByText("Salad bar", { exact: true })).toBeHidden();

  await page.getByLabel("Your cafe").selectOption("Dynamo");
  await expect(page.getByTestId("commissary-global-order")).toHaveCount(0);
  await expect(page.getByTestId("commissary-deli-order")).toBeVisible();
  await expect(page.getByTestId("commissary-grill-order")).toHaveCount(0);
  await expect(page.getByText("Salad bar", { exact: true })).toBeHidden();

  await page.getByLabel("Your cafe").selectOption("Bingo");
  await expect(page.getByTestId("commissary-global-order")).toBeVisible();
  await expect(page.getByText("Salad bar", { exact: true })).toBeVisible();
  await expect(page.getByTestId("commissary-grill-order")).toBeVisible();
  await expect(page.getByTestId("commissary-deli-order")).toHaveCount(0);

  await page.getByLabel("Your cafe").selectOption("Roxanne Coffee");
  await expect(page.getByTestId("commissary-breakfast-order")).toBeVisible();
  await expect(page.getByTestId("commissary-deli-order")).toBeVisible();
  await expect(page.getByTestId("commissary-global-order")).toHaveCount(0);
  await expect(page.getByTestId("commissary-grill-order")).toHaveCount(0);
  await expect(page.getByText("Salad bar", { exact: true })).toBeVisible();

  await page.getByLabel("Your cafe").selectOption("Doppler");
  await expect(page.getByTestId("commissary-breakfast-order")).toHaveCount(0);
  await expect(page.getByTestId("commissary-global-order")).toBeVisible();
  await expect(page.getByTestId("commissary-deli-order")).toBeVisible();
  await expect(page.getByTestId("commissary-grill-order")).toHaveCount(0);
  await expect(page.getByText("Salad bar", { exact: true })).toBeVisible();

  await page.getByLabel("Your cafe").selectOption("Atlas");
  await expect(page.getByTestId("commissary-grill-order")).toBeVisible();
  await expect(page.getByTestId("commissary-grill-core")).toBeVisible();
  await expect(page.getByTestId("commissary-global-order")).toHaveCount(0);
  await expect(page.getByTestId("fresh-five-order")).toHaveCount(0);
  await expect(page.getByText("Salad bar", { exact: true })).toBeHidden();
  await page.getByLabel("Service week").selectOption("2026-11-09");
  await expect(page.getByTestId("commissary-grill-core")).toBeVisible();
  await expect(page.getByTestId("commissary-grill-order")).toBeVisible();
  await expect(page.getByTestId("commissary-grill-lto")).toHaveCount(0);

  await page.getByLabel("Service week").selectOption("2026-11-16");
  await page.getByLabel("Your cafe").selectOption("Frontier");
  await expect(page.getByTestId("commissary-global-order")).toBeVisible();
  await expect(page.getByText("Salad bar", { exact: true })).toBeVisible();
  await expect(page.getByTestId("commissary-grill-order")).toHaveCount(0);

  await page.getByLabel("Service week").selectOption("2026-12-07");
  await page.getByLabel("Your cafe").selectOption("Nessie");
  const freshFive = page.getByTestId("fresh-five-order");
  await expect(freshFive).toBeVisible();
  await expect(freshFive).toContainText("Nessie Fresh Five · Cycle Week 4");
  await expect(freshFive).toContainText("Fresh Five Sandwiches · Cricket Deli");
  await expect(freshFive).toContainText("Fresh Five Salads · Cricket Salad Bar");
  await expect(freshFive).toContainText("Enter each service day separately");
  await expect(freshFive.getByText("Blackened Chicken Caesar Wrap", { exact: true })).toHaveCount(0);
  await page.getByLabel("White Bean Hummus Veggie Wrap Monday service quantity").fill("8");
  await page.getByLabel("White Bean Hummus Veggie Wrap Tuesday service quantity").fill("8");
  await page.getByLabel("White Bean Hummus Veggie Wrap Wednesday service quantity").fill("8");
  await page.getByLabel("White Bean Hummus Veggie Wrap Thursday service quantity").fill("8");
  await page.getByLabel("White Bean Hummus Veggie Wrap Friday service quantity").fill("8");
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  await expect.poll(() => writes.length).toBeGreaterThan(0);
  const savedFreshFive = writes.at(-1).records[0].freshFive;
  expect(savedFreshFive.serviceDayQuantities["fresh-five|133954.1"]).toEqual({ monday: 8, tuesday: 8, wednesday: 8, thursday: 8, friday: 8 });
  expect(savedFreshFive.quantities["fresh-five|133954.1"]).toEqual({ friday: 8, monday: 16, wednesday: 16 });
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Gemini, Eclipse and Odyssey use fixed weekday plates while selectable sites continue Friday menus on Monday", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-10T20:00:00Z") });
  const writes = await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption("2026-12-07");
  await page.getByLabel("Your cafe").selectOption("Gemini");
  await expect(page.getByTestId("commissary-daily-global-order")).toBeVisible();
  await expect(page.getByTestId("commissary-daily-global-order").getByText("Monday 12/7", { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("commissary-daily-global-order").getByText("Wednesday 12/9", { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("commissary-daily-global-order").getByText("Friday 12/11", { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("commissary-daily-global-order").getByText(/^Delivery /)).toHaveCount(0);
  await expect(page.getByTestId("commissary-daily-global-order").getByText(/Saturday|Sunday/)).toHaveCount(0);
  await expect(page.getByTestId("commissary-global-order")).toHaveCount(0);
  await expect(page.getByTestId("commissary-daily-global-order").getByText("Comes with:")).toHaveCount(10);
  await expect(page.getByLabel("Monday lunch animal plate quantity").locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]")).toContainText("Jasmine Rice");
  await expect(page.getByLabel("Monday lunch animal plate quantity").locator("xpath=ancestor::div[contains(@class,'rounded-lg')][1]")).toContainText("Teriyaki Sauce");
  const weeklyOrderBox = await page.getByRole("heading", { name: "Week 12/7–12/11 order" }).boundingBox();
  const dailyGlobalBox = await page.getByTestId("commissary-daily-global-order").boundingBox();
  expect(weeklyOrderBox.y).toBeLessThan(dailyGlobalBox.y);
  await expect(page.getByText("House of Teriyaki", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Taco Total", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Smokehouse BBQ", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Cypress", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Roam BBQ", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Monday lunch animal plate quantity").fill("12");
  await page.getByLabel("Monday dinner animal plate quantity").fill("7");
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  await expect.poll(() => writes.length).toBeGreaterThan(0);
  const record = writes.at(-1).records[0];
  expect(record.dailyGlobal.cycleWeek).toBe(2);
  expect(record.dailyGlobal.quantities.monday).toEqual({ lunch: { animal: 12, vegetarian: 0 }, dinner: { animal: 7, vegetarian: 0 } });
  expect(record.global.menu).toBe("");
  await page.getByLabel("Your cafe").selectOption("Eclipse");
  await expect(page.getByTestId("commissary-daily-global-order")).toBeVisible();
  await expect(page.getByTestId("commissary-deli-order")).toBeVisible();
  await expect(page.getByText("House of Teriyaki", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Smokehouse BBQ", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Your cafe").selectOption("Sonic");
  await expect(page.getByTestId("commissary-two-day-global-builder")).toBeVisible();
  await expect(page.getByTestId("daily-global-block-pair-3")).toHaveCount(0);
  await expect(page.getByTestId("commissary-two-day-global-builder").getByText(/Saturday|Sunday/)).toHaveCount(0);
  await expect(page.getByTestId("commissary-daily-global-order")).toHaveCount(0);
  await expect(page.getByTestId("commissary-global-order")).toHaveCount(0);
  const firstBlock = page.getByTestId("daily-global-block-pair-0");
  await expect(firstBlock.getByText("Entrees", { exact: true })).toBeVisible();
  await expect(firstBlock.getByText("Sides", { exact: true })).toBeVisible();
  await expect(firstBlock.getByText("Optional sauces", { exact: true })).toBeVisible();
  await expect(firstBlock.getByRole("combobox")).toHaveCount(9);
  const firstEntree = page.getByLabel("pair-0 Entrees 1");
  await firstEntree.selectOption({ index: 1 });
  await expect(firstEntree).not.toHaveValue("");
  const selectedEntreeName = await firstEntree.locator("option:checked").textContent();
  const selectedEntreeId = await firstEntree.inputValue();
  await expect(firstBlock.getByText("Delivery Friday 12/4", { exact: true }).first()).toBeVisible();
  await expect(firstBlock.getByText("Monday 12/7 service", { exact: true }).first()).toBeVisible();
  await expect(firstBlock.getByText("Delivery Monday 12/7", { exact: true }).first()).toBeVisible();
  await expect(firstBlock.getByText("Tuesday 12/8 service", { exact: true }).first()).toBeVisible();
  await page.getByLabel(`pair-0 ${selectedEntreeName} Monday quantity`).fill("8");
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  await expect.poll(() => writes.at(-1)?.records?.[0]?.dailyGlobal?.builds?.["pair-0"]?.quantities?.[selectedEntreeId]?.monday).toBe(8);
  await page.getByLabel("Service week").selectOption("2026-12-14");
  await expect(page.getByTestId("daily-global-block-pair-2").getByRole("heading", { name: "Cypress" })).toBeVisible();
  await page.getByLabel("Your cafe").selectOption("Everest");
  const everestSide = page.getByLabel(/Seasonal Roasted Root Vegetables side quantity/).first();
  await expect(everestSide).toBeEnabled();
  await everestSide.fill("3");
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  await expect.poll(() => Object.values(writes.at(-1)?.records?.[0]?.dailyGlobal?.componentQuantities || {}).some((day) => Object.values(day).includes(3))).toBe(true);
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Salad whole-unit controls and the retired Ham Banh Mi roster are enforced", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-10T20:00:00Z") });
  const priorSpringMix = COMMISSARY_PREVIOUS_ORDER_ITEMS.find((row) => row.name === "Spring Mix");
  const standingQuantities = emptyQuantities("2026-12-28");
  standingQuantities[priorSpringMix.id] = { friday: 1, monday: 0, wednesday: 0 };
  const standingRecord = buildOrderRecord({ cafe: "Cricket", weekStart: "2026-12-28", quantities: standingQuantities, now: new Date("2026-12-22T12:00:00Z") });
  await mockOrders(page, [standingRecord]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByLabel("Service week").selectOption("2026-11-16");
  const ranch = page.getByLabel("Monday 11/16 Ranch Dressing quantity");
  await ranch.fill("0.5");
  await expect(ranch).toHaveValue("0");
  const springMix = page.getByLabel("Monday 11/16 Spring Mix quantity");
  await springMix.fill("0.5");
  await expect(springMix).toHaveValue("0");
  const cheddar = page.getByLabel("Monday 11/16 Shredded Cheddar Cheese quantity");
  await cheddar.fill("0.5");
  await expect(cheddar).toHaveValue("0");
  await page.getByLabel("Service week").selectOption("2026-12-28");
  await expect(page.getByText("Saved standing unit", { exact: true })).toBeVisible();
  await expect(page.getByText("Spring Mix", { exact: true })).toHaveCount(2);
  await page.getByLabel("Service week").selectOption("2026-11-30");
  await expect(page.getByTestId("commissary-deli-order")).not.toContainText("Banh Mi Ham Sandwich");
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Zoka Coffee orders the Supabase-backed croissant through Cricket Breakfast and Deli routing", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-10T20:00:00Z") });
  const writes = await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Zoka Coffee");
  await page.getByLabel("Service week").selectOption("2026-11-16");
  const option = BREAKFAST_ORDERING_PROGRAM.items.find(({ mrn }) => mrn === "17350.24");
  await expect(page.getByTestId("commissary-breakfast-order")).toBeVisible();
  await expect(page.getByTestId("commissary-deli-order")).toBeVisible();
  await expect(page.getByTestId("commissary-global-order")).toHaveCount(0);
  await expect(page.getByTestId("commissary-grill-order")).toHaveCount(0);
  await page.getByLabel("Add breakfast item").selectOption(option.id);
  const breakfast = page.getByTestId("commissary-breakfast-order");
  await expect(breakfast).toContainText(option.name);
  await expect(breakfast).toContainText("Item + Waste");
  await page.getByLabel(`${option.name} Monday 11/16 breakfast quantity`).fill("12");
  await page.clock.runFor(600);
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Save Order", exact: true }).click();
  await expect(page.getByText("Order saved. PDF receipt ready.", { exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0].records[0].cafe).toBe("Zoka Coffee");
  expect(writes[0].records[0].breakfast.selections).toEqual([option.id]);
  expect(writes[0].records[0].breakfast.quantities[option.id]).toEqual({ friday: 0, monday: 12, wednesday: 0 });
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("locked Dawson recalls its ATX Burger order read-only and exposes only its exact-template S4 export", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-19T20:00:00Z") });
  const lockedWeek = "2026-11-16";
  const quantities = emptyQuantities(lockedWeek);
  quantities[COMMISSARY_ORDER_ITEMS.find((row) => row.name === "English Cucumbers, Fresh, Sliced, Half").id] = { friday: 1, monday: 2, wednesday: 1 };
  const lockedGrill = emptyGrillOrder(lockedWeek);
  lockedGrill.selections.A = "77139.72";
  lockedGrill.items.A = { mrn: "77139.72", item: "ATX Burger", portion: "1 each", itemWasteCost: 3.3634 };
  lockedGrill.quantities.A = { friday: 10, monday: 14, wednesday: 8 };
  const record = buildOrderRecord({ cafe: "Dawson", weekStart: lockedWeek, quantities, grill: lockedGrill, now: new Date(`${lockedWeek}T12:00:00Z`) });
  await mockOrders(page, [record]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Dawson");
  await page.getByLabel("Service week").selectOption(lockedWeek);
  await expect(page.getByText("Ordering closed")).toBeVisible();
  await expect(page.getByText(/please contact commissary executive chef to adjust pars/i)).toBeVisible();
  await expect(page.getByLabel(/^(?:Delivery )?Monday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/)).toBeDisabled();
  await expect(page.getByLabel(/^(?:Delivery )?Friday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/)).toBeDisabled();
  await expect(page.getByLabel("Grill Set A sandwich")).toHaveValue("77139.72");
  await expect(page.getByLabel(/^Set A Friday \d+\/\d+ sandwich quantity$/)).toHaveValue("10");
  await expect(page.getByLabel(/^Set A Monday \d+\/\d+ sandwich quantity$/)).toHaveValue("14");
  await expect(page.getByLabel(/^Set A Wednesday \d+\/\d+ sandwich quantity$/)).toHaveValue("8");
  await expect(page.getByRole("button", { name: /download combined prep list/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Prep List View" })).toHaveCount(0);
  const transferDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: /download dawson s4 transfer/i }).click();
  expect((await transferDownload).suggestedFilename()).toMatch(/Commissary Order Dawson.*Expense Transfer\.xlsx/);
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Prep List View is vertical, touch friendly, translated, and saves hold-to-check progress", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-19T20:00:00Z") });
  const lockedWeek = "2026-11-16";
  const cucumber = COMMISSARY_ORDER_ITEMS.find((row) => row.name === "English Cucumbers, Fresh, Sliced, Half");
  const quantities = emptyQuantities(lockedWeek);
  quantities[cucumber.id] = { friday: 2, monday: 2, wednesday: 1 };
  quantities[COMMISSARY_ORDER_ITEMS.find((row) => row.name === "Green Peas").id] = { friday: 1.25, monday: 1.25, wednesday: 0 };
  const prepGrill = emptyGrillOrder(lockedWeek);
  prepGrill.selections.A = "77139.72";
  prepGrill.items.A = { mrn: "77139.72", item: "ATX Burger", portion: "1 each", itemWasteCost: 3.3634 };
  prepGrill.quantities.A = { friday: 4, monday: 0, wednesday: 0 };
  const nessieDeli = emptyDeliOrder(lockedWeek);
  nessieDeli.items["190990"] = { mrn: "190990", item: "Mediterranean Turkey Wrap", portion: "1 wrap", itemWasteCost: 3.25 };
  nessieDeli.quantities["190990"] = { friday: 5, monday: 0, wednesday: 0 };
  const record = buildOrderRecord({ cafe: "Nessie", weekStart: lockedWeek, quantities, grill: prepGrill, deli: nessieDeli, now: new Date(`${lockedWeek}T12:00:00Z`) });
  const dawsonDeli = emptyDeliOrder(lockedWeek);
  dawsonDeli.items["190990"] = { mrn: "190990", item: "Mediterranean Turkey Wrap", portion: "1 wrap", itemWasteCost: 3.25 };
  dawsonDeli.quantities["190990"] = { friday: 5, monday: 0, wednesday: 0 };
  const dawsonRecord = buildOrderRecord({ cafe: "Dawson", weekStart: lockedWeek, quantities: emptyQuantities(lockedWeek), deli: dawsonDeli, now: new Date(`${lockedWeek}T12:00:00Z`) });
  const bingoQuantities = emptyQuantities(lockedWeek);
  bingoQuantities[cucumber.id] = { friday: 3, monday: 0, wednesday: 0 };
  const bingoRecord = buildOrderRecord({ cafe: "Bingo", weekStart: lockedWeek, quantities: bingoQuantities, now: new Date(`${lockedWeek}T12:00:00Z`) });
  const writes = await mockOrders(page, [record, dawsonRecord, bingoRecord]);
  await page.setViewportSize({ width: 820, height: 1180 });
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await expect(page.getByRole("button", { name: "Prep List View" })).toHaveCount(0);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByLabel("Service week").selectOption(lockedWeek);
  await page.getByRole("button", { name: "Prep List View" }).click();

  const prepView = page.getByTestId("commissary-prep-list-view");
  await expect(prepView).toBeVisible();
  await expect(prepView.getByText("Select your commissary hub", { exact: true })).toBeVisible();
  await expect(prepView.getByRole("button", { name: "Cricket", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(prepView.getByRole("button", { name: "Sonic", exact: true })).toHaveCount(0);
  await expect(prepView.getByRole("button", { name: "Blueshift", exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Your cafe")).toHaveCount(0);
  const stationSelector = prepView.getByRole("navigation", { name: "Select prep station" });
  await expect(stationSelector.getByRole("button", { name: "All stations" })).toHaveAttribute("aria-pressed", "true");
  const finishedCounts = prepView.getByTestId("finished-prep-counts");
  await expect(finishedCounts).toBeVisible();
  await expect(finishedCounts.getByText("Mediterranean Turkey Wrap", { exact: true })).toBeVisible();
  await expect(finishedCounts.getByTestId("finished-prep-quantity-prep-finished|deli|190990")).toContainText("10 sandwich");
  await expect(finishedCounts.getByTestId("finished-prep-cafes-prep-finished|deli|190990")).toContainText("Nessie 5");
  await expect(finishedCounts.getByTestId("finished-prep-cafes-prep-finished|deli|190990")).toContainText("Dawson 5");
  const finishedCheckbox = finishedCounts.getByRole("button", { name: /touch and hold to change.*mediterranean turkey wrap/i });
  await finishedCheckbox.click();
  await expect(finishedCheckbox).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].records[0].completed.friday).toContain("prep-finished|deli|190990");
  await stationSelector.getByRole("button", { name: "Grill", exact: true }).click();
  await expect(prepView.getByText("English Cucumbers, Fresh, Sliced, Half", { exact: true })).toHaveCount(0);
  await expect(prepView.getByText(/Upcycled Chow Chow Aioli/i)).toBeVisible();
  await stationSelector.getByRole("button", { name: "Salad Bar", exact: true }).click();
  await expect(prepView.getByText("English Cucumbers, Fresh, Sliced, Half", { exact: true })).toBeVisible();
  const quantityBlock = prepView.getByTestId(`prep-quantity-${cucumber.id}`);
  const cafeBreakdown = prepView.getByTestId(`prep-cafes-${cucumber.id}`);
  await expect(quantityBlock).toContainText("2 gal");
  await expect(cafeBreakdown).toHaveText("Nessie 2");
  const quantityBox = await quantityBlock.boundingBox();
  const cafeBox = await cafeBreakdown.boundingBox();
  expect(cafeBox.y).toBeGreaterThan(quantityBox.y);
  const overflow = await prepView.evaluate((node) => node.scrollWidth > node.clientWidth + 1);
  expect(overflow).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileItemBox = await prepView.getByText("English Cucumbers, Fresh, Sliced, Half", { exact: true }).boundingBox();
  const mobileQuantityBox = await quantityBlock.boundingBox();
  const mobilePrepBox = await prepView.boundingBox();
  expect(mobileQuantityBox.y).toBeGreaterThan(mobileItemBox.y);
  expect(mobileItemBox.x + mobileItemBox.width).toBeLessThanOrEqual(mobilePrepBox.x + mobilePrepBox.width + 1);
  expect(mobileQuantityBox.x + mobileQuantityBox.width).toBeLessThanOrEqual(mobilePrepBox.x + mobilePrepBox.width + 1);
  expect(await prepView.evaluate((node) => node.scrollWidth > node.clientWidth + 1)).toBe(false);

  await page.getByRole("switch", { name: "Spanish translation" }).click();
  await expect(prepView.getByText(/^Viernes \d+\/\d+$/)).toBeVisible();
  await expect(prepView.getByText("Lista de preparación", { exact: true })).toBeVisible();
  await expect(prepView.getByText("Pepinos ingleses frescos, cortados por la mitad", { exact: true })).toBeVisible();
  const checkbox = page.getByRole("button", { name: /mantenga presionado.*pepinos ingleses frescos, cortados por la mitad/i });
  await checkbox.dispatchEvent("pointerdown", { pointerType: "touch", button: 0 });
  await page.waitForTimeout(650);
  await checkbox.dispatchEvent("pointerup", { pointerType: "touch", button: 0 });
  await expect(checkbox).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1].context.tool).toBe("commissaryOrders");
  expect(writes[1].records[0]["Record Type"]).toBe("Commissary Prep Progress");
  expect(writes[1].records[0].hub).toBe("Cricket");
  expect(writes[1].records[0].completed.friday).toContain(cucumber.id);

  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("January 4 opens the live tabbed Production, Assembly, and Pack Out board without waiting for cutoff", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await page.clock.install({ time: new Date("2026-11-15T20:00:00Z") });
  const deliOption = deliCycleForWeek(COMMISSARY_PREP_BOARD_PILOT_WEEK).items[0];
  const nessieDeli = emptyDeliOrder(COMMISSARY_PREP_BOARD_PILOT_WEEK);
  nessieDeli.items[deliOption.mrn] = { mrn: deliOption.mrn, item: deliOption.name, portion: "1 sandwich", itemWasteCost: 3.25 };
  nessieDeli.quantities[deliOption.mrn] = { friday: 5, monday: 4, wednesday: 3 };
  const dawsonDeli = emptyDeliOrder(COMMISSARY_PREP_BOARD_PILOT_WEEK);
  dawsonDeli.items[deliOption.mrn] = { mrn: deliOption.mrn, item: deliOption.name, portion: "1 sandwich", itemWasteCost: 3.25 };
  dawsonDeli.quantities[deliOption.mrn] = { friday: 2, monday: 2, wednesday: 2 };
  const nessieSalad = emptyQuantities(COMMISSARY_PREP_BOARD_PILOT_WEEK);
  const cucumber = COMMISSARY_ORDER_ITEMS.find((row) => row.name === "English Cucumbers, Fresh, Sliced, Half");
  nessieSalad[cucumber.id] = { friday: 0.25, monday: 0.25, wednesday: 0.25 };
  const records = [
    buildOrderRecord({ cafe: "Nessie", weekStart: COMMISSARY_PREP_BOARD_PILOT_WEEK, quantities: nessieSalad, deli: nessieDeli, now: new Date("2026-11-15T20:00:00Z") }),
    buildOrderRecord({ cafe: "Dawson", weekStart: COMMISSARY_PREP_BOARD_PILOT_WEEK, quantities: emptyQuantities(COMMISSARY_PREP_BOARD_PILOT_WEEK), deli: dawsonDeli, now: new Date("2026-11-15T20:00:00Z") }),
  ];
  const writes = await mockOrders(page, records);
  await page.setViewportSize({ width: 820, height: 1180 });
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByLabel("Service week").selectOption(COMMISSARY_PREP_BOARD_PILOT_WEEK);
  await page.getByRole("button", { name: "Prep Board" }).click();

  const board = page.getByTestId("tabbed-prep-board");
  await expect(board).toBeVisible();
  await expect(board.getByText("Live production", { exact: true })).toBeVisible();
  await expect(board.getByText("Week 1/4–1/8", { exact: true })).toBeVisible();
  const phaseNav = board.getByRole("navigation", { name: "Prep board phases" });
  await expect(phaseNav.getByRole("button", { name: /Production/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Tabbed Prep Board ready", { exact: true })).toBeVisible();
  const roundedCucumber = board.getByText("English Cucumbers, Fresh, Sliced, Half", { exact: true }).locator("xpath=ancestor::article");
  await expect(roundedCucumber).toContainText("0.25 gallon");
  await expect(roundedCucumber).toContainText("Rounded prep volume");
  const productionRow = board.locator('[data-testid^="prep-board-row-prep-board|production|"]').first();
  await expect(productionRow).toBeVisible();
  await productionRow.getByRole("button").click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].records[0].weekStart).toBe(COMMISSARY_PREP_BOARD_PILOT_WEEK);
  expect(writes[0].records[0].completed.friday.some((id) => id.startsWith("prep-board|production|"))).toBe(true);

  await phaseNav.getByRole("button", { name: /Assembly/ }).click();
  await expect(board.getByText(deliOption.name, { exact: true })).toBeVisible();
  await expect(board.getByText("English Cucumbers, Fresh, Sliced, Half", { exact: true })).toHaveCount(0);
  await expect(board.getByText(/inputs ready|waiting on production|ready/i).first()).toBeVisible();
  await phaseNav.getByRole("button", { name: /Pack Out/ }).click();
  await expect(board.getByText("Nessie · Deli", { exact: true }).first()).toBeVisible();
  await expect(board.getByText("Dawson · Deli", { exact: true }).first()).toBeVisible();
  await expect(board).toContainText("5 each");
  expect(await board.evaluate((node) => node.scrollWidth > node.clientWidth + 1)).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(board).toBeVisible();
  expect(await board.evaluate((node) => node.scrollWidth > node.clientWidth + 1)).toBe(false);
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});

test("Cricket preserves the legacy 11/30 board while Sonic and Blueshift use the tabbed board", async ({ page }) => {
  const pageErrors = collectUnexpectedPageErrors(page);
  await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption("2026-11-30");

  await page.getByLabel("Your cafe").selectOption("Cricket");
  await expect(page.getByRole("button", { name: "Prep List View" })).toBeVisible();
  await page.getByRole("button", { name: "Prep List View" }).click();
  await expect(page.getByTestId("tabbed-prep-board")).toHaveCount(0);
  await expect(page.getByText("Preserved legacy Cricket board for this locked service week.", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Cafe Orders" }).click();
  await page.getByLabel("Your cafe").selectOption("Sonic");
  await expect(page.getByRole("button", { name: "Prep Board" })).toBeVisible();
  await page.getByRole("button", { name: "Prep Board" }).click();
  await expect(page.getByTestId("tabbed-prep-board")).toBeVisible();
  await expect(page.getByText("Live tabbed production board for Sonic.", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Cafe Orders" }).click();
  await page.getByLabel("Your cafe").selectOption("Blueshift");
  await expect(page.getByRole("button", { name: "Prep Board" })).toBeVisible();
  await expectNoAppProtection(page);
  expectNoUnexpectedPageErrors(pageErrors);
});


test("the historical one-week reopening closes at Thursday 5 PM while later weeks close on the prior Wednesday", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-10-29T23:59:58Z") });
  const writes = await mockOrders(page);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Nessie");
  await page.getByLabel("Service week").selectOption("2026-11-02");
  await expect(page.getByText("Cutoff: Thursday 10/29 at 5:00 PM Pacific.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save order", exact: true })).toHaveCount(0);
  await expect(page.getByLabel(/^(?:Delivery )?Friday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/)).toBeEnabled();
  await page.clock.fastForward(3000);
  await expect(page.getByText("Ordering closed", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/^(?:Delivery )?Friday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/)).toBeDisabled();
  await page.getByLabel("Service week").selectOption("2026-11-09");
  await expect(page.getByText("Cutoff: Wednesday 11/4 at 5:00 PM Pacific.", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/^(?:Delivery )?Friday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/)).toBeEnabled();
  expect(writes).toHaveLength(0);
});
test('Lotus excludes the retired roll from saved selections and all side choices',async({page})=>{
 await page.clock.install({time:new Date('2026-12-08T20:00:00Z')});
 const menu=GLOBAL_ORDERING_PROGRAM.cycleWeeks[4].menus.find(m=>m.menu==='AMZ: Lotus');
 const egg=menu.items.find(i=>i.mrn==='78386.13');
 const record=buildOrderRecord({cafe:'Nessie',weekStart:'2026-12-14',quantities:emptyQuantities(),now:new Date('2026-12-08T20:00:00Z')});
 record.global={version:3,menu:menu.menu,selections:{entrees:[],sides:[egg.id],sauces:[]},quantities:{[egg.id]:{friday:12,monday:0,wednesday:0}},items:{[egg.id]:{...egg,item:egg.name,itemWasteCost:2}}};
 await mockOrders(page,[record]);
 await openTool(page,/open commissary ordering/i,/^Commissary Ordering Tool$/);
 await page.getByLabel('Your cafe').selectOption('Nessie');
 await page.getByLabel('Service week').selectOption('2026-12-14');
 await page.getByLabel('Global menu').selectOption(menu.menu);
 const global=page.getByTestId('commissary-global-order');
 await expect(global.locator('option').filter({hasText:'Vegetarian Egg Roll'})).toHaveCount(0);
 await expect(global.getByText('Vegetarian Egg Roll',{exact:true})).toHaveCount(0);
 await expect(global.locator('option').filter({hasText:'Vegetable Lo Mein'}).first()).toHaveCount(1);
});

test("receiving Pack Out downloads only the selected cafe and week without writes", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-11-24T20:00:00Z") });
  const weekStart = "2026-11-16";
  const deli = emptyDeliOrder(weekStart);
  deli.items["190990"] = { mrn: "190990", item: "Mediterranean Turkey Wrap", portion: "1 wrap", itemWasteCost: 3.25 };
  deli.quantities["190990"] = { friday: 5, monday: 10, wednesday: 0 };
  const ownOrder = buildOrderRecord({ cafe: "Cricket", weekStart, deli });
  const otherDeli = { ...deli, quantities: { ...deli.quantities, "190990": { friday: 80, monday: 0, wednesday: 0 } } };
  const otherOrder = buildOrderRecord({ cafe: "Nessie", weekStart, deli: otherDeli });
  const writes = await mockOrders(page, [ownOrder, otherOrder]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  const button = page.getByRole("button", { name: "Pack Out PDF", exact: true });
  const downloadPromise = page.waitForEvent("download");
  await button.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("Cricket Receiving Pack Out 2026-11-16.pdf");
  const pdf = await readFile(await download.path(), "utf8");
  expect(pdf).toMatch(/^%PDF-1.4/);
  for (const field of ["(Deli items)", "(MRN 190990)", "(5 sandwich)", "(10 sandwich)", "(Friday 11/13 delivery)", "(Monday 11/16 delivery)"]) expect(pdf).toContain(field);
  expect(pdf).not.toMatch(/Nessie|80 sandwich|4111011/);
  await page.getByLabel("Service week").selectOption("2099-12-07");
  await page.getByLabel("Your cafe").selectOption("Blueshift");
  await button.click();
  await expect(page.getByText("No saved order is available for Blueshift this week.")).toBeVisible();
  expect(writes).toHaveLength(0);
});

test("Sonic sees Eastside Fresh Five through Production, Assembly and Pack Out", async ({ page }) => {
  await page.clock.install({time:new Date("2026-12-15T18:00:00Z")});
  const weekStart="2026-12-14";
  const itemName="Chicken Quinoa Roasted Beet Salad";
  const records=["Grace","Day 1"].map((cafe,index)=>{
    const freshFive=emptyFreshFiveOrder(cafe,weekStart);
    freshFive.quantities["fresh-five|217792.1"]={friday:8+index,monday:12+index,wednesday:0};
    return buildOrderRecord({cafe,weekStart,freshFive});
  });
  const writes=await mockOrders(page,records);
  await openTool(page,/open commissary ordering/i,/^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Sonic");
  await page.getByRole("button",{name:"Prep Board",exact:true}).click();
  const board=page.getByTestId("tabbed-prep-board");
  const phases=board.getByRole("navigation",{name:"Prep board phases"});
  await expect(board.getByText(/Used by:.*Chicken Quinoa Roasted Beet Salad/)).toBeVisible();
  await phases.getByRole("button",{name:/^Assembly/}).click();
  await expect(board.getByText(itemName,{exact:true})).toBeVisible();
  await expect(board.getByText(/^17 each$/)).toBeVisible();
  await phases.getByRole("button",{name:/^Pack Out/}).click();
  await expect(board.getByText(itemName,{exact:true})).toHaveCount(2);
  await expect(board.getByText(/^Grace.*Salad Bar$/).first()).toBeVisible();
  await expect(board.getByText(/^Day 1.*Salad Bar$/).first()).toBeVisible();
  expect(writes).toHaveLength(0);
});

test("Cricket Prep List retains cafes with Global protein orders and no S4 charge", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-07T20:00:00Z") });
  const weekStart = "2026-12-14";
  const cycle = GLOBAL_ORDERING_PROGRAM.cycleWeeks.find(({ week }) => week === 5);
  const menu = cycle.menus.find(({ menu }) => menu === "AMZ: Lotus");
  const entree = menu.items.find(({ mrn }) => mrn === "165520.3");
  const greenPeas = COMMISSARY_ORDER_ITEMS.find(({ name }) => /green peas/i.test(name));
  const cricket = buildOrderRecord({ cafe: "Cricket", weekStart, quantities: { [greenPeas.id]: { friday: 1 } } });
  const nessie = buildOrderRecord({ cafe: "Nessie", weekStart, global: { menu: menu.menu, selections: { entrees: [entree.id] }, items: { [entree.id]: { ...entree, item: entree.name, itemWasteCost: 5 } }, quantities: { [entree.id]: { friday: 9 } } } });
  const writes = await mockOrders(page, [cricket, nessie]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Prep List", exact: true }).click();
  const xlsx = XLSX.read(await readFile(await (await download).path()));
  const rows = XLSX.utils.sheet_to_json(xlsx.Sheets["Friday Delivery Map"], { header: 1 });
  expect(rows.some((row) => row[0] === "Nessie" && /beef and broccoli/i.test(row.join(" ")))).toBe(true);
  expect(writes).toHaveLength(0);
});

test("Global Intentional Skip survives reload and appears only in the routed Pack Out", async ({ page }) => {
  const weekStart = "2026-12-14";
  await page.clock.install({ time: new Date("2026-12-15T23:00:00Z") });
  const writes = await mockOrders(page, []);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Nessie");
  await page.getByLabel("Service week").selectOption(weekStart);
  await expect(page.getByText("Ordering closed")).toBeVisible();
  await expect(page.getByLabel("Global menu")).toBeDisabled();
  await page.getByRole("button", { name: "Intentional Skip", exact: true }).click();
  await expect(page.getByRole("button", { name: "Undo Intentional Skip" })).toBeVisible();
  expect(writes).toEqual([{ action: "setCommissaryGlobalWeekOptOut", cafe: "Nessie", weekStart, optedOut: true }]);
  const pdf = page.waitForEvent("download");
  await page.getByRole("button", { name: "Pack Out PDF", exact: true }).click();
  const text = await readFile(await (await pdf).path(), "latin1");
  expect(text).toContain("(Week Opt Out)");
  expect(text).toContain("(Weekly Global notice)");
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Nessie");
  await expect(page.getByRole("button", { name: "Undo Intentional Skip" })).toBeVisible();
  await page.getByLabel("Service week").selectOption("2026-12-21");
  await expect(page.getByRole("button", { name: "Intentional Skip", exact: true })).toBeVisible();
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByRole("button", { name: "Prep Board", exact: true }).click();
  const board = page.getByTestId("tabbed-prep-board");
  await expect(board.getByText("Week Opt Out", { exact: false })).toHaveCount(0);
  await board.getByRole("button", { name: /^Pack Out/ }).click();
  await expect(board.getByText(/Nessie.*Global/)).toBeVisible();
  await expect(board.getByText("Week Opt Out", { exact: false })).toBeVisible();
  await expect(board.getByText("0 / 0 complete")).toBeVisible();
  await page.getByRole("button", { name: "Cafe Orders", exact: true }).click();
  await page.getByLabel("Your cafe").selectOption("Nessie");
  await page.getByRole("button", { name: "Undo Intentional Skip" }).click();
  await expect(page.getByRole("button", { name: "Intentional Skip", exact: true })).toBeVisible();
  expect(writes.at(-1)).toEqual({ action: "setCommissaryGlobalWeekOptOut", cafe: "Nessie", weekStart, optedOut: false });
});

test("Cricket Sunday delivery keeps saved quantities and every board phase", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-15T23:00:00Z") });
  const weekStart = "2026-12-21";
  const choice = deliCycleForWeek(weekStart).items[0];
  const deli = emptyDeliOrder(weekStart);
  deli.items[choice.mrn] = { ...choice, item: choice.name, portion: "1 sandwich", itemWasteCost: 3 };
  deli.quantities[choice.mrn] = { friday: 7, monday: 11, wednesday: 13 };
  const nessie = buildOrderRecord({ cafe: "Nessie", weekStart, deli });
  const sonic = buildOrderRecord({ cafe: "Sonic", weekStart, deli });
  const writes = await mockOrders(page, [nessie, sonic]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Sonic");
  const deliForm = page.getByTestId("commissary-deli-order");
  await expect(deliForm.getByLabel(/Delivery Friday 12\/18.*quantity/).first()).toHaveValue("7");
  await page.getByLabel("Your cafe").selectOption("Nessie");
  await expect(deliForm.getByLabel(/Delivery Sunday 12\/20.*quantity/).first()).toHaveValue("7");
  const receiving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Pack Out PDF", exact: true }).click();
  const pdf = await readFile(await (await receiving).path(), "latin1");
  expect(pdf).toContain("(Sunday 12/20 delivery)");
  expect(pdf).not.toContain("(Friday 12/18 delivery)");
  await page.getByLabel("Your cafe").selectOption("Cricket");
  const hubDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Packout Packet", exact: true }).click();
  expect(await readFile(await (await hubDownload).path(), "latin1")).toContain("(Sunday 12/20 delivery)");
  expect(writes).toHaveLength(1);
  expect(writes[0].records[0]["Record Type"]).toBe("Commissary Packout Packet");
  expect(writes[0].records[0].packet.pages[0]).toMatchObject({ cafe: "Nessie", deliveryKey: "friday", deliveryDay: "Sunday", deliveryDate: "2026-12-20" });
  await page.getByRole("button", { name: "Prep Board", exact: true }).click();
  const board = page.getByTestId("tabbed-prep-board");
  await expect(board.getByRole("button", { name: /Delivery Sunday 12\/20.*Monday 12\/21 service/ })).toHaveAttribute("aria-pressed", "true");
  const phases = board.getByRole("navigation", { name: "Prep board phases" });
  for (const [label, phase] of [["Production","production"], ["Assembly","assembly"], ["Pack Out","packout"]]) {
    await phases.getByRole("button", { name: new RegExp("^" + label) }).click();
    await expect(board.locator("[data-testid^=\"prep-board-row-prep-board|" + phase + "|\"]").first()).toBeVisible();
  }
  expect(writes).toHaveLength(1);
});

test("Intentional Skip is above every Global order form on mobile and desktop", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-15T23:00:00Z") });
  const writes = await mockOrders(page, []);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption("2026-12-21");
  for (const viewport of [{ width: 390, height: 844 }, { width: 1366, height: 900 }]) {
    await page.setViewportSize(viewport);
    for (const cafe of ["Nessie", "Gemini", "Grace"]) {
      await page.getByLabel("Your cafe").selectOption(cafe);
      await page.evaluate(() => window.scrollTo(0, 0));
      const skip = page.getByRole("button", { name: "Intentional Skip", exact: true });
      await expect(skip).toBeInViewport({ ratio: 1 });
      const form = page.locator("[data-testid=\"commissary-global-order\"], [data-testid=\"commissary-daily-global-order\"], [data-testid=\"commissary-two-day-global-builder\"]").first();
      await expect(form).toBeVisible();
      const skipBox = await skip.boundingBox();
      const formBox = await form.boundingBox();
      expect(skipBox.y + skipBox.height, cafe + " skip is above the form").toBeLessThan(formBox.y);
    }
  }
  expect(writes).toHaveLength(0);
});

test("Everest Friday Global is same-day in ordering and all three Blueshift phases", async ({page})=>{
  const week = "2026-12-21";
  const dailyGlobal = emptyDailyGlobalOrder(week, "Everest");
  const day = dailyGlobalCycleForWeek(week, "Everest").days.find(({key})=>key==="friday");
  const protein = day.proteinOptions[0];
  const side = day.componentOptions[0];
  dailyGlobal.proteinSelections.friday.animal = protein.id;
  dailyGlobal.items["friday|animal"] = { ...protein, item: protein.name, itemWasteCost: 3, proteinType: "animal" };
  dailyGlobal.quantities.friday.lunch.animal = 9;
  dailyGlobal.componentSelections.friday = [side.id];
  dailyGlobal.componentQuantities.friday[side.id] = 12;
  dailyGlobal.componentItems["friday|"+side.id] = { ...side, item: side.name };
  const record = buildOrderRecord({cafe:"Everest", weekStart:week, dailyGlobal});
  await page.clock.install({time:new Date("2026-12-16T20:00:00.000Z")});
  const writes = await mockOrders(page,[record]);
  await openTool(page,/open commissary ordering/i,/^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Everest");
  await page.getByLabel("Service week").selectOption(week);
  const order=page.getByTestId("commissary-daily-global-order");
  await expect(order.getByRole("heading",{name:"Delivery Friday 12/25",exact:true})).toBeVisible();
  await page.getByLabel("Your cafe").selectOption("Blueshift");
  await page.getByRole("button",{name:"Prep Board"}).click();
  const board=page.getByTestId("tabbed-prep-board");
  await expect(board.getByRole("button",{name:/Delivery Friday 12\/18/})).toBeVisible();
  await board.getByRole("button",{name:/Delivery Friday 12\/25/}).click();
  for (const phase of ["Production","Assembly","Pack Out"]) {
    await board.getByRole("navigation",{name:"Prep board phases"}).getByRole("button",{name:new RegExp("^"+phase)}).click();
    await expect(board.getByRole("article").filter({hasText:protein.name}).first()).toBeVisible();
    if (phase !== "Assembly") await expect(board.getByRole("article").filter({hasText:side.name}).first()).toBeVisible();
    if (phase!=="Production") await expect(board.getByText("Include sauce as specified by the recipe.").first()).toBeVisible();
  }
  const sideRow = board.getByRole("article").filter({ hasText: side.name }).first();
  const amount = (await sideRow.locator("p.tabular-nums").innerText()).replace(/\s+/g, " ").trim();
  expect(amount).toBe("12 portion");
  await page.getByRole("button", {name:"Cafe Orders", exact:true}).click();
  await page.getByLabel("Your cafe").selectOption("Everest");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", {name:"Pack Out PDF", exact:true}).click();
  const pdf = await readFile(await (await downloading).path(), "utf8");
  expect(pdf).toContain("(MRN " + side.mrn + ")");
  expect(pdf).toContain("(" + amount + ")");
  expect(writes).toHaveLength(0);
});

test("Cricket Generate transfers downloads the new ingredient workbook without order writes", async ({ page }) => {
  const weekStart = "2026-12-21";
  const deli = emptyDeliOrder(weekStart);
  const mrn = Object.keys(deli.quantities)[0];
  deli.items[mrn] = { mrn, item: "Deli fixture", portion: "1 sandwich", itemWasteCost: 1.20 };
  deli.quantities[mrn].monday = 10;
  const record = buildOrderRecord({ cafe: "Cricket", weekStart, quantities: emptyQuantities(weekStart), deli });
  const writes = await mockOrders(page, [buildCommissaryMetadataRecord(), record], [], { deliCostsByMrn: { [mrn]: 1.20 } });
  const queries = [];
  await page.route("**/api/transfer-breakdown?**", route => {
    const query = new URL(route.request().url()).searchParams;
    queries.push(Object.fromEntries(query));
    return route.fulfill({ json: { ok: true, components: [
      { ingredientMrn: "fixture-grocery", ingredientName: "Grocery", quantity: 0.002341, unit: "tsp", subrecipeName: "Smoky Garlic Butter Sauce", glCode: "4111005", allocationPerPortion: 1 },
      { ingredientMrn: "fixture-produce", ingredientName: "Unresolved Produce", quantity: 1, unit: "each", glCode: "4111012", allocationPerPortion: 0, requiresVerification: true },
    ] } });
  });
  await page.clock.install({ time: new Date("2026-12-21T16:00:00Z") });
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  const button = page.getByRole("button", { name: /^generate transfers$/i });
  await expect(button).toBeEnabled();
  const prompt = page.waitForEvent("dialog");
  const download = page.waitForEvent("download");
  const click = button.click();
  const message = await prompt;
  expect(message.message()).toContain("NEED REVIEW");
  await message.accept();
  await click;
  const workbook = XLSX.readFile(await (await download).path());
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Template, { header: 1 }).slice(1);
  expect(rows.map(row => [row[0], row[4]])).toEqual([["4111005", 10], ["4111012", 0], ["4111011", 0.48]]);
  expect(rows[0][3]).toMatch(/^NEEDS REVIEW GROCERY, SMOKY GARLIC.*?, .02 TSP, COMM$/);
  expect(rows[0][3].length).toBeLessThanOrEqual(50);
  expect(queries).toContainEqual(expect.objectContaining({ mrn, contract: "ingredient-reference-v1", quantity: "1", recipeSource: "menu-library-drilldown" }));
  expect(writes).toHaveLength(0);
});

test("Gemini April 5 shows the composite plate and transfers the approved garnish", async ({ page }) => {
  const weekStart = "2027-04-05";
  const dailyGlobal = emptyDailyGlobalOrder(weekStart, "Gemini");
  dailyGlobal.items["monday|animal"] = { mrn:"83244.7", item:"Chicken Teriyaki", itemWasteCost:1.5818 };
  dailyGlobal.quantities.monday.lunch.animal = 1;
  const record=buildOrderRecord({cafe:"Gemini",weekStart,quantities:emptyQuantities(weekStart),dailyGlobal});
  const writes=await mockOrders(page,[buildCommissaryMetadataRecord(),record]);
  const expected={"83244.7":["Chicken Thigh",1,"1 plate"],"5354.11":["Jasmine Rice",.15,"1/2 cup"],"83251.2":["Ginger Dressing",.30,"2 ounce"],"83233":["Teriyaki Sauce",.17,"2 ounce"],"4241":["Scallions",.034191,"1.6 tsp"]};
  await page.route("**/api/transfer-breakdown?**",route=>{
    const mrn=new URL(route.request().url()).searchParams.get("mrn");
    const [ingredientName,allocationPerPortion,recipePortion]=expected[mrn]||["Other",.5,"1 each"];
    return route.fulfill({json:{ok:true,recipePortion,components:[{ingredientMrn:mrn,ingredientName,quantity:mrn==="4241"?1.6:1,unit:mrn==="4241"?"tsp":"ounce",glCode:mrn==="4241"?"4111012":"4111005",allocationPerPortion}]}});
  });
  await page.clock.install({time:new Date("2027-03-30T16:00:00Z")});
  await openTool(page,/open commissary ordering/i,/^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Gemini");
  await expect(page.getByTestId("gemini-plate-cost-monday-animal")).toContainText("Plate Item + Waste: $2.30");
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:/^generate transfers$/i}).click();
  const wb=XLSX.readFile(await (await download).path());
  const rows=XLSX.utils.sheet_to_json(wb.Sheets.Template,{header:1}).slice(1);
  expect(rows.reduce((sum,r)=>sum+Math.round(r[4]*100),0)).toBe(230);
  expect(rows.filter(row=>row[3].startsWith("NEEDS REVIEW"))).toHaveLength(0);
  expect(rows.filter(row=>row[0]==="4111012" && row[3].includes("SCALLION") && row[3].includes("1.6 TSP"))).toHaveLength(1);
  expect(rows.map(row=>row[3]).join(" ")).toMatch(/CHICKEN.*JASMINE.*GINGER.*TERIYAKI.*WASTE/);
  expect(writes).toHaveLength(0);
});

test("pending cafe edits are reported as draft observations, without waiting to save the order", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-15T19:00:00Z"));
  await page.addInitScript(() => {
    const set = window.setTimeout.bind(window);
    window.setTimeout = (fn, delay, ...args) => set(fn, delay === 800 ? 5000 : delay, ...args);
  });
  const draftEvents=[];
  const writes=await mockOrders(page,[buildCommissaryMetadataRecord()],[],{draftEvents});
  await openTool(page,/open commissary ordering/i,/^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Dawson");
  await page.getByLabel("Service week").selectOption("2026-12-21");
  const quantity=page.getByLabel(/^(?:Delivery )?Monday \d+\/\d+ English Cucumbers, Fresh, Sliced, Half quantity$/);
  await quantity.fill("7");
  await expect.poll(()=>draftEvents.length).toBe(1);
  expect(writes).toHaveLength(0);
  expect(draftEvents[0]).toMatchObject({cafe:"Dawson",weekStart:"2026-12-21",changes:[{station:"Salad Bar",name:"English Cucumbers, Fresh, Sliced, Half",quantity:7}]});
  const download=page.waitForEvent("download");
  await page.getByRole("button",{name:"Save Order",exact:true}).click();
  await download;
  await expect.poll(()=>draftEvents.length).toBe(2);
  expect(draftEvents[1]).toMatchObject({editorId:draftEvents[0].editorId,sequence:draftEvents[0].sequence+1,changes:[]});
  expect(writes).toHaveLength(1);
});

test("Wednesday cutoff opens a read-only order without submitting anything", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-17T01:01:00Z"));
  const writes=await mockOrders(page,[buildCommissaryMetadataRecord()]);
  await page.route("**/api/commissary/close-status**",route=>route.fulfill({status:200,json:{ok:true,closing:true,finalized:true}}));
  await openTool(page,/open commissary ordering/i,/^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Dawson");
  await page.getByLabel("Service week").selectOption("2026-12-21");
  await expect(page.getByText("Locked production package",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Save Order",exact:true})).toBeDisabled();
  expect(writes).toHaveLength(0);
});

test("Dawson Dec. 21 order is closed and its saved quantity remains visible", async ({page}) => {
  await page.clock.setFixedTime(new Date("2026-12-21T19:22:00Z"));
  const record=buildOrderRecord({cafe:"Dawson",weekStart:"2026-12-21",now:new Date("2026-12-21T19:18:10Z")});
  const radishes=COMMISSARY_ORDER_ITEMS.find(item=>item.mrn==="71070.1");
  record.quantities[radishes.id].wednesday=0.75;
  const writes=await mockOrders(page,[buildCommissaryMetadataRecord(),record]);
  await openTool(page,/open commissary ordering/i,/^Commissary Ordering Tool$/);
  await page.getByLabel("Your cafe").selectOption("Dawson");
  const week=page.getByLabel("Service week");
  await week.selectOption("2026-12-21");
  await expect(page.getByRole("button",{name:"Save Order",exact:true})).toBeDisabled();
  const saved=page.getByLabel(/^(?:Delivery )?Wednesday 12\/23 Sliced Radishes quantity$/);
  await expect(saved).toBeDisabled();
  await expect(saved).toHaveValue("0.75");
  await week.selectOption("2026-12-28");
  await expect(page.getByRole("button",{name:"Save Order",exact:true})).toBeEnabled();
  expect(writes).toHaveLength(0);
});


test("Balti Pilot shows the same gallons in Production and Pack Out and skips Assembly", async ({ page }) => {
  const now = new Date("2027-01-12T20:00:00Z");
  await page.clock.install({ time: now });
  const weekStart = "2027-01-18";
  const cafe = "Nessie";
  const item = BALTI_PILOT_MENU.items.find(x => x.mrn === "212486.23");
  const global = emptyGlobalOrder(weekStart, cafe);
  global.menu = "AMZ: Balti Pilot";
  global.selections.entrees[0] = item.id;
  global.items[item.id] = { ...item, item: item.name };
  global.quantities[item.id] = { friday: 2, monday: 0, wednesday: 0 };
  const order = buildOrderRecord({ cafe, weekStart, global, now });
  const writes = await mockOrders(page, [order]);
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByRole("button", { name: "Prep Board", exact: true }).click();
  const board = page.getByTestId("tabbed-prep-board");
  const phases = board.getByRole("navigation", { name: "Prep board phases" });
  for (const label of ["Production", "Assembly", "Pack Out"]) {
    await phases.getByRole("button", { name: new RegExp("^" + label) }).click();
    const row = board.locator('[data-testid^="prep-board-row-"]').filter({ hasText: /Makhni Sauce/i });
    if (label === "Assembly") await expect(row).toHaveCount(0);
    else await expect(row).toContainText(/0\.25 gal/i);
  }
  expect(writes).toHaveLength(0);
});

test("Grill Core vegetables ship once, with recipe mise still in Production and Assembly", async ({ page }) => {
  const now = new Date("2026-12-24T18:00:00Z");
  await page.clock.install({ time: now });
  const weekStart = "2026-12-28";
  const cafe = "Nessie";
  const grill = emptyGrillOrder(weekStart);
  grill.core.items["5294.29"] = { mrn:"5294.29", item:"Grilled Vegetables", portion:"1/2 cup", itemWasteCost:0.8 };
  grill.core.quantities["5294.29"] = { friday:10,monday:0,wednesday:0 };
  const writes = await mockOrders(page,[buildCommissaryMetadataRecord(),buildOrderRecord({cafe,weekStart,grill,now})]);
  await openTool(page,/open commissary ordering/i,/^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await page.getByRole("button",{name:"Prep Board",exact:true}).click();
  const board=page.getByTestId("tabbed-prep-board");
  const phases=board.getByRole("navigation",{name:"Prep board phases"});
  const rows=board.locator('[data-testid^="prep-board-row-"]');
  await phases.getByRole("button",{name:/^Production/}).click();
  await expect(rows.filter({hasText:/Mushrooms, Portobello/i})).toBeVisible();
  await phases.getByRole("button",{name:/^Assembly/}).click();
  await expect(rows.filter({hasText:/Grilled Vegetables/i})).toContainText(/0\.5 gal/i);
  await phases.getByRole("button",{name:/^Pack Out/}).click();
  await expect(rows.filter({hasText:/Grilled Vegetables/i})).toHaveCount(1);
  await expect(rows.filter({hasText:/Grilled Vegetables/i})).toContainText(/0\.5 gal/i);
  await expect(rows.filter({hasText:/Mushrooms, Portobello/i})).toHaveCount(0);
  await page.getByRole("button",{name:"Cafe Orders",exact:true}).click();
  await page.getByLabel("Your cafe").selectOption(cafe);
  const downloading=page.waitForEvent("download");
  await page.getByRole("button",{name:"Pack Out PDF",exact:true}).click();
  const pdf=await readFile(await (await downloading).path(),"latin1");
  expect(pdf).toContain("Grilled Vegetables");
  expect(pdf).not.toContain("Mushrooms, Portobello");
  expect(writes).toHaveLength(0);
});

test("Eastside Turkey Apple Brie is retired from all new Deli orders but saved rows remain traceable", async ({ page }) => {
  const weekStart = "2026-12-21";
  const mrn = "37001.21";
  const deli = emptyDeliOrder(weekStart);
  deli.items[mrn] = { mrn, item: "Turkey Apple Brie Sandwich", portion: "1 sandwich", itemWasteCost: 3 };
  deli.quantities[mrn] = { friday: 4, monday: 5, wednesday: 6 };
  const record = buildOrderRecord({ cafe: "Gemini", weekStart, quantities: emptyQuantities(weekStart), deli });
  const writes = await mockOrders(page, [buildCommissaryMetadataRecord(), record]);
  await page.clock.install({ time: new Date("2026-12-23T17:00:00Z") });
  await openTool(page, /open commissary ordering/i, /^Commissary Ordering Tool$/);
  await page.getByLabel("Service week").selectOption(weekStart);
  for (const cafe of ["Sonic","Blueshift","Dynamo","Eclipse","Odyssey","Grace","Doppler","Day 1","Re:Invent","Arizona Coffee"]) {
    await page.getByLabel("Your cafe").selectOption(cafe);
    await expect(page.getByTestId("commissary-deli-order")).toBeVisible();
    await expect(page.getByTestId("commissary-deli-order").getByText("Turkey Apple Brie Sandwich",{exact:true})).toHaveCount(0);
  }
  await page.getByLabel("Your cafe").selectOption("Gemini");
  await expect(page.getByTestId("commissary-deli-order").getByText("Turkey Apple Brie Sandwich",{exact:true})).toHaveCount(0);
  await expect(page.getByTestId("commissary-deli-standing-orders").getByText("Turkey Apple Brie Sandwich",{exact:true})).toBeVisible();
  await expect(page.getByTestId("commissary-deli-standing-orders").getByLabel(/Wednesday.*sandwich quantity/)).toHaveValue("6");
  await page.getByLabel("Your cafe").selectOption("Cricket");
  await expect(page.getByTestId("commissary-deli-order").getByText("Turkey Apple Brie Sandwich",{exact:true})).toBeVisible();
  expect(writes).toHaveLength(0);
});
