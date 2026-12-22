import PACK from "../data/globalRecipeQuantityPack.json" with {type:"json"};
import BALTI_PILOT from "../data/baltiPilotQuantityPack.json" with {type:"json"};
import CORE from "../data/coreRecipeQuantityPack.json" with {type:"json"};
import PERIPHERY from "../data/peripheryRecipeQuantityPack.json" with {type:"json"};
import TARGET from "../data/targetRecipeQuantityPack.json" with {type:"json"};
import {parseReferenceQuantity as parse, convertReferenceQuantity as convert} from "../../src/features/transfer-tool/ingredientTransferContract.js";

import EASTSIDE from "../data/eastSideRecipeQuantityPack.json" with {type:"json"};
import {pilotLeafMrn,pilotChildMrn} from "./baltiPilotCostEvidence.js";
import {exactNameKey} from "./ingredientPriceNormalization.js";
import {CYPRESS_SOURCE,isCypress,cypressRoot,cypressPortionOverride,datePorkCapture} from "./cypressTransferSpec.js";
const packs = [["global",PACK],["core",CORE],["periphery",PERIPHERY],["target",TARGET],["eastside",EASTSIDE],["balti-pilot",BALTI_PILOT]];
const byMrn = new Map();
for (const [family,pack] of packs) for (const row of [...pack.recipes,...(pack.supplement||[])]) {
  const list = byMrn.get(row.mrn) || [];
  list.push({...row,family,quantitySource:row.quantitySource || pack.source}); byMrn.set(row.mrn,list);
}
const coreMenus = new Set(["cafe express curated salads","cafe express curated sandwiches","grill core","pizzas & flatbreads","pizzas and flatbreads","breakfast","cafe express soup","fresh five","deli core"]);
const globalMenus = new Set(["chiang mai","roam bbq","balti","porto","smokehouse bbq","lotus","house of teriyaki","bibimbowl","taco total","cypress","anisa","lemongrass + lime","street eats","naan nomad"]);
function menuFamily(menu) {
  const m=String(menu || "").trim().toLowerCase().replace(/^amz:[ ]*/, "");
  if (m === "balti pilot") return "balti-pilot";
  if (["alex supabase data sheet","w&p/mto salad bar","commissary salad bar"].includes(m)) return "target";
  return m==="fish market" || m==="carvery" ? "periphery" : coreMenus.has(m) ? "core" : globalMenus.has(m) ? "global" : "";
}
const normalizedName = value => String(value || "").normalize("NFKC").toLowerCase()
  .replace(/(\d)\s*(?:"{1,2}|″|inches?\b)/g,"$1 inch").replace(/[’‘]/g,"'")
  .replace(/[.]/g,"").replace(/\s*,\s*/g,", ").replace(/\s+/g," ").trim();

function outputBridges(capture) {
  const raw=capture.mrn==="8117.4"&&capture.family==="global"&&capture.pages[0]===455&&capture.outputNeed.endsWith("[56 lb, 4")
    ? capture.outputNeed+" oz]; 331 (1/2 cup)"
    : capture.mrn==="171040"&&capture.family==="global"&&capture.pages[0]===405 ? "28 lb, 4 oz" : capture.outputNeed||"";
  const [physical,...other]=raw.split(";");
  const measure=physical.match(/^([^\[]+?)(?:\s*\[([^\]]+)\])?$/);
  const r=other.join(";").trim().match(/^([\d,]+)\s*\(([^()]+(?:\(s\))?)\)$/);
  const m=measure && [raw,measure[1],measure[2],r?.[1],r?.[2]];
  if (!m) return [];
  const main=parse(m[1]?.trim()), weight=parse(m[2]?.trim()), native=parse(capture.portion);
  const requested=parse(m[4]?.trim()), requestedCount=Number(m[3]?.replace(/,/g,""));
  // Adjacent bracketed amounts describe the same cooked output of THIS recipe.
  const options=main&&weight ? [[main,weight]] : [];
  // Pilot index: 121.127 g/serving; p. 40: 26 lb 12 oz for 100 half-cup servings (121.34 g each).
  if(capture.family==="balti-pilot" && capture.mrn==="193119" && capture.yield===100 && native?.unit==="cup" && native.quantity===0.5) options.push([native,{quantity:1,unit:"serving"}]);
  if (capture.family==="balti-pilot" && native && requested && requestedCount===capture.yield && requested.quantity===1 && requested.unit==="serving") options.push([native,requested]);
  // Explicitly equate a requested portion with the standard output only when
  // the requested count equals the actual produced serving count and the
  // displayed request total corroborates the printed portion and count.
  const total=requested && main ? convert(main.quantity,main.unit,requested.unit) : null;
  if (requested && native && main && requestedCount===capture.yield &&
    total != null && Math.abs(total-requested.quantity*requestedCount) <= Math.max(1e-6,total*0.005)) {
    options.push([native,requested]);
  }
  if (main && weight && native && requested && requestedCount===capture.yield && native.unit===requested.unit && native.quantity===requested.quantity) {
    // A labeled ladle/portion is convertible only when the same page gives both batch measurements and the exact serving count.
    options.push([native,{quantity:main.quantity/capture.yield,unit:main.unit}]);
    options.push([native,{quantity:weight.quantity/capture.yield,unit:weight.unit}]);
  }
  // Prefer source-specific yields; only the unpaired sauce output needs the USDA estimate.
  if(capture.mrn==="83233" && (capture.family==="global"&&capture.pages[0]===504 || capture.family==="core"&&capture.pages[0]===748) && !weight)
    options.push([{quantity:1,unit:"cup"},{quantity:288,unit:"g"}]);
  // The table supplies standard portions; Portion Need supplies corresponding batch weight.
  const outputOunces=main && convert(main.quantity,main.unit,"ounce");
  if(capture.family==="global" && ["107142.156","87937"].includes(capture.mrn) && outputOunces>0 && native && capture.yield>0)
    options.push([native,{quantity:outputOunces/capture.yield,unit:"ounce"}]);
  if(capture.family==="global" && /100\s*\(6\s+(?:ounce|oz portion)\)/i.test(raw)) {
    if(capture.mrn==="83244.7") options.push([{quantity:1,unit:"plate"},{quantity:6,unit:"ounce"}]);
    if(capture.mrn==="107142.156" && outputOunces>0 && native?.unit==="cup")
      options.push([{quantity:1,unit:"plate"},{quantity:6*capture.yield*native.quantity/outputOunces,unit:"cup"}]);
  }
  // These exact published variants have a batch weight and a definitive table yield even when the ordered unit differs.
  if((capture.family==="eastside"&&[110].includes(capture.pages[0]) ||
      capture.family==="global"&&[94,321,405,27,144].includes(capture.pages[0])&&["10908.2","121025","171040","140479","184229"].includes(capture.mrn) ||
      capture.family==="target"&&["62342","67067.12"].includes(capture.mrn)) &&
      outputOunces>0 && native && capture.yield>0)
    options.push([native,{quantity:outputOunces/capture.yield,unit:"ounce"}]);
  if(capture.family==="target"&&capture.mrn==="62342"&&capture.pages[0]===35&&outputOunces>0&&native?.unit==="cup")
    options.push([{quantity:capture.yield*native.quantity,unit:"cup"},{quantity:outputOunces,unit:"ounce"}]);
  if(capture.family==="core"&&capture.mrn==="107290"&&capture.pages[0]===414&&native?.unit==="ounce")
    options.push([{quantity:1,unit:"serving"},native]);
  if(capture.mrn==="197617"&&native?.unit==="ounce"&&outputOunces===capture.yield*native.quantity)
    options.push([{quantity:1,unit:"serving"},native]);
  if(capture.family==="core"&&capture.mrn==="198596"&&capture.pages[0]===225&&native?.unit==="each"&&main&&convert(main.quantity,main.unit,"cup")===100)
    options.push([{quantity:1,unit:"each"},{quantity:100/capture.yield,unit:"cup"}]);
  // Named, counted kitchen measures on these pages are not universal aliases.
  if(capture.family==="core"&&capture.mrn==="18020"&&capture.pages[0]===578&&native?.unit==="serving")
    options.push([native,{quantity:1,unit:"each"}]);
  if(capture.family==="core"&&capture.mrn==="191368"&&capture.pages[0]===490&&native?.unit==="each")
    options.push([native,{quantity:1,unit:"serving"}]);
  if(capture.family==="core"&&capture.mrn==="134036.4"&&native?.unit==="sandwich")
    options.push([native,{quantity:1,unit:"each"}]);
  if(capture.family==="core"&&capture.mrn==="77046.4"&&native?.unit==="ladle-8oz"&&main&&capture.yield>0){
    const measured=convert(main.quantity,main.unit,"floz");
    if(measured!==null&&Math.abs(measured/capture.yield-8)<=0.05)
      options.push([native,{quantity:8,unit:"floz"}]);
  }
  // Scoped comparable-preparation estimates only where the recipe pack has no paired measurements.
  if(capture.family==="core"&&capture.mrn==="19294.5"&&capture.pages[0]===685&&!weight)
    options.push([{quantity:1,unit:"cup"},{quantity:135,unit:"g"}]);
  if(capture.family==="core"&&capture.mrn==="76857"&&capture.pages[0]===728&&!weight)
    options.push([{quantity:1,unit:"gallon"},{quantity:10,unit:"pound"}]);
  if(capture.family==="core"&&capture.mrn==="163498"&&capture.pages[0]===609&&native?.unit==="serving"&&outputOunces>0)
    options.push([native,{quantity:outputOunces*28.349523125/capture.yield/254,unit:"cup"}]);
  if(capture.mrn==="78549"&&capture.family==="global"&&capture.pages[0]===367&&weight&&native?.unit==="serving")
    options.push([native,{quantity:convert(weight.quantity,weight.unit,"ounce")/capture.yield,unit:"ounce"}]);
  if(cypressRoot(capture.mrn)&&native?.unit==="each")
    options.push([native,{quantity:1,unit:"plate"}],[native,{quantity:1,unit:"serving"}]);
  return options;
}

export function convertGlobalRecipeOutput(value, unit, bridges = []) {
  if (!value || !unit) return null;
  const direct=convert(value.quantity,value.unit,unit);
  if (direct!=null) return direct;
  for (const pair of bridges) for (const [from,to] of [pair,[pair[1],pair[0]]]) {
    const sourced=convert(value.quantity,value.unit,from.unit);
    const factor=convert(to.quantity,to.unit,unit);
    if (sourced!=null && factor!=null && from.quantity>0) return sourced/from.quantity*factor;
  }
  return null;
}

function componentMatchScore(capture,mapping) {
  const labels=new Map();
  for(const x of [...(mapping?.leaves || []),...(mapping?.children || [])]) {
    const k=normalizedName(x.name); labels.set(k,(labels.get(k)||0)+1);
  }
  let hits=0;
  for(const x of capture.components) {
    const k=normalizedName(x.name); if(!labels.get(k))continue;
    hits++; labels.set(k,labels.get(k)-1);
  }
  return hits;
}
function select(mrn, alternatives, desired, parentMrn, preferred = "", nameHint = "") {
  const candidates = byMrn.get(String(mrn)) || [];
  const pilot = candidates.filter(x=>x.family==="balti-pilot");
  const exact = preferred==="balti-pilot" && pilot.length ? pilot : candidates.filter(x=>x.family!=="balti-pilot");
  // Preserve established Core/Global choices. Periphery may fill a missing
  // exact MRN, but cannot replace an existing capture outside its menu scope.
  const previous = exact.filter(x=>x.family!=="target"&&x.family!=="eastside");
  const targeted = exact.filter(x=>x.family==="target");
  const east = exact.filter(x=>x.family==="eastside");
  const eligible = preferred==="eastside"&&east.length ? east : preferred==="target"&&targeted.length ? targeted : previous.length ? previous : exact.filter(x=>x.family!=="eastside");
  const established = eligible.filter(x=>x.family!=="periphery");
  const indexed = preferred!=="periphery" && established.length ? established : eligible;
  const identity = nameHint ? indexed.filter(x=>normalizedName(x.name)===normalizedName(nameHint)) : [];
  const rows = identity.length ? identity : indexed;
  if (!rows.length) return null;
  const target = parse(desired);
  let pairs = rows.flatMap(capture => {
    const native = parse(capture.portion);
    const bridged = !!(target && native && convertGlobalRecipeOutput(target,native.unit,outputBridges(capture))!=null);
    const portionPoints = !target ? 0 : bridged ? 2 : normalizedName(desired)===normalizedName(capture.portion) ? 2 : 0;
    const parentPoints=parentMrn && capture.parents.some(x=>x.mrn===String(parentMrn)) ? 3 : !parentMrn&&!capture.parents.length ? 1 : 0;
    return (alternatives?.length ? alternatives : [null]).map(mapping=>({capture,mapping,score:componentMatchScore(capture,mapping),portionPoints,parentPoints,familyPoints:preferred && capture.family===preferred ? 1 : 0}));
  });
  const maxOf=k=>Math.max(...pairs.map(r=>r[k]));
  for(const field of ["parentPoints","portionPoints","familyPoints","score"]) {
    const max=maxOf(field); pairs=pairs.filter(r=>r[field]===max);
  }
  // Different printed batches with the same root are safe only when the
  // structural quantity evidence is actually the same. Do not pick by name or page number.
  const captureSignatures=new Set(pairs.map(p=>JSON.stringify([p.capture.portion,p.capture.yield,p.capture.revision,p.capture.components.map(x=>[x.name,x.batchAmount])])));
  const mapSignatures=new Set(pairs.map(p=>JSON.stringify(p.mapping && [p.mapping.leaves.map(x=>x.mrn),p.mapping.children.map(x=>x.mrn)])));
  return {...pairs[0], ambiguous:captureSignatures.size>1 || mapSignatures.size>1};
}

export function transferPackRecipeTree(mrn, desiredPortion, rootMappings, subMappings = {}, {preferred = "",menu = "",exactIngredientIds,repair = false} = {}) {
  const knownFamily=/^Everest MKT Composed Salads$/i.test(menu)?"eastside":menuFamily(menu);
  const exactTarget = (knownFamily === "global" && ["19123","3758","7552","51971","4295","1665","187182","156121","90859","228203","92942.3","226776"].includes(String(mrn))) ||
    (knownFamily === "core" && String(mrn)==="68234.19");
  const useTarget = exactTarget || knownFamily==="target" || preferred==="target";
  const root=isCypress(menu)&&String(mrn)==="213388" ? {capture:datePorkCapture(),mapping:rootMappings?.[0]||null,ambiguous:false}
    : select(mrn,rootMappings,desiredPortion,"",useTarget ? "target" : ["periphery","eastside","balti-pilot"].includes(knownFamily) ? knownFamily : preferred || knownFamily);
  if(!root)return null;
  const instances=Object.create(null);
  let reviewId=-1, repaired=false;
  function bind(selected,key,ancestors=[]) {
    const {capture,mapping,ambiguous}=selected;
    const node={mrn:capture.mrn,name:capture.name,portion:capture.portion,batchServings:capture.yield,
      source:capture.quantitySource.name+", MenuWorks "+capture.quantitySource.run+(capture.mrn==="83233"&&capture.family==="global" ? "; volume estimate USDA SR28, 18 g/tbsp" : capture.mrn==="76857"&&capture.family==="core" ? "; volume estimate: Cattlemen's Carolina Tangy Gold spec, 10 lb per gallon" : capture.mrn==="19294.5"&&capture.family==="core" ? "; volume estimate: USDA FPED cooked chili peppers, 135 g/cup" : capture.mrn==="163498"&&capture.family==="core" ? "; volume estimate: USDA chili con carne with beans, 254 g/cup" : ""),sourcePage:capture.pages[0], sourceRevision:capture.revision,
      packOutputBridges:outputBridges(capture), ingredients:[],edges:[]};
    instances[key]=node;
    if (ancestors.includes(capture.mrn)) {node.sourceReview="Cycle in recipe pack links";return mapping;}
    if (ambiguous) node.sourceReview="Recipe pack and workbook do not uniquely identify the same recipe version";
    if (capture.unparsedCount) node.sourceReview="Global pack has unverified ingredient-table rows";
    const seen = new Set(), all=[...(mapping?.leaves || []).map(x=>({...x,role:"leaf"})), ...(mapping?.children || []).map(x=>({...x,role:"child"}))];
    const next=[...ancestors,capture.mrn];
    const canRepair=repair&&!ambiguous&&!capture.unparsedCount&&!mapping?.page;
    const update=canRepair ? {mrn:capture.mrn,name:capture.name,row:mapping?.row??reviewId--,leaves:[],children:[],issues:[]} : null;
    let changed=!mapping;
    for (const [index,component] of capture.components.entries()) {
      const label = normalizedName(component.name);
      const namedAliases = capture.mrn==="191153" ? {"eur: miso ginger vinaigrette":"128782","cabbage, chinese":"1161"}
        : capture.mrn==="87152" ? {"ingredient: noodles, rice sticks":"11002.1","cabbage, chinese":"1161"} : {};
      const allMatches=all.filter(x=>normalizedName(x.name)===label || (canRepair && namedAliases[label]===x.mrn));
      const matchingIdentities=new Set(allMatches.map(x=>x.role+":"+x.mrn));
      let exact=matchingIdentities.size===1 ? allMatches.find(x=>!seen.has(x.row) && (!mapping.page || (capture.family==="target" && capture.pages[0]===mapping.page && x.row===index+1 && (!x.amount || x.amount===component.batchAmount)))) : null;
      const spec=isCypress(menu)?cypressPortionOverride(capture,component,menu):null;
      if (canRepair && capture.family==="balti-pilot") {
        const childMrn=pilotChildMrn(capture.mrn,component.name);
        const leafMrn=pilotLeafMrn(capture.mrn,component.name);
        const id=childMrn||leafMrn;
        if (id && (!exact?.mrn || exact.mrn!==id)) {
          const matched=all.find(x=>x.mrn===id && x.role===(childMrn?"child":"leaf")) || (childMrn && subMappings[id]?.length===1 ? subMappings[id][0] : null);
          exact={...(childMrn?{leaves:[],children:[],issues:[]}:{}),...(matched||{}),mrn:id,name:component.name,row:matched?.row??reviewId--,role:childMrn?"child":"leaf"};
          changed=true;
        }
      }
      if(canRepair&&spec){
        const original=exact?.mrn===spec.mrn?exact:null;
        if(original)seen.add(original.row);
        const matchingChild=spec.role==="child" ? (mapping?.children||[]).find(x=>x.mrn===spec.mrn) : null;
        exact={...(matchingChild||original||{}),role:spec.role,mrn:spec.mrn,name:component.name,row:matchingChild?.row??original?.row??reviewId--};
        changed=true;
      }
      if(canRepair&&!exact?.mrn&&matchingIdentities.size<=1){
        const name=exactNameKey(component.name);
        const isRecipe=/^(?:AMZ|EURNA?|RA|EXC|SUB|THJV|THS)(?::|\s)/i.test(component.name);
        if(isRecipe){
          const knownAlias=capture.mrn==="191153"&&name===exactNameKey("EUR: Miso Ginger Vinaigrette")?"128782":"";
          const sameName = (a,b) => a===b || (capture.family==="balti-pilot" && a.replace(/\s+commissary$/i,"")===b.replace(/\s+commissary$/i,""));
          const kids = [...byMrn.values()].flat().filter(r=>r.mrn!==capture.mrn && (sameName(exactNameKey(r.name),name) || r.mrn===knownAlias));
          const scoped = kids.filter(r=>r.family==="balti-pilot");
          const linked = kids.filter(r=>r.family!=="balti-pilot" && r.parents.some(p=>p.mrn===capture.mrn));
          const ids=new Set((capture.family==="balti-pilot"&&scoped.length ? scoped : linked).map(r=>r.mrn));
          if(ids.size===1){
            const id=[...ids][0];
            const child=select(id,subMappings[id],component.batchAmount,capture.mrn,capture.family,component.name);
            if(child&&!child.ambiguous) exact={...(child.mapping||{leaves:[],children:[],issues:[]}),mrn:id,name:component.name,row:reviewId--,role:"child"};
          }
        } else {
          const ids=exactIngredientIds?.get(name);
          if(ids?.size===1)exact={mrn:[...ids][0],name:component.name,row:reviewId--,role:"leaf"};
          else if(capture.mrn==="142259"&&name===exactNameKey("Paste, Hot Red Pepper, Korean")&&exactIngredientIds?.get(exactNameKey("Paste, Hot Red Pepper, Korean (Gochujang)"))?.has("35468"))
            exact={mrn:"35468",name:component.name,row:reviewId--,role:"leaf"};
          else if(name==="water" && ids?.has("7641"))
            exact={mrn:"7641",name:component.name,row:reviewId--,role:"leaf"};
        }
        if(exact?.mrn)changed=true;
      }
      const selectedAmount=spec?.amount || component.batchAmount.split(" [")[0];
      const amount=parse(selectedAmount);
      const rawOutput=capture.family==="target"&&capture.mrn==="62342"&&capture.pages[0]===35 ? {quantity:31,unit:"cup"} : parse(String(capture.outputNeed || "").split(/[\[;]/)[0].trim());
      const batchWeight=parse((String(capture.outputNeed||"").match(/\[([^\]]+)\]/)||[])[1]);
      const pairedWeight=rawOutput && batchWeight && amount && convert(amount.quantity,amount.unit,batchWeight.unit);
      const matchingInput=rawOutput && amount && (convert(amount.quantity,amount.unit,rawOutput.unit) ??
        (["19167","3502","3506"].includes(capture.mrn)&&pairedWeight!=null&&Math.abs(pairedWeight-batchWeight.quantity)<=batchWeight.quantity*0.005?rawOutput.quantity:null));
      // Use a measured batch equivalence for the ingredient only when the
      // report describes a single ingredient and its input exactly reproduces that batch output.
      const packIngredientBridges=exact?.role==="leaf" && capture.components.length===1 && /^Ingredient:/i.test(capture.name) && matchingInput!=null && Math.abs(matchingInput-rawOutput.quantity) <= rawOutput.quantity*0.005 ? node.packOutputBridges : [];
      if (exact) seen.add(exact.row);
      if(exact?.role==="child" && exact.mrn) {
        const picked=select(exact.mrn,[exact],component.batchAmount,capture.mrn,capture.family,exact.name);
        const childKey=key+"/"+index;
        const updatedChild=picked?bind(picked,childKey,next):null;
        if(update){
          update.children.push(updatedChild?{...updatedChild,name:exact.name,row:exact.row}:exact);
          if(updatedChild&&updatedChild!==picked?.mapping)changed=true;
        }
        node.edges.push({mrn:exact.mrn,name:exact.name,amount:amount?selectedAmount:"", parentYield:spec?1:undefined,
          sourceId:childKey, packComponentPage:component.page, packMappingRow:exact.row});
      } else {
        if(update&&exact?.mrn)update.leaves.push({mrn:exact.mrn,name:exact.name,row:exact.row});
        node.ingredients.push({mrn:exact?.mrn || "",name:component.name,quantity:amount?.quantity ?? null,
          unit:amount?.unit || "", amount:selectedAmount,yield:spec?1:capture.yield,sourceSheet:spec?CYPRESS_SOURCE.name:node.source,
          sourceRow:spec?1:component.page, packMappingRow:exact?.row ?? null, packIngredientBridges,
          mappingReview:exact ? "" : "Recipe pack ingredient or subrecipe name has no unique exact MRN link on this workbook branch"});
      }
    }
    if(update&&(update.leaves.length||update.children.length)&&(changed||all.some(x=>!seen.has(x.row))||mapping?.issues?.length)){
      repaired=true;
      return update;
    }
    return mapping;
  }
  const effectiveMapping=bind(root,"global-pack");
  return {root:"global-pack",instances, source:root.capture.quantitySource || PACK.source, page:root.capture.pages[0],effectiveMapping,repaired};
}

export const globalPackRecipeTree = (mrn,portion,mappings,children) => transferPackRecipeTree(mrn,portion,mappings,children,{preferred:"global"});
export function sharedTransferQuantityResources(){
  return packs.map(([id,pack])=>({id,name:pack.source.name,scope:pack.source.scope,reportDate:pack.source.run,pages:pack.source.pages,recipeVariants:pack.recipes.length,distinctRecipeMrns:new Set(pack.recipes.map(x=>x.mrn)).size,reviewPages:pack.pageReview.length}));
}
export const globalQuantityPackInventory = () => ({source:PACK.source,recipes:PACK.recipes.length,supplement:PACK.supplement?.length || 0,reviewPages:PACK.pageReview});
