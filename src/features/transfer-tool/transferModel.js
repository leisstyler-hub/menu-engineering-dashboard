import { S4_GL_ACCOUNT_CODES } from "./s4GlAccounts.js";
import { isIngredientTransfer, ingredientTransferAllocations, ingredientTransferCents } from "./ingredientTransferContract.js";

export const normalizeTransferTitle = (value = "") => String(value)
  .normalize("NFKC")
  .trim()
  .replace(/\s+/g, " ")
  .toLocaleLowerCase("en-US");

export const transferRecordId = (title) => `transfer|${encodeURIComponent(normalizeTransferTitle(title))}`;

export const S4_EXPORT_VERSION = 1;
export const S4_MAX_ROWS = 450;
export const PREPARED_FOODS_GL_CODE = "4111011";
export const PREPARED_FOODS_GL_LABEL = "Prepared Foods";
const SOUP_PATTERN = /\bsoup\b/i;
const REVIEW_COST_STATUS = /(?:unknown|needs review|unpriced|unreliable|missing)/i;

export const isSoupTransferItem = (item = {}) => SOUP_PATTERN.test(`${item.menu || ""} ${item.item || ""}`);

export const trimToLength = (value = "", maxLength = 50) => String(value ?? "").normalize("NFKC").trim().slice(0, maxLength);

export const defaultTransferDescription = (itemName = "", reference = "") => {
  const item = trimToLength(itemName, 50);
  const suffix = trimToLength(reference, 24);
  if (!suffix) return item;
  const itemLimit = Math.max(1, 50 - suffix.length - 3);
  return `${trimToLength(item, itemLimit)} - ${suffix}`;
};

const compactS4Words = (value = "") => String(value || "")
  .replace(/^\s*(?:EURNA?|AMZ|RA|EXC|Ingredient):\s*/i, "")
  .replace(/Onions?,\s*Red,\s*Fresh,?\s*/gi, "Red Onion ")
  .replace(/\bFresh\b,?\s*/gi, "")
  .replace(/\bMushrooms?\b/gi, "Mushr")
  .replace(/\bChicken\b/gi, "Chkn")
  .replace(/\bVegetable\b/gi, "Veg")
  .replace(/\bFlatbread\b/gi, "Flatbrd")
  .replace(/\bJulienned?\b/gi, "Julienne")
  .replace(/\s+/g, " ")
  .replace(/\s+,/g, ",")
  .trim();

export const conciseS4Description = (itemName = "", finishedDish = "", mrn = "") => {
  const item = compactS4Words(itemName);
  const context = compactS4Words(finishedDish).replace(/\bPlate\b/gi, "").replace(/\s+/g, " ").trim();
  const mrnSuffix = mrn ? ` MRN ${String(mrn).trim()}` : "";
  if (!context && !mrnSuffix) return trimToLength(item, 50);
  const joiner = context ? " for " : "";
  const available = Math.max(0, 50 - mrnSuffix.length - joiner.length);
  const contextLimit = context ? Math.min(context.length, Math.max(8, Math.floor(available * 0.42))) : 0;
  const compactContext = trimToLength(context, contextLimit);
  const itemLimit = Math.max(8, 50 - mrnSuffix.length - (compactContext ? joiner.length + compactContext.length : 0));
  return `${trimToLength(item, itemLimit)}${compactContext ? `${joiner}${compactContext}` : ""}${mrnSuffix}`.slice(0, 50);
};

export const transferTotal = (items = []) => items.reduce((sum, item) => {
  const quantity = Number(item.quantity);
  if (isIngredientTransfer(item)) return sum + (item.ingredientAllocations || []).reduce((cents, row) => cents + ingredientTransferCents(row, quantity), 0) / 100;
  // The menu card's current Item + Waste Cost is the transfer value. Ingredient
  // allocations explain how that value is distributed across G/L accounts.
  const cost = Number(item.itemWasteCost);
  return sum + (Number.isFinite(quantity) && Number.isFinite(cost) ? quantity * cost : 0);
}, 0);

const rounded = (value) => Number(Number(value).toFixed(4));
const allocationRounded = (value) => Number(Number(value).toFixed(8));
const allocationTotal = (allocations = []) => rounded(allocations.reduce((sum, allocation) => sum + Number(allocation?.allocationPerPortion || 0), 0));
export function createPreparedFoodsFallback(itemWasteCost, fallbackReason = "Complete ingredient G/L pricing is unavailable.", glCode = PREPARED_FOODS_GL_CODE) {
  const targetCost = Number(itemWasteCost);
  if (!Number.isFinite(targetCost) || !(targetCost > 0)) return null;
  const approvedGlCode = S4_GL_ACCOUNT_CODES.has(String(glCode)) ? String(glCode) : PREPARED_FOODS_GL_CODE;
  return {
    ingredientMrn: "prepared-foods-fallback",
    ingredientName: "Prepared Foods fallback",
    quantity: 1,
    unit: "portion",
    recipeYield: 1,
    unitPrice: targetCost,
    glCode: approvedGlCode,
    allocationPerPortion: targetCost,
    isPreparedFoodsFallback: true,
    fallbackReason,
    fallbackDefaultGlCode: PREPARED_FOODS_GL_CODE,
    priceSourceNote: `Approved fallback: this positive cost defaults to ${PREPARED_FOODS_GL_CODE} ${PREPARED_FOODS_GL_LABEL}${approvedGlCode === PREPARED_FOODS_GL_CODE ? "" : ` and was overridden to ${approvedGlCode}`}.`,
  };
}

export function applyPreparedFoodsFallback(itemWasteCost, fallbackReason, glCode = PREPARED_FOODS_GL_CODE) {
  const fallback = createPreparedFoodsFallback(itemWasteCost, fallbackReason, glCode);
  if (!fallback) return null;
  return {
    ingredientAllocations: [fallback],
    unpricedComponents: [],
    allocationPerPortion: fallback.allocationPerPortion,
    mappedAllocationPerPortion: 0,
    sourceMappedAllocationPerPortion: 0,
    allocationScaleFactor: 1,
    allocationWasScaled: false,
    pricingComplete: true,
    residualCost: 0,
    residualGlCode: "",
    itemCostResidualAttribution: 0,
    allocationExceedsItemCost: false,
    targetCost: fallback.allocationPerPortion,
    preparedFoodsFallback: true,
    fallbackReason,
  };
}

export function applySoupPreparedFoodsAllocation(item = {}, itemWasteCost = item.itemWasteCost) {
  const targetCost = Number(itemWasteCost);
  if (!Number.isFinite(targetCost) || !(targetCost > 0)) return null;
  const existing = Array.isArray(item.ingredientAllocations)
    ? item.ingredientAllocations.find((allocation) => allocation?.isSoupPreparedFoodsDefault)
    : null;
  const overriddenGl = existing?.chefReviewedGlOverride && S4_GL_ACCOUNT_CODES.has(String(existing.glCode || ""))
    ? String(existing.glCode)
    : PREPARED_FOODS_GL_CODE;
  const allocation = {
    ingredientMrn: "soup-prepared-foods-default",
    ingredientName: "Soup prepared-foods allocation",
    quantity: 1,
    unit: "portion",
    recipeYield: 1,
    unitPrice: targetCost,
    glCode: overriddenGl,
    automaticGlCode: PREPARED_FOODS_GL_CODE,
    allocationPerPortion: targetCost,
    isSoupPreparedFoodsDefault: true,
    chefReviewedGlOverride: overriddenGl !== PREPARED_FOODS_GL_CODE,
    priceSourceNote: `Soup items default to ${PREPARED_FOODS_GL_CODE} ${PREPARED_FOODS_GL_LABEL}.`,
  };
  return {
    ingredientAllocations: [allocation],
    unpricedComponents: [],
    allocationPerPortion: targetCost,
    mappedAllocationPerPortion: targetCost,
    sourceMappedAllocationPerPortion: targetCost,
    allocationScaleFactor: 1,
    allocationWasScaled: false,
    pricingComplete: true,
    residualCost: 0,
    residualGlCode: "",
    itemCostResidualAttribution: 0,
    allocationExceedsItemCost: false,
    targetCost,
    preparedFoodsFallback: false,
  };
}

function scaleAllocationsToCost(components, targetCost, sourceTotal) {
  if (!(targetCost > 0) || !(sourceTotal > targetCost)) {
    return {
      components: components.map(({ allocationScaleFactor: _oldFactor, isProportionallyAdjusted: _oldFlag, ...component }) => component),
      allocationScaleFactor: 1,
      allocationWasScaled: false,
    };
  }

  const allocationScaleFactor = targetCost / sourceTotal;
  const scaled = components.map((component) => ({
    ...component,
    sourceAllocationPerPortion: Number(component.allocationPerPortion),
    // Keep enough precision that real catalog spices and seasonings remain
    // positive after the shared proportional reduction.
    allocationPerPortion: allocationRounded(Number(component.allocationPerPortion) * allocationScaleFactor),
    allocationScaleFactor,
    isProportionallyAdjusted: true,
  }));
  const roundingDifference = allocationRounded(targetCost - scaled.reduce((sum, component) => sum + Number(component.allocationPerPortion), 0));
  if (roundingDifference) {
    const adjustmentIndex = scaled.reduce((bestIndex, component, index, list) => (
      Number(component.allocationPerPortion) > Number(list[bestIndex]?.allocationPerPortion || 0) ? index : bestIndex
    ), 0);
    scaled[adjustmentIndex] = {
      ...scaled[adjustmentIndex],
      allocationPerPortion: allocationRounded(Number(scaled[adjustmentIndex].allocationPerPortion) + roundingDifference),
    };
  }
  return { components: scaled, allocationScaleFactor, allocationWasScaled: true };
}

export function balanceIngredientAllocations({ components = [], unpricedComponents = [], itemWasteCost, residualGlCode = "", fallbackGlCode = "" }) {
  const approvedFallbackGl = S4_GL_ACCOUNT_CODES.has(String(fallbackGlCode || residualGlCode)) ? String(fallbackGlCode || residualGlCode) : PREPARED_FOODS_GL_CODE;
  const pricedComponents = components.filter((component) => Number(component?.allocationPerPortion) > 0).map((component) => {
    if (S4_GL_ACCOUNT_CODES.has(String(component.glCode || ""))) return component;
    return {
      ...component,
      glCode: approvedFallbackGl,
      isPreparedFoodsFallback: true,
      fallbackDefaultGlCode: PREPARED_FOODS_GL_CODE,
      fallbackReason: "The mapped positive amount did not include an approved S4 G/L.",
      priceSourceNote: `Approved fallback: this positive amount defaults to ${PREPARED_FOODS_GL_CODE} ${PREPARED_FOODS_GL_LABEL}.`,
    };
  });
  const sourceMappedAllocationPerPortion = allocationTotal(pricedComponents);
  const targetCost = Number(itemWasteCost);
  const scaled = scaleAllocationsToCost(pricedComponents, targetCost, sourceMappedAllocationPerPortion);
  const mappedComponents = scaled.components;
  const mappedAllocationPerPortion = allocationTotal(mappedComponents);
  let residualCost = Number.isFinite(targetCost) && targetCost > mappedAllocationPerPortion
    ? rounded(targetCost - mappedAllocationPerPortion)
    : 0;
  let remainingUnpricedComponents = unpricedComponents;
  let itemCostResidualAttribution = null;
  const soleUnpricedComponent = unpricedComponents.length === 1 ? unpricedComponents[0] : null;
  if (residualCost > 0 && soleUnpricedComponent?.residualAttributionEligible && S4_GL_ACCOUNT_CODES.has(String(soleUnpricedComponent.glCode || ""))) {
    const quantityPerPortion = Number(soleUnpricedComponent.quantity) / Number(soleUnpricedComponent.recipeYield);
    itemCostResidualAttribution = {
      ...soleUnpricedComponent,
      unitPrice: quantityPerPortion > 0 ? rounded(residualCost / quantityPerPortion) : residualCost,
      allocationPerPortion: residualCost,
      isItemCostResidualAttribution: true,
      priceSourceNote: "Item + Waste Cost residual attribution: this was the recipe's only unresolved priced component, so it receives the exact remaining item cost on its existing mapped G/L.",
    };
    remainingUnpricedComponents = [];
    residualCost = 0;
  }
  const residualAllocation = residualCost > 0
    ? createPreparedFoodsFallback(residualCost, "The positive Item + Waste Cost remainder has no automatic approved G/L.", approvedFallbackGl)
    : null;
  if (residualAllocation) {
    residualAllocation.ingredientMrn = "prepared-foods-residual-fallback";
    residualAllocation.ingredientName = "Prepared Foods residual fallback";
    residualAllocation.isResidualCostFallback = true;
    residualCost = 0;
  }
  const ingredientAllocations = [
    ...mappedComponents,
    ...(itemCostResidualAttribution ? [itemCostResidualAttribution] : []),
    ...(residualAllocation ? [residualAllocation] : []),
  ];
  const allocationPerPortion = allocationTotal(ingredientAllocations);
  return {
    ingredientAllocations,
    unpricedComponents: remainingUnpricedComponents,
    allocationPerPortion,
    mappedAllocationPerPortion,
    sourceMappedAllocationPerPortion,
    allocationScaleFactor: scaled.allocationScaleFactor,
    allocationWasScaled: scaled.allocationWasScaled,
    pricingComplete: ingredientAllocations.length > 0
      && targetCost > 0
      && residualCost === 0
      && Math.abs(allocationPerPortion - targetCost) < 0.0001,
    residualCost,
    residualGlCode: "",
    itemCostResidualAttribution: itemCostResidualAttribution?.allocationPerPortion || 0,
    allocationExceedsItemCost: false,
    targetCost: Number.isFinite(targetCost) ? targetCost : null,
  };
}

export function normalizeTransferItemAllocations(item = {}, nextItemWasteCost = item.itemWasteCost) {
  if (isIngredientTransfer(item) && item.responsibilityApplied) return Number(nextItemWasteCost) === Number(item.itemWasteCost)
    ? item : { ...item, itemWasteCost: nextItemWasteCost, allocationStatus: "error", allocationMessage: "Reload the full recipe before changing a responsibility-filtered transfer cost." };
  if (isIngredientTransfer(item)) return { ...item, itemWasteCost: nextItemWasteCost, ...ingredientTransferAllocations((item.ingredientAllocations || []).filter(row => !row.isWasteAllocation), nextItemWasteCost, item.item, item.quantity) };
  if (isSoupTransferItem(item)) {
    const soupAllocation = applySoupPreparedFoodsAllocation(item, nextItemWasteCost);
    return soupAllocation ? { ...item, itemWasteCost: nextItemWasteCost, ...soupAllocation, allocationStatus: "ready" } : { ...item, itemWasteCost: nextItemWasteCost };
  }
  const allocations = Array.isArray(item.ingredientAllocations) ? item.ingredientAllocations : [];
  if (!allocations.length) return { ...item, itemWasteCost: nextItemWasteCost };
  const existingFallback = allocations.find((allocation) => allocation?.isPreparedFoodsFallback || allocation?.isResidualCostBalance);
  const fullItemFallback = allocations.find((allocation) => allocation?.ingredientMrn === "prepared-foods-fallback");
  if (allocations.length === 1 && fullItemFallback) {
    const fallback = applyPreparedFoodsFallback(nextItemWasteCost, item.fallbackReason || fullItemFallback.fallbackReason, fullItemFallback.glCode);
    return fallback ? {
      ...item,
      itemWasteCost: nextItemWasteCost,
      ...fallback,
      allocationStatus: "ready",
    } : {
      ...item,
      itemWasteCost: nextItemWasteCost,
      ingredientAllocations: [],
      allocationPerPortion: null,
      preparedFoodsFallback: false,
      allocationStatus: "error",
    };
  }
  const attributedComponents = allocations.filter((allocation) => allocation.isItemCostResidualAttribution).map((allocation) => {
    const {
      allocationPerPortion: _oldAllocation,
      isItemCostResidualAttribution: _oldAttribution,
      priceSourceNote: _oldNote,
      unitPrice: _oldUnitPrice,
      ...sourceComponent
    } = allocation;
    return { ...sourceComponent, residualAttributionEligible: true, allocationPerPortion: null };
  });
  const balanced = balanceIngredientAllocations({
    components: allocations.filter((allocation) => !allocation.isResidualCostBalance && !allocation.isResidualCostFallback && !allocation.isItemCostResidualAttribution).map((allocation) => {
      const {
        allocationScaleFactor: _oldFactor,
        isProportionallyAdjusted: _oldFlag,
        sourceAllocationPerPortion,
        ...sourceAllocation
      } = allocation;
      return {
        ...sourceAllocation,
        allocationPerPortion: Number(sourceAllocationPerPortion ?? allocation.allocationPerPortion),
      };
    }),
    unpricedComponents: [...(Array.isArray(item.unpricedComponents) ? item.unpricedComponents : []), ...attributedComponents],
    itemWasteCost: nextItemWasteCost,
    fallbackGlCode: allocations.find((allocation) => allocation?.isResidualCostFallback)?.glCode || existingFallback?.glCode || item.residualGlCode || PREPARED_FOODS_GL_CODE,
  });
  return {
    ...item,
    itemWasteCost: nextItemWasteCost,
    ...balanced,
    allocationStatus: balanced.pricingComplete ? "ready" : "review",
  };
}

export function refreshCopiedItems(items = [], catalogItems = []) {
  const catalogById = new Map(catalogItems.map((item) => [item.id, item]));
  return items.map((item) => {
    const { glGroups: _ignoredGlGroups, fromGlAccount: _fromGlAccount, toGlAccount: _toGlAccount, ...itemWithoutGl } = item;
    const latest = catalogById.get(item.catalogId);
    return latest ? normalizeTransferItemAllocations({
      ...itemWithoutGl,
      menu: latest.menu,
      item: latest.item,
      mrn: latest.mrn,
      portion: latest.portion,
      glReliability: latest.sharedCostSource === "operational-metadata" ? "source-backed" : itemWithoutGl.glReliability,
    }, latest.itemWasteCost) : normalizeTransferItemAllocations(itemWithoutGl);
  });
}

export function validateS4Transfer(transfer = {}) {
  return validateS4TransferWithOptions(transfer);
}

export function prepareTransferForExport(transfer = {}) {
  const issues = [];
  const items = (transfer.items || []).map((item, itemIndex) => {
    if (!item.catalogId) return item;
    const itemCost = Number(item.itemWasteCost);
    const itemReasons = [];
    if (!Number.isFinite(itemCost) || itemCost <= 0) itemReasons.push("Item + Waste Cost is missing or not positive");
    if ((item.unpricedComponents || []).length) itemReasons.push(`${item.unpricedComponents.length} ingredient price${item.unpricedComponents.length === 1 ? " is" : "s are"} unresolved`);
    if (REVIEW_COST_STATUS.test(String(item.costStatus || ""))) itemReasons.push(`cost status is ${item.costStatus}`);
    if (item.requiresVerification) itemReasons.push(...(item.verificationReasons || ["source mapping requires operator verification"]));

    const sourceAllocations = Array.isArray(item.ingredientAllocations) ? item.ingredientAllocations : [];
    let allocations = sourceAllocations.length ? sourceAllocations : [{
      ingredientMrn: item.mrn || "prepared-foods-review",
      ingredientName: item.item || "Prepared Foods review line",
      glCode: PREPARED_FOODS_GL_CODE,
      allocationPerPortion: !isIngredientTransfer(item) && Number.isFinite(itemCost) && itemCost > 0 ? itemCost : 0,
      isPreparedFoodsFallback: true,
      requiresVerification: true,
      verificationReasons: ["No ingredient allocation was available"],
    }];

    allocations = allocations.map((allocation) => {
      const reasons = [...itemReasons, ...(allocation.verificationReasons || [])];
      const originalGl = String(allocation.glCode || "");
      const originalAmount = Number(allocation.allocationPerPortion);
      if (!S4_GL_ACCOUNT_CODES.has(originalGl)) reasons.push("automatic G/L was unavailable; Prepared Foods fallback applied");
      if (!Number.isFinite(originalAmount) || originalAmount <= 0) reasons.push("allocation cost amount is missing or not positive");
      if (allocation.isPreparedFoodsFallback && !allocation.isSoupPreparedFoodsDefault && item.glReliability !== "source-backed") reasons.push("Prepared Foods fallback requires inspection");
      if (allocation.isSubstitutePrice && !allocation.substitutionApproved) reasons.push("substitute ingredient price requires inspection");
      if (allocation.requiresVerification) reasons.push("source allocation is marked for verification");
      const uniqueReasons = [...new Set(reasons.filter(Boolean))];
      return {
        ...allocation,
        glCode: S4_GL_ACCOUNT_CODES.has(originalGl) ? originalGl : PREPARED_FOODS_GL_CODE,
        allocationPerPortion: Number.isFinite(originalAmount) && originalAmount > 0 ? originalAmount : 0,
        requiresVerification: uniqueReasons.length > 0,
        verificationReasons: uniqueReasons,
      };
    });

    const allocated = allocationTotal(allocations);
    if (!isIngredientTransfer(item) && Number.isFinite(itemCost) && itemCost > allocated + 0.0001) {
      const remainder = rounded(itemCost - allocated);
      allocations.push({
        ingredientMrn: "prepared-foods-review-residual",
        ingredientName: "Prepared Foods review residual",
        quantity: 1,
        unit: "portion",
        recipeYield: 1,
        glCode: PREPARED_FOODS_GL_CODE,
        allocationPerPortion: remainder,
        isPreparedFoodsFallback: true,
        requiresVerification: true,
        verificationReasons: ["Item + Waste Cost remainder lacked a reliable ingredient allocation"],
      });
    }

    const preparedItem = { ...item, ingredientAllocations: allocations };
    allocations.forEach((allocation, allocationIndex) => {
      if (!allocation.requiresVerification) return;
      issues.push({
        itemIndex,
        allocationIndex,
        item: item.item || item.mrn || `Item ${itemIndex + 1}`,
        ingredient: allocation.ingredientName || allocation.ingredientMrn || `Allocation ${allocationIndex + 1}`,
        reasons: allocation.verificationReasons,
      });
    });
    return preparedItem;
  });
  return { transfer: { ...transfer, items }, issues };
}

export function transferReviewIssues(transfer = {}) {
  return prepareTransferForExport(transfer).issues;
}

export function validateS4TransferWithOptions(transfer = {}, { allowReviewRows = false } = {}) {
  const errors = {};
  const items = (transfer.items || []).filter((item) => item.catalogId);
  if (items.some(item => isIngredientTransfer(item) && ["error", "loading"].includes(item.allocationStatus))) errors.s4Lines = "Ingredient mapping must finish successfully before export.";
  if (!/^\d{5}$/.test(String(transfer.receivingProfitCenter || ""))) {
    errors.receivingProfitCenter = "Enter a 5-digit receiving profit center.";
  }
  if (String(transfer.eventId || "").length > 18) errors.eventId = "Event ID cannot exceed 18 characters.";
  const allocations = items.flatMap((item) => Array.isArray(item.ingredientAllocations) ? item.ingredientAllocations : []);
  if (allocations.length > S4_MAX_ROWS && !items.every(isIngredientTransfer)) errors.items = `S4 exports support up to ${S4_MAX_ROWS} ingredient lines.`;
  if (items.some((item) => !Array.isArray(item.ingredientAllocations) || !item.ingredientAllocations.length)) errors.s4Lines = "Every selected item needs an ingredient allocation before it can export.";
  if (allocations.some((allocation) => !S4_GL_ACCOUNT_CODES.has(String(allocation.glCode || "")) || (allowReviewRows ? !Number.isFinite(Number(allocation.allocationPerPortion)) || Number(allocation.allocationPerPortion) < 0 : !(Number(allocation.allocationPerPortion) > 0)))) {
    errors.s4Lines = allowReviewRows
      ? "Every export row needs an approved G/L code and a non-negative amount."
      : "Every ingredient allocation needs an approved G/L code and amount greater than zero.";
  }
  if (!allowReviewRows && items.some((item) => Number(item.residualCost) > 0 && !item.residualGlCode)) {
    errors.s4Lines = "Choose one chef-reviewed G/L code for every remaining Item + Waste Cost before export.";
  }
  if (!allowReviewRows && !errors.s4Lines && items.some((item) => !isIngredientTransfer(item) && Math.abs(allocationTotal(item.ingredientAllocations) - Number(item.itemWasteCost)) >= 0.0001)) {
    errors.s4Lines = "Every ingredient allocation must equal its current Item + Waste Cost before export.";
  }
  return errors;
}

export function validateTransfer(draft, transfers = [], { allowReviewRows = false } = {}) {
  const errors = {};
  const title = String(draft.title || "").trim();
  if (title.length < 3 || title.length > 100) errors.title = "Enter a title between 3 and 100 characters.";
  const normalizedTitle = normalizeTransferTitle(title);
  if (!draft.recordId && transfers.some((record) => normalizeTransferTitle(record.title) === normalizedTitle)) {
    errors.title = "That transfer title already exists. Titles must be globally unique.";
  }
  if (!draft.departingUnit) errors.departingUnit = "Choose a departing unit.";
  if (!draft.receivingUnit) errors.receivingUnit = "Choose a receiving unit.";
  if (draft.departingUnit && draft.departingUnit === draft.receivingUnit) errors.receivingUnit = "Receiving unit must be different from departing unit.";
  if (!draft.transferDate) errors.transferDate = "Choose a transfer date.";
  const completeItems = (draft.items || []).filter((item) => item.catalogId);
  if (!completeItems.length) errors.items = "Add at least one menu item.";
  if (!allowReviewRows && completeItems.some((item) => item.itemWasteCost == null || !Number.isFinite(Number(item.itemWasteCost)))) errors.items = "Every selected item needs an Item + Waste Cost before this transfer can be saved.";
  if (!allowReviewRows && completeItems.some((item) => Number(item.residualCost) > 0 && !item.residualGlCode)) errors.items = "Choose one chef-reviewed G/L code for every remaining Item + Waste Cost before saving.";
  if (!allowReviewRows && !errors.items && completeItems.some((item) => !isIngredientTransfer(item) && Math.abs(allocationTotal(item.ingredientAllocations) - Number(item.itemWasteCost)) >= 0.0001)) errors.items = "Every ingredient allocation must equal its current Item + Waste Cost before saving.";
  if (completeItems.some((item) => !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1)) {
    errors.items = "Every item count must be a whole number of 1 or more.";
  }
  if (draft.s4ExportVersion) Object.assign(errors, validateS4TransferWithOptions(draft, { allowReviewRows }));
  return errors;
}
