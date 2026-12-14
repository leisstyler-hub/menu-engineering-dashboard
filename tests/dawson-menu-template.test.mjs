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
  enrichDawsonMenuItems,
  exactMenuLibraryCalories,
  exactSsmtItems,
  menuPricingArea,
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

function ssmtWorkspace(items = [], priceBook = []) {
  return { menus: [{ id: "menu", items }], modifierGroups: [], priceBook };
}

function ssmtItem(overrides = {}) {
  return { id: "item", label: "SSMT Burger", name: "SSMT Burger", mrn: "123.4", description: "SSMT verified description", calories: "888", priceSelectorId: "price", ...overrides };
}

test("new December Warehouse deck is the protected authoritative source with exact SSMT MRN enrichment", async () => {
  assert.equal(DAWSON_MENU_TEMPLATE.sourceFileId, "file_0000000078e881fd9d8e35108457828f");
  assert.equal(DAWSON_MENU_TEMPLATE.authority, "supplied-powerpoint");
  assert.equal(DAWSON_MENU_TEMPLATE.enrichment, "exact-ssmt-mrn-with-regional-pricing");
  const source = await fs.readFile(DAWSON_MENU_TEMPLATE.templatePath);
  assert.equal(crypto.createHash("sha256").update(source).digest("hex"), DAWSON_MENU_TEMPLATE.sourceSha256);
  assert.equal(assertDawsonAuthoritativeTemplate(await sourceSlides()), true);
});

test("pricing areas follow the unit mapping used by the platform", () => {
  assert.equal(menuPricingArea({ district: "North", cafe: "Dawson" }), "SEA");
  assert.equal(menuPricingArea({ district: "South", cafe: "Doppler" }), "SEA");
  assert.equal(menuPricingArea({ district: "East", cafe: "Sonic" }), "SEA");
  assert.equal(menuPricingArea({ district: "LAX", cafe: "LAX22" }), "LAX");
  assert.equal(menuPricingArea({ district: "LAX", cafe: "SNA3" }), "SNA");
  assert.equal(menuPricingArea({ district: "Unknown", cafe: "Unknown" }), "");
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

test("connected endpoint loads SSMT server-side and reports exact-MRN regional diagnostics", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  try {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-key";
    globalThis.fetch = async (url) => {
      const href = String(url);
      if (href.includes("record_id=eq.ssmt%7Cworkspace%7Ccurrent")) {
        return { ok: true, status: 200, json: async () => [{ record_payload: ssmtWorkspace([ssmtItem()], [{ id: "price", areas: { SEA: "14.25", LAX: "16.50" } }]) }] };
      }
      if (href.includes("recipe_items?")) {
        const query = new URL(href).searchParams;
        assert.equal(query.get("mrn"), 'in.("123.4")');
        assert.equal(query.get("visible_in_library"), "eq.true");
        assert.equal(query.get("select"), "mrn,calories");
        return { ok: true, status: 200, json: async () => [{ mrn: "123.4", calories: 321 }] };
      }
      return { ok: true, status: 200, json: async () => [{ record_payload: { "Record Type": "Rotation Header", Status: "Submitted" } }, { record_payload: submitted() }] };
    };
    const response = responseRecorder();
    await dawsonMenuHandler({ method: "POST", headers: { origin: "https://project-d8v25.vercel.app", host: "project-d8v25.vercel.app" }, body: { district: "North", cafe: "Dawson", weekStart: "2026-12-07" } }, response);
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["X-Menu-Authority"], "supplied-powerpoint-exact-ssmt-mrn");
    assert.equal(response.headers["X-Menu-Pricing-Area"], "SEA");
    assert.equal(response.headers["X-Menu-MRN-Matched"], "1");
    assert.equal(response.headers["X-Menu-MRN-Unmatched"], "0");
    assert.equal(response.headers["X-Menu-Template-SHA256"], DAWSON_MENU_TEMPLATE.sourceSha256);
    assert.match(response.headers["Content-Disposition"], /Dawson-menu-December-7-11-2026\.pptx/);
    const output = await JSZip.loadAsync(response.payload);
    const generated = await Promise.all(Array.from({ length: 7 }, (_, index) => output.file(`ppt/slides/slide${index + 1}.xml`).async("string")));
    assert.match(generated[1], /SSMT Burger/);
    assert.match(generated[1], /SSMT verified description/);
    assert.match(generated[1], /321/);
    assert.equal(response.headers["X-Menu-KCAL-Source"], "menu-library-exact-mrn");
    assert.match(generated[1], /\$14\.25/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  }
});

test("submitted rotation preserves exact MRN and operator name before server enrichment", () => {
  const [item] = buildDawsonMenuItems([submitted()]);
  assert.deepEqual(item, { station: "grill", selectionType: "LTO", name: "Test Burger", mrn: "123.4", description: "tested menu description", sortOrder: 1, slotNumber: 1, price: 12.34, calories: 777, diet: "V" });
});

test("exact MRN enrichment uses SSMT identity and the requested area price without a name fallback", () => {
  const workspace = ssmtWorkspace([ssmtItem()], [{ id: "price", areas: { SEA: "14.25", LAX: "16.50" } }]);
  const sea = enrichDawsonMenuItems([submitted({ "Menu Item / Selection": "Operator Alias" })], workspace, { district: "North", cafe: "Dawson" }, [{ mrn: "123.4", calories: 321 }]);
  assert.deepEqual(sea.items[0], {
    station: "grill", selectionType: "LTO", name: "SSMT Burger", mrn: "123.4", description: "SSMT verified description",
    sortOrder: 1, slotNumber: 1, price: 14.25, calories: 321, diet: "V", caloriesDisplay: "321", priceDisplay: "$14.25", ssmtMatch: "exact-mrn",
  });
  assert.deepEqual(sea.diagnostics, { pricingArea: "SEA", matched: 1, unmatched: 0, ambiguous: 0, missingPrice: 0, missingDescription: 0, missingCalories: 0 });
  const lax = enrichDawsonMenuItems([submitted()], workspace, { district: "LAX", cafe: "LAX22" });
  assert.equal(lax.items[0].price, 16.5);
  assert.equal(lax.diagnostics.pricingArea, "LAX");
  const wrongMrn = enrichDawsonMenuItems([submitted({ MRN: "123.40" })], workspace, { district: "North", cafe: "Dawson" });
  assert.equal(wrongMrn.items[0].ssmtMatch, "unmatched", "MRNs are exact strings, not numeric aliases.");
});

test("Menu Library KCAL requires one complete exact MRN value and ignores SSMT calories", () => {
  const workspace = ssmtWorkspace([ssmtItem({ calories: "999" })], [{ id: "price", areas: { SEA: "14.25" } }]);
  const rotation = [submitted()];
  const missing = enrichDawsonMenuItems(rotation, workspace, undefined, [{ mrn: "123.40", calories: 321 }]);
  assert.equal(missing.items[0].caloriesDisplay, "KCALS");
  assert.equal(missing.items[0].name, "SSMT Burger");
  assert.equal(missing.items[0].priceDisplay, "$14.25");
  assert.equal(exactMenuLibraryCalories([{ mrn: "123.4", calories: 321 }, { mrn: "123.4", calories: 322 }], ["123.4"]).get("123.4"), null);
  assert.equal(exactMenuLibraryCalories([{ mrn: "123.4", calories: 0 }], ["123.4"]).get("123.4"), 0);
});

test("missing or ambiguous MRNs keep the operator name and use visible placeholders", () => {
  const conflict = ssmtWorkspace([
    ssmtItem({ label: "First identity", name: "First identity" }),
    ssmtItem({ id: "other", label: "Second identity", name: "Second identity" }),
  ], [{ id: "price", areas: { SEA: "14.25" } }]);
  const ambiguous = exactSsmtItems(conflict, ["123.4"], "SEA").get("123.4");
  assert.equal(ambiguous.ambiguous, true);
  const result = enrichDawsonMenuItems([submitted({ "Menu Item / Selection": "Operator Burger" })], conflict, { district: "North", cafe: "Dawson" });
  assert.equal(result.items[0].name, "Operator Burger");
  assert.equal(result.items[0].description, "ENTER DESCRIPTION HERE");
  assert.equal(result.items[0].caloriesDisplay, "KCALS");
  assert.equal(result.items[0].priceDisplay, "PRICE");
  assert.equal(result.diagnostics.unmatched, 1);
  assert.equal(result.diagnostics.ambiguous, 1);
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

test("both visible Grill special rows are editable", async () => {
  const slides = await sourceSlides();
  const generated = applyDawsonTemplateSelections(slides, buildDawsonMenuItems([
    submitted({ "Menu Item / Selection": "First Visible Special", "Menu Item Sort Order": 1 }),
    submitted({ "Menu Item / Selection": "Second Visible Special", MRN: "555", "Menu Item Sort Order": 2 }),
  ]));
  assert.match(generated[1], /First Visible Special/);
  assert.match(generated[1], /Second Visible Special/);
  assert.equal(withoutText(generated[1]), withoutText(slides[1]));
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

test("authored items match by identity before saved sort order", async () => {
  const slides = await sourceSlides();
  const generated = applyDawsonTemplateSelections(slides, buildDawsonMenuItems([
    submitted({ "Station Key": "carvery", "Selection Type": "Carvery Protein", "Menu Item / Selection": "Stuffed Squash", "Enticing Description": "", "Menu Item Sort Order": 1, Calories: "" }),
    submitted({ "Station Key": "carvery", "Selection Type": "Carvery Protein", "Menu Item / Selection": "Monster Meatloaf", "Enticing Description": "", "Menu Item Sort Order": 2, Calories: "" }),
  ]));
  assert.match(generated[3], /Stuffed Squash/);
  assert.match(generated[3], /Monster Meatloaf/);
  assert.equal(withoutText(generated[3]), withoutText(slides[3]));
});

test("a changed selected item without a verified MRN receives the approved placeholders", async () => {
  const slides = await sourceSlides();
  const { items } = enrichDawsonMenuItems([submitted({ MRN: "", "Menu Item / Selection": "Operator Special" })], ssmtWorkspace(), { district: "North", cafe: "Dawson" });
  const generated = applyDawsonTemplateSelections(slides, items);
  assert.match(generated[1], /Operator Special/);
  assert.match(generated[1], /ENTER DESCRIPTION HERE/);
  assert.match(generated[1], /KCALS/);
  assert.match(generated[1], /PRICE/);
  assert.equal(withoutText(generated[1]), withoutText(slides[1]));
});
