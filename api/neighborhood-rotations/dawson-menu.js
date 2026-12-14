import fs from "node:fs/promises";
import crypto from "node:crypto";
import JSZip from "jszip/dist/jszip.min.js";
import { storedWorkspace } from "../../lib/ssmtServer.js";
import { applyDawsonTemplateSelections, assertDawsonAuthoritativeTemplate, DAWSON_MENU_TEMPLATE, DAWSON_POC_SUBMITTED_ROTATION, dawsonOutputFileName, enrichDawsonMenuItems, normalizeExactMrn, supportsDawsonMenuConnection } from "./dawson-menu-template.js";

async function readSupabaseRows(path, { signal } = {}) {
  const url = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_KEY;
  if (!url.startsWith("https://") || !key) throw Object.assign(new Error("Neighborhood Rotation storage is unavailable."), { statusCode: 503 });
  const response = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: signal || AbortSignal.timeout(3500),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error("Neighborhood Rotation storage could not complete the request."), { statusCode: response.status >= 500 ? 503 : response.status });
  return data;
}

function sameOrigin(req) {
  try {
    const origin = new URL(String(req.headers?.origin || ""));
    return origin.host === String(req.headers?.host || "");
  } catch {
    return false;
  }
}

function exactConnection(body = {}) {
  return supportsDawsonMenuConnection(body);
}

async function loadSubmittedRotationRecords(weekStart) {
  const { district, cafe, effectiveWeekStart } = DAWSON_MENU_TEMPLATE.connection;
  const parentId = `rotation|${weekStart}|${district}|${cafe}`;
  const params = new URLSearchParams({
    select: "record_id,record_payload",
    record_id: `like.${parentId}*`,
    limit: "100",
  });
  try {
    const rows = await readSupabaseRows(`app_records?${params.toString()}`, { signal: AbortSignal.timeout(3500) });
    return { records: (rows || []).map((row) => row.record_payload).filter(Boolean), source: "submitted-rotation" };
  } catch (error) {
    if (error?.statusCode !== 503 && error?.name !== "TimeoutError") throw error;
    if (weekStart === effectiveWeekStart) return { records: DAWSON_POC_SUBMITTED_ROTATION, source: "protected-authoritative-template-snapshot" };
    throw error;
  }
}

async function loadMenuLibraryCalories(records) {
  const mrns = [...new Set(records.map((row) => normalizeExactMrn(row?.MRN || row?.["Recipe Number / MRN"])).filter(Boolean))];
  if (!mrns.length) return [];
  const params = new URLSearchParams({
    select: "mrn,calories",
    mrn: `in.(${mrns.map((mrn) => `"${mrn.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join(",")})`,
    visible_in_library: "eq.true",
    limit: "1000",
  });
  const rows = await readSupabaseRows(`recipe_items?${params.toString()}`);
  if (!Array.isArray(rows) || rows.length === 1000) throw Object.assign(new Error("Menu Library KCAL coverage could not be resolved safely."), { statusCode: 503 });
  return rows;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, message: "Use the connected Neighborhood Rotation action to generate this menu." });
  }
  if (!sameOrigin(req) || !exactConnection(req.body || {})) {
    return res.status(404).json({ ok: false, message: "No menu template is connected to this Neighborhood Rotation." });
  }

  try {
    const weekStart = req.body.weekStart;
    const [rotation, source, ssmt] = await Promise.all([
      loadSubmittedRotationRecords(weekStart),
      fs.readFile(DAWSON_MENU_TEMPLATE.templatePath),
      storedWorkspace(),
    ]);
    const sourceHash = crypto.createHash("sha256").update(source).digest("hex");
    if (sourceHash !== DAWSON_MENU_TEMPLATE.sourceSha256) throw new Error("The authoritative Dawson menu template does not match its protected source identity.");
    const { records, source: selectionSource } = rotation;
    const header = records.find((record) => record?.["Record Type"] === "Rotation Header" && record?.Status === "Submitted");
    if (!header) return res.status(409).json({ ok: false, message: `Submit Dawson’s ${weekStart} rotation before generating the executive menu.` });
    const menuLibraryRows = await loadMenuLibraryCalories(records);
    const { items, diagnostics } = enrichDawsonMenuItems(records, ssmt.workspace, { district: req.body.district, cafe: req.body.cafe }, menuLibraryRows);
    if (!items.length) return res.status(409).json({ ok: false, message: "The submitted Dawson rotation has no menu selections to generate." });

    const zip = await JSZip.loadAsync(source);
    const sourceSlides = await Promise.all(Array.from({ length: 7 }, (_, index) => zip.file(`ppt/slides/slide${index + 1}.xml`)?.async("string")));
    assertDawsonAuthoritativeTemplate(sourceSlides);
    const slides = applyDawsonTemplateSelections(sourceSlides, items);
    slides.forEach((xml, index) => {
      const slidePath = `ppt/slides/slide${index + 1}.xml`;
      if (!zip.file(slidePath)) throw new Error(`The Dawson menu template is missing slide ${index + 1}.`);
      zip.file(slidePath, xml);
    });
    const output = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.setHeader("Content-Disposition", `attachment; filename="${dawsonOutputFileName(weekStart)}"`);
    res.setHeader("X-Menu-Template", DAWSON_MENU_TEMPLATE.id);
    res.setHeader("X-Menu-Template-SHA256", sourceHash);
    res.setHeader("X-Menu-Authority", "supplied-powerpoint-exact-ssmt-mrn");
    res.setHeader("X-Menu-Pricing-Area", diagnostics.pricingArea);
    res.setHeader("X-Menu-MRN-Matched", String(diagnostics.matched));
    res.setHeader("X-Menu-MRN-Unmatched", String(diagnostics.unmatched));
    res.setHeader("X-Menu-MRN-Ambiguous", String(diagnostics.ambiguous));
    res.setHeader("X-Menu-Price-Missing", String(diagnostics.missingPrice));
    res.setHeader("X-Menu-KCAL-Source", "menu-library-exact-mrn");
    res.setHeader("X-Menu-KCAL-Missing", String(diagnostics.missingCalories));
    res.setHeader("X-Menu-Selection-Source", selectionSource);
    return res.status(200).send(output);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ ok: false, message: error.message || "Dawson menu generation failed." });
  }
}
