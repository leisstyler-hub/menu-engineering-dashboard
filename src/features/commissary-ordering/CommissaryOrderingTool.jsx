import { cutoffDateForWeek, pacificParts } from "./commissaryModel.js";
import { usesIngredientTransfers } from "./commissaryIngredientTransfer.js";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Cloud, Download, FileDown, FileSpreadsheet, LoaderCircle, LockKeyhole, PackageCheck, Save, Truck } from "lucide-react";

import { money } from "../../shared/formatting.js";
import { geminiPlateMembers, resolveGeminiPlate } from "./geminiPrescribedPlate.js";
import { loadCommissaryOperationalMetadata } from "../../shared/operationalMetadataStorage.js";
import { loadRecordsFromBackbone } from "../../integrations/storage/backboneClient.js";
import TransferQuantitySources from "../transfer-tool/TransferQuantitySources.jsx";
import { refreshTransferCatalogCosts } from "../transfer-tool/transferStorage.js";
import PlatformSettings from "../../shared/ui/PlatformSettings.jsx";
import VersionStamp from "../../shared/ui/VersionStamp.jsx";
import PrepListView from "./PrepListView.jsx";
import TabbedPrepBoard from "./TabbedPrepBoard.jsx";
import { roxanneDayDeliveryKey, usesRoxanneSameDayDelivery } from "./roxanneDailyDelivery.js";
import { SALAD_BAR_CATEGORY_ORDER, commissaryItemMapForCafeWeek } from "./commissaryCatalog.js";
import { exportCommissaryBom, exportCommissaryTransfer } from "./commissaryExport.js";
import { DEFAULT_COMMISSARY_METADATA, resolveCommissaryMetadata } from "./commissaryMetadata.js";
import {
  buildOrderRecord,
  commissaryServiceWeeks,
  globalWeekOptOutRoute,
  hasGlobalWeekQuantities,
  cutoffLabelForWeek,
  emptyQuantities,
  emptyGrillOrder,
  emptyDeliOrder,
  emptyGlobalOrder,
  emptyBreakfastOrder,
  emptyDailyGlobalOrder,
  emptyFreshFiveOrder,
  emptyComposedSaladOrder,
  emptyEverestComposedSaladOrder,
  firstOpenWeek,
  formatShortDate,
  isWeekLocked,
  latestPrepWeek,
  normalizeQuantities,
  normalizeGrillOrder,
  normalizeDeliOrder,
  normalizeGlobalOrder,
  normalizeBreakfastOrder,
  normalizeDailyGlobalOrder,
  normalizeFreshFiveOrder,
  normalizeComposedSaladOrder,
  normalizeEverestComposedSaladOrder,
  normalizePrepCompleted,
  orderValue,
  transferPeriod,
  weekLabel,
  buildPrepProgressRecord,
  togglePrepCompleted,
  buildPackoutPacketRecord,
  isTabbedPrepBoardForHub,
  roxanneSameDayDeliverySlots,
  grillCycleForWeek,
  isGrillEligibleCafe,
  isGrillCoreAvailable,
  deliCycleForCafeWeek,
  isEastsideDeliRetired,
  isDeliEligibleCafe,
  globalCycleForWeek,
  isGlobalEligibleCafe,
  isBreakfastEligibleCafe,
  dailyGlobalCycleForWeek,
  isDailyGlobalEligibleCafe,
  isSelectableDailyGlobalCafe,
  isTwoDayGlobalBuilderCafe,
  isUnitLevelGlobalAlaCarteItem,
  dailyGlobalBuilderBlocksForWeek,
  cafeStationDeliveriesForWeek,
  deliveriesForWeek,
  deliveryScheduleForServiceDay,
  dailyGlobalDeliveryScheduleForServiceDay,
  EVEREST_FRIDAY_SERVICE_DELIVERY,
  usesEverestSameDayDelivery,
  isDatedDeliveryLabelWeek,
  serviceDateLabel,
  hasCommissaryOrder,
  standingOrderReductions,
  GLOBAL_UNIT_PREPARATION_NOTES,
  DELIVERY_KEYS,
} from "./commissaryModel.js";
import { loadCommissaryRecords, loadCommissaryRevision, saveCommissaryGlobalWeekOptOut, mergePendingPrepProgress, prepProgressKey, saveCommissaryOrder, saveCommissaryDraftObservation, saveCommissaryPackoutPacket, saveCommissaryPrepProgress } from "./commissaryStorage.js";
import { COMMISSARY_HUBS, COMMISSARY_STATIONS, isCafeStationEnabled, isCommissaryHub } from "./commissaryRouting.js";
import { changedDraftQuantities } from "./commissaryDraftObservation.js";
import { downloadOrderReceipt } from "./commissaryOrderReceipt.js";
import { buildPackoutPacket, buildPackoutPdfBytes, buildReceivingPackoutPacket, downloadPackoutPdf } from "./commissaryPackout.js";
import { BREAKFAST_ORDERING_PROGRAM } from "./breakfastCatalog.js";
import { GRILL_LTO_PROGRAM } from "./grillLtoCatalog.js";
import { roxanneDawsonAvailabilityId, buildRoxanneDawsonProjection, emptyRoxanneDawsonOrder, hasRoxanneDawsonProjection, normalizeRoxanneDawsonOrder, resolveRoxannePopUpLegacyFriday, roxanneDawsonDeliveryKeysForItem, roxannePopUpLegacyFridayQuantities } from "./roxanneDawsonProjection.js";
import { ROXANNE_CRICKET_EFFECTIVE_WEEK, buildRoxanneCricketSoupProjection, emptyRoxanneFlatbreadOrder, emptyRoxanneSoupOrder, normalizeRoxanneFlatbreadOrder, normalizeRoxanneSoupOrder, roxanneFlatbreadCycleForWeek } from "./roxanneCricketPrograms.js";
import { FRESH_FIVE_SERVICE_DAYS, freshFiveCycleForWeek, freshFiveProgramForCafe, isFreshFiveEligibleCafe, usesDailyFreshFiveCadence } from "./freshFiveCatalog.js";
import { composedSaladCycleForWeek, isComposedSaladEligibleCafe } from "./composedSaladCatalog.js";
import { everestComposedSaladCycleForWeek } from "./everestComposedSaladCatalog.js";
import { COMMISSARY_TEST_WEEK_DELIVERIES, COMMISSARY_TEST_WEEK_TITLE, isCommissaryTestWeek } from "./commissaryTestWeek.js";

const recordKey = (cafe, weekStart) => `${cafe}|${weekStart}`;
const PREP_AUTOSAVE_DEBOUNCE_MS = 350;
const PREP_REVISION_POLL_MS = 15000;

function GrillSetOrder({ setKey, options, selectedMrn, quantities, deliveries, catalogByMrn, disabled, onSelect, onQuantity }) {
  const selected = catalogByMrn.get(selectedMrn);
  return (
    <section className="overflow-hidden rounded-xl border border-amber-300 bg-white shadow-sm">
      <div className="grid gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2 sm:grid-cols-[6rem_minmax(0,1fr)] sm:items-center">
        <div><p className="text-[11px] font-black uppercase tracking-[0.14em] text-amber-800">Set {setKey}</p><h4 className="text-sm font-black">Choose one LTO</h4></div>
        <select aria-label={`Grill Set ${setKey} sandwich`} value={selectedMrn} disabled={disabled} onChange={(event) => onSelect(setKey, event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-black disabled:bg-slate-100">
          <option value="">Select sandwich</option>
          {options.map((option) => <option key={option.mrn} value={option.mrn}>{option.name}</option>)}
        </select>
      </div>
      <div className="space-y-2 p-3">
        {selected ? <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg bg-slate-950 px-3 py-2 text-white"><div className="min-w-0"><p className="truncate text-sm font-black">{selected.item}</p><p className="text-[11px] font-semibold text-slate-300">MRN {selected.mrn} · {selected.portion || "1 sandwich"}</p></div><p className="shrink-0 text-sm font-black text-emerald-300">Item + Waste {money(selected.itemWasteCost)} each</p></div> : <p className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-bold text-slate-500">Choose one sandwich before entering whole quantities.</p>}
        <div className="grid gap-2 sm:grid-cols-3">{deliveries.map((delivery) => <label key={delivery.key} className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black text-slate-700 sm:block"><span className="block leading-tight">{delivery.title}</span><span className="block text-[11px] font-semibold leading-tight text-slate-500 sm:min-h-7">{delivery.detail}</span><input aria-label={`Set ${setKey} ${delivery.title} sandwich quantity`} type="number" min="0" step="1" disabled={disabled || !selectedMrn} value={quantities?.[delivery.key] ?? 0} onChange={(event) => onQuantity(setKey, delivery.key, event.target.value)} className="row-span-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200 sm:mt-1" /></label>)}</div>
      </div>
    </section>
  );
}

function DeliItemOrder({ option, item, quantities, deliveries, disabled, onQuantity }) {
  return (
    <section className="overflow-hidden rounded-xl border border-sky-300 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 bg-sky-50 px-3 py-2">
        <div className="min-w-0">{option.standing && <p className="text-[10px] font-black uppercase tracking-wide text-amber-900">Standing order · retired from new ordering</p>}<h4 className="text-sm font-black">{option.name}</h4><p className="text-[11px] font-semibold text-slate-500">MRN {option.mrn} · {item?.portion || "1 sandwich"}</p></div>
        <p className="shrink-0 text-sm font-black text-emerald-700">Item + Waste {item ? money(item.itemWasteCost) : "Unavailable"} each</p>
      </div>
      <div className="grid gap-2 p-3 sm:grid-cols-3">{deliveries.map((delivery) => <label key={delivery.key} className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black text-slate-700 sm:block"><span className="block leading-tight">{delivery.title}</span><span className="block text-[11px] font-semibold leading-tight text-slate-500 sm:min-h-7">{delivery.detail}</span><input aria-label={`${option.name} ${delivery.title} sandwich quantity`} type="number" min="0" step="1" disabled={disabled || !item} value={quantities?.[delivery.key] ?? 0} onChange={(event) => onQuantity(option.mrn, delivery.key, event.target.value)} className="row-span-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200 sm:mt-1" /></label>)}</div>
    </section>
  );
}

function GrillCoreItemOrder({ option, item, quantities, deliveries, disabled, onQuantity }) {
  return <section className="overflow-hidden rounded-xl border border-amber-300 bg-white shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-3 py-2"><div><h4 className="text-sm font-black">{option.name}</h4><p className="text-[11px] font-semibold text-slate-500">MRN {option.mrn} · optional {option.category}</p></div><p className="text-sm font-black text-emerald-700">Item + Waste {item ? money(item.itemWasteCost) : "Unavailable"}</p></div>
    <div className="grid gap-2 p-3 sm:grid-cols-3">{deliveries.map((delivery) => <label key={delivery.key} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black"><span className="block">{delivery.title}</span><span className="block min-h-7 text-[11px] font-semibold text-slate-500">{delivery.detail}</span><input aria-label={`${option.name} ${delivery.title} quantity`} type="number" min="0" step="1" disabled={disabled || !item} value={quantities?.[delivery.key] ?? 0} onChange={(event) => onQuantity(option.mrn, delivery.key, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200" /></label>)}</div>
  </section>;
}

function GrillOrderingSection({ grillAvailable, grillCoreAvailable, grillCycle, grill, catalogByMrn, deliveries, disabled, density, onSelectLto, onLtoQuantity, onCoreQuantity }) {
  if (!grillAvailable && !grillCoreAvailable) return null;
  return (
    <div className="border-t-4 border-amber-400 bg-amber-50/40 p-3 md:p-4" data-testid="commissary-grill-order" data-density={density || "compact"}>
      {grillAvailable && <div data-testid="commissary-grill-lto"><div className="mb-3 grid gap-1 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end lg:gap-x-4"><div><p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-800">Grill LTO · Cycle Week {grillCycle.week}</p><h3 className="text-xl font-black">Choose one sandwich from each set</h3></div><p className="text-xs font-semibold text-slate-600 lg:pb-0.5">Order whole finished sandwiches for each scheduled delivery. The Prep List rolls each count into its direct ingredients and immediate sub-recipes.</p></div><div className="grid gap-3 lg:grid-cols-2"><GrillSetOrder setKey="A" options={grillCycle.setA} selectedMrn={grill.selections.A} quantities={grill.quantities.A} deliveries={deliveries} catalogByMrn={catalogByMrn} disabled={disabled} onSelect={onSelectLto} onQuantity={onLtoQuantity} /><GrillSetOrder setKey="B" options={grillCycle.setB} selectedMrn={grill.selections.B} quantities={grill.quantities.B} deliveries={deliveries} catalogByMrn={catalogByMrn} disabled={disabled} onSelect={onSelectLto} onQuantity={onLtoQuantity} /></div></div>}
      {grillCoreAvailable && <div className={`${grillAvailable ? "mt-4 border-t border-amber-300 pt-4" : ""}`} data-testid="commissary-grill-core"><div className="mb-3"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-amber-800">Grill Core · always available</p><h3 className="text-lg font-black">Optional core sandwiches and sides</h3><p className="text-xs font-semibold text-slate-600">Enter whole finished-item quantities only when needed. Core selections are not required to save.</p></div><div className="grid gap-3 xl:grid-cols-2">{GRILL_LTO_PROGRAM.coreItems.map((option) => <GrillCoreItemOrder key={option.mrn} option={option} item={grill.core.items[option.mrn]} quantities={grill.core.quantities[option.mrn]} deliveries={deliveries} disabled={disabled} onQuantity={onCoreQuantity} />)}</div></div>}
    </div>
  );
}

function BreakfastItemOrder({ option, item, quantities, deliveries, disabled, onQuantity, onRemove }) {
  return (
    <section className="overflow-hidden rounded-xl border border-orange-300 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-200 bg-orange-50 px-3 py-2">
        <div className="min-w-0"><h4 className="text-sm font-black">{option.name}</h4><p className="text-[11px] font-semibold text-slate-500">MRN {option.mrn} · {option.portion}</p></div>
        <div className="flex items-center gap-2"><p className="text-sm font-black text-emerald-700">Item + Waste {item ? money(item.itemWasteCost) : "Unavailable"}</p><button type="button" disabled={disabled} onClick={onRemove} className="rounded-lg border border-red-200 px-2 py-1 text-xs font-black text-red-700 disabled:opacity-40">Remove</button></div>
      </div>
      <div className="grid gap-2 p-3 sm:grid-cols-3">{deliveries.map((delivery) => <label key={delivery.key} className="grid grid-cols-[minmax(0,1fr)_4.5rem] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black text-slate-700 sm:block"><span className="block leading-tight">{delivery.title}</span><span className="block text-[11px] font-semibold leading-tight text-slate-500 sm:min-h-7">{delivery.detail}</span><input aria-label={`${option.name} ${delivery.title} breakfast quantity`} type="number" min="0" step="1" disabled={disabled || !item} value={quantities?.[delivery.key] ?? 0} onChange={(event) => onQuantity(option.id, delivery.key, event.target.value)} className="row-span-2 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200 sm:mt-1" /></label>)}</div>
    </section>
  );
}

function GlobalSelectionGroup({ title, slots, options, items, quantities, deliveries, disabled, lockSelection = false, onSelect, onQuantity }) {
  return (
    <section className="rounded-2xl border border-violet-200 bg-white p-3 shadow-sm">
      <div className="mb-3"><h4 className="text-base font-black">{title}</h4><p className="text-xs font-semibold text-slate-500">{slots.length} optional slots</p></div>
      <div className="space-y-3">{slots.map((selectedId, index) => {
        const option = options.find(({ id }) => id === selectedId);
        const item = items[selectedId];
        return <div key={`${title}-${index}`} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <div className="grid gap-2 p-2 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"><select aria-label={`${title} ${index + 1}`} value={selectedId} disabled={disabled || lockSelection} onChange={(event) => onSelect(index, event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-black disabled:bg-slate-100"><option value="">Select {title.slice(0, -1).toLowerCase()}</option>{options.map((choice) => <option key={choice.id} value={choice.id}>{choice.name}</option>)}</select>{option && <p className="text-xs font-black text-emerald-700">MRN {option.mrn} · {item ? money(item.itemWasteCost) : "Cost unavailable"}</p>}</div>
          {option && <div className="grid gap-2 border-t border-slate-200 p-2 sm:grid-cols-3">{deliveries.map((delivery) => <label key={delivery.key} className="rounded-lg bg-white p-2 text-xs font-black text-slate-700"><span className="block leading-tight">{delivery.title}</span><span className="block min-h-7 text-[11px] font-semibold leading-tight text-slate-500">{delivery.detail}</span><input aria-label={`${option.name} ${delivery.title} portion quantity`} type="number" min="0" step="1" disabled={disabled || !item} value={quantities?.[selectedId]?.[delivery.key] ?? 0} onChange={(event) => onQuantity(selectedId, delivery.key, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200" /></label>)}</div>}
        </div>;
      })}</div>
    </section>
  );
}

function TwoDayGlobalSelectionGroup({ blockKey, title, slots, options, items, quantities, serviceDays, disabled, onSelect, onQuantity }) {
  return <section className="rounded-2xl border border-violet-200 bg-white p-3 shadow-sm" data-testid={`daily-global-${blockKey}-${title.toLowerCase().replace(/\s+/g, "-")}`}>
    <div className="mb-3"><h4 className="text-base font-black">{title}</h4><p className="text-xs font-semibold text-slate-500">{slots.length} optional slots</p></div>
    <div className="space-y-3">{slots.map((selectedId, index) => { const option = options.find(({ id }) => id === selectedId); const item = items?.[selectedId]; return <div key={`${title}-${index}`} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
      <div className="grid gap-2 p-2 md:grid-cols-[minmax(0,1fr)_auto] md:items-center"><select aria-label={`${blockKey} ${title} ${index + 1}`} value={selectedId} disabled={disabled} onChange={(event) => onSelect(blockKey, title === "Entrees" ? "entrees" : title === "Sides" ? "sides" : "sauces", index, event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-black disabled:bg-slate-100"><option value="">Select {title === "Entrees" ? "entree" : title.slice(0, -1).toLowerCase()}</option>{options.filter(({ id }) => id === selectedId || !slots.includes(id)).map((choice) => <option key={choice.id} value={choice.id}>{choice.name}</option>)}</select>{option && <p className="text-xs font-black text-emerald-700">MRN {option.mrn} · {item ? money(item.itemWasteCost) : "Cost unavailable"}</p>}</div>
      {option && <div className={`grid gap-2 border-t border-slate-200 p-2 ${serviceDays.length > 1 ? "sm:grid-cols-2" : ""}`}>{serviceDays.map((service) => <label key={service.key} className="rounded-lg bg-white p-2 text-xs font-black text-slate-700"><span className="block leading-tight">Delivery {service.deliveryLabel}</span><span className="block min-h-7 text-[11px] font-semibold leading-tight text-slate-500">{service.serviceLabel}</span><input aria-label={`${blockKey} ${option.name} ${service.label} quantity`} type="number" min="0" step="1" disabled={disabled || !item} value={quantities?.[selectedId]?.[service.key] ?? 0} onChange={(event) => onQuantity(blockKey, selectedId, service.key, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200" /></label>)}</div>}
    </div>; })}</div>
  </section>;
}

function TwoDayGlobalBuilderSection({ cafe, cycle, order, weekStart, disabled, onSelect, onQuantity }) {
  const blocks = dailyGlobalBuilderBlocksForWeek(weekStart, cafe);
  return <div className="border-b-4 border-fuchsia-500 bg-fuchsia-50/40 p-3 md:p-4" data-testid="commissary-two-day-global-builder">
    <div className="mb-4"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-fuchsia-800">Rotating Global · Cycle Week {cycle.week}</p><h3 className="text-xl font-black">Build each rotating Global menu</h3><p className="mt-1 text-xs font-semibold text-slate-600">Each fixed menu uses the same full builder as Cricket and Dawson: choose up to three entrees, four sides and two optional sauces, then enter whole portions for each service day.</p></div>
    <div className="space-y-5">{blocks.map((block) => { const day = block.days[0]; const build = order.builds?.[block.key]; const entreeOptions = day.proteinOptions || []; const sideOptions = (day.componentOptions || []).filter((option) => option.type === "side" && !isUnitLevelGlobalAlaCarteItem(option)); const sauceOptions = (day.componentOptions || []).filter(({ type }) => type !== "side"); const serviceDays = block.days.map((serviceDay) => { const dayIndex = cycle.days.findIndex(({ key }) => key === serviceDay.key); return { ...serviceDay, ...dailyGlobalDeliveryScheduleForServiceDay(weekStart, dayIndex, cafe) }; }); return <section key={block.key} className="rounded-2xl border-2 border-fuchsia-200 bg-fuchsia-100/40 p-3" data-testid={`daily-global-block-${block.key}`}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-[0.14em] text-fuchsia-800">Menu service block</p><h4 className="text-lg font-black">{block.menu.replace(/^AMZ:\s*/, "")}</h4></div><div className="grid gap-1 sm:grid-cols-2">{serviceDays.map((service) => <div key={service.key} className="rounded-lg bg-white px-3 py-1.5 text-[11px]"><p className="font-black text-fuchsia-950">Delivery {service.deliveryLabel}</p><p className="font-semibold text-fuchsia-800">{service.serviceLabel}</p></div>)}</div></div>
      <div className="grid gap-4 xl:grid-cols-2"><TwoDayGlobalSelectionGroup blockKey={block.key} title="Entrees" slots={build?.selections?.entrees || []} options={entreeOptions} items={build?.items} quantities={build?.quantities} serviceDays={serviceDays} disabled={disabled} onSelect={onSelect} onQuantity={onQuantity} /><TwoDayGlobalSelectionGroup blockKey={block.key} title="Sides" slots={build?.selections?.sides || []} options={sideOptions} items={build?.items} quantities={build?.quantities} serviceDays={serviceDays} disabled={disabled} onSelect={onSelect} onQuantity={onQuantity} />{sauceOptions.length > 0 && <TwoDayGlobalSelectionGroup blockKey={block.key} title="Optional sauces" slots={build?.selections?.sauces || []} options={sauceOptions} items={build?.items} quantities={build?.quantities} serviceDays={serviceDays} disabled={disabled} onSelect={onSelect} onQuantity={onQuantity} />}</div>
    </section>; })}</div>
  </div>;
}

function DailyGlobalOrderingSection({ cafe, cycle, order, weekStart, disabled, onQuantity, onComponent, onComponentQuantity, onProtein }) {
  const [platePrices, setPlatePrices] = useState(null);
  const platePricingKey = cafe === "Gemini" && cycle ? JSON.stringify([weekStart, cycle.days.flatMap(day =>
    ["animal", "vegetarian"].map(type => [day.key + "|" + type, day.menu,
      geminiPlateMembers(cafe, day, order.items?.[day.key + "|" + type] || day[type])])
  )]) : "";
  useEffect(() => {
    if (!platePricingKey) return undefined;
    const [, requests] = JSON.parse(platePricingKey);
    let active = true;
    const cache = new Map();
    const recordPrice = (id, price) => {
      if (active) setPlatePrices(previous => ({ key: platePricingKey, prices: {
        ...(previous?.key === platePricingKey ? previous.prices : {}), [id]: price,
      } }));
    };
    for (const [id, menu, members] of requests) {
      if (members) resolveGeminiPlate(members, menu, { cache }).then(price => recordPrice(id, price), () => recordPrice(id, null));
    }
    return () => { active = false; };
  }, [platePricingKey]);
  if (!cycle) return null;
  const selectable = isSelectableDailyGlobalCafe(cafe, weekStart);
  return <div className="border-b-4 border-fuchsia-500 bg-fuchsia-50/40 p-3 md:p-4" data-testid="commissary-daily-global-order">
    <div className="mb-3"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-fuchsia-800">Daily Global · Cycle Week {cycle.week}</p><h3 className="text-xl font-black">{selectable ? "Choose Global proteins, sides and extensions" : "Enter lunch and dinner plate forecasts"}</h3><p className="mt-1 text-xs font-semibold text-slate-600">{selectable ? "Enter a separate forecast for each selected protein; checked sides and extensions accompany that service day." : "Each weekday has a prescribed plate. Prep and transfers consolidate both meals; Packout keeps Lunch and Dinner separate."}</p></div>
    <div className="grid gap-3 xl:grid-cols-2">{cycle.days.map((dayDefinition, dayIndex) => { const schedule = dailyGlobalDeliveryScheduleForServiceDay(weekStart, dayIndex, cafe); const menuDate = serviceDateLabel(weekStart, [dayIndex]).replace(/ service$/, ""); return <section key={dayDefinition.key} className="overflow-hidden rounded-xl border border-fuchsia-200 bg-white shadow-sm">
      <div className="border-b border-fuchsia-100 bg-fuchsia-50 px-3 py-2"><div className="flex flex-wrap items-start justify-between gap-2"><div>{selectable ? <><h4 className="font-black">Delivery {schedule.deliveryLabel}</h4><p className="text-[11px] font-bold text-fuchsia-900">{schedule.serviceLabel}</p></> : <h4 className="font-black">{menuDate}</h4>}</div><span className="rounded-full bg-white px-2 py-1 text-[10px] font-black text-fuchsia-800">{dayDefinition.menu.replace(/^AMZ:\s*/, "")}</span></div></div>
      <div className="space-y-3 p-3">{selectable && <div className="rounded-lg border border-violet-200 bg-violet-50 p-2"><p className="text-[10px] font-black uppercase tracking-wide text-violet-800">{cafe === "Everest" ? "Prescribed hot-topping sides" : "Sides and extensions"}</p><div className={`mt-2 ${cafe === "Everest" ? "grid gap-2 sm:grid-cols-2" : "flex flex-wrap gap-2"}`}>{(dayDefinition.componentOptions || []).map((component) => { const snapshot = order.componentItems?.[`${dayDefinition.key}|${component.id}`]; return cafe === "Everest" ? <label key={component.id} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-2 rounded-lg border border-violet-200 bg-white px-2 py-1.5 text-xs font-bold"><span>{component.name}<span className="block font-semibold text-slate-500">MRN {component.mrn || "—"}{snapshot?.itemWasteCost > 0 ? ` · ${money(snapshot.itemWasteCost)}` : ""}</span></span><input aria-label={`${dayDefinition.label} ${component.name} side quantity`} type="number" min="0" step="1" disabled={disabled || !snapshot} value={order.componentQuantities?.[dayDefinition.key]?.[component.id] ?? 0} onChange={(event) => onComponentQuantity(dayDefinition.key, component.id, event.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-center text-base font-black disabled:bg-slate-200" /></label> : <label key={component.id} className="flex items-center gap-2 rounded-lg border border-violet-200 bg-white px-2 py-1.5 text-xs font-bold"><input type="checkbox" disabled={disabled} checked={order.componentSelections?.[dayDefinition.key]?.includes(component.id) ?? false} onChange={(event) => onComponent(dayDefinition.key, component.id, event.target.checked)} /><span>{component.name}<span className="ml-1 font-semibold text-slate-500">MRN {component.mrn || "—"}{snapshot?.itemWasteCost > 0 ? ` · ${money(snapshot.itemWasteCost)}` : ""}</span></span></label>; })}</div></div>}{["animal", "vegetarian"].map((proteinType) => { const selectedId = order.proteinSelections?.[dayDefinition.key]?.[proteinType]; const option = selectable ? (dayDefinition.proteinOptions || []).find(({ id }) => id === selectedId) : dayDefinition[proteinType]; const item = order.items?.[`${dayDefinition.key}|${proteinType}`]; const selectedIds = new Set(order.componentSelections?.[dayDefinition.key] || []); const componentPool = selectable ? (dayDefinition.componentOptions || []) : [...dayDefinition.components, dayDefinition.garnish]; const plateContents = cafe === "Everest" ? [] : componentPool.filter(({ id }) => !selectable || selectedIds.has(id)).map(({ name }) => name); return <div key={proteinType} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black"><span className="block text-[10px] uppercase tracking-wide text-slate-500">{selectable ? `Protein ${proteinType === "animal" ? "1" : "2"}` : proteinType === "animal" ? "Animal protein plate" : "Vegetarian protein plate"}</span>{selectable ? <select aria-label={`${dayDefinition.label} ${proteinType} protein`} value={selectedId || ""} disabled={disabled} onChange={(event) => onProtein(dayDefinition.key, proteinType, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-black disabled:bg-slate-200"><option value="">Select protein</option>{(dayDefinition.proteinOptions || []).filter(({ id }) => id === selectedId || id !== order.proteinSelections?.[dayDefinition.key]?.[proteinType === "animal" ? "vegetarian" : "animal"]).map((choice) => <option key={choice.id} value={choice.id}>{choice.name} · MRN {choice.mrn}</option>)}</select> : <span className="mt-1 block text-sm text-slate-950">{option?.name}</span>}<span className="block text-[11px] font-semibold text-slate-500">{option ? `MRN ${option.mrn} · ${item ? money(item.itemWasteCost) : "Cost unavailable"}` : "Choose a protein"}</span>{cafe === "Gemini" && option && (() => {
  const id = [dayDefinition.key, proteinType].join("|");
  const resolved = platePrices?.key === platePricingKey && Object.hasOwn(platePrices.prices, id);
  const plate = resolved && platePrices.prices[id];
  return <span className="block text-[11px] text-fuchsia-900" data-testid={"gemini-plate-cost-" + dayDefinition.key + "-" + proteinType}>{plate ? (plate.review.length ? "Known plate Item + Waste: " : "Plate Item + Waste: ") + money(plate.itemWasteCost) + (plate.review.length ? " · Needs Review" : "") : resolved ? "Plate cost unavailable" : "Calculating plate Item + Waste…"}</span>;
})()}<span className="mt-2 block rounded-md border border-fuchsia-100 bg-white px-2 py-1.5 text-[11px] font-semibold leading-4 text-slate-700"><strong className="text-slate-950">Comes with:</strong> {plateContents.join(", ") || (usesEverestSameDayDelivery(cafe, weekStart) ? "Protein with recipe sauce; order prescribed sides separately above" : "Protein only; order prescribed sides separately above")}</span><div className={`mt-2 grid gap-2 ${selectable ? "grid-cols-1" : "grid-cols-2"}`}>{(selectable ? ["lunch"] : ["lunch", "dinner"]).map((meal) => <label key={meal} className={`rounded-lg border p-2 ${meal === "lunch" ? "border-amber-200 bg-amber-50" : "border-sky-200 bg-sky-50"}`}><span className="block text-[10px] uppercase tracking-wide">{selectable ? "Quantity" : meal}</span><input aria-label={`${dayDefinition.label} ${meal} ${proteinType} plate quantity`} type="number" min="0" step="1" disabled={disabled || !item} value={order.quantities?.[dayDefinition.key]?.[meal]?.[proteinType] ?? 0} onChange={(event) => onQuantity(dayDefinition.key, meal, proteinType, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-center text-lg font-black disabled:bg-slate-200" /></label>)}</div></div>; })}</div>
    </section>; })}</div>
  </div>;
}

function RoxanneDawsonOrderingSection({ projection, order, weekStart, deliveries, disabled, onQuantity, onResolveLegacyFriday }) {
  const groups = [
    { key: "popUp", title: "Pop-Up", description: "Submitted Dawson Global and Carvery selections marked Roxanne Pop-Up." },
    { key: "composedSalad", title: "Composed Salad", description: "Submitted Dawson Salad LTO selections marked available for Roxanne." },
  ];
  const legacyFriday = roxannePopUpLegacyFridayQuantities(order);
  return <div className="border-b-4 border-emerald-500 bg-emerald-50/40 p-3 md:p-4" data-testid="roxanne-dawson-order">
    <div className="mb-4"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-800">Dawson → Roxanne · submitted rotation</p><h3 className="text-xl font-black">Roxanne Pop-Up and Composed Salad</h3><p className="mt-1 text-xs font-semibold text-slate-600">Dawson controls the item roster. Roxanne enters whole-item delivery quantities under the normal commissary cutoff. These items transfer from SEA27 Dawson. Daily composed salads appear on Dawson’s Prep Board.</p></div>
    {!projection ? <p className="rounded-xl border border-dashed border-emerald-300 bg-white p-5 text-center text-sm font-bold text-slate-600">Dawson has not submitted this service week yet. Items will appear here after submission.</p> : <div className="space-y-4">{legacyFriday.length > 0 && <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><p className="font-black">Standing Pop-Up Friday quantities need one schedule decision</p><p className="mt-1 font-semibold">Pop-Up now runs Tuesday–Thursday, using Monday delivery for Tuesday/Wednesday and Wednesday delivery for Thursday. The saved Friday quantities are still preserved and remain in prep and transfers until you choose what to do.</p><ul className="mt-2 list-disc pl-5 text-xs font-bold">{legacyFriday.map(({ item, quantity }) => <li key={item.id}>{item.name}: {quantity}</li>)}</ul><div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={disabled} onClick={() => onResolveLegacyFriday("move-to-monday")} className="rounded-lg bg-amber-900 px-3 py-2 text-xs font-black text-white disabled:bg-slate-400">Move saved Friday amounts to Monday delivery</button><button type="button" disabled={disabled} onClick={() => onResolveLegacyFriday("clear")} className="rounded-lg border border-amber-500 bg-white px-3 py-2 text-xs font-black disabled:text-slate-400">Clear saved Friday amounts</button></div></div>}{groups.map((group) => {
      const items = (projection.items || []).filter((item) => group.key === "composedSalad" ? item.source === "composedSalad" : item.source !== "composedSalad");
      return <section key={group.key} className="overflow-hidden rounded-xl border border-emerald-200 bg-white shadow-sm"><div className="border-b border-emerald-200 bg-emerald-50 px-3 py-2"><h4 className="font-black">{group.title}</h4><p className="text-xs font-semibold text-slate-600">{group.description}</p>{group.key === "popUp" && usesRoxanneSameDayDelivery("Roxanne Coffee", weekStart) ? <p className="mt-1 text-xs font-black text-emerald-800">Tuesday–Thursday same-day delivery from Dawson. Saved legacy delivery batches keep their dates.</p> : group.key === "popUp" && <p className="mt-1 text-xs font-black text-emerald-800">Tuesday–Thursday · Monday delivery serves Tuesday/Wednesday · Wednesday delivery serves Thursday</p>}</div>{items.length ? <div className="divide-y divide-slate-200">{items.map((item) => { const savedItem = order.items?.[item.id] || item; const itemDeliveries = (savedItem.sameDay ? roxanneSameDayDeliverySlots(weekStart) : deliveries).filter(({ key }) => roxanneDawsonDeliveryKeysForItem(savedItem).includes(key)); return <article key={item.id} className="p-3"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-black">{item.name}</p><p className="text-[11px] font-semibold text-slate-500">{item.menu || item.station} · MRN {item.mrn || "Needs review"} · {item.portion || "portion not recorded"}</p></div><p className={`text-sm font-black ${item.itemWasteCost > 0 ? "text-emerald-700" : "text-amber-700"}`}>{item.itemWasteCost > 0 ? `Item + Waste ${money(item.itemWasteCost)}` : "Cost unavailable"}</p></div><div className={`mt-2 grid gap-2 ${itemDeliveries.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"}`}>{itemDeliveries.map((delivery) => { const detail = savedItem.sameDay || item.source === "composedSalad" ? delivery.detail : isDatedDeliveryLabelWeek(weekStart) ? serviceDateLabel(weekStart, delivery.key === "monday" ? [1, 2] : [3]) : delivery.key === "monday" ? "Tuesday–Wednesday service" : "Thursday service"; return <label key={delivery.key} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black"><span className="block">{delivery.title}</span><span className="block min-h-7 text-[11px] font-semibold text-slate-500">{detail}</span><input aria-label={`${item.name} ${delivery.title} Roxanne quantity`} type="number" min="0" step="1" disabled={disabled || !(item.itemWasteCost > 0)} value={order.quantities?.[item.id]?.[delivery.key] ?? 0} onChange={(event) => onQuantity(item.id, delivery.key, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200" /></label>; })}</div></article>; })}</div> : <p className="p-4 text-sm font-bold text-slate-500">No submitted {group.title.toLowerCase()} items for this week.</p>}</section>;
    })}</div>}
  </div>;
}

function RoxanneSoupOrderingSection({ cafe, projection, order, weekStart, deliveries, disabled, onQuantity }) {
  const days = ["monday", "tuesday", "wednesday", "thursday", "friday"];
  return <div className="border-b-4 border-cyan-500 bg-cyan-50/40 p-3 md:p-4" data-testid="roxanne-soup-order">
    <div className="mb-3"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-cyan-800">Cricket → {cafe} · submitted soup rotation</p><h3 className="text-xl font-black">Soups</h3><p className="mt-1 text-xs font-semibold text-slate-600">Cricket’s submitted Soup format copies here automatically with dated service days. Order full or half 6-qt bains (190 fl oz); cost and production scale with the ordered fraction.</p></div>
    {!projection ? <p className="rounded-xl border border-dashed border-cyan-300 bg-white p-5 text-center text-sm font-bold text-slate-600">Cricket has not submitted soups for week {weekLabel(weekStart)} yet.</p> : <div className="grid gap-3 xl:grid-cols-2">{days.map((day, dayIndex) => { const items = Object.values(order.items || {}).filter((item) => item.serviceDay === day); if (!items.length) return null; const delivery = usesRoxanneSameDayDelivery(cafe, weekStart) ? roxanneSameDayDeliverySlots(weekStart).find(({ key }) => key === roxanneDayDeliveryKey(day)) : deliveries.find(({ key }) => key === items[0].delivery); return <section key={day} className="overflow-hidden rounded-xl border border-cyan-200 bg-white shadow-sm"><div className="border-b border-cyan-100 bg-cyan-50 px-3 py-2"><h4 className="font-black">{delivery?.title}</h4><p className="text-[11px] font-semibold text-slate-600">{items[0].serviceDateLabel || serviceDateLabel(weekStart, [dayIndex])}</p></div><div className="divide-y divide-slate-200">{items.map((item) => <label key={item.id} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-3 p-3"><span><span className="block font-black">Soup {item.slot}: {item.name}</span><span className="block text-[11px] font-semibold text-slate-500">MRN {item.mrn} · 6 qt bain / 190 fl oz · half-bains allowed · {item.itemWasteCost > 0 ? `Item + Waste ${money(item.itemWasteCost)}` : "Cost unavailable"}</span></span><input aria-label={`${item.serviceDayLabel} Soup ${item.slot} bain quantity`} type="number" min="0" step="0.5" disabled={disabled || !(item.itemWasteCost > 0)} value={order.quantities?.[item.id]?.[item.delivery] ?? 0} onChange={(event) => onQuantity(item.id, item.delivery, event.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-center text-lg font-black disabled:bg-slate-200" /></label>)}</div></section>; })}</div>}
  </div>;
}

function RoxanneFlatbreadOrderingSection({ cycle, order, deliveries, disabled, onQuantity }) {
  if (!cycle) return null;
  return <div className="border-b-4 border-rose-500 bg-rose-50/40 p-3 md:p-4" data-testid="roxanne-flatbread-order"><div className="mb-3"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-rose-800">Flatbreads · Cycle Week {cycle.week}</p><h3 className="text-xl font-black">Order weekly Flatbreads</h3><p className="mt-1 text-xs font-semibold text-slate-600">Enter whole finished-flatbread quantities. Cricket receives the counts on Prep and Pack Out and transfers the exact Item + Waste cost.</p></div><div className="grid gap-3 xl:grid-cols-2">{cycle.items.map((item) => <section key={item.id} className="overflow-hidden rounded-xl border border-rose-200 bg-white shadow-sm"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-100 bg-rose-50 px-3 py-2"><div><h4 className="font-black">{item.name}</h4><p className="text-[11px] font-semibold text-slate-500">MRN {item.mrn} · {item.portion}</p></div><p className="text-sm font-black text-emerald-700">Item + Waste {money(item.itemWasteCost)}</p></div><div className="grid gap-2 p-3 sm:grid-cols-3">{deliveries.map((delivery) => <label key={delivery.key} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black"><span className="block">{delivery.title}</span><span className="block min-h-7 text-[11px] font-semibold text-slate-500">{delivery.detail}</span><input aria-label={`${item.name} ${delivery.title} quantity`} type="number" min="0" step="1" disabled={disabled} value={order.quantities?.[item.id]?.[delivery.key] ?? 0} onChange={(event) => onQuantity(item.id, delivery.key, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200" /></label>)}</div></section>)}</div></div>;
}

function FreshFiveOrderingSection({ cafe, cycle, program, order, weekStart, deliveries, disabled, onQuantity, onServiceDayQuantity }) {
  const groups = [{ family: "sandwich", title: "Fresh Five Sandwiches · Cricket Deli" }, { family: "salad", title: "Fresh Five Salads · Cricket Salad Bar" }];
  const dailyCadence = usesDailyFreshFiveCadence(cafe, weekStart);
  return <div className="border-b-4 border-lime-500 bg-lime-50/40 p-3 md:p-4" data-testid="fresh-five-order"><div className="mb-3"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-lime-800">{cafe} Fresh Five · Cycle Week {cycle.week}</p><h3 className="text-xl font-black">Order finished Fresh Five items</h3><p className="mt-1 text-xs font-semibold text-slate-600">Sandwiches route to {program.prepHub} Deli. Salads route to {program.prepHub} Salad Bar. Every line uses the current shared Item + Waste metadata.</p>{dailyCadence && <p className="mt-1 text-xs font-black text-lime-900">{usesRoxanneSameDayDelivery(cafe, weekStart) ? "Order Monday through Friday for same-day delivery from Cricket." : <>Enter each service day separately. Monday service is delivered {deliveries.find(({ key }) => key === "friday")?.day || "Friday"}; other delivery days are unchanged.</>}</p>}</div><div className="space-y-4">{groups.map((group) => <section key={group.family} className="overflow-hidden rounded-xl border border-lime-200 bg-white"><h4 className="border-b border-lime-100 bg-lime-50 px-3 py-2 font-black">{group.title.replace("Cricket", program.prepHub)}</h4><div className="divide-y divide-slate-200">{cycle.items.filter((item) => item.family === group.family).map((item) => <article key={item.id} className="p-3"><div className="flex flex-wrap justify-between gap-2"><div><p className="font-black">{item.name}</p><p className="text-[11px] font-semibold text-slate-500">MRN {item.mrn} · {item.portion}</p></div><p className="text-sm font-black text-emerald-700">Item + Waste {money(item.itemWasteCost)}</p></div>{dailyCadence ? <div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{FRESH_FIVE_SERVICE_DAYS.map((day, dayIndex) => <label key={day.key} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black"><span className="block">{usesRoxanneSameDayDelivery(cafe, weekStart) ? roxanneSameDayDeliverySlots(weekStart)[dayIndex].title : serviceDateLabel(weekStart, [dayIndex])}</span><input aria-label={`${item.name} ${day.label} service quantity`} type="number" min="0" step="1" disabled={disabled} value={order.serviceDayQuantities?.[item.id]?.[day.key] ?? 0} onChange={(event) => onServiceDayQuantity(item.id, day.key, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200" /></label>)}</div> : <div className="mt-2 grid gap-2 sm:grid-cols-3">{deliveries.map((delivery) => <label key={delivery.key} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black"><span className="block">{delivery.title}</span>{delivery.usesDatedLabel && <span className="block min-h-7 text-[11px] font-semibold text-slate-500">{delivery.detail}</span>}<input aria-label={`${item.name} ${delivery.title} quantity`} type="number" min="0" step="1" disabled={disabled} value={order.quantities?.[item.id]?.[delivery.key] ?? 0} onChange={(event) => onQuantity(item.id, delivery.key, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200" /></label>)}</div>}</article>)}</div></section>)}</div></div>;
}

function ComposedSaladOrderingSection({ cafe, cycle, order, deliveries, disabled, onQuantity }) {
  return <div className="border-b-4 border-emerald-500 bg-emerald-50/40 p-3 md:p-4" data-testid="composed-salad-order"><div className="mb-3"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-800">{cafe} · Composed Salads · Cycle Week {cycle.week}</p><h3 className="text-xl font-black">Order finished composed salads</h3><p className="mt-1 text-xs font-semibold text-slate-600">Finished salads route to the Sonic Salad Bar for prep, packout, and the Sonic transfer.</p></div><div className="grid gap-3 xl:grid-cols-2">{cycle.items.map((item) => <section key={item.id} className="overflow-hidden rounded-xl border border-emerald-200 bg-white"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 bg-emerald-50 px-3 py-2"><div><h4 className="font-black">{item.name}</h4><p className="text-[11px] font-semibold text-slate-500">MRN {item.mrn} · {item.portion}</p></div><p className={`text-sm font-black ${item.itemWasteCost > 0 ? "text-emerald-700" : "text-amber-700"}`}>{item.itemWasteCost > 0 ? `Item + Waste ${money(item.itemWasteCost)}` : "Cost needs review"}</p></div><div className="grid gap-2 p-3 sm:grid-cols-3">{deliveries.map((delivery) => <label key={delivery.key} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-black"><span className="block">{delivery.title}</span><span className="block min-h-7 text-[11px] font-semibold text-slate-500">{delivery.detail}</span><input aria-label={`${item.name} ${delivery.title} quantity`} type="number" min="0" step="1" disabled={disabled || !(item.itemWasteCost > 0)} value={order.quantities?.[item.id]?.[delivery.key] ?? 0} onChange={(event) => onQuantity(item.id, delivery.key, event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-center text-base font-black disabled:bg-slate-200" /></label>)}</div></section>)}</div></div>;
}

function EverestComposedSaladSection({ cycle, order, weekStart, disabled, onQuantity }) {
  return <div className="border-b-4 border-teal-500 bg-teal-50/40 p-3 md:p-4" data-testid="everest-composed-salads"><div className="mb-3"><p className="text-[11px] font-black uppercase tracking-[0.16em] text-teal-800">Everest only · Cycle Week {cycle.week} · Blueshift</p><h3 className="text-xl font-black">Composed Salads</h3><p className="mt-1 text-xs font-semibold text-slate-600">Three finished salads are available daily: fruit cut plus two composed salads. Counts route only to Blueshift prep, packout, and transfer output.</p></div><div className="grid gap-3 xl:grid-cols-2">{cycle.days.map((day, dayIndex) => { const schedule = deliveryScheduleForServiceDay(weekStart, dayIndex); return <section key={day.key} className="overflow-hidden rounded-xl border border-teal-200 bg-white"><div className="border-b border-teal-100 bg-teal-50 px-3 py-2"><h4 className="font-black">Delivery {schedule.deliveryLabel}</h4><p className="text-[11px] font-semibold text-slate-600">{schedule.serviceLabel}</p></div><div className="divide-y divide-slate-200">{day.items.map((item) => { const id = `${day.key}|${item.id}`; return <label key={id} className="grid grid-cols-[minmax(0,1fr)_5rem] items-center gap-3 p-3"><span><span className="block font-black">{item.name}</span><span className="block text-[11px] font-semibold text-slate-500">MRN {item.mrn} · {item.portion} · Item + Waste {money(item.itemWasteCost)}</span></span><input aria-label={`${day.label} ${item.name} quantity`} type="number" min="0" step="1" disabled={disabled} value={order.quantities?.[id] ?? 0} onChange={(event) => onQuantity(id, event.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-center text-lg font-black disabled:bg-slate-200" /></label>; })}</div></section>; })}</div></div>;
}

export default function CommissaryOrderingTool({ onBackToPlatform, onOpenSmartsheetHealth }) {
  const [activeView, setActiveView] = useState("orders");
  const [prepHub, setPrepHub] = useState("Cricket");
  const [cafe, setCafe] = useState("");
  const [weekStart, setWeekStart] = useState(() => firstOpenWeek());
  const [orders, setOrders] = useState([]);
  const [prepProgressRecords, setPrepProgressRecords] = useState([]);
  const [metadata, setMetadata] = useState(() => ({ ...DEFAULT_COMMISSARY_METADATA, source: "fallback" }));
  const [quantities, setQuantities] = useState(() => emptyQuantities(firstOpenWeek()));
  const [grill, setGrill] = useState(() => emptyGrillOrder(firstOpenWeek()));
  const [deli, setDeli] = useState(() => emptyDeliOrder(firstOpenWeek()));
  const [global, setGlobal] = useState(() => emptyGlobalOrder(firstOpenWeek()));
  const [breakfast, setBreakfast] = useState(() => emptyBreakfastOrder());
  const [dailyGlobal, setDailyGlobal] = useState(() => emptyDailyGlobalOrder(firstOpenWeek()));
  const [freshFive, setFreshFive] = useState(() => emptyFreshFiveOrder());
  const [composedSalads, setComposedSalads] = useState(() => emptyComposedSaladOrder());
  const [everestComposedSalads, setEverestComposedSalads] = useState(() => emptyEverestComposedSaladOrder());
  const [roxanneDawson, setRoxanneDawson] = useState(() => emptyRoxanneDawsonOrder());
  const [roxanneSoup, setRoxanneSoup] = useState(() => emptyRoxanneSoupOrder());
  const [roxanneFlatbreads, setRoxanneFlatbreads] = useState(() => emptyRoxanneFlatbreadOrder(firstOpenWeek()));
  const [rotationRecords, setRotationRecords] = useState([]);
  const [roxanneAvailability, setRoxanneAvailability] = useState(null);
  const [prepReloadedAt, setPrepReloadedAt] = useState("");
  const [breakfastAddId, setBreakfastAddId] = useState("");
  const [grillCatalog, setGrillCatalog] = useState([]);
  const [deliCatalog, setDeliCatalog] = useState([]);
  const [globalCatalog, setGlobalCatalog] = useState([]);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingGlobalSkip, setSavingGlobalSkip] = useState(false);
  const [lastManualReceipt, setLastManualReceipt] = useState(null);
  const [saveStatus, setSaveStatus] = useState({ state: "ready", message: "No unsaved changes." });
  const [editRevision, setEditRevision] = useState(0);
  const [hydrationRevision, setHydrationRevision] = useState(0);
  const [prepSaving, setPrepSaving] = useState(false);
  const draftEditorIdRef = useRef(null);
  const manualSaveInFlightRef = useRef(false);
  const pendingOrderDraftsRef = useRef(new Map());
  const pendingPrepProgressRef = useRef(new Map());
  const prepAutosaveTimerRef = useRef(null);
  const pendingPrepAutosaveJobRef = useRef(null);
  const prepAutosaveQueueRef = useRef(Promise.resolve());
  const prepAutosaveRevisionRef = useRef(new Map());
  const prepAutosaveRetryTimersRef = useRef(new Map());
  const latestCommissaryRevisionRef = useRef("");
  const skipLocalSaveHydrationRef = useRef(null);
  const mountedRef = useRef(true);
  const activeEditorKeyRef = useRef("");

  const [now, setNow] = useState(() => new Date());
  const [finalizedWeek, setFinalizedWeek] = useState("");
  const localTime = pacificParts(now);
  const cutoffToday = cutoffDateForWeek(weekStart) === localTime.date;
  const finalizing = cutoffToday && localTime.hour === 17 && finalizedWeek !== weekStart;
  useEffect(() => {
    if (!finalizing) return undefined;
    let active = true;
    const check = async () => {
      try {
        const r = await fetch("/api/commissary/close-status?weekStart=" + encodeURIComponent(weekStart), { cache:"no-store" });
        const data = await r.json();
        if (!active || !r.ok || !data.finalized) return;
        const records=await loadCommissaryRecords();
        if(active) {
          setOrders(records.filter(record=>record["Record Type"]==="Commissary Order"));
          setFinalizedWeek(weekStart);
        }
      } catch {}
    };
    check();
    const interval=setInterval(check,4000);
    return () => { active=false; clearInterval(interval); };
  }, [finalizing, weekStart]);
  useEffect(() => {
    if (isWeekLocked(weekStart, now) && !finalizing) return undefined;
    const delay = Math.max(250, (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 25);
    const timer = setTimeout(() => setNow(new Date()), delay);
    return () => clearTimeout(timer);
  }, [now, weekStart, cutoffToday, finalizing, localTime.hour, localTime.minute]);
  useEffect(() => {
    mountedRef.current = true;
    const warnUnsaved = event => {
      if (!pendingOrderDraftsRef.current.size && !manualSaveInFlightRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload",warnUnsaved);
    return () => {
      window.removeEventListener("beforeunload",warnUnsaved);
      mountedRef.current = false;
      if (prepAutosaveTimerRef.current) clearTimeout(prepAutosaveTimerRef.current);
      prepAutosaveRetryTimersRef.current.forEach((timer) => clearTimeout(timer));
      prepAutosaveRetryTimersRef.current.clear();
      pendingPrepProgressRef.current.forEach((record) => saveCommissaryPrepProgress(record).catch(() => {}));
    };
  }, []);

  const weeks = useMemo(() => commissaryServiceWeeks(), []);
  const locked = isWeekLocked(weekStart, now);
  const prepBoardPilot = isTabbedPrepBoardForHub(weekStart, activeView === "prep" ? prepHub : cafe);
  const savedRecord = useMemo(() => orders.find((row) => recordKey(row.cafe, row.weekStart) === recordKey(cafe, weekStart)), [cafe, orders, weekStart]);
  const currentRecord = locked ? savedRecord : pendingOrderDraftsRef.current.get(recordKey(cafe, weekStart))?.record || savedRecord;
  activeEditorKeyRef.current = recordKey(cafe, weekStart);
  const weekRecords = useMemo(() => orders.filter((row) => row.weekStart === weekStart && metadata.receivingCafes.some(({ name }) => name === row.cafe)), [metadata.receivingCafes, orders, weekStart]);
  const prepProgressRecord = useMemo(() => prepProgressRecords.find((row) => row.weekStart === weekStart && row.hub === prepHub)
    || (prepHub === "Cricket" ? prepProgressRecords.find((row) => row.weekStart === weekStart && !row.hub) : null), [prepHub, prepProgressRecords, weekStart]);
  const prepCompleted = useMemo(() => normalizePrepCompleted(prepProgressRecord?.completed), [prepProgressRecord]);
  const roxanneRoster = useMemo(() => buildRoxanneDawsonProjection(rotationRecords, weekStart, { includeUnavailable: true }), [rotationRecords, weekStart]);
  const roxanneProjection = useMemo(() => {
    if (!roxanneRoster) return null;
    const excluded = new Set(roxanneAvailability?.["Record ID"] === roxanneDawsonAvailabilityId(weekStart)
      ? roxanneAvailability.excludedItemIds : roxanneRoster.excludedItemIds);
    return { ...roxanneRoster, items: roxanneRoster.items.filter(({ id }) => !excluded.has(id)) };
  }, [roxanneRoster, roxanneAvailability, weekStart]);
  const roxanneSoupProjection = useMemo(() => buildRoxanneCricketSoupProjection(rotationRecords, weekStart, cafe), [cafe, rotationRecords, weekStart]);
  const roxanneFlatbreadCycle = useMemo(() => roxanneFlatbreadCycleForWeek(weekStart), [weekStart]);
  const saladBarItems = useMemo(() => [...commissaryItemMapForCafeWeek(cafe, weekStart, currentRecord?.quantities).values()]
    .sort((left, right) => SALAD_BAR_CATEGORY_ORDER.indexOf(left.category) - SALAD_BAR_CATEGORY_ORDER.indexOf(right.category) || Number(Boolean(left.retired)) - Number(Boolean(right.retired)) || left.name.localeCompare(right.name)), [cafe, currentRecord, weekStart]);
  const currentValue = orderValue(quantities, grill, deli, global, cafe, breakfast, weekStart, dailyGlobal, roxanneDawson, roxanneSoup, roxanneFlatbreads, freshFive, composedSalads, everestComposedSalads);
  const currentHasOrder = Boolean(savedRecord && hasCommissaryOrder(savedRecord));
  const period = transferPeriod(weekStart);
  const grillCycle = grillCycleForWeek(weekStart);
  const grillAvailable = Boolean(grillCycle && isGrillEligibleCafe(cafe));
  const grillCoreAvailable = isGrillCoreAvailable(cafe, weekStart);
  const saladBarAvailable = isCafeStationEnabled(cafe, COMMISSARY_STATIONS.SALAD_BAR);
  const grillCatalogByMrn = useMemo(() => new Map(grillCatalog.map((item) => [String(item.mrn), item])), [grillCatalog]);
  const deliCycle = deliCycleForCafeWeek(weekStart, cafe);
  const deliAvailable = Boolean(deliCycle && isDeliEligibleCafe(cafe));
  const deliCatalogByMrn = useMemo(() => new Map(deliCatalog.map((item) => [String(item.mrn), item])), [deliCatalog]);
  const globalCycle = useMemo(() => globalCycleForWeek(weekStart, cafe, { savedGlobal: currentRecord?.global }), [weekStart, cafe, currentRecord]);
  const retiredBalti = globalCycle?.menus.some(menu => menu.retired && menu.menu === global.menu);
  const dailyGlobalCycle = dailyGlobalCycleForWeek(weekStart, cafe);
  const dailyGlobalAvailable = Boolean(dailyGlobalCycle && isDailyGlobalEligibleCafe(cafe, weekStart));
  const savedGlobalQuantity = Object.values(currentRecord?.global?.quantities || {}).some((values) => DELIVERY_KEYS.some((delivery) => Number(values?.[delivery] || 0) > 0));
  const globalAvailable = Boolean(globalCycle && isGlobalEligibleCafe(cafe, weekStart) && (!dailyGlobalAvailable || savedGlobalQuantity));
  const globalSkipRoute = globalWeekOptOutRoute(cafe, weekStart);
  const globalSkipped = savedRecord?.globalWeekOptOut === true;
  const globalSkipHasQuantity = hasGlobalWeekQuantities({ global, dailyGlobal }) || hasGlobalWeekQuantities(savedRecord);
  const globalOrderingDisabled = locked || globalSkipped || savingGlobalSkip;
  const globalCatalogByKey = useMemo(() => new Map(globalCatalog.map((item) => [`${item.menu}|${String(item.mrn)}|${item.portion}`, item])), [globalCatalog]);
  const globalCatalogByMenuMrn = useMemo(() => new Map(globalCatalog.map((item) => [`${item.menu}|${String(item.mrn)}`, item])), [globalCatalog]);
  const breakfastAvailable = isBreakfastEligibleCafe(cafe);
  const freshFiveCycle = freshFiveCycleForWeek(cafe, weekStart);
  const freshFiveProgram = freshFiveProgramForCafe(cafe, weekStart);
  const freshFiveAvailable = isFreshFiveEligibleCafe(cafe, weekStart);
  const composedSaladCycle = composedSaladCycleForWeek(cafe, weekStart);
  const composedSaladAvailable = isComposedSaladEligibleCafe(cafe, weekStart);
  const everestComposedSaladCycle = everestComposedSaladCycleForWeek(weekStart);
  const roxanneDawsonAvailable = hasRoxanneDawsonProjection(cafe, weekStart);
  const roxanneCricketAvailable = ["Roxanne Coffee", "Brazil Coffee"].includes(cafe) && weekStart >= (cafe === "Brazil Coffee" ? "2026-12-07" : ROXANNE_CRICKET_EFFECTIVE_WEEK);
  const hubSiteSelected = isCommissaryHub(cafe) || (cafe === "Dawson" && usesRoxanneSameDayDelivery("Roxanne Coffee", weekStart));
  const breakfastCatalogByKey = useMemo(() => new Map(globalCatalog.filter(({ menu }) => menu === BREAKFAST_ORDERING_PROGRAM.menu).map((item) => [`${String(item.mrn)}|${item.portion}`, item])), [globalCatalog]);
  const datedDeliveries = useMemo(() => deliveriesForWeek(metadata.deliveries, weekStart), [metadata.deliveries, weekStart]);
  const stationDeliveries = (station) => cafeStationDeliveriesForWeek(metadata.deliveries, weekStart, cafe, station);
  const prepDeliveries = useMemo(() => {
    if (isCommissaryTestWeek(weekStart)) return COMMISSARY_TEST_WEEK_DELIVERIES.map((delivery, dayIndex) => {
      const schedule = dailyGlobalDeliveryScheduleForServiceDay(weekStart, dayIndex, cafe);
      return { key: delivery.key, day: delivery.day, title: `Delivery ${schedule.deliveryLabel}`, detail: schedule.serviceLabel };
    });
    if (usesRoxanneSameDayDelivery("Roxanne Coffee", weekStart) && ["Cricket", "Dawson"].includes(prepHub)) {
      const daily = roxanneSameDayDeliverySlots(weekStart);
      if (prepHub === "Dawson") return daily;
      const standard = deliveriesForWeek(metadata.deliveries, weekStart, prepHub);
      return [...standard.filter(({ key }) => key === "friday"), ...daily.map((slot) => {
        const legacy = standard.find(({ key }) => key === slot.key);
        return legacy ? { ...slot, detail: slot.detail + " / " + legacy.detail } : slot;
      })];
    }
    if (prepHub === "Cricket") return deliveriesForWeek(metadata.deliveries, weekStart, prepHub);
    if (prepHub !== "Blueshift" || weekStart < "2026-11-30") return datedDeliveries;
    const wednesdayService = dailyGlobalDeliveryScheduleForServiceDay(weekStart, 2, "Gemini");
    const fridayService = deliveryScheduleForServiceDay(weekStart, 4);
    const deliveries = [...datedDeliveries, { key: "tuesday", day: "Tuesday", title: `Delivery ${wednesdayService.deliveryLabel}`, detail: wednesdayService.serviceLabel }, { key: "thursday", day: "Thursday", title: `Delivery ${fridayService.deliveryLabel}`, detail: fridayService.serviceLabel }];
    if (!usesEverestSameDayDelivery("Everest", weekStart)) return deliveries;
    const friday = dailyGlobalDeliveryScheduleForServiceDay(weekStart, 4, "Everest");
    return [...deliveries.map((slot) => slot.key === "friday" ? slot : {
      ...slot, detail: slot.detail + " / Everest same-day service",
    }).sort((a, b) => ["friday", "monday", "tuesday", "wednesday", "thursday"].indexOf(a.key)
      - ["friday", "monday", "tuesday", "wednesday", "thursday"].indexOf(b.key)),
    { ...EVEREST_FRIDAY_SERVICE_DELIVERY, title: "Delivery " + friday.deliveryLabel }];
  }, [cafe, datedDeliveries, metadata.deliveries, prepHub, weekStart]);

  useEffect(() => {
    let mounted = true;
    const liveGrillCatalog = refreshTransferCatalogCosts().catch((catalogError) => ({ items: [], catalogError }));
    Promise.all([loadCommissaryRecords(), loadCommissaryOperationalMetadata(), liveGrillCatalog]).then(([records, operationalMetadata, liveCatalog]) => {
      if (mounted) {
        setOrders(records.filter((record) => record["Record Type"] === "Commissary Order"));
        setPrepProgressRecords(mergePendingPrepProgress(records.filter((record) => record["Record Type"] === "Commissary Prep Progress"), pendingPrepProgressRef.current));
        const legacyMetadata = resolveCommissaryMetadata(records);
        const shared = operationalMetadata.commissaryOrdering;
        setMetadata({
          metadataVersion: operationalMetadata.metadataVersion,
          receivingCafes: shared.receivingCafes || legacyMetadata.receivingCafes,
          deliveries: shared.deliveries || legacyMetadata.deliveries,
          grillInterface: shared.grillInterface,
          source: operationalMetadata.source,
        });
        setGrillCatalog(liveCatalog.items.filter((item) => item.menu === "AMZ: Grill Core"));
        setDeliCatalog(liveCatalog.items.filter((item) => item.menu === "AMZ: Deli Core"));
        setGlobalCatalog(liveCatalog.items);
        if (liveCatalog.catalogError) setError(`Live Grill, Deli, Global and Breakfast costs are unavailable: ${liveCatalog.catalogError.message}`);
      }
    }).catch((loadError) => {
      if (mounted) setError(loadError.message);
    }).finally(() => {
      if (mounted) setLoading(false);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadRecordsFromBackbone({ tool: "rotation", weekStart, fallbackOnEmpty: false }).then((rotationPayload) => {
      if (!cancelled) {
        setRotationRecords(rotationPayload.records || []);
        setRoxanneAvailability(null);
      }
    }).catch((rotationError) => {
      if (!cancelled) setError(`Neighborhood Rotation projections need attention: ${rotationError.message}`);
    });
    return () => { cancelled = true; };
  }, [weekStart]);

  useEffect(() => {
    if (cafe !== "Roxanne Coffee" || locked) return;
    let cancelled = false;
    const id = roxanneDawsonAvailabilityId(weekStart);
    const refreshAvailability = async () => {
      try {
        const payload = await loadRecordsFromBackbone({ tool: "rotation", weekStart, fallbackOnEmpty: false });
        const availability = payload.records?.find((record) => record["Record ID"] === id) || null;
        if (!cancelled && payload.source !== "smartsheet-fallback") setRoxanneAvailability(availability);
      } catch {
        // Keep the most recently confirmed roster if a background read fails.
      }
    };
    const timer = window.setInterval(refreshAvailability, 20000);
    window.addEventListener("focus", refreshAvailability);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshAvailability);
    };
  }, [weekStart, cafe, locked]);

  useEffect(() => {
    const hydrationSkip = skipLocalSaveHydrationRef.current;
    if (hydrationSkip?.key === recordKey(cafe, weekStart) && hydrationSkip.updatedAt === currentRecord?.updatedAt) {
      skipLocalSaveHydrationRef.current = null;
      return;
    }
    setQuantities(saladBarAvailable ? normalizeQuantities(currentRecord?.quantities || {}, {
      orderUnitVersion: currentRecord ? currentRecord.orderUnitVersion ?? 1 : undefined,
      weekStart,
      cafe,
    }) : emptyQuantities(weekStart, cafe));
    const normalizedGrill = normalizeGrillOrder(currentRecord?.grill || {}, weekStart, cafe);
    normalizedGrill.core.items = Object.fromEntries(GRILL_LTO_PROGRAM.coreItems.flatMap(({ mrn }) => {
      const live = grillCatalogByMrn.get(mrn);
      const saved = normalizedGrill.core.items[mrn];
      const source = live || saved;
      return source ? [[mrn, { mrn, item: source.item, portion: source.portion, itemWasteCost: Number(source.itemWasteCost) }]] : [];
    }));
    setGrill(normalizedGrill);
    const normalizedDeli = normalizeDeliOrder(currentRecord?.deli || {}, weekStart, cafe);
    normalizedDeli.items = Object.fromEntries(Object.keys(normalizedDeli.quantities).flatMap((mrn) => {
      const live = deliCatalogByMrn.get(mrn);
      const saved = normalizedDeli.items[mrn];
      const source = live || saved;
      return source ? [[mrn, { mrn, item: source.item, portion: source.portion, itemWasteCost: Number(source.itemWasteCost) }]] : [];
    }));
    setDeli(normalizedDeli);
    const normalizedGlobal = normalizeGlobalOrder(currentRecord?.global || {}, weekStart, cafe);
    if (globalCycle) {
      normalizedGlobal.items = Object.fromEntries(globalCycle.menus.flatMap(({ items }) => items).flatMap((option) => {
        const live = globalCatalogByKey.get(`${option.menu}|${option.mrn}|${option.portion}`);
        const saved = normalizedGlobal.items[option.id];
        const source = live || saved;
        return source ? [[option.id, { id: option.id, menu: option.menu, mrn: option.mrn, item: source.item || option.name, portion: option.portion, category: option.category, itemWasteCost: Number(source.itemWasteCost) }]] : [];
      }));
    }
    setGlobal(normalizedGlobal);
    const normalizedBreakfast = normalizeBreakfastOrder(currentRecord?.breakfast || {}, cafe);
    normalizedBreakfast.items = Object.fromEntries(normalizedBreakfast.selections.flatMap((id) => {
      const option = BREAKFAST_ORDERING_PROGRAM.items.find((row) => row.id === id);
      const live = option ? breakfastCatalogByKey.get(`${option.mrn}|${option.portion}`) : null;
      const saved = normalizedBreakfast.items[id];
      const source = live || saved;
      return option && source ? [[id, { id, menu: BREAKFAST_ORDERING_PROGRAM.menu, mrn: option.mrn, item: source.item || option.name, portion: option.portion, itemWasteCost: Number(source.itemWasteCost) }]] : [];
    }));
    setBreakfast(normalizedBreakfast);
    const normalizedDailyGlobal = normalizeDailyGlobalOrder(currentRecord?.dailyGlobal || {}, weekStart, cafe);
    if (dailyGlobalCycle) {
      normalizedDailyGlobal.items = Object.fromEntries(dailyGlobalCycle.days.flatMap((dayDefinition) => ["animal", "vegetarian"].flatMap((proteinType) => {
        const selectedId = normalizedDailyGlobal.proteinSelections?.[dayDefinition.key]?.[proteinType];
        const option = isSelectableDailyGlobalCafe(cafe, weekStart)
          ? (dayDefinition.proteinOptions || []).find(({ id }) => id === selectedId)
          : dayDefinition[proteinType];
        if (!option) return [];
        const key = `${dayDefinition.key}|${proteinType}`;
        const live = globalCatalogByMenuMrn.get(`${dayDefinition.menu}|${option.mrn}`);
        const saved = normalizedDailyGlobal.items[key];
        // Gemini display and both download entry points use the same saved entree price.
        const source = cafe === "Gemini" && Number(saved?.itemWasteCost) > 0 ? saved : live || saved;
        return source ? [[key, { id: key, menu: dayDefinition.menu, mrn: option.mrn, item: source.item || option.name, portion: option.portion, proteinType, itemWasteCost: Number(source.itemWasteCost) }]] : [];
      })));
      normalizedDailyGlobal.componentItems = Object.fromEntries(dailyGlobalCycle.days.flatMap((dayDefinition) => (dayDefinition.componentOptions || []).flatMap((option) => {
        const key = `${dayDefinition.key}|${option.id}`;
        const live = globalCatalogByKey.get(`${option.sourceMenu || dayDefinition.menu}|${option.mrn}|${option.portion}`)
          || globalCatalogByMenuMrn.get(`${option.sourceMenu || dayDefinition.menu}|${option.mrn}`);
        const saved = normalizedDailyGlobal.componentItems?.[key];
        const source = option.itemWasteCost > 0 ? option : live || saved;
        return source ? [[key, { id: option.id, menu: dayDefinition.menu, mrn: option.mrn, item: source.item || option.name, portion: option.portion, category: option.category, itemWasteCost: Number(source.itemWasteCost) }]] : [];
      })));
      if (isTwoDayGlobalBuilderCafe(cafe, weekStart)) {
        dailyGlobalBuilderBlocksForWeek(weekStart, cafe).forEach((block) => {
          const build = normalizedDailyGlobal.builds?.[block.key];
          if (!build) return;
          const dayDefinition = block.days[0];
          const options = [...(dayDefinition.proteinOptions || []).map((option) => ({ ...option, buildCategory: "entrees" })), ...(dayDefinition.componentOptions || []).map((option) => ({ ...option, buildCategory: option.type === "side" ? "sides" : "sauces" }))];
          build.items = Object.fromEntries(Object.values(build.selections || {}).flat().filter(Boolean).flatMap((id) => {
            const option = options.find((row) => row.id === id);
            if (!option) return [];
            const live = globalCatalogByKey.get(`${option.sourceMenu || block.menu}|${option.mrn}|${option.portion}`) || globalCatalogByMenuMrn.get(`${option.sourceMenu || block.menu}|${option.mrn}`);
            const saved = build.items?.[id];
            const source = option.itemWasteCost > 0 ? option : live || saved;
            return source ? [[id, { id, menu: block.menu, mrn: option.mrn, item: source.item || option.name, portion: option.portion, category: option.buildCategory, itemWasteCost: Number(source.itemWasteCost) }]] : [];
          }));
        });
      }
    }
    setDailyGlobal(normalizedDailyGlobal);
    setFreshFive(normalizeFreshFiveOrder(currentRecord?.freshFive, cafe, weekStart));
    setComposedSalads(normalizeComposedSaladOrder(currentRecord?.composedSalads, cafe, weekStart));
    setEverestComposedSalads(normalizeEverestComposedSaladOrder(currentRecord?.everestComposedSalads, weekStart, cafe));
    setRoxanneDawson(normalizeRoxanneDawsonOrder(currentRecord?.roxanneDawson, roxanneDawsonAvailable ? roxanneRoster : null, weekStart));
    setRoxanneSoup(normalizeRoxanneSoupOrder(currentRecord?.roxanneSoup, roxanneCricketAvailable ? roxanneSoupProjection : null));
    setRoxanneFlatbreads(normalizeRoxanneFlatbreadOrder(currentRecord?.roxanneFlatbreads, weekStart));
    setBreakfastAddId("");
  }, [breakfastCatalogByKey, cafe, currentRecord, dailyGlobalCycle, deliCatalogByMrn, globalCatalogByKey, globalCatalogByMenuMrn, globalCycle, grillCatalogByMrn, hydrationRevision, roxanneCricketAvailable, roxanneDawsonAvailable, roxanneRoster, roxanneSoupProjection, saladBarAvailable, weekStart]);

  useEffect(() => {
    if (activeView === "prep" && !hubSiteSelected) setActiveView("orders");
  }, [activeView, hubSiteSelected]);

  const markOrderEdited = () => {
    setSaveStatus({ state: "pending", message: "Changes pending…" });
    setEditRevision((revision) => revision + 1);
  };

  const updateQuantity = (itemId, delivery, value) => {
    const item = saladBarItems.find((row) => row.id === itemId);
    const normalized = value === "" ? "" : Math.max(0, item?.quantityIncrement === 1 ? Math.floor(Number(value)) : Number(value));
    setQuantities((current) => ({
      ...current,
      [itemId]: { ...current[itemId], [delivery]: normalized },
    }));
    markOrderEdited();
  };

  const selectGrillItem = (setKey, mrn) => {
    const item = grillCatalogByMrn.get(mrn);
    setGrill((current) => ({
      ...current,
      selections: { ...current.selections, [setKey]: mrn },
      items: { ...current.items, [setKey]: item ? { mrn, item: item.item, portion: item.portion, itemWasteCost: item.itemWasteCost } : null },
    }));
    markOrderEdited();
  };

  const updateGrillQuantity = (setKey, delivery, value) => {
    setGrill((current) => ({
      ...current,
      quantities: { ...current.quantities, [setKey]: { ...current.quantities[setKey], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } },
    }));
    markOrderEdited();
  };

  const updateGrillCoreQuantity = (mrn, delivery, value) => {
    setGrill((current) => ({
      ...current,
      core: { ...current.core, quantities: { ...current.core.quantities, [mrn]: { ...current.core.quantities[mrn], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } } },
    }));
    markOrderEdited();
  };

  const updateDeliQuantity = (mrn, delivery, value) => {
    if (isEastsideDeliRetired(mrn, cafe, weekStart) && Number(value || 0) > Number(currentRecord?.deli?.quantities?.[mrn]?.[delivery] || 0)) return;
    setDeli((current) => ({
      ...current,
      quantities: { ...current.quantities, [mrn]: { ...current.quantities[mrn], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } },
    }));
    markOrderEdited();
  };

  const updateGlobalQuantity = (id, delivery, value) => {
    if (retiredBalti && Number(value || 0) > Number(currentRecord?.global?.quantities?.[id]?.[delivery] || 0)) return;
    setGlobal((current) => ({
      ...current,
      quantities: { ...current.quantities, [id]: { ...current.quantities[id], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } },
    }));
    markOrderEdited();
  };

  const selectGlobalMenu = (menu) => {
    if (retiredBalti || globalCycle?.menus.some(option => option.menu === menu && option.retired)) return;
    setGlobal((current) => ({
      ...emptyGlobalOrder(weekStart, cafe),
      items: current.items,
      menu,
    }));
    markOrderEdited();
  };

  const selectGlobalItem = (group, index, id) => {
    setGlobal((current) => {
      const previousId = current.selections[group][index];
      const nextSelections = {
        entrees: current.selections.entrees.map((value) => id && value === id ? "" : value),
        sides: current.selections.sides.map((value) => id && value === id ? "" : value),
        sauces: current.selections.sauces.map((value) => id && value === id ? "" : value),
      };
      nextSelections[group][index] = id;
      const stillSelected = new Set([...nextSelections.entrees, ...nextSelections.sides, ...nextSelections.sauces].filter(Boolean));
      const nextQuantities = { ...current.quantities };
      if (previousId && !stillSelected.has(previousId)) nextQuantities[previousId] = { friday: 0, monday: 0, wednesday: 0 };
      return { ...current, selections: nextSelections, quantities: nextQuantities, legacyReviewRequired: false };
    });
    markOrderEdited();
  };

  const addBreakfastItem = (id) => {
    if (!id) return;
    const option = BREAKFAST_ORDERING_PROGRAM.items.find((row) => row.id === id);
    const live = option ? breakfastCatalogByKey.get(`${option.mrn}|${option.portion}`) : null;
    setBreakfast((current) => ({
      ...current,
      selections: [...new Set([...current.selections, id])],
      items: live ? { ...current.items, [id]: { id, menu: BREAKFAST_ORDERING_PROGRAM.menu, mrn: option.mrn, item: live.item || option.name, portion: option.portion, itemWasteCost: Number(live.itemWasteCost) } } : current.items,
    }));
    setBreakfastAddId("");
    markOrderEdited();
  };

  const removeBreakfastItem = (id) => {
    setBreakfast((current) => ({
      ...current,
      selections: current.selections.filter((selected) => selected !== id),
      quantities: { ...current.quantities, [id]: Object.fromEntries(metadata.deliveries.map(({ key }) => [key, 0])) },
      items: Object.fromEntries(Object.entries(current.items).filter(([itemId]) => itemId !== id)),
    }));
    markOrderEdited();
  };

  const updateBreakfastQuantity = (id, delivery, value) => {
    setBreakfast((current) => ({
      ...current,
      quantities: { ...current.quantities, [id]: { ...current.quantities[id], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } },
    }));
    markOrderEdited();
  };

  const updateDailyGlobalQuantity = (dayKey, meal, proteinType, value) => {
    setDailyGlobal((current) => ({ ...current, quantities: { ...current.quantities, [dayKey]: { ...current.quantities[dayKey], [meal]: { ...current.quantities[dayKey]?.[meal], [proteinType]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } } } }));
    markOrderEdited();
  };

  const updateDailyGlobalComponent = (dayKey, componentId, checked) => {
    const pairKey = dailyGlobalCycle?.days.find(({ key }) => key === dayKey)?.pairKey;
    const dayKeys = dailyGlobalCycle?.days.filter((day) => pairKey && day.pairKey === pairKey).map(({ key }) => key) || [dayKey];
    setDailyGlobal((current) => {
      const componentSelections = { ...current.componentSelections };
      dayKeys.forEach((key) => { const selected = new Set(componentSelections[key] || []); if (checked) selected.add(componentId); else selected.delete(componentId); componentSelections[key] = [...selected]; });
      return { ...current, componentSelections };
    });
    markOrderEdited();
  };

  const updateDailyGlobalComponentQuantity = (dayKey, componentId, value) => {
    const quantity = value === "" ? "" : Math.max(0, Math.floor(Number(value)));
    setDailyGlobal((current) => {
      const selected = new Set(current.componentSelections?.[dayKey] || []);
      if (Number(quantity) > 0) selected.add(componentId); else selected.delete(componentId);
      return {
        ...current,
        componentSelections: { ...current.componentSelections, [dayKey]: [...selected] },
        componentQuantities: {
          ...current.componentQuantities,
          [dayKey]: { ...current.componentQuantities?.[dayKey], [componentId]: quantity },
        },
      };
    });
    markOrderEdited();
  };

  const updateDailyGlobalProtein = (dayKey, proteinType, selectedId) => {
    const pairKey = dailyGlobalCycle?.days.find(({ key }) => key === dayKey)?.pairKey;
    const dayKeys = dailyGlobalCycle?.days.filter((day) => pairKey && day.pairKey === pairKey).map(({ key }) => key) || [dayKey];
    setDailyGlobal((current) => {
      const proteinSelections = { ...current.proteinSelections };
      const quantities = { ...current.quantities };
      const items = { ...current.items };
      dayKeys.forEach((key) => {
        const dayDefinition = dailyGlobalCycle?.days.find((day) => day.key === key);
        const option = (dayDefinition?.proteinOptions || []).find(({ id }) => id === selectedId);
        const live = option ? globalCatalogByMenuMrn.get(`${dayDefinition.menu}|${option.mrn}`) : null;
        proteinSelections[key] = { ...proteinSelections[key], [proteinType]: selectedId };
        quantities[key] = { ...quantities[key], lunch: { ...quantities[key]?.lunch, [proteinType]: 0 }, dinner: { ...quantities[key]?.dinner, [proteinType]: 0 } };
        const itemKey = `${key}|${proteinType}`;
        if (option && live) items[itemKey] = { id: itemKey, menu: dayDefinition.menu, mrn: option.mrn, item: live.item || option.name, portion: option.portion, proteinType, itemWasteCost: Number(live.itemWasteCost) };
        else delete items[itemKey];
      });
      return { ...current, proteinSelections, quantities, items };
    });
    markOrderEdited();
  };

  const updateDailyGlobalBuildSelection = (blockKey, category, slotIndex, selectedId) => {
    const block = dailyGlobalBuilderBlocksForWeek(weekStart, cafe).find(({ key }) => key === blockKey);
    setDailyGlobal((current) => {
      const currentBuild = current.builds?.[blockKey];
      if (!currentBuild || !block) return current;
      const selections = { ...currentBuild.selections, [category]: [...(currentBuild.selections?.[category] || [])] };
      const previousId = selections[category][slotIndex];
      selections[category][slotIndex] = selectedId;
      const selectedIds = new Set(Object.values(selections).flat().filter(Boolean));
      const quantities = { ...currentBuild.quantities };
      const items = { ...currentBuild.items };
      if (previousId && !selectedIds.has(previousId)) { delete quantities[previousId]; delete items[previousId]; }
      if (selectedId) {
        const dayDefinition = block.days[0];
        const option = [...(dayDefinition.proteinOptions || []), ...(dayDefinition.componentOptions || [])].find(({ id }) => id === selectedId);
        const live = option ? globalCatalogByKey.get(`${option.sourceMenu || block.menu}|${option.mrn}|${option.portion}`) || globalCatalogByMenuMrn.get(`${option.sourceMenu || block.menu}|${option.mrn}`) : null;
        quantities[selectedId] = quantities[selectedId] || Object.fromEntries(block.days.map(({ key }) => [key, 0]));
        if (option && (live || option.itemWasteCost > 0)) { const source = option.itemWasteCost > 0 ? option : live; items[selectedId] = { id: selectedId, menu: block.menu, mrn: option.mrn, item: source.item || option.name, portion: option.portion, category, itemWasteCost: Number(source.itemWasteCost) }; }
      }
      return { ...current, builds: { ...current.builds, [blockKey]: { ...currentBuild, selections, quantities, items } } };
    });
    markOrderEdited();
  };

  const updateDailyGlobalBuildQuantity = (blockKey, itemId, dayKey, value) => {
    setDailyGlobal((current) => ({ ...current, builds: { ...current.builds, [blockKey]: { ...current.builds?.[blockKey], quantities: { ...current.builds?.[blockKey]?.quantities, [itemId]: { ...current.builds?.[blockKey]?.quantities?.[itemId], [dayKey]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } } } } }));
    markOrderEdited();
  };

  const updateRoxanneDawsonQuantity = (itemId, delivery, value) => {
    setRoxanneDawson((current) => ({
      ...current,
      quantities: { ...current.quantities, [itemId]: { ...current.quantities[itemId], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } },
    }));
    markOrderEdited();
  };

  const resolveRoxanneLegacyFriday = (strategy) => {
    setRoxanneDawson((current) => resolveRoxannePopUpLegacyFriday(current, strategy));
    markOrderEdited();
  };

  const updateRoxanneSoupQuantity = (itemId, delivery, value) => {
    setRoxanneSoup((current) => ({ ...current, quantities: { ...current.quantities, [itemId]: { ...current.quantities[itemId], [delivery]: value === "" ? "" : Math.max(0, Math.round(Number(value) * 2) / 2) } } }));
    markOrderEdited();
  };

  const updateRoxanneFlatbreadQuantity = (itemId, delivery, value) => {
    setRoxanneFlatbreads((current) => ({ ...current, quantities: { ...current.quantities, [itemId]: { ...current.quantities[itemId], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } } }));
    markOrderEdited();
  };

  const updateFreshFiveQuantity = (itemId, delivery, value) => {
    setFreshFive((current) => ({ ...current, quantities: { ...current.quantities, [itemId]: { ...current.quantities[itemId], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } } }));
    markOrderEdited();
  };

  const updateFreshFiveServiceDayQuantity = (itemId, serviceDay, value) => {
    setFreshFive((current) => ({ ...current, serviceDayQuantities: { ...current.serviceDayQuantities, [itemId]: { ...current.serviceDayQuantities?.[itemId], [serviceDay]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } } }));
    markOrderEdited();
  };

  const updateComposedSaladQuantity = (itemId, delivery, value) => {
    setComposedSalads((current) => ({ ...current, quantities: { ...current.quantities, [itemId]: { ...current.quantities[itemId], [delivery]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } } }));
    markOrderEdited();
  };

  const updateEverestComposedSaladQuantity = (itemId, value) => {
    setEverestComposedSalads((current) => ({ ...current, quantities: { ...current.quantities, [itemId]: value === "" ? "" : Math.max(0, Math.floor(Number(value))) } }));
    markOrderEdited();
  };

  const observeDraft = (job, clear = false) => {
    // This reports drafts separately; it never commits an order.
    if (!Number.isSafeInteger(job.revision) || !globalThis.crypto?.randomUUID) return;
    try {
      draftEditorIdRef.current ||= globalThis.crypto.randomUUID();
      const changes = clear ? [] : changedDraftQuantities(job.baseline, job.record);
      saveCommissaryDraftObservation({
        cafe: job.cafe, weekStart: job.weekStart, editorId: draftEditorIdRef.current,
        sequence: job.revision * 2 + (clear ? 1 : 0), changes,
      }).catch(() => {});
    } catch { /* Reporting must never interfere with saving. */ }
  };

  useEffect(() => {
    if (!editRevision || loading || !cafe || locked) return;
    const key=recordKey(cafe,weekStart);
    const previous=pendingOrderDraftsRef.current.get(key);
    const job={key,cafe,weekStart,revision:editRevision,baseline:previous ? previous.baseline : savedRecord,
      record:buildOrderRecord({ cafe, weekStart, quantities, grill, deli, global, breakfast, dailyGlobal, freshFive, composedSalads, everestComposedSalads, roxanneDawson, roxanneSoup, roxanneFlatbreads })};
    pendingOrderDraftsRef.current.set(key,job);
    observeDraft(job);
  },[editRevision]);

  const saveCurrentOrder=async()=>{
    if(!cafe||loading||isWeekLocked(weekStart)||global.legacyReviewRequired||manualSaveInFlightRef.current)return;
    const key=recordKey(cafe,weekStart);
    const job=pendingOrderDraftsRef.current.get(key)||{key,cafe,weekStart,baseline:savedRecord,
      record:savedRecord||buildOrderRecord({cafe,weekStart,quantities,grill,deli,global,breakfast,dailyGlobal,freshFive,composedSalads,everestComposedSalads,roxanneDawson,roxanneSoup,roxanneFlatbreads})};
    let record=job.record;
    const reductions=job.baseline?standingOrderReductions(job.baseline,record):[];
    if(reductions.length){
      if(!window.confirm(`Save this reduction or removal of ${reductions.length} standing-order quantities for ${cafe}, week ${weekLabel(weekStart)}?`)){
        observeDraft(job,true);
        if(pendingOrderDraftsRef.current.get(key)===job)pendingOrderDraftsRef.current.delete(key);
        setHydrationRevision(revision=>revision+1);
        setSaveStatus({state:"ready",message:"Standing orders kept unchanged."});
        return;
      }
      record={...record,standingOrderChangeApproval:{baselineUpdatedAt:job.baseline.updatedAt,reductionCount:reductions.length,confirmedAt:new Date().toISOString()}};
    }
    manualSaveInFlightRef.current=true;
    setSaving(true);
    setError("");
    setSaveStatus({state:"saving",message:"Saving order..."});
    try{
      const saved=await saveCommissaryOrder(record,job.baseline);
      observeDraft(job,true);
      if(!mountedRef.current)return;
      const pending=pendingOrderDraftsRef.current.get(key);
      if(pending===job)pendingOrderDraftsRef.current.delete(key);
      else if(pending){pending.baseline=saved;observeDraft(pending);}
      setOrders(current=>[...current.filter(row=>recordKey(row.cafe,row.weekStart)!==key),saved]);
      setLastManualReceipt(saved);
      if(activeEditorKeyRef.current===key){
        setSaveStatus(pending&&pending!==job?{state:"pending",message:"New unsaved changes. Click Save Order again."}
          :{state:"saved",message:"Order saved. PDF receipt ready."});
      }
      try{downloadOrderReceipt(saved);}catch{
        if(activeEditorKeyRef.current===key)setNotice("Order saved. Use Download receipt to try the PDF again.");
      }
    }catch(saveError){
      if(mountedRef.current&&activeEditorKeyRef.current===key){
        setError(saveError.message);
        setSaveStatus({state:"error",message:"Save not confirmed. Use Save Order to retry."});
      }
    }finally{
      manualSaveInFlightRef.current=false;
      if(mountedRef.current)setSaving(false);
    }
  };

  const runExport = async (work) => {
    setError("");
    try {
      await work();
    } catch (exportError) {
      setError(exportError.message);
    }
  };

  const toggleGlobalSkip = async () => {
    if (!globalSkipRoute || savingGlobalSkip || loading || (!globalSkipped && globalSkipHasQuantity)) return;
    const key = recordKey(cafe, weekStart);
    setSavingGlobalSkip(true);
    setError("");
    setNotice("");
    try {
      const record = await saveCommissaryGlobalWeekOptOut(cafe, weekStart, !globalSkipped);
      if (record && mountedRef.current) {
        setOrders((current) => [...current.filter((row) => recordKey(row.cafe, row.weekStart) !== key), record]);
      }
      if (mountedRef.current && activeEditorKeyRef.current === key) setNotice(globalSkipped ? "Global Intentional Skip removed." : `Week Opt Out saved for ${globalSkipRoute.hub} Pack Out.`);
    } catch (saveError) {
      if (mountedRef.current && activeEditorKeyRef.current === key) setError(saveError.message);
    } finally {
      if (mountedRef.current) setSavingGlobalSkip(false);
    }
  };

  const generateCurrentTransfer = () => {
    if (!cafe) return setError("Select your cafe before generating a transfer.");
    if (finalizing) return setError("Wait for cutoff finalization before generating a transfer.");
    if (!savedRecord) return setError("Use Save Order before generating a transfer.");
    const record = savedRecord;
    return runExport(() => exportCommissaryTransfer(record, metadata));
  };

  const generateCurrentBom = () => {
    if (!hubSiteSelected) return setError("Prep Lists are available only at Cricket, Sonic, and Blueshift commissary hubs.");
    if (finalizing) return setError("Wait for cutoff finalization before generating a prep list.");
    const current = savedRecord;
    const records = [
      ...weekRecords.filter((record) => record.cafe !== cafe),
      current,
    ].filter(record=>record&&hasCommissaryOrder(record));
    return runExport(() => exportCommissaryBom(records, weekStart, metadata, { hub: cafe }));
  };

  const generatePackoutPacket = () => runExport(async () => {
    if (!cafe) throw new Error("Select your cafe or commissary hub before generating the Packout Packet.");
    if (!weekRecords.length) throw new Error("Save at least one cafe order before generating the Packout Packet.");
    const packet = buildPackoutPacket(weekRecords, weekStart, metadata, { selectedCafe: cafe });
    const bytes = buildPackoutPdfBytes(packet);
    const record = buildPackoutPacketRecord({ weekStart, records: weekRecords, packet, metadataVersion: metadata.metadataVersion });
    await saveCommissaryPackoutPacket({ ...record, packet });
    downloadPackoutPdf(bytes, weekStart);
    setNotice(`${cafe} Packout Packet for week ${weekLabel(weekStart)} was saved and downloaded.`);
  });

  const generateReceivingPackout = () => runExport(() => {
    if (!savedRecord) {
      setNotice(`No saved order is available for ${cafe} this week.`);
      return;
    }
    const packet = buildReceivingPackoutPacket(savedRecord, weekStart, cafe, metadata);
    if (!packet.pages.length) {
      setNotice(`No deliveries are on the saved order for ${cafe} this week.`);
      return;
    }
    downloadPackoutPdf(buildPackoutPdfBytes(packet), weekStart, cafe);
    setNotice(`Downloaded the ${cafe} Pack Out PDF for week ${weekLabel(weekStart)}.`);
  });

  const openPrepView = () => {
    if (!hubSiteSelected) return setError("Select a commissary source café to open its Prep Board.");
    setPrepHub(cafe);
    setActiveView("prep");
    setNotice("");
    setError("");
  };

  const enqueuePrepAutosave = (job) => {
    prepAutosaveQueueRef.current = prepAutosaveQueueRef.current.catch(() => {}).then(async () => {
      if (prepAutosaveRevisionRef.current.get(job.key) !== job.revision) return;
      if (mountedRef.current) setPrepSaving(true);
      try {
        await saveCommissaryPrepProgress(job.record);
        if (prepAutosaveRevisionRef.current.get(job.key) === job.revision) {
          clearTimeout(prepAutosaveRetryTimersRef.current.get(job.key));
          prepAutosaveRetryTimersRef.current.delete(job.key);
          if (pendingPrepProgressRef.current.get(job.key) === job.record) pendingPrepProgressRef.current.delete(job.key);
        }
      } catch (saveError) {
        const attempt = Number(job.attempt || 0) + 1;
        const retryDelay = Math.min(1000 * (2 ** Math.min(attempt - 1, 4)), 15000);
        clearTimeout(prepAutosaveRetryTimersRef.current.get(job.key));
        prepAutosaveRetryTimersRef.current.set(job.key, setTimeout(() => {
          prepAutosaveRetryTimersRef.current.delete(job.key);
          if (mountedRef.current && prepAutosaveRevisionRef.current.get(job.key) === job.revision) enqueuePrepAutosave({ ...job, attempt });
        }, retryDelay));
        if (mountedRef.current) setError(`${saveError.message} Prep task completion will retry automatically.`);
      } finally {
        if (mountedRef.current && prepAutosaveRevisionRef.current.get(job.key) === job.revision) setPrepSaving(false);
      }
    });
  };

  useEffect(() => {
    if (activeView !== "prep") return undefined;
    let cancelled = false;
    const checkForUpdates = async () => {
      try {
        const revision = await loadCommissaryRevision();
        if (cancelled) return;
        if (!latestCommissaryRevisionRef.current) {
          latestCommissaryRevisionRef.current = revision;
          return;
        }
        if (!revision || revision === latestCommissaryRevisionRef.current) return;
        const records = await loadCommissaryRecords();
        if (cancelled) return;
        setOrders(records.filter((record) => record["Record Type"] === "Commissary Order"));
        setPrepProgressRecords(mergePendingPrepProgress(records.filter((record) => record["Record Type"] === "Commissary Prep Progress"), pendingPrepProgressRef.current));
        latestCommissaryRevisionRef.current = revision;
        setPrepReloadedAt(new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
      } catch (reloadError) {
        if (!cancelled) setError(`Prep List auto-refresh needs attention: ${reloadError.message}`);
      }
    };
    checkForUpdates();
    const interval = window.setInterval(checkForUpdates, PREP_REVISION_POLL_MS);
    const onFocus = () => checkForUpdates();
    const onVisibility = () => { if (document.visibilityState === "visible") checkForUpdates(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [activeView]);

  const togglePrepItem = (delivery, itemId) => {
    if (!locked && !prepBoardPilot) return;
    const previous = prepProgressRecord || buildPrepProgressRecord({ weekStart, hub: prepHub, completed: {} });
    const next = buildPrepProgressRecord({ weekStart, hub: prepHub, completed: togglePrepCompleted(previous.completed, delivery, itemId) });
    const progressKey = prepProgressKey(next);
    const revision = Number(prepAutosaveRevisionRef.current.get(progressKey) || 0) + 1;
    prepAutosaveRevisionRef.current.set(progressKey, revision);
    pendingPrepProgressRef.current.set(progressKey, next);
    setPrepProgressRecords((current) => [...current.filter((row) => !(row.weekStart === weekStart && (row.hub || "Cricket") === prepHub)), next]);
    setError("");
    clearTimeout(prepAutosaveRetryTimersRef.current.get(progressKey));
    prepAutosaveRetryTimersRef.current.delete(progressKey);
    const job = { key: progressKey, revision, record: next };
    const previousJob = pendingPrepAutosaveJobRef.current;
    if (prepAutosaveTimerRef.current) clearTimeout(prepAutosaveTimerRef.current);
    if (previousJob && previousJob.key !== progressKey) enqueuePrepAutosave(previousJob);
    pendingPrepAutosaveJobRef.current = job;
    prepAutosaveTimerRef.current = setTimeout(() => {
      if (pendingPrepAutosaveJobRef.current === job) pendingPrepAutosaveJobRef.current = null;
      enqueuePrepAutosave(job);
    }, PREP_AUTOSAVE_DEBOUNCE_MS);
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[120rem] flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-8">
          <button type="button" onClick={() => { if (manualSaveInFlightRef.current) return; if (pendingOrderDraftsRef.current.size && !window.confirm("You have unsaved order changes. Go Home without submitting them?")) return; onBackToPlatform?.(); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-black hover:bg-slate-50"><ArrowLeft size={17} /> Home</button>
          <div className="flex items-center gap-2"><PlatformSettings onOpenSmartsheetHealth={onOpenSmartsheetHealth} /><VersionStamp /></div>
        </div>
      </header>

      <main className="mx-auto w-full min-w-0 max-w-[120rem] space-y-5 px-4 py-6 md:px-8">
        <section className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2"><p className="text-xs font-black uppercase tracking-[0.18em] text-sky-700">Commissary production</p><span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-amber-900">Draft</span></div>
              <h1 className="mt-2 text-3xl font-black md:text-5xl">Commissary Ordering Tool</h1>
              <p className="mt-2 max-w-3xl text-sm font-semibold text-slate-600">Choose your cafe, then enter each delivery quantity. Click Save Order to submit changes. Orders lock at 5:00 PM Pacific on the Wednesday before service; future weeks remain open until their own cutoff.</p>
            </div>
            <div className={`grid w-full grid-cols-1 gap-3 xl:w-auto ${activeView === "orders" ? "sm:grid-cols-2 xl:min-w-[30rem]" : "xl:min-w-[15rem]"}`}>
              {activeView === "orders" && <label className="min-w-0 text-xs font-black uppercase tracking-[0.12em] text-slate-600">Your cafe<select aria-label="Your cafe" value={cafe} onChange={(event) => { setCafe(event.target.value); setNotice(""); setError(""); setSaveStatus({ state: "ready", message: "No unsaved changes." }); }} className="mt-1 block w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-black text-slate-950"><option value="">Select cafe</option>{metadata.receivingCafes.map((row) => <option key={row.name} value={row.name}>{row.displayName} {row.profitCenter}</option>)}</select></label>}
              <label className="min-w-0 text-xs font-black uppercase tracking-[0.12em] text-slate-600">Service week<select aria-label="Service week" value={weekStart} onChange={(event) => { setWeekStart(event.target.value); setNotice(""); setError(""); setSaveStatus({ state: "ready", message: "No unsaved changes." }); }} className="mt-1 block w-full min-w-0 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-black text-slate-950">{weeks.map((week) => <option key={week} value={week}>{isCommissaryTestWeek(week) ? COMMISSARY_TEST_WEEK_TITLE : `Week ${weekLabel(week)}${isWeekLocked(week) ? " · locked" : ""}`}</option>)}</select></label>
            </div>
          </div>
          {activeView === "orders" && !loading && globalSkipRoute && <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 sm:gap-4" data-testid="global-week-opt-out"><div><p className="font-black text-violet-950">{globalSkipRoute.station} weekly status</p><p className="text-xs font-semibold text-slate-700 sm:text-sm">{globalSkipped ? "Week Opt Out is on the Pack Out list. No Global items to pack." : globalSkipHasQuantity ? "Review or remove the existing Global quantities before skipping." : "Mark this week as deliberately skipped for the commissary."}</p></div><button type="button" aria-pressed={globalSkipped} disabled={savingGlobalSkip || saving || ["pending", "saving", "error"].includes(saveStatus.state) || (!globalSkipped && globalSkipHasQuantity)} onClick={toggleGlobalSkip} className="min-h-11 rounded-lg border border-violet-300 bg-white px-3 py-2 text-sm font-black text-violet-950 disabled:opacity-50">{globalSkipped ? "Undo Intentional Skip" : "Intentional Skip"}</button></div>}
        </section>

        {activeView === "orders" && <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-white px-4 py-3" aria-label="Receiving Pack Out">
          <p className="text-sm font-semibold text-slate-600">Print this cafe’s saved deliveries, grouped by date and station.</p>
          <button type="button" onClick={generateReceivingPackout} disabled={loading || !cafe}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-black text-violet-950 disabled:opacity-40">
            <FileDown size={17} /> Pack Out PDF
          </button>
          {locked && hubSiteSelected && <button type="button" onClick={generatePackoutPacket} disabled={loading || !weekRecords.length} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-violet-300 bg-violet-50 px-4 py-2 text-sm font-black text-violet-950 disabled:opacity-40"><FileDown size={17} /> Hub Pack Out Packet</button>}
        </section>}

        <nav className={`grid ${hubSiteSelected ? "grid-cols-2" : "grid-cols-1"} gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm`} aria-label="Commissary tool views">
          <button type="button" aria-pressed={activeView === "orders"} onClick={() => setActiveView("orders")} className={`min-h-12 rounded-xl px-4 py-3 text-sm font-black ${activeView === "orders" ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100"}`}>Cafe Orders</button>
          {hubSiteSelected && <button type="button" aria-pressed={activeView === "prep"} onClick={openPrepView} className={`min-h-12 rounded-xl px-4 py-3 text-sm font-black ${activeView === "prep" ? "bg-slate-950 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{prepBoardPilot ? "Prep Board" : "Prep List View"}</button>}
        </nav>

        <section className={`rounded-2xl border p-4 ${locked ? "border-slate-300 bg-slate-200 text-slate-700" : "border-emerald-200 bg-emerald-50 text-emerald-950"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">{locked ? <LockKeyhole className="mt-0.5" size={21} /> : <PackageCheck className="mt-0.5" size={21} />}<div><p className="font-black">{activeView === "prep" ? (prepBoardPilot ? "Tabbed Prep Board ready" : locked ? "Prep list ready" : "Waiting for order cutoff") : (locked ? "Ordering closed" : `Ordering open for week ${weekLabel(weekStart)}`)}</p><p className="text-sm font-semibold">Cutoff: {cutoffLabelForWeek(weekStart)}.</p>{activeView === "prep" && prepBoardPilot && <p className="mt-1 font-black">Live tabbed production board for {prepHub}.</p>}{activeView === "prep" && !prepBoardPilot && prepHub === "Cricket" && weekStart === "2026-11-30" && <p className="mt-1 font-black">Preserved legacy Cricket board for this locked service week.</p>}{activeView === "orders" && locked && <p className="mt-1 font-black">Please contact commissary executive chef to adjust pars.</p>}</div></div>
            <div className="text-right"><p className="text-xs font-black uppercase tracking-[0.12em]">{activeView === "prep" ? "Shared production view" : "Transfer period"}</p><p className="font-black">{activeView === "prep" ? prepDeliveries.map(({ title }) => title).join(" · ") : `Friday ${formatShortDate(period.start)} – Thursday ${formatShortDate(period.end)}`}</p>{activeView === "prep" && <p className="mt-1 text-xs font-bold opacity-70">{prepSaving ? "Saving task completion…" : "Checks for shared updates every 15 seconds"}{prepReloadedAt ? ` · updated ${prepReloadedAt}` : ""}</p>}</div>
          </div>
        </section>

        {activeView === "prep" ? (
          prepBoardPilot
            ? <TabbedPrepBoard records={weekRecords} weekStart={weekStart} hub={prepHub} completed={prepCompleted} saving={false} onToggle={togglePrepItem} deliveries={prepDeliveries} />
            : <PrepListView records={weekRecords} weekStart={weekStart} hub={prepHub} hubs={COMMISSARY_HUBS.filter(({ key }) => key === prepHub)} onHubChange={setPrepHub} completed={prepCompleted} saving={!locked} onToggle={togglePrepItem} deliveries={prepDeliveries} />
        ) : !cafe ? (
          <section className="rounded-2xl border-2 border-dashed border-sky-200 bg-white p-10 text-center"><Truck className="mx-auto text-sky-600" size={34} /><h2 className="mt-3 text-2xl font-black">Select your cafe to begin</h2><p className="mt-1 text-sm font-semibold text-slate-600">The cafe-first step prevents an order from being entered on another unit’s line.</p></section>
        ) : (
          <section className={`min-w-0 max-w-full overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm ${locked ? "opacity-75" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-200 px-4 py-3"><div><p className="text-xs font-black uppercase tracking-[0.14em] text-sky-700">{cafe} Cafe</p><h2 className="text-xl font-black">Week {weekLabel(weekStart)} order</h2>{<p role="status" className={`mt-1 inline-flex items-center gap-1.5 text-xs font-black ${saveStatus.state === "error" ? "text-rose-700" : saveStatus.state === "saved" ? "text-emerald-700" : "text-slate-500"}`}>{saveStatus.state === "saving" ? <LoaderCircle className="animate-spin" size={14} /> : saveStatus.state === "saved" ? <CheckCircle2 size={14} /> : <Cloud size={14} />}{!locked && pendingOrderDraftsRef.current.has(recordKey(cafe,weekStart)) && saveStatus.state === "ready" ? "Unsaved changes. Click Save Order." : saveStatus.message}</p>}</div><div className="text-right"><p className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">Estimated transfer</p><p className="text-2xl font-black">{money(currentValue)}</p></div></div>
            {!loading && dailyGlobalAvailable && (isTwoDayGlobalBuilderCafe(cafe, weekStart)
              ? <TwoDayGlobalBuilderSection cafe={cafe} cycle={dailyGlobalCycle} order={dailyGlobal} weekStart={weekStart} disabled={globalOrderingDisabled} onSelect={updateDailyGlobalBuildSelection} onQuantity={updateDailyGlobalBuildQuantity} />
              : <DailyGlobalOrderingSection cafe={cafe} cycle={dailyGlobalCycle} order={dailyGlobal} weekStart={weekStart} disabled={globalOrderingDisabled} onQuantity={updateDailyGlobalQuantity} onComponent={updateDailyGlobalComponent} onComponentQuantity={updateDailyGlobalComponentQuantity} onProtein={updateDailyGlobalProtein} />)}
            {!loading && globalAvailable && <div className="border-b-4 border-violet-500 bg-violet-50/40 p-3 md:p-4" data-testid="commissary-global-order"><div className="mb-4 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,32rem)] lg:items-end"><div><p className="text-[11px] font-black uppercase tracking-[0.16em] text-violet-800">Global · Cycle Week {globalCycle.week}</p><h3 className="text-xl font-black">Build the weekly Global order</h3><p className="mt-1 text-xs font-semibold text-slate-600">Choose one menu, then up to three entrees, four sides and two optional sauces. Reviewed recipe preparations flow to the Prep List and transfers automatically.</p></div><label className="text-xs font-black uppercase tracking-[0.12em] text-violet-800">Global menu<select aria-label="Global menu" value={global.menu || ""} disabled={globalOrderingDisabled || retiredBalti} onChange={(event) => selectGlobalMenu(event.target.value)} className="mt-1 block w-full rounded-xl border-2 border-violet-200 bg-white px-3 py-3 text-sm font-black normal-case tracking-normal text-slate-950 disabled:bg-slate-100"><option value="">Select menu</option>{globalCycle.menus.map((menu) => <option key={menu.menu} value={menu.menu} disabled={menu.retired}>{menu.label}</option>)}</select></label></div>{dailyGlobalAvailable && savedGlobalQuantity && <p role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-black text-amber-950">Preserved standing Global order: this week was entered before the rotating Global transition. It remains active and editable so no saved quantities are lost.</p>}{retiredBalti && <p role="status" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold">This saved Balti order is preserved. You can reduce saved quantities here, but all new Balti orders use Balti Pilot.</p>}{global.legacyReviewRequired && <p role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-black text-amber-950">This legacy order exceeds the new one-menu slot rules. Its quantities remain intact in value, prep, transfers and packout output. {locked ? "This locked order remains read-only." : "Choose one menu to replace its Global quantities before saving."}</p>}{global.menu === "AMZ: Balti Pilot" && <p className="mb-4 rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-bold text-violet-950">Your café supplies the protein, rice, and naan. Cricket prepares the sauces, marinades, and other ordered components.</p>}{GLOBAL_UNIT_PREPARATION_NOTES[global.menu] && <p className="mb-4 rounded-xl border border-violet-200 bg-white px-3 py-2 text-xs font-bold text-violet-950">{GLOBAL_UNIT_PREPARATION_NOTES[global.menu]}</p>}{global.menu ? (() => { const selectedMenu = globalCycle.menus.find((menu) => menu.menu === global.menu); const entreeOptions = selectedMenu?.items.filter(({ category }) => category === "entree") || []; const sideOptions = selectedMenu?.items.filter(({ category }) => category === "side") || []; const sauceOptions = selectedMenu?.items.filter(({ category }) => category === "subRecipe") || []; return <div className="grid gap-4 xl:grid-cols-2"><GlobalSelectionGroup title="Entrees" slots={global.selections.entrees} options={entreeOptions} items={global.items} quantities={global.quantities} deliveries={stationDeliveries(COMMISSARY_STATIONS.GLOBAL)} disabled={globalOrderingDisabled} lockSelection={retiredBalti} onSelect={(index, id) => selectGlobalItem("entrees", index, id)} onQuantity={updateGlobalQuantity} /><GlobalSelectionGroup title="Sides" slots={global.selections.sides} options={sideOptions} items={global.items} quantities={global.quantities} deliveries={stationDeliveries(COMMISSARY_STATIONS.GLOBAL)} disabled={globalOrderingDisabled} lockSelection={retiredBalti} onSelect={(index, id) => selectGlobalItem("sides", index, id)} onQuantity={updateGlobalQuantity} />{sauceOptions.length > 0 && <GlobalSelectionGroup title="Optional sauces" slots={global.selections.sauces} options={sauceOptions} items={global.items} quantities={global.quantities} deliveries={stationDeliveries(COMMISSARY_STATIONS.GLOBAL)} disabled={globalOrderingDisabled} lockSelection={retiredBalti} onSelect={(index, id) => selectGlobalItem("sauces", index, id)} onQuantity={updateGlobalQuantity} />}</div>; })() : <p className="rounded-xl border border-dashed border-violet-300 bg-white p-5 text-center text-sm font-bold text-slate-500">Select the Global menu to reveal its entree, side and optional sauce slots.</p>}</div>}
            {!loading && roxanneDawsonAvailable && <RoxanneDawsonOrderingSection projection={roxanneProjection} order={roxanneDawson} weekStart={weekStart} deliveries={datedDeliveries} disabled={locked} onQuantity={updateRoxanneDawsonQuantity} onResolveLegacyFriday={resolveRoxanneLegacyFriday} />}
            {!loading && roxanneCricketAvailable && <RoxanneSoupOrderingSection cafe={cafe} projection={roxanneSoupProjection} order={roxanneSoup} weekStart={weekStart} deliveries={stationDeliveries(COMMISSARY_STATIONS.SOUPS)} disabled={locked} onQuantity={updateRoxanneSoupQuantity} />}
            {!loading && roxanneCricketAvailable && <RoxanneFlatbreadOrderingSection cycle={roxanneFlatbreadCycle} order={roxanneFlatbreads} deliveries={stationDeliveries(COMMISSARY_STATIONS.FLATBREADS)} disabled={locked} onQuantity={updateRoxanneFlatbreadQuantity} />}
            {!loading && freshFiveAvailable && freshFiveCycle && freshFiveProgram && <FreshFiveOrderingSection cafe={cafe} cycle={freshFiveCycle} program={freshFiveProgram} order={freshFive} weekStart={weekStart} deliveries={stationDeliveries(COMMISSARY_STATIONS.FRESH_FIVE)} disabled={locked} onQuantity={updateFreshFiveQuantity} onServiceDayQuantity={updateFreshFiveServiceDayQuantity} />}
            {!loading && composedSaladAvailable && composedSaladCycle && <ComposedSaladOrderingSection cafe={cafe} cycle={composedSaladCycle} order={composedSalads} deliveries={datedDeliveries} disabled={locked} onQuantity={updateComposedSaladQuantity} />}
            {!loading && cafe === "Everest" && everestComposedSaladCycle && <EverestComposedSaladSection cycle={everestComposedSaladCycle} order={everestComposedSalads} weekStart={weekStart} disabled={locked} onQuantity={updateEverestComposedSaladQuantity} />}
            {!loading && breakfastAvailable && <div className="border-b-4 border-orange-500 bg-orange-50/40 p-3 md:p-4" data-testid="commissary-breakfast-order"><div className="mb-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,32rem)] lg:items-end"><div><p className="text-[11px] font-black uppercase tracking-[0.16em] text-orange-800">Breakfast · AMZ: Breakfast</p><h3 className="text-xl font-black">Order breakfast sandwiches, croissants, bagels and burritos</h3><p className="mt-1 text-xs font-semibold text-slate-600">Add only the items you need, enter whole finished-item quantities, and the Prep List will roll them into exact recipe components.</p></div><label className="text-xs font-black uppercase tracking-[0.12em] text-orange-800">Add breakfast item<select aria-label="Add breakfast item" value={breakfastAddId} disabled={locked} onChange={(event) => { setBreakfastAddId(event.target.value); addBreakfastItem(event.target.value); }} className="mt-1 block w-full rounded-xl border-2 border-orange-200 bg-white px-3 py-3 text-sm font-black normal-case tracking-normal text-slate-950 disabled:bg-slate-100"><option value="">Select an item</option>{BREAKFAST_ORDERING_PROGRAM.items.filter(({ id }) => !breakfast.selections.includes(id)).map((option) => <option key={option.id} value={option.id}>{option.name} · MRN {option.mrn}</option>)}</select></label></div>{breakfast.selections.length ? <div className="grid gap-3 xl:grid-cols-2">{breakfast.selections.map((id) => { const option = BREAKFAST_ORDERING_PROGRAM.items.find((row) => row.id === id); return option ? <BreakfastItemOrder key={id} option={option} item={breakfast.items[id]} quantities={breakfast.quantities[id]} deliveries={stationDeliveries(COMMISSARY_STATIONS.BREAKFAST)} disabled={locked} onQuantity={updateBreakfastQuantity} onRemove={() => removeBreakfastItem(id)} /> : null; })}</div> : <p className="rounded-xl border border-dashed border-orange-300 bg-white p-4 text-center text-sm font-bold text-slate-500">Add a sandwich, croissant, bagel or burrito to begin. Plates, sides and cereals are excluded.</p>}</div>}
            {loading ? <p className="p-8 text-center font-bold text-slate-600">Loading shared order…</p> : <><div className={`${saladBarAvailable ? "" : "hidden"} border-b border-slate-200 px-4 py-3`}><p className="text-xs font-black uppercase tracking-[0.14em] text-sky-700">Salad bar</p><p className="text-sm font-semibold text-slate-600">Grouped as leafy greens, vegetables, proteins, cheeses, crunchy toppers and dressings. Whole-package items must be ordered as complete bags or containers.</p></div><div className={`${saladBarAvailable ? "" : "hidden"} w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain`}><table className="min-w-max border-collapse text-sm"><thead><tr><th className="sticky left-0 z-20 w-52 border-b border-r border-slate-200 bg-slate-950 px-4 py-3 text-left text-white">Delivery</th>{saladBarItems.map((row) => <th key={row.id} className="w-44 max-w-44 border-b border-r border-slate-700 bg-slate-950 px-3 py-3 align-top text-left text-white"><span className="block text-[10px] font-black uppercase tracking-[0.1em] text-sky-300">{row.category}</span><span className="mt-1 block leading-5">{row.name}</span><span className="mt-1 block text-[11px] font-semibold text-slate-300">MRN {row.mrn} · {row.orderUnit}</span><span className="block text-[11px] font-semibold text-emerald-300">{money(row.orderUnitCost)} / {row.orderUnit}</span>{row.retired && <span className="mt-1 block text-[10px] font-black uppercase tracking-wide text-amber-300">Saved standing unit</span>}</th>)}</tr></thead><tbody>{stationDeliveries(COMMISSARY_STATIONS.SALAD_BAR).map((delivery) => <tr key={delivery.key}><th className="sticky left-0 z-10 border-b border-r border-slate-200 bg-sky-50 px-4 py-4 text-left"><span className="block font-black">{delivery.title}</span><span className="block text-xs font-semibold text-slate-500">{delivery.detail}</span></th>{saladBarItems.map((row) => <td key={row.id} className="border-b border-r border-slate-200 p-2"><input aria-label={`${delivery.title} ${row.name} quantity`} type="number" min="0" step={row.quantityIncrement || 0.25} disabled={locked} value={quantities[row.id]?.[delivery.key] ?? 0} onChange={(event) => updateQuantity(row.id, delivery.key, event.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-center font-black disabled:cursor-not-allowed disabled:bg-slate-200" /></td>)}</tr>)}</tbody></table></div><GrillOrderingSection grillAvailable={grillAvailable} grillCoreAvailable={grillCoreAvailable} grillCycle={grillCycle} grill={grill} catalogByMrn={grillCatalogByMrn} deliveries={stationDeliveries(COMMISSARY_STATIONS.GRILL)} disabled={locked} density={metadata.grillInterface?.density} onSelectLto={selectGrillItem} onLtoQuantity={updateGrillQuantity} onCoreQuantity={updateGrillCoreQuantity} />{deliAvailable && <div className="border-t-4 border-sky-500 bg-sky-50/40 p-3 md:p-4" data-testid="commissary-deli-order"><div className="mb-3 grid gap-1 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-end lg:gap-x-4"><div><p className="text-[11px] font-black uppercase tracking-[0.16em] text-sky-800">Deli Core · Cycle Week {deliCycle.week}</p><h3 className="text-xl font-black">Order weekly Deli sandwiches</h3></div><p className="text-xs font-semibold text-slate-600 lg:pb-0.5">Enter whole finished-sandwich quantities for each delivery. The Prep List converts them into direct recipe ingredients and immediate sub-recipes.</p></div><div className="grid gap-3 xl:grid-cols-2">{deliCycle.items.map((option) => <DeliItemOrder key={option.mrn} option={option} item={deli.items[option.mrn] || deliCatalogByMrn.get(option.mrn)} quantities={deli.quantities[option.mrn]} deliveries={stationDeliveries(COMMISSARY_STATIONS.DELI)} disabled={locked} onQuantity={updateDeliQuantity} />)}</div></div>}</>}
            {!loading && deliAvailable && Boolean(deli.standingOrderMrns?.length) && <div className="border-t border-amber-300 bg-amber-50/60 p-3 md:p-4" data-testid="commissary-deli-standing-orders"><p className="mb-3 text-xs font-black text-amber-950">Saved standing orders are preserved. Change a quantity only if you intend to revise this week.</p><div className="grid gap-3 xl:grid-cols-2">{deli.standingOrderMrns.map((mrn) => <DeliItemOrder key={mrn} option={{ mrn, name: deli.items[mrn]?.item || `MRN ${mrn}`, standing: true }} item={deli.items[mrn]} quantities={deli.quantities[mrn]} deliveries={stationDeliveries(COMMISSARY_STATIONS.DELI)} disabled={locked} onQuantity={updateDeliQuantity} />)}</div></div>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 p-4"><div><p className="text-xs font-semibold text-slate-600">Most gallon items may be ordered in 0.25-gallon increments. Dressings, vinaigrettes, leafy-green bags and cheese containers are whole units only. Saved standing orders retain their original units and are never changed without confirmation.</p><p className="mt-1 inline-flex items-center gap-1.5 text-xs font-black text-emerald-700"><Cloud size={14} /> {finalizing ? "Ordering has closed. Checking confirmed saves." : locked ? "This week is locked." : "Manual saves only. Click Save Order to submit this week and download a PDF receipt."}</p>{lastManualReceipt?.cafe === cafe && lastManualReceipt.weekStart === weekStart && <button type="button" className="mt-1 text-xs font-bold text-emerald-900 underline" onClick={() => { try { downloadOrderReceipt(lastManualReceipt); } catch { setError("Could not download the order receipt. Your order is still saved."); } }}>Download receipt</button>}<TransferQuantitySources /></div><div className={`grid w-full grid-cols-2 gap-2 xl:w-auto ${hubSiteSelected ? "xl:grid-cols-4" : "xl:grid-cols-2"}`}><button type="button" onClick={saveCurrentOrder} disabled={loading || locked || global.legacyReviewRequired || saveStatus.state === "saving"} className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-400 bg-emerald-50 px-4 py-3 text-sm font-black text-emerald-950 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"><Save size={17} /> Save Order</button><button type="button" onClick={generateCurrentTransfer} disabled={loading || finalizing || !currentHasOrder} className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-black text-white disabled:cursor-not-allowed disabled:bg-slate-400"><Download size={17} /> Generate transfers</button>{hubSiteSelected && <><button type="button" onClick={generateCurrentBom} disabled={loading || finalizing || !currentHasOrder} className="inline-flex items-center justify-center gap-2 rounded-lg border border-sky-300 bg-sky-50 px-4 py-3 text-sm font-black text-sky-950 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"><FileSpreadsheet size={17} /> Prep List</button><button type="button" onClick={generatePackoutPacket} disabled={loading || !weekRecords.length} className="inline-flex items-center justify-center gap-2 rounded-lg border border-violet-300 bg-violet-50 px-4 py-3 text-sm font-black text-violet-950 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500"><FileDown size={17} /> Packout Packet</button></>}</div></div>
          </section>
        )}

        {(notice || error) && <div role={error ? "alert" : "status"} className={`rounded-xl border p-4 text-sm font-black ${error ? "border-rose-300 bg-rose-50 text-rose-900" : "border-emerald-300 bg-emerald-50 text-emerald-900"}`}>{error || notice}</div>}

        {activeView === "orders" && locked && (
              <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"><div><p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Locked production package</p><h2 className="mt-1 text-2xl font-black">{hubSiteSelected ? "Prep List and accounting exports" : "Accounting export"}</h2><p className="mt-1 text-sm font-semibold text-slate-600">{hubSiteSelected ? "The Prep List rolls up only sites routed to this commissary hub and preserves a delivery-level unit breakdown. " : ""}{usesIngredientTransfers({ weekStart }) ? "The S4 transfer lists recipe ingredients and the 4% waste line separately." : "The S4 transfer consolidates scheduled deliveries into one line per item."}</p></div><div className="flex flex-wrap gap-2">{hubSiteSelected && <button type="button" onClick={() => runExport(() => exportCommissaryBom(weekRecords, weekStart, metadata, { hub: cafe }))} disabled={!weekRecords.length} className="inline-flex items-center gap-2 rounded-lg border border-sky-300 bg-sky-50 px-4 py-3 text-sm font-black text-sky-950 disabled:opacity-40"><FileSpreadsheet size={18} /> Download combined Prep List</button>}<button type="button" onClick={() => runExport(() => exportCommissaryTransfer(currentRecord, metadata))} disabled={!currentRecord || !hasCommissaryOrder(currentRecord)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-3 text-sm font-black text-white disabled:opacity-40"><Download size={18} /> Download {cafe || "cafe"} S4 transfer</button></div></div>
          </section>
        )}
      </main>
    </div>
  );
}
