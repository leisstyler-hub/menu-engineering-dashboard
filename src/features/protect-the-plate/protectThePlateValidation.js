import {
  PROTECT_THE_PLATE_ALLOWED_FILE_TYPES,
  PROTECT_THE_PLATE_MAX_FILE_BYTES,
} from "../../../config/protectThePlate.js";

const allowedExtensions = new Set(Object.values(PROTECT_THE_PLATE_ALLOWED_FILE_TYPES).flat());

export function fileExtension(name = "") {
  const match = String(name).toLowerCase().match(/\.[a-z0-9]+$/);
  return match?.[0] || "";
}

export function validateProtectThePlateFile(file, maxBytes = PROTECT_THE_PLATE_MAX_FILE_BYTES) {
  if (!file) return { ok: false, message: "Choose a QA document to upload." };
  const extension = fileExtension(file.name);
  const typeAllowed = Boolean(PROTECT_THE_PLATE_ALLOWED_FILE_TYPES[file.type]) || allowedExtensions.has(extension);
  if (!typeAllowed) return { ok: false, message: "Use a PDF, JPG, PNG, XLSX, or CSV file." };
  if (!Number.isFinite(file.size) || file.size <= 0) return { ok: false, message: "The selected file is empty." };
  if (file.size > maxBytes) return { ok: false, message: `File exceeds the ${Math.round(maxBytes / 1024 / 1024)} MB limit.` };
  return { ok: true, extension, contentType: file.type || "application/octet-stream" };
}

export function acceptedFileInput() {
  return [...new Set([...Object.keys(PROTECT_THE_PLATE_ALLOWED_FILE_TYPES), ...allowedExtensions])].join(",");
}

