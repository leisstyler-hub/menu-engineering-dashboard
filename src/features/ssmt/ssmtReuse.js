// Pure SSMT reuse/naming rules. Never mutate a source or infer missing recipe facts.
const clone = (value) => structuredClone(value);
const text = (value) => String(value ?? "").trim();
const key = (value) => text(value).toLocaleLowerCase("en-US");
const newId = (prefix) => `${prefix}-${globalThis.crypto.randomUUID()}`;
export const FOOD_TYPES = {
  FSK: "Baked (Baked Goods)",
  FKB: "Breakfast Plate",
  FKS: "Breakfast Side",
  FBB: "Burger",
  FSB: "Burrito",
  FSC: "Candy",
  FSX: "Chips",
  FBC: "Cookie",
  FFF: "Fries",
  FSF: "Fruit",
  FSG: "Grain",
  FGB: "Grain Bar",
  FLH: "Hot Dog",
  FSI: "Ice Cream",
  FNN: "Nachos",
  FSN: "Nuts/Seeds",
  FFA: "Other Finger Food",
  FSO: "Other Food",
  FSA: "Pasta/Noodle",
  FPZ: "Pizza",
  FSP: "Platter",
  FPC: "Popcorn",
  FPP: "Pretzel",
  FBP: "Protein Bar",
  FSQ: "Quesadilla",
  FSR: "Rice",
  FFR: "Rings",
  FSS: "Salad",
  FBS: "Sandwich",
  FSW: "Sandwich Wrap",
  FLS: "Sausage",
  FSL: "Soup/Chili",
  FFS: "Sticks",
  FSZ: "Sushi",
  FST: "Tacos",
  FTT: "Tenders",
  FFT: "Tots",
  FSV: "Veggies",
  FTW: "Wings",
  FSY: "Yogurt",
};
export const PROTEINS = {
  FSH: "Fish",
  "": "None (confirmed)",
  LAM: "Lamb",
  VEG: "Meat Alternative",
  MLT: "Multiple",
  PRK: "Pork",
  SAU: "Sausage",
  SHF: "Shellfish",
  BEF: "Beef",
  CHK: "Chicken",
  TUR: "Turkey",
};
export const isMenuItem = (item) => item.recordType !== "divider" && item.rowType !== "divider";
// Legacy worksheets use N/A (and empty cells) to explicitly mean no modifiers.
const modifierRefs = (item) => (item.modifierGroups || []).filter(
  (ref) => typeof ref === "object" || (text(ref) && key(ref) !== "n/a"),
);
export function replaceConcept(fixy, designation) {
  if (!text(designation) || /[|\r\n]/.test(designation))
    throw new Error("Enter a valid destination FIXY designation.");
  const parts = text(fixy).split("|").map(text);
  if (
    parts.length !== 3 ||
    !/^[RCMV] [A-Z]{3}$/.test(parts[0]) ||
    !parts[1] ||
    !parts[2]
  )
    throw new Error(
      "Source FIXY is missing or malformed. Review it before importing.",
    );
  return `${parts[0]} | ${text(designation).toUpperCase()} | ${parts[2]}`;
}
export function groupsForItem(item, groups, menu) {
  return modifierRefs(item)
    .map((ref) => {
      if (typeof ref === "object") return ref;
      const exact = groups.find((g) => g.id === ref);
      if (exact) return exact;
      const candidates = groups.filter(
        (g) => !g.independentCopy && key(g.name) === key(ref),
      );
      if (candidates.length === 1) return candidates[0];
      const scoped = menu
        ? candidates.filter(
            (g) => key(g.menuName || g.sourceSheet) === key(menu.name),
          )
        : [];
      return scoped.length === 1 ? scoped[0] : undefined;
    })
    .filter(Boolean);
}
export function importItemIssue(item, groups, menu) {
  try { replaceConcept(item.fohColumn, "REVIEW"); }
  catch { return "Source FIXY missing or malformed. Correct it in the source menu before importing."; }
  const missing = modifierRefs(item).filter(
    (ref) => !groupsForItem({ modifierGroups: [ref] }, groups, menu).length,
  );
  return missing.length
    ? `Missing or ambiguous modifier reference: ${missing.map(ref => typeof ref === "object" ? ref.name || ref.id : text(ref)).join(", ")}. Review the source item's modifiers before importing.`
    : "";
}
export function loadGroups(groups, existing = [], allowCopies = false) {
  return groups
    .filter(
      (g) => allowCopies || !existing.some((e) => key(e.name) === key(g.name)),
    )
    .map((group) => {
      const copy = clone(group);
      copy.defaultFields = {};
      copy.id = newId("modifier");
      copy.independentCopy = true;
      copy.sourceGroupId = group.id;
      copy.lockedForCentric = false;
      copy.choices = (copy.choices || []).map((c) => ({
        ...c,
        priceDefault: false,
        mrnDefault: false,
        id: newId("choice"),
      }));
      return copy;
    });
}
export function isDuplicateItem(item, destination) {
  return destination.items.some(
    (existing) =>
      (item.mrn && text(existing.mrn) === text(item.mrn)) ||
      key(existing.label || existing.name) === key(item.label || item.name),
  );
}
export function importItems(
  source,
  destination,
  itemIds,
  groups,
  allowCopies = false,
  options = {},
) {
  if (source.phase !== "IT complete" && !(options.matchMrn && !/^n\s*\/\s*a$/i.test(text(options.matchMrn)) && itemIds.length === 1 && source.items.some(row => row.id === itemIds[0] && isMenuItem(row) && text(row.mrn) === text(options.matchMrn))))
    throw new Error("Only IT complete menus can supply imported items.");
  if (options.inheritFixy !== false && !text(destination.fixyDesignation))
    throw new Error("Enter the destination FIXY designation first.");
  const items = [],
    copies = [];
  for (const original of source.items.filter(
    (i) => isMenuItem(i) && itemIds.includes(i.id),
  )) {
    if (
      !allowCopies &&
      isDuplicateItem(original, {
        ...destination,
        items: [...destination.items, ...items],
      })
    )
      continue;
    const issue = importItemIssue(original, groups, source);
    if (issue) throw new Error(`${original.label || original.name}: ${issue} No items were imported.`);
    const item = clone(original);
    if (options.inheritFixy !== false) item.fohColumn = replaceConcept(
      item.fohColumn,
      destination.fixyDesignation,
    );
    item.id = newId("item");
    item.lockedForCentric = false;
    item.additionalSubmenuIds = [];
    const matched = groupsForItem(original, groups, source);
    const attached = loadGroups(matched, [], true);
    item.modifierGroups = attached.map((g) => g.id);
    item.importSource = { menuId: source.id, itemId: original.id, mrn:original.mrn, description: original.description || "" };
    if (original.reviewBasis) item.reviewBasis = clone(original.reviewBasis);
    else if (source.reviewTrackingVersion) item.reviewBasis = {source:"new"};
    // Existing source evidence is not silently promoted into a fabricated review.
    item.stationId = options.stationId || "";
    items.push(item);
    copies.push(...attached);
  }
  return { items, groups: copies };
}
export function exactMrnMatches(mrn, menus, destinationId) {
  const exact = text(mrn);
  if (!exact || /^n\s*\/\s*a$/i.test(exact)) return [];
  return menus.filter(menu => menu.id !== destinationId && menu.phase === "IT complete")
    .flatMap(menu => (menu.items || []).filter(item => isMenuItem(item) && text(item.mrn) === exact)
      .map(item => ({ menuId: menu.id, menuName: menu.name, item })));
}
// Passive lookup across all menus; never count the row being edited as its own match.
export function buildMrnMatchIndex(menus = []) {
  const index = new Map();
  for (const menu of menus) for (const item of menu.items || []) {
    if (!isMenuItem(item)) continue;
    const key = text(item.mrn);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push({menuId:menu.id, menuName:menu.name, item});
  }
  return index;
}
// The editor supplies immutable menu objects. Reindex only changed menus while
// keeping the previous index intact for existing renders and review snapshots.
export function updateMrnMatchIndex(previous, menus = []) {
  const byId=new Map(menus.map(menu=>[menu.id,menu]));
  if(!previous || byId.size!==menus.length || previous.byId.size!==previous.menus.length)
    return {menus,byId,index:buildMrnMatchIndex(menus)};
  const changed=new Set([...previous.byId.keys(),...byId.keys()].filter(id=>previous.byId.get(id)!==byId.get(id)));
  const reordered=menus.some((menu,i)=>previous.menus[i]?.id!==menu.id);
  if(!changed.size&&!reordered)return previous;
  const index=new Map(previous.index), additions=buildMrnMatchIndex(menus.filter(menu=>changed.has(menu.id)));
  const affected=new Set(additions.keys());
  for(const id of changed)for(const item of previous.byId.get(id)?.items||[])if(isMenuItem(item))affected.add(text(item.mrn));
  const rank=new Map(menus.map((menu,i)=>[menu.id,i]));
  for(const key of affected){
    const matches=[...(index.get(key)||[]).filter(match=>!changed.has(match.menuId)),...(additions.get(key)||[])];
    matches.sort((a,b)=>rank.get(a.menuId)-rank.get(b.menuId));
    if(matches.length)index.set(key,matches);else index.delete(key);
  }
  if(reordered)for(const [key,matches] of index)if(!affected.has(key))index.set(key,[...matches].sort((a,b)=>rank.get(a.menuId)-rank.get(b.menuId)));
  return {menus,byId,index};
}
export function matchingMrnItems(mrn, menus = [], menuId, itemId) {
  const exact = text(mrn);
  if (!exact || /^n\s*\/\s*a$/i.test(exact)) return [];
  if (menus instanceof Map) return (menus.get(exact) || []).filter(match =>
    !(match.item.id === itemId && (menuId === undefined || match.menuId === menuId)));
  return menus.flatMap(menu => (menu.items || [])
    .filter(candidate => isMenuItem(candidate) && text(candidate.mrn) === exact &&
      !(candidate.id === itemId && (menuId === undefined || menu.id === menuId)))
    .map(item => ({menuId:menu.id, menuName:menu.name, item})));
}
export function approvedMatches(item, menus) {
  return menus
    .filter((m) => m.phase === "IT complete")
    .flatMap((menu) =>
      (menu.items || [])
        .filter(
          (i) =>
            isMenuItem(i) &&
            text(i.fohColumn) &&
            ((item.mrn && text(i.mrn) === text(item.mrn)) ||
              key(i.label || i.name) === key(item.label || item.name)),
        )
        .map((candidate) => ({
          menuId: menu.id,
          menuName: menu.name,
          item: candidate,
          status: "POSSIBLE MATCH",
        })),
    );
}
export function generateFixy(item, menu, facts) {
  if (!text(menu.fixyDesignation) || /[|\r\n]/.test(menu.fixyDesignation))
    throw new Error("Enter this menu’s FIXY designation before generating.");
  if (!(menu.items || []).some(isMenuItem))
    throw new Error(
      "This menu has zero items. Add an item before generating FIXY.",
    );
  if (!FOOD_TYPES[facts.type]) throw new Error("Select an approved food type.");
  if (!["ENT", "SNK"].includes(facts.service))
    throw new Error("Confirm entrée or side/snack.");
  if (!Object.hasOwn(PROTEINS, facts.protein))
    throw new Error("Confirm the protein classification; unknown is not None.");
  if (!["R", "C", "M", "V"].includes(facts.business || "R"))
    throw new Error("Select an approved business.");
  let name = text(item.label || item.name).toUpperCase();
  if (!name || /[|\r\n]/.test(name))
    throw new Error("Review the item label before generating.");
  const concept = text(menu.fixyDesignation).toUpperCase();
  if (facts.cafeSoup12Fo) {
    if (
      concept !== "CAFE EXPRESS" ||
      facts.type !== "FSL" ||
      facts.service !== "SNK" ||
      (facts.business || "R") !== "R"
    )
      throw new Error(
        "12 FO soup convention requires Restaurant / CAFE EXPRESS / Soup / SNK.",
      );
    name = name.replace(/\s+12 FO$/, "");
    return `R FSL | CAFE EXPRESS | ${name} 12 FO SNK`;
  }
  return `${facts.business || "R"} ${facts.type} | ${concept} | ${name} ${facts.service}${facts.protein ? ` ${facts.protein}` : ""}`;
}


export function noExperienceReviewNeeded(item, menus = [], menuId) {
  if (!text(item.mrn) || /^n\s*\/\s*a$/i.test(text(item.mrn))) return false;
  if (matchingMrnItems(item.mrn, menus, menuId, item.id).length) return true;
  if(item.reviewInvalidated) return false;
  if (item.reviewBasis) return item.reviewBasis.source !== "new" && item.reviewBasis.mrn === item.mrn && item.reviewBasis.description === (item.description || "");
  const source = item.importSource;
  if (!source?.menuId || !source?.itemId) return false;
  // Legacy imports predate the snapshot. Their existing provenance qualifies;
  // updateItem captures their current description before its first edit.
  return (source.mrn === undefined || source.mrn === item.mrn) && (source.description === undefined || String(item.description || "") === String(source.description));
}
