const cleanText = value => String(value ?? "").trim();
const itemExportName = item => cleanText(item.name) && !/^new item$/i.test(cleanText(item.name)) ? cleanText(item.name) : cleanText(item.label);

export function relatedModifierGroups(item, modifierGroups = []) {
  const itemGroupNames = item?.modifierGroups || [];
  return [...new Set(itemGroupNames.map((name) => {
    const ref = cleanText(name);
    if (!ref || /^n\s*\/\s*a$/i.test(ref)) return null;
    // Match only by exact id (fresh groups link by id) or exact name — mirrors the
    // SsmtTool badge fix (da8f91e). Substring matching was removed because it silently
    // attached template-artifact groups (names like "1", "NO", "FORCE", "Forced/Add/Remove?")
    // from the original seed import to unrelated items, injecting fabricated modifier
    // rows and literal placeholder text into the Centric export.
    const ids = modifierGroups.filter((group) => cleanText(group.id) === ref);
    const matches = ids.length ? ids : modifierGroups.filter((group) => !group.independentCopy && cleanText(group.name).toLowerCase() === ref.toLowerCase());
    if (matches.length !== 1) throw new Error(`${itemExportName(item)}: modifier group "${ref}" is ${matches.length ? "ambiguous (duplicate matches)" : "unresolved"}. Fix its mapping before export.`);
    return matches[0];
  }).filter(Boolean))];
}


// Names are a workbook projection; never rename or merge saved group records.
export function centricGroupExportNames(menu, groups) {
  const parents = new Map();
  for (const item of menu.items || []) {
    if (item.recordType === "divider" || item.rowType === "divider") continue;
    for (const group of relatedModifierGroups(item, groups)) {
      if (!parents.has(group)) parents.set(group, []);
      parents.get(group).push(itemExportName(item));
    }
  }
  const used = [...parents.keys()];
  const links = menu.centricLink?.menuId === menu.id ? menu.centricLink.entities?.["Modifier Groups"] || {} : {};
  const baseName = group => cleanText(links[group.id]?.id ? links[group.id].name || group.name : group.name);
  const counts = new Map();
  for (const group of used) {
    const key = baseName(group).toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const reserved = new Set(used.map(group => baseName(group).toLowerCase()));
  const names = new Map();
  for (const group of [...used].sort((a, b) => String(a.id).localeCompare(String(b.id)))) {
    let name = baseName(group);
    if (!name) throw new Error("An export record is missing its name.");
    if (counts.get(name.toLowerCase()) > 1 && !links[group.id]?.id) {
      if (!cleanText(group.id)) throw new Error(`${name}: a distinct local group ID is required before export.`);
      const qualified = `${name} (${[...parents.get(group)].sort()[0]})`;
      name = qualified;
      let suffix = 2;
      while (reserved.has(name.toLowerCase())) name = `${qualified} ${suffix++}`;
    }
    reserved.add(name.toLowerCase());
    if (names.has(group.id)) throw new Error(`${name}: duplicate local group ID. Fix its mapping before export.`);
    names.set(group.id, name);
  }
  return names;
}

// Different unlinked definitions need different technical names, not lost choices.
export function centricModifierExportNames(menu, groups) {
  const groupNames = centricGroupExportNames(menu, groups);
  const links = menu.centricLink?.menuId === menu.id ? menu.centricLink.entities?.Modifiers || {} : {};
  const entries = groups.filter(group => groupNames.has(group.id)).flatMap(group => (group.choices || []).map(choice => {
    const id = `${group.id}/${choice.id}`;
    const linked = links[id];
    const name = cleanText(linked?.id ? linked.name || choice.label || choice.name : choice.label || choice.name);
    const signature = JSON.stringify([cleanText(choice.description), cleanText(choice.mrn), cleanText(choice.calories), cleanText(choice.price ?? choice.priceSelector), cleanText(choice.priceSelectorId), Object.entries(choice.areaPrices || {}).sort()]);
    return { id, name, signature, linked, choice, group };
  }));
  const definitions = new Map();
  for (const entry of entries) {
    const key = entry.name.toLowerCase();
    if (!definitions.has(key)) definitions.set(key, new Set());
    definitions.get(key).add(entry.signature);
  }
  const reserved = new Set(entries.map(entry => entry.name.toLowerCase()));
  const allocated = new Map(), names = new Map();
  for (const entry of [...entries].sort((a, b) => a.id.localeCompare(b.id))) {
    let name = entry.name;
    const key = name.toLowerCase();
    // Keep existing ID-conflict validation authoritative for attached definitions.
    const hasLinked = entries.some(other => other.name.toLowerCase() === key && other.linked?.id);
    if (definitions.get(key).size > 1 && !hasLinked) {
      const definition = JSON.stringify([key, entry.signature]);
      if (allocated.has(definition)) name = allocated.get(definition);
      else {
        const qualified = `${name} (${cleanText(entry.choice.mrn) || groupNames.get(entry.group.id)})`;
        name = qualified;
        let suffix = 2;
        while (reserved.has(name.toLowerCase())) name = `${qualified} ${suffix++}`;
        reserved.add(name.toLowerCase());
        allocated.set(definition, name);
      }
    }
    if (names.has(entry.id)) throw new Error(`${name}: duplicate local modifier ID. Fix its mapping before export.`);
    names.set(entry.id, name);
  }
  return names;
}
