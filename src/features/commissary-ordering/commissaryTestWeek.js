export const COMMISSARY_TEST_WEEK_START = "2099-12-07";
export const COMMISSARY_TEST_WEEK_TITLE = "TEST WEEK";
export const COMMISSARY_TEST_WEEK_CAFES = Object.freeze([
  "Blueshift",
  "Sonic",
  "Bingo",
  "Grace",
  "Gemini",
  "Astra",
  "Odyssey",
  "Eclipse",
  "Dynamo",
  "Everest",
]);

export const COMMISSARY_TEST_WEEK_DELIVERIES = Object.freeze([
  Object.freeze({ key: "sunday", day: "Sunday", serviceDay: "Monday", serviceOffset: 0, deliveryOffset: -1 }),
  Object.freeze({ key: "monday", day: "Monday", serviceDay: "Tuesday", serviceOffset: 1, deliveryOffset: 0 }),
  Object.freeze({ key: "tuesday", day: "Tuesday", serviceDay: "Wednesday", serviceOffset: 2, deliveryOffset: 1 }),
  Object.freeze({ key: "wednesday", day: "Wednesday", serviceDay: "Thursday", serviceOffset: 3, deliveryOffset: 2 }),
  Object.freeze({ key: "thursday", day: "Thursday", serviceDay: "Friday", serviceOffset: 4, deliveryOffset: 3 }),
  Object.freeze({ key: "friday", day: "Friday", serviceDay: "Saturday", serviceOffset: 5, deliveryOffset: 4 }),
  Object.freeze({ key: "saturday", day: "Saturday", serviceDay: "Sunday", serviceOffset: 6, deliveryOffset: 5 }),
]);

export const isCommissaryTestWeek = (weekStart = "") => String(weekStart) === COMMISSARY_TEST_WEEK_START;
