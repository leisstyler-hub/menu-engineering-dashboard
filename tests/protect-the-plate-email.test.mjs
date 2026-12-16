import test from "node:test";
import assert from "node:assert/strict";
import { CHICKEN_SANDWICH_CHALLENGE } from "../src/features/protect-the-plate/protectThePlateChallenge.js";
import { createProtectThePlateEmailPreview, previewAttachments, previewScores, sendProtectThePlatePreviewEmail } from "../lib/protectThePlateEmailPreview.js";
import legacyUpload from "../api/protect-the-plate-upload.js";
import sharedRecords from "../api/storage/records.js";

const actor = { user_id: "alex", email: "alexander.neuse@compass-usa.com" };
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

test("mail adapter pins both recipients and does not attach files to results", async () => {
  const requests = [];
  const fetcher = async (url, opt) => { requests.push([url, opt]); return new Response(JSON.stringify({ id: "mock-id" })); };
  const env = { PTP_EMAIL_PREVIEW_ENABLED: "true", PTP_RESEND_API_KEY: "mock", PTP_EMAIL_FROM: "sender@example.test" };
  for (const kind of ["review", "results"]) await sendProtectThePlatePreviewEmail({ kind, id: "id", text: "mock", attachments: previewAttachments(files), to: "wrong@example.test" }, { env, fetcher });
  assert.deepEqual(requests.map(([, opt]) => JSON.parse(opt.body).to), [["Alexander.Neuse@compass-usa.com"], ["Alexander.Neuse@compass-usa.com"]]);
  assert.notEqual(requests[0][1].headers["Idempotency-Key"], requests[1][1].headers["Idempotency-Key"]);
  assert.deepEqual(JSON.parse(requests[0][1].body).attachments, previewAttachments(files));
  assert.equal(JSON.parse(requests[1][1].body).attachments, undefined);
  await assert.rejects(sendProtectThePlatePreviewEmail({ kind: "review" }, { env: {}, fetcher }), { statusCode: 503 });
  assert.equal(requests.length, 2);
});

test("private preview persists metadata only, deduplicates review, and retries results without changing grades", async () => {
  let stored;
  let clock = new Date("2026-12-16T14:00:00Z");
  const writes = [], mail = [];
  const preview = createProtectThePlateEmailPreview({
    ready: () => true, now: () => clock,
    db: async (_path, options) => {
      if (!options) return stored ? [{ record_payload: stored }] : [];
      writes.push(options.body);
      const payload = JSON.parse(options.body);
      stored = Array.isArray(payload) ? payload[0].record_payload : payload.record_payload;
      return [{ record_payload: stored }];
    },
    mail: async (message) => {
      mail.push(message);
      if (message.kind === "results" && mail.filter(x => x.kind === "results").length === 1) throw new Error("simulated timeout");
      return "mock-acceptance";
    },
  });
  await assert.rejects(preview.start({ ...actor, email: "other@example.test" }), { statusCode: 404 });
  const attempt = await preview.start(actor);
  clock = new Date("2026-12-16T14:05:12Z");
  const sent = await preview.submit(actor, { submissionId: attempt.id, files });
  assert.equal(sent.elapsed_seconds, 312);
  assert.match(mail[0].text, /5 min 12 sec/);
  assert.deepEqual(mail[0].attachments, previewAttachments(files));
  await preview.submit(actor, { submissionId: attempt.id, files });
  assert.equal(mail.length, 1);
  await assert.rejects(preview.grade(actor, { submissionId: attempt.id, speed: 80, accuracy: 91 }), /simulated timeout/);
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
