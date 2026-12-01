import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { ssmtRequest } from "../../src/features/ssmt/ssmtClient.js";
import { decodeSaveWorkspace } from "../../lib/ssmtSaveTransport.js";
import handler from "../../api/ssmt.js";
import { revision, unpack } from "../../lib/ssmtServer.js";
import { decodeWorkspaceResponse } from "../../src/features/ssmt/ssmtSaveTransport.js";

test("workspace response decoding fails closed for malformed and excessive expanded data", async () => {
  for (const data of [
    { workspaceEncoding: "unknown", compressedWorkspace: "" },
    { workspaceEncoding: "gzip-base64-json-v1", compressedWorkspace: "invalid" },
    { workspaceEncoding: "gzip-base64-json-v1", compressedWorkspace: gzipSync("x".repeat(40000001)).toString("base64") },
  ]) await assert.rejects(decodeWorkspaceResponse(data), /invalid|decoded/);
});

test("workspace load negotiates compressed responses and restores exact data", async () => {
  const old = globalThis.fetch;
  const workspace = { menus: [{ id: "menu", mrn: "00001", description: "café" }], modifierGroups: [], history: "preserve ".repeat(600000) };
  globalThis.fetch = async url => {
    assert.match(url, /encoding=gzip-base64-json-v1/);
    return { ok: true, status: 200, json: async () => ({ ok: true, revision: "original", workspaceEncoding: "gzip-base64-json-v1", compressedWorkspace: gzipSync(JSON.stringify(workspace)).toString("base64") }) };
  };
  try { assert.deepEqual((await ssmtRequest("workspace")).workspace, workspace); }
  finally { globalThis.fetch = old; }
});

test("large saves cross the client boundary compressed and decode without changing data", async () => {
  const workspace = { menus: [{ id: "exact-0001", description: "日本語 café ".repeat(400000), mrn: "000277" }], modifierGroups: [], prices: [0, 0.55, ""] };
  const old = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "/api/ssmt");
    assert.ok(Buffer.byteLength(options.body) < 4500000);
    const body = JSON.parse(options.body);
    assert.equal(body.workspace, undefined);
    assert.equal(body.revision, "original");
    assert.deepEqual(decodeSaveWorkspace(body), workspace);
    return { ok: true, status: 200, json: async () => ({ ok: true, revision: "saved" }) };
  };
  try { assert.equal((await ssmtRequest("save", { workspace, revision: "original" })).revision, "saved"); }
  finally { globalThis.fetch = old; }
});

test("save decoder retains legacy bodies and rejects ambiguous, malformed and oversized compressed drafts", () => {
  const workspace = { menus: [], modifierGroups: [] };
  assert.equal(decodeSaveWorkspace({ workspace }), workspace);
  const encoded = { workspaceEncoding: "gzip-base64-json-v1", compressedWorkspace: gzipSync(JSON.stringify(workspace)).toString("base64") };
  assert.deepEqual(decodeSaveWorkspace(encoded), workspace);
  for (const body of [
    { ...encoded, workspace }, { ...encoded, workspaceEncoding: "unknown" },
    { ...encoded, compressedWorkspace: "invalid" },
    { ...encoded, compressedWorkspace: "a".repeat(4000004) },
    { ...encoded, compressedWorkspace: gzipSync("x".repeat(40000001)).toString("base64") },
  ]) assert.throws(() => decodeSaveWorkspace(body), error => [400, 413].includes(error.statusCode));
});

test("oversized saves without browser compression fail before network and preserve the draft", async () => {
  const oldFetch = globalThis.fetch, oldCompression = globalThis.CompressionStream;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw Error("must not send"); };
  globalThis.CompressionStream = undefined;
  const workspace = { text: "x".repeat(4500000) };
  try { await assert.rejects(ssmtRequest("save", { workspace, revision: "original" }), /private draft|compression/i); assert.equal(calls, 0); assert.equal(workspace.text.length, 4500000); }
  finally { globalThis.fetch = oldFetch; globalThis.CompressionStream = oldCompression; }
});

test("compressed save handler retains identity, revision, validation and atomic audit boundaries", async () => {
  const previous = { ...process.env }, oldFetch = globalThis.fetch;
  Object.assign(process.env, { SSMT_ACCOUNTS_ENABLED: "true", SSMT_APP_ORIGIN: "https://app.test", SUPABASE_URL: "https://isolated.test", SUPABASE_SERVICE_ROLE_KEY: "fixture" });
  const workspace = { menus: [{ id: "m", name: "Menu", phase: "Culinary draft", items: [{ id: "i", mrn: "000277", description: "Old" }] }], modifierGroups: [] };
  const draft = structuredClone(workspace); draft.menus[0].items[0].description = "New café";
  const compressed = value => ({ workspaceEncoding: "gzip-base64-json-v1", compressedWorkspace: gzipSync(JSON.stringify(value)).toString("base64") });
  const commits = []; let reads = 0;
  globalThis.fetch = async (url, options = {}) => {
    let data;
    if (String(url).endsWith("/auth/v1/user")) data = { id: "one" };
    else if (String(url).includes("ssmt_members?")) data = [{ user_id: "one", active: true, is_admin: true, work_role: "Chef" }];
    else if (String(url).includes("app_records?")) { reads++; data = [{ record_payload: workspace }]; }
    else if (String(url).includes("rpc/ssmt_commit_workspace")) { commits.push(JSON.parse(options.body)); data = null; }
    else throw Error("Unexpected isolated request");
    return { ok: true, status: 200, json: async () => data };
  };
  const call = async body => {
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await handler({ method: "POST", headers: { origin: "https://app.test", cookie: "__Host-ssmt=fixture-token" }, body: { action: "save", revision: revision(workspace), ...body } }, res);
    return res;
  };
  try {
    const loaded = { setHeader() {}, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
    await handler({ method: "GET", headers: { cookie: "__Host-ssmt=fixture-token" }, query: { action: "workspace", encoding: "gzip-base64-json-v1" } }, loaded);
    assert.equal(loaded.code, 200);
    assert.deepEqual((await decodeWorkspaceResponse(loaded.body)).workspace, workspace);
    reads = 0;
    assert.equal((await call({ ...compressed(draft), expectedIdentity: { id: "other" } })).code, 403);
    assert.equal(reads, 0);
    assert.equal((await call({ ...compressed(draft), revision: "stale" })).code, 409);
    assert.equal(commits.length, 0);
    const malformed = structuredClone(draft); malformed.menus[0].items[0].mrn = 277;
    assert.equal((await call(compressed(malformed))).code, 400);
    assert.equal(commits.length, 0);
    const result = await call(compressed(draft));
    assert.equal(result.code, 200); assert.equal(commits.length, 1);
    assert.deepEqual(commits[0].p_expected, workspace);
    assert.equal(commits[0].p_actor, "one");
    assert.ok(commits[0].p_events.length > 0);
    assert.deepEqual(unpack(commits[0].p_next).menus, draft.menus);
    assert.equal(result.body.revision, revision(commits[0].p_next));
  } finally { globalThis.fetch = oldFetch; for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]; Object.assign(process.env, previous); }
});
