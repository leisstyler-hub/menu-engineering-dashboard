import { test, expect } from "@playwright/test";
import { decodeSaveWorkspace } from "../../lib/ssmtSaveTransport.js";
import { gzipSync } from "node:zlib";

for (const width of [1440, 390]) test(`large workspace saves, conflicts preserve draft, and reload retains data at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  let shared = { menus: [{ id: "menu", name: "Compression fixture", phase: "Culinary draft", type: "Core", items: [{ id: "dish", label: "DISH", name: "DISH", mrn: "000277", description: "Exact café", modifierGroups: [] }] }], modifierGroups: [], priceBook: [], priceBookArchives: [{ id: "archive", note: "history preserved ".repeat(300000) }], selectedMenuId: "menu" };
  const archive = structuredClone(shared.priceBookArchives);
  let saves = 0, conflict = false;
  await page.route("**/api/**", async route => {
    const req = route.request(), url = new URL(req.url());
    if (!url.pathname.endsWith("/ssmt")) return route.fulfill({ json: { ok: true, records: [] } });
    const body = req.method() === "POST" ? req.postDataJSON() : null;
    const action = body?.action || url.searchParams.get("action");
    if (action === "workspace") {
      expect(url.searchParams.get("encoding")).toBe("gzip-base64-json-v1");
      return route.fulfill({ json: { ok: true, workspaceEncoding: "gzip-base64-json-v1", compressedWorkspace: gzipSync(JSON.stringify(shared)).toString("base64"), revision: `saved-${saves}` } });
    }
    if (action === "save") {
      expect(Buffer.byteLength(req.postData())).toBeLessThan(4000000);
      expect(body.workspaceEncoding).toBe("gzip-base64-json-v1");
      if (conflict) return route.fulfill({ status: 409, json: { ok: false, message: "The shared workspace changed. Reconcile your draft before saving." } });
      shared = decodeSaveWorkspace(body); saves++;
      return route.fulfill({ json: { ok: true, revision: `saved-${saves}` } });
    }
    return route.fulfill({ json: ({ status: { ok: true, enabled: true }, calendar: { ok: true, menus: [] }, session: { ok: true, member: { id: "chef", role: "Chef", isAdmin: true } }, workspace: { ok: true, workspace: shared, revision: `saved-${saves}` } })[action] || { ok: false } });
  });
  const open = async () => { await page.goto("/"); await page.getByRole("button", { name: /open ssmt/i }).click(); };
  await open();
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect.poll(() => saves).toBeGreaterThan(0);
  expect(shared.priceBookArchives).toEqual(archive);
  expect(shared.menus[0].items[0].mrn).toBe("000277");
  await open();
  await expect(page.getByRole("button", { name: "Save SSMT workspace", exact: true })).toBeVisible();
  conflict = true;
  await page.getByRole("button", { name: "Save SSMT workspace", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Reconcile your draft before saving" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download private draft", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/SSMT_PRIVATE_DRAFT/);
});
