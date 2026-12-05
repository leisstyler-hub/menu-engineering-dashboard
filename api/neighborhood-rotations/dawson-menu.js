import fs from "node:fs/promises";
import JSZip from "jszip/dist/jszip.min.js";
import { service } from "../../lib/ssmtServer.js";
import { assertDawsonTemplatePriceEvidence, buildDawsonSlideXml, buildDawsonTemplatePricedItems, DAWSON_MENU_TEMPLATE, DAWSON_POC_SUBMITTED_ROTATION } from "./dawson-menu-template.js";

function sameOrigin(req) {
  try {
    const origin = new URL(String(req.headers?.origin || ""));
    return origin.host === String(req.headers?.host || "");
  } catch {
    return false;
  }
}

function exactConnection(body = {}) {
  const expected = DAWSON_MENU_TEMPLATE.connection;
  return body?.district === expected.district && body?.cafe === expected.cafe && body?.weekStart === expected.weekStart;
}

async function loadSubmittedRotationRecords() {
  const { district, cafe, weekStart } = DAWSON_MENU_TEMPLATE.connection;
  const parentId = `rotation|${weekStart}|${district}|${cafe}`;
  const params = new URLSearchParams({
    select: "record_id,record_payload",
    record_id: `like.${parentId}*`,
    limit: "100",
  });
  try {
    const rows = await service(`app_records?${params.toString()}`, { signal: AbortSignal.timeout(3500) });
    return { records: (rows || []).map((row) => row.record_payload).filter(Boolean), source: "submitted-rotation" };
  } catch (error) {
    if (error?.statusCode !== 503 && error?.name !== "TimeoutError") throw error;
    return { records: DAWSON_POC_SUBMITTED_ROTATION, source: "protected-proof-of-concept-snapshot" };
  }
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
    const [rotation, source] = await Promise.all([
      loadSubmittedRotationRecords(),
      fs.readFile(DAWSON_MENU_TEMPLATE.templatePath),
    ]);
    const { records, source: selectionSource } = rotation;
    const header = records.find((record) => record?.["Record Type"] === "Rotation Header" && record?.Status === "Submitted");
    if (!header) return res.status(409).json({ ok: false, message: "Submit Dawson’s December 7 rotation before generating the executive menu." });
    const items = buildDawsonTemplatePricedItems(records);
    if (!items.length) return res.status(409).json({ ok: false, message: "The submitted Dawson rotation has no menu selections to generate." });

    const zip = await JSZip.loadAsync(source);
    const sourceSlides = await Promise.all(Array.from({ length: 6 }, (_, index) => zip.file(`ppt/slides/slide${index + 1}.xml`)?.async("string")));
    assertDawsonTemplatePriceEvidence(sourceSlides);
    const slides = buildDawsonSlideXml(items, "December 7–11, 2026", "template-proof");
    slides.forEach((xml, index) => {
      const slidePath = `ppt/slides/slide${index + 1}.xml`;
      if (!zip.file(slidePath)) throw new Error(`The Dawson menu template is missing slide ${index + 1}.`);
      zip.file(slidePath, xml);
    });
    const output = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 6 } });
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.setHeader("Content-Disposition", 'attachment; filename="Dawson-menu-December-7-11-2026.pptx"');
    res.setHeader("X-Menu-Template", DAWSON_MENU_TEMPLATE.id);
    res.setHeader("X-Menu-Price-Coverage", `${items.filter((item) => item.seaPrice != null).length}/${items.length}`);
    res.setHeader("X-Menu-Price-Source", "supplied-warehouse-template-proof-of-concept");
    res.setHeader("X-Menu-Selection-Source", selectionSource);
    return res.status(200).send(output);
  } catch (error) {
    return res.status(error.statusCode || 500).json({ ok: false, message: error.message || "Dawson menu generation failed." });
  }
}
