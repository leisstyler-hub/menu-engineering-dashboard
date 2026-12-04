import { randomUUID } from "node:crypto";
import { identity, failure, assertOrigin } from "./ssmtServer.js";
import {
  PROTECT_THE_PLATE_BUCKET,
  PROTECT_THE_PLATE_MAX_FILE_BYTES,
  PROTECT_THE_PLATE_ENABLED,
  isDraftAppReviewer,
  protectThePlateServerAvailable,
} from "../config/protectThePlate.js";
import { CHICKEN_SANDWICH_CHALLENGE, challengeDocumentTypes } from "../src/features/protect-the-plate/protectThePlateChallenge.js";
import { validateProtectThePlateFile } from "../src/features/protect-the-plate/protectThePlateValidation.js";

export function protectThePlateUnavailable() {
  return failure("Not found.", 404);
}

export async function requireProtectThePlateAccess(req, { mutation = false } = {}) {
  let actor;
  try {
    actor = await identity(req);
  } catch (error) {
    if (!PROTECT_THE_PLATE_ENABLED) throw protectThePlateUnavailable();
    throw error;
  }
  const internalReviewer = isDraftAppReviewer(actor) || ((actor.is_admin || actor.work_role === "IT") && protectThePlateServerAvailable());
  if (!PROTECT_THE_PLATE_ENABLED && !internalReviewer) throw protectThePlateUnavailable();
  if (mutation) assertOrigin(req);
  return actor;
}

export function protectThePlateHeaders(res) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  res.setHeader("Vary", "Cookie");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
}

export function sendProtectThePlateError(res, error) {
  const status = Number(error?.statusCode) || 500;
  const message = status === 404 ? "Not found." : error?.message || "Protect The Plate could not complete the request.";
  return res.status(status).json({ ok: false, message });
}

export function cleanUuid(value, label = "record") {
  const cleaned = String(value || "").trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cleaned)) {
    throw failure(`Select a valid ${label}.`, 400);
  }
  return cleaned;
}

export async function findOwnedSubmission(actor, submissionId, { allowSubmitted = false } = {}) {
  const { findOwnedProtectThePlateAttempt } = await import("./protectThePlateRecords.js");
  return findOwnedProtectThePlateAttempt(actor, cleanUuid(submissionId, "submission"), { allowSubmitted });
}

export function protectThePlateStorageConfig() {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url.startsWith("https://") || !key) throw failure("Protected QA storage is unavailable.", 503);
  return { url, key };
}

export async function storageRequest(path, options = {}) {
  const { url, key } = protectThePlateStorageConfig();
  const response = await fetch(`${url}/storage/v1/${path}`, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      ...options.headers,
    },
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw failure("Protected QA storage could not complete the request.", response.status >= 500 ? 503 : response.status);
  return response;
}

export async function ensureProtectThePlateBucket() {
  try {
    await storageRequest(`bucket/${PROTECT_THE_PLATE_BUCKET}`);
    return;
  } catch (error) {
    if (error.statusCode !== 404) throw error;
  }
  const { url, key } = protectThePlateStorageConfig();
  const response = await fetch(`${url}/storage/v1/bucket`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      id: PROTECT_THE_PLATE_BUCKET,
      name: PROTECT_THE_PLATE_BUCKET,
      public: false,
      file_size_limit: PROTECT_THE_PLATE_MAX_FILE_BYTES,
      allowed_mime_types: Object.keys((await import("../config/protectThePlate.js")).PROTECT_THE_PLATE_ALLOWED_FILE_TYPES),
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok && response.status !== 409) throw failure("Protected QA storage could not be initialized.", response.status >= 500 ? 503 : response.status);
}

export async function deleteStoredObject(storagePath) {
  if (!storagePath) return;
  await storageRequest(`object/${PROTECT_THE_PLATE_BUCKET}/${storagePath.split("/").map(encodeURIComponent).join("/")}`, { method: "DELETE" });
}

export function documentDefinition(type) {
  const definition = challengeDocumentTypes().get(String(type || ""));
  if (!definition) throw failure("Select a recognized QA document slot.", 400);
  return definition;
}

export function safeUploadMetadata(headers = {}) {
  const originalName = decodeURIComponent(String(headers["x-file-name"] || "")).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 180);
  const size = Number(headers["content-length"] || headers["x-file-size"] || 0);
  const mimeType = String(headers["content-type"] || "application/octet-stream").split(";")[0].trim().toLowerCase();
  const validation = validateProtectThePlateFile({ name: originalName, size, type: mimeType }, PROTECT_THE_PLATE_MAX_FILE_BYTES);
  if (!validation.ok) throw failure(validation.message, 400);
  return { originalName, size, mimeType, extension: validation.extension };
}

export function newStoragePath(actorId, submissionId, documentType, extension) {
  return `${actorId}/${submissionId}/${documentType}/${randomUUID()}${extension}`;
}

export async function readRequestBuffer(req, declaredSize) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > PROTECT_THE_PLATE_MAX_FILE_BYTES) throw failure("File exceeds the configured upload limit.", 413);
    chunks.push(chunk);
  }
  if (!size || (declaredSize && size !== declaredSize)) throw failure("The uploaded file is incomplete.", 400);
  return Buffer.concat(chunks);
}

export { CHICKEN_SANDWICH_CHALLENGE };

