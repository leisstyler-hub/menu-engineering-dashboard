export const COMPOSED_SALAD_ORDER_VERSION = 1;
export const COMPOSED_SALAD_EFFECTIVE_WEEK = "2026-12-07";

const rows = [
  ["191050", "Garden Salad", 2.9879],
  ["68234.19", "Kale Caesar", null],
  ["114287.3", "Baja Crunch", 3.9562],
  ["11242.7", "Greek Grain", 2.8558],
  ["191052", "BBQ Chop", 2.6468],
  ["102917.4", "Green Goddess", 6.2213],
  ["191153", "Sesame Miso", 2.9276],
  ["8374.6", "Classic Cobb", 4.9889],
];

export const COMPOSED_SALAD_ITEMS = Object.freeze(rows.map(([mrn, name, itemWasteCost]) => Object.freeze({
  id: `composed-salad|${mrn}`,
  menu: "AMZ: Cafe Express Curated Salads",
  station: "Salad Bar",
  mrn,
  name,
  portion: "1 serving(s)",
  orderUnit: "finished salad",
  itemWasteCost,
  costStatus: Number(itemWasteCost) > 0 ? "definitive" : "needs-review",
})));

const byMrn = new Map(COMPOSED_SALAD_ITEMS.map((item) => [item.mrn, item]));
const week = (number, mrns) => Object.freeze({ week: number, items: Object.freeze(mrns.map((mrn) => byMrn.get(mrn)).filter(Boolean)) });

export const COMPOSED_SALAD_PROGRAM = Object.freeze({
  key: "eastside-composed-salads",
  anchorWeekStart: "2026-11-30",
  effectiveWeek: COMPOSED_SALAD_EFFECTIVE_WEEK,
  cycleLengthWeeks: 6,
  eligibleCafes: Object.freeze(["Blueshift", "Grace", "Astra"]),
  prepHub: "Sonic",
  cycleWeeks: Object.freeze([
    week(1, ["191050", "68234.19", "114287.3", "11242.7"]),
    week(2, ["191050", "68234.19", "191052", "102917.4"]),
    week(3, ["191050", "68234.19", "191153", "8374.6"]),
    week(4, ["191050", "68234.19", "114287.3", "11242.7"]),
    week(5, ["191050", "68234.19", "191052", "102917.4"]),
    week(6, ["191050", "68234.19", "191153", "8374.6"]),
  ]),
});

function cycleIndex(weekStart = "") {
  const diff = Math.round((Date.parse(`${weekStart}T12:00:00Z`) - Date.parse(`${COMPOSED_SALAD_PROGRAM.anchorWeekStart}T12:00:00Z`)) / 604800000);
  return ((diff % COMPOSED_SALAD_PROGRAM.cycleLengthWeeks) + COMPOSED_SALAD_PROGRAM.cycleLengthWeeks) % COMPOSED_SALAD_PROGRAM.cycleLengthWeeks;
}

export function composedSaladCycleForWeek(cafe = "", weekStart = "") {
  if (!COMPOSED_SALAD_PROGRAM.eligibleCafes.includes(cafe) || String(weekStart) < COMPOSED_SALAD_EFFECTIVE_WEEK) return null;
  return COMPOSED_SALAD_PROGRAM.cycleWeeks[cycleIndex(weekStart)] || null;
}

export function isComposedSaladEligibleCafe(cafe = "", weekStart = "") {
  return Boolean(composedSaladCycleForWeek(cafe, weekStart));
}
