import { failure } from "../lib/ssmtServer.js";
import {
  CHICKEN_SANDWICH_CHALLENGE,
  deleteStoredObject,
  findOwnedSubmission,
  protectThePlateHeaders,
  requireProtectThePlateAccess,
  sendProtectThePlateError,
} from "../lib/protectThePlateServer.js";
import { PREVIEW_LEADERBOARD } from "../src/features/protect-the-plate/protectThePlateChallenge.js";
import { queueProtectThePlateGrading } from "../lib/protectThePlateGrading.js";
import {
  findOwnedProtectThePlateAttempt,
  loadProtectThePlateAttempt,
  publicProtectThePlateDocuments,
  saveProtectThePlateAttempt,
  startProtectThePlateAttempt,
} from "../lib/protectThePlateRecords.js";

async function loadCurrentAttempt(actor) {
  const submission = await loadProtectThePlateAttempt(actor);
  return submission ? { submission, documents: publicProtectThePlateDocuments(submission) } : { submission: null, documents: [] };
}

async function startAttempt(actor) {
  const submission = await startProtectThePlateAttempt(actor);
  return { submission, documents: publicProtectThePlateDocuments(submission) };
}

async function removeDocument(actor, body) {
  const submission = await findOwnedSubmission(actor, body.submissionId);
  const document = submission.documents.find((entry) => entry.id === body.documentId);
  if (!document) throw failure("Uploaded document not found.", 404);
  await deleteStoredObject(document.storage_path);
  submission.documents = submission.documents.filter((entry) => entry.id !== document.id);
  await saveProtectThePlateAttempt(submission);
  return { ok: true, documents: publicProtectThePlateDocuments(submission) };
}

async function submitAttempt(actor, body) {
  const submission = await findOwnedProtectThePlateAttempt(actor, body.submissionId);
  const documents = publicProtectThePlateDocuments(submission);
  const uploadedTypes = new Set(documents.map((document) => document.document_type));
  const missing = CHICKEN_SANDWICH_CHALLENGE.requiredDocuments.filter((document) => !uploadedTypes.has(document.type));
  if (missing.length) throw failure(`Required QA logs are missing: ${missing.map((document) => document.name).join(", ")}.`, 400);
  const submittedAt = new Date().toISOString();
  const elapsedSeconds = Math.max(0, Math.round((Date.parse(submittedAt) - Date.parse(submission.started_at)) / 1000));
  const grading = await queueProtectThePlateGrading({ submissionId: submission.id });
  const next = { ...submission, submitted_at: submittedAt, elapsed_seconds: elapsedSeconds, grading_status: grading.gradingStatus, grading_provider: grading.provider };
  await saveProtectThePlateAttempt(next);
  return { ok: true, submission: next, documents, grading };
}

export default async function handler(req, res) {
  protectThePlateHeaders(res);
  const action = req.method === "GET" ? req.query?.action : req.body?.action;
  try {
    if (!(["GET", "POST"].includes(req.method))) throw failure("Method not allowed.", 405);
    const actor = await requireProtectThePlateAccess(req, { mutation: req.method === "POST" });
    if (req.method === "GET" && action === "bootstrap") {
      const attempt = await loadCurrentAttempt(actor);
      return res.status(200).json({
        ok: true,
        preview: true,
        member: { name: actor.display_name, role: actor.work_role },
        challenge: CHICKEN_SANDWICH_CHALLENGE,
        attempt,
        leaderboard: { entries: PREVIEW_LEADERBOARD, isPlaceholder: true, formula: CHICKEN_SANDWICH_CHALLENGE.scoringRules },
      });
    }
    if (req.method === "POST" && action === "start") return res.status(200).json({ ok: true, ...(await startAttempt(actor)) });
    if (req.method === "POST" && action === "remove-document") return res.status(200).json(await removeDocument(actor, req.body));
    if (req.method === "POST" && action === "submit") return res.status(200).json(await submitAttempt(actor, req.body));
    throw failure("Not found.", 404);
  } catch (error) {
    return sendProtectThePlateError(res, error);
  }
}

