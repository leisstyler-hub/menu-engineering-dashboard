export const CHICKEN_SANDWICH_CHALLENGE = Object.freeze({
  id: "chicken-sandwich-incident-v1",
  slug: "the-chicken-sandwich-incident",
  version: 1,
  title: "The Chicken Sandwich Incident",
  difficulty: "Intermediate",
  scenario: "A customer has reported becoming ill after eating a grilled chicken sandwich at your restaurant. The customer claims the chicken was undercooked and alleges that improper food handling caused the illness.\n\nYour task is to investigate the claim using the appropriate food safety QA documentation.\n\nUpload the required records to demonstrate whether the chicken was received, stored, handled, and cooked according to food safety standards.\n\nProtect the Plate. Defend your documentation.",
  objective: "Submit the appropriate QA logs to support your food safety investigation.",
  safetyReference: {
    label: "Chicken final-temperature educational reference",
    fahrenheit: 165,
    celsius: 74,
    caveat: "Confirm the applicable jurisdiction and current platform food safety policy.",
  },
  requiredDocuments: [
    {
      type: "receiving-temperature-log",
      name: "Receiving Temperature Log",
      purpose: "Documents chicken temperature upon receipt and whether the product was received under acceptable conditions.",
    },
    {
      type: "cold-storage-temperature-log",
      name: "Cold Storage Temperature Log",
      purpose: "Documents refrigeration temperatures during storage and whether appropriate cold storage was maintained.",
    },
    {
      type: "station-cold-holding-log",
      name: "Station-Specific Cold Holding Log",
      purpose: "Documents temperature control at the operating station immediately before preparation.",
    },
    {
      type: "grill-final-temperature-log",
      name: "Grill Final Temperature Log",
      purpose: "Documents the chicken's final internal cooking temperature.",
    },
  ],
  suggestedDocuments: [
    { type: "preparation-handling-log", name: "Preparation / Handling Log", purpose: "Supports the handling timeline before cooking." },
    { type: "equipment-calibration-log", name: "Equipment Calibration Log", purpose: "Supports confidence in recorded temperature measurements." },
    { type: "sanitization-log", name: "Sanitization Log", purpose: "Supports review of cleaning and cross-contamination controls." },
  ],
  scoringRules: {
    accuracyWeight: 0.75,
    speedWeight: 0.15,
    bonusWeight: 0.10,
    minimumAccuracyForSpeedPoints: 70,
    speed: { model: "configurable-decay", targetSeconds: 600, maximumPoints: 15 },
    accuracy: { maximumPoints: 75 },
    bonus: { maximumPoints: 10 },
  },
  timeLimitSeconds: null,
  active: false,
});

export const PREVIEW_LEADERBOARD = Object.freeze([
  { id: "preview-1", callsign: "TEMP GUARD", speedScore: 940, speedTime: "08:42", accuracyScore: 98, overallScore: 97 },
  { id: "preview-2", callsign: "COLD CHAIN", speedScore: 885, speedTime: "10:18", accuracyScore: 100, overallScore: 96 },
  { id: "preview-3", callsign: "QA ACE", speedScore: 910, speedTime: "09:31", accuracyScore: 94, overallScore: 94 },
]);

export function challengeDocumentTypes(challenge = CHICKEN_SANDWICH_CHALLENGE) {
  return new Map([
    ...challenge.requiredDocuments.map((document) => [document.type, { ...document, requirement: "required" }]),
    ...challenge.suggestedDocuments.map((document) => [document.type, { ...document, requirement: "suggested" }]),
  ]);
}

