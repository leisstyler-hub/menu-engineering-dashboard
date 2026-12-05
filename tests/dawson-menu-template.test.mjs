import assert from "node:assert/strict";
import test from "node:test";
import dawsonMenuHandler from "../api/neighborhood-rotations/dawson-menu.js";
import {
  buildDawsonMenuItems,
  buildDawsonSlideXml,
  DAWSON_MENU_TEMPLATE,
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
