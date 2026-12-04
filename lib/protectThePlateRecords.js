import { randomUUID } from "node:crypto";
import { failure, service } from "./ssmtServer.js";
import { buildBackboneRows } from "../src/integrations/storage/backboneRecords.js";
import { CHICKEN_SANDWICH_CHALLENGE } from "../src/features/protect-the-plate/protectThePlateChallenge.js";

function attemptRecordId(actorId) {
  return `protectPlate|submission|${actorId}|${CHICKEN_SANDWICH_CHALLENGE.id}|${CHICKEN_SANDWICH_CHALLENGE.version}`;
}

function appRecord(payload) {
  return {
    "Record ID": payload.recordId,
    "Record Type": "Protect The Plate Submission",
    Status: payload.submitted_at ? "Submitted" : "Draft",
    "Visible In Dashboard": false,
    operatorId: payload.operator_id,
    challengeId: payload.challenge_id,
    challengeVersion: payload.challenge_version,
    updatedAt: new Date().toISOString(),
    ...payload,
  };
}

export async function saveProtectThePlateAttempt(payload) {
  const [row] = buildBackboneRows([appRecord(payload)], { tool: "rotation" });
  await service("app_records?on_conflict=record_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify([row]),
  });
  return payload;
}

export async function loadProtectThePlateAttempt(actor) {
  const recordId = attemptRecordId(actor.user_id);
  const rows = await service(`app_records?record_id=eq.${encodeURIComponent(recordId)}&select=record_payload&limit=1`);
  const payload = rows?.[0]?.record_payload;
  if (!payload) return null;
  if (payload.operator_id !== actor.user_id || payload.challenge_id !== CHICKEN_SANDWICH_CHALLENGE.id) throw failure("Submission not found.", 404);
  return { ...payload, documents: Array.isArray(payload.documents) ? payload.documents : [] };
}

export async function startProtectThePlateAttempt(actor) {
  const existing = await loadProtectThePlateAttempt(actor);
  if (existing) return existing;
  const payload = {
    recordId: attemptRecordId(actor.user_id),
    id: randomUUID(),
    operator_id: actor.user_id,
    challenge_id: CHICKEN_SANDWICH_CHALLENGE.id,
    challenge_version: CHICKEN_SANDWICH_CHALLENGE.version,
    idempotency_key: attemptRecordId(actor.user_id),
    started_at: new Date().toISOString(),
    submitted_at: null,
    elapsed_seconds: null,
    grading_status: "pending",
    grading_provider: null,
    accuracy_score: null,
    speed_score: null,
    bonus_score: null,
    overall_score: null,
    documents: [],
  };
  await saveProtectThePlateAttempt(payload);
  return payload;
}

export async function findOwnedProtectThePlateAttempt(actor, submissionId, { allowSubmitted = false } = {}) {
  const attempt = await loadProtectThePlateAttempt(actor);
  if (!attempt || attempt.id !== submissionId) throw failure("Submission not found.", 404);
  if (!allowSubmitted && attempt.submitted_at) throw failure("This challenge has already been submitted.", 409);
  return attempt;
}

export function publicProtectThePlateDocuments(attempt) {
  return (attempt?.documents || []).map(({ storage_path, ...document }) => document);
}

