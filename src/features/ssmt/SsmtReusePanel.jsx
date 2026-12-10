import { useSsmtDialog } from "./ssmtDialog.js";
import { modifierSourceMenus } from "./ssmtMenuVisibility.js";
import React, { useState, useMemo } from "react";
import {
  FOOD_TYPES,
  PROTEINS,
  approvedMatches,
  generateFixy,
  groupsForItem,
  importItems,
  importItemIssue,
  isMenuItem,
  isDuplicateItem,
  loadGroups,
  replaceConcept,
} from "./ssmtReuse.js";
const button =
  "rounded border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 disabled:opacity-40";
const formatPrice = (value) => {
  const raw = String(value ?? "").trim().replace(/^\$/, "");
  return raw && Number.isFinite(Number(raw)) ? `$${Number(raw).toFixed(2)}` : "\u2014";
};
const input =
  "w-full rounded border border-slate-300 bg-white p-2 text-slate-900";
export default function SsmtReusePanel({
  mode,
  menus,
  menu,
  item,
  groups,
  onApply,
  onClose,
  onChooseItem,
  initialSourceId = "",
  initialItemId = "",
  replaceItemId,
  matchMrn,
  station,
}) {
  const [staged, setStaged] = useState({});
  const [inheritFixy, setInheritFixy] = useState(true);
  const dialogRef = useSsmtDialog(onClose);
  const [sourceId, setSourceId] = useState(initialSourceId),
    [sourceItemId, setSourceItemId] = useState(""),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState(initialItemId ? [initialItemId] : []),
    [allowCopies, setAllowCopies] = useState(false),
    [error, setError] = useState(""),
    [preview, setPreview] = useState(null);
  const [facts, setFacts] = useState({
    business: "R",
    type: "",
    service: "",
    protein: "unknown",
    cafeSoup12Fo: false,
  });
  const [matchIndex, setMatchIndex] = useState("");
  const alphabetically = (a, b) => String(a.label || a.name || "").localeCompare(String(b.label || b.name || ""), undefined, { sensitivity: "base", numeric: true });
  const groupSources = useMemo(() => modifierSourceMenus(menus), [menus]);
  const sourceMenus = [...(mode === "items" ? menus.filter(m => m.phase === "IT complete" || (matchMrn && replaceItemId && m.id === initialSourceId)) : mode === "groups" ? groupSources : menus)].sort(alphabetically);
  const source = sourceMenus.find((m) => m.id === sourceId),
    sourceItem = source?.items.find((i) => i.id === sourceItemId);
  const sourceItems = useMemo(() => (source?.items || []).filter(isMenuItem).sort(alphabetically).map(candidate => ({
    item: candidate, issue: importItemIssue(candidate, groups, source),
  })), [source, groups]);
  const visibleItems = sourceItems.filter(({item}) => `${item.label || item.name || ""} ${item.fohColumn || ""} ${item.mrn ?? ""}`.toLowerCase().includes(search.toLowerCase()));
  const readyItems = sourceItems.filter(({item, issue}) => !issue && (allowCopies || !isDuplicateItem(item, menu)));
  const blockedCount = sourceItems.filter(({issue}) => issue).length;
  const selectedItems = sourceItems.filter(({item}) => selected.includes(item.id));
  const selectedIssues = selectedItems.filter(({issue}) => issue);
  const selectedDuplicates = selectedItems.filter(({item}) => !allowCopies && isDuplicateItem(item, menu));
  const selectedReadyCount = selectedItems.filter(({item, issue}) => !issue && (allowCopies || !isDuplicateItem(item, menu))).length;
  const catalog = useMemo(
    () =>
      mode === "groups"
        ? groupSources.flatMap((m) =>
            (m.items || [])
              .filter(isMenuItem)
              .flatMap((i) =>
                groupsForItem(i, groups, m).map((group) => ({
                  group,
                  menu: m,
                  item: i,
                })),
              ),
          )
        : [],
    [mode, groupSources, groups],
  );
  const seen = new Set();
  const candidates = catalog
    .filter(
      (c) =>
        (!sourceId || c.menu.id === sourceId) &&
        (!sourceItemId || c.item.id === sourceItemId) &&
        c.group.name
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .filter((c) => {
      if (seen.has(c.group.id)) return false;
      seen.add(c.group.id);
      return true;
    });
  const matches = mode === "fixy" && item ? approvedMatches(item, menus) : [];
  const toggle = (id) => {
    setPreview(null);
    setError("");
    setSelected((current) =>
      current.includes(id) ? current.filter((i) => i !== id) : [...current, id],
    );
  };
  function prepare() {
    try {
      setError("");
      if (mode === "items") {
        if (!source || !selected.length)
          throw new Error("Select a source menu and at least one item.");
        if (selectedIssues.length)
          throw new Error(selectedIssues.map(({item, issue}) => `${item.label || item.name}: ${issue}`).join(" ") + " No items were imported. Uncheck these items to copy the ready selection, or correct their source menu first.");
        const result = importItems(source, {...menu,fixyDesignation:station?.fixyDesignation || menu.fixyDesignation}, selected, groups, allowCopies, {inheritFixy,stationId:station?.id,matchMrn:replaceItemId ? matchMrn : undefined});
        if (!result.items.length) throw new Error("Selected items are already in the destination menu. Choose other items or explicitly allow additional copies.");
        setPreview(result);
      } else if (mode === "groups") {
        if (!selected.length)
          throw new Error("Select at least one modifier group.");
        const loaded = loadGroups(
          [
            ...new Map(
              catalog
                .filter((c) => selected.includes(c.group.id))
                .map((c) => [c.group.id, c.group]),
            ).values(),
          ],
          groupsForItem(item, groups, menu),
          allowCopies,
        );
        if (groupsForItem(item, groups, menu).length + loaded.length > 10)
          throw new Error("An item supports at most 10 modifier groups.");
        setPreview({ groups: loaded });
      } else {
        if (!menu.items.some(isMenuItem))
          throw new Error(
            "This menu has zero items. Add an item before generating FIXY.",
          );
        if (!menu.fixyDesignation?.trim())
          throw new Error(
            "Enter this menu’s FIXY designation before generating.",
          );
        if (item.lockedForCentric)
          throw new Error("Unlock the item before changing its FIXY.");
        const value =
          matchIndex !== ""
            ? replaceConcept(
                matches[Number(matchIndex)].item.fohColumn,
                menu.fixyDesignation,
              )
            : generateFixy(item, menu, facts);
        setPreview({ fixy: value });
      }
    } catch (e) {
      setError(e.message);
      setPreview(null);
    }
  }
  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={
        mode === "items"
          ? "Add from Menu"
          : mode === "groups"
            ? "Load Modifier Groups"
            : "Generate FIXY"
      }
      className="fixed inset-0 z-[90] overflow-y-auto bg-slate-950/60 p-4"
    >
      <section className="mx-auto my-8 max-w-3xl space-y-4 rounded-xl bg-white p-5 text-slate-950 shadow-xl">
        <div className="flex justify-between gap-4">
          <h2 className="text-xl font-black">
            {mode === "items"
              ? "Add from Menu"
              : mode === "groups"
                ? "Load Modifier Groups"
                : "Generate FIXY"}
          </h2>
          <button className={button} onClick={onClose}>
            Close
          </button>
        </div>
        {mode !== "fixy" && (
          <>
            {replaceItemId && <p className="rounded border border-amber-300 bg-amber-50 p-3 font-bold">Replaces the selected item only after Apply copies. Close to keep your entry.</p>}
            <label className="block">
              Source menu
              <select
                aria-label="Source menu"
                className={input}
                value={sourceId}
                onChange={(e) => {
                  setSourceId(e.target.value);
                  setSourceItemId("");
                  setSelected([]);
                  setError("");
                  setSearch("");
                  setPreview(null);
                }}
              >
                <option value="">
                  {mode === "groups" ? "All menus" : "Select menu"}
                </option>
                {sourceMenus.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            {mode === "items" && <div className="space-y-3 text-sm">
              <p>Copy items from {matchMrn ? "the selected exact-MRN source" : "an IT complete menu"} into <strong>{menu.name}</strong>. Destination designation: <strong>{menu.fixyDesignation || "Enter it on the destination menu"}</strong>.</p>
              <label className="block font-bold">Search items<input aria-label="Search items" className={input} value={search} onChange={e => setSearch(e.target.value)} placeholder="Item name, MRN or FIXY" /></label>
              {source && <p className="text-slate-600">{sourceItems.length} items / {readyItems.length} ready / {selected.length} selected{blockedCount > 0 && ` / ${blockedCount} need source corrections`}</p>}
              {source && <p role="status" className="font-bold">{selected.length} selected / {selectedReadyCount} ready / {selectedIssues.length} need source corrections / {selectedDuplicates.length} duplicates skipped</p>}
              {source && <p className="text-slate-600">Select any item to review it. Items with source errors cannot be copied until corrected; uncheck them to copy the ready items. Source menus and modifiers are never changed here.</p>}
              {selectedIssues.length > 0 && <div className="rounded border border-amber-300 bg-amber-50 p-3"><strong>Source corrections needed before copying</strong>{selectedIssues.map(({item, issue}) => <p key={item.id} className="mt-1">{item.label || item.name}: {issue}</p>)}</div>}
              {selectedDuplicates.length > 0 && <p className="rounded border border-slate-300 p-3">Skipped duplicates: {selectedDuplicates.map(({item}) => item.label || item.name).join(", ")}. Enable additional copies below to include them.</p>}
            </div>}
            {mode === "groups" && (
              <>
                <label className="block">
                  Source item
                  <select
                    aria-label="Source item"
                    className={input}
                    value={sourceItemId}
                    onChange={(e) => {
                      setSourceItemId(e.target.value);
                      setSelected([]);
                      setPreview(null);
                    }}
                  >
                    <option value="">All items</option>
                    {source?.items
                      .filter(isMenuItem)
                      .sort(alphabetically)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.label || i.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block">
                  Search group name
                  <input
                    className={input}
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPreview(null);
                    }}
                  />
                </label>
              </>
            )}
            <div className="max-h-80 space-y-2 overflow-y-auto rounded border p-3">
              {mode === "items" ? (
                <>
                  {source && <div className="mb-3 flex gap-2">
                    <button className={button} disabled={!readyItems.length} onClick={() => { setSelected(readyItems.map(({item}) => item.id)); setPreview(null); setError(""); }}>Select ready items</button>
                    <button className={button} disabled={!selected.length} onClick={() => { setSelected([]); setPreview(null); setError(""); }}>Clear selection</button>
                  </div>}
                  <div className="grid grid-cols-[minmax(0,1fr)_72px] gap-x-3 border-b pb-2 text-xs font-bold uppercase tracking-wide text-slate-500"><span>Item / FIXY</span><span className="text-right">SEA price</span></div>
                  {visibleItems.map(({item: i, issue}) => {
                    const duplicate = !allowCopies && isDuplicateItem(i, menu);
                    return <label key={i.id} className={`grid grid-cols-[20px_minmax(0,1fr)_72px] items-start gap-x-3 border-b py-3 ${issue || duplicate ? "bg-slate-50 text-slate-500" : "text-slate-900"}`}>
                      <input className="mt-1 h-5 w-5 cursor-pointer" type="checkbox" aria-label={`Import ${i.label || i.name}`} checked={selected.includes(i.id)} onChange={() => toggle(i.id)} />
                      <span className="min-w-0"><strong className="block text-sm">{i.label || i.name}</strong><span className="mt-1 block break-words text-xs text-slate-500">{i.fohColumn || "FIXY missing"}</span>
                        {issue && <span className="mt-1 block text-xs text-amber-800">{issue}</span>}
                        {duplicate && <span className="block text-xs">Already in destination / skipped</span>}
                      </span>
                      <span className="text-right text-sm tabular-nums">{formatPrice(i.seaPrice)}</span>
                    </label>;
                  })}
                  {source && !visibleItems.length && <p className="py-4 text-sm text-slate-500">No matching items.</p>}
                </>
              ) : (
                candidates.map((c) => (
                  <label key={c.group.id} className="block border-b py-2">
                    <input
                      type="checkbox"
                      checked={selected.includes(c.group.id)}
                      onChange={() => toggle(c.group.id)}
                    />{" "}
                    <strong>{c.group.name}</strong>{" "}
                    <span className="block text-sm">
                      {c.menu.name} / {c.item.label || c.item.name} •{" "}
                      {c.group.type} • min {c.group.minQty || "blank"} / max{" "}
                      {c.group.maxQty || "blank"}
                    </span>
                    <span className="block text-xs">
                      {(c.group.choices || [])
                        .map(
                          (c) =>
                            `${c.label || c.name} (${c.price ?? c.seaPrice ?? c.priceSelector ?? "blank"})`,
                        )
                        .join(", ")}
                    </span>
                  </label>
                ))
              )}
            </div>
            <label className="block">
              <input
                type="checkbox"
                checked={allowCopies}
                onChange={(e) => {
                  setAllowCopies(e.target.checked);
                  setSelected([]);
                  setError("");
                  setPreview(null);
                }}
              />{" "}
              Explicitly add additional copies of duplicates
            </label>
            {mode === "items" && station && <label className="block font-bold"><input type="checkbox" checked={inheritFixy} onChange={e=>{setInheritFixy(e.target.checked);setPreview(null);}}/> Use this station's FIXY designation</label>}
          </>
        )}
        {mode === "fixy" && (
          <>
            <label className="block">
              Item
              <select
                aria-label="FIXY item"
                className={input}
                value={item?.id || ""}
                onChange={(e) =>
                  {setPreview(null);setMatchIndex("");setFacts({business:"R",type:"",service:"",protein:"unknown",cafeSoup12Fo:false});onChooseItem(menu.items.find((i) => i.id === e.target.value));}
                }
              >
                {menu.items
                  .filter(i => isMenuItem(i) && !String(i.fohColumn || "").trim() && !i.lockedForCentric)
                  .sort(alphabetically)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.label || i.name}
                    </option>
                  ))}
              </select>
            </label>
            <p className="text-sm">
              Destination designation:{" "}
              <strong>{menu.fixyDesignation || "Missing"}</strong>. Match first;
              classify second; create last. Confirm portion and selling format
              before reusing a candidate.
            </p>
            {matches.length > 0 && <label className="block">
              Approved completed-menu candidates
              <select
                className={input}
                value={matchIndex}
                onChange={(e) => {
                  setMatchIndex(e.target.value);
                  setPreview(null);
                }}
              >
                <option value="">NEW — provide confirmed facts below</option>
                {matches.map((m, index) => (
                  <option key={`${m.menuId}-${m.item.id}`} value={index}>
                    POSSIBLE MATCH — {m.menuName}: {m.item.fohColumn} / MRN{" "}
                    {m.item.mrn} / {m.item.description}
                  </option>
                ))}
              </select>
            </label>}
            {matchIndex === "" && (
              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  [
                    "business",
                    "Business",
                    {
                      R: "Restaurant",
                      C: "Catering",
                      M: "Market",
                      V: "Vending",
                    },
                  ],
                  ["type", "Food type", FOOD_TYPES],
                  [
                    "service",
                    "Serving role",
                    { ENT: "Entrée", SNK: "Side / Snack" },
                  ],
                  ["protein", "Protein", PROTEINS],
                ].map(([field, label, options]) => (
                  <label key={field}>
                    {label}
                    <select
                      aria-label={label}
                      className={input}
                      value={facts[field]}
                      onChange={(e) => {
                        setFacts({ ...facts, [field]: e.target.value });
                        setPreview(null);
                      }}
                    >
                      {field !== "business" && (
                        <option value={field === "protein" ? "unknown" : ""}>
                          Confirm {label.toLowerCase()}
                        </option>
                      )}
                      {Object.entries(options).sort(([, nameA], [, nameB]) => field === "protein" ? nameA.localeCompare(nameB, "en-US") : 0).map(([code, name]) => (
                        <option key={code} value={code}>
                          {code} {name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label className="sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={facts.cafeSoup12Fo}
                    onChange={(e) => {
                      setFacts({ ...facts, cafeSoup12Fo: e.target.checked });
                      setPreview(null);
                    }}
                  />{" "}
                  Confirmed Cafe Express soup, sold as 12 fluid ounces (special
                  naming convention)
                </label>
              </div>
            )}
            <p className="text-sm">
              Current FIXY: {item?.fohColumn || "blank"}. Applying explicitly
              replaces this value.
            </p>
          </>
        )}
        {mode === "fixy" && Object.keys(staged).length>0 && <div className="rounded border p-3"><p>{Object.keys(staged).length} FIXYs ready to apply</p>{Object.entries(staged).map(([id,value])=><p key={id}>{value}<button className={button} onClick={()=>setStaged(current=>{const next={...current};delete next[id];return next;})}>Remove staged FIXY</button></p>)}<button className={button} onClick={()=>{onApply({fixys:staged});onClose();}}>Apply all FIXYs</button></div>}
        {error && (
          <p role="alert" className="font-bold text-red-700">
            {error}
          </p>
        )}
        <button className={button} onClick={prepare} disabled={mode === "items" && !selected.length}>
          Preview {mode === "fixy" ? "FIXY" : "copies"}
        </button>
        {preview && (
          <div className="space-y-3 rounded border border-emerald-300 bg-emerald-50 p-3">
            <h3 className="font-black">Review before applying</h3>
            {preview.fixy && <button className={button} onClick={()=>{onApply({fixys:{...staged,[item.id]:preview.fixy}});onClose();}}>Apply FIXY</button>}
            {preview.fixy ? (
              <p>{preview.fixy}</p>
            ) : (
              <>
                <p>
                  {preview.items?.length ?? 0} items / {preview.groups.length}{" "}
                  independent modifier groups. Skipped duplicates are excluded.
                </p>
                {preview.items?.map((i) => (
                  <p key={i.id}>
                    {i.label || i.name}: {i.fohColumn} • MRN {i.mrn} • price{" "}
                    {i.seaPrice ?? "blank"}
                  </p>
                ))}
                {preview.groups.map((g) => (
                  <p key={g.id}>
                    {g.name} • {g.choices?.length || 0} options
                  </p>
                ))}
              </>
            )}
            <button
              className={button}
              disabled={
                !preview.fixy &&
                !preview.items?.length &&
                !preview.groups?.length
              }
              onClick={() => {
                if(mode === "fixy") {
                  setStaged(current=>({...current,[item.id]:preview.fixy}));setPreview(null);
                  const next=menu.items.find(candidate=>isMenuItem(candidate) && !candidate.lockedForCentric && !String(candidate.fohColumn || "").trim() && candidate.id!==item.id && !staged[candidate.id]);
                  if(next){setMatchIndex("");setFacts({business:"R",type:"",service:"",protein:"unknown",cafeSoup12Fo:false});onChooseItem(next);}
                } else {onApply(preview);onClose();}
              }}
            >
              {mode === "fixy" ? "Stage FIXY and next" : "Apply copies"}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
