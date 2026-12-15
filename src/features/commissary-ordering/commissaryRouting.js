import { COMMISSARY_TEST_WEEK_CAFES, isCommissaryTestWeek } from "./commissaryTestWeek.js";

import { EASTSIDE_FRESH_FIVE_PROGRAM, FRESH_FIVE_PROGRAMS, freshFiveProgramForCafe } from "./freshFiveCatalog.js";

export const COMMISSARY_STATIONS = Object.freeze({
  SALAD_BAR: "saladBar",
  GRILL: "grill",
  DELI: "deli",
  GLOBAL: "global",
  DAILY_GLOBAL: "dailyGlobal",
  BREAKFAST: "breakfast",
  SOUPS: "soups",
  FLATBREADS: "flatbreads",
  FRESH_FIVE: "freshFive",
  COMPOSED_SALADS: "composedSalads",
  EVEREST_COMPOSED_SALADS: "everestComposedSalads",
});

export const COMMISSARY_HUBS = Object.freeze([
  Object.freeze({ key: "Cricket", label: "Cricket" }),
  Object.freeze({ key: "Sonic", label: "Sonic" }),
  Object.freeze({ key: "Blueshift", label: "Blueshift" }),
]);

export function isCommissaryHub(cafe) {
  return COMMISSARY_HUBS.some(({ key }) => key === cafe);
}

const ALL_CURRENT_STATIONS = Object.freeze([COMMISSARY_STATIONS.SALAD_BAR, COMMISSARY_STATIONS.GRILL, COMMISSARY_STATIONS.DELI, COMMISSARY_STATIONS.GLOBAL]);

export const COMMISSARY_CAFE_STATION_ACCESS = Object.freeze({
  Cricket: Object.freeze([...ALL_CURRENT_STATIONS, COMMISSARY_STATIONS.FRESH_FIVE]),
  Nessie: Object.freeze([...ALL_CURRENT_STATIONS, COMMISSARY_STATIONS.FRESH_FIVE]),
  Dawson: ALL_CURRENT_STATIONS,
  Bingo: Object.freeze([COMMISSARY_STATIONS.GLOBAL, COMMISSARY_STATIONS.DAILY_GLOBAL, COMMISSARY_STATIONS.SALAD_BAR, COMMISSARY_STATIONS.GRILL]),
  Grace: Object.freeze([COMMISSARY_STATIONS.GLOBAL, COMMISSARY_STATIONS.DAILY_GLOBAL, COMMISSARY_STATIONS.GRILL, COMMISSARY_STATIONS.DELI, COMMISSARY_STATIONS.COMPOSED_SALADS]),
  Sonic: Object.freeze([COMMISSARY_STATIONS.GLOBAL, COMMISSARY_STATIONS.SALAD_BAR, COMMISSARY_STATIONS.GRILL, COMMISSARY_STATIONS.DELI, COMMISSARY_STATIONS.DAILY_GLOBAL]),
  Blueshift: Object.freeze([COMMISSARY_STATIONS.GLOBAL, COMMISSARY_STATIONS.GRILL, COMMISSARY_STATIONS.DELI, COMMISSARY_STATIONS.DAILY_GLOBAL, COMMISSARY_STATIONS.COMPOSED_SALADS]),
  "105": ALL_CURRENT_STATIONS,
  Everest: Object.freeze([COMMISSARY_STATIONS.GLOBAL, COMMISSARY_STATIONS.DAILY_GLOBAL, COMMISSARY_STATIONS.SALAD_BAR, COMMISSARY_STATIONS.FRESH_FIVE, COMMISSARY_STATIONS.EVEREST_COMPOSED_SALADS]),
  Dynamo: Object.freeze([COMMISSARY_STATIONS.DELI]),
  Gemini: Object.freeze([COMMISSARY_STATIONS.DAILY_GLOBAL, COMMISSARY_STATIONS.DELI]),
  Astra: Object.freeze([COMMISSARY_STATIONS.GLOBAL, COMMISSARY_STATIONS.DAILY_GLOBAL, COMMISSARY_STATIONS.GRILL, COMMISSARY_STATIONS.COMPOSED_SALADS]),
  Eclipse: Object.freeze([COMMISSARY_STATIONS.DAILY_GLOBAL, COMMISSARY_STATIONS.DELI]),
  Odyssey: Object.freeze([COMMISSARY_STATIONS.DAILY_GLOBAL, COMMISSARY_STATIONS.DELI]),
  Doppler: Object.freeze([COMMISSARY_STATIONS.SALAD_BAR, COMMISSARY_STATIONS.DELI, COMMISSARY_STATIONS.GLOBAL]),
  "Day 1": ALL_CURRENT_STATIONS,
  Nitro: Object.freeze([COMMISSARY_STATIONS.SALAD_BAR, COMMISSARY_STATIONS.GRILL, COMMISSARY_STATIONS.GLOBAL]),
  "Re:Invent": ALL_CURRENT_STATIONS,
  "Brazil Coffee": Object.freeze([COMMISSARY_STATIONS.BREAKFAST, COMMISSARY_STATIONS.DELI, COMMISSARY_STATIONS.SOUPS, COMMISSARY_STATIONS.FLATBREADS, COMMISSARY_STATIONS.FRESH_FIVE]),
  "Roxanne Coffee": Object.freeze([COMMISSARY_STATIONS.SALAD_BAR, COMMISSARY_STATIONS.BREAKFAST, COMMISSARY_STATIONS.DELI, COMMISSARY_STATIONS.SOUPS, COMMISSARY_STATIONS.FLATBREADS, COMMISSARY_STATIONS.FRESH_FIVE]),
  "Arizona Coffee": Object.freeze([COMMISSARY_STATIONS.BREAKFAST, COMMISSARY_STATIONS.DELI]),
  "Zoka Coffee": Object.freeze([COMMISSARY_STATIONS.BREAKFAST, COMMISSARY_STATIONS.DELI]),
  Atlas: Object.freeze([COMMISSARY_STATIONS.GRILL]),
  Frontier: Object.freeze([COMMISSARY_STATIONS.GLOBAL, COMMISSARY_STATIONS.SALAD_BAR]),
});

// Capability is published for rapid activation but deliberately excluded from
// isCafeStationEnabled until Alex enables the Leo salad-bar pilot.
export const COMMISSARY_HIDDEN_CAFE_STATION_ACCESS = Object.freeze({
  Gemini: Object.freeze([COMMISSARY_STATIONS.SALAD_BAR]),
  Eclipse: Object.freeze([COMMISSARY_STATIONS.SALAD_BAR]),
  Odyssey: Object.freeze([COMMISSARY_STATIONS.SALAD_BAR]),
  Atlas: Object.freeze([COMMISSARY_STATIONS.FRESH_FIVE]),
});

export const COMMISSARY_HIDDEN_HUB_ROUTING = Object.freeze({
  Sonic: Object.freeze({ saladBar: Object.freeze(["Gemini", "Eclipse", "Odyssey"]) }),
  Cricket: Object.freeze({ freshFive: Object.freeze(["Atlas"]) }),
});

export const COMMISSARY_HUB_ROUTING = Object.freeze({
  Cricket: Object.freeze({
    saladBar: Object.freeze(["Cricket", "Nessie", "Dawson", "Frontier", "Roxanne Coffee"]),
    grill: Object.freeze(["Cricket", "Nessie", "Dawson", "Atlas"]),
    deli: Object.freeze(["Cricket", "Nessie", "Dawson", "Brazil Coffee", "Roxanne Coffee", "Zoka Coffee"]),
    global: Object.freeze(["Cricket", "Nessie", "Dawson", "Frontier"]),
    breakfast: Object.freeze(["Brazil Coffee", "Roxanne Coffee", "Zoka Coffee"]),
    soups: Object.freeze(["Roxanne Coffee", "Brazil Coffee"]),
    flatbreads: Object.freeze(["Roxanne Coffee", "Brazil Coffee"]),
    freshFive: Object.freeze(["Cricket", "Nessie", "Brazil Coffee", "Roxanne Coffee"]),
    composedSalads: Object.freeze([]),
    everestComposedSalads: Object.freeze([]),
    dailyGlobal: Object.freeze([]),
  }),
  Sonic: Object.freeze({
    saladBar: Object.freeze(["Bingo", "Sonic", "105", "Everest"]),
    grill: Object.freeze(["Bingo", "Grace", "Sonic", "Blueshift", "105", "Astra"]),
    deli: Object.freeze(["Sonic", "Blueshift", "105", "Dynamo", "Gemini", "Eclipse", "Odyssey", "Grace"]),
    global: Object.freeze([]),
    breakfast: Object.freeze([]),
    soups: Object.freeze([]),
    flatbreads: Object.freeze([]),
    freshFive: EASTSIDE_FRESH_FIVE_PROGRAM.eligibleCafes,
    composedSalads: Object.freeze(["Blueshift", "Grace", "Astra"]),
    everestComposedSalads: Object.freeze([]),
    dailyGlobal: Object.freeze([]),
  }),
  Blueshift: Object.freeze({
    saladBar: Object.freeze(["Doppler", "Day 1", "Nitro", "Re:Invent"]),
    grill: Object.freeze(["Day 1", "Nitro", "Re:Invent"]),
    deli: Object.freeze(["Doppler", "Day 1", "Re:Invent", "Arizona Coffee"]),
    global: Object.freeze(["Bingo", "Grace", "Sonic", "Blueshift", "105", "Everest", "Astra", "Doppler", "Day 1", "Nitro", "Re:Invent"]),
    breakfast: Object.freeze(["Arizona Coffee"]),
    soups: Object.freeze([]),
    flatbreads: Object.freeze([]),
    dailyGlobal: Object.freeze(["Gemini", "Eclipse", "Odyssey", "Sonic", "Bingo", "Grace", "Blueshift", "Astra", "Everest"]),
    freshFive: Object.freeze([]),
    composedSalads: Object.freeze([]),
    everestComposedSalads: Object.freeze(["Everest"]),
  }),
});

const PACKOUT_GLOBAL_SONIC_CAFES = Object.freeze([
  "Bingo", "Grace", "Sonic", "Blueshift", "105", "Everest", "Astra",
  "Doppler", "Day 1", "Nitro", "Re:Invent",
]);

export const COMMISSARY_PACKOUT_HUB_ROUTING = Object.freeze({
  Cricket: COMMISSARY_HUB_ROUTING.Cricket,
  Sonic: Object.freeze({ ...COMMISSARY_HUB_ROUTING.Sonic, global: PACKOUT_GLOBAL_SONIC_CAFES }),
  Blueshift: Object.freeze({ ...COMMISSARY_HUB_ROUTING.Blueshift, global: Object.freeze([]) }),
});

const routingFreshFiveProgram = (cafe, weekStart) => weekStart
  ? freshFiveProgramForCafe(cafe, weekStart)
  : FRESH_FIVE_PROGRAMS.find(({ eligibleCafes }) => eligibleCafes.includes(cafe));

export function isCafeStationEnabled(cafe, station, weekStart = "") {
  if (station === COMMISSARY_STATIONS.FRESH_FIVE) {
    const program = routingFreshFiveProgram(cafe, weekStart);
    return Boolean(program && COMMISSARY_HUB_ROUTING[program.prepHub]?.[station]?.includes(cafe));
  }
  if (isCommissaryTestWeek(weekStart) && station === COMMISSARY_STATIONS.DAILY_GLOBAL && COMMISSARY_TEST_WEEK_CAFES.includes(cafe)) return true;
  return COMMISSARY_CAFE_STATION_ACCESS[cafe]?.includes(station) || false;
}

export function commissaryHubFor(cafe, station, weekStart = "") {
  if (!isCafeStationEnabled(cafe, station, weekStart)) return null;
  if (station === COMMISSARY_STATIONS.FRESH_FIVE) return routingFreshFiveProgram(cafe, weekStart)?.prepHub || null;
  if (isCommissaryTestWeek(weekStart) && station === COMMISSARY_STATIONS.DAILY_GLOBAL && COMMISSARY_TEST_WEEK_CAFES.includes(cafe)) return "Blueshift";
  return COMMISSARY_HUBS.find(({ key }) => COMMISSARY_HUB_ROUTING[key]?.[station]?.includes(cafe))?.key || null;
}

export function cafeRoutesToHub(cafe, station, hub, weekStart = "") {
  return commissaryHubFor(cafe, station, weekStart) === hub;
}

export function cafeRoutesToPackoutHub(cafe, station, hub, weekStart = "") {
  if (station === COMMISSARY_STATIONS.FRESH_FIVE) return commissaryHubFor(cafe, station, weekStart) === hub;
  if (isCommissaryTestWeek(weekStart) && station === COMMISSARY_STATIONS.DAILY_GLOBAL && COMMISSARY_TEST_WEEK_CAFES.includes(cafe)) return hub === "Blueshift";
  return COMMISSARY_PACKOUT_HUB_ROUTING[hub]?.[station]?.includes(cafe) || false;
}
