import { DEFAULT_OPERATIONAL_METADATA, resolveOperationalMetadata } from "./operationalMetadata.js";

const readJson = (response) => response.json().catch(() => ({}));

export async function loadOperationalMetadata() {
  const response = await fetch("/api/storage/records?tool=operationalMetadata&includeHidden=1");
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) return { ...DEFAULT_OPERATIONAL_METADATA, source: "fallback" };
  return resolveOperationalMetadata(Array.isArray(payload.records) ? payload.records : []);
}

export async function loadCommissaryOperationalMetadata() {
  const fallback = {
    metadataVersion: DEFAULT_OPERATIONAL_METADATA.metadataVersion,
    commissaryOrdering: DEFAULT_OPERATIONAL_METADATA.commissaryOrdering,
    source: "fallback",
  };
  const response = await fetch("/api/storage/records?tool=operationalMetadata&includeHidden=1&scope=commissaryOrdering");
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false || !payload.operationalMetadata?.commissaryOrdering) return fallback;
  return {
    metadataVersion: Number(payload.operationalMetadata.metadataVersion) || fallback.metadataVersion,
    commissaryOrdering: payload.operationalMetadata.commissaryOrdering,
    source: "supabase",
  };
}
