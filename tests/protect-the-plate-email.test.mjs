import test from "node:test";
import assert from "node:assert/strict";
import { CHICKEN_SANDWICH_CHALLENGE } from "../src/features/protect-the-plate/protectThePlateChallenge.js";
import { createProtectThePlateEmailPreview, previewAttachments, previewScores } from "../lib/protectThePlateEmailPreview.js";
import { createProtectThePlateSmartsheet } from "../lib/protectThePlateSmartsheet.js";
import legacyUpload from "../api/protect-the-plate-upload.js";
import previewHandler from "../api/protect-the-plate.js";
import sharedRecords from "../api/storage/records.js";

const actor = { user_id: "alex", email: "alexander.neuse@compass-usa.com", active: true };
const files = CHICKEN_SANDWICH_CHALLENGE.requiredDocuments.map(({ type }, index) => ({
  slot: type, name: "sample-" + index + ".pdf", type: "application/pdf",
  base64: Buffer.from([37, 80, 68, 70, 0, 255, index]).toString("base64"),
}));

test("attachments are byte-for-byte identical; rejects missing, duplicate, invalid and oversized files", () => {
  assert.deepEqual(previewAttachments(files), files.map((f) => ({ filename: f.name, content: f.base64 })));
  assert.throws(() => previewAttachments(files.slice(1)));
  assert.throws(() => previewAttachments([...files, files[0]]));
  assert.throws(() => previewAttachments([{ ...files[0], name: "../sample.pdf" }, ...files.slice(1)]));
  const content = Buffer.alloc(1024 * 1024).toString("base64");
  assert.throws(() => previewAttachments(files.map(f => ({ ...f, base64: content }))), { statusCode: 413 });
  assert.deepEqual(previewScores(0, 100), { speed_score: 0, accuracy_score: 100, overall_score: 50 });
  assert.equal(previewScores(80, 91).overall_score, 85.5);
  assert.throws(() => previewScores(101, 100));
  assert.throws(() => previewScores(null, 100));
});

test("Smartsheet stores original bytes then sends exclusively to Alex without CC", async () => {
  const calls = [];
  const base = "https://api.smartsheet.com/2.0";
  const fake = async (url, options) => {
    const { method, body } = options;
    calls.push({ url, method, body, headers: options.headers });
    const result = url === base + "/workspaces" ? { id: 12 }
      : url === base + "/workspaces/12/sheets" ? { id: 34, columns: ["Review ID", "Elapsed time", "Speed %", "Accuracy %", "Overall %"].map((title, i) => ({ title, id: 50 + i })) }
      : url === base + "/sheets/34/rows" && method === "POST" ? [{ id: 67 }] : {};
    return new Response(JSON.stringify({ resultCode: 0, result }));
  };
  const api = createProtectThePlateSmartsheet({ env: { SMARTSHEET_ACCESS_TOKEN: "mock" }, fetcher: fake });
  const setup = await api.createSheet(await api.workspace());
  const rowId = await api.createRow(setup, "test-id", "5 min 12 sec");
  const attachment = previewAttachments(files)[0];
  await api.upload(setup, rowId, attachment);
  assert.deepEqual(calls.at(-1).body, Buffer.from(attachment.content, "base64"));
  assert.equal(calls.at(-1).url, base + "/sheets/34/rows/67/attachments");
  await api.send({ kind: "review", setup, rowId, text: "review", to: "other@example.test" });
  await api.send({ kind: "results", setup, rowId, text: "results", scores: previewScores(80, 91) });
  const emails = calls.filter(c => c.url.endsWith("/emails")).map(c => JSON.parse(c.body));
  assert.equal(emails.length, 2);
  assert.deepEqual(emails.map(e => e.includeAttachments), [true, false]);
  assert.ok(emails.every(e => e.ccMe === false && e.sendTo.length === 1 && e.sendTo[0].email === "Alexander.Neuse@compass-usa.com"));
  assert.ok(calls.every(c => c.url.startsWith(base)));
});

test("private preview persists metadata only, deduplicates review, and retries results without changing grades", async () => {
  let stored;
  let clock = new Date("2026-12-16T14:00:00Z");
  const writes = [], mail = [], uploaded = [];
  const preview = createProtectThePlateEmailPreview({
    ready: () => true, now: () => clock,
    db: async (_path, options) => {
      if (!options) return stored ? [{ record_payload: stored }] : [];
      writes.push(options.body);
      const payload = JSON.parse(options.body);
      stored = Array.isArray(payload) ? payload[0].record_payload : payload.record_payload;
      return [{ record_payload: stored }];
    },
    smartsheet: {
      ready: () => true, workspace: async () => 12, createSheet: async () => ({ sheet: 34 }), createRow: async () => 67,
      upload: async (_setup, _row, file) => uploaded.push(file),
      send: async (message) => {
        mail.push(message);
        if (message.kind === "results" && mail.filter(x => x.kind === "results").length === 1) throw Object.assign(new Error("simulated rejection"), { mayHaveSent: false });
      },
    },
  });
  await assert.rejects(preview.start({ ...actor, email: "other@example.test" }), { statusCode: 404 });
  assert.equal(await preview.read(actor), null);
  await assert.rejects(preview.start(actor, { playerName: "Chef Sample", unitName: "   " }), { statusCode: 400 });
  await assert.rejects(preview.start(actor, { playerName: "Chef\nSample", unitName: "Test Kitchen" }), { statusCode: 400 });
  assert.equal(writes.length, 0);
  const attempt = await preview.start(actor, { playerName: " Chef Sample ", unitName: "Test Kitchen" });
  assert.equal(attempt.started_at, clock.toISOString());
  assert.equal(attempt.playerName, "Chef Sample");
  assert.equal(attempt.unitName, "Test Kitchen");
  clock = new Date("2026-12-16T14:03:00Z");
  const resumed = await preview.start(actor, { playerName: "Different Name", unitName: "Other Unit" });
  assert.deepEqual(resumed, attempt);
  clock = new Date("2026-12-16T14:05:12Z");
  const sent = await preview.submit(actor, { submissionId: attempt.id, files });
  assert.equal(sent.elapsed_seconds, 312);
  assert.match(mail[0].text, /Participant: Chef Sample\nUnit: Test Kitchen/);
  assert.match(mail[0].text, /5 min 12 sec/);
  assert.match(mail[0].text, /\?tool=protectThePlate/);
  assert.deepEqual(uploaded, previewAttachments(files));
  await preview.submit(actor, { submissionId: attempt.id, files });
  assert.equal(mail.length, 1);
  await assert.rejects(preview.grade(actor, { submissionId: attempt.id, speed: 80, accuracy: 91 }), /simulated rejection/);
  assert.equal((await preview.read(actor)).overall_score, 85.5);
  const graded = await preview.grade(actor, { submissionId: attempt.id, speed: 100, accuracy: 100 });
  assert.equal(graded.overall_score, 85.5);
  assert.equal(graded.resultsAccepted, true);
  assert.equal(mail.at(-1).attachments, undefined);
  assert.match(mail.at(-1).text, /85\.5%/);
  assert.ok(writes.every((json) => !/sample-|base64|filename|attachments|storage_path/.test(json)));
});

function fakeResponse() {
  return { statusCode: 0, setHeader() {}, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; } };
}

test("legacy upload is disabled and shared record writes cannot target private preview rows", async () => {
  const res = fakeResponse();
  await legacyUpload({}, res);
  assert.equal(res.statusCode, 410);
  const shared = fakeResponse();
  await sharedRecords({ method: "POST", body: { action: "upsertRecords", records: [{ "Record ID": "  protectPlate|email-preview|alex|1" }] } }, shared);
  assert.equal(shared.statusCode, 403);
});

test("legacy open-only drafts require explicit start; submitted attempts keep their original clock", async () => {
  let row = { id: "old-attempt", revision: "old-rev", started_at: "2026-12-16T14:00:00.000Z", grading_status: "draft" };
  const preview = createProtectThePlateEmailPreview({
    ready: () => true,
    now: () => new Date("2026-12-16T15:00:00Z"),
    db: async (path, options) => {
      if (options) {
        assert.equal(options.method, "PATCH");
        assert.ok(path.endsWith(encodeURIComponent(row.revision)));
        row = JSON.parse(options.body).record_payload;
      }
      return [{ record_payload: row }];
    },
  });
  await assert.rejects(preview.submit(actor, { submissionId: row.id, files }), { statusCode: 409 });
  assert.equal((await preview.read(actor)).started_at, "2026-12-16T14:00:00.000Z");
  const updated = await preview.start(actor, { playerName: "Sample", unitName: "Test Kitchen" });
  assert.equal(updated.id, "old-attempt");
  assert.equal(updated.started_at, "2026-12-16T15:00:00.000Z");
  row = { id: "submitted-legacy", revision: "submitted-rev", started_at: "2026-12-16T14:00:00.000Z", submitted_at: "2026-12-16T14:05:00.000Z", elapsed_seconds: 300, reviewAccepted: true };
  assert.equal((await preview.start(actor, { playerName: "Sample", unitName: "Test Kitchen" })).elapsed_seconds, 300);
  assert.equal(row.revision, "submitted-rev");
});

test("both verified Alex sign-in aliases enable preview, without trusting display names or form inputs", async () => {
  const fetchBefore = globalThis.fetch;
  const env = { SUPABASE_URL: "https://membership.example.test", SUPABASE_SERVICE_ROLE_KEY: "test-service", SMARTSHEET_ACCESS_TOKEN: "test-token", SSMT_APP_ORIGIN: "https://app.example.test" };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  const cookie = "__Host-ssmt=verified-test-session";
  let member, writes = 0;
  const pending = { id: "own-submission", playerName: "Sample Champion Entry", unitName: "SEA112", reviewAccepted: true, grading_status: "in_review", started_at: "2026-12-16T17:10:00.000Z", submitted_at: "2026-12-16T17:12:00.000Z", elapsed_seconds: 120, sheetRow: 53001 };
  globalThis.fetch = async (url, options = {}) => {
    assert.ok(url.startsWith(env.SUPABASE_URL), "no actual Smartsheet call");
    if (url.includes("/auth/v1/user")) return Response.json({ id: "member" });
    if (url.includes("/rest/v1/ssmt_members")) return Response.json([member]);
    assert.ok(url.includes("/rest/v1/app_records"));
    assert.match(decodeURIComponent(url), /record_id=like\.protectPlate\|email-preview\|member\|1\*/);
    if (options.method) writes++;
    return Response.json([{ record_payload: pending }]);
  };
  try {
    for (const [email, display_name, active, status, ready] of [
      ["Alex.Neuse@compass-usa.com", "Alexander Neuse", true, 200, true],
      ["Alexander.Neuse@compass-usa.com", "Alex Neuse", true, 200, true],
      ["alex.neuse@other.example.test", "Alex Neuse", true, 200, false],
      ["reviewer@example.test", "Tyler", true, 200, false],
      ["alex.neuse@compass-usa.com", "Alex Neuse", false, 404, false],
    ]) {
      member = { user_id: "member", email, display_name, active };
      const bootstrap = fakeResponse();
      await previewHandler({ method: "GET", headers: { cookie }, query: { action: "bootstrap", mode: "champion" } }, bootstrap);
      assert.equal(bootstrap.statusCode, status);
      if (status === 200) {
        assert.equal(bootstrap.body.ready, ready);
        assert.equal(bootstrap.body.champion?.pending.length || 0, ready ? 1 : 0);
        assert.equal(bootstrap.body.champion?.pending[0]?.unitName, ready ? "SEA112" : undefined);
        assert.equal(bootstrap.body.champion?.pending[0]?.sheetRow, undefined);
        if (!ready) assert.doesNotMatch(JSON.stringify(bootstrap.body), /Sample Champion Entry|SEA112/);
      }
      const mutation = fakeResponse();
      await previewHandler({ method: "POST", headers: { cookie, origin: env.SSMT_APP_ORIGIN },
        body: { action: "start", playerName: "Alex", unitName: "", email: "alex.neuse@compass-usa.com" } }, mutation);
      assert.equal(mutation.statusCode, ready ? 400 : 404);
    }
    assert.equal(writes, 0);
    member = { user_id: "member", email: "alex.neuse@compass-usa.com", display_name: "Alex Neuse", active: true };
    pending.grading_status = "graded";
    Object.assign(pending, previewScores(80, 91));
    const scored = fakeResponse();
    await previewHandler({ method: "GET", headers: { cookie }, query: { action: "bootstrap", mode: "champion" } }, scored);
    assert.deepEqual(scored.body.champion.pending, []);
    assert.equal(scored.body.champion.resultsPending.length, 1);
    assert.equal(scored.body.leaderboard.entries[0].overallScore, 85.5);
    assert.equal(scored.body.leaderboard.entries[0].callsign, "Sample Champion Entry");
    const player = fakeResponse();
    await previewHandler({ method: "GET", headers: { cookie }, query: { action: "bootstrap" } }, player);
    assert.equal(player.body.champion, null);
    const grade = fakeResponse();
    await previewHandler({ method: "POST", headers: { cookie, origin: env.SSMT_APP_ORIGIN }, body: { action: "grade" } }, grade);
    assert.equal(grade.statusCode, 404);
  } finally {
    globalThis.fetch = fetchBefore;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});

test("reset deletes only exact Alex test 1 and its own isolated row; can start fresh", async () => {
  let row = { id: "older-submission", revision: "old-rev", playerName: "Alex TEST 1", unitName: "SEA112", submitted_at: "2026-12-16T17:12:00.000Z", reviewAccepted: true, grading_status: "in_review", setup: { sheet: 34000 }, sheetRow: 53001 };
  const effects = [];
  let providerAttempts = 0;
  const preview = createProtectThePlateEmailPreview({ ready: () => true, db: async (url, options) => {
    if (!options) return row ? [{ record_payload: row }] : [];
    if (options.method === "PATCH") row = JSON.parse(options.body).record_payload;
    if (options.method === "POST") row = JSON.parse(options.body)[0].record_payload;
    if (options.method === "DELETE") {
      assert.match(url, /record_id=eq\.protectPlate%7Cemail-preview%7Calex%7C1/);
      assert.ok(url.endsWith(encodeURIComponent(row.revision)));
      const removed = row;
      row = null;
      effects.push("platform");
      return [{ record_payload: removed }];
    }
    return [{ record_payload: row }];
  }, smartsheet: { deletePreviewRow: async (setup, id) => {
    assert.deepEqual([setup.sheet, id], [34000, 53001]);
    if (++providerAttempts === 1) throw new Error("temporary delivery failure");
    effects.push("provider");
  } } });
  await assert.rejects(preview.resetAlexTestOne(actor, { submissionId: "bad-id" }), { statusCode: 404 });
  await assert.rejects(preview.resetAlexTestOne({ ...actor, email: "reviewer@example.test" }, { submissionId: row.id }), { statusCode: 404 });
  await assert.rejects(preview.resetAlexTestOne(actor, { submissionId: row.id }), /temporary delivery failure/);
  assert.deepEqual(effects, []);
  assert.equal(row.resetPending, true);
  await assert.rejects(preview.grade(actor, { submissionId: row.id, speed: 80, accuracy: 90 }), { statusCode: 409 });
  await preview.resetAlexTestOne(actor, { submissionId: row.id });
  assert.deepEqual(effects, ["provider", "platform"]);
  const fresh = await preview.start(actor, { playerName: "Alex test 2", unitName: "SEA112" });
  assert.equal(fresh.playerName, "Alex test 2");
  assert.equal(fresh.submitted_at, undefined);
  await assert.rejects(preview.resetAlexTestOne(actor, { submissionId: fresh.id }), { statusCode: 404 });
  assert.deepEqual(effects, ["provider", "platform"]);
});

test("starting a second practice does not replace the first submission or its score", async () => {
  const base = "protectPlate|email-preview|alex|1";
  const rows = new Map();
  const mail = [];
  const db = async (path, options) => {
    if (!options) return [...rows].map(([record_id, record_payload]) => ({ record_id, record_payload }));
    if (options.method === "POST") {
      const record = JSON.parse(options.body)[0];
      if (!rows.has(record.record_id)) rows.set(record.record_id, record.record_payload);
      return [];
    }
    const key = decodeURIComponent(path.split("record_id=eq.")[1].split("&")[0]);
    assert.ok(rows.has(key));
    assert.ok(path.endsWith(encodeURIComponent(rows.get(key).revision)));
    const payload = JSON.parse(options.body).record_payload;
    rows.set(key, payload);
    return [{ record_payload: payload }];
  };
  const sender = {
    workspace: async () => 12, createSheet: async () => ({ sheet: 34 }), createRow: async () => 67,
    upload: async () => {}, send: async message => mail.push(message.kind),
  };
  const preview = createProtectThePlateEmailPreview({ db, ready: () => true, smartsheet: sender });
  const one = await preview.start(actor, { playerName: "First test", unitName: "SEA112" });
  await preview.submit(actor, { submissionId: one.id, files });
  const next = { playerName: "Second test", unitName: "SEA112", previousSubmissionId: one.id };
  const two = await preview.start(actor, next);
  assert.notEqual(two.id, one.id);
  assert.equal((await preview.start(actor, next)).id, two.id);
  assert.equal(rows.size, 2);
  assert.ok(rows.has(base + "|" + one.id));
  await preview.grade(actor, { submissionId: one.id, speed: 80, accuracy: 90 });
  assert.equal((await preview.read(actor, one.id)).overall_score, 85);
  assert.equal((await preview.read(actor)).id, two.id);
  await preview.submit(actor, { submissionId: two.id, files });
  assert.deepEqual(mail, ["review", "results", "review"]);
});
