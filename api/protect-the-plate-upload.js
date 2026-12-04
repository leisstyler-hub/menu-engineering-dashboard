import { randomUUID } from "node:crypto";
import {
  deleteStoredObject,
  documentDefinition,
  ensureProtectThePlateBucket,
  findOwnedSubmission,
  newStoragePath,
  protectThePlateHeaders,
  readRequestBuffer,
  requireProtectThePlateAccess,
  safeUploadMetadata,
  sendProtectThePlateError,
  storageRequest,
} from "../lib/protectThePlateServer.js";
import { PROTECT_THE_PLATE_BUCKET } from "../config/protectThePlate.js";
import { publicProtectThePlateDocuments, saveProtectThePlateAttempt } from "../lib/protectThePlateRecords.js";

export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  protectThePlateHeaders(res);
  try {
    if (req.method !== "POST") return res.status(405).json({ ok: false, message: "Method not allowed." });
    const actor = await requireProtectThePlateAccess(req, { mutation: true });
    const submission = await findOwnedSubmission(actor, req.headers["x-submission-id"]);
    const definition = documentDefinition(req.headers["x-document-type"]);
    const metadata = safeUploadMetadata(req.headers);
    const file = await readRequestBuffer(req, metadata.size);
    const storagePath = newStoragePath(actor.user_id, submission.id, definition.type, metadata.extension);
    await ensureProtectThePlateBucket();
    await storageRequest(`object/${PROTECT_THE_PLATE_BUCKET}/${storagePath.split("/").map(encodeURIComponent).join("/")}`, {
      method: "POST",
      headers: { "Content-Type": metadata.mimeType, "x-upsert": "false" },
      body: file,
    });
    const existing = submission.documents.find((entry) => entry.document_type === definition.type);
    const document = {
      id: existing?.id || randomUUID(),
      document_type: definition.type,
      requirement_level: definition.requirement,
      storage_path: storagePath,
      original_filename: metadata.originalName,
      mime_type: metadata.mimeType,
      size_bytes: metadata.size,
      uploaded_at: new Date().toISOString(),
    };
    try {
      submission.documents = submission.documents.filter((entry) => entry.document_type !== definition.type).concat(document);
      await saveProtectThePlateAttempt(submission);
    } catch (error) {
      await deleteStoredObject(storagePath).catch(() => {});
      throw error;
    }
    if (existing?.storage_path && existing.storage_path !== storagePath) {
      await deleteStoredObject(existing.storage_path).catch(() => {});
    }
    return res.status(200).json({ ok: true, documents: publicProtectThePlateDocuments(submission) });
  } catch (error) {
    return sendProtectThePlateError(res, error);
  }
}
