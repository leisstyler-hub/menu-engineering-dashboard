import { GLOBAL_ORDERING_PROGRAM } from "./globalCycleCatalog.js";
import { GLOBAL_COMMISSARY_PRODUCTION } from "./globalProductionCatalog.js";
import { prepareGlobalCommissaryComponents, prepareGlobalTransferComponents } from "./commissaryPrepPolicy.js";
import { isCommissaryTestWeek } from "./commissaryTestWeek.js";

export const SONIC_GRACE_NO_GLOBAL_PROTEIN_WEEK = "2026-12-14";
export const usesSonicGraceNonProteinTransfer = (cafe, weekStart) =>
  (cafe === "Sonic" || cafe === "Grace") && String(weekStart || "") >= SONIC_GRACE_NO_GLOBAL_PROTEIN_WEEK
    && !isCommissaryTestWeek(weekStart);

const proteinMrns = new Set(["2264", "182611", "48575.1"]);
const standaloneProtein = /\b(?:chicken|beef|steak|brisket|pork|bacon|ham|turkey|lamb|duck|salmon|tuna|shrimp|prawn|cod|steelhead|fish|seafood|crab|lobster|tilapia|mahi|trout|sausage|salami|prosciutto|pepperoni|meatballs?|tofu|tempeh|paneer|falafel|soyrizo|seitan|eggs?)\b/i;
const flavor = /\b(?:sauce|marinade|dressing|relish|chutney|salsa|mayo|aioli|glaze|rub|stock|broth|bouillon|seasoning|spice blend)\b/i;
const review = /unknown|needs review|unpriced|unreliable|missing/i;
const unit = (value) => String(value || "").trim().toLowerCase().replace(/^(?:floz|fl\.?\s*oz\.?|fluid ounces?)$/, "fluid ounce").replace(/^(?:oz|ounces)$/, "ounce").replace(/^cups$/, "cup").replace(/^(?:ea|each)$/, "each");
const mrn = (value) => String(value || "").trim();

function isProteinish(item) {
  const name = item.finishedDish || item.name || "";
  return proteinMrns.has(mrn(item.mrn)) || item.type === "protein" || Boolean(item.proteinType)
    || (standaloneProtein.test(name) && !flavor.test(name));
}

function rateFor(component, costs) {
  if (!mrn(component.mrn) || !unit(component.unit)) return null;
  const candidates = costs.filter((row) => mrn(row.mrn) === mrn(component.mrn) && unit(row.unit) === unit(component.unit));
  // Don't choose between conflicting or flagged costs. Amounts already encode the recipe unit.
  if (!candidates.length || candidates.some((row) => !Number.isFinite(Number(row.costPerPortion) / Number(row.quantity))
    || !(Number(row.costPerPortion) > 0) || !(Number(row.quantity) > 0) || review.test(String(row.costStatus || "")))) return null;
  const rates = new Set(candidates.map((row) => Number((Number(row.costPerPortion) / Number(row.quantity)).toFixed(8))));
  return rates.size === 1 ? { cost: [...rates][0], source: candidates[0] } : null;
}

const separate = (line) => /^(?:side|sides|sauce|sauces|subrecipe|extension|extensions)$/i.test(line.category || "");
const serviceMrn = (line, id) => [line.serviceDay || "", mrn(id)].join("|");
const sourceKey = (line) => line.optionId || line.id;

// Confirmed separately ordered quantities were additional for this receipt only.
const graceDec14AdditiveSauces = new Set(["142259", "147394"]);
const graceAdditiveSauce = (cafe, weekStart, station, line, component) =>
  cafe === "Grace" && weekStart === "2026-12-14" && station === "Daily Global"
  && (line.serviceDay === "tuesday" || line.serviceDay === "wednesday")
  && String(line.optionId || "").startsWith("daily-bibimbowl|")
  && graceDec14AdditiveSauces.has(mrn(component.mrn));

export function sonicGraceNonProteinLines(orderLines, weekStart, station, cafe) {
  const byOrder = orderLines.map((line) => {
    const id = sourceKey(line);
    return { line, id, hasRule: Boolean(GLOBAL_COMMISSARY_PRODUCTION.rules[id]),
      prep: prepareGlobalCommissaryComponents(GLOBAL_ORDERING_PROGRAM.itemPrepComponents?.[id] || [], weekStart, id),
      costs: prepareGlobalTransferComponents(GLOBAL_ORDERING_PROGRAM.itemTransferComponents?.[id] || [], weekStart, id) };
  });
  const separatelyPriced = ({line, prep, hasRule}) => separate(line) && !isProteinish(line)
    && !prep.some(isProteinish) && (prep.length > 0 || !hasRule);
  const explicit = new Set(byOrder.filter(separatelyPriced).filter(({line}) => mrn(line.mrn) && Number(line.orderUnitCost) > 0)
    .map(({line}) => serviceMrn(line, line.mrn)));
  return byOrder.flatMap((entry) => {
    const {line, id, hasRule, prep, costs} = entry;
    const common = { menu: line.menu, finishedDish: line.finishedDish || line.name, finishedMrn: line.mrn, station };
    if (separate(line) && isProteinish(line)) return [];
    if (separatelyPriced(entry)) {
      const cost = mrn(line.mrn) && Number(line.orderUnitCost) > 0 ? Number(line.orderUnitCost) : 0;
      return [{ ...common, id: line.id, name: common.finishedDish, mrn: line.mrn, quantity: line.total, orderUnit: line.orderUnit,
        itemWasteCost: cost, glCode: "4111011", costStatus: cost ? "Saved item cost" : "Needs review",
        costReview: cost ? "" : "No verified price for this separately ordered side or sauce." }];
    }
    // A separately counted same-day item normally replaces the combined charge unless fulfillment confirmed it was extra.
    const components = prep.filter((component) => Number(component.quantity) > 0 && !isProteinish(component)
      && !(line.serviceDay && mrn(component.mrn) && explicit.has(serviceMrn(line, component.mrn))
        && !graceAdditiveSauce(cafe, weekStart, station, line, component)));
    if (!components.length && (prep.length || hasRule)) return [];
    if (!components.length) return [{ ...common, id: line.id + "|unmapped", name: "Non-protein prep", mrn: "", quantity: line.total,
      orderUnit: line.orderUnit, itemWasteCost: 0, glCode: "4111011", costStatus: "Needs review", costReview: "No verified commissary component mapping; full protein-containing entree was not billed." }];
    return components.map((component) => {
      const rate = rateFor(component, costs);
      return { ...common, ...rate?.source, id: line.id + "|nonprotein|" + component.id,
        name: component.name, mrn: component.mrn, orderUnit: component.unit,
        quantity: Number((Number(component.quantity) * Number(line.total || 0)).toFixed(4)),
        itemWasteCost: rate?.cost || 0, glCode: rate?.source.glCode || "4111011",
        costStatus: rate ? "Source backed" : "Needs review",
        costReview: rate ? "" : "No unflagged matching cost for this shipped MRN and unit." };
    });
  });
}
