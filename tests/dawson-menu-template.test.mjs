import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import test from "node:test";
import JSZip from "jszip/dist/jszip.min.js";
import dawsonMenuHandler from "../api/neighborhood-rotations/dawson-menu.js";
import {
  applyDawsonTemplateSelections,
  assertDawsonAuthoritativeTemplate,
  buildDawsonMenuItems,
  DAWSON_MENU_TEMPLATE,
  DAWSON_POC_SUBMITTED_ROTATION,
  dawsonOutputFileName,
  supportsDawsonMenuConnection,
} from "../api/neighborhood-rotations/dawson-menu-template.js";

function responseRecorder() {
  return { headers: {}, statusCode: 200, payload: null, setHeader(name, value) { this.headers[name] = value; }, status(value) { this.statusCode = value; return this; }, json(value) { this.payload = value; return this; }, send(value) { this.payload = value; return this; } };
}

async function sourceSlides() {
  const zip = await JSZip.loadAsync(await fs.readFile(DAWSON_MENU_TEMPLATE.templatePath));
  return Promise.all(Array.from({ length: 7 }, (_, index) => zip.file(`ppt/slides/slide${index + 1}.xml`).async("string")));
}

function withoutText(xml) { return xml.replace(/<a:t>[\s\S]*?<\/a:t>/g, "<a:t></a:t>"); }

function submitted(overrides = {}) {
  return {
    "Record Type": "Station Selection", Status: "Submitted", "Station Key": "grill", "Selection Type": "LTO",
    "Menu Item / Selection": "Test Burger", MRN: "123.4", "Enticing Description": "tested menu description",
    "Menu Item Sort Order": 1, "Slot Number": 1, Price: 12.34, Calories: 777, "Diet Tags": "V", ...overrides,
  };
}

test("new December Warehouse deck is the protected authoritative source with no SSMT enrichment", async () => {
  assert.equal(DAWSON_MENU_TEMPLATE.sourceFileId, "file_0000000078e881fd9d8e35108457828f");
  assert.equal(DAWSON_MENU_TEMPLATE.authority, "supplied-powerpoint");
  assert.equal(DAWSON_MENU_TEMPLATE.enrichment, "none");
  const source = await fs.readFile(DAWSON_MENU_TEMPLATE.templatePath);
  assert.equal(crypto.createHash("sha256").update(source).digest("hex"), DAWSON_MENU_TEMPLATE.sourceSha256);
  assert.equal(assertDawsonAuthoritativeTemplate(await sourceSlides()), true);
});

test("Dawson uses the authoritative deck from Dec 7 forward and rejects other connections", () => {
  assert.equal(supportsDawsonMenuConnection({ district: "North", cafe: "Dawson", weekStart: "2026-12-07" }), true);
  assert.equal(supportsDawsonMenuConnection({ district: "North", cafe: "Dawson", weekStart: "2026-12-14" }), true);
  assert.equal(supportsDawsonMenuConnection({ district: "North", cafe: "Dawson", weekStart: "2026-11-30" }), false);
  assert.equal(supportsDawsonMenuConnection({ district: "North", cafe: "Nessie", weekStart: "2026-12-07" }), false);
  assert.equal(dawsonOutputFileName("2026-12-07"), "Dawson-menu-December-7-11-2026.pptx");
});

test("menu endpoint rejects reads and unconnected rotations before loading data", async () => {
  const readResponse = responseRecorder();
  await dawsonMenuHandler({ method: "GET", headers: {} }, readResponse);
  assert.equal(readResponse.statusCode, 405);
  const wrongResponse = responseRecorder();
  await dawsonMenuHandler({ method: "POST", headers: { origin: "https://project-d8v25.vercel.app", host: "project-d8v25.vercel.app" }, body: { district: "North", cafe: "Dawson", weekStart: "2026-11-30" } }, wrongResponse);
  assert.equal(wrongResponse.statusCode, 404);
});

test("connected Dec 7 endpoint returns the authoritative deck without an SSMT dependency", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-key";
    globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
    const response = responseRecorder();
    await dawsonMenuHandler({ method: "POST", headers: { origin: "https://project-d8v25.vercel.app", host: "project-d8v25.vercel.app" }, body: { district: "North", cafe: "Dawson", weekStart: "2026-12-07" } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["X-Menu-Authority"], "supplied-powerpoint-no-ssmt-enrichment");
    assert.equal(response.headers["X-Menu-Template-SHA256"], DAWSON_MENU_TEMPLATE.sourceSha256);
    assert.match(response.headers["Content-Disposition"], /Dawson-menu-December-7-11-2026\.pptx/);
    const output = await JSZip.loadAsync(response.payload);
    const generated = await Promise.all(Array.from({ length: 7 }, (_, index) => output.file(`ppt/slides/slide${index + 1}.xml`).async("string")));
    const source = await sourceSlides();
    assert.deepEqual(generated, source);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  }
});

test("submitted rotation values are used directly and do not require an SSMT workspace", () => {
  const [item] = buildDawsonMenuItems([submitted()]);
  assert.deepEqual(item, { station: "grill", selectionType: "LTO", name: "Test Burger", mrn: "123.4", description: "tested menu description", sortOrder: 1, slotNumber: 1, price: 12.34, calories: 777, diet: "V" });
});

test("selected items replace text only while every fixed object and peripheral remains authored", async () => {
  const slides = await sourceSlides();
  const generated = applyDawsonTemplateSelections(slides, buildDawsonMenuItems([submitted()]));
  assert.match(generated[1], /Test Burger/);
  assert.match(generated[1], /tested menu description/);
  assert.match(generated[1], /777/);
  assert.match(generated[1], /\$12\.34/);
  for (const fixed of ["Santa Fe Black Bean Burger", "Ranch Dipping Sauce", "Monday – Friday", "Teriyaki Bacon Burger"]) assert.match(generated[1], new RegExp(fixed));
  assert.equal(withoutText(generated[1]), withoutText(slides[1]), "Only existing text nodes may change.");
  assert.equal(generated[0], slides[0]);
  assert.equal(generated[2], slides[2]);
  assert.equal(generated[3], slides[3]);
  assert.equal(generated[4], slides[4]);
  assert.equal(generated[5], slides[5]);
  assert.equal(generated[6], slides[6]);
});

test("the seventh authored slide preserves soup layout and updates only its mapped soup cell", async () => {
  const slides = await sourceSlides();
  const soupRows = [
    submitted({ "Station Key": "soup", "Selection Type": "LTO", "Menu Item / Selection": "Miso", "Enticing Description": "scallions", Calories: 70, Price: "", "Menu Item Sort Order": 1, "Diet Tags": "VN" }),
    submitted({ "Station Key": "soup", "Selection Type": "LTO", "Menu Item / Selection": "Test Soup", "Enticing Description": "herb garnish", Calories: 222, Price: "", "Menu Item Sort Order": 2, "Diet Tags": "V" }),
  ];
  const generated = applyDawsonTemplateSelections(slides, buildDawsonMenuItems(soupRows));
  assert.match(generated[6], /Miso/);
  assert.match(generated[6], /Test Soup/);
  assert.match(generated[6], /herb garnish/);
  assert.match(generated[6], /222/);
  assert.match(generated[6], /Cup/);
  assert.match(generated[6], /Bowl/);
  assert.equal(withoutText(generated[6]), withoutText(slides[6]));
  for (let index = 0; index < 6; index += 1) assert.equal(generated[index], slides[index]);
});

test("unselected slots retain the exact deck text and the current protected snapshot fits the template", async () => {
  const slides = await sourceSlides();
  const generated = applyDawsonTemplateSelections(slides, buildDawsonMenuItems(DAWSON_POC_SUBMITTED_ROTATION));
  assert.equal(generated.length, 7);
  for (let index = 0; index < slides.length; index += 1) assert.equal(withoutText(generated[index]), withoutText(slides[index]));
  assert.match(generated[0], /Turkey Pomegranate Burger/);
  assert.match(generated[2], /Enhancements/);
  assert.match(generated[3], /Quarter Chicken/);
  assert.match(generated[5], /Kachumber/);
  assert.match(generated[6], /Warehouse 345 Soup/);
});

test("authored items match by identity before saved sort order and retain unchanged rows", async () => {
  const slides = await sourceSlides();
  const generated = applyDawsonTemplateSelections(slides, buildDawsonMenuItems([
    submitted({ "Station Key": "carvery", "Selection Type": "Carvery Protein", "Menu Item / Selection": "Stuffed Squash", "Enticing Description": "", "Menu Item Sort Order": 1, Calories: "" }),
    submitted({ "Station Key": "carvery", "Selection Type": "Carvery Protein", "Menu Item / Selection": "Monster Meatloaf", "Enticing Description": "", "Menu Item Sort Order": 2, Calories: "" }),
  ]));
  assert.equal(generated[3], slides[3]);
});

test("a changed selected item must carry safe authored menu text", async () => {
  const slides = await sourceSlides();
  assert.throws(() => applyDawsonTemplateSelections(slides, buildDawsonMenuItems([submitted({ "Enticing Description": "" })])), /no saved Neighborhood Rotation description/i);
  assert.throws(() => applyDawsonTemplateSelections(slides, buildDawsonMenuItems([submitted({ Calories: "" })])), /no saved Neighborhood Rotation calories/i);
});
