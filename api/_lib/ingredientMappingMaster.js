import { convertGlobalRecipeOutput, transferPackRecipeTree } from "./globalRecipeQuantities.js";
import {CYPRESS_SOURCE,isCypress,cypressRoot,cypressStandaloneComponent} from "./cypressTransferSpec.js";
import { bindWorkbookQuantityTree } from "./transferRecipeDrilldown.js";
import { corroboratedWasteNotSalt, reviewedRecipeTree } from "./reviewedTransferRecipeEvidence.js";
import DATA from "../data/ingredientMappingMaster.json" with { type: "json" };
import TARGET_LINKS from "../data/targetSaladBarIngredientLinks.json" with { type: "json" };
import {exactNameKey, attachReference, averageCompetingPrices, convertSameProduct} from "./ingredientPriceNormalization.js";
import { pilotPakoraDrilldown, pilotPriceBasis } from "./baltiPilotCostEvidence.js";
import { S4_GL_ACCOUNTS } from "../../src/features/transfer-tool/s4GlAccounts.js";
import { parseReferenceQuantity, convertReferenceQuantity, referenceUnit } from "../../src/features/transfer-tool/ingredientTransferContract.js";

// Alex approved an 8.5 oz weight per US cup for Ginger Paste 84042.1 only.
const GINGER_PASTE_MRN = "84042.1";
const GINGER_PASTE_OUNCES_PER_CUP = 8.5;
const glAccounts = new Map(S4_GL_ACCOUNTS.map(row => [row.code, row.category]));
const prefix = /^(?:AMZ|EURNA?|RA|EXC|SUB|THJV|THS)(?::|\s)/i;
// Conservative identity key: cuts may differ; food/product and preparation
// words remain. Brand-only or token-overlap matching is deliberately forbidden.
const identity = name => String(name || "").toLowerCase().replace(/(\d)\s*(?:"{1,2}|″|inches?\b)/g, "$1 inch").replace(/\b(sliced|julienned?|diced|chopped|minced|fresh)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");
// Alex approved alternate identities for the conflicting 7348 entries in the
// 12.18 resource. Keep the original recipe MRN in the returned audit evidence.
function approvedAlternateMrn(ingredient) {
  if (String(ingredient.mrn) !== "7348") return "";
  if (identity(ingredient.name) === "flour garbanzo bean") return "74348";
  if (identity(ingredient.name) === "sour cream real daisy") return "7346";
  return "";
}
// Alex approved these scoped accounting and culinary rules on Dec. 19.
const lemonJuiceMrns = new Set(["3533","3539","97888"]);
const produceGl = "4111012 Fresh Produce/Salad";
const redOnionSlice = exactNameKey('Onions, Red, Fresh, Each Slice, 1/4"');
function approvedPriceLink(ingredient, whenExactUnitMissing = false) {
  const mrn = String(ingredient.mrn);
  const name = exactNameKey(ingredient.name);
  if (!whenExactUnitMissing && mrn==="4254" && name===redOnionSlice)
    return {mrn:"168043",names:[redOnionSlice],reason:"Exact 1/4-inch slice identity; corrects the julienne MRN used by Recipe Drilldown"};
  if (whenExactUnitMissing && mrn==="1075" && name===exactNameKey("Bread, White, Loaf, Sliced, The Bread Guy Bakery, 1.6 oz") && referenceUnit(ingredient.unit)==="slice")
    return {mrn:"1074",names:[exactNameKey("Bread, White, Slice, 1.08 oz, Bimbo Bakehouse")],reason:"Alex-approved white sandwich bread slice cost; count unchanged, no loaf-weight conversion"};
  if (whenExactUnitMissing && mrn==="4253" && name===exactNameKey('Onions, Red, Fresh, Each Ring, 1/4"'))
    return {mrn:"4254",names:[exactNameKey('Onions, Red, Fresh, Julienne Sliced, 1/4"')],reason:"Approved julienne red onion for red onion rings, compatible units only"};
  if (whenExactUnitMissing && mrn==="3747" && name===exactNameKey("Mango, Chunks, Frozen-IQF"))
    return {mrn:"3748",names:[exactNameKey("Mango, Fresh, Peeled, Diced")],reason:"Approved fresh diced mango for frozen mango chunks, compatible units only"};
  return null;
}
// Kitchen costing estimates, not substitutions or changes to the saved order unit.
const estimatedDensity = new Map([
  ["111484",["Salad Dressing, Caesar, Creamy, Kraft, Bulk",2,"tbsp",29,"Kraft Heinz Creamy Caesar gallon jug nutrition label","https://www.kraftheinzawayfromhome.com/products/10021000705068-creamy-caesar-salad-dressing"]],
  ["47095",["Cheese, Queso Cotija, V&V Supremo",2,"tsp",5,"V&V Supremo grated Cotija nutrition label","https://www.vvsupremo.com/wp-content/uploads/2016/01/225-0051_Grated-Cotija_8oz_NF.pdf"]],
  ["1088",["Bulgur Wheat",1,"cup",140,"USDA SR28 dry bulgur NDB 20012", "https://www.ars.usda.gov/ARSUserFiles/80400535/Data/SR/SR28/reports/sr28fg20.pdf#page=41"]],
  ["16260",["Fennel, Fresh, Diced, Fine",1,"cup",85,"USDA FPED raw fennel bulb cup-equivalent; proxy for fine dice", "https://www.ars.usda.gov/ARSUserFiles/80400530/pdf/fped/FPED_1516.pdf#page=109"]],
  ["120457",["Cream, Whipping, Heavy, Fresh",1,"cup",238,"USDA SR28 heavy whipping cream, fluid, NDB 01053", "https://www.ars.usda.gov/ARSUserFiles/80400525/Data/SR/SR28/reports/sr28fg01.pdf#page=308"]],
  ["43587",["Sauce, Basil Pesto, No Nuts, Casa Di Lisio, Frozen",2,"tbsp",30,"Elki basil pesto specification; comparable nut-free pesto density, Casa Di Lisio identity unchanged", "https://www.elki.com/ecom_img/original-26-541-445e-basil-pesto.pdf"]],
  ["12608",["Paste, Miso, White, Miyako Oriental",1,"tbsp",18,"Hikari foodservice white miso; comparable density, Miyako identity unchanged", "https://hikarimiso.com/business_products/sai-10kg/"]],
  ["7702",["Peppers, Chili, Jalapeno, Fresh, Minced",1,"cup",90,"USDA SR28 raw jalapeno NDB 11979; sliced measure used as a minced proxy", "https://www.ars.usda.gov/ARSUserFiles/80400535/Data/SR/SR28/reports/sr28fg11.pdf#page=1298"]],
  ["7542",["Tomatoes, Diced in Juice, No Added Salt, Canned, Including Liquids",1,"cup",245,"USDA FPED tomatoes canned in juice, undrained", "https://www.ars.usda.gov/ARSUserFiles/80400530/pdf/fped/FPED_1516.pdf#page=114"]],
  ["3788",["Leeks, Fresh, Chopped",1,"each",89,"Canadian Nutrient File, edible raw leek, food code 2396", "https://aliments-nutrition.canada.ca/cnf-fce/serving-portion?id=2396"]]
]);
const indexed = new Map(), names = new Map(), exactIngredientIds = new Map();
const prepared = averageCompetingPrices(DATA.references);
export const ingredientRateAverages = prepared.adjusted;
for (const row of prepared.rows) {
  const list = indexed.get(row.mrn) || [];
  list.push(row);
  indexed.set(row.mrn, list);
  const name=exactNameKey(row.name), named=names.get(name)||[];
  named.push(row); names.set(name,named);
  if(row.parsed&&Number.isFinite(row.cost)){const ids=exactIngredientIds.get(name)||new Set();ids.add(row.mrn);exactIngredientIds.set(name,ids);}
}
const review = (ingredient, reason) => ({ ingredientMrn: ingredient.mrn || "", ingredientName: ingredient.name || "Unresolved ingredient", quantity: ingredient.quantity ?? null, unit: ingredient.unit || "", recipeYield: 1, glCode: "4111011", allocationPerPortion: 0, requiresVerification: true, verificationReasons: [reason], costStatus: "NEEDS REVIEW" });
export function priceIngredient(ingredient, references = DATA.references, { exactOnly = false, approvedWeightBasis = null } = {}) {
  const alternateMrn = approvedAlternateMrn(ingredient);
  let scopedLink = approvedPriceLink(ingredient);
  const lookupMrn = scopedLink?.mrn || alternateMrn || String(ingredient.mrn);
  const rowsFor = mrn => references === DATA.references ? indexed.get(mrn) || [] : references.filter(row => row.mrn === mrn).map(attachReference);
  let pool = rowsFor(lookupMrn);
  const pilotRates=ingredient.baltiPilot ? pilotPriceBasis(ingredient, rowsFor) : null;
  if(pilotRates?.rows) pool=pilotRates.rows;
  if (scopedLink) pool=pool.filter(row=>scopedLink.names.includes(exactNameKey(row.name)));
  // An exact MRN cannot authorize a different food. Conflicting identities
  // must never select a price merely because its quantity/UoM ranks first.
  const conflictedIdentity = new Set(pool.map(row => identity(row.name))).size > 1;
  if (alternateMrn || String(ingredient.mrn) === "7348" || conflictedIdentity) pool = pool.filter(row => identity(row.name) === identity(ingredient.name));
  if (lookupMrn==="48655" && exactNameKey(ingredient.name)==="wine cooking mirin") pool=pool.filter(row=>exactNameKey(row.name)==="wine cooking mirin sweet rice kikkoman");
  let substituted = Boolean(alternateMrn || scopedLink);
  if (!pool.length && !exactOnly && !scopedLink) {
    pool = references.filter(row => (!alternateMrn || row.mrn !== String(ingredient.mrn)) && identity(row.name) === identity(ingredient.name)).map(row => ({ ...row, parsed: parseReferenceQuantity(row.amount) }));
    substituted = pool.length > 0;
  }
  // This approval prices the occurrence by weight without changing its recipe or export quantity.
  if (approvedWeightBasis) {
    pool = pool.filter(row => String(row.mrn) === String(ingredient.mrn) && exactNameKey(row.name) === exactNameKey(ingredient.name) && row.parsed && convertReferenceQuantity(1, "ounce", row.parsed.unit) != null);
  }
  const directFor = row => approvedWeightBasis
    ? convertReferenceQuantity(approvedWeightBasis.quantity, "ounce", row.parsed.unit)
    : convertSameProduct(row.mrn, row.name, {quantity:ingredient.quantity,unit:ingredient.unit}, row.parsed.unit);
  const tofuCup = row => String(row.mrn)===String(ingredient.mrn) && ["7529","53210","145914"].includes(row.mrn) && exactNameKey(row.name)===exactNameKey(ingredient.name) ? [[{quantity:1,unit:"cup"},{quantity:252,unit:"g"}]] : [];
  const tofuConverted = row => convertGlobalRecipeOutput({quantity:ingredient.quantity,unit:ingredient.unit},row.parsed.unit,tofuCup(row));
  const standard = row => {
    if(pilotRates?.bridge && row.mrn===pilotRates.mrn){
      const converted=convertGlobalRecipeOutput({quantity:ingredient.quantity,unit:ingredient.unit},row.parsed.unit,[pilotRates.bridge]);
      if(converted!=null)return {converted,from:pilotRates.bridge[0],to:pilotRates.bridge[1],source:pilotRates.source,url:pilotRates.url};
    }
    const spec=estimatedDensity.get(String(row.mrn));
    const sameRecipeName=spec&&(exactNameKey(ingredient.name)===exactNameKey(spec[0])||
      (String(ingredient.mrn)==="7542"&&exactNameKey(ingredient.name)===exactNameKey("Tomatoes, Diced in Juice, Angela Mia, Canned")));
    if(!spec||String(row.mrn)!==String(ingredient.mrn)||exactNameKey(row.name)!==exactNameKey(spec[0])||!sameRecipeName)return null;
    const [,measure,unit,grams,source,url]=spec;
    const converted=convertGlobalRecipeOutput({quantity:ingredient.quantity,unit:ingredient.unit},row.parsed.unit,[[{quantity:measure,unit},{quantity:grams,unit:"g"}]]);
    return converted==null?null:{converted,measure,unit,grams,source,url};
  };
  const measured = row => String(row.mrn)===String(ingredient.mrn) ? convertGlobalRecipeOutput({quantity:ingredient.quantity,unit:ingredient.unit},row.parsed.unit,ingredient.packIngredientBridges) : null;
  const usable = rows => rows.filter(row => row.parsed && row.cost != null && Number.isFinite(row.cost) && row.cost >= 0).map(row => ({ ...row, converted: directFor(row) ?? measured(row) ?? tofuConverted(row) ?? standard(row)?.converted })).filter(row => row.converted != null);
  let candidates = usable(pool);
  if (!candidates.length && approvedWeightBasis) return review(ingredient, "Approved cucumber conversion requires a compatible price by weight on the exact ingredient MRN");
  if (!candidates.length && !scopedLink && !substituted) {
    const fallback = approvedPriceLink(ingredient, true);
    if (fallback) {
      const verified = usable(rowsFor(fallback.mrn).filter(row=>fallback.names.includes(exactNameKey(row.name)))).filter(row=>directFor(row)!=null);
      if (verified.length) { candidates=verified; scopedLink=fallback; substituted=true; }
    }
  }
  if (!candidates.length && exactOnly && !substituted && !scopedLink) {
    const name=exactNameKey(ingredient.name);
    const exactProduct=references===DATA.references ? (names.get(name)||[]) : references.filter(row=>exactNameKey(row.name)===name).map(attachReference);
    const valid=usable(exactProduct.filter(row=>String(row.mrn)!==lookupMrn && row.cost>0)).filter(row=>directFor(row)!=null);
    const ids=new Set(valid.map(row=>String(row.mrn)));
    const knownCodes=new Set(pool.filter(row=>exactNameKey(row.name)===name).map(row=>row.gl));
    if (ids.size===1 && name && (!knownCodes.size || (knownCodes.size===1 && valid.every(row=>knownCodes.has(row.gl))))) {
      candidates=valid; substituted=true; scopedLink={mrn:[...ids][0],reason:"Unique exact product name after formatting normalization; compatible unit and no G/L change"};
    }
  }
  if (!candidates.length && !substituted && !exactOnly) {
    pool = references.filter(row => row.mrn !== String(ingredient.mrn) && identity(row.name) === identity(ingredient.name)).map(row => ({ ...row, parsed: parseReferenceQuantity(row.amount) }));
    candidates = usable(pool);
    substituted = candidates.length > 0;
  }
  if (!candidates.length) return review(ingredient, "No verifiable ingredient reference price and compatible quantity/UoM");
  // Prefer a direct weight/volume/count basis over a recipe-specific density bridge.
  const direct = candidates.filter(row => directFor(row) != null);
  const comparable = direct.length ? direct : candidates;
  const exactUnit = comparable.filter(row => referenceUnit(row.parsed.unit) === referenceUnit(ingredient.unit));
  const ranked = exactUnit.length ? exactUnit : comparable;
  const exactAmount = ranked.filter(row => Math.abs(row.converted - row.parsed.quantity) < 1e-9);
  const eligible = exactAmount.length ? exactAmount : ranked;
  // Four-decimal source rounding is not a conflicting rate. Compare intervals
  // implied by source precision; genuinely incompatible bases fail closed.
  const intervals = eligible.map(row => ({ low: Math.max(0, row.cost - 0.00005) * row.converted / row.parsed.quantity, high: (row.cost + 0.00005) * row.converted / row.parsed.quantity }));
  // Allow only the displayed source rounding and a half-cent at the SINGLE finished serving.
  // For bulk items the relative cap keeps the same good rate from becoming invalid solely because of portion size.
  // An exact-price row must never conceal a competing G/L on the same measurement basis.
  const lo = Math.max(...intervals.map(r => r.low)), hi = Math.min(...intervals.map(r => r.high));
  const tolerance = Math.max(0.005, Math.max(0,hi)*0.005);
  const rateConflict = lo > hi + tolerance || (eligible.some(r=>r.cost===0) && eligible.some(r=>r.cost>0));
  const effectiveGl = row => {
    const name=exactNameKey(row.name);
    if (row.mrn==="6173" && name===exactNameKey('Peppers, Bell, Green, Fresh, Diced, Medium, 1/2"')) return produceGl;
    if (/^tofu(?: |$)/.test(name) || (lemonJuiceMrns.has(row.mrn) && /^(?:juice lemon(?: |$)|lemon juice(?: |$))/.test(name))) return produceGl;
    if (row.mrn==="76889" && name===exactNameKey("Garlic Cloves, Roasted, Foodmatch")) return "4111005 Grocery/Storeroom";
    if ((row.mrn==="108009" && name===exactNameKey("Chicken, Whole Fryer, 3 lb, Raw")) || (row.mrn==="15151" && name===exactNameKey("Chicken, Thigh, Bone-In, Skin On, 5.3 oz") && row.gl==="4111002 Meat/Poultry")) return "4111003 Meat/Poultry";
    if (row.mrn==="9598" && /^shrimp /.test(name)) return "4111004 Seafood";
    return row.gl;
  };
  const codeConflict = new Set(comparable.map(effectiveGl)).size > 1;
  if (rateConflict || codeConflict) return review(ingredient, codeConflict ? "Conflicting reference G/L codes on compatible units" : "Conflicting reference rates on compatible units");
  const row = [...eligible].sort((a, b) => b.parsed.quantity - a.parsed.quantity || a.sourceRow - b.sourceRow)[0];
  const classified = effectiveGl(row);
  const code = classified.match(/^\d{7}/)?.[0] || "";
  const label = classified.slice(8).trim();
  const validGl = glAccounts.has(code) && glAccounts.get(code) === label;
  if (!validGl && exactOnly) return review(ingredient, "Reference G/L code/category is not approved; no amount can be posted");
  const reasons = [...(!validGl ? ["Reference G/L code/category conflict; Prepared Foods fallback requires review"] : []), ...(substituted && row.mrn !== alternateMrn && !scopedLink ? ["Same-identity ingredient substitution requires review"] : []), ...(row.cost === 0 ? ["Reference cost is explicitly zero; verify before posting"] : [])];
  return { ingredientMrn: row.mrn, recipeIngredientMrn: ingredient.mrn, ingredientName: ingredient.name, quantity: ingredient.quantity, unit: ingredient.unit, recipeYield: 1, allocationPerPortion: row.cost / row.parsed.quantity * row.converted, unitPrice: row.cost / row.parsed.quantity, glCode: validGl ? code : "4111011", originalGl: row.gl, isSubstitutePrice: substituted, substitutionApproved: Boolean(scopedLink || (alternateMrn && row.mrn === alternateMrn)), ...(scopedLink ? {substitutionReason:scopedLink.reason} : {}), ...(classified!==row.gl ? {glOverrideReason:row.mrn==="6173" ? "Alex-approved Fresh Produce classification for diced green bell pepper (Dec. 21)" : "Alex-approved ingredient classification (Dec. 19)"} : {}), requiresVerification: reasons.length > 0, verificationReasons: reasons, priceSourceMrn: row.mrn, priceSourceRow: row.sourceRow, priceSourceSheet: "Ingredients", priceSourceQuantity: row.parsed.quantity, priceSourceUnit: row.parsed.unit, priceSourceCost: row.cost, ...(directFor(row)==null && measured(row)==null && tofuConverted(row)==null && standard(row) ? {priceSourceDensity:standard(row)} : {}), ...(directFor(row)==null && tofuCup(row).length && tofuConverted(row)!=null ? {priceSourceMeasurement:"Estimated 252 g per US cup, USDA SR28 firm tofu"} : {}), ...(row.rateAverage ? {priceSourceOriginalCost:row.originalCost,priceSourceRateAverage:row.rateAverage} : {}), priceSourceHash: row.priceSourceHash || DATA.resource.sha256, ...(approvedWeightBasis ? {priceSourceMeasurement:approvedWeightBasis.source} : {}), priceSourceConversion: `${ingredient.quantity} ${ingredient.unit} = ${row.converted} ${row.parsed.unit}`, priceSourceNote: `${DATA.resource.title}, Ingredients row ${row.sourceRow}` };
}

const knownLinkRepairRoots=new Set("5294.29 133954.1 148838.3 129693.5 9282.7 79691.32 63329.3 78211.2 217792.1 64175.3 121025 163498 142259 226776 67067.12 171040 10908.2 63517.3 134036.4 217792 77046.4 62342 101666.8 193556 101666.11 77139.72 197399.1 76908.2 176857.1 176857 140479 135194.3 184229 62303.4 193354 89516 191153 87152".split(" "));
export function resolveIngredientRecipe(mrn, requestedPortion = "", { recipes = DATA.recipes, references = DATA.references, quantity = 1, recipeInstances = null, useWorkbook = false, useGlobalPack = false, quantityPackPreference = "", libraryRows = null, libraryStatus = "", menu = "", drilldown = DATA.drilldown?.recipes, subrecipeMappings = DATA.drilldown?.subrecipes } = {}) {
  const orderedQuantity = Number(quantity);
  if (!Number.isFinite(orderedQuantity) || orderedQuantity <= 0) throw new Error("A positive requested transfer quantity is required.");
  if(useWorkbook&&recipes===DATA.recipes&&references===DATA.references){
    const id=String(mrn);
    const salad=/^(?:(?:AMZ:\s*)?(?:Commissary Salad Bar|Alex SupaBase Data Sheet|W&P\/MTO Salad Bar))$/i.test(menu);
    const cypress=cypressStandaloneComponent(id,menu);
    const taco=/^(?:AMZ:\s*)?Taco Total$/i.test(menu);
    const placeholder=!requestedPortion || /^\s*1\s*(?:plate(?: portion)?|portion|serving(?:\(s\))?)\s*$/i.test(requestedPortion);
    if(cypress?.role==="child"&&placeholder){mrn=cypress.mrn;requestedPortion=cypress.amount;}
    // Alex approved this one plated garnish for Gemini Chicken Teriyaki (Dec. 19).
    const geminiGarnish=quantityPackPreference==="gemini-teriyaki-garnish" && id==="4241" && menu==="AMZ: House of Teriyaki" && requestedPortion==="1.6 tsp";
    const standalone=geminiGarnish
      ? {mrn:id,name:"Onions, Green, Scallion, Each, Fresh, Bias Cut",amount:"1.6 tsp",source:"Chef-approved Gemini Chicken Teriyaki garnish, 2026-12-19"}
      : salad&&id==="62370"
      ? {mrn:"111484",name:"Salad Dressing, Caesar, Creamy, Kraft, Bulk",amount:"1 ounce",reason:"Approved replacement for legacy Caesar Dressing",source:"Kraft Creamy Caesar bulk label"}
      : salad&&id==="4877"
      ? {mrn:id,name:"Peas, Green, Frozen",amount:"1 pound",source:CYPRESS_SOURCE.name,bridges:[[{quantity:1,unit:"pound"},{quantity:2.835,unit:"cup"}]]}
      : taco&&id==="92942.3"
      ? {mrn:"47095",name:"Cheese, Queso Cotija, V&V Supremo",amount:"1 tbsp",source:CYPRESS_SOURCE.name}
      : cypress?.role==="leaf" ? {...cypress,source:CYPRESS_SOURCE.name} : null;
    if(standalone){
      const portion=parseReferenceQuantity(placeholder?standalone.amount:requestedPortion);
      const priced=portion?priceIngredient({mrn:standalone.mrn,name:standalone.name,...portion,packIngredientBridges:standalone.bridges},references,{exactOnly:true}):review({mrn:id,name:standalone.name},"Requested portion cannot be verified");
      const substitution=Boolean(standalone.reason || (cypress&&standalone.mrn!==id));
      const line={...priced,recipeIngredientMrn:id,occurrenceId:id+"/ingredient-0",recipePath:[id],recipePathNames:[standalone.name],recipeSourceSheet:standalone.source,
        ...(standalone.source===CYPRESS_SOURCE.name?{recipeSourceRow:salad?2:1}:{}),
        ...(substitution?{isSubstitutePrice:true,substitutionApproved:true,substitutionReason:standalone.reason||"Cypress plating spec specifies the purchasing MRN"}:{})};
      return {components:[line],pricedUnitQuantity:1,resource:DATA.resource,recipeName:standalone.name,recipePortion:placeholder?standalone.amount:requestedPortion};
    }
  }
  const requestedTarget = quantityPackPreference === "target" || /^(?:AMZ:\s*)?(?:Alex SupaBase Data Sheet|W&P\/MTO Salad Bar|Commissary Salad Bar)$/i.test(menu);
  // Scoped addition to the workbook: published Target Batch occurrence plus Dec. 18 exact ingredient rows. No runtime fuzzy match.
  const targetMappings = useWorkbook && quantityPackPreference && requestedTarget && recipes === DATA.recipes && references === DATA.references && TARGET_LINKS.priceSourceSha256 === DATA.resource.sha256 && String(mrn)!=="4522.1" ? TARGET_LINKS.recipes[String(mrn)] : null;
  const isPilot = useWorkbook && recipes === DATA.recipes && references === DATA.references && /^AMZ:\s*Balti Pilot$/i.test(menu);
  const mappings = (isPilot && String(mrn) === "169589" ? pilotPakoraDrilldown : null) || drilldown?.[String(mrn)] || subrecipeMappings?.[String(mrn)] || targetMappings;
  const usesTargetLinks = Boolean(targetMappings && mappings === targetMappings);
  const pack = useWorkbook && (useGlobalPack || quantityPackPreference) && recipes === DATA.recipes ? transferPackRecipeTree(String(mrn),requestedPortion,mappings,subrecipeMappings,{preferred:useGlobalPack ? "global" : quantityPackPreference === "auto" ? "" : quantityPackPreference,menu,exactIngredientIds,repair:references===DATA.references&&(/^AMZ:\s*Balti Pilot$/i.test(menu)||knownLinkRepairRoots.has(String(mrn))||(isCypress(menu)&&cypressRoot(mrn))||/^Everest MKT Composed Salads$/i.test(menu))}) : null;
  if (usesTargetLinks && pack?.source?.sha256 !== TARGET_LINKS.quantityPackSha256) throw new Error("Salad Bar ingredient links do not match the verified Target Batch.");
  const selectedMappings=pack?.repaired&&pack.effectiveMapping?[pack.effectiveMapping]:mappings;
  const reviewed = pack || (recipes === DATA.recipes ? reviewedRecipeTree(String(mrn), recipes) : null);
  const baseInstances = reviewed?.instances || recipeInstances || {};
  const archiveRecipe = id => recipes === DATA.recipes && String(id) === "191493"
    ? corroboratedWasteNotSalt(recipes[id]) : recipes[id];
  const sourceRoot = reviewed ? baseInstances[reviewed.root] : archiveRecipe(String(mrn));
  const libraryMatches = (libraryRows || []).filter(row => String(row.mrn) === String(mrn));
  const menuMatches = libraryMatches.filter(row => String(row.menu || "").toLowerCase() === String(menu || "").toLowerCase());
  const libraryReview = libraryStatus === "unavailable" ? "Menu Library is unavailable; live recipe version could not be verified" : "";
  const liveCandidates = menuMatches.length ? menuMatches : libraryMatches;
  const portionKey = value => String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
  const samePortion = (a,b) => {
    if (!a || !b) return false;
    if (portionKey(a) === portionKey(b)) return true;
    const x=parseReferenceQuantity(a),y=parseReferenceQuantity(b);
    return !!(x && y && Math.abs((convertReferenceQuantity(x.quantity,x.unit,y.unit) ?? Infinity)-y.quantity)<1e-9);
  };
  const compatiblePortion = (a,b) => samePortion(a,b) || (()=>{ const x=parseReferenceQuantity(a),y=parseReferenceQuantity(b); return !!(x && y && convertGlobalRecipeOutput(x,y.unit,sourceRoot?.packOutputBridges) != null); })();
  const exactPortionMatches = liveCandidates.filter(row=>samePortion(row.portion,sourceRoot?.portion));
  const activePortion = exactPortionMatches.length ? exactPortionMatches : liveCandidates.filter(row=>compatiblePortion(row.portion,sourceRoot?.portion));
  // Live menu records currently provide recipe identity, portion and yield, not
  // generally the nested quantities. Match those to recipe quantity evidence.
  // A name, portion, or rate alone never creates a missing amount.
  let versionReview = libraryReview;
  if (useWorkbook && !versionReview && menuMatches.length && sourceRoot?.portion && !activePortion.length) {
    versionReview = "Menu Library portion and ingredient quantity evidence refer to different recipe variants";
  }
  if (useWorkbook && !versionReview && !pack && menuMatches.length && activePortion.length > 1 && new Set(activePortion.map(row=>JSON.stringify([row.ingredientIdentity || "", row.revision || ""]))).size > 1) {
    versionReview = "Menu Library has multiple matching recipe versions; exact ingredient quantities could not be selected";
  }
  let quantityRoot = sourceRoot;
  if (useWorkbook && versionReview && sourceRoot) quantityRoot = {...sourceRoot,sourceReview:versionReview};
  const sourceChild = edge => {
    const instance = edge.sourceId && baseInstances[edge.sourceId];
    return instance && String(instance.mrn) === String(edge.mrn) ? instance : pack ? null : archiveRecipe(String(edge.mrn));
  };
  const bound = useWorkbook ? bindWorkbookQuantityTree(String(mrn), selectedMappings, quantityRoot, sourceChild) : null;
  const instances = bound?.instances || baseInstances;
  const linked = (id, sourceId) => {
    if (!sourceId || (!reviewed && !recipeInstances && !bound)) return archiveRecipe(id);
    const node = instances[sourceId];
    return node && String(node.mrn) === String(id) ? node : null;
  };
  const root = bound ? instances[bound.root] : sourceRoot;
  const occurrences = [];
  function visit(id, portions, path, ancestors, context = "", sourceId = "") {
    const recipe = linked(id, sourceId);
    if (!recipe || ancestors.includes(id)) { occurrences.push({ ...review({ mrn: id, name: recipe?.name || id }, recipe ? "Recipe cycle requires review" : "Nested recipe metadata unavailable"), occurrenceId: path, recipePath: [...ancestors, id], subrecipeName: context }); return; }
    if (recipe.sourceReview || recipe.occurrenceReview) {
      occurrences.push({ ...review({ mrn: id, name: `Unresolved ingredients for ${recipe.name}` }, recipe.sourceReview || recipe.occurrenceReview), occurrenceId: `${path}/source-review`, recipePath: [...ancestors, id], subrecipeName: context });
      portions = null;
    }
    for (const [index, source] of recipe.ingredients.entries()) {
      const quantity = source.quantity != null && source.yield > 0 && portions != null ? source.quantity / source.yield * portions : null;
      // A prefixed recipe must never be valued as an ingredient reference.
      if (prefix.test(source.name)) { visit(source.mrn, null, `${path}/ingredient-${index}`, [...ancestors, id], source.name); continue; }
      const ingredient = { ...source, quantity, baltiPilot: pack?.source?.name==="Balti Pilot Recipe Pack 1.pdf" && /^AMZ:\s*Balti Pilot$/i.test(menu) };
      const approvedWeightBasis = ancestors.length === 0 && String(id) === "108987" && String(source.mrn) === "2105"
        && exactNameKey(source.name) === exactNameKey("Cucumbers, Fresh, Scored, Sliced, Thin, Each Slice")
        && referenceUnit(source.unit) === "slice" && quantity > 0
        ? {quantity:quantity / 5 * 1.5,source:"Alex-approved Tuscan Vegetable Sandwich conversion, December 22, 2026: 5 slices = 1.5 oz by weight"} : null;
      const result = source.mappingReview ? review(ingredient, source.mappingReview)
        : quantity == null ? review(ingredient, "Recipe quantity/yield or parent UoM cannot be verified")
        : priceIngredient(ingredient, references, {exactOnly:useWorkbook, approvedWeightBasis});
      occurrences.push({ ...result, occurrenceId: `${path}/ingredient-${index}`, recipePath: [...ancestors, id], recipePathNames: [...ancestors.map(key => recipes[key]?.name || key), recipe.name || id], recipeInstanceId: sourceId || null, nonbillableRecipeWater: !!reviewed && /^(?:water(?:,\s*(?:tap|cold|hot|warm|potable|boiling|ice cold))?|ice,\s*cubes)$/i.test(source.name) &&
        (indexed.get(String(source.mrn)) ?? []).some(row=>row.cost === 0) && !(indexed.get(String(source.mrn)) ?? []).some(row=>row.cost > 0), subrecipeName: context, recipeSourceSheet: source.sourceSheet, recipeSourceRow: source.sourceRow, workbookDrilldownRow: usesTargetLinks || !(source.workbookRow>0) ? null : source.workbookRow });
    }
    for (const [index, edge] of recipe.edges.entries()) {
      const amount = parseReferenceQuantity(edge.amount), child = linked(edge.mrn, edge.sourceId), childPortion = parseReferenceQuantity(child?.portion);
      let converted = amount && childPortion ? convertGlobalRecipeOutput(amount, childPortion.unit, child?.packOutputBridges) : null;
      if (converted == null && amount && childPortion && String(edge.mrn) === GINGER_PASTE_MRN) {
        const cups = convertReferenceQuantity(amount.quantity, amount.unit, "cup");
        if (cups != null) converted = convertReferenceQuantity(cups * GINGER_PASTE_OUNCES_PER_CUP, "ounce", childPortion.unit);
      }
      const parentYield = edge.parentYield || recipe.batchServings;
      const childCount = converted != null && parentYield > 0 && portions != null ? converted / childPortion.quantity / parentYield * portions : null;
      visit(edge.mrn, childCount, `${path}/recipe-${index}`, [...ancestors, id], child?.name || edge.name, edge.sourceId);
    }
    if (!recipe.ingredients.length && !recipe.edges.length) occurrences.push({ ...review({ mrn: id, name: recipe.name }, "Recipe has no verified ingredient metadata"), occurrenceId: path, recipePath: [...ancestors, id], subrecipeName: context });
  }
  if (!root) {
    return { components: [{ ...review({ mrn: String(mrn), name: `Unresolved ingredients for MRN ${mrn}` }, "Recipe metadata unavailable; an ingredient price cannot stand in for a missing recipe"), occurrenceId: String(mrn), recipePath: [String(mrn)] }], resource: DATA.resource };
  }
  let portions = 1;
  if (requestedPortion && requestedPortion !== root.portion) {
    const requested = parseReferenceQuantity(requestedPortion), native = parseReferenceQuantity(root.portion);
    const converted = requested && native ? convertGlobalRecipeOutput(requested, native.unit, root?.packOutputBridges) : null;
    portions = converted == null ? null : converted / native.quantity;
  }
  // Select exact MRNs, rate bases, G/Ls and review states for ONE finished unit.
  // Ordered quantity is applied only after this immutable unit breakdown.
  visit(String(mrn), portions, String(mrn), [], "", bound?.root || reviewed?.root);
  return { components: occurrences, pricedUnitQuantity: 1, resource: DATA.resource, recipeName: root.name, recipePortion: root.portion, ...(pack ? {quantityPack:{name:pack.source.name,page:pack.page,sha256:pack.source.sha256,reportDate:pack.source.run}} : {}), ...(bound ? {drilldown: {sheet:usesTargetLinks ? "Ingredients + Target Batch" : pack?.repaired ? "Recipe pack + verified ingredient links" : "Recipe Drilldown", row:usesTargetLinks || !(bound.workbookRootRow>0) ? null : bound.workbookRootRow, variants:bound.variants}, quantityLibrary:{status:libraryStatus || "bundled-only", candidates:activePortion.length}} : {}) };
}
