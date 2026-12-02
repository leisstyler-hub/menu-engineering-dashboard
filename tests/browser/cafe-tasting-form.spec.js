import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
async function prepareCafeTastingPage(page, { installed = false, ios = false } = {}) {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.addInitScript(({ installedMode, iosMode }) => {
    window.sessionStorage.setItem("culinaryToolsBrandEntranceSeen", "true");
    if (iosMode) {
      Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1" });
    }
    const originalMatchMedia = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const result = originalMatchMedia(query);
      Object.defineProperty(result, "matches", {
        configurable: true,
        value: query.includes("max-width: 1024px")
          || query.includes("pointer: coarse")
          || (installedMode && query.includes("display-mode: standalone")),
      });
      return result;
    };
  }, { installedMode: installed, iosMode: ios });
}

test("Cafe Tasting uses every Supabase menu, category-scoped slots and summed portion weight", async ({ page }) => {
  await prepareCafeTastingPage(page);
  await page.route("**/api/smartsheet/records?dataset=cafe-tasting&diagnostic=columns", (route) => route.fulfill({ json: { ok: true, rawColumns: [
    { title: "Cafe Name", options: ["test cafe"] },
    { title: "Station Name", options: ["Global", "Salad"] },
    { title: "Taster", contactOptions: [{ email: "one@example.com", name: "One" }] },
  ] } }));
  await page.route("**/api/smartsheet/records?dataset=cafe-tasting-routing", (route) => route.fulfill({ json: { ok: true, records: [{ __smartsheetRowId: 1, Cafe: "test cafe", "Chef Contact": "chef@example.com", "Director Contact": "director@example.com" }] } }));
  await page.route("**/api/recipe-library?scope=summary", (route) => route.fulfill({ json: { menus: [{ menu: "AMZ: Greens & Grains" }, { menu: "AMZ: Deli Core" }] } }));
  await page.route("**/api/recipe-library?scope=menu*", (route) => route.fulfill({ json: { rows: [
    { id: 1, displayName: "Chicken", category: "entree", portionOz: 6 },
    { id: 2, displayName: "Chicken", category: "entree", portionOz: 6 },
    { id: 3, displayName: "Rice", category: "side", portionOz: 4 },
    { id: 4, displayName: "Sauce", category: "subRecipe", portionOz: 1 },
    { id: 5, displayName: "Cookie", category: "extension", portionOz: 2 },
  ] } }));

  await page.goto("/?tool=cafeTasting");
  await expect(page.getByLabel("Cafe Name").locator("option")).toHaveText(["Select a cafe", "test cafe"]);
  await page.getByLabel("Cafe Name").selectOption("test cafe");
  await expect(page.getByLabel("Menu").locator("option")).toHaveText(["Select a menu", "AMZ: Greens & Grains", "AMZ: Deli Core"]);
  await page.getByLabel("Menu").selectOption("AMZ: Greens & Grains");

  const entreeSelector = page.getByLabel("Entree");
  await expect.poll(() => entreeSelector.locator("optgroup").evaluateAll((groups) => groups.map((group) => group.label))).toEqual(["Entree"]);
  await expect(entreeSelector.locator("option", { hasText: "Chicken (6 oz)" })).toHaveCount(1);
  await expect(entreeSelector.locator("option", { hasText: "Rice" })).toHaveCount(0);
  const itemTwoSelector = page.getByLabel(/Item 2/);
  await expect.poll(() => itemTwoSelector.locator("optgroup").evaluateAll((groups) => groups.map((group) => group.label))).toEqual(["Sides", "Extensions"]);
  await expect(itemTwoSelector.locator("option", { hasText: "Sauce" })).toHaveCount(0);
  await entreeSelector.selectOption({ label: "Chicken (6 oz)" });
  await itemTwoSelector.selectOption({ label: "Rice (4 oz)" });
  await page.getByLabel(/Item 3/).selectOption({ label: "Cookie (2 oz)" });
  await expect(page.getByLabel("Target Weight (auto)")).toHaveValue("12 oz");
  await expect(page.getByLabel("Station Name")).toHaveCount(0);
  await expect(page.getByText("Submission Info", { exact: true })).toBeVisible();
  await expect(page.getByText("Salad", { exact: true })).toBeVisible();
  await expect(page.getByText(/chef@example.com/)).toBeVisible();
  await expect(page.getByText(/director@example.com/)).toBeVisible();
});
test("Cafe Tasting discreetly recommends home-screen install and keeps a manual path after session dismissal", async ({ page }) => {
  await prepareCafeTastingPage(page);

  await page.goto("/?tool=cafeTasting");

  await expect(page.getByRole("img", { name: "Compass One Culinary" })).toBeVisible();
  await expect(page.getByText("Keep Cafe Tasting handy", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to Home Screen" })).toBeVisible();

  await page.getByRole("button", { name: "Not now" }).click();
  await expect(page.getByText("Keep Cafe Tasting handy", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Install app" })).toBeVisible();

  await page.reload();
  await expect(page.getByText("Keep Cafe Tasting handy", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Install app" }).click();
  await expect(page.getByRole("dialog", { name: "Install Cafe Tasting" })).toBeVisible();
});

test("Cafe Tasting persistent opt-out survives reload while the manual install button remains", async ({ page }) => {
  await prepareCafeTastingPage(page);

  await page.goto("/?tool=cafeTasting");
  await page.getByRole("button", { name: "Don't ask again" }).click();

  await expect.poll(() => page.evaluate(() => window.localStorage.getItem("cafeTastingInstallPromptDismissed"))).toBe("true");
  await page.reload();
  await expect(page.getByText("Keep Cafe Tasting handy", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Install app" })).toBeVisible();
});

test("Cafe Tasting suppresses install controls when already installed", async ({ page }) => {
  await prepareCafeTastingPage(page, { installed: true });

  await page.goto("/?tool=cafeTasting");

  await expect(page.getByText("Keep Cafe Tasting handy", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Install app" })).toHaveCount(0);
});

test("Cafe Tasting gives iPad home-screen instructions when native install is unavailable", async ({ page }) => {
  await prepareCafeTastingPage(page, { ios: true });

  await page.goto("/?tool=cafeTasting");
  await page.getByRole("button", { name: "Add to Home Screen" }).click();

  const dialog = page.getByRole("dialog", { name: "Install Cafe Tasting" });
  await expect(dialog).toContainText("Share");
  await expect(dialog).toContainText("Add to Home Screen");
});

test("Cafe Tasting shows a submission report before starting a fresh tasting", async ({ page }) => {
  await prepareCafeTastingPage(page);
  await page.route("**/api/smartsheet/records?dataset=cafe-tasting&diagnostic=columns", (route) => route.fulfill({ json: { ok: true, rawColumns: [
    { title: "Station Name", options: ["Salad"] },
    { title: "Taster", contactOptions: [{ email: "one@example.com", name: "One" }] },
  ] } }));
  await page.route("**/api/smartsheet/records?dataset=cafe-tasting-routing", (route) => route.fulfill({ json: { ok: true, records: [{ Cafe: "test cafe" }] } }));
  await page.route("**/api/recipe-library?scope=summary", (route) => route.fulfill({ json: { menus: [{ menu: "AMZ: Greens & Grains" }] } }));
  await page.route("**/api/recipe-library?scope=menu*", (route) => route.fulfill({ json: { rows: [] } }));
  await page.route("**/api/smartsheet/records?dataset=cafe-tasting", async (route) => {
    if (route.request().method() === "POST") {
      await route.fulfill({ status: 201, json: { ok: true, rowId: "row-123" } });
      return;
    }
    await route.continue();
  });

  await page.goto("/?tool=cafeTasting");
  await page.getByLabel("Cafe Name").selectOption("test cafe");
  await page.getByText("One", { exact: true }).click();
  await page.getByLabel("Menu").selectOption("AMZ: Greens & Grains");
  await page.getByLabel("Dish Name").fill("Submission Report Test");
  await page.getByRole("button", { name: "Submit Tasting" }).click();

  await expect(page.getByRole("heading", { name: "Tasting submitted" })).toBeVisible();
  await expect(page.getByText("Submission Report Test", { exact: true })).toBeVisible();
  await expect(page.getByText("test cafe", { exact: true })).toBeVisible();
  await expect(page.getByText("Salad", { exact: true })).toBeVisible();
  await expect(page.getByText("One", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit Tasting" })).toHaveCount(0);

  await page.getByRole("button", { name: "Make another submission" }).click();
  await expect(page.getByRole("button", { name: "Submit Tasting" })).toBeVisible();
  await expect(page.getByLabel("Cafe Name")).toHaveValue("");
  await expect(page.getByLabel("Dish Name")).toHaveValue("");
  await expect(page.getByText("One", { exact: true })).not.toHaveClass(/emerald/);
});
test("Cafe Tasting keeps up to three phone photos below the serverless request limit", async ({ page }) => {
  await prepareCafeTastingPage(page);
  await page.route("**/api/smartsheet/records?dataset=cafe-tasting&diagnostic=columns", (route) => route.fulfill({ json: { ok: true, rawColumns: [
    { title: "Station Name", options: ["Salad"] },
    { title: "Taster", contactOptions: [{ email: "one@example.com", name: "One" }] },
  ] } }));
  await page.route("**/api/smartsheet/records?dataset=cafe-tasting-routing", (route) => route.fulfill({ json: { ok: true, records: [{ Cafe: "test cafe" }] } }));
  await page.route("**/api/recipe-library?scope=summary", (route) => route.fulfill({ json: { menus: [{ menu: "AMZ: Greens & Grains" }] } }));
  await page.route("**/api/recipe-library?scope=menu*", (route) => route.fulfill({ json: { rows: [] } }));
  const uploadBodies = [];
  await page.route("**/api/smartsheet/records?dataset=cafe-tasting", async (route) => {
    const body = route.request().postData() || "";
    if (body.includes("uploadTastingPhoto")) {
      uploadBodies.push(body);
      await route.fulfill({ status: 201, json: { ok: true, attachmentId: "attachment-123" } });
      return;
    }
    await route.fulfill({ status: 201, json: { ok: true, rowId: "row-123" } });
  });
  await page.goto("/?tool=cafeTasting");
  await page.getByLabel("Cafe Name").selectOption("test cafe");
  await page.getByText("One", { exact: true }).click();
  await page.getByLabel("Menu").selectOption("AMZ: Greens & Grains");
  await page.getByLabel("Dish Name").fill("Large Photo Test");
  const photo = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1800;
    canvas.height = 1800;
    const context = canvas.getContext("2d");
    const pixels = context.createImageData(canvas.width, canvas.height);
    for (let index = 0; index < pixels.data.length; index += 4) {
      const value = (index * 31 + Math.floor(index / 97)) % 256;
      pixels.data[index] = value;
      pixels.data[index + 1] = (value * 17) % 256;
      pixels.data[index + 2] = (value * 47) % 256;
      pixels.data[index + 3] = 255;
    }
    context.putImageData(pixels, 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  });
  const photoInput = page.locator('input[type="file"]');
  await expect(photoInput).toHaveAttribute("accept", /\.heic/);
  await expect(photoInput).toHaveAttribute("multiple", "");
  await photoInput.setInputFiles([
    {
      name: "iphone-sample.heic",
      mimeType: "image/heic",
      buffer: readFileSync(path.join(process.cwd(), "tests", "fixtures", "iphone-sample.heic")),
    },
    ...["two", "three"].map((name) => ({
      name: `${name}.png`,
      mimeType: "image/png",
      buffer: Buffer.from(photo),
    })),
  ]);
  await expect(page.getByText("3 photos selected", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Submit Tasting" }).click();
  await expect(page.getByRole("heading", { name: "Tasting submitted" })).toBeVisible();
  await expect(page.getByText("3 uploaded", { exact: true })).toBeVisible();
  expect(uploadBodies).toHaveLength(3);
  expect(JSON.parse(uploadBodies[0]).fileName).toBe("iphone-sample.jpg");
  uploadBodies.forEach((uploadBody) => {
    expect(uploadBody.length).toBeLessThan(4_000_000);
    expect(JSON.parse(uploadBody).dataBase64).toMatch(/^data:image\/jpeg;base64,/);
  });
});

test("Cafe Tasting rejects a fourth photo before submission", async ({ page }) => {
  await prepareCafeTastingPage(page);
  await page.goto("/?tool=cafeTasting");
  await page.locator('input[type="file"]').setInputFiles([1, 2, 3, 4].map((index) => ({
    name: `photo-${index}.jpg`,
    mimeType: "image/jpeg",
    buffer: Buffer.from([255, 216, 255, 217]),
  })));
  await expect(page.getByText("Choose up to three photos.", { exact: true })).toBeVisible();
});
