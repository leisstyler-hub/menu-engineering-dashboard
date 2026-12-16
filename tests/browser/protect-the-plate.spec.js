import { expect, test } from "@playwright/test";
import { CHICKEN_SANDWICH_CHALLENGE } from "../../src/features/protect-the-plate/protectThePlateChallenge.js";

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
test("Draft Apps Protect The Plate requires an explicit timed start at " + viewport.width, async ({ page }) => {
  await page.setViewportSize(viewport);
  let signedIn = false;
  const actions = [];
  let submission = null;

  await page.route("**/api/draft-apps?action=session", (route) => {
    if (!signedIn) return route.fulfill({ status: 401, json: { ok: false, message: "Sign in to SSMT." } });
    return route.fulfill({ json: { ok: true, member: { name: "Alex", role: "Chef" }, apps: [{ id: "protectThePlate", title: "Protect The Plate", status: "Internal preview", description: "Gamified food safety QA documentation challenge." }] } });
  });
  await page.route("**/api/ssmt", async (route) => {
    if (route.request().method() === "POST") signedIn = true;
    await route.fulfill({ json: { ok: true, member: { name: "Alex" } } });
  });
  await page.route("**/api/protect-the-plate**", async (route) => {
    expect(new URL(route.request().url()).pathname).toBe("/api/protect-the-plate");
    if (route.request().method() === "GET") return route.fulfill({ json: { ok: true, preview: true, tester: true, ready: true, challenge: CHICKEN_SANDWICH_CHALLENGE, attempt: { submission, documents: [] }, leaderboard: { entries: [], isPlaceholder: false } } });
    const body = route.request().postDataJSON();
    actions.push(body.action);
    if (body.action === "start") {
      expect(body).toEqual({ action: "start", playerName: "Sample Chef", unitName: "Sample Cafe" });
      submission = { id: "11111111-1111-4111-8111-111111111111", started_at: new Date().toISOString(), submitted_at: null, grading_status: "draft", playerName: body.playerName, unitName: body.unitName };
      return route.fulfill({ json: { ok: true, submission, documents: [] } });
    }
    if (body.action === "submit") {
      expect(body.files.map(file => Buffer.from(file.base64, "base64").toString())).toEqual(["qa-1", "qa-2", "qa-3", "qa-4"]);
      return route.fulfill({ json: { ok: true, submission: { ...submission, submitted_at: new Date().toISOString(), elapsed_seconds: 42, reviewAccepted: true, grading_status: "in_review" }, documents: [] } });
    }
    expect(body).toMatchObject({ action: "grade", speed: 80, accuracy: 91 });
    return route.fulfill({ json: { ok: true, submission: { ...submission, reviewAccepted: true, resultsAccepted: true, elapsed_seconds: 42, grading_status: "graded", speed_score: 80, accuracy_score: 91, overall_score: 85.5 } } });
  });

  await page.goto("/");
  await expect(page.getByText("Protect The Plate", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Open Draft Apps$/ }).click();
  await expect(page.getByRole("heading", { name: "Sign in to Draft Apps" })).toBeVisible();
  await page.getByLabel("Email").fill(viewport.width === 390 ? "alex.neuse@compass-usa.com" : "alexander.neuse@compass-usa.com");
  await page.getByLabel("Password").fill("example-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Protect The Plate" })).toBeVisible();
  await page.getByRole("button", { name: /Open authorized preview/ }).click();

  await expect(page.getByRole("heading", { name: "The Chicken Sandwich Incident" })).toBeVisible();
  await expect(page.getByText("Upload 4 required logs, plus up to 3 supplementary logs.")).toBeVisible();
  const start = page.getByRole("button", { name: "Start Challenge" });
  await expect(start).toBeDisabled();
  await page.getByLabel("Your name").fill("Sample Chef");
  await page.getByLabel("Unit name").fill("   ");
  await expect(start).toBeDisabled();
  await page.getByLabel("Unit name").fill("Sample Cafe");
  await expect(start).toBeEnabled();
  await expect(page.locator(".ptp-timer")).toHaveCount(0);
  await expect(page.locator(".ptp-upload-tile")).toHaveCount(0);
  expect(actions).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  await start.click();
  await expect(page.getByRole("heading", { name: "The Chicken Sandwich Incident" })).toBeFocused();
  await expect(page.locator(".ptp-timer")).toHaveAttribute("data-elapsed-seconds", "0");
  await page.getByRole("button", { name: "Draft Apps", exact: true }).click();
  await page.getByRole("button", { name: /Open authorized preview/ }).click();
  await expect(start).toHaveCount(0);
  expect(actions).toEqual(["start"]);
  await expect(page.getByRole("heading", { name: /HIGH SCORES/ })).toBeVisible();
  await expect(page.getByText("Private test leaderboard. Overall is the average of Speed and Accuracy.")).toBeVisible();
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
    await expect(tile.getByText("Selected", { exact: false })).toBeVisible();
  }
  await expect(page.locator(".ptp-progress-copy")).toContainText("4 / 4 COMPLETE");
  expect(actions).toEqual(["start"]);
  await page.getByRole("button", { name: "SUBMIT CHALLENGE" }).click();
  await expect(page.getByRole("heading", { name: "Forms accepted for email" })).toBeVisible();
  await expect(page.getByText("Elapsed time: 00:42")).toBeVisible();
  await page.getByLabel("Speed %").fill("80");
  await page.getByLabel("Accuracy %").fill("91");
  await page.getByRole("button", { name: "Enter preview scores and email results" }).click();
  await expect(page.locator(".ptp-leaderboard")).toContainText("85.5%");
  await expect(page.getByText("The results email was accepted for delivery.")).toBeVisible();
  expect(actions).toEqual(["start", "submit", "grade"]);
  await expect(page.locator(".ptp-score-placeholders")).toHaveCount(0);
});

}
