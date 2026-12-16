import { expect, test } from "@playwright/test";
import { CHICKEN_SANDWICH_CHALLENGE } from "../../src/features/protect-the-plate/protectThePlateChallenge.js";

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
test("Draft Apps Protect The Plate requires an explicit timed start at " + viewport.width, async ({ page }) => {
  await page.setViewportSize(viewport);
  let signedIn = false;
  const actions = [];
  let submission = null;
  let rejectNextSubmit = viewport.width === 1280;
  const view = (championMode = false) => ({ resetAvailable: false, champion: championMode ? { pending: submission?.grading_status === "in_review" ? [submission] : [], resultsPending: [] } : null, leaderboard: { entries: submission?.grading_status === "graded" ? [{ id: submission.id, callsign: submission.playerName, speedScore: 80, accuracyScore: 91, overallScore: 85.5 }] : [], isPlaceholder: false } });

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
    if (route.request().method() === "GET") return route.fulfill({ json: { ok: true, preview: true, tester: true, ready: true, challenge: CHICKEN_SANDWICH_CHALLENGE, attempt: { submission, documents: [] }, ...view(new URL(route.request().url()).searchParams.get("mode") === "champion") } });
    const body = route.request().postDataJSON();
    if (body.action === "submit" && rejectNextSubmit) {
      rejectNextSubmit = false;
      return route.fulfill({ status: 503, json: { ok: false, message: "Sample delivery error. Try again." } });
    }
    actions.push(body.action);
    if (body.action === "start") {
      expect(body).toEqual({ action: "start", playerName: "Sample Chef", unitName: "SEA112" });
      submission = { id: "11111111-1111-4111-8111-111111111111", started_at: new Date().toISOString(), submitted_at: null, grading_status: "draft", playerName: body.playerName, unitName: body.unitName };
      return route.fulfill({ json: { ok: true, submission, documents: [], ...view() } });
    }
    if (body.action === "submit") {
      expect(body.files.map(file => Buffer.from(file.base64, "base64").toString())).toEqual(["qa-1", "qa-2", "qa-3", "qa-4"]);
      submission = { ...submission, submitted_at: "2026-12-16T17:12:00.000Z", elapsed_seconds: 42, reviewAccepted: true, grading_status: "in_review" };
      return route.fulfill({ json: { ok: true, submission, documents: [], ...view() } });
    }
    expect(body).toMatchObject({ action: "grade", mode: "champion", speed: 80, accuracy: 91 });
    submission = { ...submission, resultsAccepted: true, grading_status: "graded", speed_score: 80, accuracy_score: 91, overall_score: 85.5 };
    return route.fulfill({ json: { ok: true, submission, documents: [], ...view(true) } });
  });

  await page.goto(viewport.width === 390 ? "/?tool=protectThePlate" : "/");
  if (viewport.width !== 390) {
    await expect(page.getByText("Protect The Plate", { exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: /Open Draft Apps$/ }).click();
  }
  await expect(page.getByRole("heading", { name: "Sign in to Draft Apps" })).toBeVisible();
  await page.getByLabel("Email").fill(viewport.width === 390 ? "alex.neuse@compass-usa.com" : "alexander.neuse@compass-usa.com");
  await page.getByLabel("Password").fill("example-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  if (viewport.width !== 390) {
    await page.getByRole("button", { name: /Open authorized preview/ }).click();
  }
  await expect(page.getByText("Player Preview", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Champion Queue" })).toHaveCount(0);

  await expect(page.getByRole("heading", { name: "The Chicken Sandwich Incident" })).toBeVisible();
  await expect(page.getByText("Upload 4 required logs, plus up to 3 supplementary logs.")).toBeVisible();
  const start = page.getByRole("button", { name: "Start Challenge" });
  await expect(start).toBeDisabled();
  await page.getByLabel("Your name").fill("Sample Chef");
  await page.getByLabel("Unit number").fill("   ");
  await expect(start).toBeDisabled();
  await page.getByLabel("Unit number").fill("SEA112");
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
  const submit = page.getByRole("button", { name: "SUBMIT CHALLENGE" });
  const thanks = page.getByRole("heading", { name: "Thank you for your submission!" });
  await submit.click();
  if (viewport.width === 1280) {
    await expect(page.getByRole("alert")).toHaveText("Sample delivery error. Try again.");
    await expect(thanks).toHaveCount(0);
    await expect(submit).toBeEnabled();
    await submit.click();
  }
  await expect(thanks).toBeFocused();
  await expect(page.getByRole("region", { name: "Champion Queue" })).toHaveCount(0);
  if (viewport.width === 390) {
    await page.getByRole("button", { name: "Back to challenge intro" }).click();
  }
  const intro = page.getByRole("heading", { name: "Protect the Plate", exact: true });
  await expect(intro).toBeFocused({ timeout: 10000 });
  await expect(page.getByRole("status")).toContainText("Challenge submitted.");
  await expect(start).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Start Another Challenge" })).toBeDisabled();
  await expect(page.locator(".ptp-timer")).toHaveCount(0);
  expect(actions).toEqual(["start", "submit"]);
  await page.goto("/?tool=protectThePlate&mode=champion");
  await expect(thanks).toHaveCount(0);
  const queue = page.getByRole("region", { name: "Champion Queue" });
  await expect(queue.getByRole("status")).toHaveText("1 awaiting scores");
  const card = queue.getByRole("article", { name: "Submission awaiting scores" });
  await expect(card.getByRole("heading", { name: "Sample Chef" })).toBeVisible();
  await expect(card.getByText("SEA112")).toBeVisible();
  await expect(card.locator("time")).toHaveAttribute("datetime", "2026-12-16T17:12:00.000Z");
  await expect(card.locator("time")).toHaveText(/Dec 16, 2026.*9:12 AM PST/);
  await expect(card.getByText("00:42")).toBeVisible();
  await card.getByLabel("Speed %").fill("80");
  await card.getByRole("button", { name: "Submit scores" }).click();
  expect(actions).toEqual(["start", "submit"]);
  await card.getByLabel("Accuracy %").fill("91");
  await card.getByRole("button", { name: "Submit scores" }).click();
  await expect(queue.getByRole("status")).toHaveText("0 awaiting scores");
  await expect(card).toHaveCount(0);
  await expect(page.locator(".ptp-leaderboard")).toContainText("Sample Chef");
  await expect(page.locator(".ptp-leaderboard")).toContainText("85.5%");
  await expect(page.getByText("The results email was accepted for delivery.")).toBeVisible();
  await page.goto('/?tool=protectThePlate&mode=champion');
  await expect(thanks).toHaveCount(0);
  await expect(page.locator(".ptp-leaderboard")).toContainText("85.5%");
  expect(actions).toEqual(["start", "submit", "grade"]);
  await expect(page.locator(".ptp-score-placeholders")).toHaveCount(0);
});

}

test("Player Preview resets the existing Alex test 1 once on sign-in", async ({ page }) => {
  let reset = false;
  const existing = { id: "old-test", playerName: "Alex test 1", unitName: "SEA112", started_at: "2026-12-16T17:04:00Z", submitted_at: "2026-12-16T17:10:00Z", reviewAccepted: true, grading_status: "in_review" };
  const projection = () => ({ champion: null, resetAvailable: !reset, leaderboard: { entries: [], isPlaceholder: false } });
  await page.route("**/api/draft-apps?action=session", route => route.fulfill({ json: {
    ok: true, member: { name: "Alex" }, apps: [{ id: "protectThePlate", title: "Protect The Plate" }],
  } }));
  await page.route("**/api/protect-the-plate**", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: {
      ok: true, tester: true, ready: true, challenge: CHICKEN_SANDWICH_CHALLENGE,
      attempt: { submission: reset ? null : existing, documents: [] }, ...projection(),
    } });
    expect(reset).toBe(false);
    expect(route.request().postDataJSON()).toEqual({ action: "resetAlexTestOne", submissionId: "old-test" });
    reset = true;
    return route.fulfill({ json: { ok: true, submission: null, documents: [], ...projection() } });
  });
  await page.goto("/?tool=protectThePlate");
  await expect(page.getByText("Player Preview", { exact: true })).toBeVisible();
  await page.getByLabel("Your name").fill("Alex test 2");
  await page.getByLabel("Unit number").fill("SEA112");
  await expect(page.getByRole("button", { name: "Start Challenge" })).toBeEnabled();
  expect(reset).toBe(true);
  await expect(page.getByRole("heading", { name: "Champion Queue" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Delete Alex test 1/ })).toHaveCount(0);
});

test("a completed player can start another challenge explicitly", async ({ page }) => {
  const old = { id: "old-run", playerName: "Previous", unitName: "SEA112", started_at: "2026-12-16T17:04:00Z", submitted_at: "2026-12-16T17:10:00Z", reviewAccepted: true, grading_status: "in_review", elapsed_seconds: 360 };
  const calls = [];
  const view = { champion: null, resetAvailable: false, leaderboard: { entries: [], isPlaceholder: false } };
  await page.route("**/api/draft-apps?action=session", route => route.fulfill({ json: { ok: true, member: { name: "Alex" }, apps: [{ id: "protectThePlate", title: "Protect The Plate" }] } }));
  await page.route("**/api/protect-the-plate**", async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { ok: true, tester: true, ready: true, challenge: CHICKEN_SANDWICH_CHALLENGE, attempt: { submission: old, documents: [] }, ...view } });
    const body = route.request().postDataJSON();
    calls.push(body);
    const fresh = { id: "fresh-run", started_at: new Date().toISOString(), playerName: body.playerName, unitName: body.unitName };
    return route.fulfill({ json: { ok: true, submission: fresh, activeSubmission: fresh, documents: [], ...view } });
  });
  await page.goto("/?tool=protectThePlate");
  await expect(page.getByText("Challenge submitted.", { exact: true })).toBeVisible();
  await page.getByLabel("Your name").fill("Repeat play");
  await page.getByLabel("Unit number").fill("SEA112");
  expect(calls).toEqual([]);
  await page.getByRole("button", { name: "Start Another Challenge" }).click();
  await expect(page.getByRole("heading", { name: "The Chicken Sandwich Incident" })).toBeFocused();
  await expect(page.locator(".ptp-upload-tile.required")).toHaveCount(4);
  expect(calls).toEqual([{ action: "start", playerName: "Repeat play", unitName: "SEA112", previousSubmissionId: "old-run" }]);
});
