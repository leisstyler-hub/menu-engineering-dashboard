// Dec. 18 Recipe Drilldown supplies identity and occurrence links, never amounts.
const mrnText = value => String(value ?? "").trim().replace(/^'/, "");
const nameKey = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const validMrn = value => /^\d+(?:\.\d+)?$/.test(value);
const labelId = label => label.match(/\((\d+(?:\.\d+)?)\)\s*$/);
const plainLabel = label => label.replace(/\s*\(\d+(?:\.\d+)?\)\s*$/, "").trim();

export function indexWorkbookDrilldown(rows, indexRows = []) {
  const h = rows[0] || [], pos = name => h.indexOf(name);
  const cols = ["MRN (enter)", "Name (exact PDF)", "Type", "Parent recipe", "Top-level recipe",
    "Parent Recipe MRN (reference only)", "Top-Level Recipe MRN (reference only)"].map(pos);
  if (cols.some(i => i < 0)) throw new Error("Recipe Drilldown headers changed; no transfer mapping was indexed.");
  const aliases = new Map();
  for (const [label, idRaw] of indexRows.slice(1)) {
    const id = mrnText(idRaw);
    if (!validMrn(id)) continue;
    const k = nameKey(label), ids = aliases.get(k) || new Set();
    ids.add(id); aliases.set(k, ids);
  }
  const knownRecipes = Object.create(null), knownSubrecipes = Object.create(null), unlinkedRows = [];
  let root, stack = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const [entered, label, type, parentName, topName, parentMrn, topMrn] = cols.map(n => mrnText(r[n]));
    if (!["TOP RECIPE", "SUBRECIPE", "INGREDIENT"].includes(type)) continue;
    const row = i + 1;
    const name = plainLabel(label);
    const byName = aliases.get(nameKey(name));
    const headingMrn = labelId(label)?.[1] || (validMrn(entered) ? entered : "") || (byName?.size === 1 ? [...byName][0] : "");
    if (type === "TOP RECIPE") {
      root = { mrn: headingMrn, name, row, leaves: [], children: [], issues: [] };
      stack = [root];
      if (!headingMrn) { unlinkedRows.push(row); continue; }
      (knownRecipes[headingMrn] ||= []).push(root);
      continue;
    }
    if (!root?.mrn || (topMrn && validMrn(topMrn) && topMrn !== root.mrn)) {
      unlinkedRows.push(row); continue;
    }
    const parentIndex = stack.findLastIndex(n => parentMrn && validMrn(parentMrn)
      ? n.mrn === parentMrn && (!parentName || nameKey(n.name) === nameKey(parentName))
      : !!parentName && nameKey(n.name) === nameKey(parentName));
    if (parentIndex < 0) {
      // An unresolved workbook row cannot be silently attached to the wrong ingredient.
      root.issues.push(row);
      continue;
    }
    const parent = stack[parentIndex];
    if (type === "INGREDIENT") {
      parent.leaves.push({ mrn: validMrn(entered) ? entered : "", name: label, row });
    } else {
      const child = { mrn: headingMrn, name, row, leaves: [], children: [], issues: [] };
      parent.children.push(child);
      if (headingMrn) (knownSubrecipes[headingMrn] ||= []).push(child);
      stack = [...stack.slice(0, parentIndex + 1), child];
    }
  }
  return { recipes: knownRecipes, subrecipes: knownSubrecipes, unlinkedRows };
}

function signature(node) {
  // Nested branch membership and duplicate occurrences are part of identity.
  return JSON.stringify([node.mrn, node.leaves.map(x => x.mrn || "!"+nameKey(x.name)).sort(),
    node.children.map(signature).sort(), node.issues.length]);
}

function overlap(mapping, q, getQ, parents = new Set()) {
  if (!q || parents.has(q)) return 0;
  const next = new Set([...parents, q]);
  const leaves = new Map();
  for (const x of q.ingredients || []) if (x.mrn) leaves.set(String(x.mrn), (leaves.get(String(x.mrn)) || 0) + 1);
  let score = 0;
  for (const x of mapping.leaves) if (leaves.get(x.mrn)) { score++; leaves.set(x.mrn, leaves.get(x.mrn) - 1); }
  const edges = [...(q.edges || [])];
  for (const sub of mapping.children) {
    const i = edges.findIndex(edge => String(edge.mrn) === sub.mrn);
    if (i < 0) continue;
    const [edge] = edges.splice(i, 1);
    score += 1 + overlap(sub, getQ(edge), getQ, next);
  }
  return score;
}

export function bindWorkbookQuantityTree(mrn, alternatives, quantityRoot, getQuantityChild) {
  const instances = Object.create(null);
  const rows = alternatives?.length ? alternatives : [];
  const versions = new Map();
  for (const row of rows) if (!versions.has(signature(row))) versions.set(signature(row), row);
  const ranked = [...versions.values()].map(row => ({row, score:overlap(row, quantityRoot, getQuantityChild)})).sort((a,b) => b.score-a.score);
  const chosen = ranked[0]?.row;
  const ambiguous = ranked.length > 1 && ranked[0].score === ranked[1].score;
  const rootReview = !chosen ? "Menu recipe has no exact top-level MRN in the Dec. 18 Recipe Drilldown"
    : ambiguous ? "Recipe Drilldown has competing variants; the Menu Library version is not uniquely matched" : "";
  const unresolved = (leaf, reason) => ({mrn:leaf.mrn, name:leaf.name, quantity:null, unit:"", yield:null,
    workbookRow:leaf.row, mappingReview:reason});

  function bind(mapping, q, path, ancestorNodes) {
    const mappedId = mapping?.mrn || String(q?.mrn || "") || mrn;
    const node = {mrn:mappedId, name:q?.name || mapping?.name || mappedId, portion:q?.portion || "",
      batchServings:q?.batchServings ?? null, packOutputBridges:q?.packOutputBridges || [], ingredients:[], edges:[], workbookRow:mapping?.row ?? null};
    instances[path] = node;
    if (q && ancestorNodes.has(q)) { node.sourceReview = "Recipe quantity graph has a circular subrecipe"; return; }
    const ancestors = new Set(q ? [...ancestorNodes,q] : ancestorNodes);
    if (path === "workbook" && rootReview) node.sourceReview = rootReview;
    else if (q?.sourceReview || q?.occurrenceReview) node.sourceReview = q.sourceReview || q.occurrenceReview;

    const seq = (q?.ingredients || []).map(x => ({x, used:false}));
    for (const leaf of mapping?.leaves || []) {
      if (!leaf.mrn) { node.ingredients.push(unresolved(leaf, "Ingredient MRN is blank in the Recipe Drilldown")); continue; }
      const matching = seq.filter(v => String(v.x.mrn) === leaf.mrn);
      const hit = matching.find(v => !v.used && v.x.packMappingRow === leaf.row) || matching.find(v => !v.used && v.x.packMappingRow == null);
      if (!hit) { node.ingredients.push(unresolved(leaf, "Recipe Drilldown ingredient MRN has no matching quantity on this Menu Library recipe branch")); continue; }
      hit.used = true;
      const variants = new Set(matching.map(v => JSON.stringify([v.x.quantity,v.x.unit,v.x.yield])));
      if (variants.size > 1 && hit.x.packMappingRow !== leaf.row) { node.ingredients.push(unresolved(leaf,"Repeated ingredient MRN has different quantities and no exact occurrence key")); continue; }
      node.ingredients.push({...hit.x, workbookRow:leaf.row, name:leaf.name});
    }
    for (const {x,used} of seq) if (!used) {
      node.ingredients.push({...x, mappingReview:x.mappingReview || "Menu Library ingredient MRN does not match this Recipe Drilldown branch", workbookRow:mapping?.row});
    }
    for (const row of mapping?.issues || []) node.ingredients.push(unresolved({mrn:"",name:"Unlinked Recipe Drilldown row",row},
      "Recipe Drilldown does not identify an unambiguous parent for this row"));
    const edges = (q?.edges || []).map(x => ({x,used:false}));
    for (const child of mapping?.children || []) {
      if (!child.mrn) {
        node.ingredients.push(unresolved(child,"Recipe Drilldown subrecipe MRN is missing")); continue;
      }
      const matching = edges.filter(v=>String(v.x.mrn)===child.mrn);
      const edge = matching.find(v=>!v.used && v.x.packMappingRow===child.row) || matching.find(v=>!v.used && v.x.packMappingRow==null);
      const ambiguous = edge?.x?.packMappingRow!==child.row && new Set(matching.map(v=>JSON.stringify([v.x.amount,v.x.parentYield,v.x.sourceId]))).size>1;
      if (edge) edge.used = true;
      const id = path + "/" + child.row;
      bind(child, edge ? getQuantityChild(edge.x) : null, id, ancestors);
      if (ambiguous) instances[id].sourceReview = "Repeated subrecipe MRN has different quantities or source versions and no exact occurrence key";
      node.edges.push({mrn:child.mrn, name:child.name, amount:ambiguous ? "" : edge?.x?.amount || "",
        parentYield:edge?.x?.parentYield, sourceId:id});
    }
    for (const {x,used} of edges) if (!used) {
      const id = path + "/q-" + node.edges.length;
      bind(null, getQuantityChild(x), id, ancestors);
      if (!instances[id].sourceReview) instances[id].sourceReview = "Menu Library subrecipe is not matched in this Recipe Drilldown branch";
      node.edges.push({...x,sourceId:id});
    }
  }
  bind(ambiguous ? null : chosen, quantityRoot, "workbook", new Set());
  return { root:"workbook", instances, workbookRootRow:!ambiguous ? chosen?.row ?? null : null, variants:versions.size };
}
