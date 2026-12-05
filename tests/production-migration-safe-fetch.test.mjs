import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

import { safeJsonFetch } from "../scripts/safe-json-fetch.mjs";

function response(status, payload) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

test("safe migration reads retry bounded gateway timeouts", async () => {
  const calls = [];
  const fetchImpl = async () => {
    calls.push(true);
    return calls.length < 3 ? response(504, { message: "timed out" }) : response(200, { ok: true, records: [] });
  };
  const payload = await safeJsonFetch("https://example.test/records", {}, { fetchImpl, retryDelaysMs: [0, 0] });
  assert.deepEqual(payload, { ok: true, records: [] });
  assert.equal(calls.length, 3);
});

test("safe migration writes are never retried", async () => {
  let calls = 0;
  await assert.rejects(() => safeJsonFetch("https://example.test/records", { method: "PATCH" }, {
    fetchImpl: async () => { calls += 1; return response(504, { message: "timed out" }); },
    retryDelaysMs: [0, 0],
  }), /504 timed out/);
  assert.equal(calls, 1);
});

test("production builds have no pending one-time migration", () => {
  const source = fs.readFileSync("scripts/run-production-data-migrations.mjs", "utf8");
  assert.match(source, /No pending production data migrations/);
  assert.doesNotMatch(source, /spawnSync|submit-dec-7-nessie-fresh-five/);
});
