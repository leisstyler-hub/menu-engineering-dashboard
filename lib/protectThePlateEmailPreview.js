import { createHash, randomUUID } from "node:crypto";
import { buildBackboneRows } from "../src/integrations/storage/backboneRecords.js";
import { failure, service } from "./ssmtServer.js";
import { createProtectThePlateSmartsheet } from "./protectThePlateSmartsheet.js";
import { CHICKEN_SANDWICH_CHALLENGE, challengeDocumentTypes } from "../src/features/protect-the-plate/protectThePlateChallenge.js";
import { validateProtectThePlateFile } from "../src/features/protect-the-plate/protectThePlateValidation.js";
import { PROTECT_THE_PLATE_EMAIL_TOTAL_BYTES, isProtectThePlatePreviewTester } from "../config/protectThePlate.js";

export const canRunProtectThePlateEmailPreview = isProtectThePlatePreviewTester;

export const previewEmailReady = (env = process.env) => createProtectThePlateSmartsheet({ env }).ready();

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

const recordId = (actor) => "protectPlate|email-preview|" + actor.user_id + "|" + CHICKEN_SANDWICH_CHALLENGE.version;
const recordPath = (actor) => "app_records?record_id=eq." + encodeURIComponent(recordId(actor));
const own = (actor) => {
  if (!canRunProtectThePlateEmailPreview(actor)) throw failure("Not found.", 404);
};

function playerDetails(body) {
  const playerName = typeof body?.playerName === "string" ? body.playerName.trim() : "";
  const unitName = typeof body?.unitName === "string" ? body.unitName.trim() : "";
  if (![playerName, unitName].every((value) => value && value.length <= 80 && !/[\x00-\x1f\x7f]/.test(value))) {
    throw failure("Enter a name and unit name (1-80 characters each).", 400);
  }
  return { playerName, unitName };
}

function publicState(row) {
  // Keep only preview metadata on later writes, including revision and retry state.
  const { revision, graded_at, workspaceId, setup, sheetRow, attachmentCount, attachmentDigest, deliveryLock, resetPending } = row;
  return { ...publicEmailPreviewAttempt(row), revision, graded_at, workspaceId, setup, sheetRow, attachmentCount, attachmentDigest, deliveryLock, resetPending };
}

export function publicEmailPreviewAttempt(row) {
  if (!row) return null;
  const { id, playerName, unitName, started_at, submitted_at, elapsed_seconds, grading_status, speed_score, accuracy_score, overall_score, reviewAccepted, resultsAccepted } = row;
  return { id, playerName, unitName, started_at, submitted_at, elapsed_seconds, grading_status, speed_score, accuracy_score, overall_score, reviewAccepted, resultsAccepted };
}

export function createProtectThePlateEmailPreview({ db = service, smartsheet = createProtectThePlateSmartsheet(), ready = smartsheet.ready, now = () => new Date() } = {}) {
  async function read(actor) {
    own(actor);
    const [row] = await db(recordPath(actor) + "&select=record_payload&limit=1");
    const payload = row?.record_payload;
    return payload ? publicState(payload) : null;
  }
  async function start(actor, body) {
    own(actor);
    const player = playerDetails(body);
    const existing = await read(actor);
    if (existing?.playerName || existing?.submitted_at) return existing;
    const start = { ...player, started_at: now().toISOString() };
    // Older previews could create an idle draft on open. Start it here,
    // but never reset the clock on an active or submitted attempt.
    if (existing) return change(actor, existing, start);
    const row = { ...start, id: randomUUID(), revision: randomUUID(), grading_status: "draft" };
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
  async function lockedDelivery(actor, initial, work) {
    if (initial.deliveryLock) throw failure("A previous Smartsheet request may still be in progress. Check the preview sheet and inbox before retrying.", 409);
    let current = await change(actor, initial, { deliveryLock: true });
    const checkpoint = async (patch) => { current = await change(actor, current, patch); return current; };
    let completed = false;
    try {
      const result = await work(current, checkpoint);
      completed = true;
      return await checkpoint({ ...result, deliveryLock: false });
    } catch (error) {
      // Smartsheet has no email idempotency key. Do not auto-resend an uncertain call.
      if (!completed && error.mayHaveSent === false) await checkpoint({ deliveryLock: false });
      throw error;
    }
  }
  async function submit(actor, body) {
    own(actor);
    if (!ready()) throw failure("The existing Smartsheet connection is unavailable.", 503);
    let row = await read(actor);
    if (!row || row.id !== body.submissionId) throw failure("Submission not found.", 404);
    if (row.resetPending) throw failure("This test reset is in progress.", 409);
    if (row.reviewAccepted) return row;
    if (!row.submitted_at && (!row.playerName || !row.unitName)) throw failure("Enter your name and unit, then select Start Challenge.", 409);
    const attachments = previewAttachments(body.files);
    const digest = createHash("sha256").update(JSON.stringify(attachments)).digest("hex");
    if (row.attachmentDigest && row.attachmentDigest !== digest) throw failure("Reselect the same forms in the same slots to finish the interrupted submission.", 409);
    return lockedDelivery(actor, row, async (current, checkpoint) => {
      if (!current.submitted_at) {
        const date = now();
        current = await checkpoint({ submitted_at: date.toISOString(), grading_status: "sending", attachmentDigest: digest,
          elapsed_seconds: Math.max(0, Math.round((date.getTime() - Date.parse(current.started_at)) / 1000)) });
      }
      const elapsed = Math.floor(current.elapsed_seconds / 60) + " min " + (current.elapsed_seconds % 60) + " sec";
      if (!current.workspaceId) current = await checkpoint({ workspaceId: await smartsheet.workspace() });
      if (!current.setup) current = await checkpoint({ setup: await smartsheet.createSheet(current.workspaceId) });
      if (!current.sheetRow) current = await checkpoint({ sheetRow: await smartsheet.createRow(current.setup, current.id, elapsed) });
      for (let index = current.attachmentCount || 0; index < attachments.length; index += 1) {
        await smartsheet.upload(current.setup, current.sheetRow, attachments[index]);
        current = await checkpoint({ attachmentCount: index + 1 });
      }
      await smartsheet.send({ kind: "review", setup: current.setup, rowId: current.sheetRow,
        text: (current.playerName ? "Participant: " + current.playerName + "\nUnit: " + current.unitName + "\n" : "")
          + "Review the original forms included by Smartsheet. Elapsed challenge time: " + elapsed
          + ".\nSign in to Protect the Plate to open the Champion Queue and enter Speed and Accuracy (0-100%).\nhttps://project-d8v25.vercel.app/?tool=protectThePlate&mode=champion" });
      return { grading_status: "in_review", reviewAccepted: true };
    });
  }
  async function grade(actor, body) {
    own(actor);
    if (!ready()) throw failure("The existing Smartsheet connection is unavailable.", 503);
    let row = await read(actor);
    if (!row || row.id !== body.submissionId || !row.reviewAccepted) throw failure("Submission not ready for grading.", 409);
    if (row.resetPending) throw failure("This test reset is in progress.", 409);
    if (row.resultsAccepted) return row;
    if (row.grading_status !== "graded") {
      const scores = previewScores(body.speed, body.accuracy);
      row = await change(actor, row, { ...scores, grading_status: "graded", graded_at: now().toISOString() });
    }
    return lockedDelivery(actor, row, async (current) => {
      await smartsheet.send({ kind: "results", setup: current.setup, rowId: current.sheetRow, scores: current,
        text: "Speed: " + current.speed_score + "%\nAccuracy: " + current.accuracy_score + "%\nOverall (average): " + current.overall_score + "%" });
      return { resultsAccepted: true };
    });
  }
  async function resetAlexTestOne(actor, body) {
    own(actor);
    let row = await read(actor);
    if (!row) return null;
    if (!isAlexTestOne(row) || row.id !== body.submissionId) throw failure("No matching Alex test 1 submission was found.", 404);
    if (row.deliveryLock && !row.resetPending) throw failure("This submission has an unfinished delivery. Resolve that before deleting it.", 409);
    if (!row.resetPending) row = await change(actor, row, { resetPending: true, deliveryLock: true });
    if (row.sheetRow) await smartsheet.deletePreviewRow(row.setup, row.sheetRow);
    const removed = await db(recordPath(actor) + "&record_payload->>revision=eq." + encodeURIComponent(row.revision), {
      method: "DELETE", headers: { Prefer: "return=representation" },
    });
    if (!removed?.length && await read(actor)) throw failure("The reset was interrupted. Reload and retry the same test.", 409);
    return null;
  }
  return { read, start, submit, grade, resetAlexTestOne };
}

export function isAlexTestOne(row) {
  // The one-off reset applies only to the test submitted before Alex requested it.
  return Boolean(Date.parse(row?.submitted_at) < Date.parse("2026-12-16T18:59:12Z") && String(row.playerName || "").trim().replace(/\s+/g, " ").toLowerCase() === "alex test 1");
}

export const protectThePlateEmailPreview = createProtectThePlateEmailPreview();
