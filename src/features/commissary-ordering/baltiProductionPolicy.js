export const BALTI_PRODUCTION_EFFECTIVE_WEEK = "2026-12-07";

const balti = (sourceId, mainRecipeMrn, itemName, { marinade = false, sauce = true, evidence = "", reviewedTransfer = null } = {}) => Object.freeze({
  sourceId,
  mainRecipeMrn,
  itemName,
  marinade,
  sauce,
  evidence,
  reviewedTransfer,
});

// Reviewed against the original AMZ: Balti recipe pack. A marinade task is
// present only where the source recipe explicitly contains a marination step
// or a named marinated immediate sub-recipe. Receiving units supply/cook all
// proteins; Commissary produces the reviewed marinade and curry/sauce phases.
export const BALTI_PRODUCTION_POLICIES = Object.freeze([
  balti("global|amz-balti|212486|1-serving-s", "165741.20", "Paneer Makhni Plate", { marinade: true, evidence: "Balti pack pp. 64–65: Tikka Marinade." }),
  balti("global|amz-balti|212486.1|1-serving-s", "165741.16", "Butter Chicken Plate", { marinade: true, evidence: "Balti pack pp. 38–39: Tikka Marinade and Makhni sauce." }),
  balti("global|amz-balti|212486.2|1-serving-s", "165741.2", "Chicken Korma Plate", { marinade: true, evidence: "Balti pack p. 48: chicken is marinated and roasted." }),
  balti("global|amz-balti|212486.3|1-serving-s", "165741.14", "Chicken Palak Plate", { marinade: true, evidence: "Balti pack pp. 50–51: Palak chicken marinade and sauce." }),
  balti("global|amz-balti|212486.4|1-serving-s", "165741.15", "Chicken Bhuna Masala Plate", { marinade: true, evidence: "Balti pack pp. 44–45: marinade and Bhuna sauce." }),
  balti("global|amz-balti|212486.5|1-serving-s", "165741.17", "Spicy Andhra Chicken Curry Plate", { marinade: true, evidence: "Balti pack p. 72: marinated chicken." }),
  balti("global|amz-balti|212486.6|1-serving-s", "165741.43", "Chicken Coconut Curry Plate", { marinade: true, evidence: "Balti pack p. 47: marinated chicken." }),
  balti("global|amz-balti|212486.7|1-serving-s", "165741.42", "Chicken Chettinad Plate", { marinade: true, evidence: "Balti pack p. 46: Chettinad spice marinade and sauce." }),
  balti("global|amz-balti|212486.8|1-serving-s", "59049.1", "Chicken Moilee Plate", { marinade: true, evidence: "Balti pack p. 59: Malai Chicken marinade." }),
  balti("global|amz-balti|212486.9|1-serving-s", "84059", "Chicken Tikka Masala Plate", { marinade: true, evidence: "Balti pack p. 88: masala-yogurt marinated chicken." }),
  balti("global|amz-balti|212486.10|1-serving-s", "147061.1", "Chicken Jalfrezi Plate", { marinade: true, evidence: "Balti pack p. 86: masala-marinated chicken." }),
  balti("global|amz-balti|212486.11|1-serving-s", "165741.3", "Vegetable Shahi Korma Plate"),
  balti("global|amz-balti|212486.12|1-serving-s", "165741.23", "Matar Paneer Plate", {
    reviewedTransfer: Object.freeze({
      phaseCostPerPortion: 1.0909,
      phaseCostEvidence: "Reviewed 2026-12-08 Matar Paneer non-protein split: $1.5442 total less $0.4533 frozen peas.",
      components: Object.freeze([
        Object.freeze({ mrn: "56692", name: "Sauce, Makhni, Passport, Frozen", costPerPortion: 1.0267, authority: "Canonical Ingredient: Sauce, Makhni, Passport MRN 39571.7." }),
        Object.freeze({ mrn: "169286", name: "Oil, Canola, 100%", costPerPortion: 0.0183, authority: "Canonical Ingredient: Oil, Canola MRN 47805.3." }),
        Object.freeze({ mrn: "7411", name: "Salt, Kosher", costPerPortion: 0.0067, authority: "Reviewed retained recipe allocation." }),
        Object.freeze({ mrn: "165741.4", name: "Dhaba Ginger Garlic Paste", costPerPortion: 0.0187, authority: "Canonical garlic, ginger and canola allocations scaled to the source paste call." }),
        Object.freeze({ mrn: "reviewed-phase-residual", name: "Matar Paneer retained spice/frying allocation", costPerPortion: 0.0205, authority: "Difference required to preserve the reviewed sauce-phase total; does not include paneer." }),
      ]),
      extraOutputs: Object.freeze([
        Object.freeze({ mrn: "4877", name: "Peas, Green, Frozen", quantity: 1.333333, unit: "ounce", costPerPortion: 0.4533, glCode: "4111009", authority: "Reviewed 2026-12-08 frozen-peas allocation." }),
      ]),
    }),
  }),
  balti("global|amz-balti|212486.13|1-serving-s", "165741.5", "Palak Paneer Plate"),
  balti("global|amz-balti|212486.14|1-serving-s", "165741.33", "Spicy Andhra Vegetable Curry Plate"),
  balti("global|amz-balti|212486.15|1-serving-s", "165741.18", "Shrimp Coconut Curry Plate", { marinade: true, evidence: "Balti pack p. 68: Dhaba South Marinated Shrimp." }),
  balti("global|amz-balti|212486.16|1-serving-s", "165741.32", "Vegetable Chettinad Plate"),
  balti("global|amz-balti|212486.17|1-serving-s", "165741.28", "Shrimp Moilee Plate", { marinade: true, evidence: "Balti pack pp. 69–70: Dhaba South Marinated Shrimp." }),
  balti("global|amz-balti|212486.18|1-serving-s", "165741.26", "Vegetable Cashew Kurma Plate"),
  balti("global|amz-balti|212486.19|1-serving-s", "118714", "Coconut Mushroom Matar Plate"),
  balti("global|amz-balti|212486.20|1-serving-s", "84062.2", "Lamb Vindaloo Plate", { marinade: true, evidence: "Balti pack pp. 89 and 92: Marinated Lamb and Vindaloo sauce." }),
  balti("global|amz-balti|212486.21|1-serving-s", "146987", "Lamb Rogan Josh Plate", { marinade: true, evidence: "Balti pack pp. 87 and 92: yogurt-marinated lamb and Rogan Josh gravy." }),
  balti("global|amz-balti|212486.22|1-serving-s", "142401", "Roasted Tandoori Salmon Plate", { marinade: true, sauce: false, evidence: "Balti pack p. 67: Tandoori yogurt marinade; no curry/sauce phase." }),
]);

export const BALTI_PRODUCTION_BY_SOURCE = Object.freeze(Object.fromEntries(
  BALTI_PRODUCTION_POLICIES.map((policy) => [policy.sourceId, policy]),
));
