import { commissaryItemMapForCafeWeek } from "./commissaryCatalog.js";
import { addDays, dailyGlobalDeliveryScheduleForServiceDay, deliveryDateForWeek, serviceDateLabel } from "./commissaryModel.js";
import { commissaryHubFor } from "./commissaryRouting.js";
import { COMMISSARY_TEST_WEEK_DELIVERIES, isCommissaryTestWeek } from "./commissaryTestWeek.js";
import { usesRoxanneSameDayDelivery } from "./roxanneDailyDelivery.js";
import { buildOrderReceiptPdfBytes, downloadPdf } from "./commissaryPackout.js";

const DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const GROUPS = { friday: [0], monday: [1, 2], wednesday: [3, 4] };
const title = (word = "") => word.charAt(0).toUpperCase() + word.slice(1);

export function buildOrderReceipt(record) {
  const { cafe, weekStart, updatedAt } = record || {};
  if (!cafe || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart || "") || !Number.isFinite(Date.parse(updatedAt))) {
    throw new Error("The server did not confirm the cafe, service week, and save time.");
  }
  const rows = [];
  const daily = (day) => {
    const index = DAYS.indexOf(day.replace("-service", ""));
    return index < 0 ? day : `Service ${addDays(weekStart, index)}`;
  };
  const datedDelivery = (station, day, item) => {
    const stationKey = { "Salad Bar": "saladBar", Grill: "grill", Deli: "deli", Global: "global", Breakfast: "breakfast", Soup: "soups", Flatbreads: "flatbreads", "Fresh Five": "freshFive", "Composed Salads": "composedSalads" }[station];
    const popup = station.startsWith("Dawson ");
    const sameDay = popup && item?.sameDay;
    if (sameDay) return `Same-day delivery / ${daily(day)}`;
    if (isCommissaryTestWeek(weekStart)) {
      const slot = COMMISSARY_TEST_WEEK_DELIVERIES.find(({ key }) => key === day);
      if (slot) return `Delivery ${addDays(weekStart, slot.deliveryOffset)} / ${serviceDateLabel(weekStart, [slot.serviceOffset])}`;
    }
    if (!GROUPS[day]) return `Delivery ${deliveryDateForWeek(weekStart, day)} (${day})`;
    const hub = popup ? "Dawson" : commissaryHubFor(cafe, stationKey, weekStart);
    return `Delivery ${deliveryDateForWeek(weekStart, day, hub)} / ${serviceDateLabel(weekStart, GROUPS[day])}`;
  };
  const add = (station, key, item, quantity, schedule, unit) => {
    if (!Number.isFinite(Number(quantity)) || Number(quantity) <= 0) return;
    rows.push({ station, name: item?.item || item?.name || key, mrn: item?.mrn || "", quantity: Number(quantity), schedule, unit: item?.orderUnit || unit });
  };
  const matrix = (station, group, unit, schedule = (day, item) => datedDelivery(station, day, item)) => {
    for (const [key, days] of Object.entries(group?.quantities || {})) {
      const item = group?.items?.[key];
      for (const [day, quantity] of Object.entries(days || {})) add(station, key, item, quantity, schedule(day, item), unit);
    }
  };
  const saladItems = Object.fromEntries(commissaryItemMapForCafeWeek(cafe, weekStart, record.quantities));
  if (Number(record.orderUnitVersion ?? 1) === 1) {
    for (const [key, item] of Object.entries(saladItems)) {
      if (item.legacyOrderUnit) saladItems[key] = { ...item, orderUnit: item.legacyOrderUnit };
    }
  }
  matrix("Salad Bar", { items: saladItems, quantities: record.quantities }, "order unit");
  matrix("Grill", record.grill?.core, "portion");
  matrix("Grill", record.grill, "sandwich");
  matrix("Deli", record.deli, "sandwich");
  matrix("Global", record.global, "portion");
  matrix("Breakfast", record.breakfast, "item");
  matrix("Soup", record.roxanneSoup, "6 qt bain", (day, item) => item?.serviceDay
    ? `${usesRoxanneSameDayDelivery(cafe, weekStart) ? "Same-day delivery / " : `Delivery ${deliveryDateForWeek(weekStart, day, "Cricket")} / `}${daily(item.serviceDay)}`
    : datedDelivery("Soup", day, item));
  matrix("Flatbreads", record.roxanneFlatbreads, "flatbread");
  for (const [key, quantities] of Object.entries(record.roxanneDawson?.quantities || {})) {
    const item = record.roxanneDawson.items?.[key];
    const salad = item?.source === "composedSalad";
    const station = salad ? "Dawson Composed Salads" : "Dawson Pop-Up";
    const schedule = (day) => !salad && !item?.sameDay && day === "wednesday"
      ? `Delivery ${deliveryDateForWeek(weekStart, day)} / ${serviceDateLabel(weekStart, [3])}`
      : datedDelivery(station, day, item);
    matrix(station, { items: { [key]: item }, quantities: { [key]: quantities } }, salad ? "finished salad" : "item", schedule);
  }
  matrix("Composed Salads", record.composedSalads, "finished salad");
  const freshFive = record.freshFive;
  for (const [key, quantities] of Object.entries(freshFive?.quantities || {})) {
    const item = freshFive.items?.[key];
    const unit = item?.family === "sandwich" ? "sandwich" : "finished salad";
    const serviceQuantities = freshFive.serviceDayQuantities?.[key];
    const byService = Object.values(serviceQuantities || {}).some((quantity) => Number(quantity) > 0);
    matrix("Fresh Five", { items: { [key]: item }, quantities: { [key]: byService ? serviceQuantities : quantities } }, unit,
      (day, selected) => byService ? `${usesRoxanneSameDayDelivery(cafe, weekStart) ? "Same-day delivery / " : ""}${daily(day)}` : datedDelivery("Fresh Five", day, selected));
  }
  for (const [key, quantity] of Object.entries(record.everestComposedSalads?.quantities || {})) {
    const item = record.everestComposedSalads?.items?.[key];
    add("Everest Composed Salads", key, item, quantity, daily(item?.day || key.split("|")[0]), "finished salad");
  }
  const global = record.dailyGlobal;
  const globalSchedule = (day) => {
    const index = DAYS.indexOf(day);
    if (index < 0) return day;
    const schedule = dailyGlobalDeliveryScheduleForServiceDay(weekStart, index, cafe);
    return `Delivery ${schedule.deliveryDate} / Service ${schedule.serviceDate}`;
  };
  for (const [day, meals] of Object.entries(global?.quantities || {})) {
    for (const [meal, proteins] of Object.entries(meals || {})) {
      for (const [type, quantity] of Object.entries(proteins || {})) {
        const key = `${day}|${type}`;
        add("Daily Global", key, global.items?.[key], quantity, `${globalSchedule(day)} - ${title(meal)}`, "plate");
      }
    }
  }
  for (const [day, sides] of Object.entries(global?.componentQuantities || {})) {
    for (const [id, quantity] of Object.entries(sides || {})) {
      const key = `${day}|${id}`;
      add("Daily Global Sides", key, global.componentItems?.[key], quantity, globalSchedule(day), "portion");
    }
  }
  for (const build of Object.values(global?.builds || {})) matrix("Daily Global", build, "portion", globalSchedule);

  return { cafe, weekStart, weekEnd: addDays(weekStart, 4), updatedAt, rows, globalWeekOptOut: record.globalWeekOptOut === true };
}

export function downloadOrderReceipt(record) {
  const receipt = buildOrderReceipt(record);
  const stamp = new Date(receipt.updatedAt).toISOString().replace(/[:.]/g, "-");
  downloadPdf(buildOrderReceiptPdfBytes(receipt), `${receipt.cafe.replace(/[^a-z0-9 -]/gi, "-")} Order Receipt ${receipt.weekStart} ${stamp}.pdf`);
}
