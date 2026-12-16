const readJson = (response) => response.json().catch(() => ({}));

export const prepProgressKey = (record = {}) => `${record.hub || "Cricket"}|${record.weekStart || ""}`;

export function mergePendingPrepProgress(serverRecords = [], pendingRecords = new Map()) {
  const merged = new Map(serverRecords.map((record) => [prepProgressKey(record), record]));
  pendingRecords.forEach((pending, key) => {
    const server = merged.get(key);
    const serverUpdatedAt = Date.parse(server?.updatedAt || "") || 0;
    const pendingUpdatedAt = Date.parse(pending.updatedAt || "") || 0;
    if (server && serverUpdatedAt >= pendingUpdatedAt) pendingRecords.delete(key);
    else merged.set(key, pending);
  });
  return [...merged.values()];
}

export async function loadCommissaryRecords() {
  const response = await fetch("/api/storage/records?tool=commissaryOrders&includeHidden=1");
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) throw new Error(payload.message || "Unable to load commissary orders.");
  return Array.isArray(payload.records) ? payload.records : [];
}

export async function loadCommissaryRevision() {
  const response = await fetch("/api/storage/records?tool=commissaryOrders&includeHidden=1&revision=1");
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) throw new Error(payload.message || "Unable to check Commissary updates.");
  return String(payload.revision || "");
}

export async function loadCommissaryOrders() {
  return (await loadCommissaryRecords()).filter((record) => record["Record Type"] === "Commissary Order");
}

export async function saveCommissaryMetadata(record) {
  const response = await fetch("/api/storage/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "upsertRecords", records: [record], context: { tool: "commissaryOrders" } }),
  });
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) throw new Error(payload.message || "Unable to save Commissary metadata.");
  return payload;
}

export function buildCommissaryOrderPatch(baseline, record) {
  if (!baseline) return { ...record };
  const patch = {};
  const keys = new Set([...Object.keys(baseline), ...Object.keys(record)]);
  keys.forEach((key) => {
    if (key.startsWith("__") || key === "Record ID") return;
    const before = baseline[key];
    const after = Object.prototype.hasOwnProperty.call(record, key) ? record[key] : null;
    if (JSON.stringify(before) !== JSON.stringify(after)) patch[key] = after;
  });
  return patch;
}

export async function saveCommissaryOrder(record, baseline = null, options = {}) {
  const patch = buildCommissaryOrderPatch(baseline, record);
  const response = await fetch("/api/storage/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "patchCommissaryOrder", recordId: record["Record ID"], patch, context: { tool: "commissaryOrders" } }),
    keepalive: Boolean(options.keepalive),
  });
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) throw new Error(payload.message || "Unable to save the commissary order.");
  return { ...record, updatedAt: payload.updatedAt || record.updatedAt, globalWeekOptOut: payload.globalWeekOptOut ?? baseline?.globalWeekOptOut ?? false };
}

export async function saveCommissaryGlobalWeekOptOut(cafe, weekStart, optedOut) {
  const response = await fetch("/api/storage/records", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "setCommissaryGlobalWeekOptOut", cafe, weekStart, optedOut }),
  });
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) throw new Error(payload.message || "Unable to save Intentional Skip.");
  return payload.record;
}

export async function saveCommissaryPrepProgress(record) {
  const response = await fetch("/api/storage/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "upsertRecords", records: [record], context: { tool: "commissaryOrders" } }),
  });
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) throw new Error(payload.message || "Unable to save Prep List progress.");
  return payload;
}

export async function saveCommissaryPackoutPacket(record) {
  const response = await fetch("/api/storage/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "upsertRecords", records: [record], context: { tool: "commissaryOrders" } }),
  });
  const payload = await readJson(response);
  if (!response.ok || payload.ok === false) throw new Error(payload.message || "Unable to save the Packout Packet in Supabase.");
  return payload;
}
