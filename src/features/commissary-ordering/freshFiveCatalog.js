export const FRESH_FIVE_ORDER_VERSION = 4;
export const FRESH_FIVE_EFFECTIVE_WEEK = "2026-11-30";
export const DAILY_FRESH_FIVE_EFFECTIVE_WEEK = "2026-12-07";
export const DAILY_FRESH_FIVE_CAFES = Object.freeze(["Cricket", "Nessie", "Brazil Coffee", "Roxanne Coffee"]);
export const CRICKET_FRESH_FIVE_OFFERING_EXCLUSIONS = Object.freeze([
  Object.freeze({ mrn: "159013.1", name: "Black Bean Burger", effectiveWeek: "2026-12-07" }),
  Object.freeze({ mrn: "9268.7", name: "Blackened Chicken Caesar Wrap", effectiveWeek: "2026-12-07" }),
]);
export const FRESH_FIVE_SERVICE_DAYS = Object.freeze([
  Object.freeze({ key: "monday", label: "Monday", delivery: "friday" }),
  Object.freeze({ key: "tuesday", label: "Tuesday", delivery: "monday" }),
  Object.freeze({ key: "wednesday", label: "Wednesday", delivery: "monday" }),
  Object.freeze({ key: "thursday", label: "Thursday", delivery: "wednesday" }),
  Object.freeze({ key: "friday", label: "Friday", delivery: "wednesday" }),
]);

const rows = [
  ["9888.16", "Balsamic Tofu Quinoa Lentil Salad", "1 serving(s)", "salad", 2.6062],
  ["83821.10", "Chipotle Chicken Salad Sliders", "1 each", "sandwich", 2.6374],
  ["191329.1", "Cucumber Fennel Salad", "1 serving(s)", "salad", 2.3618],
  ["29091.10", "Falafel Kale Salad", "1 serving(s)", "salad", 2.652],
  ["132011.3", "Hominy Confetti Salad", "1 serving(s)", "salad", 1.7202],
  ["140744.1", "Summer Squash Salad", "1 serving(s)", "salad", 2.3046],
  ["10908.11", "Thai Chicken Rice Noodle Salad With Peanuts", "1 serving(s)", "salad", 2.7352],
  ["78426.3", "Yakisoba Crunch Salad", "1 serving(s)", "salad", 2.0228],
  ["64175.3", "Tuscan Tuna Sandwich", "1 sandwich", "sandwich", 2.5542],
  ["133954.1", "White Bean Hummus Veggie Wrap", "1 each", "sandwich", 2.6312],
  ["217792", "California Chicken Pasta Salad", "1 serving(s)", "salad", 2.7446],
  ["217792.1", "Chicken Quinoa Roasted Beet Salad", "1 serving(s)", "salad", 2.3899],
  ["79691.32", "Edamame Cucumber Sandwich", "1 each", "sandwich", 2.2506],
  ["198522", "Lemon Pepper Bean And Pea Salad", "1 serving(s)", "salad", 1.9646],
  ["1424.40", "Peanut Butter Jelly And Banana Sandwich", "1 each", "sandwich", 2.0238],
  ["122676.3", "Strawberry Farro Salad", "1 serving(s)", "salad", 2.8954],
  ["159013.1", "Black Bean Burger", "1 each", "sandwich", 2.6749],
  ["9268.7", "Blackened Chicken Caesar Wrap", "1 each", "sandwich", 2.3005],
  ["119416.1", "Chicken Banh Mi", "1 serving(s)", "sandwich", 2.417],
];

export const FRESH_FIVE_ITEMS = Object.freeze(rows.map(([mrn, name, portion, family, itemWasteCost]) => Object.freeze({
  id: `fresh-five|${mrn}`,
  menu: "AMZ: Fresh Five",
  mrn,
  name,
  portion,
  family,
  station: family === "sandwich" ? "Deli" : "Salad Bar",
  itemWasteCost,
})));

const itemByMrn = new Map(FRESH_FIVE_ITEMS.map((item) => [item.mrn, item]));
const cycleWeek = (week, mrns) => Object.freeze({ week, items: Object.freeze(mrns.map((mrn) => itemByMrn.get(mrn)).filter(Boolean)) });

const ORIGINAL_EASTSIDE_FRESH_FIVE_CAFES = Object.freeze(["Sonic", "Blueshift", "Bingo", "Grace", "Everest", "Gemini", "Astra", "Odyssey", "Eclipse"]);
const EASTSIDE_FRESH_FIVE_EXPANSION_WEEK = "2026-12-14";

export const EASTSIDE_FRESH_FIVE_PROGRAM = Object.freeze({
  key: "eastside",
  anchorWeekStart: "2026-12-07",
  effectiveWeek: "2026-12-07",
  cycleLengthWeeks: 4,
  eligibleCafes: Object.freeze([...ORIGINAL_EASTSIDE_FRESH_FIVE_CAFES, "105", "Dynamo", "Doppler", "Day 1", "Nitro", "Re:Invent", "Arizona Coffee"]),
  prepHub: "Sonic",
  cycleWeeks: Object.freeze([
    cycleWeek(1, ["83821.10", "133954.1"]),
    cycleWeek(2, ["217792.1", "79691.32", "133954.1"]),
    cycleWeek(3, ["198522", "64175.3", "133954.1"]),
    cycleWeek(4, ["119416.1", "191329.1", "133954.1"]),
  ]),
});

export const CRICKET_FRESH_FIVE_PROGRAM = Object.freeze({
  key: "cricket",
  anchorWeekStart: "2026-11-16",
  effectiveWeek: "2026-12-07",
  cycleLengthWeeks: 6,
  eligibleCafes: Object.freeze(["Cricket", "Nessie", "Brazil Coffee", "Roxanne Coffee", "Atlas"]),
  prepHub: "Cricket",
  offeringExclusions: CRICKET_FRESH_FIVE_OFFERING_EXCLUSIONS,
  cycleWeeks: Object.freeze([
    cycleWeek(1, ["133954.1", "64175.3", "217792", "198522"]),
    cycleWeek(2, ["1424.40", "119416.1", "132011.3", "198522"]),
    cycleWeek(3, ["79691.32", "83821.10", "217792.1", "78426.3"]),
    cycleWeek(4, ["133954.1", "64175.3", "217792", "198522"]),
    cycleWeek(5, ["1424.40", "119416.1", "132011.3", "198522"]),
    cycleWeek(6, ["79691.32", "83821.10", "217792.1", "78426.3"]),
  ]),
});

export const FRESH_FIVE_PROGRAMS = Object.freeze([EASTSIDE_FRESH_FIVE_PROGRAM, CRICKET_FRESH_FIVE_PROGRAM]);
const FRESH_FIVE_CAFE_EXCLUSIONS = Object.freeze({
  "Roxanne Coffee": Object.freeze(["159013.1"]),
  "Brazil Coffee": Object.freeze(["159013.1"]),
});

function weekIndex(weekStart, anchorWeekStart, cycleLengthWeeks) {
  const diff = Math.round((Date.parse(`${weekStart}T12:00:00Z`) - Date.parse(`${anchorWeekStart}T12:00:00Z`)) / 604800000);
  return ((diff % cycleLengthWeeks) + cycleLengthWeeks) % cycleLengthWeeks;
}

export function freshFiveProgramForCafe(cafe = "", weekStart = "") {
  return FRESH_FIVE_PROGRAMS.find((program) => {
    const eligible = program.key === "eastside" && weekStart < EASTSIDE_FRESH_FIVE_EXPANSION_WEEK
      ? ORIGINAL_EASTSIDE_FRESH_FIVE_CAFES : program.eligibleCafes;
    return eligible.includes(cafe) && String(weekStart) >= program.effectiveWeek;
  }) || null;
}

export function freshFiveCycleForWeek(cafe = "", weekStart = "") {
  const program = freshFiveProgramForCafe(cafe, weekStart);
  const cycle = program?.cycleWeeks[weekIndex(weekStart, program.anchorWeekStart, program.cycleLengthWeeks)] || null;
  if (!cycle) return null;
  const excluded = new Set([
    ...(FRESH_FIVE_CAFE_EXCLUSIONS[cafe] || []),
    ...(program.offeringExclusions || []).filter(({ effectiveWeek }) => String(weekStart) >= effectiveWeek).map(({ mrn }) => mrn),
  ]);
  return excluded.size ? Object.freeze({ ...cycle, items: Object.freeze(cycle.items.filter(({ mrn }) => !excluded.has(mrn))) }) : cycle;
}

export function isFreshFiveEligibleCafe(cafe = "", weekStart = "") {
  return Boolean(freshFiveProgramForCafe(cafe, weekStart));
}

export function usesDailyFreshFiveCadence(cafe = "", weekStart = "") {
  return DAILY_FRESH_FIVE_CAFES.includes(cafe) && String(weekStart) >= DAILY_FRESH_FIVE_EFFECTIVE_WEEK;
}
