import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRightLeft, Copy, Download, Plus, Save, Search, Trash2 } from "lucide-react";

import { money } from "../../shared/formatting.js";
import { DEFAULT_OPERATIONAL_METADATA } from "../../shared/operationalMetadata.js";
import { loadOperationalMetadata } from "../../shared/operationalMetadataStorage.js";
import { saladBarTransferCatalogItems } from "../commissary-ordering/commissaryCatalog.js";
import TransferQuantitySources from "./TransferQuantitySources.jsx";
import CompassOneLogo from "../../shared/ui/CompassOneLogo.jsx";
import PlatformSettings from "../../shared/ui/PlatformSettings.jsx";
import VersionStamp from "../../shared/ui/VersionStamp.jsx";
import { cafeProfitCenter } from "./cafeProfitCenters.js";
import { exportTransferWorkbook, exportTransferZip } from "./transferExport.js";
import { normalizeTransferItemAllocations, normalizeTransferTitle, prepareTransferForExport, refreshCopiedItems, S4_EXPORT_VERSION, transferRecordId, transferTotal, validateS4Transfer, validateS4TransferWithOptions, validateTransfer } from "./transferModel.js";
import { deleteTransfer, loadIngredientAllocations, loadTransfers, refreshTransferCatalogCosts, saveTransfer } from "./transferStorage.js";
import { INGREDIENT_TRANSFER_CONTRACT, ingredientTransferAllocations, isIngredientTransfer } from "./ingredientTransferContract.js";

const loadSharedRecipePrice = (item) => loadIngredientAllocations(item.mrn, {contract:INGREDIENT_TRANSFER_CONTRACT, portion:item.portion, quantity:1, recipeSource:"menu-library-drilldown", quantitySource:"shared-recipe-packs", menu:item.menu || ""});
const billableTransferIngredients = allocation => allocation.components.filter(row=>!row.nonbillableRecipeWater);
const quantitySourceLabel = allocation => allocation.quantityPack ? " Quantity source: "+allocation.quantityPack.name+", page "+allocation.quantityPack.page+"." : "";

const today = () => {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
};

const lineId = () => globalThis.crypto?.randomUUID?.() || `line-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const blankLine = () => ({ lineId: lineId(), menu: "", catalogId: "", item: "", mrn: "", portion: "", itemWasteCost: null, allocationPerPortion: null, mappedAllocationPerPortion: null, sourceMappedAllocationPerPortion: null, allocationScaleFactor: 1, allocationWasScaled: false, residualCost: 0, residualGlCode: "", allocationExceedsItemCost: false, ingredientAllocations: [], unpricedComponents: [], allocationStatus: "", allocationMessage: "", quantity: 1 });
const blankDraft = () => ({ recordId: "", title: "", departingUnit: "", receivingUnit: "", departingProfitCenter: "", receivingProfitCenter: "", transferDate: today(), eventId: "", s4ExportVersion: S4_EXPORT_VERSION, items: [blankLine()], createdAt: "" });

function recordDate(record) {
  return record.updatedAt || record["Updated At"] || record.createdAt || "";
}

function toDraft(record, profitCenterFor = cafeProfitCenter) {
  const title = record.title || "";
  return {
    recordId: record["Record ID"] || record.recordId || "",
    title,
    departingUnit: record.departingUnit || "",
    receivingUnit: record.receivingUnit || "",
    departingProfitCenter: record.departingProfitCenter || profitCenterFor(record.departingUnit),
    receivingProfitCenter: record.receivingProfitCenter || profitCenterFor(record.receivingUnit),
    transferDate: record.transferDate || today(),
    eventId: record.eventId || "",
    s4ExportVersion: record.s4ExportVersion || "",
    createdAt: record.createdAt || "",
    items: Array.isArray(record.items) && record.items.length ? record.items.map(({ glGroups: _ignoredGlGroups, fromGlAccount: _fromGlAccount, toGlAccount: _toGlAccount, description: _description, descriptionIsAuto: _descriptionIsAuto, ...item }) => ({
      ...normalizeTransferItemAllocations(item),
      lineId: lineId(),
      allocationStatus: Array.isArray(item.ingredientAllocations) && item.ingredientAllocations.length ? "ready" : "missing",
      allocationMessage: Array.isArray(item.ingredientAllocations) && item.ingredientAllocations.length ? "" : "This saved transfer predates automatic ingredient allocations. Copy it and reselect the menu item.",
    })) : [blankLine()],
  };
}

export default function TransferTool({ onBackToPlatform, onOpenSmartsheetHealth }) {
  const [transfers, setTransfers] = useState([]);
  const [catalogItems, setCatalogItems] = useState([]);
  const [draft, setDraft] = useState(blankDraft);
  const [query, setQuery] = useState("");
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ tone: "loading", message: "Loading shared transfers…" });
  const [costStatus, setCostStatus] = useState({ state: "loading", message: "Verifying live Item + Waste Costs…" });
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [deletingTransferId, setDeletingTransferId] = useState("");
  const [batchDrafts, setBatchDrafts] = useState({});
  const [batchError, setBatchError] = useState("");
  const [operationalMetadata, setOperationalMetadata] = useState(() => ({ ...DEFAULT_OPERATIONAL_METADATA, source: "fallback" }));
  const costsReady = costStatus.state === "ready";
  const transferConfig = operationalMetadata.transferTool;
  const transferUnits = transferConfig.units;
  const glAccounts = transferConfig.glAccounts;
  const profitCenterFor = (unit) => transferUnits.find(({ cafe }) => cafe === unit)?.profitCenter || "";

  const catalogMenus = useMemo(() => [...new Set(catalogItems.map(item => item.menu))].sort(), [catalogItems]);
  const catalogByMenu = useMemo(() => {
    const grouped = new Map(catalogMenus.map((menu) => [menu, []]));
    catalogItems.forEach((item) => grouped.get(item.menu)?.push(item));
    return grouped;
  }, [catalogItems, catalogMenus]);
  const catalogById = useMemo(() => new Map(catalogItems.map((item) => [item.id, item])), [catalogItems]);

  useEffect(() => {
    let active = true;
    loadTransfers()
      .then((records) => {
        if (!active) return;
        const sorted = [...records].sort((a, b) => String(recordDate(b)).localeCompare(String(recordDate(a))));
        setTransfers(sorted);
        setStatus({ tone: "ready", message: `${sorted.length} shared transfer${sorted.length === 1 ? "" : "s"} available.` });
      })
      .catch((error) => active && setStatus({ tone: "error", message: error.message }));
    Promise.all([loadOperationalMetadata(), refreshTransferCatalogCosts()])
      .then(([metadata, result]) => {
        if (!active) return;
        setOperationalMetadata(metadata);
        const saladBarItems = saladBarTransferCatalogItems(metadata.commissaryOrdering?.saladBarCosting?.items || metadata.commissaryOrdering?.orderItems || []);
        const combinedItems = [...result.items, ...saladBarItems];
        setCatalogItems(combinedItems);
        setDraft((current) => ({ ...current, items: refreshCopiedItems(current.items, combinedItems) }));
        setCostStatus({ state: "ready", message: `Item + Waste Costs verified from ${result.source} plus ${saladBarItems.length.toLocaleString()} shared Commissary Salad Bar records. Unmatched items remain unavailable.` });
      })
      .catch((error) => {
        if (!active) return;
        setCatalogItems([]);
        setDraft((current) => ({ ...current, items: current.items.map((item) => item.catalogId ? { ...item, itemWasteCost: null } : item) }));
        setCostStatus({ state: "error", message: error.message || "Live Item + Waste Cost refresh is unavailable. Adding, saving, and copying are blocked; an existing draft may still export after a review warning." });
      });
    return () => { active = false; };
  }, []);

  const filteredTransfers = useMemo(() => {
    const normalized = normalizeTransferTitle(query);
    if (!normalized) return transfers;
    return transfers.filter((record) => [record.title, record.departingUnit, record.receivingUnit, ...(record.items || []).flatMap((item) => [item.menu, item.item])]
      .some((value) => normalizeTransferTitle(value).includes(normalized)));
  }, [query, transfers]);

  const setField = (field, value) => {
    setDraft((current) => ({
      ...current,
      [field]: value,
      items: current.items,
    }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const setUnit = (field, value) => {
    const profitCenterField = field === "departingUnit" ? "departingProfitCenter" : "receivingProfitCenter";
    setDraft((current) => ({ ...current, [field]: value, [profitCenterField]: profitCenterFor(value) }));
    setErrors((current) => ({ ...current, [field]: undefined, [profitCenterField]: undefined }));
  };

  const updateLine = (lineIdValue, patch) => {
    setDraft((current) => ({
      ...current,
      items: current.items.map((line) => line.lineId === lineIdValue ? { ...line, ...patch } : line),
    }));
    setErrors((current) => ({ ...current, items: undefined, s4Lines: undefined }));
  };

  const chooseMenu = (line, menu) => updateLine(line.lineId, { ...blankLine(), lineId: line.lineId, menu });
  const chooseItem = async (line, catalogId) => {
    if (!costsReady) return;
    const selected = catalogById.get(catalogId);
    updateLine(line.lineId, selected ? {
      catalogId: selected.id,
      menu: selected.menu,
      item: selected.item,
      mrn: selected.mrn,
      portion: selected.portion,
      itemWasteCost: selected.itemWasteCost,
      glReliability: selected.sharedCostSource === "operational-metadata" ? "source-backed" : "",
      allocationPerPortion: null,
      mappedAllocationPerPortion: null,
      sourceMappedAllocationPerPortion: null,
      allocationScaleFactor: 1,
      allocationWasScaled: false,
      residualCost: 0,
      residualGlCode: "",
      allocationExceedsItemCost: false,
      ingredientAllocations: [],
      unpricedComponents: [],
      transferContract: INGREDIENT_TRANSFER_CONTRACT,
      allocationStatus: "loading",
      allocationMessage: "Loading ingredient allocation…",
    } : { ...blankLine(), lineId: line.lineId, menu: line.menu });
    setErrors((current) => ({ ...current, items: undefined }));
    if (!selected) return;
    try {
      const allocation = await loadSharedRecipePrice(selected);
      setDraft(current => ({ ...current, items: current.items.map(item => item.lineId === line.lineId && item.catalogId === selected.id && Number(item.quantity) === Number(line.quantity) ? { ...item,
        ...ingredientTransferAllocations(billableTransferIngredients(allocation), selected.itemWasteCost, selected.item, line.quantity),
        allocationMessage: "Verified ingredients reconcile to 96% of Item + Waste, with 4% Waste in Prepared Foods. Missing evidence remains NEEDS REVIEW." + quantitySourceLabel(allocation),
      } : item) }));
    } catch (error) {
      updateLine(line.lineId, { transferContract: INGREDIENT_TRANSFER_CONTRACT, allocationStatus: "error", ingredientAllocations: [], allocationMessage: `${error.message} Retry before exporting; no whole-item fallback is used.` });
    }
    return;
  };

  const updateQuantity = async (line, value) => {
    const quantity = Number(value);
    if (!isIngredientTransfer(line)) { updateLine(line.lineId, { quantity: value }); return; }
    updateLine(line.lineId, { quantity: value, allocationStatus: "loading", ingredientAllocations: [], allocationPerPortion: null });
    const apply = (patch) => setDraft(current => ({ ...current, items: current.items.map(item => item.lineId === line.lineId && item.catalogId === line.catalogId && Number(item.quantity) === quantity ? { ...item, ...patch } : item) }));
    if (!Number.isInteger(quantity) || quantity <= 0) { apply({ allocationStatus: "error", allocationMessage: "Enter a positive whole item count." }); return; }
    try {
      const result = await loadSharedRecipePrice(line);
      apply({...ingredientTransferAllocations(billableTransferIngredients(result), line.itemWasteCost, line.item, quantity), allocationMessage:"Ingredient review uses the verified one-serving recipe." + quantitySourceLabel(result)});
    } catch (error) {
      apply({ allocationStatus: "error", allocationMessage: `Quantity pricing could not be verified: ${error.message}` });
    }
  };

  const copyTransfer = async (source) => {
    if (!costsReady) {
      setCostStatus((current) => ({ ...current, message: "Live Item + Waste Costs must be available before copying a transfer." }));
      return;
    }
    const refreshedItems = [];
    try {
      for (const item of refreshCopiedItems(source.items || [], catalogItems)) {
        const allocation = await loadSharedRecipePrice(item);
        refreshedItems.push({ ...item, ...ingredientTransferAllocations(billableTransferIngredients(allocation), item.itemWasteCost, item.item, item.quantity), lineId: lineId(), allocationMessage: "Copied using current ingredient reference costs and 4% waste." + quantitySourceLabel(allocation) });
      }
    } catch (error) {
      setStatus({ tone: "error", message: `Copy could not verify ingredient mapping: ${error.message}` });
      return;
    }
    setDraft({
      recordId: "",
      title: "",
      departingUnit: source.departingUnit || "",
      receivingUnit: source.receivingUnit || "",
      departingProfitCenter: profitCenterFor(source.departingUnit),
      receivingProfitCenter: profitCenterFor(source.receivingUnit),
      transferDate: today(),
      eventId: "",
      s4ExportVersion: S4_EXPORT_VERSION,
      createdAt: "",
      items: refreshedItems.length ? refreshedItems : [blankLine()],
    });
    setErrors({});
    setStatus({ tone: "ready", message: "Copied into a new draft with current Item + Waste Costs. Enter a unique title before saving." });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const persist = async () => {
    if (!costsReady) {
      setCostStatus((current) => ({ ...current, message: "Live Item + Waste Costs must be verified before saving." }));
      return;
    }
    const validation = validateTransfer(draft, transfers, { allowReviewRows: draft.items.some(isIngredientTransfer) });
    setErrors(validation);
    if (Object.keys(validation).length) return;
    setSaving(true);
    const now = new Date().toISOString();
    const completeItems = draft.items.filter((item) => item.catalogId).map(({ lineId: _, glGroups: _ignoredGlGroups, ...item }) => ({ ...item, quantity: Number(item.quantity) }));
    const recordId = draft.recordId || transferRecordId(draft.title);
    const record = {
      "Record ID": recordId,
      "Record Type": "Transfer",
      Status: "Draft",
      "Café / Unit": draft.departingUnit,
      "Date Range Label": draft.transferDate,
      "Station Key": "transfer-tool",
      "Updated At": now,
      "Visible In Dashboard": true,
      recordId,
      title: draft.title.trim(),
      normalizedTitle: normalizeTransferTitle(draft.title),
      departingUnit: draft.departingUnit,
      receivingUnit: draft.receivingUnit,
      departingProfitCenter: draft.departingProfitCenter,
      receivingProfitCenter: draft.receivingProfitCenter,
      transferDate: draft.transferDate,
      eventId: draft.eventId,
      s4ExportVersion: draft.s4ExportVersion || undefined,
      items: completeItems,
      totalValue: transferTotal(completeItems),
      createdAt: draft.createdAt || now,
      updatedAt: now,
    };
    try {
      await saveTransfer(record, { createOnly: !draft.recordId });
      setTransfers((current) => [record, ...current.filter((item) => (item["Record ID"] || item.recordId) !== recordId)]);
      setDraft(toDraft(record, profitCenterFor));
      setStatus({ tone: "saved", message: "Saved to shared storage. This draft is visible to all Culinary Platform users." });
    } catch (error) {
      setStatus({ tone: "error", message: error.status === 409 ? "That transfer title already exists. Choose a globally unique title." : error.message });
      if (error.status === 409) setErrors((current) => ({ ...current, title: "That transfer title already exists." }));
    } finally {
      setSaving(false);
    }
  };

  const exportCurrent = async () => {
    const prepared = prepareTransferForExport({ ...draft, items: draft.items.filter((item) => item.catalogId) });
    const validation = {
      ...validateTransfer(prepared.transfer, draft.recordId ? transfers.filter((record) => (record["Record ID"] || record.recordId) !== draft.recordId) : transfers, { allowReviewRows: true }),
      ...validateS4TransferWithOptions(prepared.transfer, { allowReviewRows: true }),
    };
    setErrors(validation);
    if (Object.keys(validation).length) return;
    if (prepared.issues.length && !window.confirm(`${prepared.issues.length} transfer row${prepared.issues.length === 1 ? "" : "s"} use a Prepared Foods fallback or contain cost/G/L information that needs verification. They will be highlighted in the workbook. Generate the transfer anyway?`)) return;
    setExporting(true);
    try {
      await exportTransferWorkbook(prepared.transfer);
      setStatus({ tone: "saved", message: prepared.issues.length ? "Downloaded the S4 transfer with review rows highlighted." : "Downloaded the current transfer in the S4 expense-transfer format." });
    } catch (error) {
      setStatus({ tone: "error", message: error.message || "Unable to export the S4 workbook." });
    } finally {
      setExporting(false);
    }
  };

  const toggleBatch = (record) => {
    const id = record["Record ID"] || record.recordId;
    setBatchDrafts((current) => {
      if (current[id]) {
        const next = { ...current };
        delete next[id];
        return next;
      }
      return { ...current, [id]: toDraft(record, profitCenterFor) };
    });
    setBatchError("");
  };

  const chooseAllocationGl = (line, allocationIndex, glCode) => {
    if (line.ingredientAllocations?.[allocationIndex]?.isWasteAllocation) return;
    if (!glAccounts.some((account) => account.code === glCode)) return;
    updateLine(line.lineId, {
      ingredientAllocations: (line.ingredientAllocations || []).map((allocation, index) => (
        index === allocationIndex ? {
          ...allocation,
          glCode,
          automaticGlCode: allocation.automaticGlCode || allocation.glCode,
          chefReviewedGlOverride: glCode !== (allocation.automaticGlCode || allocation.glCode),
        } : allocation
      )),
    });
  };

  const removeSavedTransfer = async (record) => {
    const id = record["Record ID"] || record.recordId;
    if (!id || deletingTransferId) return;
    if (!window.confirm(`Delete saved transfer "${record.title}"? This cannot be undone.`)) return;
    setDeletingTransferId(id);
    try {
      await deleteTransfer(id);
      setTransfers((current) => current.filter((item) => (item["Record ID"] || item.recordId) !== id));
      setBatchDrafts((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      if (draft.recordId === id) {
        setDraft(blankDraft());
        setErrors({});
      }
      setStatus({ tone: "saved", message: `Deleted ${record.title} from shared saved transfers.` });
    } catch (error) {
      setStatus({ tone: "error", message: error.message || "Unable to delete the saved transfer." });
    } finally {
      setDeletingTransferId("");
    }
  };

  const updateBatch = (recordId, updater) => setBatchDrafts((current) => ({ ...current, [recordId]: updater(current[recordId]) }));

  const exportBatch = async () => {
    const selected = Object.values(batchDrafts);
    if (!selected.length) return setBatchError("Select at least one saved transfer.");
    const prepared = selected.map((transfer) => prepareTransferForExport(transfer));
    const invalid = prepared.map(({ transfer }) => ({ transfer, errors: validateS4TransferWithOptions(transfer, { allowReviewRows: true }) })).filter(({ errors: batchErrors }) => Object.keys(batchErrors).length);
    if (invalid.length) return setBatchError(`Complete S4 fields for ${invalid.map(({ transfer }) => transfer.title).join(", ")}.`);
    const issueCount = prepared.reduce((sum, result) => sum + result.issues.length, 0);
    if (issueCount && !window.confirm(`${issueCount} transfer row${issueCount === 1 ? "" : "s"} across this batch need cost or G/L verification. Prepared Foods remains the fallback and the rows will be highlighted. Generate the ZIP anyway?`)) return;
    setExporting(true);
    setBatchError("");
    try {
      await exportTransferZip(prepared.map(({ transfer }) => transfer));
      setStatus({ tone: "saved", message: `Downloaded ${selected.length} S4 workbook${selected.length === 1 ? "" : "s"} in one ZIP${issueCount ? " with review rows highlighted" : ""}. Saved transfers were not changed.` });
    } catch (error) {
      setBatchError(error.message || "Unable to export the selected transfers.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 px-4 py-5 text-slate-950">
      <div className="mx-auto max-w-[112rem] space-y-5">
        <header className="rounded-lg border border-sky-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <button type="button" onClick={onBackToPlatform} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100">
                <ArrowLeft size={16} /> Back to Platform
              </button>
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <p className="text-xs font-black uppercase tracking-[0.22em] text-emerald-600">Transfer Builder</p>
                <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-black text-amber-900">DRAFT</span>
              </div>
              <h1 className="mt-2 text-3xl font-black md:text-5xl">Transfer Tool</h1>
              <p className="mt-3 max-w-4xl text-sm font-semibold leading-6 text-slate-600">
                Build and save a reference transfer, then export it to Excel for separate entry in S4. Transfer Master Resource 12.18 prices each ingredient occurrence. Verified recipes reconcile to Item + Waste, including 4% Prepared Foods waste.
                {" "}<a className="underline" href="/resources/Transfer%20Master%20Resource%2012.18.xlsx" download>Download ingredient reference</a>
              </p>
              <TransferQuantitySources />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PlatformSettings onOpenSmartsheetHealth={onOpenSmartsheetHealth} />
              <CompassOneLogo />
              <VersionStamp />
            </div>
          </div>
        </header>

        <div className="grid w-full min-w-0 max-w-full gap-5 overflow-hidden xl:grid-cols-[minmax(0,1fr)_360px]">
          <main className="w-full min-w-0 max-w-[calc(100vw-2rem)] space-y-5 xl:max-w-none">
            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <p role="status" className={`mb-4 rounded-lg border p-3 text-sm font-bold ${costStatus.state === "ready" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : costStatus.state === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-amber-200 bg-amber-50 text-amber-900"}`}>{costStatus.message}</p>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">Transfer draft</p>
                  <h2 className="mt-1 text-2xl font-black">{draft.recordId ? draft.title : "New transfer"}</h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setDraft(blankDraft()); setErrors({}); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-black hover:bg-slate-50"><Plus size={16} /> New</button>
                  <button type="button" disabled={!costsReady} onClick={() => copyTransfer(draft)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-black hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"><Copy size={16} /> Copy Transfer</button>
                  <button type="button" disabled={exporting} onClick={exportCurrent} className="inline-flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-sm font-black text-sky-900 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"><Download size={16} /> Export S4 Excel</button>
                  <button type="button" disabled={saving || !costsReady} onClick={persist} className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-black text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"><Save size={16} /> {saving ? "Saving…" : "Save Draft"}</button>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <Field label="Globally unique title" error={errors.title}>
                  <input aria-label="Globally unique title" value={draft.title} disabled={Boolean(draft.recordId)} onChange={(event) => setField("title", event.target.value)} placeholder="Example: Dawson to Nessie 9-14" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold disabled:bg-slate-100" />
                </Field>
                <UnitField label="Departing unit" value={draft.departingUnit} units={transferUnits} onChange={(value) => setUnit("departingUnit", value)} error={errors.departingUnit} />
                <UnitField label="Receiving unit" value={draft.receivingUnit} units={transferUnits} onChange={(value) => setUnit("receivingUnit", value)} error={errors.receivingUnit} />
                <Field label="Transfer date" error={errors.transferDate}>
                  <input aria-label="Transfer date" type="date" value={draft.transferDate} onChange={(event) => setField("transferDate", event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold" />
                </Field>
                <Field label="Receiving profit center" error={errors.receivingProfitCenter}>
                  <input aria-label="Receiving profit center" inputMode="numeric" maxLength={5} value={draft.receivingProfitCenter} readOnly={Boolean(profitCenterFor(draft.receivingUnit))} onChange={(event) => setField("receivingProfitCenter", event.target.value.replace(/\D/g, "").slice(0, 5))} placeholder={draft.receivingUnit ? "Enter 5 digits" : "Choose receiving unit"} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold read-only:bg-slate-100" />
                  <span className="mt-1 block text-xs font-semibold text-slate-500">Current cafés are mapped and locked. A future unmapped café requires manual entry.</span>
                </Field>
                <Field label="Event ID (optional)" error={errors.eventId}>
                  <input aria-label="Event ID" maxLength={18} value={draft.eventId} onChange={(event) => setField("eventId", event.target.value)} placeholder="Applied to every line" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold" />
                </Field>
              </div>
              {draft.departingUnit && <p className="mt-3 text-xs font-semibold text-slate-500">Internal departing profit center: {draft.departingProfitCenter || "not mapped"}. S4 uses the signed-in unit for departure.</p>}
              {draft.recordId && <p className="mt-3 text-xs font-semibold text-slate-500">Saved titles stay locked to preserve global uniqueness. Use Copy Transfer to create a separately titled draft.</p>}
            </section>

            <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-xl font-black">Transfer lines</h2>
                  <p className="mt-1 text-sm font-semibold text-slate-500">Select within a menu to keep duplicate item names isolated by menu, MRN, and portion.</p>
                </div>
                <button type="button" onClick={() => setDraft((current) => ({ ...current, items: [...current.items, blankLine()] }))} className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-black text-emerald-900 hover:bg-emerald-100"><Plus size={16} /> Add item</button>
              </div>
              {errors.items && <p role="alert" className="mx-5 mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800">{errors.items}</p>}
              {errors.s4Lines && <p role="alert" className="mx-5 mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800">{errors.s4Lines}</p>}
              <div className="space-y-3 p-4 md:hidden">
                {draft.items.map((line, index) => {
                  const choices = catalogByMenu.get(line.menu) || [];
                  const lineValue = isIngredientTransfer(line) ? transferTotal([line]) : Number.isFinite(Number(line.itemWasteCost)) ? Number(line.quantity) * Number(line.itemWasteCost) : null;
                  return (
                    <article key={line.lineId} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center justify-between gap-2"><h3 className="font-black">Item {index + 1}</h3><button type="button" aria-label={`Remove mobile item ${index + 1}`} onClick={() => setDraft((current) => ({ ...current, items: current.items.length === 1 ? [blankLine()] : current.items.filter((item) => item.lineId !== line.lineId) }))} className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-700"><Trash2 size={16} /></button></div>
                      <Field label="Menu"><select aria-label={`Mobile menu ${index + 1}`} value={line.menu} onChange={(event) => chooseMenu(line, event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"><option value="">Select menu</option>{catalogMenus.map((menu) => <option key={menu} value={menu}>{menu}</option>)}</select></Field>
                      <Field label="Item"><select aria-label={`Mobile item ${index + 1}`} value={line.catalogId} disabled={!line.menu || !costsReady} onChange={(event) => chooseItem(line, event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:bg-slate-100"><option value="">{costsReady ? "Select item" : "Waiting for live costs"}</option>{choices.map((item) => <option key={item.id} value={item.id}>{item.item}{item.mrn ? ` · ${item.mrn}` : ""}{item.portion ? ` · ${item.portion}` : ""}</option>)}</select></Field>
                      <div className="grid grid-cols-2 gap-3"><ChefReviewCost line={line} /><Field label="Item count"><input aria-label={`Mobile item count ${index + 1}`} type="number" min="1" step="1" value={line.quantity} onChange={(event) => updateQuantity(line, event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold" /></Field></div>
                      {line.catalogId && <IngredientAllocationList line={line} glAccounts={glAccounts} onChooseAllocationGl={chooseAllocationGl} />}
                      <p className="text-sm font-black text-emerald-700">Line value {Number.isFinite(lineValue) ? money(lineValue) : "—"}</p>
                    </article>
                  );
                })}
              </div>
              <div className="hidden max-w-full overflow-x-auto md:block">
                <table className="min-w-[780px] w-full text-left text-sm">
                  <thead className="bg-slate-950 text-white">
                    <tr><th className="p-3">Menu</th><th className="p-3">Item</th><th className="p-3">Item cost / review</th><th className="p-3">Item Count</th><th className="p-3"><span className="sr-only">Remove</span></th></tr>
                  </thead>
                  <tbody>
                    {draft.items.map((line, index) => {
                      const choices = catalogByMenu.get(line.menu) || [];
                  const lineValue = isIngredientTransfer(line) ? transferTotal([line]) : Number.isFinite(Number(line.itemWasteCost)) ? Number(line.quantity) * Number(line.itemWasteCost) : null;
                      return (
                        <React.Fragment key={line.lineId}>
                        <tr className="align-top">
                          <td className="w-[220px] p-3"><select aria-label={`Menu ${index + 1}`} value={line.menu} onChange={(event) => chooseMenu(line, event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold"><option value="">Select menu</option>{catalogMenus.map((menu) => <option key={menu} value={menu}>{menu}</option>)}</select></td>
                          <td className="w-[290px] p-3"><select aria-label={`Item ${index + 1}`} value={line.catalogId} disabled={!line.menu || !costsReady} onChange={(event) => chooseItem(line, event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:bg-slate-100"><option value="">{costsReady ? "Select item" : "Waiting for live costs"}</option>{choices.map((item) => <option key={item.id} value={item.id}>{item.item}{item.mrn ? ` · ${item.mrn}` : ""}{item.portion ? ` · ${item.portion}` : ""}</option>)}</select>{line.catalogId && <p className="mt-2 text-xs font-semibold text-slate-500">MRN {line.mrn || "unavailable"} · {line.portion || "portion unavailable"}</p>}</td>
                          <td className="w-[250px] p-3"><ChefReviewCost line={line} /></td>
                          <td className="w-[150px] p-3"><input aria-label={`Item count ${index + 1}`} type="number" min="1" step="1" value={line.quantity} onChange={(event) => updateQuantity(line, event.target.value)} className="w-24 rounded-lg border border-slate-300 px-3 py-2 font-semibold" /><p className="mt-2 text-xs font-black text-emerald-700">Line value {Number.isFinite(lineValue) ? money(lineValue) : "—"}</p></td>
                          <td className="p-3"><button type="button" aria-label={`Remove item ${index + 1}`} onClick={() => setDraft((current) => ({ ...current, items: current.items.length === 1 ? [blankLine()] : current.items.filter((item) => item.lineId !== line.lineId) }))} className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100"><Trash2 size={16} /></button></td>
                        </tr>
                        {line.catalogId && <tr className="border-b border-slate-200 bg-slate-50 last:border-b-0"><td colSpan={5} className="px-3 pb-4"><IngredientAllocationList line={line} glAccounts={glAccounts} onChooseAllocationGl={chooseAllocationGl} /></td></tr>}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 p-5 sm:flex-row sm:items-end sm:justify-between">
                <p className="max-w-2xl text-xs font-semibold leading-5 text-slate-500">Each selected item expands into its priced ingredient allocation. S4 receives one row per ingredient, with the mapped category automatically applied as both G/L accounts.</p>
                <div className="text-right"><p className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">Transfer value</p><p data-testid="transfer-total" className="text-3xl font-black">{money(transferTotal(draft.items))}</p></div>
              </div>
            </section>
          </main>

          <aside className="h-fit rounded-lg border border-slate-200 bg-white p-5 shadow-sm xl:sticky xl:top-5">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">Shared history</p>
            <h2 className="mt-1 text-2xl font-black">Saved transfers</h2>
            <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3">
              <p className="text-xs font-black uppercase tracking-[0.12em] text-sky-900">Batch Excel export</p>
              <p className="mt-1 text-xs font-semibold leading-5 text-sky-800">Use each card’s “Include in batch export” checkbox to combine multiple saved transfers into one ZIP.</p>
              <button type="button" disabled={exporting || !Object.keys(batchDrafts).length} onClick={exportBatch} className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-sky-300 bg-white px-3 py-2 text-xs font-black text-sky-950 disabled:cursor-not-allowed disabled:opacity-50"><Download size={15} /> Download selected transfers ({Object.keys(batchDrafts).length})</button>
            </div>
            {batchError && <p role="alert" className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs font-bold text-rose-800">{batchError}</p>}
            <label className="mt-4 flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2"><Search size={16} className="text-slate-400" /><span className="sr-only">Search transfers</span><input aria-label="Search transfers" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Title, unit, menu, item" className="min-w-0 flex-1 border-0 p-0 text-sm font-semibold outline-none" /></label>
            <p className={`mt-3 rounded-lg border p-3 text-xs font-bold ${status.tone === "error" ? "border-rose-200 bg-rose-50 text-rose-800" : status.tone === "saved" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-50 text-slate-600"}`}>{status.message}</p>
            <div className="mt-4 max-h-[65vh] space-y-3 overflow-y-auto pr-1">
              {filteredTransfers.map((record) => {
                const id = record["Record ID"] || record.recordId;
                return (
                  <article key={id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-2"><span className="min-w-0 font-black">{record.title}</span><span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-black text-amber-800">DRAFT</span></div>
                    <p className="mt-2 flex items-center gap-2 text-xs font-bold text-slate-600"><ArrowRightLeft size={14} /> {record.departingUnit} → {record.receivingUnit}</p>
                    <p className="mt-2 text-xs font-semibold text-slate-500">{record.transferDate} · {(record.items || []).length} item{(record.items || []).length === 1 ? "" : "s"} · {money(transferTotal(record.items))}</p>
                    <label className={`mt-3 flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs font-black ${batchDrafts[id] ? "border-sky-400 bg-sky-50 text-sky-950" : "border-slate-200 bg-slate-50 text-slate-700"}`}><input aria-label={`Include ${record.title} in batch export`} type="checkbox" checked={Boolean(batchDrafts[id])} onChange={() => toggleBatch(record)} className="h-4 w-4 shrink-0 accent-sky-700" /><span>Include in batch export</span></label>
                    <div className="mt-3 grid grid-cols-3 gap-2"><button type="button" onClick={() => { const opened = toDraft(record); setDraft(costsReady ? { ...opened, items: refreshCopiedItems(opened.items, catalogItems) } : opened); setErrors({}); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-lg bg-slate-950 px-3 py-2 text-xs font-black text-white">Open</button><button type="button" disabled={!costsReady} onClick={() => copyTransfer(record)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-black disabled:cursor-not-allowed disabled:opacity-50">Copy</button><button type="button" aria-label={`Delete ${record.title}`} disabled={Boolean(deletingTransferId)} onClick={() => removeSavedTransfer(record)} className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-black text-rose-800 disabled:cursor-not-allowed disabled:opacity-50"><Trash2 size={14} /> Delete</button></div>
                  </article>
                );
              })}
              {!filteredTransfers.length && <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm font-semibold text-slate-500">No transfers match this search.</p>}
            </div>
          </aside>
        </div>
        {Object.keys(batchDrafts).length > 0 && (
          <section className="rounded-lg border border-sky-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-black uppercase tracking-[0.18em] text-sky-700">Batch export staging</p>
            <h2 className="mt-1 text-2xl font-black">Review ingredient allocations</h2>
            <p className="mt-2 text-sm font-semibold text-slate-600">Each saved transfer exports one S4 row per priced ingredient. Staging edits allow an Event ID and chef-reviewed G/L overrides for this ZIP without changing the saved transfer.</p>
            <div className="mt-4 space-y-4">
              {Object.entries(batchDrafts).map(([recordId, transfer]) => (
                <BatchTransferEditor key={recordId} transfer={transfer} units={transferUnits} glAccounts={glAccounts} onChange={(updater) => updateBatch(recordId, updater)} />
              ))}
            </div>
            <button type="button" disabled={exporting} onClick={exportBatch} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-black text-white disabled:opacity-50"><Download size={16} /> Export {Object.keys(batchDrafts).length} as ZIP</button>
          </section>
        )}
      </div>
    </div>
  );
}

function Field({ label, error, children }) {
  return <label className="block"><span className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">{label}</span><span className="mt-2 block">{children}</span>{error && <span role="alert" className="mt-1 block text-xs font-bold text-rose-700">{error}</span>}</label>;
}

function UnitField({ label, value, units, onChange, error }) {
  return <Field label={label} error={error}><select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold"><option value="">Choose unit</option>{Object.entries(units.reduce((groups, unit) => ({ ...groups, [unit.district]: [...(groups[unit.district] || []), unit.cafe] }), {})).map(([district, cafes]) => <optgroup key={district} label={district}>{cafes.map((cafe) => <option key={cafe} value={cafe}>{cafe}</option>)}</optgroup>)}</select></Field>;
}

function ChefReviewCost({ line }) {
  return <div className="space-y-1.5">
    <div className="flex items-baseline gap-2"><p className="text-lg font-black">{Number.isFinite(Number(line.itemWasteCost)) ? money(line.itemWasteCost) : "Loading…"}</p><p className="text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">Item + Waste / portion</p></div>
  </div>;
}

function IngredientAllocationList({ line, glAccounts: S4_GL_ACCOUNTS, onChooseAllocationGl }) {
  if (line.allocationStatus === "loading") return <p className="pt-3 text-xs font-bold text-amber-800">Loading ingredient reference allocation…</p>;
  if (!line.ingredientAllocations?.length) return <p role="alert" className="pt-3 text-xs font-bold text-rose-800">{line.allocationMessage || "No ingredient mapping is available for this menu item."}</p>;
  const requiresReview = line.allocationStatus !== "ready";
  const usesPreparedFoodsFallback = line.ingredientAllocations.some((allocation) => allocation.isPreparedFoodsFallback);
  const usesWholeItemFallback = line.ingredientAllocations.length === 1 && line.ingredientAllocations[0]?.ingredientMrn === "prepared-foods-fallback";
  const usesSoupDefault = line.ingredientAllocations.length === 1 && line.ingredientAllocations[0]?.isSoupPreparedFoodsDefault;
  const summaryTone = requiresReview ? "text-amber-800" : "text-emerald-700";
  return <details className="mt-2 overflow-hidden rounded-md border border-slate-200 bg-white">
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-slate-100 px-3 py-2 text-xs [&::-webkit-details-marker]:hidden">
      <span className="min-w-0 font-black uppercase tracking-[0.1em] text-slate-700">{usesSoupDefault ? "Prepared Foods soup allocation" : usesWholeItemFallback ? "Prepared Foods G/L fallback" : "Automatic ingredient G/L allocation"} <span className="font-semibold normal-case tracking-normal text-slate-500">· {line.ingredientAllocations.length} mapped row{line.ingredientAllocations.length === 1 ? "" : "s"}{line.unpricedComponents?.length ? ` · ${line.unpricedComponents.length} source price${line.unpricedComponents.length === 1 ? "" : "s"} unresolved` : ""}</span></span>
      <span className={`shrink-0 font-black ${summaryTone}`}>{requiresReview ? "NEEDS REVIEW" : usesSoupDefault ? "Prepared Foods default" : usesWholeItemFallback ? "Approved fallback" : usesPreparedFoodsFallback ? "Prepared Foods fallback included" : line.allocationWasScaled ? "Scaled to Item + Waste Cost" : `${money(line.allocationPerPortion)} ${isIngredientTransfer(line) ? "per ordered portion" : "reconciled"}`}</span>
    </summary>
    {line.allocationMessage && <p role="alert" className="border-t border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">{line.allocationMessage}</p>}
    <div className="divide-y divide-slate-100">{line.ingredientAllocations.map((allocation, index) => <div data-testid="gl-allocation-row" data-approved={allocation.isPreparedFoodsFallback || allocation.isSoupPreparedFoodsDefault || allocation.chefReviewedGlOverride ? "true" : "false"} key={`${allocation.ingredientMrn}-${allocation.unit}-${index}`} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-3 py-1.5 text-xs ${allocation.isPreparedFoodsFallback || allocation.isSoupPreparedFoodsDefault || allocation.chefReviewedGlOverride ? "bg-emerald-50" : "bg-white"}`}><div><p className="font-black">{allocation.ingredientName}</p>{isIngredientTransfer(line) && <p className={allocation.requiresVerification ? "font-bold text-amber-800" : "text-slate-500"}>{allocation.requiresVerification ? `NEEDS REVIEW: ${(allocation.verificationReasons || []).join("; ")}` : allocation.priceSourceNote}{allocation.subrecipeName ? ` · ${allocation.subrecipeName}` : ""}{allocation.priceSourceRow ? ` · Reference row ${allocation.priceSourceRow}: ${allocation.priceSourceQuantity} ${allocation.priceSourceUnit}, ${allocation.priceSourceCost}` : ""}{allocation.priceSourceConversion ? ` · ${allocation.priceSourceConversion}` : ""}</p>}{isIngredientTransfer(line) && allocation.priceSourceHash && <p className="break-all text-[10px] text-slate-400">Source SHA-256 {allocation.priceSourceHash} · Occurrence {allocation.occurrenceId}</p>}<p className="text-slate-500">MRN {allocation.ingredientMrn} · {allocation.quantity} {allocation.unit} / {allocation.recipeYield} yield · {allocation.glCode}{allocation.priceSourceMrn && allocation.priceSourceMrn !== allocation.ingredientMrn ? ` · price source MRN ${allocation.priceSourceMrn}` : ""}</p>{allocation.isProportionallyAdjusted && <p className="mt-0.5 font-bold text-sky-800">Item-cost cap applied · source {money(allocation.sourceAllocationPerPortion)} → mapped {money(allocation.allocationPerPortion)}</p>}{allocation.isSubstitutePrice && <p className="mt-0.5 font-bold text-amber-800">Substitute price used — {allocation.priceSourceNote}</p>}{allocation.isItemCostResidualAttribution && <p className="mt-0.5 font-bold text-sky-800">Item + Waste residual — {allocation.priceSourceNote}</p>}{allocation.isPreparedFoodsFallback && <p className="mt-0.5 font-bold text-emerald-800">Prepared Foods fallback — {allocation.priceSourceNote}</p>}{allocation.isSoupPreparedFoodsDefault && <p className="mt-0.5 font-bold text-emerald-800">Soup default — full Item + Waste Cost maps to Prepared Foods.</p>}{allocation.chefReviewedGlOverride && <p className="mt-0.5 font-bold text-emerald-800">Chef override — changed from {allocation.automaticGlCode} to {allocation.glCode}.</p>}</div><div className="flex items-center gap-2">{onChooseAllocationGl ? <select aria-label={`G/L for ${line.item} row ${index + 1}`} value={allocation.glCode} disabled={Boolean(allocation.isWasteAllocation)} onChange={(event) => onChooseAllocationGl(line, index, event.target.value)} className="max-w-[190px] rounded border border-emerald-300 bg-white px-1.5 py-1 text-[11px] font-black text-slate-900">{S4_GL_ACCOUNTS.map((account) => <option key={account.code} value={account.code}>{account.code} · {account.category}</option>)}</select> : <span className="font-black text-slate-600">{allocation.glCode}</span>}<p className="font-black text-slate-800">{Number.isFinite(Number(allocation.allocationPerPortion)) ? money(allocation.allocationPerPortion) : "Price source needed"}</p></div></div>)}
    {(line.unpricedComponents || []).map((component, index) => <div key={`unpriced-${component.ingredientMrn}-${component.unit}-${index}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 bg-amber-50 px-3 py-2 text-xs"><div><p className="font-black">{component.ingredientName}</p><p className="text-slate-500">MRN {component.ingredientMrn} · {component.quantity} {component.unit} / {component.recipeYield} yield · source price unresolved</p><p className="mt-1 font-bold text-amber-800">{usesPreparedFoodsFallback ? "No direct price was found; the exact remaining Item + Waste Cost is covered by the fallback row above." : "No separate cost remains after the automatic allocations reconcile to Item + Waste Cost."}</p></div><p className="font-black text-amber-900">Source note</p></div>)}</div>
    {isIngredientTransfer(line) && <div className="border-t bg-slate-50 px-3 py-2 text-xs">Transfer per portion: {money(line.allocationPerPortion)} · {line.reconciliationComplete ? `verified ingredient costs adjusted by ${Number(line.allocationScaleFactor).toFixed(6)} to 96% of Item + Waste, plus 4% Waste` : "NEEDS REVIEW — full recipe reconciliation is incomplete; displayed costs are not a reconciled total"}.</div>}
    {!isIngredientTransfer(line) && !line.residualGlCode && <div className={`border-t px-3 py-2 ${line.residualCost > 0 ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
      <p className="text-xs font-black uppercase tracking-[0.12em] text-slate-600">G/L allocation reconciliation</p>
      <p className="mt-1 text-xs font-semibold text-slate-600">Item + Waste Cost {money(line.itemWasteCost)} · mapped allocation {money(line.mappedAllocationPerPortion || 0)} · remaining {money(line.residualCost || 0)}{line.allocationWasScaled ? ` · original mapped cost ${money(line.sourceMappedAllocationPerPortion)}` : ""}{line.residualCost > 0 ? ". Chef review is in the item-cost column." : "."}</p>
    </div>}
  </details>;
}

function BatchTransferEditor({ transfer, units, glAccounts, onChange }) {
  const mappedProfitCenter = units.find(({ cafe }) => cafe === transfer.receivingUnit)?.profitCenter || "";
  const validation = validateS4Transfer(transfer);
  const chooseAllocationGl = (line, allocationIndex, glCode) => {
    if (!glAccounts.some((account) => account.code === glCode)) return;
    onChange((current) => ({
      ...current,
      items: current.items.map((item) => item.lineId === line.lineId ? {
        ...item,
        ingredientAllocations: item.ingredientAllocations.map((allocation, index) => index === allocationIndex ? {
          ...allocation,
          glCode,
          automaticGlCode: allocation.automaticGlCode || allocation.glCode,
          chefReviewedGlOverride: glCode !== (allocation.automaticGlCode || allocation.glCode),
        } : allocation),
      } : item),
    }));
  };
  return (
    <details className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <summary className="cursor-pointer font-black">{transfer.title} <span className={`ml-2 text-xs ${Object.keys(validation).length ? "text-amber-700" : "text-emerald-700"}`}>{Object.keys(validation).length ? "needs ingredient allocations" : "ready"}</span></summary>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <Field label="Receiving profit center" error={validation.receivingProfitCenter}>
          <input aria-label={`${transfer.title} receiving profit center`} inputMode="numeric" maxLength={5} value={transfer.receivingProfitCenter || ""} readOnly={Boolean(mappedProfitCenter)} onChange={(event) => onChange((current) => ({ ...current, receivingProfitCenter: event.target.value.replace(/\D/g, "").slice(0, 5) }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold read-only:bg-slate-200" />
        </Field>
        <Field label="Event ID (optional)" error={validation.eventId}>
          <input aria-label={`${transfer.title} event ID`} maxLength={18} value={transfer.eventId || ""} onChange={(event) => onChange((current) => ({ ...current, eventId: event.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold" />
        </Field>
      </div>
      {validation.s4Lines && <p role="alert" className="mt-3 text-xs font-bold text-amber-800">{validation.s4Lines}</p>}
      <div className="mt-3 space-y-3">
        {(transfer.items || []).map((line, sourceIndex) => ({ line, sourceIndex })).filter(({ line }) => line.catalogId).map(({ line, sourceIndex }, displayIndex) => (
          <div key={line.lineId || `${line.catalogId}-${sourceIndex}`} className="rounded-lg border border-slate-200 bg-white p-3">
            <p className="font-black">{line.item} <span className="text-xs text-slate-500">{money(Number(line.quantity) * Number(line.allocationPerPortion))}</span></p>
            <IngredientAllocationList line={line} glAccounts={glAccounts} onChooseAllocationGl={chooseAllocationGl} />
          </div>
        ))}
      </div>
    </details>
  );
}
