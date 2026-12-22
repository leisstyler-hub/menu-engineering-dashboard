import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import XLSX from "xlsx";
import { collectUnexpectedPageErrors, expectNoAppProtection, expectNoUnexpectedPageErrors, openTool } from "./smoke-helpers.js";

const allocations = [
  { ingredientMrn: "1744", ingredientName: "Chicken Thigh", quantity: 4, unit: "ounce", recipeYield: 4, unitPrice: 1.5, glCode: "4111003", allocationPerPortion: 1.5 },
  { ingredientMrn: "7203", ingredientName: "Soy Sauce", quantity: 1, unit: "ounce", recipeYield: 4, unitPrice: 4, glCode: "4111005", allocationPerPortion: 1 },
];

const existingTransfer = {
  "Record ID": "transfer|existing%20transfer", "Record Type": "Transfer", title: "Existing Transfer", departingUnit: "Dawson", receivingUnit: "Nessie", transferDate: "2026-09-08", updatedAt: "2026-09-08T12:00:00.000Z",
  items: [{ catalogId: "amz: ohana|huli huli chicken|33065.1|1 piece", menu: "AMZ: Ohana", item: "Huli Huli Chicken", mrn: "33065.1", portion: "1 piece", itemWasteCost: 2.5, allocationPerPortion: 2.5, ingredientAllocations: allocations, quantity: 2 }],
};
const secondTransfer = { ...existingTransfer, "Record ID": "transfer|second%20transfer", title: "Second Transfer", departingUnit: "Nessie", receivingUnit: "Dawson", updatedAt: "2026-09-07T12:00:00.000Z" };

async function mockTransferStorage(page, { huliComponents = allocations, huliUnpricedComponents = [], huliCost = 2.5, missingMappingStatus = 404 } = {}) {
  const writes = [];
  await page.route("**/api/traffic/weekly", (route) => route.fulfill({ json: { ok: true, status: "live", days: [], totalVisitors: 0 } }));
  await page.route("**/api/recipe-library?scope=all", (route) => route.fulfill({ json: { ok: true, source: "supabase-recipe-items-test", rows: [
    { menu: "AMZ: Ohana", item: "Huli Huli Chicken", mrn: "33065.1", portion: "1 piece", trueCost: huliCost },
    { menu: "AMZ: Lotus", item: "Blistered Green Beans", mrn: "176734", portion: "4 ounce", trueCost: 0.752 },
    { menu: "AMZ: Cafe Express Soup", item: "Baked Stuffed Potato Soup", mrn: "3505", portion: "12 floz", trueCost: 2.065 },
  ] } }));
  await page.route("**/api/transfer-breakdown?mrn=*", (route) => {
    const mrn = new URL(route.request().url()).searchParams.get("mrn");
    return mrn === "33065.1" ? route.fulfill({ json: { ok: true, components: huliComponents, unpricedComponents: huliUnpricedComponents, pricingComplete: huliUnpricedComponents.length === 0, allocationPerPortion: huliComponents.reduce((sum, component) => sum + Number(component.allocationPerPortion || 0), 0), resource: { title: "Ingredient Costing 9.19.26" } } }) : route.fulfill({ status: missingMappingStatus, json: { ok: false, message: missingMappingStatus === 404 ? "No ingredient mapping is available for this menu item." : "Ingredient mapping service is temporarily unavailable." } });
  });
  await page.route("**/api/storage/records**", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { ok: true, records: [existingTransfer, secondTransfer] } });
    const body = route.request().postDataJSON(); writes.push(body);
    return route.fulfill({ status: body.action === "createTransfer" ? 201 : 200, json: { ok: true, synced: 1 } });
  });
  return writes;
}

async function selectHuli(page, title = "Ingredient transfer QA") {
  await openTool(page, /open transfer$/i, /^Transfer Tool$/);
  await page.getByLabel("Globally unique title").fill(title);
  await page.getByLabel("Departing unit").selectOption("Dawson");
  await page.getByLabel("Receiving unit").selectOption("Nessie");
  await page.getByLabel("Menu 1", { exact: true }).selectOption("AMZ: Ohana");
  await page.getByLabel("Item 1", { exact: true }).selectOption({ label: "Huli Huli Chicken · 33065.1 · 1 piece" });
  await expect(page.getByText("Automatic ingredient G/L allocation").last()).toBeVisible();
}

test("Transfer Tool exports independent ingredient rows plus four percent waste", async ({ page }) => {
  const errors = collectUnexpectedPageErrors(page);
  const writes = await mockTransferStorage(page);
  await selectHuli(page);
  await page.getByLabel("Item count 1", { exact: true }).fill("2");
  await expect(page.getByTestId("transfer-total")).toHaveText("$5.00");
  await page.getByRole("button", { name: "Save Draft" }).click();
  expect(writes[0].records[0].items[0]).toMatchObject({ transferContract: "ingredient-reference-v1", allocationPerPortion: 2.5, quantity: 2, reconciliationComplete: true });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export S4 Excel" }).click();
  const workbook = XLSX.readFile(await (await download).path());
  expect(workbook.SheetNames).toContain("Guidelines");
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Template, { header: 1 }).slice(1);
  expect(rows.map(row => row[4])).toEqual([2.88, 1.92, 0.2]);
  expect(rows.map(row => row[3])).toEqual(["CHICKEN THIGH, 2 OZ, COMM", "SOY SAUCE, 0.5 OZ, COMM", "WASTE, 2 PORTION, COMM"]);
  await expectNoAppProtection(page); expectNoUnexpectedPageErrors(errors);
});

for (const cost of [1, 10]) test("Transfer Tool reconciles verified ingredients to top-level cost " + cost, async ({ page }) => {
  const writes = await mockTransferStorage(page, { huliCost: cost });
  await selectHuli(page, "Independent costs " + cost);
  await expect(page.getByTestId("transfer-total")).toHaveText("$" + cost.toFixed(2));
  await page.getByRole("button", { name: "Save Draft" }).click();
  const result = writes[0].records[0].items[0];
  expect(result.ingredientAllocations.slice(0, -1).map(row => row.referenceCostPerPortion)).toEqual([1.5, 1]);
  expect(result.ingredientAllocations[0].allocationPerPortion).toBeCloseTo(cost * 0.96 * 0.6, 10);
  expect(result.ingredientAllocations[1].allocationPerPortion).toBeCloseTo(cost * 0.96 * 0.4, 10);
  expect(result.ingredientAllocations[2].allocationPerPortion).toBeCloseTo(cost * 0.04, 10);
});

test("Transfer Tool keeps unresolved ingredient occurrences at zero with review labels", async ({ page }) => {
  const missing = { ingredientMrn: "missing", ingredientName: "Cucumber", quantity: 8, unit: "ounce", recipeYield: 1, allocationPerPortion: 0, glCode: "4111011", requiresVerification: true, verificationReasons: ["No reference price"] };
  const writes = await mockTransferStorage(page, { huliComponents: [allocations[0], missing, { ...missing, occurrenceId: "second" }] });
  await selectHuli(page);
  await page.getByRole("button", { name: "Save Draft" }).click();
  expect(writes[0].records[0].items[0].ingredientAllocations).toHaveLength(4);
  page.on("dialog", dialog => dialog.accept());
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export S4 Excel" }).click();
  const workbook = XLSX.readFile(await (await download).path());
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets.Template, { header: 1 }).slice(1);
  expect(rows.map(row => row[4])).toEqual([1.5, 0, 0, 0.1]);
  expect(rows[1][3]).toMatch(/^NEEDS REVIEW.*COMM$/);
  expect(rows[2][3]).toMatch(/^NEEDS REVIEW.*COMM$/);
});

test("Transfer Tool blocks mapping-service failures without whole-item fallback", async ({ page }) => {
  const writes = await mockTransferStorage(page, { missingMappingStatus: 500 });
  await openTool(page, /open transfer$/i, /^Transfer Tool$/);
  await page.getByLabel("Menu 1", { exact: true }).selectOption("AMZ: Lotus");
  await page.getByLabel("Item 1", { exact: true }).selectOption({ label: "Blistered Green Beans · 176734 · 4 ounce" });
  await expect(page.getByText(/Retry before exporting; no whole-item fallback/i).last()).toBeVisible();
  await page.getByLabel("Globally unique title").fill("Service failure");
  await page.getByLabel("Departing unit").selectOption("Dawson");
  await page.getByLabel("Receiving unit").selectOption("Nessie");
  await page.getByRole("button", { name: "Save Draft" }).click();
  expect(writes).toHaveLength(0);
});

test("Transfer Tool expands soups through the same ingredient contract", async ({ page }) => {
  const writes = await mockTransferStorage(page);
  await page.route("**/api/transfer-breakdown?mrn=3505*", route => route.fulfill({ json: { ok: true, components: allocations, unpricedComponents: [] } }));
  await openTool(page, /open transfer$/i, /^Transfer Tool$/);
  await page.getByLabel("Globally unique title").fill("Soup ingredients");
  await page.getByLabel("Departing unit").selectOption("Dawson");
  await page.getByLabel("Receiving unit").selectOption("Nessie");
  await page.getByLabel("Menu 1", { exact: true }).selectOption("AMZ: Cafe Express Soup");
  await page.getByLabel("Item 1", { exact: true }).selectOption({ label: "Baked Stuffed Potato Soup · 3505 · 12 floz" });
  await expect(page.getByText("Automatic ingredient G/L allocation").last()).toBeVisible();
  await page.getByRole("button", { name: "Save Draft" }).click();
  expect(writes[0].records[0].items[0].ingredientAllocations).toHaveLength(3);
  expect(writes[0].records[0].items[0].ingredientAllocations[2]).toMatchObject({ isWasteAllocation: true, glCode: "4111011" });
  expect(writes[0].records[0].items[0].ingredientAllocations[2].allocationPerPortion).toBeCloseTo(0.0826, 10);
});

test("Transfer Tool retains the current cafe profit-center mappings", async ({ page }) => {
  await mockTransferStorage(page); await openTool(page, /open transfer$/i, /^Transfer Tool$/);
  await page.getByLabel("Receiving unit").selectOption("Astra"); await expect(page.getByLabel("Receiving profit center")).toHaveValue("62844");
  await page.getByLabel("Receiving unit").selectOption("LAX78"); await expect(page.getByLabel("Receiving profit center")).toHaveValue("64002");
});

test("Transfer Tool batch export uses stored automatic allocations without writes", async ({ page }) => {
  const writes = await mockTransferStorage(page); await openTool(page, /open transfer$/i, /^Transfer Tool$/);
  await page.getByLabel("Include Existing Transfer in batch export").check(); await page.getByLabel("Include Second Transfer in batch export").check();
  await expect(page.getByRole("heading", { name: "Review ingredient allocations" })).toBeVisible();
  await page.locator("details").filter({ hasText: "Existing Transfer" }).locator("summary").first().click();
  await page.locator("details").filter({ hasText: "Second Transfer" }).locator("summary").first().click();
  await page.getByLabel("Existing Transfer event ID").fill("BATCH-7"); await page.getByLabel("Second Transfer event ID").fill("BATCH-8");
  const downloadPromise = page.waitForEvent("download"); await page.getByRole("button", { name: "Download selected transfers (2)" }).click();
  const zip = await JSZip.loadAsync(await readFile(await (await downloadPromise).path()));
  expect(Object.keys(zip.files).filter((name) => name.endsWith(".xlsx"))).toEqual(["Existing Transfer Expense Transfer.xlsx", "Second Transfer Expense Transfer.xlsx"]);
  expect(writes).toHaveLength(0);
});

test("Transfer Tool deletes one saved draft after one confirmation", async ({ page }) => {
  const writes = await mockTransferStorage(page); await openTool(page, /open transfer$/i, /^Transfer Tool$/);
  const existingCard = page.locator("article").filter({ hasText: "Existing Transfer" });
  page.on("dialog", (dialog) => dialog.accept()); await existingCard.getByRole("button", { name: "Delete Existing Transfer" }).click();
  await expect(existingCard).toHaveCount(0); expect(writes.at(-1)).toMatchObject({ action: "deleteTransfer", recordId: "transfer|existing%20transfer" });
});

test("Transfer Tool discovers both recipe quantity sources and requests the shared lookup", async ({page}) => {
  const writes=await mockTransferStorage(page);
  await page.route("**/api/transfer-breakdown?quantityResources=1", route=>route.fulfill({json:{ok:true,resources:[{id:"global",name:"Global Recipe Pack.pdf",distinctRecipeMrns:499,pages:525,scope:"13 Global menus"},{id:"core",name:"Core Recipe Pack.pdf",distinctRecipeMrns:780,pages:789,scope:"7 Core menus"},{id:"periphery",name:"Periphery Recipe Pack.pdf",distinctRecipeMrns:246,pages:254,scope:"Fish Market and Carvery"},{id:"target",name:"Target Batch.pdf",distinctRecipeMrns:262,pages:263,scope:"Salad Bar and targeted menus"}]}}));
  const req=page.waitForRequest(x=>x.url().includes("quantitySource=shared-recipe-packs"));
  await selectHuli(page);
  expect(new URL((await req).url()).searchParams.get("quantity")).toBe("1");
  await page.getByText("Recipe quantity sources",{exact:true}).click();
  await expect(page.getByText("Global Recipe Pack.pdf",{exact:true})).toBeVisible();
  await expect(page.getByText("Core Recipe Pack.pdf",{exact:true})).toBeVisible();
  await expect(page.getByText("Periphery Recipe Pack.pdf",{exact:true})).toBeVisible();
  await expect(page.getByText("Target Batch.pdf",{exact:true})).toBeVisible();
  expect(writes).toHaveLength(0);
});
