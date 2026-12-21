import { cutoffInstant } from "../../lib/commissaryCutoffSchedule.js";
import { DRAFT_RECORD_PREFIX } from "../../lib/commissaryDigestIdentity.js";
import { timingSafeEqual } from "node:crypto";
import { service } from "../../lib/ssmtServer.js";
import { buildBackboneRows } from "../../src/integrations/storage/backboneRecords.js";
import { DIGEST_RECORD_PREFIX, DIGEST_COLUMNS, SAVED_ZERO, COMMISSARY_DIGEST_RECIPIENT, closingServiceWeek, buildCommissaryWeeklyDigest } from "../../lib/commissaryWeeklyDigest.js";

export const maxDuration = 180;
const batchSize = 350;
const sheetReadDelaysMs = [0, 600, 1400, 3200];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
// The same color index is used for foreground and background by Smartsheet's format descriptor.
const zeroFormat = Array.from({length:17}, (_,i)=>i===2?"1":i===9?"4":"").join(",");
const draftPrefix = "UNSAVED DRAFT";
const safeValue = value => typeof value === "string" && /^[\s]*[=+\-@]/.test(value) ? "'" + value : value;
const base = "https://api.smartsheet.com/2.0";
const query = (params) => new URLSearchParams(params).toString();

function authorized(req, secret) {
  if (!secret) return false;
  const value = Buffer.from(String(req.headers?.authorization || ""));
  const expected = Buffer.from("Bearer " + secret);
  return value.length === expected.length && timingSafeEqual(value, expected);
}

export function makeWeeklyDigestHandler({ env = process.env, storage = service, fetcher = fetch, now = () => new Date(), settle = async () => {}, wait = delay } = {}) {
  async function smartsheet(path, body) {
    const response = await fetcher(base + path, {
      method: "POST",
      headers: { Authorization: "Bearer " + env.SMARTSHEET_ACCESS_TOKEN, "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
    });
    const json = await response.json().catch(() => null);
    if (!response.ok || json?.resultCode !== 0 || json.failedItems?.length) throw new Error(`Smartsheet did not confirm ${path.endsWith("/emails") ? "the email" : "the sheet write"}.`);
    return json.result;
  }
  async function confirmSheetReadable(sheetId) {
    for (const waitMs of sheetReadDelaysMs) {
      if (waitMs) await wait(waitMs);
      const response = await fetcher(base + `/sheets/${sheetId}?pageSize=1`, {
        method: "GET", headers: { Authorization: "Bearer " + env.SMARTSHEET_ACCESS_TOKEN },
        signal: AbortSignal.timeout(4000),
      });
      const sheet = await response.json().catch(() => null);
      if (response.ok && sheet?.id === sheetId) return;
      // Only retry a read for this precisely identified, brand-new sheet.
      if (response.status !== 404 || sheet?.errorCode !== 1006) break;
    }
    throw new Error("Smartsheet did not confirm the newly created sheet was ready.");
  }
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "GET") return res.status(405).json({ ok: false, message: "Method not allowed." });
    if (!authorized(req, env.CRON_SECRET)) return res.status(401).json({ ok: false, message: "Cron authorization required." });

    const started = now();
    const weekStart = closingServiceWeek(started);
    if (!weekStart) return res.status(200).json({ ok: true, scheduledWindow: false });
    const key = DIGEST_RECORD_PREFIX + weekStart;
    let stage = "read saved orders";
    let ledger, sheetId;
    const mark = async (state) => {
      const payload = { ...ledger.record_payload, state, ...(sheetId ? { sheetId } : {}) };
      const result = await storage("app_records?" + query({ record_id: "eq." + key, select: "record_id" }), {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ record_payload: payload, status: state }),
      });
      if (result?.[0]?.record_id !== key) throw new Error("Digest status write did not verify.");
    };
    try {
      stage = "claim the service week";
      [ledger] = buildBackboneRows([{
        "Record ID": key, "Record Type": "Commissary Digest Delivery", "Visible In Dashboard": false,
        weekStart, state: "claimed", startedAt: started.toISOString(),
      }], { tool: "rotation" }, { now: started });
      const claim = await storage("app_records?on_conflict=record_id&select=record_id", {
        method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify([ledger]),
      });
      if (Array.isArray(claim) && claim.length === 0) return res.status(200).json({ ok: true, weekStart, alreadyClaimed: true });
      if (claim?.[0]?.record_id !== key) throw new Error("Weekly claim not confirmed.");
      stage = "finish the closing orders";
      await settle(weekStart);
      const observations = await storage("app_records?" + query({
        select: "record_id,record_payload,updated_at", record_type:"eq.Commissary Draft Observation",
        record_id:"like."+DRAFT_RECORD_PREFIX+weekStart+"|*", order:"updated_at.desc", limit:"1000",
      }));
      if (!Array.isArray(observations) || observations.length >= 1000) throw new Error("Draft observations are incomplete.");
      const rows = await storage("app_records?" + query({
        select: "record_id,record_type,record_payload,updated_at",
        record_type: "eq.Commissary Order", record_id: "like.commissaryOrder|*",
        "record_payload->>weekStart": "eq." + weekStart, limit: "100",
      }));
      const digest=buildCommissaryWeeklyDigest(weekStart,rows,started,observations);
      if (digest.lines.length > 10000) throw new Error("Weekly order recap exceeds the approved sheet size.");
      ledger.record_payload={...ledger.record_payload,finalizedAt:now().toISOString(),exceptions:digest.draftLineCount};
      await mark("finalized");
      if(!env.SMARTSHEET_ACCESS_TOKEN) return res.status(503).json({ok:false,weekStart,finalized:true,message:"Orders finalized; Smartsheet connection unavailable."});
      stage = "create a private weekly sheet";
      const sheet = await smartsheet("/sheets", {
        name: digest.sheetName,
        columns: DIGEST_COLUMNS.map((title, index) => ({ title, type: "TEXT_NUMBER", ...(index === 0 ? { primary: true } : {}) })),
      });
      if (!Number.isSafeInteger(sheet?.id) || sheet.id <= 0) throw new Error("Sheet identity not confirmed.");
      sheetId = sheet.id;
      await mark("sheetCreated");
      const cols = new Map((sheet.columns || []).map(c => [c.title,c.id]));
      if (DIGEST_COLUMNS.some(title => !Number.isSafeInteger(cols.get(title)) || cols.get(title) <= 0)) throw new Error("Sheet columns not confirmed.");
      stage = "wait for the new Smartsheet to be readable";
      await confirmSheetReadable(sheetId);
      stage = "write the confirmed lines";
      for (let i = 0; i < digest.lines.length; i += batchSize) {
        const batch = digest.lines.slice(i, i + batchSize).map(row => ({
          toBottom: true,
          ...(row["Order Status"] === SAVED_ZERO ? { format:zeroFormat } : {}),
          cells: Object.entries(row).filter(([,value]) => value !== "").map(([column,value]) => ({
            columnId:cols.get(column), value:safeValue(value), strict:false,
            ...(row["Order Status"] === SAVED_ZERO ? { format:zeroFormat }
              : row["Order Status"]?.startsWith(draftPrefix) && column === "Order Status" ? {format:",,1,,,,,,,,,,,,,,"} : {}),
          })),
        }));
        const accepted = await smartsheet(`/sheets/${sheetId}/rows`, batch);
        if (!Array.isArray(accepted) || accepted.length !== batch.length || accepted.some(row=>!Number.isSafeInteger(row.id) || row.id <= 0)) throw new Error("Not all scheduled rows were confirmed.");
      }
      stage = "send the single-recipient email";
      await mark("sending");
      await smartsheet(`/sheets/${sheetId}/emails`, {
        format: "EXCEL", sendTo: [{ email: COMMISSARY_DIGEST_RECIPIENT }], ccMe: false, subject: digest.subject, message: digest.message,
      });
      stage = "record provider acceptance";
      await mark("accepted");
      return res.status(200).json({ ok: true, weekStart, emailAccepted: true, cafesWithItems: digest.cafesWithItems, orderedLines: digest.orderedLineCount, zeroStations:digest.zeroStationCount, draftLines:digest.draftLineCount });
    } catch {
      // A claim is never cleared automatically: an ambiguous provider response could already have sent an email.
      console.error("Weekly Commissary digest requires review", { weekStart, stage, ...(sheetId ? { sheetCreated: true } : {}) });
      return res.status(503).json({ ok: false, weekStart, message: "Weekly digest not confirmed. Review before any retry.", stage });
    }
  };
}

// Drain the platform's existing 25-second order-write window before projecting the locked week.
export default makeWeeklyDigestHandler({ settle: week => new Promise(resolve =>
  setTimeout(resolve, Math.max(0, cutoffInstant(week)+27000-Date.now()))) });
