import assert from "node:assert/strict";
import {
  buildOrderRecord,
  emptyBreakfastOrder,
  emptyDeliOrder,
  emptyFreshFiveOrder,
} from "../src/features/commissary-ordering/commissaryModel.js";
import { BREAKFAST_ORDERING_PROGRAM } from "../src/features/commissary-ordering/breakfastCatalog.js";
import { FRESH_FIVE_ITEMS, FRESH_FIVE_ORDER_VERSION } from "../src/features/commissary-ordering/freshFiveCatalog.js";
import { buildRoxanneDawsonProjection, normalizeRoxanneDawsonOrder } from "../src/features/commissary-ordering/roxanneDawsonProjection.js";
import { buildRoxanneCricketSoupProjection, normalizeRoxanneFlatbreadOrder, normalizeRoxanneSoupOrder } from "../src/features/commissary-ordering/roxanneCricketPrograms.js";
import { commissaryWriteValidation } from "../api/storage/records.js";

const baseUrl = String(process.argv.slice(2).find((value) => !value.startsWith("--")) || process.env.APP_BASE_URL || "https://project-d8v25.vercel.app").replace(/\/$/, "");
const weekStart = "2026-12-07";
const delivery = (friday, monday, wednesday) => ({ friday, monday, wednesday });

const jsonFetch = async (path, options) => {
  const response = await fetch(`${baseUrl}${path}`, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) throw new Error(`${response.status} ${payload.message || path}`);
  return payload;
};

const [orderPayload, rotationPayload] = await Promise.all([
  jsonFetch("/api/storage/records?tool=commissaryOrders&includeHidden=1"),
  jsonFetch("/api/storage/records?tool=rotation&includeHidden=1"),
]);
const orders = orderPayload.records || [];
const rotations = rotationPayload.records || [];
const existing = (cafe) => orders.find((record) => record["Record ID"] === `commissaryOrder|${cafe.toLowerCase()}|${weekStart}`);

const breakfastByMrn = new Map(BREAKFAST_ORDERING_PROGRAM.items.map((item) => [item.mrn, item]));
const breakfastOrder = (base, rows) => {
  const order = structuredClone(base || emptyBreakfastOrder());
  order.selections = rows.map(([mrn]) => breakfastByMrn.get(mrn).id);
  order.items = {};
  for (const [mrn, quantities, itemWasteCost] of rows) {
    const item = breakfastByMrn.get(mrn);
    order.quantities[item.id] = quantities;
    order.items[item.id] = { id: item.id, menu: BREAKFAST_ORDERING_PROGRAM.menu, mrn, item: item.name, portion: item.portion, itemWasteCost };
  }
  return order;
};

const deliOrder = (base, rows) => {
  const order = structuredClone(base || emptyDeliOrder(weekStart));
  for (const [mrn, name, quantities, itemWasteCost] of rows) {
    order.quantities[mrn] = quantities;
    order.items[mrn] = { mrn, item: name, portion: "1 each", itemWasteCost };
  }
  return order;
};

const freshFiveByMrn = new Map(FRESH_FIVE_ITEMS.map((item) => [item.mrn, item]));
const freshFiveOrder = (base, rows) => {
  const order = structuredClone(base || emptyFreshFiveOrder("Brazil Coffee", weekStart));
  order.version = FRESH_FIVE_ORDER_VERSION;
  for (const [mrn, quantities] of rows) {
    const item = freshFiveByMrn.get(mrn);
    assert(item, `Fresh Five MRN ${mrn} is missing.`);
    order.items[item.id] = item;
    order.quantities[item.id] = quantities;
  }
  return order;
};

const soupOrder = (cafe, base, quantitiesByMrn) => {
  const projection = buildRoxanneCricketSoupProjection(rotations, weekStart, cafe);
  assert(projection?.items?.length === 10, `${cafe} requires ten submitted Cricket soup slots.`);
  const order = normalizeRoxanneSoupOrder(base, projection);
  for (const item of Object.values(order.items)) {
    const quantity = quantitiesByMrn[item.mrn];
    if (quantity !== undefined) order.quantities[item.id][item.delivery] = quantity;
  }
  return order;
};

const brazilExisting = existing("Brazil Coffee");
const brazil = buildOrderRecord({
  cafe: "Brazil Coffee",
  weekStart,
  quantities: brazilExisting?.quantities,
  grill: brazilExisting?.grill,
  global: brazilExisting?.global,
  dailyGlobal: brazilExisting?.dailyGlobal,
  breakfast: breakfastOrder(brazilExisting?.breakfast, [
    ["9308.16", delivery(4, 6, 4), 2.18],
    ["17350.24", delivery(5, 8, 6), 2.88],
    ["9308.17", delivery(3, 6, 4), 2.08],
  ]),
  deli: deliOrder(brazilExisting?.deli, [
    ["129693.5", "Shrimp Salad Sandwich", delivery(4, 8, 6), 2.33],
    ["85656.3", "Southwest Grilled Chicken Wrap", delivery(0, 0, 0), 2.82],
    ["9282.7", "Buffalo Chicken Wrap", delivery(4, 8, 8), 3.07],
    ["174951", "Mediterranean Sandwich", delivery(0, 0, 0), 2.81],
    ["104208.27", "Caprese Chicken On Telera", delivery(4, 8, 8), 3.10],
    ["134036.4", "Charred Eggplant, Shaved Parmesan, Arugula, Smoky Romesco On Rustico Ciabatta", delivery(4, 6, 6), 1.30],
  ]),
  freshFive: freshFiveOrder(brazilExisting?.freshFive, [
    ["83821.10", delivery(4, 8, 8)],
    ["78426.3", delivery(2, 4, 4)],
  ]),
  roxanneSoup: soupOrder("Brazil Coffee", brazilExisting?.roxanneSoup, {
    "213068": 1, "207678": 1, "3502": 1, "175213": 1, "163498": 1,
    "3506": 1, "4465": 1, "180689": 1, "3501": 1, "13840": 1,
  }),
  roxanneFlatbreads: brazilExisting?.roxanneFlatbreads,
  roxanneDawson: brazilExisting?.roxanneDawson,
  freshFiveExisting: brazilExisting?.freshFive,
  now: new Date(),
});

const roxanneExisting = existing("Roxanne Coffee");
const roxanneProjection = buildRoxanneDawsonProjection(rotations, weekStart);
assert(roxanneProjection, "Dawson must submit the 12/7 rotation before Roxanne composed salads can be ordered.");
const roxanneDawson = normalizeRoxanneDawsonOrder(roxanneExisting?.roxanneDawson, roxanneProjection);
for (const item of Object.values(roxanneDawson.items)) {
  if (item.source === "composedSalad") roxanneDawson.quantities[item.id] = delivery(3, 6, 6);
}
const roxanneFlatbreads = normalizeRoxanneFlatbreadOrder(roxanneExisting?.roxanneFlatbreads, weekStart);
for (const id of Object.keys(roxanneFlatbreads.items)) roxanneFlatbreads.quantities[id] = delivery(5, 5, 0);

const roxanne = buildOrderRecord({
  cafe: "Roxanne Coffee",
  weekStart,
  quantities: roxanneExisting?.quantities,
  grill: roxanneExisting?.grill,
  global: roxanneExisting?.global,
  dailyGlobal: roxanneExisting?.dailyGlobal,
  breakfast: roxanneExisting?.breakfast,
  deli: deliOrder(roxanneExisting?.deli, [
    ["129693.5", "Shrimp Salad Sandwich", delivery(4, 7, 7), 2.33],
    ["85656.3", "Southwest Grilled Chicken Wrap", delivery(4, 7, 7), 2.82],
    ["9282.7", "Buffalo Chicken Wrap", delivery(4, 7, 7), 3.07],
    ["134036.4", "Charred Eggplant, Shaved Parmesan, Arugula, Smoky Romesco On Rustico Ciabatta", delivery(4, 7, 7), 1.30],
  ]),
  freshFive: freshFiveOrder(roxanneExisting?.freshFive, [
    ["83821.10", delivery(5, 10, 10)],
    ["78426.3", delivery(4, 8, 8)],
  ]),
  roxanneSoup: soupOrder("Roxanne Coffee", roxanneExisting?.roxanneSoup, Object.fromEntries([
    ["213068", 1.5], ["207678", 1], ["3502", 1.5], ["175213", 1], ["163498", 1.5],
    ["3506", 1], ["4465", 1.5], ["180689", 1], ["3501", 1.5], ["13840", 1],
  ])),
  roxanneFlatbreads,
  roxanneDawson,
  now: new Date(),
});

for (const record of [brazil, roxanne]) {
  assert.equal(commissaryWriteValidation([record], { tool: "commissaryOrders" }), "", `${record.cafe} must pass server validation.`);
}

if (process.argv.includes("--dry-run")) {
  console.log(JSON.stringify({ ok: true, dryRun: true, records: [brazil, roxanne].map(({ cafe, weekStart: week }) => ({ cafe, weekStart: week })) }, null, 2));
  process.exit(0);
}

for (const record of [brazil, roxanne]) {
  await jsonFetch("/api/storage/records", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "upsertRecords", records: [record], context: { tool: "commissaryOrders" } }),
  });
}

const readback = await jsonFetch("/api/storage/records?tool=commissaryOrders&includeHidden=1");
const saved = ["Brazil Coffee", "Roxanne Coffee"].map((cafe) => readback.records.find((record) => record["Record ID"] === `commissaryOrder|${cafe.toLowerCase()}|${weekStart}`));
assert(saved.every(Boolean), "Both saved records must read back from shared storage.");
assert.equal(saved[0].roxanneSoup.quantities[Object.keys(saved[0].roxanneSoup.items).find((id) => saved[0].roxanneSoup.items[id].mrn === "163498")].monday, 1);
assert.equal(saved[1].freshFive.quantities["fresh-five|83821.10"].monday, 10);
assert.equal(saved[1].deli.quantities["9282.7"].wednesday, 7);
console.log(JSON.stringify({ ok: true, saved: saved.map((record) => ({ id: record["Record ID"], updatedAt: record.updatedAt })) }, null, 2));
