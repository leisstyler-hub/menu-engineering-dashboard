import { isExcludedGlobalOrderItem } from "./globalOrderingExclusions.js";
import { GLOBAL_ORDERING_PROGRAM } from "./globalCycleCatalog.js";
import { COMMISSARY_TEST_WEEK_CAFES, COMMISSARY_TEST_WEEK_START, isCommissaryTestWeek } from "./commissaryTestWeek.js";

export const DAILY_GLOBAL_ORDER_VERSION = 7;
export const SELECTABLE_DAILY_GLOBAL_CAFES = Object.freeze(["Sonic", "Blueshift", "Grace", "Bingo", "Astra", "Everest"]);
export const TWO_DAY_GLOBAL_BUILDER_CAFES = Object.freeze(["Sonic", "Blueshift", "Grace", "Bingo"]);
export const PRESCRIBED_DAILY_GLOBAL_CAFES = Object.freeze(["Gemini", "Eclipse", "Odyssey"]);
export const TWO_DAY_GLOBAL_BUILD_SLOTS = Object.freeze({ entrees: 3, sides: 4, sauces: 2 });

const catalogMenus = new Map();
GLOBAL_ORDERING_PROGRAM.cycleWeeks.forEach(({ menus }) => menus.forEach((menu) => {
  if (!catalogMenus.has(menu.menu)) catalogMenus.set(menu.menu, menu.items.filter((item) => !isExcludedGlobalOrderItem(item)));
}));

export const BIBIMBOWL_OPTIONS = Object.freeze([
  Object.freeze({ id: "daily-bibimbowl|145714.3|1-bowl", menu: "AMZ: Bibimbowl", mrn: "145714.3", name: "Beef Bulgogi Bibimbap Bowl", portion: "1 bowl", category: "entree" }),
  Object.freeze({ id: "daily-bibimbowl|145714.1|1-bowl", menu: "AMZ: Bibimbowl", mrn: "145714.1", name: "Gochujang Chicken Bibimbap Bowl", portion: "1 bowl", category: "entree" }),
  Object.freeze({ id: "daily-bibimbowl|145714.4|1-bowl", menu: "AMZ: Bibimbowl", mrn: "145714.4", name: "Gochujang Pork Bibimbap Bowl", portion: "1 bowl", category: "entree" }),
  Object.freeze({ id: "daily-bibimbowl|145714.2|1-bowl", menu: "AMZ: Bibimbowl", mrn: "145714.2", name: "Gochujang Tofu Bibimbap Bowl", portion: "1 bowl", category: "entree" }),
  Object.freeze({ id: "daily-bibimbowl|145714.5|1-bowl", menu: "AMZ: Bibimbowl", mrn: "145714.5", name: "Shrimp Bibimbap Bowl", portion: "1 bowl", category: "entree" }),
  Object.freeze({ id: "daily-bibimbowl|48575.1|1-each", menu: "AMZ: Bibimbowl", mrn: "48575.1", name: "Fried Egg", portion: "1 each", category: "side" }),
  Object.freeze({ id: "daily-bibimbowl|142259|1-floz", menu: "AMZ: Bibimbowl", mrn: "142259", name: "Ssamjang Sauce", portion: "1 floz", category: "subRecipe" }),
  Object.freeze({ id: "daily-bibimbowl|86977|1-floz", menu: "AMZ: Bibimbowl", mrn: "86977", name: "Unagi Sauce", portion: "1 floz", category: "subRecipe" }),
  Object.freeze({ id: "daily-bibimbowl|147394|2-tbsp", menu: "AMZ: Bibimbowl", mrn: "147394", name: "Yuzu Mayo", portion: "2 tbsp", category: "subRecipe" }),
]);
catalogMenus.set("AMZ: Bibimbowl", BIBIMBOWL_OPTIONS);

const TACO_PROTEIN_NAMES = /al pastor|barbacoa|carne asada|chicken tinga|chili lime shrimp|chorizo|cochinita|pork adobado|pork carnitas|soyrizo|calabacitas/i;
const menuProteinOptions = (menu) => Object.freeze((catalogMenus.get(menu) || [])
  .filter((item) => item.category === "entree" || (menu === "AMZ: Taco Total" && item.category === "subRecipe" && TACO_PROTEIN_NAMES.test(item.name)))
  .map((item) => Object.freeze({ ...item, type: "protein" })));
const menuComponentOptions = (menu) => Object.freeze((catalogMenus.get(menu) || [])
  .filter((item) => (item.category === "side" || item.category === "subRecipe") && !(menu === "AMZ: Taco Total" && TACO_PROTEIN_NAMES.test(item.name)))
  .map((item) => Object.freeze({ ...item, type: item.category === "side" ? "side" : "extension" })));

export const EVEREST_HOT_TOPPER_SIDES = Object.freeze([
  Object.freeze({ id: "everest-side|5354.11|1-2-cup", menu: "Everest MKT Hot Toppers", sourceMenu: "AMZ: House of Teriyaki", mrn: "5354.11", name: "Steamed Jasmine Rice", portion: "1/2 cup", category: "side", type: "side", itemWasteCost: 0.144 }),
  Object.freeze({ id: "everest-side|17425.2|1-2-cup", menu: "Everest MKT Hot Toppers", sourceMenu: "AMZ: Fish Market", mrn: "17425.2", name: "Seasonal Roasted Root Vegetables", portion: "1/2 cup", category: "side", type: "side", itemWasteCost: 0.388 }),
]);

const plate = (menu, animal, vegetarian, components, garnish) => Object.freeze({
  menu,
  animal: Object.freeze(animal),
  vegetarian: Object.freeze(vegetarian),
  components: Object.freeze(components.map(Object.freeze)),
  garnish: Object.freeze(garnish),
});

const tacoTotal = plate("AMZ: Taco Total",
  { name: "Chicken Tinga Burrito Bowl", mrn: "41742.6", portion: "1/2 cup" },
  { name: "Al Pastor Cauliflower Burrito Bowl", mrn: "175362.2", portion: "1/2 cup" },
  [
    { id: "daily-taco-rice", name: "Cilantro Lime Rice", mrn: "41689.9", quantity: 1, unit: "plate portion", type: "subrecipe" },
    { id: "daily-taco-beans", name: "Seasoned Black Beans", mrn: "76908.2", quantity: 1, unit: "plate portion", type: "subrecipe" },
    { id: "daily-taco-romaine", name: "Shredded Romaine", mrn: "81493", quantity: 1, unit: "plate portion", type: "subrecipe" },
    { id: "daily-taco-pico", name: "Pico de Gallo", mrn: "11315", quantity: 1, unit: "plate portion", type: "subrecipe" },
    { id: "daily-taco-cotija", name: "Cotija Cheese", mrn: "226776", quantity: 1, unit: "plate portion", type: "ingredient" },
  ],
  { id: "daily-taco-garnish", name: "Cilantro garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const porto = plate("AMZ: Porto",
  { name: "Piri Piri Chicken (bone-in)", mrn: "121026", portion: "1 plate" },
  { name: "Piri Piri Tofu", mrn: "121022.2", portion: "1 plate" },
  [
    { id: "daily-porto-wedges", name: "Piri Piri Potato Wedges", mrn: "121015", quantity: 1, unit: "plate portion", type: "ingredient" },
    { id: "daily-porto-couscous", name: "Pistachio Herb Couscous Salad", mrn: "120641", quantity: 1, unit: "plate portion", type: "ingredient" },
    { id: "daily-porto-pirinaise", name: "Piri-naise Dipping Sauce", mrn: "121071", quantity: 1, unit: "plate portion", type: "subrecipe" },
  ],
  { id: "daily-porto-garnish", name: "Parsley garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const teriyaki = plate("AMZ: House of Teriyaki",
  { name: "Chicken Teriyaki", mrn: "83244.7", portion: "1 plate" },
  { name: "Portobello Tofu Teriyaki", mrn: "107142.156", portion: "1 plate" },
  [
    { id: "daily-teriyaki-rice", name: "Jasmine Rice", mrn: "5354.11", quantity: 1, unit: "plate portion", type: "ingredient" },
    { id: "daily-teriyaki-salad", name: "Teriyaki Salad with Ginger Dressing", mrn: "83251.2", quantity: 1, unit: "plate portion", type: "subrecipe" },
    { id: "daily-teriyaki-sauce", name: "Teriyaki Sauce", mrn: "83233", quantity: 1, unit: "plate portion", type: "subrecipe" },
  ],
  { id: "daily-teriyaki-garnish", name: "Scallion garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const balti = plate("AMZ: Balti",
  { name: "Butter Chicken Plate", mrn: "212486.1", portion: "1 plate" },
  { name: "Palak Paneer Plate", mrn: "212486.13", portion: "1 plate" },
  [
    { id: "daily-balti-rice", name: "Lemon Basmati Rice", quantity: 1, unit: "plate portion", type: "subrecipe" },
    { id: "daily-balti-daal", name: "Spinach Daal", mrn: "165741.9", quantity: 1, unit: "plate portion", type: "subrecipe" },
    { id: "daily-balti-naan", name: "Naan", quantity: 1, unit: "each", type: "ingredient" },
    { id: "daily-balti-chutney", name: "Mango Chutney", mrn: "89516", quantity: 1, unit: "plate portion", type: "subrecipe" },
  ],
  { id: "daily-balti-garnish", name: "Cilantro garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const cypress = plate("AMZ: Cypress",
  { name: "Chicken Souvlaki Gyro", mrn: "132544.6", portion: "1 plate" },
  { name: "Green Garbanzo Falafel Gyro", mrn: "132544.1", portion: "1 plate" },
  ["Pita", "Tomato", "Cucumber", "Lettuce", "Red onion", "Feta", "Hummus"].map((name) => ({ id: `daily-cypress-${name.toLowerCase().replace(/\s+/g, "-")}`, name, quantity: 1, unit: "plate portion", type: name === "Hummus" ? "subrecipe" : "ingredient" })),
  { id: "daily-cypress-garnish", name: "Extra virgin olive oil and parsley garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const bibimbap = plate("AMZ: Bibimbowl",
  { name: "Gochujang Chicken Bibimbap Bowl", mrn: "145714.1", portion: "1 plate" },
  { name: "Gochujang Tofu Bibimbap Bowl", mrn: "145714.2", portion: "1 plate" },
  ["Jasmine rice", "Mixed greens", "Kimchi", "Peppered edamame", "Sesame spinach", "Shredded egg", "Bibimbap sauce"].map((name) => ({ id: `daily-bibimbap-${name.toLowerCase().replace(/\s+/g, "-")}`, name, quantity: 1, unit: "plate portion", type: /kimchi|spinach|sauce/i.test(name) ? "subrecipe" : "ingredient" })),
  { id: "daily-bibimbap-garnish", name: "Sesame seed, scallion and sesame oil garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const tacoComponents = Object.freeze([
  { id: "daily-taco-rice", name: "Cilantro Lime Rice", mrn: "41689.9", quantity: 1, unit: "plate portion", type: "subrecipe" },
  { id: "daily-taco-pinto-beans", name: "Seasoned Pinto Beans", mrn: "20064.4", quantity: 1, unit: "plate portion", type: "subrecipe" },
  { id: "daily-taco-pico", name: "Pico de Gallo", mrn: "11315", quantity: 1, unit: "plate portion", type: "subrecipe" },
  { id: "daily-taco-sour-cream", name: "Sour Cream", mrn: "1105", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-taco-lettuce", name: "Lettuce", mrn: "81493", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-taco-cotija", name: "Cotija Cheese", mrn: "92942.3", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-taco-salsa-verde", name: "Salsa Verde", mrn: "8517.3", quantity: 1, unit: "plate portion", type: "subrecipe" },
]);
const tacoPork = plate("AMZ: Taco Total",
  { name: "Pork Carnitas", mrn: "65814.2", portion: "4 oz portion" },
  { name: "Soyrizo", mrn: "143820.11", portion: "4 oz portion" },
  tacoComponents,
  { id: "daily-taco-pork-garnish", name: "Cilantro garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });
const tacoChicken = plate("AMZ: Taco Total",
  { name: "Chicken Tinga", mrn: "41742.6", portion: "1/2 cup" },
  { name: "Soyrizo", mrn: "143820.11", portion: "4 oz portion" },
  tacoComponents,
  { id: "daily-taco-chicken-garnish", name: "Cilantro garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const smokehouseComponents = Object.freeze([
  { id: "daily-smokehouse-baked-beans", name: "BBQ Baked Beans", mrn: "18314", quantity: 1, unit: "plate portion", type: "subrecipe" },
  { id: "daily-smokehouse-coleslaw", name: "Classic Coleslaw", mrn: "156388", quantity: 1, unit: "plate portion", type: "subrecipe" },
  { id: "daily-smokehouse-cornbread", name: "Cornbread", mrn: "140479", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-smokehouse-bbq-sauce", name: "Barbecue Sauce", mrn: "184229", quantity: 1, unit: "plate portion", type: "subrecipe" },
]);
const smokehouseChicken = plate("AMZ: Smokehouse BBQ",
  { name: "BBQ Chicken Thighs", mrn: "171040", portion: "5 oz portion" },
  { name: "Smoked BBQ Tofu", mrn: "87937", portion: "5 ounce" },
  smokehouseComponents,
  { id: "daily-smokehouse-chicken-garnish", name: "Scallion garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });
const smokehouseRibs = plate("AMZ: Smokehouse BBQ",
  { name: "BBQ Baby Back Ribs", mrn: "44966", portion: "4 each" },
  { name: "Smoked BBQ Tofu", mrn: "87937", portion: "5 ounce" },
  smokehouseComponents,
  { id: "daily-smokehouse-ribs-garnish", name: "Scallion garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const cypressComponents = Object.freeze([
  { id: "daily-cypress-pita", name: "Pita", mrn: "19123", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-cypress-lettuce", name: "Lettuce", mrn: "3758", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-cypress-tomato", name: "Tomato", mrn: "7552", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-cypress-cucumber", name: "Cucumber", mrn: "51971", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-cypress-red-onion", name: "Red Onion", mrn: "4295", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-cypress-feta", name: "Feta", mrn: "1665", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-cypress-tabbouleh", name: "Tabbouleh", mrn: "78664", quantity: 1, unit: "plate portion", type: "subrecipe" },
  { id: "daily-cypress-hummus", name: "Hummus", mrn: "187182", quantity: 1, unit: "plate portion", type: "subrecipe" },
  { id: "daily-cypress-tzatziki", name: "Tzatziki", mrn: "156121", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-cypress-pepperoncini", name: "Pepperoncini Peppers", mrn: "90859", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-cypress-kalamata", name: "Kalamata Olives", mrn: "228203", quantity: 1, unit: "plate portion", type: "ingredient" },
]);
const cypressLamb = plate("AMZ: Cypress",
  { name: "Lamb Mushroom Kofta Gyro", mrn: "132544.3", portion: "1 each" },
  { name: "Green Garbanzo Falafel Plate", mrn: "213388.1", portion: "1 each" },
  cypressComponents,
  { id: "daily-cypress-lamb-garnish", name: "Extra virgin olive oil and parsley garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });
const cypressChicken = plate("AMZ: Cypress",
  { name: "Chicken Souvlaki Gyro", mrn: "132544.6", portion: "1 each" },
  { name: "Green Garbanzo Falafel Plate", mrn: "213388.1", portion: "1 each" },
  cypressComponents,
  { id: "daily-cypress-chicken-garnish", name: "Extra virgin olive oil and parsley garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const roamComponents = Object.freeze([
  { id: "daily-roam-rice", name: "Steamed Jasmine Rice", mrn: "165124", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-roam-tteokbokki", name: "Cheesy Tteokbokki", mrn: "191753", quantity: 1, unit: "plate portion", type: "subrecipe" },
  { id: "daily-roam-kimchi", name: "Kimchi", mrn: "144772", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-roam-pickles", name: "Bread & Butter Pickles", mrn: "63438.1", quantity: 1, unit: "plate portion", type: "ingredient" },
  { id: "daily-roam-sauce", name: "Korean Kansas City BBQ Sauce", mrn: "191746", quantity: 1, unit: "plate portion", type: "subrecipe" },
]);
const roamChicken = plate("AMZ: Roam BBQ",
  { name: "Honey Gochujang Butter Chicken", mrn: "191762", portion: "5 oz meat" },
  { name: "Honey Gochujang Butter Eggplant And Tofu", mrn: "191760", portion: "1 each" },
  roamComponents,
  { id: "daily-roam-chicken-garnish", name: "Scallion and sesame garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });
const roamPork = plate("AMZ: Roam BBQ",
  { name: "Sweet Gochujang Pork Belly Burnt Ends", mrn: "191756", portion: "5 ounce" },
  { name: "Honey Gochujang Butter Eggplant And Tofu", mrn: "191760", portion: "1 each" },
  roamComponents,
  { id: "daily-roam-pork-garnish", name: "Scallion and sesame garnish", quantity: 1, unit: "plate garnish", type: "ingredient" });

const day = (key, label, plateDefinition, pairKey = "") => Object.freeze({ key, label, pairKey, ...plateDefinition });
const selectableDay = (key, label, plateDefinition, pairKey, everest = false) => Object.freeze({
  ...day(key, label, plateDefinition, pairKey),
  proteinOptions: menuProteinOptions(plateDefinition.menu),
  componentOptions: everest ? EVEREST_HOT_TOPPER_SIDES : menuComponentOptions(plateDefinition.menu),
  selectionMode: everest ? "everest-proteins-and-prescribed-sides" : "menu-proteins-sides-extensions",
});

export const GEMINI_DAILY_GLOBAL_PROGRAM = Object.freeze({
  anchorWeekStart: "2026-11-23",
  cycleLengthWeeks: 2,
  eligibleCafes: Object.freeze(["Gemini"]),
  orderUnit: "plate",
  cycleWeeks: Object.freeze([
    Object.freeze({ week: 1, days: Object.freeze([
      day("monday", "Monday", teriyaki), day("tuesday", "Tuesday", teriyaki),
      day("wednesday", "Wednesday", balti), day("thursday", "Thursday", balti), day("friday", "Friday", porto),
    ]) }),
    Object.freeze({ week: 2, days: Object.freeze([
      day("monday", "Monday", porto), day("tuesday", "Tuesday", cypress),
      day("wednesday", "Wednesday", cypress), day("thursday", "Thursday", bibimbap), day("friday", "Friday", bibimbap),
    ]) }),
  ]),
});

export const LEO_DAILY_GLOBAL_PROGRAM = Object.freeze({
  anchorWeekStart: "2026-11-30",
  cycleLengthWeeks: 2,
  eligibleCafes: PRESCRIBED_DAILY_GLOBAL_CAFES,
  orderUnit: "plate",
  rotationModel: "fixed-weekday-prescribed-plates",
  serviceDays: Object.freeze(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]),
  selectionMode: "prescribed-lunch-and-dinner-plates",
  cycleWeeks: Object.freeze([
    Object.freeze({ week: 1, days: Object.freeze([
      day("monday", "Monday", teriyaki),
      day("tuesday", "Tuesday", tacoPork),
      day("wednesday", "Wednesday", smokehouseChicken),
      day("thursday", "Thursday", cypressLamb),
      day("friday", "Friday", roamChicken),
    ]) }),
    Object.freeze({ week: 2, days: Object.freeze([
      day("monday", "Monday", teriyaki),
      day("tuesday", "Tuesday", tacoChicken),
      day("wednesday", "Wednesday", smokehouseRibs),
      day("thursday", "Thursday", cypressChicken),
      day("friday", "Friday", roamPork),
    ]) }),
  ]),
});

const continuousBlocks = Object.freeze([tacoTotal, balti, teriyaki, porto, cypress, bibimbap]);
const weekdayLabels = Object.freeze(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
const legacyWeekdayLabels = Object.freeze(weekdayLabels.slice(0, 5));
const legacyContinuousCycleWeeks = Object.freeze(Array.from({ length: 12 }, (_, weekIndex) => Object.freeze({ week: weekIndex + 1, days: Object.freeze(legacyWeekdayLabels.map((label, dayIndex) => day(label.toLowerCase(), label, continuousBlocks[Math.floor((weekIndex * 5 + dayIndex) / 2) % continuousBlocks.length]))) })));
const buildContinuousCycleWeeks = ({ everest = false, includeWeekends = false } = {}) => {
  const serviceDayLabels = includeWeekends ? weekdayLabels : legacyWeekdayLabels;
  const daysPerWeek = serviceDayLabels.length;
  return Object.freeze(Array.from({ length: 12 }, (_, weekIndex) => Object.freeze({
    week: weekIndex + 1,
    // 2026-12-07 begins the Teriyaki block (sequence index 2). Weekday-only
    // programs advance by business service day, so a Friday block continues
    // on the following Monday. Prescribed Leo sites advance by calendar day.
    days: Object.freeze(serviceDayLabels.map((label, dayIndex) => {
      const absoluteDay = weekIndex * daysPerWeek + dayIndex;
      const pairIndex = Math.floor(absoluteDay / 2);
      return selectableDay(label.toLowerCase(), label, continuousBlocks[(2 + pairIndex) % continuousBlocks.length], `pair-${pairIndex}`, everest);
    })),
  })));
};
const weekdayContinuousCycleWeeks = buildContinuousCycleWeeks();
const prescribedContinuousCycleWeeks = buildContinuousCycleWeeks({ includeWeekends: true });
const everestContinuousCycleWeeks = buildContinuousCycleWeeks({ everest: true });

export const TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM = Object.freeze({
  anchorWeekStart: "2026-12-07",
  cycleLengthWeeks: 12,
  eligibleCafes: Object.freeze(["Sonic", "Bingo", "Grace", "Blueshift", "Astra"]),
  orderUnit: "plate",
  rotationModel: "continuous-two-service-day-blocks",
  menuSequence: Object.freeze(["AMZ: Taco Total", "AMZ: Balti", "AMZ: House of Teriyaki", "AMZ: Porto", "AMZ: Cypress", "AMZ: Bibimbowl"]),
  serviceDays: Object.freeze(legacyWeekdayLabels),
  cycleWeeks: weekdayContinuousCycleWeeks,
});
export const PRESCRIBED_TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM = Object.freeze({
  ...LEO_DAILY_GLOBAL_PROGRAM,
});
export const EVEREST_DAILY_GLOBAL_PROGRAM = Object.freeze({
  ...TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM,
  eligibleCafes: Object.freeze(["Everest"]),
  cycleWeeks: everestContinuousCycleWeeks,
  selectionMode: "everest-proteins-and-prescribed-sides",
  prepHub: "Blueshift",
});
export const TEST_WEEK_DAILY_GLOBAL_PROGRAM = Object.freeze({
  anchorWeekStart: COMMISSARY_TEST_WEEK_START,
  cycleLengthWeeks: 1,
  eligibleCafes: COMMISSARY_TEST_WEEK_CAFES,
  orderUnit: "plate",
  rotationModel: "test-week-seven-day-next-day-delivery",
  serviceDays: Object.freeze([...weekdayLabels]),
  selectionMode: "menu-proteins-sides-extensions",
  prepHub: "Blueshift",
  cycleWeeks: Object.freeze([Object.freeze({ ...prescribedContinuousCycleWeeks[0], week: "TEST" })]),
});
export const LEGACY_TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM = Object.freeze({ anchorWeekStart: "2026-11-30", cycleLengthWeeks: 12, eligibleCafes: Object.freeze(["Eclipse", "Sonic", "Bingo", "Grace", "Blueshift"]), orderUnit: "plate", cycleWeeks: legacyContinuousCycleWeeks });

// Kept as the compatibility/default program for existing Gemini orders.
export const DAILY_GLOBAL_PROGRAM = GEMINI_DAILY_GLOBAL_PROGRAM;
export const DAILY_GLOBAL_PROGRAMS = Object.freeze({ geminiLegacy: GEMINI_DAILY_GLOBAL_PROGRAM, leo: LEO_DAILY_GLOBAL_PROGRAM, rotatingGlobal: TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM, everest: EVEREST_DAILY_GLOBAL_PROGRAM, testWeek: TEST_WEEK_DAILY_GLOBAL_PROGRAM });
export function dailyGlobalProgramForCafe(cafe = "", weekStart = "") {
  if (isCommissaryTestWeek(weekStart) && COMMISSARY_TEST_WEEK_CAFES.includes(cafe)) return TEST_WEEK_DAILY_GLOBAL_PROGRAM;
  if (cafe === "Everest") return EVEREST_DAILY_GLOBAL_PROGRAM;
  if (PRESCRIBED_DAILY_GLOBAL_CAFES.includes(cafe)) return LEO_DAILY_GLOBAL_PROGRAM;
  return TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM.eligibleCafes.includes(cafe) ? TWO_TWO_TWO_DAILY_GLOBAL_PROGRAM : GEMINI_DAILY_GLOBAL_PROGRAM;
}

export const DAILY_GLOBAL_PREP_ITEM_IDS = Object.freeze([...new Set(Object.values(DAILY_GLOBAL_PROGRAMS).flatMap((program) => program.cycleWeeks.flatMap(({ days }) => days.flatMap(({ components, garnish, proteinOptions = [], componentOptions = [] }) => [
  ...components.map(({ id }) => id),
  garnish.id,
  ...proteinOptions.map(({ id }) => id),
  ...componentOptions.map(({ id }) => id),
]))))]);
