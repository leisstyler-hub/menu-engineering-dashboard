// Ingredient-level responsibility only. Never apply these predicates to the
// title of a composed dish: its sauces and marinades must still be traversed.
const animalProtein = /\b(chicken|beef|steak|brisket|pork|bacon|ham|turkey|lamb|duck|goat|salmon|tuna|shrimp|prawn|cod|steelhead|fish|seafood|crab|lobster|tilapia|mahi|pollock|trout|sausage)\b/i;
const plantProtein = /\b(paneer|tofu|tempeh|plant[- ]?based|meatless)\b/i;
const flavor = /\b(sauce|broth|stock|bouillon|base|seasoning|extract|gelatin)\b/i;

export function isGlobalUnitProteinIngredient(name = "") {
  return (animalProtein.test(name) || plantProtein.test(name)) && !flavor.test(name);
}

export function isUnitNaanRecipe(name = "", mrn = "") {
  if (String(mrn) === "158745") return true;
  const clean = String(name).replace(/^(?:AMZ|EURNA?|RA):\s*/i, "").trim();
  return /^(?:(?:grilled|garlic|plain|butter|tandoori|whole wheat)\s+)*naan(?:\s+bread)?$/i.test(clean);
}

export function isGlobalUnitRiceOrNaanIngredient(name = "") {
  return /\b(rice|naan)\b/i.test(name) && !/\b(vinegar|flour|wine|noodles?|paper|syrup|cakes?|crackers?)\b/i.test(name);
}
