import test from "node:test";
import assert from "node:assert/strict";
import { calculateOverallScore } from "../lib/protectThePlateGrading.js";
import { validateProtectThePlateFile } from "../src/features/protect-the-plate/protectThePlateValidation.js";
import { isDraftAppReviewer, PROTECT_THE_PLATE_ENABLED } from "../config/protectThePlate.js";
import { CHICKEN_SANDWICH_CHALLENGE } from "../src/features/protect-the-plate/protectThePlateChallenge.js";
import { requireProtectThePlateAccess } from "../lib/protectThePlateServer.js";

test("Protect The Plate remains launch-disabled by default", () => {
  assert.equal(PROTECT_THE_PLATE_ENABLED, false);
  assert.equal(CHICKEN_SANDWICH_CHALLENGE.active, false);
});

test("named Draft Apps reviewers use verified display identity", () => {
  for (const name of ["Alex Neuse", "Natasha Example", "Tyler Leiss", "Chandon Clenard"]) {
    assert.equal(isDraftAppReviewer({ display_name: name }), true);
  }
  assert.equal(isDraftAppReviewer({ display_name: "Operator One" }), false);
});

test("QA upload validation enforces type, content, and size", () => {
  assert.equal(validateProtectThePlateFile({ name: "receiving.pdf", type: "application/pdf", size: 500 }).ok, true);
  assert.equal(validateProtectThePlateFile({ name: "storage.xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", size: 500 }).ok, true);
  assert.match(validateProtectThePlateFile({ name: "script.exe", type: "application/octet-stream", size: 500 }).message, /PDF, JPG, PNG, XLSX, or CSV/);
  assert.match(validateProtectThePlateFile({ name: "empty.pdf", type: "application/pdf", size: 0 }).message, /empty/);
  assert.match(validateProtectThePlateFile({ name: "large.pdf", type: "application/pdf", size: 11 * 1024 * 1024 }).message, /10 MB/);
});

test("speed points are suppressed below the configured accuracy threshold", () => {
  const rules = CHICKEN_SANDWICH_CHALLENGE.scoringRules;
  assert.equal(calculateOverallScore({ accuracyScore: 69, speedScore: 100, bonusScore: 10 }, rules), 52.75);
  assert.equal(calculateOverallScore({ accuracyScore: 90, speedScore: 100, bonusScore: 10 }, rules), 83.5);
});

test("seed challenge has four required and three suggested document types", () => {
  assert.equal(CHICKEN_SANDWICH_CHALLENGE.requiredDocuments.length, 4);
  assert.equal(CHICKEN_SANDWICH_CHALLENGE.suggestedDocuments.length, 3);
  assert.equal(new Set([...CHICKEN_SANDWICH_CHALLENGE.requiredDocuments, ...CHICKEN_SANDWICH_CHALLENGE.suggestedDocuments].map((entry) => entry.type)).size, 7);
});

test("disabled server access is invisible to unsigned and ordinary operator requests", async () => {
  await assert.rejects(() => requireProtectThePlateAccess({ headers: {} }), (error) => error.statusCode === 404);
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
  globalThis.fetch = async (url) => {
    if (String(url).includes("/auth/v1/user")) return new Response(JSON.stringify({ id: "operator-id" }), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify([{ user_id: "operator-id", email: "operator@example.test", display_name: "Operator", work_role: "Chef", is_admin: false, active: true }]), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    await assert.rejects(() => requireProtectThePlateAccess({ headers: { cookie: "__Host-ssmt=valid-token" } }), (error) => error.statusCode === 404);
  } finally { globalThis.fetch = originalFetch; process.env.SUPABASE_URL = originalUrl; process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey; }
});

test("named reviewer can reach disabled internal preview through verified SSMT identity", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-key";
  globalThis.fetch = async (url) => {
    if (String(url).includes("/auth/v1/user")) return new Response(JSON.stringify({ id: "alex-id" }), { status: 200, headers: { "Content-Type": "application/json" } });
    return new Response(JSON.stringify([{ user_id: "alex-id", email: "alex@example.test", display_name: "Alex Neuse", work_role: "Chef", is_admin: true, active: true }]), { status: 200, headers: { "Content-Type": "application/json" } });
  };
  try {
    const actor = await requireProtectThePlateAccess({ headers: { cookie: "__Host-ssmt=valid-token" } });
    assert.equal(actor.display_name, "Alex Neuse");
  } finally { globalThis.fetch = originalFetch; process.env.SUPABASE_URL = originalUrl; process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey; }
});

