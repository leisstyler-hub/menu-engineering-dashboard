const stable = (value) => JSON.stringify(canonical(value));
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, canonical(value[k])]),
    );
  return value;
}
const without = (object, keys) =>
  Object.fromEntries(
    Object.entries(object || {}).filter(([k]) => !keys.includes(k)),
  );
function entities(workspace) {
  const result = new Map();
  for (const menu of workspace.menus || []) {
    result.set(`menu/${menu.id}`, {
      kind: "menu",
      menuId: menu.id,
      menuNames: [menu.name],
      label: menu.name,
      value: without(menu, ["items"]),
    });
    for (const item of menu.items || [])
      result.set(`menu/${menu.id}/item/${item.id}`, {
        kind: "item",
        menuId: menu.id,
        menuNames: [menu.name],
        label: item.label || item.name || item.title,
        value: item,
      });
  }
  for (const group of workspace.modifierGroups || []) {
    const menuNames = (workspace.menus || [])
      .filter((menu) =>
        (menu.items || []).some((item) =>
          (item.modifierGroups || []).some(
            (ref) =>
              ref === group.id ||
              (!group.independentCopy && ref === group.name),
          ),
        ),
      )
      .map((menu) => menu.name);
    result.set(`modifier/${group.id}`, {
      kind: "modifier",
      label: group.name,
      menuNames,
      value: without(group, ["choices"]),
    });
    for (const choice of group.choices || [])
      result.set(`modifier/${group.id}/choice/${choice.id}`, {
        kind: "modifier option",
        label: choice.label || choice.name,
        menuNames,
        value: choice,
      });
  }
  result.set("pricing", {
    kind: "pricing",
    label: "Pricing structure",
    value: {
      priceBook: workspace.priceBook || [],
      plannedPriceBook: workspace.plannedPriceBook || null,
      priceBookArchives: workspace.priceBookArchives || [],
      priceBookEffectiveFrom: workspace.priceBookEffectiveFrom || "",
    },
  });
  result.set("deletedMenuKeys", {
    kind: "workspace",
    label: "Deleted menu references",
    value: workspace.deletedMenuKeys || [],
  });
  return result;
}
export function auditChanges(before, after) {
  const old = entities(before),
    next = entities(after),
    events = [];
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const a = old.get(id),
      b = next.get(id);
    if (stable(a?.value) === stable(b?.value)) continue;
    const info = b || a;
    const event = {
      entityId: id,
      kind: info.kind,
      menuId: info.menuId || "",
      label: info.label || "",
      menuNames: info.menuNames || [],
      action: !a ? "created" : !b ? "deleted" : "edited",
    };
    if (!a) event.after = b.value;
    else if (!b) event.before = a.value;
    else {
      event.changes = {};
      for (const field of new Set([
        ...Object.keys(a.value),
        ...Object.keys(b.value),
      ])) {
        if (stable(a.value[field]) !== stable(b.value[field]))
          event.changes[field] = {
            before: a.value[field] ?? null,
            after: b.value[field] ?? null,
          };
      }
      if (event.changes.phase) event.action = "workflow changed";
    }
    events.push(event);
  }
  return events;
}
export function validateExperienceChange(before, after) {
  const allowedMenu = ["phase", "status", "phaseTimestamps", "phaseHistory", "flags", "editSignal", "fixyDesignation"];
  const clean = (workspace) => ({
    priceBook: [],
    deletedMenuKeys: [],
    plannedPriceBook: null,
    priceBookArchives: [],
    priceBookEffectiveFrom: "",
    ...without(workspace, [
      "updatedAt",
      "selectedMenuId",
      "menus",
      "modifierClipboardSlots",
    ]),
    menus: (workspace.menus || []).map((menu) => ({
      ...without(menu, allowedMenu),
      ...(menu.stations ? {stations:menu.stations.map(station=>without(station,["fixyDesignation"]))} : {}),
      items: (menu.items || []).map((item) => {
        const cleaned = without(item, ["description", "name", "label", "fohColumn"]);
        const priorMenu=before.menus?.find(entry=>entry.id===menu.id);
        if (priorMenu?.phase === "Experience review" && menu.phase === "IT programming" && item.reviewBasis?.source === "experience" && item.reviewBasis.mrn === item.mrn && item.reviewBasis.description === (item.description || "")) {
          const priorItem=priorMenu.items?.find(entry=>entry.id===item.id);
          if(priorItem?.reviewBasis) cleaned.reviewBasis=priorItem.reviewBasis; else delete cleaned.reviewBasis;
          if(priorItem?.reviewInvalidated && item.reviewInvalidated === false) cleaned.reviewInvalidated=true;
        }
        const previous = before.menus?.find(entry => entry.id === menu.id)?.items?.find(entry => entry.id === item.id);
        // A legacy import can capture its own unchanged prior description once.
        // This never permits changing provenance or an existing snapshot.
        if (previous?.importSource?.menuId && previous.importSource.itemId &&
            previous.importSource.description === undefined &&
            item.importSource?.description === (previous.description || "")) {
          cleaned.importSource = without(item.importSource, ["description"]);
        }
        return cleaned;
      }),
    })),
  });
  if (stable(clean(before)) !== stable(clean(after)))
    return "Experience can edit descriptions and advance menus only.";
  const phases = [
    "Culinary draft",
    "Experience review",
    "IT programming",
    "IT complete",
  ];
  for (const menu of after.menus || []) {
    const previous = before.menus.find((m) => m.id === menu.id);
    for (const item of menu.items || []) {
      const oldItem = previous.items?.find(entry => entry.id === item.id);
      if (oldItem?.importSource?.menuId && oldItem.importSource.itemId &&
          oldItem.importSource.description === undefined && item.description !== oldItem.description &&
          item.importSource?.description !== (oldItem.description || "")) {
        return "Reload SSMT before editing this imported description so its original description is preserved.";
      }
    }
    const flagsChanged = stable(menu.flags) !== stable(previous.flags);
    if (flagsChanged) {
      if (!Array.isArray(menu.flags)) return "Experience flags must be a list.";
      for (const flag of menu.flags) {
        if (!flag || typeof flag.id !== "string" || !flag.id ||
          !menu.items.some(item => item.id === flag.itemId) ||
          !["itemName", "reason", "note", "createdAt"].every(key => typeof flag[key] === "string") ||
          Object.keys(flag).some(key => !["id", "itemId", "itemName", "reason", "note", "createdAt", "authorId", "authorName", "authorEmail"].includes(key)))
          return "Experience flag is invalid.";
      }
    }
    if (stable(menu.editSignal) !== stable(previous.editSignal) &&
      !(flagsChanged && menu.editSignal === (menu.flags.length > 0)))
      return "Experience can change edit signals only with item flags.";
    const flagStatus = flagsChanged && menu.flags.length > 0 && menu.status === "Edit / resubmission needed";
    if (
      menu.phase === previous.phase &&
      ((stable(menu.status) !== stable(previous.status) && !flagStatus) ||
        stable(menu.phaseTimestamps) !== stable(previous.phaseTimestamps))
    )
      return "Experience can change workflow metadata only when advancing a menu.";
    if (
      menu.phase !== previous.phase &&
      !(
        ((phases.indexOf(menu.phase) === phases.indexOf(previous.phase) + 1) || (previous.phase === "Experience review" && menu.phase === "Culinary draft")) &&
        menu.phase !== "IT complete"
      )
    )
      return "Experience can advance one step, up to IT programming.";
  }
  return "";
}

export function validateWorkspaceShape(workspace) {
  if (
    !workspace ||
    !Array.isArray(workspace.menus) ||
    !workspace.menus.length ||
    !Array.isArray(workspace.modifierGroups)
  )
    return "Refusing an empty or malformed workspace.";
  const unique = (rows) =>
    rows.every((row) => row && typeof row.id === "string" && row.id) &&
    new Set(rows.map((row) => row.id)).size === rows.length;
  if (!unique(workspace.menus) || !unique(workspace.modifierGroups))
    return "Menu and modifier IDs must be present and unique.";
  for (const menu of workspace.menus) {
    if(menu.stations !== undefined && (!Array.isArray(menu.stations) || !unique(menu.stations))) return "Station IDs must be present and unique.";
    if (!Array.isArray(menu.items) || !unique(menu.items))
      return "Item IDs must be present and unique within each menu.";
    if (
      menu.items.some(
        (item) => item.mrn !== undefined && typeof item.mrn !== "string",
      )
    )
      return "MRNs must remain exact text.";
    if(menu.items.some(item=>item.weeks !== undefined && (!Array.isArray(item.weeks) || new Set(item.weeks).size !== item.weeks.length || item.weeks.some(w=>!Number.isInteger(w)||w<1||w>6)))) return "Rotation weeks must be unique whole numbers from 1 through 6.";
  }
  for (const group of workspace.modifierGroups) {
    if (!Array.isArray(group.choices) || !unique(group.choices))
      return "Modifier choices require unique IDs.";
    if (
      group.choices.some(
        (choice) => choice.mrn !== undefined && typeof choice.mrn !== "string",
      )
    )
      return "Modifier MRNs must remain exact text.";
  }
  return "";
}
