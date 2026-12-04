import { expect, test } from "@playwright/test";
import { CHICKEN_SANDWICH_CHALLENGE, PREVIEW_LEADERBOARD } from "../../src/features/protect-the-plate/protectThePlateChallenge.js";

test("Draft Apps requires SSMT sign-in and opens the complete Protect The Plate preview", async ({ page }) => {
  let signedIn = false;
  let documents = [];
  const submission = { id: "11111111-1111-4111-8111-111111111111", started_at: new Date().toISOString(), submitted_at: null, grading_status: "pending" };

  await page.route("**/api/draft-apps?action=session", (route) => {
    if (!signedIn) return route.fulfill({ status: 401, json: { ok: false, message: "Sign in to SSMT." } });
    return route.fulfill({ json: { ok: true, member: { name: "Alex", role: "Chef" }, apps: [{ id: "protectThePlate", title: "Protect The Plate", status: "Internal preview", description: "Gamified food safety QA documentation challenge." }] } });
  });
  await page.route("**/api/ssmt", async (route) => {
    if (route.request().method() === "POST") signedIn = true;
    await route.fulfill({ json: { ok: true, member: { name: "Alex" } } });
  });
  await page.route("**/api/protect-the-plate**", async (route) => {
    if (new URL(route.request().url()).pathname.endsWith("protect-the-plate-upload")) {
      const headers = route.request().headers();
      const type = headers["x-document-type"];
      documents = documents.filter((entry) => entry.document_type !== type).concat({ id: `22222222-2222-4222-8222-${String(documents.length + 1).padStart(12, "0")}`, document_type: type, original_filename: decodeURIComponent(headers["x-file-name"]), size_bytes: Number(headers["x-file-size"]), uploaded_at: new Date().toISOString() });
      return route.fulfill({ json: { ok: true, documents } });
    }
    if (route.request().method() === "GET") return route.fulfill({ json: { ok: true, preview: true, challenge: CHICKEN_SANDWICH_CHALLENGE, attempt: { submission, documents }, leaderboard: { entries: PREVIEW_LEADERBOARD, isPlaceholder: true, formula: CHICKEN_SANDWICH_CHALLENGE.scoringRules } } });
    const body = route.request().postDataJSON();
    if (body.action === "submit") return route.fulfill({ json: { ok: true, submission: { ...submission, submitted_at: new Date().toISOString(), elapsed_seconds: 42, grading_status: "pending" }, documents, grading: { gradingStatus: "pending", provider: "pending-grading-placeholder" } } });
    return route.fulfill({ json: { ok: true, submission, documents } });
  });

  await page.goto("/");
  await expect(page.getByText("Protect The Plate", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Open Draft Apps", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign in to Draft Apps" })).toBeVisible();
  await page.getByLabel("Email").fill("alexander.neuse@compass-usa.com");
  await page.getByLabel("Password").fill("example-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Protect The Plate" })).toBeVisible();
  await page.getByRole("button", { name: /Open authorized preview/ }).click();

  await expect(page.getByRole("heading", { name: /HIGH SCORES/ })).toBeVisible();
  await expect(page.getByText("Fictional callsigns and placeholder scores — no operator data")).toBeVisible();
  await expect(page.getByRole("heading", { name: "The Chicken Sandwich Incident" })).toBeVisible();
  await expect(page.locator(".ptp-upload-tile.required")).toHaveCount(4);
  await expect(page.locator(".ptp-upload-tile.suggested")).toHaveCount(3);
  await expect(page.getByText("Receiving Temperature Log", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Preparation / Handling Log", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Required Log #1", { exact: true })).toBeVisible();
  await expect(page.getByText("Required Log #4", { exact: true })).toBeVisible();
  await expect(page.getByText("Supplementary Log #1", { exact: true })).toBeVisible();
  await expect(page.getByText("Supplementary Log #3", { exact: true })).toBeVisible();
  await expect(page.locator(".ptp-timer")).toBeHidden();
  await expect(page.locator(".ptp-timer")).toHaveAttribute("data-elapsed-seconds", /\d+/);
  await expect(page.getByRole("button", { name: "SUBMIT CHALLENGE" })).toBeDisabled();

  const required = CHICKEN_SANDWICH_CHALLENGE.requiredDocuments;
  for (const [index] of required.entries()) {
    const tile = page.locator(".ptp-upload-tile.required").nth(index);
    await tile.locator('input[type="file"]').setInputFiles({ name: `qa-${index + 1}.pdf`, mimeType: "application/pdf", buffer: Buffer.from(`qa-${index + 1}`) });
    await expect(tile.getByText("Upload complete", { exact: false })).toBeVisible();
  }
  await expect(page.locator(".ptp-progress-copy")).toContainText("4 / 4 COMPLETE");
  await page.getByRole("button", { name: "SUBMIT CHALLENGE" }).click();
  await expect(page.getByRole("heading", { name: "Documentation secured" })).toBeVisible();
  await expect(page.getByText("Their decision will return through the Culinary Platform.", { exact: false })).toBeVisible();
  await expect(page.locator(".ptp-score-placeholders")).toHaveCount(0);
});

