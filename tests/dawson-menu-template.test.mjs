import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import JSZip from "jszip/dist/jszip.min.js";
import dawsonMenuHandler from "../api/neighborhood-rotations/dawson-menu.js";
import { service } from "../lib/ssmtServer.js";
import {
  assertDawsonTemplatePriceEvidence,
  buildDawsonMenuItems,
  buildDawsonSlideXml,
  buildDawsonTemplatePricedItems,
  DAWSON_MENU_TEMPLATE,
  DAWSON_POC_SUBMITTED_ROTATION,
  exactSsmtMatches,
} from "../api/neighborhood-rotations/dawson-menu-template.js";

function responseRecorder() {
  return {
    headers: {},
    statusCode: 200,
    payload: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.payload = value; return this; },
    send(value) { this.payload = value; return this; },
  };
}

function record(overrides = {}) {
  return {
    "Record Type": "Station Selection",
    Status: "Submitted",
    "Station Key": "grill",
    "Selection Type": "Location Spotlight",
    "Menu Item / Selection": "Exact Sandwich",
    MRN: "123.4",
    "Enticing Description": "saved Dawson description",
    "Menu Item Sort Order": 1,
    Price: 99,
    ...overrides,
  };
}

function workspace({ prices = [{ id: "price-a", areas: { SEA: 12.5 } }], items = [{ id: "item-a", label: "Exact Sandwich", mrn: "123.4", priceSelectorId: "price-a", description: "SSMT description" }] } = {}) {
  return { priceBook: prices, menus: [{ id: "menu-a", items }], modifierGroups: [] };
}

test("Dawson template metadata is server-only and connected to one exact rotation", () => {
  assert.equal(DAWSON_MENU_TEMPLATE.visibility, "server-only");
  assert.deepEqual(DAWSON_MENU_TEMPLATE.connection, { district: "North", cafe: "Dawson", weekStart: "2026-12-07" });
  assert.equal(DAWSON_MENU_TEMPLATE.sourceFileId, "file_00000000be1c81fd932d7b1210229671");
});

test("menu endpoint rejects direct reads and every non-connected rotation before loading data", async () => {
  const readResponse = responseRecorder();
  await dawsonMenuHandler({ method: "GET", headers: {} }, readResponse);
  assert.equal(readResponse.statusCode, 405);
  assert.equal(readResponse.headers.Allow, "POST");

  const wrongRotationResponse = responseRecorder();
  await dawsonMenuHandler({
    method: "POST",
    headers: { origin: "https://project-d8v25.vercel.app", host: "project-d8v25.vercel.app" },
    body: { district: "North", cafe: "Dawson", weekStart: "2026-12-14" },
  }, wrongRotationResponse);
  assert.equal(wrongRotationResponse.statusCode, 404);
});

test("shared service honors a caller-specific timeout signal without changing its default contract", async () => {
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const signal = new AbortController().signal;
  try {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-only-key";
    globalThis.fetch = async (_url, options) => {
      assert.equal(options.signal, signal);
      return { ok: true, json: async () => [] };
    };
    assert.deepEqual(await service("app_records?limit=1", { signal }), []);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
  }
});

test("exact MRN matching uses one active SSMT SEA price and never the saved rotation price", () => {
  const [item] = buildDawsonMenuItems([record()], workspace());
  assert.equal(item.seaPrice, 12.5);
  assert.notEqual(item.seaPrice, 99);
  assert.equal(item.description, "saved Dawson description");
});

test("missing MRNs and ambiguous exact-MRN SSMT prices remain unpriced", () => {
  const noMrn = buildDawsonMenuItems([record({ MRN: "—" })], workspace())[0];
  assert.equal(noMrn.seaPrice, null);

  const ambiguous = exactSsmtMatches(workspace({
    prices: [
      { id: "price-a", areas: { SEA: 12.5 } },
      { id: "price-b", areas: { SEA: 13.25 } },
    ],
    items: [
      { label: "Exact Sandwich", mrn: "123.4", priceSelectorId: "price-a" },
      { label: "Exact Sandwich", mrn: "123.4", priceSelectorId: "price-b" },
    ],
  }), ["123.4"]);
  assert.equal(ambiguous.priceByMrn.get("123.4"), null);
});

test("placeholder descriptions use one exact-name SSMT description without creating a price match", () => {
  const [item] = buildDawsonMenuItems([
    record({ MRN: "—", "Enticing Description": "Imported from Week at a Glance report. Match to MenuWorks database for full cost, description, and allergen detail." }),
  ], workspace());
  assert.equal(item.description, "SSMT description");
  assert.equal(item.seaPrice, null);
});

test("proof-of-concept pricing comes from the supplied template price points without an SSMT workspace", () => {
  const items = buildDawsonTemplatePricedItems([
    record({ "Menu Item / Selection": "Blackened Steelhead Sandwich", MRN: "78211.2" }),
    record({ "Station Key": "freshFive", "Menu Item / Selection": "Blackened Chicken Caesar Wrap", MRN: "9268.7" }),
    record({ "Station Key": "carvery", "Menu Item / Selection": "Stuffed Squash", MRN: "—" }),
  ]);
  assert.deepEqual(Object.fromEntries(items.map(({ name, seaPrice }) => [name, seaPrice])), {
    "Blackened Steelhead Sandwich": 10.75,
    "Stuffed Squash": 2.55,
    "Blackened Chicken Caesar Wrap": 5,
  });
  const summary = buildDawsonSlideXml(items, "December 7–11, 2026", "template-proof")[5];
  assert.match(summary, /prices from the supplied Warehouse template/);
  assert.doesNotMatch(summary, /exact SSMT SEA prices/);
  assert.doesNotMatch(summary, /SEA-priced/);
  assert.match(summary, /priced/);
});

test("the bundled source deck still contains every proof-of-concept price point", async () => {
  const zip = await JSZip.loadAsync(await fs.readFile(DAWSON_MENU_TEMPLATE.templatePath));
  const slides = await Promise.all(Array.from({ length: 6 }, (_, index) => zip.file(`ppt/slides/slide${index + 1}.xml`).async("string")));
  assert.equal(assertDawsonTemplatePriceEvidence(slides), true);
});

test("the protected proof-of-concept snapshot preserves all 19 Dawson selections", () => {
  const items = buildDawsonTemplatePricedItems(DAWSON_POC_SUBMITTED_ROTATION);
  assert.equal(items.length, 19);
  assert.equal(items.every((item) => item.seaPrice != null && item.description !== "Description pending verified source match."), true);
  assert.deepEqual(items.filter((item) => item.station === "global").map((item) => item.name), [
    "Chicken Palak Plate", "Matar Paneer Plate", "Grilled Naan", "Jeera Rice", "Spinach Dal", "Punjabi Rajma",
  ]);
});

test("six template slides contain generated Dawson content and exact-price disclosure", () => {
  const items = buildDawsonMenuItems([record()], workspace());
  const slides = buildDawsonSlideXml(items);
  assert.equal(slides.length, 6);
  assert.match(slides[0], /Exact Sandwich/);
  assert.match(slides[0], /\$12\.50/);
  assert.match(slides[5], /1 exact SSMT SEA prices/);
  assert.match(slides[5], /0 selections without a verified MRN remain unpriced/);
  assert.doesNotMatch(slides.join("\n"), /Santa Fe Black Bean Burger|Jambalaya Plate|Yellow Curry Tofu/i);
});
