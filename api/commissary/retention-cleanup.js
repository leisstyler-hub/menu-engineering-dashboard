import { DRAFT_RECORD_PREFIX } from "../../lib/commissaryDigestIdentity.js";
const DEFAULT_SUPABASE_URL = "https://pzilyzqhatthctgsjwtt.supabase.co";
const RETAINED_SERVICE_WEEKS = 6;
const COMMISSARY_RECORD_TYPES = new Set([
  "Commissary Order",
  "Commissary Prep Progress",
  "Commissary Packout Packet",
]);

function cleanUrl(value = "") {
  return String(value || "").trim().replace(/\/+$/, "");
}

function serverConfig() {
  const url = cleanUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL);
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY || "").trim();
  return { url, serviceKey, configured: Boolean(url && serviceKey) };
}

export function mondayForDate(value = new Date()) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error("Retention cleanup received an invalid current date.");
  const utcDay = date.getUTCDay();
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - ((utcDay + 6) % 7));
  return date.toISOString().slice(0, 10);
}

export function retentionCutoffWeekStart(value = new Date()) {
  const monday = new Date(`${mondayForDate(value)}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (RETAINED_SERVICE_WEEKS * 7));
  return monday.toISOString().slice(0, 10);
}

export function isExpiredCommissaryRecord(row = {}, cutoffWeekStart) {
  const recordId = String(row.record_id || "");
  const recordType = String(row.record_type || row.record_payload?.["Record Type"] || "");
  const weekStart = String(row.record_payload?.weekStart || "");
  return recordId.startsWith("commissaryOrder|")
    && recordId !== "commissaryOrder|metadata|current"
    && COMMISSARY_RECORD_TYPES.has(recordType)
    && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)
    && weekStart <= cutoffWeekStart;
}

async function supabaseRequest(path, options = {}) {
  const config = serverConfig();
  if (!config.configured) throw Object.assign(new Error("Supabase server key is not configured."), { statusCode: 503 });
  const response = await fetch(`${config.url}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await response.text();
  if (!response.ok) throw Object.assign(new Error(text || `Supabase request failed (${response.status}).`), { statusCode: response.status });
  return text ? JSON.parse(text) : null;
}

function isAuthorizedCron(req) {
  const expected = String(process.env.CRON_SECRET || "").trim();
  const authorization = String(req.headers?.authorization || "");
  if (expected) return authorization === `Bearer ${expected}`;
  return String(req.headers?.["user-agent"] || "").toLowerCase().includes("vercel-cron");
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed." });
  if (!isAuthorizedCron(req)) return res.status(401).json({ error: "Cron authorization required." });
  try {
    const cutoffWeekStart = retentionCutoffWeekStart(new Date());
    const rows = await supabaseRequest("app_records?select=record_id,record_type,record_payload&record_id=like.commissaryOrder%7C*&limit=5000");
    const expired = (rows || []).filter((row) => isExpiredCommissaryRecord(row, cutoffWeekStart));
    const dryRun = String(req.query?.dryRun || "") === "1";
    if (!dryRun) {
      for (const row of expired) {
        const query = new URLSearchParams({ record_id: `eq.${row.record_id}` });
        await supabaseRequest(`app_records?${query}`, { method: "DELETE" });
      }
    }
    let draftCleanupOk = null;
    if (!dryRun) {
      try {
        const filters = new URLSearchParams({ record_id: "like." + DRAFT_RECORD_PREFIX + "*",
          record_type: "eq.Commissary Draft Observation", retain_until: "lte." + new Date().toISOString() });
        await supabaseRequest("app_records?" + filters, { method: "DELETE" });
        draftCleanupOk = true;
      } catch { draftCleanupOk = false; }
    }
    return res.status(200).json({
      ok: true,
      dryRun,
      retainedServiceWeeks: RETAINED_SERVICE_WEEKS,
      cutoffWeekStart,
      deletedCount: dryRun ? 0 : expired.length,
      draftCleanupOk,
      candidateCount: expired.length,
      recordIds: expired.map(({ record_id: recordId }) => recordId),
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ error: error.message || "Retention cleanup failed." });
  }
}
