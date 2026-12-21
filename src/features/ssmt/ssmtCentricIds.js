import * as XLSX from "xlsx";
import { centricGroupExportNames, centricModifierExportNames } from "./ssmtCentricGroupNames.js";

const text = value => String(value ?? "").trim();
const key = value => text(value).toLocaleLowerCase("en-US");
const TYPES = ["Brand", "Menus", "Categories", "Items", "Modifier Groups", "Modifiers"];
const RECORD_TYPES = {Menu:"Menus", Category:"Categories", Item:"Items", "Modifier Group":"Modifier Groups", Modifier:"Modifiers"};
const PARENTS = {Menus:"Brand", Categories:"Menus", Items:"Categories", "Modifier Groups":"Items", Modifiers:"Modifier Groups"};
const itemName = item => text(item.name) && !/^new item$/i.test(text(item.name)) ? text(item.name) : text(item.label);
const isItem = item => item.recordType !== "divider" && item.rowType !== "divider";

// Identity maps belong to a destination menu, never to globally shared groups.
export function centricIdentity(menu, type, localId) {
  const link = menu?.centricLink;
  if (!link || link.menuId !== menu.id) return {};
  return link.entities?.[type]?.[localId] || {};
}
export function centricCategoryKey(menu, name) {
  const divider=menu.items?.find(i=>!isItem(i) && key(i.title || "Items")===key(name));
  return divider ? `divider:${divider.id}` : text(name).toUpperCase();
}
export function centricSignature(menu, groups) {
  return JSON.stringify([menu, groups]);
}
export function parseCentricIds(workbook, filename = "") {
  const read = name => {
    const sheet = workbook.Sheets[name];
    if (!sheet) throw new Error(`Missing Centric sheet: ${name}.`);
    const rows = XLSX.utils.sheet_to_json(sheet, {header:1, raw:true, defval:"", blankrows:false});
    const headers = rows.shift() || [];
    const required = name === "Relationships" ? ["Record Type","Record Name","Parent Name","Record ID","Parent ID"] : ["id","name"];
    if (required.some(h => !headers.includes(h)) || new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length) throw new Error(`Invalid headers in ${name}.`);
    return rows.filter(row => row.some(v => text(v))).map(row => Object.fromEntries(headers.filter(Boolean).map(h => [h,text(row[headers.indexOf(h)])])));
  };
  const entities = Object.fromEntries(TYPES.map(type => [type,read(type).map(row => Object.fromEntries(["id","name","mrn","posid","unique_id"].filter(field=>row[field] !== undefined).map(field=>[field,row[field]])))]));
  const relationships = read("Relationships");
  if (!workbook.Sheets.Glossary) throw new Error("Missing Centric sheet: Glossary.");
  return {filename,entities,relationships};
}
function sourceErrors(source) {
  const errors=[];
  for (const type of TYPES) {
    const rows=source.entities[type] || [];
    if(rows.some(r=>!r.id || !r.name)) errors.push(`${type}: every source row needs an ID and name.`);
    if(new Set(rows.map(r=>r.id)).size!==rows.length) errors.push(`${type}: duplicate source IDs.`);
  }
  for(const r of source.relationships) {
    const type=RECORD_TYPES[r["Record Type"]], parent=PARENTS[type];
    const entity=source.entities[type]?.find(e=>e.id===r["Record ID"]);
    const owner=source.entities[parent]?.find(e=>e.id===r["Parent ID"]);
    if(!entity || !owner || entity.name!==r["Record Name"] || owner.name!==r["Parent Name"]) errors.push(`Invalid relationship: ${r["Record Type"]} / ${r["Record Name"]}.`);
  }
  if(source.entities.Brand.length!==1 || source.entities.Menus.length!==1) errors.push("Select a workbook containing one Centric brand and one menu.");
  return errors;
}
export function previewCentricIds(menu, groups, source) {
  const errors=sourceErrors(source), matches=[], missing=[], entities={};
  let groupNames = new Map(), modifierNames = new Map();
  try { groupNames = centricGroupExportNames(menu, groups); modifierNames = centricModifierExportNames(menu, groups); } catch (error) { errors.push(error.message); }
  const put=(type,localId,candidates,label)=>{
    if(candidates.length!==1) {
      (candidates.length>1?errors:missing).push(`${type}: ${label} — ${candidates.length>1?"ambiguous":"no matching ID"}.`);
      return null;
    }
    const candidate=candidates[0], previous=centricIdentity(menu,type,localId);
    if(previous.id && (previous.id!==candidate.id || ["posid","unique_id"].some(f=>previous[f] && previous[f]!==candidate[f]))) {
      errors.push(`${label}: existing Centric identity conflicts with this file.`);return null;
    }
    const collision=matches.find(m=>m.type===type && m.identity.id===candidate.id && m.localId!==localId);
    if(collision && type!=="Modifiers") {errors.push(`${label}: one Centric ID matches multiple local records.`);return null;}
    (entities[type] ||= {})[localId]=candidate;matches.push({type,localId,label,identity:candidate});return candidate;
  };
  if(menu.type==="New Unit Openings" || menu.stations?.length || menu.items.some(i=>i.dividerKind==="submenu" || i.additionalSubmenuIds?.length)) errors.push("ID attachment currently requires one menu without station or sub menu memberships.");
  const brand=put("Brand",menu.id,source.entities.Brand.filter(r=>key(r.name)===key(menu.name)),menu.name);
  const linkedMenu=put("Menus",menu.id,source.entities.Menus.filter(r=>[key(menu.centricMenuName),key(menu.name)].includes(key(r.name))),menu.centricMenuName || menu.name);
  if(!brand || !linkedMenu) errors.push("Brand and menu names must match the selected destination before attaching IDs.");
  if(brand && linkedMenu && !source.relationships.some(r=>r["Record ID"]===linkedMenu.id && r["Parent ID"]===brand.id)) errors.push("Menu is not linked to the source brand.");
  const childCandidates=(type,parent,name,mrn)=>{
    if(!parent)return [];
    const allowed=new Set(source.relationships.filter(r=>RECORD_TYPES[r["Record Type"]]===type && r["Parent ID"]===parent.id).map(r=>r["Record ID"]));
    const named=source.entities[type].filter(r=>allowed.has(r.id) && key(r.name)===key(name));
    if(type==="Items" && named.length && (!text(mrn) || /^n\s*\/\s*a$/i.test(text(mrn)) || named.some(r=>r.mrn!==text(mrn)))) {
      errors.push(`${name}: item MRN must exactly match the Centric record before attaching an ID (SSMT: ${text(mrn) || "blank"}; Centric: ${named.map(r=>r.mrn || "blank").join(", ")}).`);return [];
    }
    if(type==="Modifiers" && named.length && text(mrn) && !/^n\s*\/\s*a$/i.test(text(mrn)) && named.every(r=>r.mrn!==text(mrn))) {
      errors.push(`${name}: modifier MRN conflicts with the Centric record (SSMT: ${text(mrn)}; Centric: ${named.map(r=>r.mrn || "blank").join(", ")}).`);return [];
    }
    return named.filter(r=>!text(mrn) || /^n\s*\/\s*a$/i.test(text(mrn)) || r.mrn===text(mrn));
  };
  let categoryName="";
  const categoryMap=new Map(), usedGroups=new Map();
  for(const item of menu.items) {
    if(!isItem(item)){categoryName=text(item.title || "Items").toUpperCase();continue;}
    const category=categoryName || text(item.category || "Items").toUpperCase();
    if(!categoryMap.has(category))categoryMap.set(category,put("Categories",centricCategoryKey(menu,category),childCandidates("Categories",linkedMenu,category),category));
    const found=put("Items",item.id,childCandidates("Items",categoryMap.get(category),itemName(item),item.mrn),itemName(item));
    for(const ref of item.modifierGroups || []) {
      if(!text(ref) || /^n\s*\/\s*a$/i.test(text(ref)))continue;
      const byId=groups.filter(g=>g.id===ref);
      const local=byId.length?byId:groups.filter(g=>key(g.name)===key(ref));
      if(local.length!==1){errors.push(`${itemName(item)}: unresolved modifier group ${ref}.`);continue;}
      const group=local[0], candidates=childCandidates("Modifier Groups",found,groupNames.get(group.id) || group.name);
      const previous=usedGroups.get(group.id);
      if(previous && candidates.length===1 && previous.id!==candidates[0].id){errors.push(`${group.name}: shared local group has different Centric IDs.`);continue;}
      if(previous) {
        if(candidates.length>1){errors.push(`${group.name}: ambiguous modifier group for ${itemName(item)}.`);continue;}
        if(!candidates.some(c=>c.id===previous.id))errors.push(`${group.name}: missing relationship to ${itemName(item)}.`);
        continue;
      }
      const matched=put("Modifier Groups",group.id,candidates,`${itemName(item)} / ${group.name}`);
      if(matched)usedGroups.set(group.id,matched);
      for(const choice of group.choices || [])put("Modifiers",`${group.id}/${choice.id}`,childCandidates("Modifiers",matched,modifierNames.get(`${group.id}/${choice.id}`) || choice.label || choice.name,choice.mrn),`${group.name} / ${choice.label || choice.name}`);
    }
  }
  const unmatched=TYPES.flatMap(type=>source.entities[type].filter(r=>!matches.some(m=>m.type===type && m.identity.id===r.id)).map(r=>`${type}: ${r.name}`));
  return {menuId:menu.id, signature:centricSignature(menu,groups), source, errors:[...new Set(errors)], missing:[...new Set(missing)], unmatched, matches, entities};
}
export function applyCentricIds(menu, groups, preview) {
  if(centricSignature(menu,groups)!==preview.signature)throw new Error("Menu or modifiers changed after preview. Upload again.");
  const fresh=previewCentricIds(menu,groups,preview.source);
  if(fresh.errors.length)throw new Error(fresh.errors.join(" "));
  if(!fresh.matches.some(m=>m.type==="Items"))throw new Error("No item identities matched.");
  const merged=structuredClone(menu.centricLink?.menuId===menu.id ? menu.centricLink.entities : {});
  for(const [type,entries] of Object.entries(fresh.entities)) merged[type]={...merged[type],...entries};
  return {...menu,centricLink:{menuId:menu.id,source:preview.source.filename,entities:merged}};
}
