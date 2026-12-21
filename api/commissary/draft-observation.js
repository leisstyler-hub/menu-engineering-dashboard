import { buildBackboneRows } from "../../src/integrations/storage/backboneRecords.js";
import { service } from "../../lib/ssmtServer.js";
import { COMMISSARY_CAFE_STATION_ACCESS } from "../../src/features/commissary-ordering/commissaryRouting.js";
import { addDays, isWeekLocked, mondayForIsoDate, pacificParts } from "../../src/features/commissary-ordering/commissaryModel.js";
import { DRAFT_RECORD_PREFIX } from "../../lib/commissaryDigestIdentity.js";

const query = (params) => new URLSearchParams(params).toString();
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const field = (value, max) => typeof value === "string" && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
const draftStations = new Set(["Salad Bar","Grill","Deli","Global","Breakfast","Soup","Flatbreads","Dawson Pop-Up","Dawson Composed Salads","Fresh Five","Composed Salads","Everest Composed Salads","Daily Global","Daily Global Sides"]);

export function createDraftObserver({ storage = service, now = () => new Date() } = {}) {
  return async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "POST") return res.status(405).json({ ok:false });
    if (req.headers?.["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin") return res.status(403).json({ ok:false });
    const { cafe, weekStart, editorId, sequence, changes } = req.body || {};
    const timestamp = now();
    const localMonday = mondayForIsoDate(pacificParts(timestamp).date);
    if (typeof cafe !== "string" || !Object.hasOwn(COMMISSARY_CAFE_STATION_ACCESS,cafe) || typeof weekStart !== "string"
      || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || !Number.isFinite(Date.parse(weekStart + "T00:00:00Z")) || mondayForIsoDate(weekStart) !== weekStart
      || weekStart < localMonday || weekStart > addDays(localMonday, 119) || isWeekLocked(weekStart, timestamp)
      || typeof editorId !== "string" || !UUID.test(editorId) || !Number.isSafeInteger(sequence) || sequence < 1
      || !Array.isArray(changes) || changes.length > 500
      || changes.some(c=>!c || !draftStations.has(c.station) || !field(c.name,300) || !c.name || !field(c.mrn,80)
        || !field(c.unit,80) || !field(c.schedule,250) || !Number.isFinite(c.quantity) || c.quantity < 0 || c.quantity > 1000000)) {
      return res.status(400).json({ok:false});
    }
    const key = DRAFT_RECORD_PREFIX + weekStart + "|" + cafe.toLowerCase() + "|" + editorId.toLowerCase();
    const draft = { "Record ID": key, "Record Type":"Commissary Draft Observation", "Visible In Dashboard":false, cafe, weekStart, sequence,
      changes:changes.map(({station,name,mrn,unit,schedule,quantity})=>({station,name,mrn,unit,schedule,quantity})),
    };
    const [row] = buildBackboneRows([draft],{tool:"rotation"},{now:timestamp});
    row.updated_at = timestamp.toISOString();
    row.retain_until = new Date(timestamp.valueOf() + 42 * 86400000).toISOString();
    const payload=JSON.stringify([row]);
    try {
      const [inserted] = await storage("app_records?on_conflict=record_id&select=record_id",{
        method:"POST", headers:{Prefer:"resolution=ignore-duplicates,return=representation"}, body:payload,
      });
      if(!inserted) await storage("app_records?" + query({
        record_id:"eq."+key, "record_payload->sequence":"lt."+sequence,
      }), { method:"PATCH", headers:{Prefer:"return=minimal"}, body:JSON.stringify({record_payload:draft,retain_until:row.retain_until,updated_at:row.updated_at}) });
      return res.status(200).json({ok:true});
    } catch { return res.status(503).json({ok:false}); }
  };
}

export default createDraftObserver();
