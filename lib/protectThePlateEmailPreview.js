import { randomUUID } from "node:crypto";
import { buildBackboneRows } from "../src/integrations/storage/backboneRecords.js";
import { failure, service } from "./ssmtServer.js";
import { CHICKEN_SANDWICH_CHALLENGE, challengeDocumentTypes } from "../src/features/protect-the-plate/protectThePlateChallenge.js";
import { validateProtectThePlateFile } from "../src/features/protect-the-plate/protectThePlateValidation.js";
import { PROTECT_THE_PLATE_EMAIL_TOTAL_BYTES } from "../config/protectThePlate.js";

const PROTECT_THE_PLATE_TEST_RECIPIENT = "Alexander.Neuse@compass-usa.com";

export function canRunProtectThePlateEmailPreview(actor) {
  return String(actor?.email || "").trim().toLowerCase() === PROTECT_THE_PLATE_TEST_RECIPIENT.toLowerCase();
}

export function previewEmailReady(env = process.env) {
  return env.PTP_EMAIL_PREVIEW_ENABLED === "true"
    && Boolean(env.PTP_RESEND_API_KEY && /^[^\s<>,\r\n@]+@[^\s<>,\r\n@]+\.[^\s<>,\r\n@]+$/.test(env.PTP_EMAIL_FROM || ""));
}

export function previewScores(speed, accuracy) {
  if (![speed, accuracy].every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100)) {
    throw failure("Enter Speed and Accuracy as numbers from 0 to 100.", 400);
  }
  return { speed_score: speed, accuracy_score: accuracy, overall_score: (speed + accuracy) / 2 };
}

export function previewAttachments(files) {
  const definitions = challengeDocumentTypes();
  if (!Array.isArray(files) || files.length > definitions.size) throw failure("Choose valid evidence slots.", 400);
  const slots = new Set();
  let total = 0;
  const attachments = files.map(({ slot, name, type, base64 } = {}) => {
    if (!definitions.has(slot) || slots.has(slot)) throw failure("Choose each evidence slot only once.", 400);
    slots.add(slot);
    if (typeof name !== "string" || !name || name.length > 180 || /[\x00-\x1f\x7f/\\]/.test(name)
        || typeof base64 !== "string" || base64.length > Math.ceil(PROTECT_THE_PLATE_EMAIL_TOTAL_BYTES / 3) * 4
        || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
      throw failure("An attachment could not be read. Reselect the file and try again.", 400);
    }
    const bytes = Buffer.from(base64, "base64");
    if (bytes.toString("base64") !== base64) throw failure("An attachment is incomplete.", 400);
    const validation = validateProtectThePlateFile({ name, size: bytes.length, type });
    if (!validation.ok) throw failure(validation.message, 400);
    total += bytes.length;
    if (total > PROTECT_THE_PLATE_EMAIL_TOTAL_BYTES) throw failure("Keep all attachments under 3 MiB combined for this preview.", 413);
    return { filename: name, content: base64 };
  });
  if (CHICKEN_SANDWICH_CHALLENGE.requiredDocuments.some(({ type }) => !slots.has(type))) throw failure("Fill all required evidence slots.", 400);
  return attachments;
}

export async function sendProtectThePlatePreviewEmail({ kind, id, text, attachments }, { env = process.env, fetcher = fetch } = {}) {
  if (!previewEmailReady(env)) throw failure("The Protect the Plate preview email sender is not configured.", 503);
  if (!["review", "results"].includes(kind)) throw failure("Unknown preview email.", 400);
  let response;
  try {
    response = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.PTP_RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": "ptp-email-preview/" + kind + "/" + id },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        from: env.PTP_EMAIL_FROM,
        to: [PROTECT_THE_PLATE_TEST_RECIPIENT],
        subject: kind === "review" ? "[Protect the Plate preview] Review and score this challenge" : "[Protect the Plate preview] Your challenge results",
        text,
        ...(kind === "review" ? { attachments } : {}),
      }),
    });
  } catch {
    throw failure("The mail service did not confirm the send. Retry the same submission.", 503);
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.id !== "string" || !result.id) throw failure("The mail service did not accept the preview email.", 503);
  return result.id;
}

const recordId = (actor) => "protectPlate|email-preview|" + actor.user_id + "|" + CHICKEN_SANDWICH_CHALLENGE.version;
const recordPath = (actor) => "app_records?record_id=eq." + encodeURIComponent(recordId(actor));
const own = (actor) => {
  if (!canRunProtectThePlateEmailPreview(actor)) throw failure("Not found.", 404);
};

function publicState(row) {
  // Keep only preview metadata on later writes, including revision and retry state.
  const { revision, reviewReceipt, resultsReceipt, graded_at } = row;
  return { ...publicEmailPreviewAttempt(row), revision, reviewReceipt, resultsReceipt, graded_at };
}

export function publicEmailPreviewAttempt(row) {
  if (!row) return null;
  const { id, started_at, submitted_at, elapsed_seconds, grading_status, speed_score, accuracy_score, overall_score, reviewAccepted, resultsAccepted } = row;
  return { id, started_at, submitted_at, elapsed_seconds, grading_status, speed_score, accuracy_score, overall_score, reviewAccepted, resultsAccepted };
}

export function createProtectThePlateEmailPreview({ db = service, mail = sendProtectThePlatePreviewEmail, ready = previewEmailReady, now = () => new Date() } = {}) {
  async function read(actor) {
    own(actor);
    const [row] = await db(recordPath(actor) + "&select=record_payload&limit=1");
    const payload = row?.record_payload;
    return payload ? publicState(payload) : null;
  }
  async function start(actor) {
    own(actor);
    const existing = await read(actor);
    if (existing) return existing;
    const row = { id: randomUUID(), revision: randomUUID(), started_at: now().toISOString(), grading_status: "draft" };
    await db("app_records?on_conflict=record_id", {
      method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(buildBackboneRows([{ ...row, "Record ID": recordId(actor), "Record Type": "Protect The Plate Email Preview", "Visible In Dashboard": false, "Is Test Record": true }], { tool: "rotation" })),
    });
    return read(actor);
  }
  async function change(actor, row, patch) {
    const next = { ...row, ...patch, revision: randomUUID() };
    const rows = await db(recordPath(actor) + "&record_payload->>revision=eq." + encodeURIComponent(row.revision), {
      method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ record_payload: next }),
    });
    if (!rows?.length) throw failure("This preview just changed. Reload and try again.", 409);
    return next;
  }
  async function submit(actor, body) {
    own(actor);
    if (!ready()) throw failure("The Protect the Plate preview email sender is not configured.", 503);
    let row = await read(actor);
    if (!row || row.id !== body.submissionId) throw failure("Submission not found.", 404);
    if (row.reviewAccepted) return row;
    const attachments = previewAttachments(body.files);
    if (!row.submitted_at) {
      const date = now();
      row = await change(actor, row, { submitted_at: date.toISOString(), grading_status: "sending",
        elapsed_seconds: Math.max(0, Math.round((date.getTime() - Date.parse(row.started_at)) / 1000)) });
    } else if (+now() - Date.parse(row.submitted_at) >= 23 * 3600 * 1000) {
      throw failure("The safe email retry window has passed. Check your inbox before retrying.", 409);
    }
    const elapsed = Math.floor(row.elapsed_seconds / 60) + " min " + (row.elapsed_seconds % 60) + " sec";
    const id = await mail({ kind: "review", id: row.id, attachments,
      text: "Review the attached original forms. Time from opening the challenge to first submission: " + elapsed
        + ".\nEnter Speed and Accuracy as percentages (0–100).\nOpen https://project-d8v25.vercel.app/ and go to Draft Apps → Protect the Plate → Enter preview scores. Sign in with your registered account." });
    return change(actor, row, { grading_status: "in_review", reviewAccepted: true, reviewReceipt: id });
  }
  async function grade(actor, body) {
    own(actor);
    if (!ready()) throw failure("The Protect the Plate preview email sender is not configured.", 503);
    let row = await read(actor);
    if (!row || row.id !== body.submissionId || !row.reviewAccepted) throw failure("Submission not ready for grading.", 409);
    if (row.resultsAccepted) return row;
    if (row.grading_status !== "graded") row = await change(actor, row, { ...previewScores(body.speed, body.accuracy), grading_status: "graded", graded_at: now().toISOString() });
    else if (+now() - Date.parse(row.graded_at) >= 23 * 3600 * 1000) throw failure("The safe email retry window has passed. Check your inbox before retrying.", 409);
    const id = await mail({ kind: "results", id: row.id,
      text: "Speed: " + row.speed_score + "%\nAccuracy: " + row.accuracy_score + "%\nOverall (average): " + row.overall_score + "%" });
    return change(actor, row, { resultsAccepted: true, resultsReceipt: id });
  }
  return { read, start, submit, grade };
}

export const protectThePlateEmailPreview = createProtectThePlateEmailPreview();
