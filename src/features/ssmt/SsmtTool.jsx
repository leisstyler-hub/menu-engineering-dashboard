import {buildFlagResponseMailto, flagAuthorLabel, flagAuthorEmails} from "./ssmtFlags.js";
import { categoryPriceOptions, categoryPriceLabel } from "./ssmtPriceCategories.js";
import { GUIDE_COLUMNS, isWorkbookPrice, isStarredPrice, guideColumnLabel } from "./ssmtPriceGuide.js";
import { FREE_MODIFIER_PRICE_ID, selectModifierType, resizeModifierGroup, modifierIsForced } from "./ssmtModifierDefaults.js";
import SsmtDraftRecovery from "./SsmtDraftRecovery.jsx";
import SsmtBlockedDraftRecovery from "./SsmtBlockedDraftRecovery.jsx";
import SsmtSaveErrorActions from './SsmtSaveErrorActions.jsx';
import { menuIsAutoHibernated } from "./ssmtMenuVisibility.js";
import './ssmtRevamp.css';
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardCheck,
  Copy,
  Download,
  DollarSign,
  Flag as FlagIcon,
  GripVertical as GripVerticalIcon,
  ListChecks,
  Lock as LockIcon,
  Mail,
  Pencil,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Tags as TagsIcon,
  Trash2 as Trash2Icon,
  Unlock as UnlockIcon,
  X,
} from "lucide-react";
import CompassOneLogo from "../../shared/ui/CompassOneLogo.jsx";
import PlatformSettings from "../../shared/ui/PlatformSettings.jsx";
import VersionStamp from "../../shared/ui/VersionStamp.jsx";
import { readLocalStorageJson, writeLocalStorageJson } from "../../shared/safeStorage.js";
import CentricIdPanel, { CentricIdBadge } from "./CentricIdPanel.jsx";
import { downloadCentricExport } from "./ssmtCentricExport.js";
import { downloadPricingAudit } from "./ssmtPricingAudit.js";
import { activateDuePricing, resolveSsmtMenuPrices, resolveSsmtModifierPrices, priceRowUsage, deleteUnusedCurrentPriceRow, reassignAndDeleteCurrentPriceRow } from "./ssmtPricing.js";
import { deriveSsmtOperatingRows, ssmtDerivedMenuEntries } from "./ssmtDerivedMenuSource.js";
import PromotionCalendar from "./PromotionCalendar.jsx";
import { loadSsmtWorkspaceFromSharedStorage, saveSsmtWorkspaceToSharedStorage } from "./ssmtWorkspaceStorage.js";

import SsmtAccessGate from "./SsmtAccessGate.jsx";
import SsmtReusePanel from "./SsmtReusePanel.jsx";
import { updateMrnMatchIndex, matchingMrnItems, noExperienceReviewNeeded, isMenuItem } from "./ssmtReuse.js";
import {renameItem, changeDesignation, sidesModifierGroup} from "./ssmtWorkflow.js";
import SsmtExperienceReview, { TicketFormNotice } from "./SsmtExperienceReview.jsx";
import SsmtOpeningPanel, {ItemRotationDetails, CleanMenuReview} from "./SsmtOpeningPanel.jsx";
import SsmtAssignments from "./SsmtAssignments.jsx";
import {OPENING_TYPE, stationRows, transitionMenu, patchOpeningItem} from "./ssmtOpening.js";
import {ssmtRequest} from "./ssmtClient.js";
import {openDraftJournal} from "./ssmtDraftJournal.js";
import {QuietSaveSession} from "./ssmtQuietSession.js";
import {diffWorkspace,createImmutableWorkspaceComparator,equalJson} from "./ssmtQuietMerge.js";
import SsmtSaveConflict from "./SsmtSaveConflict.jsx";
import { ssmtTicketForPhase } from "./ssmtTicketForms.js";

export default function SsmtTool(props) {
  return <SsmtAccessGate onBack={props.onBackToPlatform}>{(member, onOpenUserAdmin,sessionGuard) => <SsmtEditor key={member?.id || "legacy"} {...props} accountMember={member} sessionGuard={sessionGuard} onBackToPlatform={()=>sessionGuard?sessionGuard.leave(props.onBackToPlatform):props.onBackToPlatform()} onOpenUserAdmin={onOpenUserAdmin} onOpenSmartsheetHealth={()=>sessionGuard?sessionGuard.leave(props.onOpenSmartsheetHealth):props.onOpenSmartsheetHealth()} />}</SsmtAccessGate>;
}

const GripVertical = React.memo(GripVerticalIcon);
const Tags = React.memo(TagsIcon);
const Lock = React.memo(LockIcon);
const Unlock = React.memo(UnlockIcon);
const Flag = React.memo(FlagIcon);
const Trash2 = React.memo(Trash2Icon);

const PASSCODE = "0411";
const UNLOCKED_KEY = "culinaryToolsSsmtUnlocked";
const WORKSPACE_STORAGE_KEY = "culinaryToolsSsmtWorkspace_v1";
const DEFAULT_MENU_TYPES = ["Core", "Global", "Thompson Hospitality", "Promotion", OPENING_TYPE];
const ACTIVE_DATE_MENU_TYPES = ["Promotion", "Thompson Hospitality"];
const SECONDARY_CATEGORY_OPTIONS = ["Entr\u00e9e", "Side", "Extension", "A La Carte"];
const PROMOTION_WEEKDAYS = [
  { value: 0, label: "Sunday" },
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
];
const MENU_TYPE_ORDER = ["Core", "Global", "Promotion", "Thompson Hospitality", OPENING_TYPE];
const MODIFIER_TYPES = ["Force", "Remove", "Addition", "Custom"];
const TIER_2_AREAS = new Set(["AUS", "BNA", "YVR", "YYZ"]);
const MODIFIER_TYPE_STYLES = {
  Custom: { borderClass: "border-slate-400", cardClass: "bg-slate-50", headerClass: "border-slate-300 bg-slate-100", iconClass: "bg-slate-700", Icon: Pencil },
  Force: {
    borderClass: "border-violet-400",
    cardClass: "bg-violet-50",
    headerClass: "border-violet-300 bg-violet-100/80",
    iconClass: "bg-violet-700",
    Icon: ShieldCheck,
  },
  Remove: {
    borderClass: "border-rose-400",
    cardClass: "bg-rose-50",
    headerClass: "border-rose-300 bg-rose-100/80",
    iconClass: "bg-rose-700",
    Icon: X,
  },
  Addition: {
    borderClass: "border-amber-400",
    cardClass: "bg-amber-50",
    headerClass: "border-amber-300 bg-amber-100/80",
    iconClass: "bg-amber-700",
    Icon: Plus,
  },
};
const MODIFIER_CLIPBOARD_SLOT_COUNT = 4;
const MAX_MODIFIER_GROUPS_PER_ITEM = 10;
const AUTO_SHARED_SAVE_DELAY_MS = 120_000;
// The workspace has grown large (500+ modifier groups, 90+ menus): serializing it to JSON for
// the local cache write and the shared-save change check is expensive enough now to visibly
// freeze the UI if it runs synchronously on every keystroke/drag. Debouncing it off the
// immediate interaction fixes that without changing when saves actually happen.
const LOCAL_CACHE_DEBOUNCE_MS = 500;
const SHARED_SAVE_SIGNATURE_DEBOUNCE_MS = 500;
const EMPTY_MODIFIER_CLIPBOARD_SLOTS = Array.from({ length: MODIFIER_CLIPBOARD_SLOT_COUNT }, (_, index) => ({
  id: `slot-${index + 1}`,
  label: `Slot ${index + 1}`,
  group: null,
  savedAt: "",
}));
const MENU_TYPE_STYLES = {
  [OPENING_TYPE]: {label: OPENING_TYPE,groupClass:"border-indigo-300 bg-indigo-50",badgeClass:"bg-indigo-700 text-white",itemClass:"border-indigo-200 hover:bg-indigo-100"},
  Core: {
    label: "Core",
    groupClass: "border-emerald-400 bg-emerald-100/80",
    badgeClass: "bg-emerald-700 text-white",
    itemClass: "border-emerald-100 hover:border-emerald-500 hover:bg-emerald-50",
  },
  Global: {
    label: "Global",
    groupClass: "border-sky-400 bg-sky-100/80",
    badgeClass: "bg-sky-700 text-white",
    itemClass: "border-sky-100 hover:border-sky-500 hover:bg-sky-50",
  },
  "Menu Library": {
    label: "Menu Library",
    groupClass: "border-violet-400 bg-violet-100/80",
    badgeClass: "bg-violet-700 text-white",
    itemClass: "border-violet-100 hover:border-violet-500 hover:bg-violet-50",
  },
  Promotion: {
    label: "Promotions",
    groupClass: "border-amber-400 bg-amber-100/80",
    badgeClass: "bg-amber-700 text-white",
    itemClass: "border-amber-100 hover:border-amber-500 hover:bg-amber-50",
  },
  "Thompson Hospitality": {
    label: "Thompson Hospitality",
    groupClass: "border-fuchsia-400 bg-fuchsia-100/80",
    badgeClass: "bg-fuchsia-700 text-white",
    itemClass: "border-fuchsia-100 hover:border-fuchsia-500 hover:bg-fuchsia-50",
  },
};
// Items before any divider/sub menu inherit this "main" tone.
const SSMT_BUILDER_MAIN_PALETTE = {
  itemRowClass: "odd:bg-sky-50 even:bg-sky-100/60",
  itemCellBorderClass: "border-sky-200",
  itemHandleClass: "text-sky-700",
};
// Dividers use warm structural colors, while sub menus use cool structural colors.
// Keeping both groups out of the green family prevents them from blending with
// SSMT completion, lock, save, dietary, and modifier-readiness status colors.
const SSMT_DIVIDER_PALETTES = [
  {
    headerRowClass: "bg-rose-50",
    headerGripClass: "border-rose-300 text-rose-800",
    headerCellBorderClass: "border-rose-300",
    headerBoxClass: "border-rose-400 bg-rose-50",
    badgeClass: "bg-rose-700",
    itemRowClass: "odd:bg-rose-50 even:bg-rose-100/60",
    itemCellBorderClass: "border-rose-200",
    itemHandleClass: "text-rose-700",
  },
  {
    headerRowClass: "bg-amber-50",
    headerGripClass: "border-amber-300 text-amber-800",
    headerCellBorderClass: "border-amber-300",
    headerBoxClass: "border-amber-400 bg-amber-50",
    badgeClass: "bg-amber-700",
    itemRowClass: "odd:bg-amber-50 even:bg-amber-100/60",
    itemCellBorderClass: "border-amber-200",
    itemHandleClass: "text-amber-700",
  },
  {
    headerRowClass: "bg-orange-50",
    headerGripClass: "border-orange-300 text-orange-800",
    headerCellBorderClass: "border-orange-300",
    headerBoxClass: "border-orange-400 bg-orange-50",
    badgeClass: "bg-orange-700",
    itemRowClass: "odd:bg-orange-50 even:bg-orange-100/60",
    itemCellBorderClass: "border-orange-200",
    itemHandleClass: "text-orange-700",
  },
  {
    headerRowClass: "bg-fuchsia-50",
    headerGripClass: "border-fuchsia-300 text-fuchsia-800",
    headerCellBorderClass: "border-fuchsia-300",
    headerBoxClass: "border-fuchsia-400 bg-fuchsia-50",
    badgeClass: "bg-fuchsia-700",
    itemRowClass: "odd:bg-fuchsia-50 even:bg-fuchsia-100/60",
    itemCellBorderClass: "border-fuchsia-200",
    itemHandleClass: "text-fuchsia-700",
  },
];
// Sub menus use the cool palette. A shared structural-section index below advances
// for every divider or sub menu so adjacent sections always change color.
const SSMT_SUBMENU_PALETTES = [
  {
    headerRowClass: "bg-blue-50",
    headerGripClass: "border-blue-300 text-blue-800",
    headerCellBorderClass: "border-blue-300",
    headerBoxClass: "border-blue-400 bg-blue-50",
    badgeClass: "bg-blue-700",
    itemRowClass: "odd:bg-blue-50 even:bg-blue-100/60",
    itemCellBorderClass: "border-blue-200",
    itemHandleClass: "text-blue-700",
  },
  {
    headerRowClass: "bg-indigo-50",
    headerGripClass: "border-indigo-300 text-indigo-800",
    headerCellBorderClass: "border-indigo-300",
    headerBoxClass: "border-indigo-400 bg-indigo-50",
    badgeClass: "bg-indigo-700",
    itemRowClass: "odd:bg-indigo-50 even:bg-indigo-100/60",
    itemCellBorderClass: "border-indigo-200",
    itemHandleClass: "text-indigo-700",
  },
  {
    headerRowClass: "bg-violet-50",
    headerGripClass: "border-violet-300 text-violet-800",
    headerCellBorderClass: "border-violet-300",
    headerBoxClass: "border-violet-400 bg-violet-50",
    badgeClass: "bg-violet-700",
    itemRowClass: "odd:bg-violet-50 even:bg-violet-100/60",
    itemCellBorderClass: "border-violet-200",
    itemHandleClass: "text-violet-700",
  },
  {
    headerRowClass: "bg-cyan-50",
    headerGripClass: "border-cyan-300 text-cyan-800",
    headerCellBorderClass: "border-cyan-300",
    headerBoxClass: "border-cyan-400 bg-cyan-50",
    badgeClass: "bg-cyan-700",
    itemRowClass: "odd:bg-cyan-50 even:bg-cyan-100/60",
    itemCellBorderClass: "border-cyan-200",
    itemHandleClass: "text-cyan-700",
  },
];
const SSMT_AREA_PRICE_GRID_CLASS = "grid w-full min-w-0 grid-cols-8 gap-1 text-[11px] font-bold leading-3 text-slate-700";
// Prices are stored with a currency symbol (e.g. "$12.10"). When copying a
// locked price for Centric, IT wants just the number + decimal point ("12.10").
function priceDigitsOnly(value) {
  return String(value || "").replace(/[^0-9.]/g, "");
}
const EMPTY_SSMT_DATA = {
  areaOrder: [],
  workflowPhases: ["Culinary draft", "Experience review", "IT programming", "IT complete"],
  menuTypes: DEFAULT_MENU_TYPES,
  flagReasons: ["Description correction", "Missing / wrong modifier", "Price assignment question", "MRN / POS ID question", "Other"],
  reportRecipients: ["alexander.neuse@compass-usa.com", "tyler.leiss@compass-usa.com"],
  workbookStats: { parsedMenuCount: 0, parsedPricingRows: 0, parsedModifierGroupCount: 0 },
  priceBook: [],
  menus: [],
  modifierGroups: [],
};

function normalizeLabel(value) {
  return String(value || "").toUpperCase();
}

const ItemAreaPrices = React.memo(function ItemAreaPrices({label,locked,prices,areaOrder,onCopy}) {
  return (
    <div aria-label={`Area prices for ${label}`} className={SSMT_AREA_PRICE_GRID_CLASS}>
      {areaOrder.map((area) => (
        <button
          key={area}
          type="button"
          aria-label={`Copy ${area} price for ${label}`}
          disabled={!locked || (prices?.[area] !== 0 && !prices?.[area])}
          onClick={() => onCopy(priceDigitsOnly(prices?.[area]), `${area} price`)}
          className="flex min-w-0 flex-col items-center rounded border border-slate-300 bg-white px-1 py-0.5 text-center disabled:cursor-not-allowed disabled:text-slate-700 disabled:opacity-100 enabled:cursor-copy enabled:border-emerald-400 enabled:bg-emerald-50 enabled:hover:bg-emerald-100"
        >
          <span className="font-black text-slate-500">{area}</span>
          <span>{prices?.[area] === 0 ? 0 : prices?.[area] || "TBD"}</span>
        </button>
      ))}
    </div>
  );
}, (before,after) => before.label===after.label && before.locked===after.locked && before.areaOrder===after.areaOrder && before.onCopy===after.onCopy && equalJson(before.prices,after.prices));

// Skip unchanged rows while keeping every value and action in the comparison.
const BuilderItemRow = React.memo(function BuilderItemRow({item,sectionToneName,sectionTone,selectedMenu,showItDietaryNames,needsReview,mrnMatches,submenuCount,membershipCount,modifierGroupIndex,flagged,itemPriceOptions,areaOrder,draggedRowIdRef,updateItem,moveRow,copyLockedField,assignItemPrice,setReusePanel,setSubmenuMembershipItemId,openModifierDialog,openFlagForItem,requestDelete,copyForCentric}) {
  const builderCellClass = `border-b ${sectionTone.itemCellBorderClass} px-2 py-1`;
  return (
    <tr
      key={item._renderKey || item.id}
      data-testid={`ssmt-row-item-${item.id}`}
      data-row-kind="item"
      data-section-tone={sectionToneName}
      draggable={!item._sharedTargetSubmenuId}
      onDragStart={() => { if (!item._sharedTargetSubmenuId) draggedRowIdRef.current = item.id; }}
      onDragOver={(event) => event.preventDefault()}
      onDrop={() => moveRow(draggedRowIdRef.current, item.id)}
      className={`align-top ${sectionTone.itemRowClass} ${item.lockedForCentric ? "outline outline-1 -outline-offset-1 outline-emerald-500" : ""}`}
    >
      <td className={`${builderCellClass} ${sectionTone.itemHandleClass}`}><GripVertical size={16} /></td>
      <td className={`${builderCellClass} text-center`}>
        {item.dietaryPreference ? (
          <span
            aria-label={`Dietary tag for ${item.label || item.name || "item"}: ${item.dietaryPreference}`}
            title={item.dietaryPreference}
            className={`inline-flex min-h-7 ${showItDietaryNames ? "px-2" : "w-7"} items-center justify-center rounded-full border-2 text-[10px] font-black ${item.dietaryPreference === "Vegan" ? "border-emerald-800 bg-emerald-600 text-white" : "border-lime-700 bg-lime-300 text-lime-950"}`}
          >
            {showItDietaryNames ? item.dietaryPreference : item.dietaryPreference === "Vegan" ? "VN" : "V"}
          </span>
        ) : null}
      </td>
      <td className={builderCellClass}>
        <input
          aria-label={`Fixy for ${item.label || item.name || "item"}`}
          value={item.fohColumn || ""}
          onChange={(event) => updateItem(item.id, { fohColumn: event.target.value })}
          onClick={() => copyLockedField(item, item.fohColumn, "Fixy")}
          readOnly={Boolean(item.lockedForCentric)}
          className={`w-full rounded-md border border-slate-300 px-2 py-1 text-xs font-bold outline-none focus:border-emerald-500 ${item.lockedForCentric ? "cursor-copy bg-emerald-50 text-slate-950" : "bg-white"}`}
        />
        <CentricIdBadge menu={selectedMenu} type="Items" localId={item.id} />
      </td>
      <td className={builderCellClass}>
        <input
          aria-label="Item label"
          value={item.label}
          onChange={(event) => updateItem(item.id, { label: normalizeLabel(event.target.value) })}
          onClick={() => copyLockedField(item, item.label, "Label")}
          readOnly={Boolean(item.lockedForCentric)}
          className={`w-full rounded-md border border-slate-300 px-2 py-1 text-xs font-black outline-none focus:border-emerald-500 ${item.lockedForCentric ? "cursor-copy bg-emerald-50 text-slate-950" : "bg-white"}`}
        />
      <ItemRotationDetails item={item} menu={selectedMenu} onChange={patch=>updateItem(item.id,patch)}/></td>
      <td className={builderCellClass}>
        <textarea
          aria-label="Description"
          value={item.description}
          onChange={(event) => updateItem(item.id, { description: normalizeDescription(event.target.value) })}
          onClick={() => copyLockedField(item, item.description, "Description")}
          readOnly={Boolean(item.lockedForCentric)}
          className={`h-14 w-full resize-y rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold leading-4 outline-none focus:border-emerald-500 ${item.lockedForCentric ? "cursor-copy bg-emerald-50 text-slate-950" : "bg-white"}`}
        />
        {needsReview && <span className="text-xs font-bold text-amber-800">Needs review</span>}
      </td>
      <td className={builderCellClass}>
        <input
          aria-label={`MRN for ${item.label || item.name || "item"}`}
          value={item.mrn || ""}
          onChange={(event) => updateItem(item.id, { mrn: event.target.value })}
          onClick={() => copyLockedField(item, item.mrn, "MRN")}
          readOnly={Boolean(item.lockedForCentric)}
          className={`w-full rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-bold outline-none focus:border-emerald-500 ${item.lockedForCentric ? "cursor-copy bg-emerald-50 text-slate-950" : "bg-white"}`}
        />
        {!item.lockedForCentric && mrnMatches.length > 0 && <div className="mt-1 max-h-14 space-y-1 overflow-y-auto text-xs text-sky-900">
          <p className="font-bold">Existing item found</p>
          {mrnMatches.map(match => <button key={`${match.menuId}-${match.item.id}`} type="button" className="block text-left underline" onClick={() => setReusePanel({mode:"items", item, replaceItemId:item.id, matchMrn:item.mrn, initialSourceId:match.menuId, initialItemId:match.item.id})}>Import {match.item.label || match.item.name} from {match.menuName}</button>)}
        </div>}
      </td>
      <td className={`${builderCellClass} font-bold text-slate-700`}>
        {selectedMenu.type === "Promotion" ? (
          <input
            aria-label={`Calories for ${item.label || item.name || "item"}`}
            value={item.calories || ""}
            onChange={(event) => updateItem(item.id, { calories: event.target.value })}
            onClick={() => copyLockedField(item, item.calories, "Calories")}
            readOnly={Boolean(item.lockedForCentric)}
            placeholder="TBD"
            className={`w-full rounded-md border border-slate-300 px-2 py-1 text-xs font-bold outline-none focus:border-emerald-500 ${item.lockedForCentric ? "cursor-copy bg-emerald-50 text-slate-950" : "bg-white"}`}
          />
        ) : (
          "N/A"
        )}
      </td>
      <td className={builderCellClass}>
        <select
          aria-label={`SEA price for ${item.label || item.name || "item"}`}
          value={item.priceSelectorId || ""}
          onChange={(event) => assignItemPrice(item.id, event.target.value)}
          disabled={Boolean(item.lockedForCentric)}
          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-black text-slate-900"
        >
          <option value="">Select SEA price (star = workbook or approved no-side)</option>
          {categoryPriceOptions(itemPriceOptions, item.priceSelectorId).map((price) => (
            <option key={price.id} value={price.id}>{categoryPriceLabel(price)}</option>
          ))}
        </select>
        {item.workbookSeaPrice && item.priceReviewStatus === "Needs pricing structure match" && (
          <p className="mt-1 text-[10px] font-bold leading-3 text-amber-700">Workbook value needs pricing structure match.</p>
        )}
      </td>
      <td className={builderCellClass}>
        <select
          aria-label={`Category for ${item.label || item.name || "item"}`}
          value={item.category || ""}
          onChange={(event) => updateItem(item.id, { category: event.target.value })}
          onClick={() => copyLockedField(item, item.category, "Category")}
          disabled={Boolean(item.lockedForCentric)}
          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900 disabled:cursor-not-allowed disabled:bg-emerald-50 disabled:text-slate-950"
        >
          <option value=""></option>
          {["Food", "Beverage", "Retail"].map((category) => <option key={category} value={category}>{category}</option>)}
          {item.category && !["Food", "Beverage", "Retail"].includes(item.category) && (
            <option value={item.category}>{item.category} (Legacy value)</option>
          )}
        </select>
      </td>
      <td className={builderCellClass}>
        <select
          aria-label={`Secondary category for ${item.label || item.name || "item"}`}
          value={item.secondaryCategory || item.reportingCategorySecondary || ""}
          onChange={(event) => updateItem(item.id, { secondaryCategory: event.target.value, reportingCategorySecondary: event.target.value })}
          onClick={() => copyLockedField(item, item.secondaryCategory || item.reportingCategorySecondary, "Secondary category")}
          disabled={Boolean(item.lockedForCentric)}
          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900 disabled:cursor-not-allowed disabled:bg-emerald-50 disabled:text-slate-950"
        >
          <option value=""></option>
          {SECONDARY_CATEGORY_OPTIONS.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
          {(item.secondaryCategory || item.reportingCategorySecondary)
            && !SECONDARY_CATEGORY_OPTIONS.includes(item.secondaryCategory || item.reportingCategorySecondary) && (
              <option value={item.secondaryCategory || item.reportingCategorySecondary}>
                {item.secondaryCategory || item.reportingCategorySecondary} (Legacy value)
              </option>
            )}
        </select>
      </td>
      <td className={builderCellClass}>
        <select
          aria-label={`Vegan or vegetarian for ${item.label || item.name || "item"}`}
          value={item.dietaryPreference || ""}
          onChange={(event) => updateItem(item.id, { dietaryPreference: event.target.value })}
          disabled={Boolean(item.lockedForCentric)}
          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-bold text-slate-900 disabled:cursor-not-allowed disabled:bg-emerald-50 disabled:text-slate-950"
        >
          <option value=""></option>
          <option value="Vegan">Vegan</option>
          <option value="Vegetarian">Vegetarian</option>
        </select>
      </td>
      <td className={builderCellClass}>
        <input
          aria-label={`Scan and Pay UPC for ${item.label || item.name || "item"}`}
          value={item.scanPayUpc || ""}
          onChange={(event) => updateItem(item.id, { scanPayUpc: event.target.value })}
          onClick={() => copyLockedField(item, item.scanPayUpc, "Scan & Pay UPC")}
          readOnly={Boolean(item.lockedForCentric)}
          placeholder="UPC"
          className={`w-full rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-bold outline-none focus:border-emerald-500 ${item.lockedForCentric ? "cursor-copy bg-emerald-50 text-slate-950" : "bg-white"}`}
        />
      </td>
      <td className={builderCellClass}>
        <input
          aria-label={`Photo link for ${item.label || item.name || "item"}`}
          value={item.photoLink || ""}
          onChange={(event) => updateItem(item.id, { photoLink: event.target.value })}
          placeholder="Link to source photo"
          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold outline-none focus:border-emerald-500"
        />
      </td>
      <td className={builderCellClass}>
        <ItemAreaPrices label={item.label || item.name || "item"} locked={Boolean(item.lockedForCentric)} prices={item.areaPrices} areaOrder={areaOrder} onCopy={copyForCentric}/>
      </td>
      <td className={builderCellClass}>
        <div className="grid grid-cols-2 gap-1">
          {submenuCount > 1 && (
            <button
              type="button"
              aria-label={`Also in for ${item.label || item.name || "item"}`}
              onClick={() => setSubmenuMembershipItemId(item.id)}
              className="col-span-2 inline-flex items-center justify-center gap-1 rounded-md border border-indigo-300 bg-indigo-50 px-2 py-1.5 text-xs font-black text-indigo-900 hover:bg-indigo-100"
            >
              <ListChecks size={14} /> Also in ({membershipCount})
            </button>
          )}
          {(() => {
            const matchedGroups = matchedModifierGroupsForItemIndexed(item, modifierGroupIndex);
            const modsCount = matchedGroups.length;
            const modsReady = matchedGroups.every((group) => Boolean(group.lockedForCentric));
            const lockBlocked = !item.lockedForCentric && !modsReady;
            return (
              <>
                <button type="button" aria-label={`View modifiers Mods (${modsCount}), ${modsReady ? "all locked" : "not all locked"}`} onClick={() => openModifierDialog(item)} className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-black text-white shadow-sm ${modsReady ? "border-green-800 bg-green-700 hover:bg-green-800" : "border-red-800 bg-red-600 hover:bg-red-700"}`}>
                  <Tags size={14} /> Mods ({modsCount})
                </button>
                <button type="button" onClick={() => updateItem(item.id, { lockedForCentric: !item.lockedForCentric })} disabled={lockBlocked} title={lockBlocked ? "Lock all modifier groups for this item first" : undefined} className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-black ${item.lockedForCentric ? "border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800" : "border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100"} disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400`} aria-label={`${item.lockedForCentric ? "Unlock" : "Lock"} item ${item.label || item.name || "item"}${lockBlocked ? " (locked out until all modifier groups are locked)" : ""}`}>
                  {item.lockedForCentric ? <Lock size={14} /> : <Unlock size={14} />} {item.lockedForCentric ? "Locked" : "Lock"}
                </button>
              </>
            );
          })()}
          <button type="button" aria-label={flagged ? `Edit or clear flag for ${item.label || item.name || "item"}` : "Flag for change"} onClick={() => openFlagForItem(item)} className={`inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 text-xs font-black ${flagged ? "border-amber-600 bg-amber-500 text-white hover:bg-amber-600" : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"}`}>
            <Flag size={14} /> {flagged ? "Flagged" : "Flag"}
          </button>
          <button type="button" onClick={() => requestDelete({ type: "item", id: item.id, name: item.label || item.name || "item" })} disabled={Boolean(item.lockedForCentric)} className="inline-flex items-center justify-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs font-black text-red-800 hover:bg-red-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400" aria-label={`Delete item ${item.label || item.name || "item"}`}>
            <Trash2 size={14} /> Del
          </button>
        </div>
      </td>
    </tr>
  );
}, (before,after) => Object.keys(after).every(key => key==="item" || key==="mrnMatches" ? equalJson(before[key],after[key]) : before[key]===after[key]));

function normalizeDescription(value) {
  return String(value || "").toLowerCase();
}

function submenuMembershipModel(items = []) {
  const submenuRows = items.filter((item) => item.recordType === "divider" && item.dividerKind === "submenu");
  const submenuIds = new Set(submenuRows.map((item) => item.id));
  const primaryByItemId = new Map();
  let currentSubmenuId = "";
  items.forEach((item) => {
    if (item.recordType === "divider" && item.dividerKind === "submenu") currentSubmenuId = item.id;
    else if (item.recordType !== "divider") primaryByItemId.set(item.id, currentSubmenuId);
  });
  const membershipsForItem = (item) => [...new Set([
    primaryByItemId.get(item.id),
    ...(Array.isArray(item.additionalSubmenuIds) ? item.additionalSubmenuIds : []),
  ].filter((submenuId) => submenuIds.has(submenuId)))];
  return { submenuRows, primaryByItemId, membershipsForItem };
}

function builderRowsWithSharedMembership(items = []) {
  const model = submenuMembershipModel(items);
  const sharedBySubmenuId = new Map(model.submenuRows.map((submenu) => [submenu.id, []]));
  items.filter((item) => item.recordType !== "divider").forEach((item) => {
    const primarySubmenuId = model.primaryByItemId.get(item.id);
    model.membershipsForItem(item).forEach((submenuId) => {
      if (submenuId !== primarySubmenuId) sharedBySubmenuId.get(submenuId)?.push(item);
    });
  });
  const rows = [];
  let activeSubmenuId = "";
  const appendSharedRows = () => {
    (sharedBySubmenuId.get(activeSubmenuId) || []).forEach((item) => {
      rows.push({ ...item, _renderKey: `${item.id}-shared-${activeSubmenuId}`, _sharedTargetSubmenuId: activeSubmenuId });
    });
  };
  items.forEach((item) => {
    if (item.recordType === "divider" && item.dividerKind === "submenu") {
      appendSharedRows();
      activeSubmenuId = item.id;
    }
    rows.push(item);
  });
  appendSharedRows();
  return rows;
}

function cloneMenu(menu) {
  return {
    ...menu,
    centricMenuName: menu.centricMenuName || "",
    webtritionMasterMenuName: menu.webtritionMasterMenuName || "",
    flags: Array.isArray(menu.flags) ? menu.flags.map((flag) => ({ ...flag })) : [],
    items: (menu.items || []).map((item) => ({
      ...item,
      lockedForCentric: Boolean(item.lockedForCentric),
      secondaryCategory: item.secondaryCategory || item.reportingCategorySecondary || "",
      dietaryPreference: item.dietaryPreference || "",
      scanPayUpc: item.scanPayUpc || "",
      additionalSubmenuIds: Array.isArray(item.additionalSubmenuIds) ? [...item.additionalSubmenuIds] : [],
      areaPrices: { ...(item.areaPrices || {}) },
      modifierGroups: [...(item.modifierGroups || [])],
    })),
  };
}

function normalizeModifierClipboardSlots(slots = []) {
  return EMPTY_MODIFIER_CLIPBOARD_SLOTS.map((emptySlot, index) => {
    const slot = slots[index] || slots.find((candidate) => candidate?.id === emptySlot.id) || {};
    return {
      ...emptySlot,
      savedAt: slot.savedAt || "",
      group: slot.group ? normalizeModifierGroup(slot.group) : null,
    };
  });
}

function copyModifierGroupPayload(group = {}) {
  return {
    ...group,
    choices: (group.choices || []).map((choice) => ({ ...choice })),
  };
}

function buildFlagReportMailto({ menu = {}, flags = [], recipients = [] } = {}) {
  const timestamp = new Date().toLocaleString();
  const subject = encodeURIComponent(`SSMT flag report: ${menu.name || "Selected menu"}`);
  const flagLines = flags.length ? flags.flatMap((flag, index) => [
    `${index + 1}. ${flag.itemName || "Selected row"}`,
    `Raised by: ${flagAuthorLabel(flag)}${flag.authorEmail ? ` (${flag.authorEmail})` : ""}`,
    `Reason: ${flag.reason || "No reason selected"}`,
    `Note: ${flag.note || "No note entered."}`,
    `Flagged at: ${flag.createdAt || "Timestamp not captured"}`,
    "",
  ]) : ["No saved flags.", ""];
  const body = encodeURIComponent([
    `Timestamp: ${timestamp}`,
    `Menu: ${menu.name || "Selected menu"}`,
    `Menu type: ${menu.type || ""}`,
    `Phase: ${menu.phase || ""}`,
    `Saved item flags: ${flags.length}`,
    "",
    ...flagLines,
    "This report was generated from saved SSMT item flags.",
  ].join("\n"));
  return `mailto:${recipients.join(",")}?subject=${subject}&body=${body}`;
}

function workspaceSharedSignature(workspace = {}) {
  return JSON.stringify({
    menus: workspace.menus || [],
    priceBook: workspace.priceBook || [],
    plannedPriceBook: workspace.plannedPriceBook || null,
    priceBookArchives: workspace.priceBookArchives || [],
    priceBookEffectiveFrom: workspace.priceBookEffectiveFrom || "",
    modifierGroups: workspace.modifierGroups || [],
    modifierClipboardSlots: workspace.modifierClipboardSlots || [],
    deletedMenuKeys: workspace.deletedMenuKeys || [],
    seedMenuTypeCorrectionsApplied: Boolean(workspace.seedMenuTypeCorrectionsApplied),
  });
}

function clonePriceBook(priceBook = []) {
  return priceBook.map((price) => ({ ...price, areas: { ...(price.areas || {}) } }));
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function pricingCountdown(effectiveDate) {
  const today = new Date(`${localDateKey()}T00:00:00`);
  const launch = new Date(`${effectiveDate}T00:00:00`);
  const days = Math.max(0, Math.ceil((launch - today) / 86400000));
  return days === 0 ? "activates today" : `${days} day${days === 1 ? "" : "s"} until launch`;
}

function menuKey(menu = {}) {
  return String(menu.name || menu.id || "").trim().replace(/^amz:\s*/i, "").toLowerCase();
}

function mergeWorkspaceMenusWithSeed(workspaceMenus = [], seedMenus = [], { applySeedTypes = false, deletedMenuKeys = [] } = {}) {
  const deletedKeys = new Set(deletedMenuKeys);
  const merged = [];
  const seen = new Set();
  const seedByKey = new Map(seedMenus.map((menu) => [menuKey(menu), menu]));

  for (const menu of workspaceMenus) {
    const key = menuKey(menu);
    if (!key || seen.has(key) || deletedKeys.has(key)) continue;
    seen.add(key);
    const seedMenu = seedByKey.get(key);
    merged.push(applySeedTypes && seedMenu?.type ? { ...menu, type: seedMenu.type } : menu);
  }

  for (const menu of seedMenus) {
    const key = menuKey(menu);
    if (!key || seen.has(key) || deletedKeys.has(key)) continue;
    seen.add(key);
    merged.push(menu);
  }

  return merged;
}

function metricValue(value) {
  return Number(value || 0).toLocaleString();
}

function blankAreaPrices(areaOrder = []) {
  return Object.fromEntries(areaOrder.map((area) => [area, ""]));
}

function tierAreas(areaOrder = [], tier1Price = "", tier2Price = "") {
  return Object.fromEntries(areaOrder.map((area) => [area, TIER_2_AREAS.has(area) ? tier2Price : tier1Price]));
}

function normalizePricingRow(price = {}, areaOrder = []) {
  if (!price.tierPricing) return price;
  const tier1Price = price.tier1Price ?? price.areas?.SEA ?? "";
  const tier2Price = price.tier2Price ?? price.areas?.AUS ?? "";
  return { ...price, tierPricing: true, tier1Price, tier2Price, areas: tierAreas(areaOrder, tier1Price, tier2Price) };
}

function findPriceRow(priceBook, priceId) {
  return priceBook.find((row) => row.id === priceId) || null;
}

function priceNumber(value) {
  const number = Number.parseFloat(String(value || "").replace(/[$,]/g, ""));
  return Number.isFinite(number) ? number : -1;
}

function priceSelectorLabel(seaPrice, category) {
  const numericPrice = Number.parseFloat(String(seaPrice || "").replace(/[$,]/g, ""));
  const displayPrice = Number.isFinite(numericPrice) ? `$${numericPrice.toFixed(2)}` : String(seaPrice || "").trim();
  const cleanCategory = String(category || "Pricing row").trim().replace(/^(?:\$?\d+(?:\.\d{1,2})?\s*)+(?:-\s*)/, "");
  return `${displayPrice} - ${cleanCategory || "Pricing row"}`;
}

function rowSeaPrice(price = {}) {
  const storedPrice = price.areas?.SEA || price.seaPrice || price.price;
  if (storedPrice) return storedPrice;
  return String(price.selectorLabel || "").match(/^\s*\$?\d+(?:\.\d+)?/)?.[0] || "";
}

function comparePricesHighToLow(a, b) {
  const byValue = priceNumber(rowSeaPrice(b)) - priceNumber(rowSeaPrice(a));
  if (byValue !== 0) return byValue;
  return String(a.selectorLabel || a.category || "").localeCompare(String(b.selectorLabel || b.category || ""), undefined, { sensitivity: "base" });
}

function comparePricesLowToHigh(a, b) {
  const byValue = priceNumber(rowSeaPrice(a)) - priceNumber(rowSeaPrice(b));
  if (byValue !== 0) return byValue;
  return String(a.selectorLabel || a.category || "").localeCompare(String(b.selectorLabel || b.category || ""), undefined, { sensitivity: "base" });
}

function sortPricesForItemSelector(priceBook = []) {
  return [...priceBook].sort((a, b) => {
    if (Boolean(a.modifierOnly) !== Boolean(b.modifierOnly)) return a.modifierOnly ? 1 : -1;
    return comparePricesHighToLow(a, b);
  });
}

function sortPricesForModifierSelector(priceBook = []) {
  return [...priceBook].sort((a, b) => {
    if (Boolean(a.modifierOnly) !== Boolean(b.modifierOnly)) return a.modifierOnly ? -1 : 1;
    return comparePricesLowToHigh(a, b);
  });
}

function matchedModifierGroupsForItem(item = {}, modifierGroups = []) {
  if (!Array.isArray(modifierGroups)) return [];
  const refs = Array.isArray(item.modifierGroups) ? item.modifierGroups : [];
  return modifierGroups
    .filter((group) => refs.some((ref) => modifierGroupMatchesItemRef(group, ref)));
}

// Building the item-row Mods badge/gate by filtering the full modifierGroups array per item
// is O(items x modifierGroups) and gets slow once modifierGroups grows into the hundreds (a
// large menu's items table was re-scanning all of them on every keystroke). This index turns
// each item's lookup into O(refs), where refs is the item's own small modifierGroups list.
function buildModifierGroupIndex(modifierGroups = []) {
  const byId = new Map();
  const byName = new Map();
  for (const group of modifierGroups) {
    if (group?.id) byId.set(group.id, group);
    const name = String(group?.name || "").trim().toLowerCase();
    if (name && !group.independentCopy) byName.set(name, group);
  }
  return { byId, byName };
}

function matchedModifierGroupsForItemIndexed(item = {}, index = { byId: new Map(), byName: new Map() }) {
  const refs = Array.isArray(item.modifierGroups) ? item.modifierGroups : [];
  const matched = [];
  const seen = new Set();
  for (const ref of refs) {
    const cleanRef = String(ref || "").trim();
    if (!cleanRef) continue;
    const group = index.byId.get(cleanRef) || index.byName.get(cleanRef.toLowerCase());
    if (group && !seen.has(group)) {
      seen.add(group);
      matched.push(group);
    }
  }
  return matched;
}

function modifierGroupMatchesItemRef(group = {}, ref = "") {
  const cleanRef = String(ref || "").trim();
  if (!cleanRef) return false;
  // Fresh groups are linked to items by id (addModifierGroup / paste), so id is the
  // reliable key. Legacy free-text refs only count when they match a group name exactly.
  // Substring matching was removed: it silently attached template-artifact groups
  // (names like "2", "NO", "1", "Forced/Add/Remove?") to unrelated items, inflating the
  // Mods count against groups that were never really authored for that item.
  if (group.id === cleanRef) return true;
  if (group.independentCopy) return false;
  const groupName = String(group.name || "").trim().toLowerCase();
  const refName = cleanRef.toLowerCase();
  return groupName !== "" && groupName === refName;
}

function modifierTypeForGroup(group = {}) {
  const rawType = group.modifierType || group.type;
  if (MODIFIER_TYPES.includes(rawType)) return rawType;
  const name = String(group.name || "").toLowerCase();
  if (name.includes("remove")) return "Remove";
  if (name.includes("force")) return "Force";
  return "Addition";
}

function normalizeModifierChoice(choice = {}, areaOrder = [], priceBook = []) {
  const priceSelectorId = choice.priceSelectorId || "";
  const priceRow = findPriceRow(priceBook, priceSelectorId);
  return {
    ...choice,
    label: normalizeDescription(choice.label || choice.name || ""),
    description: normalizeDescription(choice.description || ""),
    mrn: choice.mrn || "",
    calories: choice.calories || "",
    priceSelectorId,
    price: choice.price ?? priceRow?.areas?.SEA ?? choice.priceSelector ?? "",
    areaPrices: choice.areaPrices || priceRow?.areas || blankAreaPrices(areaOrder),
  };
}

function normalizeModifierGroup(group = {}, areaOrder = [], priceBook = []) {
  return {
    ...group,
    lockedForCentric: Boolean(group.lockedForCentric),
    modifierType: modifierTypeForGroup(group),
    choices: (group.choices || []).map((choice) => normalizeModifierChoice(choice, areaOrder, priceBook)),
  };
}

function slugify(value) {
  return String(value || "menu").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "menu";
}

function activeDatesRequired(type) {
  return ACTIVE_DATE_MENU_TYPES.includes(type);
}

const menuNameCollator = new Intl.Collator(undefined, { sensitivity: "base" });
function compareMenuNames(a, b) {
  return menuNameCollator.compare(String(a.name || ""), String(b.name || ""));
}

function groupMenusByType(menus = [], showHidden = false) {
  const isHibernated = (menu) => menu.hidden || menuIsAutoHibernated(menu);
  const activeMenus = menus.filter((menu) => !isHibernated(menu) && menu.type !== "Menu Library");
  const groups = MENU_TYPE_ORDER.map((type) => ({
    type,
    ...MENU_TYPE_STYLES[type],
    menus: activeMenus.filter((menu) => menu.type === type).sort(compareMenuNames),
  }));
  const knownTypes = new Set(MENU_TYPE_ORDER);
  const otherMenus = activeMenus.filter((menu) => !knownTypes.has(menu.type)).sort(compareMenuNames);
  if (otherMenus.length) {
    groups.push({
      type: "Other",
      label: "Other",
      groupClass: "border-slate-300 bg-slate-50",
      badgeClass: "bg-slate-700 text-white",
      itemClass: "hover:border-slate-400 hover:bg-slate-100",
      menus: otherMenus,
    });
  }
  // Hibernated/expired menus collect in a separate on-demand bucket, shown only
  // when "Show hibernated" is on. They no longer bleed into their type buckets.
  if (showHidden) {
    const hibernatedMenus = menus.filter((menu) => menu.type !== "Menu Library" && isHibernated(menu)).sort(compareMenuNames);
    groups.push({
      type: "Hibernated",
      label: "Hibernated",
      groupClass: "border-slate-400 bg-slate-200/70",
      badgeClass: "bg-slate-800 text-white",
      itemClass: "border-slate-200 hover:border-slate-500 hover:bg-slate-100",
      menus: hibernatedMenus,
    });
  }
  return groups;
}

function mergeMenuTypes(menuTypes = []) {
  return [...new Set([...menuTypes, ...DEFAULT_MENU_TYPES])];
}

function menuIsVisible(menu, showHidden) {
  return showHidden || (!menu.hidden && !menuIsAutoHibernated(menu));
}

function createBlankItem(menuId, areaOrder, index = 1) {
  return {
    reviewBasis: {source:"new"},
    id: `${menuId}-item-${Date.now()}-${index}`,
    label: "NEW ITEM",
    name: "NEW ITEM",
    description: "",
    mrn: "",
    photoLink: "",
    category: "",
    fohColumn: "",
    secondaryCategory: "",
    dietaryPreference: "",
    scanPayUpc: "",
    brandMenu: "",
    calories: "",
    priceSelectorId: "",
    seaPrice: "",
    workbookSeaPrice: "",
    priceReviewStatus: "Unpriced",
    areaPrices: blankAreaPrices(areaOrder),
    modifierGroups: [],
    additionalSubmenuIds: [],
    lockedForCentric: false,
  };
}

function createMenuRecord(name, type, areaOrder) {
  const menuId = `menu-${slugify(name)}-${globalThis.crypto.randomUUID()}`;
  return {
    id: menuId,
    name,
    centricMenuName: "",
    webtritionMasterMenuName: "",
    reviewTrackingVersion: 1,
    createdAt: new Date().toISOString(),
    stations: [],
    sourceSheet: "Created in SSMT",
    includeReason: "Created in SSMT",
    type,
    phase: "Culinary draft",
    status: "Draft",
    activeStart: "",
    activeEnd: "",
    promotionSchedule: { mode: "date-range", weekdays: [], skippedDates: [] },
    completedAt: "",
    editSignal: false,
    flags: [],
    downstreamEligibleAfter: "IT complete",
    items: [createBlankItem(menuId, areaOrder, 1)],
  };
}

function createDivider(menuId, dividerKind = "category") {
  return {
    id: `${menuId}-divider-${Date.now()}`,
    recordType: "divider",
    dividerKind,
    title: dividerKind === "submenu" ? "New sub menu" : "New divider",
  };
}

function createBlankModifierChoice(groupId, areaOrder, index = 1) {
  return {
    priceDefault: true,
    mrnDefault: true,
    id: `${groupId}-choice-${Date.now()}-${index}`,
    label: "",
    description: "",
    mrn: "",
    calories: "",
    priceSelectorId: "",
    price: "",
    areaPrices: blankAreaPrices(areaOrder),
  };
}

function createBlankModifierGroup(item, areaOrder) {
  const groupId = `modifier-custom-${Date.now()}`;
  return {
    id: groupId,
    name: "New modifier group",
    defaultFields: {name:true,minQty:true,maxQty:true},
    modifierType: "Custom",
    sourceSheet: "Created in SSMT",
    menuName: item?.menuName || "Created in SSMT",
    minQty: "0",
    maxQty: "2",
    lockedForCentric: false,
    copyBehavior: "Independent app-side modifier group",
    choices: [createBlankModifierChoice(groupId, areaOrder, 1)],
  };
}

function SsmtEditor({ onBackToPlatform, onOpenSmartsheetHealth, accountMember, onOpenUserAdmin,sessionGuard }) {
  const sameDisplayedWorkspace = useMemo(() => createImmutableWorkspaceComparator(), []);
  const [activeStationId,setActiveStationId] = useState("");
  const [rotationWeek,setRotationWeek] = useState(0);
  const [cleanReview,setCleanReview] = useState(false);
  const [showDraftRecovery,setShowDraftRecovery] = useState(false);
  const [builderQuery,setBuilderQuery] = useState('');
  const [showHibernated,setShowHibernated] = useState(false);
  const [reusePanel, setReusePanel] = useState(null);
  const [sidesPreview, setSidesPreview] = useState(null);
  const [newFixyDesignation, setNewFixyDesignation] = useState("");
  const accountMode = Boolean(accountMember);
  const saveInFlightRef = useRef(false);
  const saveRequestedRef = useRef(false);
  const mountedRef = useRef(true);
  const accountRevisionRef = useRef("");
  const quietSessionRef = useRef(null);
  const draftProtectedRef=useRef(false);
  const [showSaveConflict,setShowSaveConflict]=useState(false);
  const [loadError,setLoadError]=useState("");
  const [loadRecovery,setLoadRecovery]=useState("");
  const [deviceDraftBlocked,setDeviceDraftBlocked]=useState(false);
  const retryStateRef=useRef({attempt:0,timer:null});
  useEffect(()=>()=>{clearTimeout(retryStateRef.current.timer);void quietSessionRef.current?.close();},[]);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const latestWorkspaceRef = useRef(null);
  const loadedWorkspaceRef = useRef({});
  const conflictRef = useRef(false);
  const [ssmtData, setSsmtData] = useState(EMPTY_SSMT_DATA);
  const [dataStatus, setDataStatus] = useState("loading");
  const [passcode, setPasscode] = useState("");
  const [passcodeError, setPasscodeError] = useState("");
  const [unlocked, setUnlocked] = useState(() => {
    if (accountMember) return true;
    if (typeof window === "undefined") return false;
    return window.sessionStorage.getItem(UNLOCKED_KEY) === "true";
  });
  const [activeView, setActiveView] = useState(accountMember ? "menus" : "home");
  const [experiencePreview, setExperiencePreview] = useState(false);
  const canPreviewExperience = accountMember?.isAdmin === true && accountMember?.role === "Chef" && accountMember?.email?.toLowerCase() === "tyler.leiss@compass-usa.com";
  const showItDietaryNames = accountMember?.role === "IT";
  useEffect(() => { setExperiencePreview(false); }, [activeView]);
  const [menus, setMenus] = useState([]);
  const [showCentricIds, setShowCentricIds] = useState(false);
  const [selectedMenuId, setSelectedMenuId] = useState("");
  const [deletedMenuKeys, setDeletedMenuKeys] = useState([]);
  const [selectedPriceId, setSelectedPriceId] = useState("");
  const [search, setSearch] = useState("");
  const [menuBucket, setMenuBucket] = useState("all");
  const [newMenuName, setNewMenuName] = useState("");
  const [newMenuType, setNewMenuType] = useState("Core");
  const [newMenuNotice, setNewMenuNotice] = useState("");
  const [isCreatingMenu, setIsCreatingMenu] = useState(false);
  const isCreatingMenuRef = useRef(false);
  const [newPriceCategory, setNewPriceCategory] = useState("");
  const [newPriceSea, setNewPriceSea] = useState("");
  const [newPriceModifierOnly, setNewPriceModifierOnly] = useState(false);
  const [pricingPlanMode, setPricingPlanMode] = useState(false);
  const [showPriceArchives, setShowPriceArchives] = useState(false);
  const [showHiddenMenus, setShowHiddenMenus] = useState(false);
  const [modifierDialog, setModifierDialog] = useState(null);
  const [flagDialog, setFlagDialog] = useState(null);
  const [flagActionDialog, setFlagActionDialog] = useState(null);
  const [deleteRequest, setDeleteRequest] = useState(null);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deletePriceId, setDeletePriceId] = useState("");
  const [replacementPriceId, setReplacementPriceId] = useState("");
  useEffect(() => { setReplacementPriceId(""); }, [deletePriceId]);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [flagReason, setFlagReason] = useState("Description correction");
  const [flagNote, setFlagNote] = useState("");
  const [reportedFlag, setReportedFlag] = useState(null);
  const [showFlags, setShowFlags] = useState(false);
  const [immediateSaveRequest, setImmediateSaveRequest] = useState(0);
  const phaseSavePendingRef = useRef(false);
  const [clearFlagsPrompt, setClearFlagsPrompt] = useState(false);
  const [copiedModifierNotice, setCopiedModifierNotice] = useState("");
  const [ticketForm, setTicketForm] = useState(null);
  const [copiedFieldNotice, setCopiedFieldNotice] = useState("");
  const [modifierClipboardSlots, setModifierClipboardSlots] = useState(EMPTY_MODIFIER_CLIPBOARD_SLOTS);
  const [phaseBlocker, setPhaseBlocker] = useState("");
  const [menuNameEditing, setMenuNameEditing] = useState(false);
  const [submenuMembershipItemId, setSubmenuMembershipItemId] = useState("");
  const [newSkippedPromotionDate, setNewSkippedPromotionDate] = useState("");
  const draggedRowIdRef = useRef("");
  const draggedModifierGroupIdRef = useRef("");
  const [workspaceSync, setWorkspaceSync] = useState({
    state: "loading",
    source: "local",
    message: "Loading SSMT workspace...",
  });
  const [lastSavedAt, setLastSavedAt] = useState("");
  const workspaceLoadedRef = useRef(false);
  const skipInitialSharedSaveRef = useRef(true);
  const lastSharedSaveSignatureRef = useRef("");
  const pendingSharedSaveTimersRef = useRef({ debounce: null, save: null });
  const modifierClipboard = modifierClipboardSlots.find((slot) => slot.group)?.group || null;

  const buildWorkspaceSnapshot = (overrides = {}) => ({
    ...loadedWorkspaceRef.current,
    menus,
    deletedMenuKeys,
    priceBook: ssmtData.priceBook,
    priceBookEffectiveFrom: ssmtData.priceBookEffectiveFrom || "",
    plannedPriceBook: ssmtData.plannedPriceBook || null,
    priceBookArchives: ssmtData.priceBookArchives || [],
    modifierGroups: ssmtData.modifierGroups,
    modifierClipboardSlots,
    selectedMenuId,
    seedMenuTypeCorrectionsApplied: accountMode ? loadedWorkspaceRef.current.seedMenuTypeCorrectionsApplied : true,
    updatedAt: new Date().toISOString(),
    ...overrides,
  });

  latestWorkspaceRef.current = buildWorkspaceSnapshot();
  const applyQuietWorkspace = workspace => {
    loadedWorkspaceRef.current=workspace;
    latestWorkspaceRef.current=workspace;
    setMenus(workspace.menus);
    setDeletedMenuKeys(workspace.deletedMenuKeys || []);
    setModifierClipboardSlots(normalizeModifierClipboardSlots(workspace.modifierClipboardSlots));
    setSsmtData(current=>({...current,priceBook:workspace.priceBook || [],priceBookEffectiveFrom:workspace.priceBookEffectiveFrom || "",plannedPriceBook:workspace.plannedPriceBook || null,priceBookArchives:workspace.priceBookArchives || [],modifierGroups:workspace.modifierGroups || []}));
  };
  const saveSettledRef=useRef(Promise.resolve());
  const manualSaveWorkspace = async (label = "SSMT workspace",sessionPermit=null) => {
    if(accountMode&&((sessionPermit!==null&&!sessionGuard?.isProtectionValid(sessionPermit))||(sessionGuard?.blocked&&!sessionGuard?.isProtectionValid(sessionPermit))))return false;
    if (dataStatus !== "ready" || !mountedRef.current || conflictRef.current) return false;
    if (saveInFlightRef.current) { saveRequestedRef.current = true; return false; }
    const timers = pendingSharedSaveTimersRef.current;
    if (timers.debounce) window.clearTimeout(timers.debounce);
    if (timers.save) window.clearTimeout(timers.save);
    saveInFlightRef.current = true;
    let settleSave;saveSettledRef.current=new Promise(resolve=>{settleSave=resolve;});
    const workspace = latestWorkspaceRef.current;
    const submittedSignature = workspaceSharedSignature(workspace);
    if (!accountMode) writeLocalStorageJson(WORKSPACE_STORAGE_KEY, workspace, { clearOnQuota: true });
    setWorkspaceSync(current => ({...current,state:"saving",message:`Saving ${label} now...`}));
    let saved = false;
    try {
      const quiet=quietSessionRef.current;
      if(quiet){
        await quiet.edit(workspace);
        if(quiet.conflict){setShowSaveConflict(true);throw Object.assign(new Error("Choose between the competing changes. Both versions are protected."),{status:409});}
        const result=await quiet.save();
        if(result.busy)return false;
        accountRevisionRef.current=quiet.revision;
        lastSharedSaveSignatureRef.current=workspaceSharedSignature(quiet.base);
        applyQuietWorkspace(result.workspace);
        setLastSavedAt(result.committedAt || quiet.base.updatedAt || "");
        draftProtectedRef.current=true;
        const pending=quiet.dirty;
        setWorkspaceSync({state:pending?"local":"synced",source:"supabase",message:pending?"Newer changes are protected and waiting to save.":"Your latest changes are saved."});
        retryStateRef.current.attempt=0;
        saved=!pending;
        return saved;
      }
      const result = await saveSsmtWorkspaceToSharedStorage(workspace, {accounts:accountMode,revision:accountRevisionRef.current,expectedIdentity:accountMember?{id:accountMember.id,role:accountMember.role,isAdmin:accountMember.isAdmin}:null});
      if (accountMode) accountRevisionRef.current = result.revision;
      lastSharedSaveSignatureRef.current = submittedSignature;
      setLastSavedAt(workspace.updatedAt);
      const newer=workspaceSharedSignature(latestWorkspaceRef.current)!==submittedSignature;
      setWorkspaceSync({state:newer?"local":"synced",source:result.source || "supabase",message:newer?"Newer changes are waiting to save.":`Shared SSMT workspace saved from ${label}.`});
      saved = true;
      return true;
    } catch (error) {
      if (error.status === 409 && !quietSessionRef.current) conflictRef.current = true;
      if(quietSessionRef.current){
        if(error.draftProtectionFailed)draftProtectedRef.current=false;
        if(quietSessionRef.current.conflict)setShowSaveConflict(true);
        const transient=!error.status||[408,429,500,502,503,504].includes(error.status);
        const retry=retryStateRef.current;
        if(transient&&retry.attempt<5&&!sessionGuard?.blocked){clearTimeout(retry.timer);retry.timer=setTimeout(()=>{retry.attempt++;void periodicSaveRef.current?.();},Math.min(60000,2000*2**retry.attempt)+Math.random()*500);}
        setWorkspaceSync({state:"fallback",source:"unsaved",message:error.draftProtectionFailed?"Automatic draft protection failed. Keep this tab open and download a private draft.":error.status===409?"Some changes need your choice. Both versions are protected.":`${error.message || "Save not yet confirmed."} ${draftProtectedRef.current?"Your draft is protected on this device.":"Keep this tab open until draft protection is confirmed."}`});
        return false;
      }
      if(error.status===403&&accountMode)window.dispatchEvent(new CustomEvent("ssmt-session-recheck"));
      setWorkspaceSync({state:"fallback",source:accountMode?"unsaved":"local",message:`${error.message || "Shared save failed."} ${accountMode ? "Your unsaved draft remains in this tab. Copy your changes before reloading or signing out." : "This browser kept a local cache; press Save again after recovery."}`});
      return false;
    } finally {
      saveInFlightRef.current = false;
      settleSave();
      if (saved && !sessionGuard?.blocked && mountedRef.current && !conflictRef.current && saveRequestedRef.current) {
        timers.save = window.setTimeout(()=>manualSaveWorkspace("pending edits"),1000);
      }
      saveRequestedRef.current = false;
    }
  };

  const immediateSaveRef = useRef(null);
  immediateSaveRef.current = manualSaveWorkspace;
  useEffect(() => {
    if (!immediateSaveRequest) return;
    let cancelled = false;
    const save = async () => {
      // Wait for a prior response, then read the latest rendered workspace.
      if (saveInFlightRef.current) await saveSettledRef.current;
      if (cancelled || !mountedRef.current) return;
      try { await immediateSaveRef.current("menu changes"); }
      finally { phaseSavePendingRef.current = false; }
    };
    void save();
    return () => { cancelled = true; };
  }, [immediateSaveRequest]);
  const requestImmediateSave = () => setImmediateSaveRequest(value => value + 1);

  // Use the current editor state without restarting the interval after every edit.
  const periodicSaveRef = useRef(null);
  periodicSaveRef.current = () => {
    if (!workspaceLoadedRef.current || saveInFlightRef.current || conflictRef.current) return;
    if(quietSessionRef.current){if(!quietSessionRef.current.conflict)void manualSaveWorkspace("two-minute autosave");return;}
    if (workspaceSharedSignature(latestWorkspaceRef.current) !== lastSharedSaveSignatureRef.current) {
      void manualSaveWorkspace("two-minute autosave");
    }
  };
  useEffect(() => {
    if (dataStatus !== "ready") return undefined;
    const timer = window.setInterval(() => periodicSaveRef.current(), AUTO_SHARED_SAVE_DELAY_MS);
    return () => window.clearInterval(timer);
  }, [dataStatus]);
  useEffect(()=>{
    const resume=()=>{retryStateRef.current.attempt=0;periodicSaveRef.current?.();};
    window.addEventListener("online",resume);
    return()=>window.removeEventListener("online",resume);
  },[]);

  const recoveryBridgeRef=useRef(null);
  recoveryBridgeRef.current={
   location:()=>({screen:activeView,menuId:activeView==='editor'?selectedMenuId:''}),
   menuName:id=>latestWorkspaceRef.current.menus?.find(menu=>menu.id===id)?.name||'',
   info:()=>({loaded:dataStatus==="ready",dirty:workspaceSharedSignature(latestWorkspaceRef.current)!==lastSharedSaveSignatureRef.current,inFlight:saveInFlightRef.current,name:latestWorkspaceRef.current.menus?.find(m=>m.id===latestWorkspaceRef.current.selectedMenuId)?.name||"Menu",lastSavedAt}),
   save:async(permit=null)=>{if(saveInFlightRef.current)await saveSettledRef.current;if((permit!==null&&!sessionGuard?.isProtectionValid(permit))||(sessionGuard?.blocked&&!sessionGuard?.isProtectionValid(permit)))return false;if(workspaceSharedSignature(latestWorkspaceRef.current)===lastSharedSaveSignatureRef.current)return true;return manualSaveWorkspace("session protection",permit);},
   download:()=>{const quiet=quietSessionRef.current;const content={format:"ssmt-private-unsaved-draft-v1",ownerId:accountMember?.id,baseRevision:accountRevisionRef.current,exportedAt:new Date().toISOString(),workspace:latestWorkspaceRef.current,...(quiet?{base:quiet.base,pending:quiet.pending,recoveryConflicts:quiet.recoveryConflicts,resolvedDrafts:quiet.resolvedDrafts}:{})};const url=URL.createObjectURL(new Blob([JSON.stringify(content,null,2)],{type:"application/json"}));const link=document.createElement("a");link.href=url;link.download=`SSMT_PRIVATE_DRAFT_${Date.now()}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return link.download;}
  };
  useEffect(()=>{if(!sessionGuard)return;return sessionGuard.register({location:()=>recoveryBridgeRef.current.location(),menuName:id=>recoveryBridgeRef.current.menuName(id),info:()=>recoveryBridgeRef.current.info(),save:permit=>recoveryBridgeRef.current.save(permit),download:()=>recoveryBridgeRef.current.download()});},[sessionGuard]);

  useEffect(() => {
    let cancelled = false;
    let loading = false, retryTimer = null, attempt = 0, retryable = false;
    const readForLoad = async read => {
      try { return await read(); }
      catch(error) { error.workspaceReadFailure = true; throw error; }
    };
    const resumeLoad = () => {
      if (!cancelled && retryable && !loading && !workspaceLoadedRef.current) {
        clearTimeout(retryTimer);
        void loadSeedData();
      }
    };
    async function loadSeedData() {
      if (cancelled || loading || workspaceLoadedRef.current) return;
      loading = true;
      try {
        const payload = await readForLoad(async()=>{
          const response = await fetch("/data/ssmtSeedData.json", {signal: AbortSignal.timeout(25000)});
          if (!response.ok) throw Object.assign(new Error("SSMT seed data could not be loaded."),{status:response.status});
          return response.json();
        });
        if (cancelled) return;
        const stored = readLocalStorageJson(WORKSPACE_STORAGE_KEY, null);
        let sharedWorkspace = null;
        try {
          const shared = await readForLoad(()=>loadSsmtWorkspaceFromSharedStorage({ accounts: accountMode }));
          if (cancelled) return;
          sharedWorkspace = shared.workspace;
          let pausedDraft=false;
          if(accountMode){
            const expectedIdentity={id:accountMember.id,role:accountMember.role,isAdmin:accountMember.isAdmin};
            const journal=await openDraftJournal(expectedIdentity,{onlyExisting:!shared.quietSave});
            if(cancelled){await journal?.close();return;}
            let pendingDraft;
            try{pendingDraft=journal?.recovered.some(row=>row.pending||row.recoveryConflicts?.length||!row.base||!row.draft||diffWorkspace(row.base,row.draft).length);}
            catch(error){await journal?.close();throw error;}
            if(journal&&(shared.quietSave||pendingDraft)){
            const quiet=new QuietSaveSession({identity:expectedIdentity,journal,request:pending=>{const {submitted,...body}=pending;return ssmtRequest("command",body);},reload:()=>loadSsmtWorkspaceFromSharedStorage({accounts:true})});
            quietSessionRef.current=quiet;
            pausedDraft=!shared.quietSave;
            sharedWorkspace=pausedDraft?await quiet.initializeOffline():await quiet.initialize(shared.workspace,shared.revision);
            if(cancelled){await quiet.close();return;}
            draftProtectedRef.current=true;
            if(quiet.conflict)setShowSaveConflict(true);
            }else await journal?.close();
          }
          setLastSavedAt(sharedWorkspace?.updatedAt || "");
          if (accountMode) accountRevisionRef.current = quietSessionRef.current?.revision || shared.revision;
          setWorkspaceSync(sharedWorkspace ? {
            state: pausedDraft ? "fallback" : "synced",
            source: shared.source || "supabase",
            message: pausedDraft ? "Saving is paused. Your pending edits are protected on this device." : "Loaded shared SSMT workspace.",
          } : {
            state: "local",
            source: shared.source || "supabase",
            message: "No shared SSMT workspace yet. Saving will create it.",
          });
        } catch (error) {
          if (cancelled) return;
          if (accountMode){
            if(error.deviceDraftBlocked||quietSessionRef.current||[401,403].includes(error.status))throw error;
            const expectedIdentity={id:accountMember.id,role:accountMember.role,isAdmin:accountMember.isAdmin};
            const journal=await openDraftJournal(expectedIdentity);
            if(cancelled){await journal.close();return;}
            // A first visit has no offline draft. Release its locks before
            // retrying the original read, without creating a save session.
            if(!journal.recovered.length){await journal.close();throw error;}
            const quiet=new QuietSaveSession({identity:expectedIdentity,journal,request:pending=>{const {submitted,...body}=pending;return ssmtRequest("command",body);},reload:()=>loadSsmtWorkspaceFromSharedStorage({accounts:true})});
            quietSessionRef.current=quiet;
            sharedWorkspace=await quiet.initializeOffline();
            if(cancelled){await quiet.close();return;}
            accountRevisionRef.current=quiet.revision;
            draftProtectedRef.current=true;
            setWorkspaceSync({state:"fallback",source:"unsaved",message:"Offline. Your draft is protected on this device and will sync after reconnecting."});
          }else setWorkspaceSync({
            state: "fallback",
            source: "local",
            message: `${error.message || "Shared SSMT workspace unavailable."} Using this browser's saved SSMT cache.`,
          });
        }
        if (accountMode && !sharedWorkspace) throw new Error("Shared workspace is unavailable.");
        const rawWorkspace = sharedWorkspace || stored || {};
        loadedWorkspaceRef.current = rawWorkspace;
        const workspace = accountMember?.role === "Experience" ? rawWorkspace : activateDuePricing(rawWorkspace);
        const pricingActivated = Boolean(rawWorkspace.plannedPriceBook && !workspace.plannedPriceBook);
        const storedMenus = Array.isArray(workspace.menus)
          ? (accountMode ? workspace.menus : mergeWorkspaceMenusWithSeed(workspace.menus, payload.menus, { applySeedTypes: !workspace.seedMenuTypeCorrectionsApplied, deletedMenuKeys: workspace.deletedMenuKeys || [] }))
          : payload.menus;
        const storedPriceBook = Array.isArray(workspace.priceBook) ? workspace.priceBook : payload.priceBook;
        const storedModifierGroups = Array.isArray(workspace.modifierGroups) && workspace.modifierGroups.length ? workspace.modifierGroups : payload.modifierGroups;
        const priceBook = accountMode ? workspace.priceBook || [] : storedPriceBook.map((price) => normalizePricingRow(price, payload.areaOrder));
        const modifierGroups = accountMode ? workspace.modifierGroups : storedModifierGroups.map((group) => normalizeModifierGroup(group, payload.areaOrder, priceBook));
        const clipboardSlots = normalizeModifierClipboardSlots(workspace.modifierClipboardSlots);
        lastSharedSaveSignatureRef.current = workspaceSharedSignature(quietSessionRef.current?.base || {
          menus: storedMenus,
          priceBook,
          priceBookEffectiveFrom: workspace.priceBookEffectiveFrom || "",
          plannedPriceBook: workspace.plannedPriceBook || null,
          priceBookArchives: workspace.priceBookArchives || [],
          modifierGroups,
          modifierClipboardSlots: clipboardSlots,
          deletedMenuKeys: workspace.deletedMenuKeys || [],
          seedMenuTypeCorrectionsApplied: accountMode ? workspace.seedMenuTypeCorrectionsApplied : true,
        });
        setSsmtData({
          ...payload,
          menuTypes: mergeMenuTypes(payload.menuTypes),
          priceBook,
          priceBookEffectiveFrom: workspace.priceBookEffectiveFrom || "",
          plannedPriceBook: workspace.plannedPriceBook || null,
          priceBookArchives: workspace.priceBookArchives || [],
          modifierGroups,
        });
        setMenus((current) => current.length ? current : accountMode ? structuredClone(storedMenus) : storedMenus.map(cloneMenu));
        setDeletedMenuKeys(Array.isArray(workspace.deletedMenuKeys) ? workspace.deletedMenuKeys : []);
        setModifierClipboardSlots(clipboardSlots);
        setSelectedMenuId((current) => current || (storedMenus.some((menu) => menu.id === workspace.selectedMenuId) ? workspace.selectedMenuId : storedMenus[0]?.id || ""));
        setSelectedPriceId((current) => current || payload.priceBook[0]?.id || "");
        setNewMenuType(mergeMenuTypes(payload.menuTypes)[0] || "Core");
        workspaceLoadedRef.current = true;
        skipInitialSharedSaveRef.current = !pricingActivated;
        retryable = false;
        setLoadRecovery("");
        setLoadError("");
        setDataStatus("ready");
      } catch(error) {
        if (!cancelled){
          // Do not restart recovered sessions or bypass access denial.
          retryable = error.workspaceReadFailure === true && !quietSessionRef.current && (!error.status || error.status === 408 || error.status === 429 || error.status >= 500);
          setLoadError(error.message || "Shared workspace could not be loaded.");
          setDeviceDraftBlocked(error.deviceDraftBlocked===true&&!quietSessionRef.current);
          setLoadRecovery(retryable ? "retrying" : [401,403].includes(error.status) ? "access" : "blocked");
          setDataStatus("error");
          if(retryable)retryTimer=window.setTimeout(resumeLoad,Math.min(30000,2000*2**Math.min(attempt++,4)));
        }
      } finally {
        loading = false;
      }
    }
    loadSeedData();
    window.addEventListener("online",resumeLoad);
    window.addEventListener("focus",resumeLoad);
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      window.removeEventListener("online",resumeLoad);
      window.removeEventListener("focus",resumeLoad);
    };
  }, []);

  useEffect(()=>{
    const quiet=quietSessionRef.current;
    if(!quiet||dataStatus!=="ready")return;
    let active=true;draftProtectedRef.current=false;
    quiet.edit(buildWorkspaceSnapshot(),{immutableEditor:true}).then(()=>{if(active)draftProtectedRef.current=true;}).catch(()=>{if(active){draftProtectedRef.current=false;setWorkspaceSync({state:"fallback",source:"unsaved",message:"Automatic draft protection failed. Keep this tab open and download a private draft."});}});
    return()=>{active=false;};
  },[dataStatus,menus,ssmtData.priceBook,ssmtData.priceBookEffectiveFrom,ssmtData.plannedPriceBook,ssmtData.priceBookArchives,ssmtData.modifierGroups,modifierClipboardSlots,deletedMenuKeys]);

  useEffect(() => {
    if (dataStatus !== "ready" || !menus.length) return undefined;
    const timer = window.setTimeout(() => {
      const workspace = buildWorkspaceSnapshot();
      if (!accountMode) writeLocalStorageJson(WORKSPACE_STORAGE_KEY, workspace, { clearOnQuota: true });
    }, LOCAL_CACHE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [dataStatus, menus, selectedMenuId, ssmtData.priceBook, ssmtData.plannedPriceBook, ssmtData.priceBookArchives, ssmtData.modifierGroups, modifierClipboardSlots, deletedMenuKeys]);

  useEffect(() => {
    if (dataStatus !== "ready" || !menus.length) return undefined;
    // Consumed synchronously (not inside the debounce below) so it reliably skips exactly the
    // one render right after loading existing shared data, regardless of how quickly further
    // real edits follow — a debounced check here could merge that first real edit into the same
    // window as the load and skip it too.
    if (skipInitialSharedSaveRef.current) {
      skipInitialSharedSaveRef.current = false;
      return undefined;
    }
    const timers = pendingSharedSaveTimersRef.current;
    if (timers.debounce) window.clearTimeout(timers.debounce);
    if (timers.save) window.clearTimeout(timers.save);

    timers.debounce = window.setTimeout(() => {
      const workspace = buildWorkspaceSnapshot();
      const sharedSignature = workspaceSharedSignature(workspace);
      if (sharedSignature === lastSharedSaveSignatureRef.current) return;
      if (!workspaceLoadedRef.current || conflictRef.current) return;
      setWorkspaceSync(current => current.state === "saving" || quietSessionRef.current?.conflict || current.state === "fallback" ? current : ({ ...current, state: "local", message: "Unsaved changes. Autosave runs every 2 minutes; use Save to save now." }));
    }, SHARED_SAVE_SIGNATURE_DEBOUNCE_MS);

    return () => {
      if (timers.debounce) window.clearTimeout(timers.debounce);
      if (timers.save) window.clearTimeout(timers.save);
    };
  }, [dataStatus, menus, ssmtData.priceBook, ssmtData.plannedPriceBook, ssmtData.priceBookArchives, ssmtData.modifierGroups, modifierClipboardSlots, deletedMenuKeys]);

  useEffect(() => {
    if (!modifierDialog) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {if(sidesPreview)setSidesPreview(null);else setModifierDialog(null);}
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [modifierDialog,sidesPreview]);

  useEffect(() => {
    setMenuNameEditing(false);
  }, [selectedMenuId]);

  const savedSelectedMenu = menus.find((menu) => menu.id === selectedMenuId) || menus[0] || { id: "loading", name: "Loading SSMT", type: "Core", phase: "Culinary draft", items: [] };
  const selectedMenu = useMemo(() => resolveSsmtMenuPrices(savedSelectedMenu, ssmtData.priceBook), [savedSelectedMenu, ssmtData.priceBook]);
  const builderMenu = useMemo(() => ({id:selectedMenu.id,type:selectedMenu.type,stations:selectedMenu.stations,centricLink:selectedMenu.centricLink}), [selectedMenu.id,selectedMenu.type,selectedMenu.stations,selectedMenu.centricLink]);
  const pricedModifierGroups = useMemo(() => resolveSsmtModifierPrices(ssmtData.modifierGroups, ssmtData.priceBook), [ssmtData.modifierGroups, ssmtData.priceBook]);
  useEffect(() => {
    if (dataStatus !== "ready" || accountMember?.role === "Experience" || !ssmtData.plannedPriceBook?.effectiveDate) return;
    const activate = () => {if(!sessionGuard?.blocked)setSsmtData(current => activateDuePricing(current));};
    activate();
    const timer = window.setInterval(activate, 30_000);
    return () => window.clearInterval(timer);
  }, [dataStatus, accountMember?.role, ssmtData.plannedPriceBook]);
  const activeStation = selectedMenu.stations?.find(s=>s.id === activeStationId);
  const builderItems = stationRows(selectedMenu,activeStationId,selectedMenu.type===OPENING_TYPE?rotationWeek:0);
  const mrnIndexRef = useRef(null);
  const mrnMatchIndex = useMemo(() => { mrnIndexRef.current=updateMrnMatchIndex(mrnIndexRef.current,menus);return mrnIndexRef.current.index; }, [menus]);
  const reuseDestination = {...selectedMenu,fixyDesignation:activeStation?.fixyDesignation || selectedMenu.fixyDesignation,items:selectedMenu.items.filter(row=>(!activeStation || row.stationId === activeStation.id) && row.id !== reusePanel?.replaceItemId)};
  useEffect(()=>{setActiveStationId("");setRotationWeek(0);setCleanReview(current=>current===selectedMenuId?current:false);},[selectedMenuId]);
  const selectedPrice = ssmtData.priceBook.find((row) => row.id === selectedPriceId) || ssmtData.priceBook[0];
  const priceToDelete = ssmtData.priceBook.find(row => row.id === deletePriceId);
  const deletePriceUsage = priceRowUsage(latestWorkspaceRef.current, deletePriceId);
  const priceMenuItemCounts = useMemo(() => {
    const counts = new Map();
    if (activeView !== "pricing") return counts;
    for (const menu of menus) for (const item of menu.items || []) {
      if (item.priceSelectorId) counts.set(item.priceSelectorId, (counts.get(item.priceSelectorId) || 0) + 1);
    }
    return counts;
  }, [menus,activeView]);
  const replacementPrice = ssmtData.priceBook.filter(row => row.id === replacementPriceId && row.id !== deletePriceId);
  const canDeletePrice = Boolean(priceToDelete) && (deletePriceUsage.total === 0 || replacementPrice.length === 1) && ssmtData.priceBook.filter(row => row.id === deletePriceId).length === 1;
  const confirmDeletePrice = () => {
    const workspace = latestWorkspaceRef.current;
    if (replacementPriceId) {
      const next = reassignAndDeleteCurrentPriceRow(workspace, deletePriceId, replacementPriceId);
      if (next === workspace) return;
      setMenus(next.menus);
      setModifierClipboardSlots(next.modifierClipboardSlots);
      setSsmtData(current => ({ ...current, priceBook: next.priceBook, modifierGroups: next.modifierGroups }));
      setDeletePriceId("");
      return;
    }
    if (deleteUnusedCurrentPriceRow(workspace, deletePriceId) === workspace) return;
    setSsmtData(current => ({
      ...current,
      priceBook: deleteUnusedCurrentPriceRow({ ...latestWorkspaceRef.current, priceBook: current.priceBook }, deletePriceId).priceBook,
    }));
    setDeletePriceId("");
  };

  const [priceBracketQuery, setPriceBracketQuery] = useState("");
  const [unstarredPricesOnly, setUnstarredPricesOnly] = useState(false);
  const itemPriceOptions = useMemo(() => sortPricesForItemSelector(ssmtData.priceBook), [ssmtData.priceBook]);
  const modifierPriceOptions = useMemo(() => sortPricesForModifierSelector(ssmtData.priceBook), [ssmtData.priceBook]);
  const displayedPriceBook = pricingPlanMode && ssmtData.plannedPriceBook ? ssmtData.plannedPriceBook.priceBook : ssmtData.priceBook;
  const displayedPriceOptions = useMemo(() => sortPricesForItemSelector(displayedPriceBook), [displayedPriceBook]);
  const priceBracketColumns = [...GUIDE_COLUMNS, ...ssmtData.areaOrder.filter(area => !GUIDE_COLUMNS.includes(area))];
  const filteredPriceOptions = displayedPriceOptions.filter(price =>
    (!unstarredPricesOnly || !isStarredPrice(price)) &&
    `${price.category} ${price.selectorLabel} ${price.sourceGuide?.sourceName || ""}`.toLowerCase().includes(priceBracketQuery.trim().toLowerCase()));
  const plannedPricingNotice = ssmtData.plannedPriceBook ? `New pricing launches ${ssmtData.plannedPriceBook.effectiveDate || "after a date is set"}${ssmtData.plannedPriceBook.effectiveDate ? ` � ${pricingCountdown(ssmtData.plannedPriceBook.effectiveDate)}` : ""}.` : "";
  const modifierGroupIndex = useMemo(() => buildModifierGroupIndex(pricedModifierGroups), [pricedModifierGroups]);
  const visibleMenus = useMemo(() => {
    if (activeView !== "menus") return [];
    const query = search.trim().toLowerCase();
    const availableMenus = menus.filter((menu) => menuIsVisible(menu, showHiddenMenus));
    if (!query) return availableMenus;
    return availableMenus.filter((menu) => `${menu.name} ${menu.type}`.toLowerCase().includes(query));
  }, [menus, search, showHiddenMenus, activeView]);
  const menuGroups = useMemo(() => groupMenusByType(visibleMenus, false), [visibleMenus, showHiddenMenus]);

  const downstreamReadyCount = menus.filter((menu) => ["Core", "Global"].includes(menu.type) && menu.phase === "IT complete").length;
  const promotionCount = menus.filter((menu) => menu.type === "Promotion").length;
  const historicalCount = menus.filter((menu) => ["Thompson Hospitality", "Promotion"].includes(menu.type)).length;
  const flaggedMenus = menus.filter((menu) => menu.editSignal || (Array.isArray(menu.flags) && menu.flags.length));
  const sharedMenus=quietSessionRef.current?.base?.menus||loadedWorkspaceRef.current?.menus;
  const sharedMenuById=useMemo(()=>new Map((sharedMenus||[]).map(menu=>[menu.id,menu])),[sharedMenus]);
  const handoffQueues = [
    {
      phase: "Experience review",
      eyebrow: "Step 1",
      title: "Experience Team",
      emptyMessage: "No menus are waiting for Experience Department review.",
      panelClass: "border-violet-300 bg-violet-50",
      badgeClass: "bg-violet-700 text-white",
      buttonClass: "border-violet-200 hover:border-violet-500 hover:bg-violet-100",
      icon: ClipboardCheck,
    },
    {
      phase: "IT programming",
      eyebrow: "Step 2",
      title: "IT Team",
      emptyMessage: "No menus are waiting for IT programming.",
      panelClass: "border-sky-300 bg-sky-50",
      badgeClass: "bg-sky-700 text-white",
      buttonClass: "border-sky-200 hover:border-sky-500 hover:bg-sky-100",
      icon: ShieldCheck,
    },
  ].map((queue) => ({
    ...queue,
    menus: visibleMenus.filter((menu) => menu.phase === queue.phase && (!accountMode||sharedMenuById.get(menu.id)?.phase===queue.phase)),
    pending: visibleMenus.filter((menu) => accountMode&&menu.phase === queue.phase&&sharedMenuById.get(menu.id)?.phase!==queue.phase),
  })).sort((a,b)=>Number(b.phase===(accountMember?.role==='IT'?'IT programming':'Experience review'))-Number(a.phase===(accountMember?.role==='IT'?'IT programming':'Experience review')));
  const menuTypes = (ssmtData.menuTypes?.length ? ssmtData.menuTypes : DEFAULT_MENU_TYPES).filter((type) => type !== "Menu Library");
  const showActiveDates = activeDatesRequired(selectedMenu.type);
  const selectedItemRows = (selectedMenu.items || []).filter((item) => item.recordType !== "divider");
  const selectedSubmenuMemberships = useMemo(() => submenuMembershipModel(selectedMenu.items || []), [selectedMenu]);
  const submenuMembershipItem = selectedItemRows.find((item) => item.id === submenuMembershipItemId) || null;
  const selectedDerivedRows = useMemo(() => deriveSsmtOperatingRows({ menus: [selectedMenu] }), [selectedMenu]);
  const selectedDerivedMenus = useMemo(() => ssmtDerivedMenuEntries(selectedDerivedRows), [selectedDerivedRows]);
  const selectedMenuFlags = Array.isArray(selectedMenu.flags) ? selectedMenu.flags : [];
  const selectedFlagReportHref = buildFlagReportMailto({
    menu: selectedMenu,
    flags: selectedMenuFlags,
    recipients: [...new Set([...ssmtData.reportRecipients,...(selectedMenu.owners || []).map(o=>o.email).filter(Boolean)])],
  });
  const lockedItemCount = selectedItemRows.filter((item) => item.lockedForCentric).length;
  const allItemRowsLocked = selectedItemRows.length === 0 || lockedItemCount === selectedItemRows.length;
  const currentPhaseIndex = ssmtData.workflowPhases.indexOf(selectedMenu.phase);
  const phaseIsBlocked = (phase) => {
    const nextIndex = ssmtData.workflowPhases.indexOf(phase);
    return nextIndex > currentPhaseIndex && !allItemRowsLocked;
  };

  const submitPasscode = (event) => {
    event.preventDefault();
    if (passcode !== PASSCODE) {
      setPasscodeError("Passcode does not match SSMT access.");
      return;
    }
    if (typeof window !== "undefined") window.sessionStorage.setItem(UNLOCKED_KEY, "true");
    setUnlocked(true);
    setPasscodeError("");
    setActiveView("home");
  };

  const updateItem = useCallback((itemId, patch) => {
    setMenus((current) => current.map((menu) => {
      if (menu.id !== selectedMenu.id) return menu;
      return {
        ...menu,
        items: menu.items.map((item) => (item.id === itemId ? { ...patchOpeningItem(item,patch), ...(Object.hasOwn(patch, "description") && item.importSource && item.importSource.description === undefined ? {importSource:{...item.importSource, description:item.description || ""}} : {}), ...patch } : item)),
      };
    }));
  }, [selectedMenu.id]);

  const toggleAdditionalSubmenu = (itemId, submenuId, checked) => {
    const item = selectedItemRows.find((candidate) => candidate.id === itemId);
    if (!item) return;
    const currentIds = Array.isArray(item.additionalSubmenuIds) ? item.additionalSubmenuIds : [];
    updateItem(itemId, {
      additionalSubmenuIds: checked
        ? [...new Set([...currentIds, submenuId])]
        : currentIds.filter((candidateId) => candidateId !== submenuId),
    });
  };

  const updateDivider = (dividerId, patch) => {
    const resolvedPatch = typeof patch === "string" ? { title: patch } : patch;
    setMenus((current) => current.map((menu) => {
      if (menu.id !== selectedMenu.id) return menu;
      return {
        ...menu,
        items: menu.items.map((item) => (item.id === dividerId ? { ...item, ...resolvedPatch } : item)),
      };
    }));
  };

  const assignItemPrice = useCallback((itemId, priceId) => {
    const priceRow = ssmtData.priceBook.find((row) => row.id === priceId);
    updateItem(itemId, {
      priceSelectorId: priceRow?.id || "",
      seaPrice: priceRow?.areas?.SEA || "",
      areaPrices: priceRow?.areas || blankAreaPrices(ssmtData.areaOrder),
      priceReviewStatus: priceRow ? "Pricing structure match" : "Unpriced",
    });
  }, [updateItem,ssmtData.priceBook,ssmtData.areaOrder]);

  const updateSelectedMenu = (patch) => {
    setMenus((current) => current.map((menu) => (menu.id === selectedMenu.id ? { ...menu, ...patch } : menu)));
  };
  const updateExperienceName = (itemId, patch) => {
    const item=selectedMenu.items.find(row=>row.id===itemId);
    updateItem(itemId, Object.hasOwn(patch,'name') || Object.hasOwn(patch,'label') ? renameItem(item,patch.label ?? patch.name) : patch);
  };
  const updateExperienceDesignation = (value, stationId='') => {
    setMenus(current=>current.map(menu=>menu.id===selectedMenu.id ? changeDesignation(menu,value,stationId) : menu));
  };

  const updatePromotionSchedule = (patch) => {
    updateSelectedMenu({
      promotionSchedule: {
        mode: "date-range",
        weekdays: [],
        skippedDates: [],
        ...(selectedMenu.promotionSchedule || {}),
        ...patch,
      },
    });
  };

  const togglePromotionWeekday = (weekday, checked) => {
    const weekdays = selectedMenu.promotionSchedule?.weekdays || [];
    updatePromotionSchedule({
      weekdays: checked
        ? [...new Set([...weekdays, weekday])].sort((left, right) => left - right)
        : weekdays.filter((value) => value !== weekday),
    });
  };

  const addSkippedPromotionDate = () => {
    if (!newSkippedPromotionDate) return;
    updatePromotionSchedule({
      skippedDates: [...new Set([...(selectedMenu.promotionSchedule?.skippedDates || []), newSkippedPromotionDate])].sort(),
    });
    setNewSkippedPromotionDate("");
  };
  const updateSelectedMenuPhase = (phase) => {
    if (phaseSavePendingRef.current) return;
    if (phaseIsBlocked(phase)) {
      setPhaseBlocker(`Lock all item rows before moving to ${phase}.`);
      return;
    }
    if (phase !== selectedMenu.phase) {
      const ticket = ssmtTicketForPhase(selectedMenu, phase);
      setTicketForm(ticket);
      if (ticket) {
        try { window.open(ticket.href, "_blank", "noopener,noreferrer"); }
        catch { /* The visible form link remains available when popups are blocked. */ }
      }
    }
    const timestamp = new Date().toISOString();
    setPhaseBlocker("");
    if (phase === selectedMenu.phase) return;
    phaseSavePendingRef.current = true;
    updateSelectedMenu({
      ...transitionMenu(selectedMenu,phase,timestamp,accountMember?.id || "legacy"),
      ...(selectedMenu.phase === "Experience review" && phase === "IT programming" && (accountMember?.isAdmin || accountMember?.role === "Experience") ? {items:selectedMenu.items.map(item=>item.recordType === "divider" ? item : {...item,...(item.reviewInvalidated?{reviewInvalidated:false}:{}),reviewBasis:{source:"experience",mrn:item.mrn,description:item.description || "",at:timestamp,actorId:accountMember?.id || "legacy"}})} : {}),
      phase,
      status: phase === "IT complete" ? "IT complete / Centric ready" : phase,
      completedAt: phase === "IT complete" ? (selectedMenu.completedAt || timestamp) : selectedMenu.completedAt,
      phaseTimestamps: {
        ...(selectedMenu.phaseTimestamps || {}),
        [phase]: timestamp,
      },
    });
    requestImmediateSave();
  };

  const copyForCentric = useCallback(async (value, label) => {
    const text = String(value || "").trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFieldNotice(`${label} copied for Centric.`);
    } catch {
      setCopiedFieldNotice(`${label} ready for Centric copy: ${text}`);
    }
  }, []);

  const copyLockedField = useCallback((item, value, label) => {
    if (!item.lockedForCentric) return;
    copyForCentric(value, label);
  }, [copyForCentric]);

  const exportSelectedMenuForCentric = () => {
    if (selectedMenu.type === OPENING_TYPE && !activeStation) {setPhaseBlocker("Select one station before exporting SSMT.");return;}
    if (selectedMenu.type===OPENING_TYPE && selectedMenu.items.some(item=>item.weeks?.length) && !rotationWeek) {setPhaseBlocker("Select a rotation week before exporting SSMT.");return;}
    if (activeStation?.globalMenus?.length) {setPhaseBlocker("This station contains participating Global references. Use Review Menu to print the complete station; Centric export of Global references requires separate validation.");return;}
    try { downloadCentricExport({
      selectedMenu: {...selectedMenu,items:builderItems,fixyDesignation:activeStation?.fixyDesignation || selectedMenu.fixyDesignation},
      areaOrder: ssmtData.areaOrder,
      modifierGroups: ssmtData.modifierGroups,
      priceBook: ssmtData.priceBook,
    });
    setCopiedFieldNotice(`${selectedMenu.name} SSMT Export downloaded.`);
    } catch(error) {setPhaseBlocker(error.message || "Centric export needs review.");}
  };

  const exportPricingAudit = () => {
    if (dataStatus !== "ready") return;
    try {
      const workspace = buildWorkspaceSnapshot();
      const saved = workspaceSharedSignature(workspace) === lastSharedSaveSignatureRef.current;
      downloadPricingAudit(workspace, {
        saveState: saved && workspaceSync.state === "synced" ? "Saved shared snapshot" : "Draft / not confirmed saved",
        source: workspaceSync.source || "Loaded SSMT workspace",
      });
      setCopiedFieldNotice("Pricing audit Excel downloaded: current prices, menu items, modifiers and exceptions.");
    } catch (error) {
      setCopiedFieldNotice(`Pricing audit export failed: ${error.message || "Please try again."}`);
    }
  };

  const addPricingRow = () => {
    const category = newPriceCategory.trim();
    const seaPrice = newPriceSea.trim();
    const isModifierFree = category.trim().toLowerCase() === "price category modifier free";
    if (!category || (!seaPrice && !isModifierFree)) return;
    const id = `price-custom-${slugify(category)}-${Date.now()}`;
    const normalizedSeaPrice = isModifierFree ? "0.00" : seaPrice;
    const areas = Object.fromEntries(ssmtData.areaOrder.map((area) => [area, isModifierFree ? "0.00" : (area === "SEA" ? normalizedSeaPrice : "")]));
    const row = {
      id,
      category,
      example: "Created in SSMT",
      selectorLabel: priceSelectorLabel(normalizedSeaPrice, category),
      modifierOnly: newPriceModifierOnly || isModifierFree,
      areas,
    };
    setSsmtData((current) => ({ ...current, priceBook: [...current.priceBook, row] }));
    setSelectedPriceId(id);
    setNewPriceCategory("");
    setNewPriceSea("");
    setNewPriceModifierOnly(false);
  };

  const startPricingPlan = () => {
    setSsmtData((current) => ({ ...current, plannedPriceBook: current.plannedPriceBook || { effectiveDate: "", createdAt: new Date().toISOString(), priceBook: clonePriceBook(current.priceBook) } }));
    setPricingPlanMode(true);
  };

  const updatePlannedPricing = (priceId, area, value) => {
    setSsmtData((current) => ({ ...current, plannedPriceBook: { ...current.plannedPriceBook, priceBook: current.plannedPriceBook.priceBook.map((price) => price.id === priceId ? { ...price, areas: { ...(price.areas || {}), [area]: value }, selectorLabel: area === "SEA" ? priceSelectorLabel(value, price.category) : price.selectorLabel } : price) } }));
  };

  const updatePlannedTierPrice = (priceId, tier, value) => {
    setSsmtData((current) => ({ ...current, plannedPriceBook: { ...current.plannedPriceBook, priceBook: current.plannedPriceBook.priceBook.map((price) => {
      if (price.id !== priceId) return price;
      const tier1Price = tier === 1 ? value : (price.tier1Price || "");
      const tier2Price = tier === 2 ? value : (price.tier2Price || "");
      return { ...price, tier1Price, tier2Price, areas: tierAreas(current.areaOrder, tier1Price, tier2Price), selectorLabel: priceSelectorLabel(tier1Price, price.category) };
    }) } }));
  };
  const setPlannedEffectiveDate = (effectiveDate) => {
    if (!effectiveDate || effectiveDate < localDateKey()) return;
    if (!window.confirm(`This change will affect pricing in the SSMT on ${effectiveDate}. Continue?`)) return;
    setSsmtData((current) => ({ ...current, plannedPriceBook: { ...current.plannedPriceBook, effectiveDate } }));
  };

  const deletePricingPlan = () => {
    if (!window.confirm("Delete this planned price increase? The active price table will remain unchanged.")) return;
    setSsmtData((current) => ({ ...current, plannedPriceBook: null }));
    setPricingPlanMode(false);
  };
  const restoreArchivedPriceBook = (archive) => {
    const replacingPlan = Boolean(ssmtData.plannedPriceBook);
    const warning = replacingPlan
      ? "Replace the current planned price set with this archived table? You will still need to choose and confirm a new effective date."
      : "Use this archived table as a new planned price set? You will still need to choose and confirm a new effective date.";
    if (!window.confirm(warning)) return;
    setSsmtData((current) => ({
      ...current,
      plannedPriceBook: {
        effectiveDate: "",
        createdAt: new Date().toISOString(),
        sourceArchiveId: archive.id,
        sourceArchiveEffectiveFrom: archive.effectiveFrom,
        priceBook: clonePriceBook(archive.priceBook),
      },
    }));
    setPricingPlanMode(true);
    setShowPriceArchives(false);
  };
  const updatePricingRow = (priceId, patch) => {
    setSsmtData((current) => ({
      ...current,
      priceBook: current.priceBook.map((price) => {
        if (price.id !== priceId) return price;
        const next = { ...price, ...patch };
        const seaPrice = next.areas?.SEA || rowSeaPrice(next);
        return {
          ...next,
          selectorLabel: priceSelectorLabel(seaPrice, next.category || price.category),
        };
      }),
    }));
  };

  const updatePricingArea = (priceId, area, value) => {
    updatePricingRow(priceId, {
      areas: {
        ...(ssmtData.priceBook.find((price) => price.id === priceId)?.areas || {}),
        [area]: value,
      },
    });
  };

  const toggleTierPricing = (priceId, enabled) => {
    setSsmtData((current) => ({
      ...current,
      priceBook: current.priceBook.map((price) => {
        if (price.id !== priceId) return price;
        if (!enabled) {
          const areas = price.areaPricingBackup || price.areas || blankAreaPrices(current.areaOrder);
          return { ...price, tierPricing: false, areas, selectorLabel: priceSelectorLabel(areas.SEA || rowSeaPrice(price), price.category) };
        }
        const tier1Price = price.tier1Price ?? price.areas?.SEA ?? "";
        const tier2Price = price.tier2Price ?? price.areas?.AUS ?? "";
        return {
          ...price,
          tierPricing: true,
          tier1Price,
          tier2Price,
          areaPricingBackup: price.areaPricingBackup || { ...(price.areas || blankAreaPrices(current.areaOrder)) },
          areas: tierAreas(current.areaOrder, tier1Price, tier2Price),
          selectorLabel: priceSelectorLabel(tier1Price, price.category),
        };
      }),
    }));
  };

  const updateTierPrice = (priceId, tier, value) => {
    setSsmtData((current) => ({
      ...current,
      priceBook: current.priceBook.map((price) => {
        if (price.id !== priceId) return price;
        const tier1Price = tier === 1 ? value : (price.tier1Price || "");
        const tier2Price = tier === 2 ? value : (price.tier2Price || "");
        return { ...price, tier1Price, tier2Price, areas: tierAreas(current.areaOrder, tier1Price, tier2Price), selectorLabel: priceSelectorLabel(tier1Price, price.category) };
      }),
    }));
  };

  const openMenu = (menuId) => {
    setSelectedMenuId(menuId);
    setBuilderQuery("");
    setActiveView("editor");
  };

  // Navigation preserves flags and immediately saves any pending menu edits.
  const requestLeaveCurrentMenu = (action) => {
    if ((activeView === "editor" || experiencePreview) && dataStatus === "ready" && workspaceSharedSignature(latestWorkspaceRef.current) !== lastSharedSaveSignatureRef.current) requestImmediateSave();
    setShowFlags(false);
    action();
  };

  // Manually clear all saved flags on the current menu (report-only data).
  // Guarded by a confirm modal so a click can't wipe unreported flags by accident.
  const clearSelectedMenuFlags = () => {
    updateSelectedMenu({ flags: [], editSignal: false });
    requestImmediateSave();
    setReportedFlag(null);
    setClearFlagsPrompt(false);
  };

  const createNewMenu = () => {
    if (isCreatingMenuRef.current) return;
    const name = newMenuName.trim();
    if (!name) return;
    const normalizedName = menuKey({ name });
    if (menus.some((menu) => menuKey(menu) === normalizedName)) {
      setNewMenuNotice(`A menu named "${name}" already exists.`);
      return;
    }
    isCreatingMenuRef.current = true;
    setIsCreatingMenu(true);
    setNewMenuNotice("");
    if (newMenuType !== OPENING_TYPE && (!newFixyDesignation.trim() || /[|\r\n]/.test(newFixyDesignation))) { setNewMenuNotice("Enter a valid FIXY designation for the new menu."); isCreatingMenuRef.current = false; setIsCreatingMenu(false); return; }
    const menu = { ...createMenuRecord(name, newMenuType, ssmtData.areaOrder), fixyDesignation: newMenuType === OPENING_TYPE ? "" : newFixyDesignation.trim().toUpperCase(), ...(newMenuType === OPENING_TYPE ? {items:[]} : {}) };
    setNewFixyDesignation("");
    setDeletedMenuKeys((current) => current.filter((key) => key !== menuKey(menu)));
    setMenus((current) => [...current, menu]);
    setSelectedMenuId(menu.id);
    setNewMenuName("");
    setNewMenuType(menuTypes[0] || "Core");
    setActiveView("editor");
  };

  useEffect(() => {
    if (activeView !== "menus") return;
    isCreatingMenuRef.current = false;
    setIsCreatingMenu(false);
  }, [activeView]);

  const addDivider = () => {
    setMenus((current) => current.map((menu) => {
      if (menu.id !== selectedMenu.id) return menu;
      return { ...menu, items: [...menu.items, {...createDivider(menu.id),stationId:activeStation?.id || ""}] };
    }));
  };

  const addSubmenuDivider = () => {
    setMenus((current) => current.map((menu) => {
      if (menu.id !== selectedMenu.id) return menu;
      return { ...menu, items: [...menu.items, {...createDivider(menu.id, "submenu"),stationId:activeStation?.id || ""}] };
    }));
  };

  const addItem = () => {
    if (selectedMenu.type === OPENING_TYPE && !activeStation) {setPhaseBlocker("Select or create a station before adding items.");return;}
    setMenus((current) => current.map((menu) => {
      if (menu.id !== selectedMenu.id) return menu;
      return { ...menu, items: [...menu.items, {...createBlankItem(menu.id, ssmtData.areaOrder, menu.items.length + 1),stationId:activeStation?.id || "",weeks:rotationWeek?[rotationWeek]:[]}] };
    }));
  };

  const deleteItem = (itemId) => {
    setMenus((current) => current.map((menu) => {
      if (menu.id !== selectedMenu.id) return menu;
      return {
        ...menu,
        items: menu.items
          .filter((item) => item.id !== itemId)
          .map((item) => item.recordType === "divider" ? item : {
            ...item,
            additionalSubmenuIds: (Array.isArray(item.additionalSubmenuIds) ? item.additionalSubmenuIds : []).filter((submenuId) => submenuId !== itemId),
          }),
      };
    }));
  };

  const requestDelete = useCallback((request) => {
    setDeleteRequest(request);
    setDeleteConfirmed(false);
    setDeleteConfirmText("");
  }, []);

  const moveMenuToType = (menuId, type) => {
    if (!menuId || !type) return;
    setMenus((current) => current.map((menu) => (menu.id === menuId ? { ...menu, type, hidden: false } : menu)));
  };

  // Dropping a menu onto the Hibernated bucket hibernates it (rather than
  // corrupting its type to "Hibernated").
  const hibernateMenu = (menuId) => {
    if (!menuId) return;
    setMenus((current) => current.map((menu) => (menu.id === menuId ? { ...menu, hidden: true } : menu)));
  };

  const moveRow = useCallback((sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    setMenus((current) => current.map((menu) => {
      if (menu.id !== selectedMenu.id) return menu;
      const sourceIndex = menu.items.findIndex((item) => item.id === sourceId);
      const targetIndex = menu.items.findIndex((item) => item.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return menu;
      const nextItems = [...menu.items];
      const [moved] = nextItems.splice(sourceIndex, 1);
      nextItems.splice(targetIndex, 0, moved);
      return { ...menu, items: nextItems };
    }));
    draggedRowIdRef.current = "";
  }, [selectedMenu.id]);

  const deleteSelectedMenu = (menuId) => {
    setMenus((current) => {
      const deletedMenu = current.find((menu) => menu.id === menuId);
      if (deletedMenu) setDeletedMenuKeys((keys) => [...new Set([...keys, menuKey(deletedMenu)])]);
      const remaining = current.filter((menu) => menu.id !== menuId);
      setSelectedMenuId(remaining[0]?.id || "");
      return remaining;
    });
    setDeleteRequest(null);
    setDeleteConfirmed(false);
    setDeleteConfirmText("");
    setActiveView("menus");
  };

  const openModifierDialog = useCallback((item) => {
    setCopiedModifierNotice("");
    const matchedGroups = matchedModifierGroupsForItem(item, pricedModifierGroups);
    setModifierDialog({
      item,
      groups: matchedGroups.map((group) => normalizeModifierGroup(group, ssmtData.areaOrder, ssmtData.priceBook)),
    });
  }, [pricedModifierGroups,ssmtData.areaOrder,ssmtData.priceBook]);

  const saveModifierGroupToClipboardSlot = (groupOrId, slotIndex = 0) => {
    const groupId = typeof groupOrId === "string" ? groupOrId : groupOrId?.id;
    setModifierDialog((currentDialog) => {
      const group = currentDialog?.groups.find((candidate) => candidate.id === groupId)
        || ssmtData.modifierGroups.find((candidate) => candidate.id === groupId)
        || groupOrId;
      if (!group?.id) return currentDialog;
      const groupCopy = copyModifierGroupPayload(group);
      const savedAt = new Date().toISOString();
      setModifierClipboardSlots((current) => normalizeModifierClipboardSlots(current).map((slot, index) => (
        index === slotIndex ? { ...slot, group: groupCopy, savedAt } : slot
      )));
      setCopiedModifierNotice(`${group.name || "Modifier group"} saved to slot ${slotIndex + 1}.`);
      return currentDialog;
    });
  };

  const clearModifierClipboardSlot = (slotIndex) => {
    const clearedName = modifierClipboardSlots[slotIndex]?.group?.name || "Modifier group";
    setModifierClipboardSlots((current) => normalizeModifierClipboardSlots(current).map((slot, index) => (
      index === slotIndex ? { ...slot, group: null, savedAt: "" } : slot
    )));
    setCopiedModifierNotice(`${clearedName} cleared from slot ${slotIndex + 1}.`);
  };

  const pasteModifierGroup = (groupToPaste = modifierClipboard) => {
    if (!groupToPaste || !modifierDialog?.item || modifierDialog.groups.length >= MAX_MODIFIER_GROUPS_PER_ITEM) return;
    const baseName = groupToPaste.name || "Pasted modifier group";
    const nextName = baseName;
    const groupId = `${groupToPaste.id || "modifier-clipboard"}-paste-${Date.now()}`;
    const pastedGroup = normalizeModifierGroup({
      ...groupToPaste,
      defaultFields: {},
      id: groupId,
      name: nextName,
      sourceSheet: `${groupToPaste.sourceSheet || "SSMT"} / pasted in SSMT`,
      copyBehavior: "Independent pasted copy",
      lockedForCentric: false,
      choices: (groupToPaste.choices || []).map((choice, index) => ({
        ...choice,
        priceDefault: false,
        mrnDefault: false,
        id: `${groupId}-choice-${index + 1}`,
      })),
    }, ssmtData.areaOrder, ssmtData.priceBook);
    setSsmtData((current) => ({ ...current, modifierGroups: [...current.modifierGroups, pastedGroup] }));
    updateItem(modifierDialog.item.id, { modifierGroups: [...(modifierDialog.item.modifierGroups || []), pastedGroup.id] });
    setModifierDialog((current) => current ? {
      ...current,
      item: { ...current.item, modifierGroups: [...(current.item.modifierGroups || []), pastedGroup.id] },
      groups: [...current.groups, pastedGroup],
    } : current);
    setCopiedModifierNotice(`${pastedGroup.name} pasted onto ${modifierDialog.item.label || modifierDialog.item.name}.`);
  };

  const moveModifierGroup = (sourceId, targetId) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const reorder = (groups) => {
      const sourceIndex = groups.findIndex((group) => group.id === sourceId);
      const targetIndex = groups.findIndex((group) => group.id === targetId);
      if (sourceIndex < 0 || targetIndex < 0) return groups;
      const nextGroups = [...groups];
      const [moved] = nextGroups.splice(sourceIndex, 1);
      nextGroups.splice(targetIndex, 0, moved);
      return nextGroups;
    };
    setModifierDialog((current) => current ? { ...current, groups: reorder(current.groups) } : current);
    setSsmtData((current) => ({ ...current, modifierGroups: reorder(current.modifierGroups) }));
    draggedModifierGroupIdRef.current = "";
  };

  const toggleModifierGroupLock = (groupId) => {
    const group = ssmtData.modifierGroups.find((candidate) => candidate.id === groupId)
      || modifierDialog?.groups.find((candidate) => candidate.id === groupId);
    updateModifierGroup(groupId, { lockedForCentric: !group?.lockedForCentric });
  };

  const updateModifierGroupDraft = (groupId, patch) => {
    setModifierDialog((current) => current ? {
      ...current,
      groups: current.groups.map((group) => (
        group.id === groupId ? { ...group, ...patch } : group
      )),
    } : current);
  };

  const updateModifierGroup = (groupId, patch, {automatic = false} = {}) => {
    const existingGroup = ssmtData.modifierGroups.find((group) => group.id === groupId)
      || modifierDialog?.groups.find((group) => group.id === groupId)
      || {};
    if(existingGroup.defaultFields && !automatic){
      const defaults={...existingGroup.defaultFields};
      for(const field of ['name','minQty','maxQty'])if(Object.prototype.hasOwnProperty.call(patch,field))defaults[field]=false;
      patch={...patch,defaultFields:defaults};
    }
    if (Object.prototype.hasOwnProperty.call(patch, "modifierType")) {
      patch = selectModifierType(existingGroup, patch.modifierType, modifierDialog?.item?.label || modifierDialog?.item?.name || "item", ssmtData.areaOrder);
    }
    const previousName = existingGroup.name || "";
    const nextName = Object.prototype.hasOwnProperty.call(patch, "name") ? patch.name : previousName;
    setSsmtData((current) => {
      const modifierGroups = current.modifierGroups.map((group) => {
        if (group.id !== groupId) return group;
        return normalizeModifierGroup({ ...group, ...patch }, current.areaOrder, current.priceBook);
      });
      return { ...current, modifierGroups };
    });
    setModifierDialog((current) => current ? {
      ...current,
      item: {
        ...current.item,
        modifierGroups: (current.item.modifierGroups || []).map((name) => (!existingGroup.independentCopy && name === previousName ? nextName : name)),
      },
      groups: current.groups.map((group) => (
        group.id === groupId
          ? normalizeModifierGroup({ ...group, ...patch }, ssmtData.areaOrder, ssmtData.priceBook)
          : group
      )),
    } : current);
    if (Object.prototype.hasOwnProperty.call(patch, "name") && !existingGroup.independentCopy) {
      setMenus((current) => current.map((menu) => ({
        ...menu,
        items: menu.items.map((item) => ({
          ...item,
          modifierGroups: (item.modifierGroups || []).map((name) => (!existingGroup.independentCopy && name === previousName ? nextName : name)),
        })),
      })));
    }
  };

  const addModifierGroup = () => {
    if (!modifierDialog?.item || modifierDialog.groups.length >= MAX_MODIFIER_GROUPS_PER_ITEM) return;
    const group = createBlankModifierGroup(modifierDialog.item, ssmtData.areaOrder);
    setSsmtData((current) => ({ ...current, modifierGroups: [...current.modifierGroups, group] }));
    if (modifierDialog?.item?.id) {
      updateItem(modifierDialog.item.id, { modifierGroups: [...(modifierDialog.item.modifierGroups || []), group.id] });
    }
    setModifierDialog((current) => current ? {
      ...current,
      item: { ...current.item, modifierGroups: [...(current.item.modifierGroups || []), group.id] },
      groups: [...current.groups, group],
    } : current);
  };

  // Spreadsheet actions stay inside the current group and never edit locked groups.
  const builderGridKeyDown = event => {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    const field=event.target;
    if(!field.matches('input, textarea') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const row=field.closest('tr'), cell=field.closest('td');
    const fields=[...row.querySelectorAll('td > input, td > textarea, td > select')];
    let target;
    if(['ArrowUp','ArrowDown'].includes(event.key)) {
      if(field.tagName==='TEXTAREA' && field.selectionStart !== (event.key==='ArrowUp'?0:field.value.length)) return;
      const rows=[...row.parentElement.children].filter(r=>r.querySelector('input[aria-label="Item label"]'));
      const next=rows[rows.indexOf(row)+(event.key==='ArrowDown'?1:-1)];
      target=next?.children[cell.cellIndex]?.querySelector('input,textarea,select');
    } else if(event.key==='ArrowLeft' && field.selectionStart===0 && field.selectionEnd===0) target=fields[fields.indexOf(field)-1];
    else if(event.key==='ArrowRight' && field.selectionStart===field.value.length && field.selectionEnd===field.value.length) target=fields[fields.indexOf(field)+1];
    if(target && !target.disabled){event.preventDefault();target.focus();target.select?.();}
  };
  const modifierGridKeyDown = (event) => {
    const field = event.target;
    if (!field.matches('input, textarea') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const row = field.closest('tr');
    const rows = [...row.parentElement.children];
    const cells = [...row.querySelectorAll('input, textarea')];
    const column = cells.indexOf(field);
    let target;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (field.tagName === 'TEXTAREA' && field.selectionStart !== (event.key === 'ArrowUp' ? 0 : field.value.length)) return;
      target = rows[rows.indexOf(row) + (event.key === 'ArrowDown' ? 1 : -1)]?.querySelectorAll('input, textarea')[column];
    } else if (event.key === 'ArrowLeft' && field.selectionStart === 0 && field.selectionEnd === 0) target = cells[column - 1];
    else if (event.key === 'ArrowRight' && field.selectionStart === field.value.length && field.selectionEnd === field.value.length) target = cells[column + 1];
    if (target) { event.preventDefault(); target.focus(); target.select(); }
  };

  const pasteModifierColumn = (event, group) => {
    const field = { 'Modifier name': 'label', 'Modifier description': 'description', 'Modifier MRN': 'mrn', 'Modifier calories': 'calories' }[event.target.getAttribute('aria-label')];
    if (!field || group.lockedForCentric) return;
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    if (!text.includes('\n') && !text.includes('\t')) return;
    event.preventDefault();
    const values = text.replace(/\n$/, '').split('\n');
    if (text.includes('\t') || values.length > 500) {
      setCopiedModifierNotice('Paste one Excel column at a time, up to 500 rows. Nothing was changed.');
      return;
    }
    const start = [...event.target.closest('tbody').children].indexOf(event.target.closest('tr'));
    const choices = [...group.choices];
    values.forEach((value, index) => {
      const at = start + index;
      const choice = choices[at] || createBlankModifierChoice(group.id, ssmtData.areaOrder, at + 1);
      choices[at] = { ...choice, [field]: field === 'label' || field === 'description' ? normalizeDescription(value) : value, ...(field === 'mrn' ? {mrnDefault:false} : {}) };
    });
    const resized = resizeModifierGroup({ ...group, choices }, ssmtData.areaOrder);
    updateModifierGroup(group.id, { choices: resized.choices, maxQty: resized.maxQty }, {automatic:true});
    setCopiedModifierNotice(`Pasted ${values.length} rows into ${event.target.getAttribute('aria-label')}.`);
  };

  const addModifierChoice = (groupId) => {
    const existing = ssmtData.modifierGroups.find(group => group.id === groupId);
    if (!existing) return;
    const choice = createBlankModifierChoice(groupId, ssmtData.areaOrder, (existing.choices || []).length + 1);
    const addChoice = (group) => resizeModifierGroup({
      ...group,
      choices: [...(group.choices || []), choice],
    }, ssmtData.areaOrder);
    setSsmtData((current) => ({
      ...current,
      modifierGroups: current.modifierGroups.map((group) => (group.id === groupId ? addChoice(group) : group)),
    }));
    setModifierDialog((current) => current ? {
      ...current,
      groups: current.groups.map((group) => (group.id === groupId ? addChoice(group) : group)),
    } : current);
  };

  const updateModifierChoice = (groupId, choiceId, patch) => {
    const normalizePatch = (choice, priceBook = ssmtData.priceBook, areaOrder = ssmtData.areaOrder) => {
      const normalizedPatch = { ...patch };
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "label")) {
        normalizedPatch.label = normalizeDescription(normalizedPatch.label);
      }
      if (Object.prototype.hasOwnProperty.call(normalizedPatch, "description")) {
        normalizedPatch.description = normalizeDescription(normalizedPatch.description);
      }
      const nextChoice = { ...choice, ...normalizedPatch };
      if (Object.prototype.hasOwnProperty.call(patch, 'mrn')) nextChoice.mrnDefault = false;
      const priceRow = findPriceRow(priceBook, nextChoice.priceSelectorId);
      if (Object.prototype.hasOwnProperty.call(patch, "priceSelectorId")) {
        nextChoice.priceDefault = false;
        nextChoice.price = patch.priceSelectorId === FREE_MODIFIER_PRICE_ID ? "0.00" : priceRow?.areas?.SEA || "";
        nextChoice.areaPrices = patch.priceSelectorId === FREE_MODIFIER_PRICE_ID ? Object.fromEntries(areaOrder.map(area => [area, "0.00"])) : priceRow?.areas || blankAreaPrices(areaOrder);
      }
      return normalizeModifierChoice(nextChoice, areaOrder, priceBook);
    };
    setSsmtData((current) => ({
      ...current,
      modifierGroups: current.modifierGroups.map((group) => (
        group.id === groupId
          ? { ...group, choices: group.choices.map((choice) => (choice.id === choiceId ? normalizePatch(choice, current.priceBook, current.areaOrder) : choice)) }
          : group
      )),
    }));
    setModifierDialog((current) => current ? {
      ...current,
      groups: current.groups.map((group) => (
        group.id === groupId
          ? { ...group, choices: group.choices.map((choice) => (choice.id === choiceId ? normalizePatch(choice) : choice)) }
          : group
      )),
    } : current);
  };

  const deleteModifierGroup = (groupId) => {
    const groupName = ssmtData.modifierGroups.find((group) => group.id === groupId)?.name
      || modifierDialog?.groups.find((group) => group.id === groupId)?.name
      || "";
    setSsmtData((current) => ({
      ...current,
      modifierGroups: current.modifierGroups.filter((group) => group.id !== groupId),
    }));
    setMenus((current) => current.map((menu) => ({
      ...menu,
      items: menu.items.map((item) => ({
        ...item,
        modifierGroups: (item.modifierGroups || []).filter((name) => name !== groupName && name !== groupId),
      })),
    })));
    setModifierDialog((current) => current ? {
      ...current,
      item: { ...current.item, modifierGroups: (current.item.modifierGroups || []).filter((name) => name !== groupName && name !== groupId) },
      groups: current.groups.filter((group) => group.id !== groupId),
    } : current);
    setDeleteRequest(null);
    setDeleteConfirmed(false);
  };

  const deleteModifierChoice = (groupId, choiceId) => {
    setSsmtData((current) => ({
      ...current,
      modifierGroups: current.modifierGroups.map((group) => (
        group.id === groupId ? resizeModifierGroup({ ...group, choices: group.choices.filter((choice) => choice.id !== choiceId) }, ssmtData.areaOrder) : group
      )),
    }));
    setModifierDialog((current) => current ? {
      ...current,
      groups: current.groups.map((group) => (
        group.id === groupId ? resizeModifierGroup({ ...group, choices: group.choices.filter((choice) => choice.id !== choiceId) }, ssmtData.areaOrder) : group
      )),
    } : current);
    setDeleteRequest(null);
    setDeleteConfirmed(false);
  };

  const confirmDelete = () => {
    if (!deleteRequest) return;
    if (deleteRequest.type === "menu" && deleteConfirmText !== deleteRequest.name) return;
    if (deleteRequest.type !== "menu" && !deleteConfirmed) return;
    if (deleteRequest.type === "menu") {
      deleteSelectedMenu(deleteRequest.id);
    } else if (deleteRequest.type === "item" || deleteRequest.type === "divider" || deleteRequest.type === "submenu") {
      deleteItem(deleteRequest.id);
      setDeleteRequest(null);
      setDeleteConfirmed(false);
      setDeleteConfirmText("");
    } else if (deleteRequest.type === "modifier-group") {
      deleteModifierGroup(deleteRequest.id);
    } else if (deleteRequest.type === "modifier-item") {
      deleteModifierChoice(deleteRequest.groupId, deleteRequest.id);
    }
  };

  // Return the saved flag for an item on the current menu, if any.
  const existingFlagForItem = useCallback((item) =>
    (Array.isArray(selectedMenu?.flags) ? selectedMenu.flags : []).find(
      flag => flag.itemId === item?.id && flag.authorId === accountMember?.id,
    ) || (selectedMenu.flags || []).find(flag => flag.itemId && flag.itemId === item?.id) || null, [selectedMenu.flags, accountMember?.id]);

  // Clicking Flag on an already-flagged item asks whether to edit or clear it;
  // clicking Flag on an unflagged item opens a fresh flag dialog as before.
  const openFlagForItem = useCallback((item) => {
    const existing = existingFlagForItem(item);
    if (existing && (!accountMember || existing.authorId === accountMember.id)) {
      setFlagActionDialog({ item, flag: existing });
      return;
    }
    setFlagReason("Description correction");
    setFlagNote("");
    setFlagDialog({ item, anotherAuthor: Boolean(existing) });
  }, [existingFlagForItem, accountMember]);

  const editExistingFlag = () => {
    const { item, flag } = flagActionDialog || {};
    if (!item || !flag) return;
    setFlagReason(flag.reason || "Description correction");
    setFlagNote(flag.note || "");
    setFlagDialog({ item, editingFlagId: flag.id });
    setFlagActionDialog(null);
  };

  const clearExistingFlag = () => {
    const flag = flagActionDialog?.flag;
    if (!flag) {
      setFlagActionDialog(null);
      return;
    }
    const nextFlags = (selectedMenu.flags || []).filter((candidate) => candidate.id !== flag.id);
    updateSelectedMenu({ flags: nextFlags, editSignal: nextFlags.length > 0 });
    if (nextFlags.length === 0) setReportedFlag(null);
    setFlagActionDialog(null);
    requestImmediateSave();
  };

  const saveFlag = () => {
    const item = flagDialog?.item;
    const editingFlagId = flagDialog?.editingFlagId;
    const itemName = item?.label || item?.name || "Selected row";
    const createdAt = new Date().toISOString();
    const existingFlags = selectedMenu.flags || [];
    let nextFlags;
    if (editingFlagId) {
      // Editing an item's existing flag replaces it in place rather than adding a duplicate.
      nextFlags = existingFlags.map((flag) =>
        flag.id === editingFlagId ? { ...flag, itemName, reason: flagReason, note: flagNote } : flag,
      );
    } else {
      const flag = {
        id: `flag-${selectedMenu.id}-${Date.now()}`,
        itemId: item?.id || "",
        itemName,
        reason: flagReason,
        note: flagNote,
        createdAt,
        ...(accountMember ? {authorId: accountMember.id, authorName: accountMember.name || accountMember.email || "", authorEmail: accountMember.email || ""} : {}),
      };
      nextFlags = [...existingFlags, flag];
    }
    updateSelectedMenu({
      flags: nextFlags,
      editSignal: true,
      status: "Edit / resubmission needed",
    });
    requestImmediateSave();
    setReportedFlag({ reason: flagReason, note: flagNote, itemName, count: nextFlags.length });
    setFlagDialog(null);
    setFlagNote("");
    setFlagReason("Description correction");
  };

  const flagActions = <div className="flex flex-wrap items-center gap-2">
    <button type="button" disabled={!selectedMenuFlags.length} onClick={()=>setShowFlags(true)} className="min-h-11 rounded-lg border border-amber-700 bg-white px-3 py-2 text-sm font-bold text-amber-950 disabled:opacity-50">Show Flags ({selectedMenuFlags.length})</button>
    <a role="link" aria-disabled={!selectedMenuFlags.length} href={selectedMenuFlags.length ? selectedFlagReportHref : undefined} className="min-h-11 rounded-lg border border-amber-700 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-950">Report flags ({selectedMenuFlags.length})</a>
    {accountMember?.isAdmin && selectedMenuFlags.length > 0 && <a href={buildFlagResponseMailto({menu:selectedMenu,flags:selectedMenuFlags})} className="min-h-11 rounded-lg border border-sky-700 bg-sky-50 px-3 py-2 text-sm font-bold text-sky-950">Address Flags</a>}
    {accountMember?.isAdmin && selectedMenuFlags.some(flag=>!flagAuthorEmails([flag]).length) && <p className="w-full text-xs text-amber-900">Some author emails are unknown. Add missing recipients to the response draft.</p>}
  </div>;
  const flagModals = <>
      {showFlags && <Modal title="Menu flags" onClose={()=>setShowFlags(false)}><div className="space-y-4">
        <p className="text-sm">{selectedMenu.name}. Flags stay on this menu until deliberately cleared.</p>
        {selectedMenuFlags.some(flag=>!flagAuthorEmails([flag]).length) && <p role="alert" className="rounded bg-amber-50 p-3 text-sm">Some flags have no author email recorded. Add their recipients manually before sending a response.</p>}
        {selectedMenuFlags.map((flag,index)=><section key={flag.id} className="rounded border border-amber-200 p-3">
          <h3 className="font-bold">{index+1}. {flag.itemName}</h3><p className="text-sm">MRN: {selectedMenu.items?.find(item=>item.id===flag.itemId)?.mrn || "Not recorded"}</p>
          <p className="text-sm">Raised by: {flagAuthorLabel(flag)}{flag.authorEmail && ` (${flag.authorEmail})`}</p><p className="text-xs">{flag.createdAt || "Time not recorded"}</p>
          <p className="mt-2 font-semibold">{flag.reason}</p><p className="whitespace-pre-wrap break-words">{flag.note || "No note entered."}</p>
        </section>)}
        {flagActions}
      </div></Modal>}

      {flagActionDialog && (
        <Modal title="This item is already flagged" onClose={() => setFlagActionDialog(null)}>
          <div className="space-y-4">
            <p className="text-sm font-bold text-slate-700">
              {flagActionDialog.item?.label || flagActionDialog.item?.name || "This item"} already has a saved flag ({flagActionDialog.flag?.reason || "no reason"}). Do you want to edit it or clear it?
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setFlagActionDialog(null)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-black text-slate-800 hover:bg-slate-100">
                Cancel
              </button>
              <button type="button" onClick={clearExistingFlag} className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-black text-red-800 hover:bg-red-100">
                <Trash2 size={16} /> Clear flag
              </button>
              <button type="button" onClick={editExistingFlag} className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-4 py-2 text-sm font-black text-white hover:bg-slate-800">
                <Flag size={16} /> Edit flag
              </button>
            </div>
          </div>
        </Modal>
      )}

      {flagDialog && (
        <Modal title={flagDialog.editingFlagId ? "Edit item flag" : flagDialog.anotherAuthor ? "Add your flag" : "Flag for change"} onClose={() => setFlagDialog(null)}>
          <div className="space-y-4">
            {flagDialog.anotherAuthor && <p className="rounded bg-amber-50 p-3 text-sm">This item has another person's flag. Your flag will be added separately so both authors receive responses.</p>}
            <p className="text-sm font-bold text-slate-700">Save this flag on the menu. It stays here when you leave. Report flags optionally opens an email to Tyler and Alex.</p>
            <label className="block">
              <span className="text-sm font-black text-slate-900">Reason</span>
              <select value={flagReason} onChange={(event) => setFlagReason(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm font-bold">
                {ssmtData.flagReasons.map((reason) => <option key={reason}>{reason}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-black text-slate-900">Note</span>
              <textarea value={flagNote} onChange={(event) => setFlagNote(event.target.value)} className="mt-2 h-28 w-full resize-none rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm font-semibold" />
            </label>
            <button type="button" onClick={saveFlag} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-black text-white hover:bg-slate-800">
              <Flag size={18} /> {flagDialog.editingFlagId ? "Update flag" : "Save flag"}
            </button>
          </div>
        </Modal>
      )}
  </>;

  const renderMenuSelector = () => (
<section data-testid="ssmt-menu-selector" className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-slate-500">Existing records</p>
                  <h2 className="mt-1 text-2xl font-black">Menu Selector</h2>
                </div>
                <div className="flex w-full flex-col gap-2 md:max-w-xl md:flex-row md:items-center">
                  <label className="relative block flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search menus..." className="w-full rounded-lg border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm font-bold outline-none focus:border-emerald-500" />
                  </label>
                  <label className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 text-xs font-black text-slate-700">
                    <button type="button" aria-label="Hibernated menus" onClick={()=>setShowHibernated(true)}>Hibernated menus</button>
                  </label>
                </div>
              </div>
              {accountMember?.role==='Chef'&&<section aria-label="Your assigned menus" className="my-3 rounded border border-sky-200 bg-sky-50 p-3"><h3 className="text-sm font-bold">Your assigned menus to complete</h3><div className="mt-2 flex flex-wrap gap-2">{visibleMenus.filter(menu=>menu.phase==='Culinary draft'&&(menu.owners||[]).some(owner=>owner.id===accountMember.id)).map(menu=><button key={menu.id} onClick={()=>openMenu(menu.id)} className="rounded border bg-white px-3 py-2 text-sm"><strong>{menu.name}</strong>{menu.dueDate&&<span className="ml-2 text-xs">Due {menu.dueDate}</span>}</button>)}</div><p className="mt-1 text-xs text-slate-600">Assigned culinary drafts appear here. All other permitted menus remain below.</p></section>}
              {plannedPricingNotice && (
                <div data-testid="ssmt-menu-pricing-warning" className="mt-4 rounded-lg border-2 border-amber-400 bg-amber-50 px-4 py-3 text-base font-black text-amber-950">{plannedPricingNotice}</div>
              )}
              {accountMember?.isAdmin && <section aria-label="Flagged menus for Tyler and Alex" className="my-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
                <h3 className="font-bold">Flagged menus - Tyler and Alex</h3><p className="text-xs">Shared review bucket for both administrators, regardless of workflow phase.</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">{menus.filter(menu=>!menu.hidden && menu.flags?.length).map(menu=><button key={menu.id} onClick={()=>openMenu(menu.id)} className="rounded border bg-white p-3 text-left text-sm"><strong>{menu.name}</strong> - {menu.flags.length} flags{accountMode && JSON.stringify(sharedMenuById.get(menu.id)?.flags || []) !== JSON.stringify(menu.flags) && <span className="block text-amber-900">Flag changes pending save</span>}</button>)}</div>
                {!menus.some(menu=>!menu.hidden && menu.flags?.length) && <p className="mt-2 text-sm">No flagged menus.</p>}
              </section>}
              {flaggedMenus.length > 0 && (
                <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold leading-5 text-amber-950">
                  IT Department: {flaggedMenus.length} menu{flaggedMenus.length === 1 ? " has" : "s have"} been flagged for edit.
                </div>
              )}
              {accountMember && menus.some(m=>m.owners?.some(o=>o.id===accountMember.id)) && <section aria-label="My menu assignments" className="mt-3 rounded-lg border-2 border-amber-400 bg-amber-50 p-3"><h3 className="font-black">My Assignments</h3><div className="flex flex-wrap gap-2">{menus.filter(m=>m.owners?.some(o=>o.id===accountMember.id)).map(m=><button key={m.id} className="rounded border bg-white p-2 text-sm" onClick={()=>openMenu(m.id)}>{m.name} / {m.phase}</button>)}</div></section>}
              <div className="mt-4 grid gap-3 lg:grid-cols-2">
                {handoffQueues.map((queue) => {
                  const QueueIcon = queue.icon;
                  return (
                    <section key={queue.phase} data-testid={`ssmt-handoff-${queue.phase}`} className={`rounded-xl border p-4 ${queue.panelClass}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <span className={`rounded-lg p-2 ${queue.badgeClass}`}><QueueIcon size={20} /></span>
                          <div>
                            <p className="text-[11px] font-black uppercase tracking-[0.18em] text-slate-500">{queue.eyebrow}</p>
                            <h3 className="mt-0.5 text-xl font-black text-slate-950">{queue.title}</h3>
                            <p className="mt-1 text-sm font-bold text-slate-700">{queue.menus.length} {queue.menus.length === 1 ? "menu" : "menus"} shared for {queue.phase === "Experience review" ? "Experience Department review" : "IT programming"}</p>
                            {queue.pending.length>0&&<p className="text-sm font-bold text-amber-800">{queue.pending.length} pending handoff; not shared yet: {queue.pending.map(m=>m.name).join(', ')}</p>}
                          </div>
                        </div>
                        <span className={`min-w-9 rounded-full px-3 py-1 text-center text-sm font-black ${queue.badgeClass}`}>{queue.menus.length}</span>
                      </div>
                      {queue.menus.length ? (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {queue.menus.map((menu) => (
                            <button key={menu.id} type="button" onClick={() => openMenu(menu.id)} className={`rounded-lg border bg-white px-3 py-2 text-left shadow-sm transition ${queue.buttonClass}`}>
                              <span className="block text-sm font-black text-slate-950">{menu.name}</span>
                              <span className="mt-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500">{menu.type} · Open menu</span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-3 rounded-lg border border-dashed border-slate-300 bg-white/70 px-3 py-3 text-sm font-bold text-slate-600">{queue.emptyMessage}</p>
                      )}
                    </section>
                  );
                })}
              </div>
              <nav aria-label="Menu buckets" className="ssmt-bucket-filters">
                <button type="button" aria-pressed={menuBucket === "all"} onClick={()=>setMenuBucket("all")}>All menus</button>
                {menuGroups.map(group=><button key={group.type} type="button" aria-label={group.label} aria-pressed={menuBucket === group.type} onClick={()=>setMenuBucket(group.type)}>{group.label} <span aria-hidden="true">{group.menus.length}</span></button>)}
              </nav>
              <div data-testid="ssmt-menu-selector-grid" className="ssmt-menu-list">
                {menuGroups.filter(group=>menuBucket === "all" || menuBucket === group.type).map((group) => (
                  <section
                    key={group.type}
                    data-testid={`ssmt-menu-group-${group.type}`}
                    data-menu-type={group.type}
                    className={`ssmt-menu-group rounded-lg border p-2 ${group.groupClass}`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h3 className="text-sm font-black text-slate-950">{group.label}</h3>
                      <span className={`rounded px-2 py-1 text-[11px] font-black ${group.badgeClass}`}>{group.menus.length}</span>
                    </div>
                    <div className="ssmt-bucket-cards grid gap-1">
                      {group.menus.map((menu) => {
                        const needsEdits = Boolean(menu.editSignal || (Array.isArray(menu.flags) && menu.flags.length));
                        const isComplete = menu.phase === "IT complete";
                        const workSignal = needsEdits ? "Needs edits" : isComplete ? "Complete" : "Needs completion";
                        return (
                        <div
                          key={menu.id}
                          className={`ssmt-menu-card rounded-lg border bg-white p-2 text-left shadow-sm ${group.itemClass}`}
                        >
                          <button type="button" data-menu-name={menu.name} onClick={() => openMenu(menu.id)} className="ssmt-menu-open text-left">
                            <span className="block whitespace-normal break-words text-sm font-black leading-4 text-slate-950">{menu.name}</span>
                            <span className="ssmt-stage-dots" aria-label={`Shared stage: ${accountMode?sharedMenuById.get(menu.id)?.phase||'Not yet shared':menu.phase}`}>{['Culinary draft','Experience review','IT programming','IT complete'].map((phase,index)=>{const current=['Culinary draft','Experience review','IT programming','IT complete'].indexOf(accountMode?sharedMenuById.get(menu.id)?.phase:menu.phase);return <i key={phase} title={phase} className={`${index<=current?'reached':''} ${index===current?'current':''}`}/>;})}</span>
                            <span className="mt-1 flex flex-wrap items-center gap-1 text-[11px] font-bold text-slate-600">
                              <span>{menu.phase}</span>
                              {Array.isArray(menu.flags) && menu.flags.length > 0 && <span>{menu.flags.length} flags</span>}
                              {(menu.hidden || menuIsAutoHibernated(menu)) && <span>Hibernated</span>}
                              <span className={`rounded px-1.5 py-0.5 font-black ${needsEdits ? "bg-amber-200 text-amber-950" : isComplete ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"}`}>{workSignal}</span>
                            </span>
                          </button>
                          {accountMember?.role !== "Experience" && <button
                            type="button"
                            onClick={() => setMenus((current) => current.map((candidate) => (candidate.id === menu.id ? { ...candidate, hidden: !(candidate.hidden || menuIsAutoHibernated(candidate)), ...(candidate.hidden || menuIsAutoHibernated(candidate) ? {restoredActiveEnd:candidate.activeEnd || ""} : {}) } : candidate)))}
                            className="mt-2 inline-flex rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-black text-slate-700 hover:bg-slate-100"
                          >
                            {menu.hidden || menuIsAutoHibernated(menu) ? "Restore" : "Hibernate"}
                          </button>}
                        </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </section>
  );

  const assignMenu = (id, assignment) => {
    if (!accountMember?.isAdmin) return;
    const at = new Date().toISOString();
    setMenus(current=>current.map(m=>m.id===id?{...m,...assignment,assignedAt:m.assignedAt || at,assignmentHistory:[...(m.assignmentHistory || []),{at,actorId:accountMember.id,...assignment}]}:m));
  };
  const createAssignedMenu = data => {
    if (!accountMember?.isAdmin) return;
    if (menus.some(m=>menuKey(m)===menuKey(data))) throw new Error("A menu with this name already exists.");
    if (/[|\r\n]/.test(data.fixyDesignation)) throw new Error("Enter a valid FIXY designation.");
    const at=new Date().toISOString();
    const record={...createMenuRecord(data.name,data.type,ssmtData.areaOrder),...data,assignedAt:at,assignmentHistory:[{at,actorId:accountMember.id,owners:data.owners}],...(data.type===OPENING_TYPE?{items:[]}: {})};
    setMenus(current=>[...current,record]);setSelectedMenuId(record.id);setActiveView("editor");
  };
  const initializeReviewBaseline = async excludedMenuId => {
    if(!await manualSaveWorkspace()) throw new Error("Save current edits before recording the baseline.");
    const result=await ssmtRequest("review-baseline",{excludedMenuId,revision:accountRevisionRef.current,confirm:"INITIALIZE REVIEW BASELINE"});
    accountRevisionRef.current=result.revision;
    loadedWorkspaceRef.current=result.workspace;
    lastSharedSaveSignatureRef.current=workspaceSharedSignature(result.workspace);
    setMenus(result.workspace.menus);
  };
  const loadNotice = <section role="status" className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-sm leading-6 text-sky-950">
    <p className="font-bold">{loadRecovery === "retrying" ? "Reconnecting to your shared workspace" : loadRecovery === "access" ? "Workspace access needs attention" : loadRecovery === "blocked" ? "Your workspace could not open safely" : "Loading shared SSMT workspace..."}</p>
    {loadRecovery === "retrying" && <p>We are retrying automatically. Your menus will appear when the connection returns. You can leave this screen open.</p>}
    {loadRecovery === "access" && <p>Your session or workspace permission needs attention. Follow the sign-in prompt if shown; otherwise contact your SSMT administrator.</p>}
    {loadRecovery === "blocked" && <><p>{loadError} Keep this tab open until you have reviewed recovery options.</p>{accountMode&&deviceDraftBlocked&&<SsmtBlockedDraftRecovery identity={accountMember} blocked/>}</>}
  </section>;
  const quietNotices = <>
        {accountMode&&workspaceSync.state==='fallback'&&!showSaveConflict&&<SsmtSaveErrorActions onDownload={dataStatus==='ready'?()=>recoveryBridgeRef.current.download():undefined}/>}
        <nav aria-label={activeView==="home"?"Draft recovery":"SSMT sections"} className="ssmt-compact-nav">{activeView!=="home"&&<>
          <button aria-pressed={activeView==="menus"||activeView==="editor"} onClick={()=>requestLeaveCurrentMenu(()=>{setCleanReview(false);setActiveView("menus");})}>Menu Selector / New Menu</button>
          <button aria-pressed={activeView==="pricing"} onClick={()=>requestLeaveCurrentMenu(()=>{setCleanReview(false);setActiveView("pricing");})}>Pricing Structure</button>
          {accountMember?.isAdmin&&<><button onClick={()=>requestLeaveCurrentMenu(()=>{setCleanReview(false);setActiveView("assignments");})}>Menu Assignments</button><button onClick={onOpenUserAdmin}>Administration</button></>}
          <button onClick={()=>requestLeaveCurrentMenu(()=>{setCleanReview(false);setActiveView("home");})}>Back to SSMT</button>
        </>}
        <button type="button" className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-800" onClick={()=>setShowDraftRecovery(true)}>Drafts &amp; recovery</button></nav>
        {showDraftRecovery&&<SsmtDraftRecovery session={quietSessionRef.current} identity={accountMode?accountMember:null} loaded={dataStatus==='ready'} onClose={()=>setShowDraftRecovery(false)} onDownload={()=>recoveryBridgeRef.current?.download()}/>}
{quietSessionRef.current?.conflict&&<button type="button" className="rounded border p-3 font-bold" onClick={()=>setShowSaveConflict(true)}>Review competing changes</button>}
        {quietSessionRef.current?.recoveryConflicts.length>0&&<p role="alert">A recovered draft overlaps newer menu or linked data. Both versions remain protected. Contact your administrator to reconcile them.</p>}
        {showSaveConflict&&quietSessionRef.current?.conflict&&<SsmtSaveConflict onDownload={()=>recoveryBridgeRef.current.download()} session={quietSessionRef.current} onClose={()=>setShowSaveConflict(false)} onResolved={async workspace=>{applyQuietWorkspace(workspace);setShowSaveConflict(false);setWorkspaceSync({state:"local",source:"unsaved",message:"Your choices are protected and waiting to save."});setTimeout(()=>void periodicSaveRef.current?.(),0);}}/>}
  </>;
  if (cleanReview) return <>{quietNotices}<CleanMenuReview key={selectedMenu.id} menu={selectedMenu} menus={menus} groups={ssmtData.modifierGroups} onBack={()=>{setCleanReview(false);setActiveView(accountMember?.isAdmin?"assignments":"menus");}} backLabel={accountMember?.isAdmin?"Back to Menu Assignments":"Back to Menu Selector"}/></>;
  if (activeView === "assignments" && accountMember?.isAdmin) return <div className="mx-auto max-w-6xl p-4">{quietNotices}<SsmtAssignments isPast={m=>!!m.hidden||m.phase==="Hibernated"||menuIsAutoHibernated(m)} onReview={id=>{setSelectedMenuId(id);setActiveView("editor");setCleanReview(id);}} menus={menus} onBaseline={initializeReviewBaseline} baselineRecorded={!!loadedWorkspaceRef.current.reviewBaseline} onOpen={id=>{setSelectedMenuId(id);setActiveView("editor");}} onAssign={assignMenu} onCreate={createAssignedMenu} onBack={()=>setActiveView("home")}/><button className="rounded border bg-sky-700 p-3 text-white" onClick={()=>manualSaveWorkspace()}>Save SSMT workspace</button></div>;
  if (accountMember?.role === "Experience" && activeView === "menus") {
    return <div className="mx-auto max-w-[1800px] space-y-4 p-4 text-slate-950"><h1 className="text-2xl font-black">SSMT - Experience</h1>{quietNotices}{dataStatus === "ready" ? renderMenuSelector() : loadNotice}</div>;
  }

  if ((accountMember?.role === "Experience" && activeView === "editor") || (canPreviewExperience && experiencePreview)) {
    return <>{quietNotices}<SsmtExperienceReview ticketForm={ticketForm?.menuId === selectedMenu.id ? ticketForm : null} menus={menus} menu={selectedMenu}
      flagModals={flagModals} flagActions={flagActions}
      existingFlagForItem={existingFlagForItem} onFlagItem={openFlagForItem}
      groupsForItem={item => matchedModifierGroupsForItem(item, pricedModifierGroups)}
      onSelectMenu={id=>requestLeaveCurrentMenu(()=>setSelectedMenuId(id))} onItemChange={updateExperienceName} onDesignationChange={updateExperienceDesignation} onMenuChange={updateSelectedMenu} onReview={()=>setCleanReview(true)} onDescriptionChange={(id, description) => updateItem(id, { description })}
      onSave={() => manualSaveWorkspace()} onAdvance={updateSelectedMenuPhase}
      allItemsLocked={allItemRowsLocked} syncMessage={workspaceSync.message}
      phaseBlocker={phaseBlocker} dataStatus={dataStatus} loadNotice={loadNotice}
      backLabel={experiencePreview ? "Menu Builder" : "Back to Menu Selector"}
      preview={experiencePreview}
      onBack={()=>requestLeaveCurrentMenu(()=>experiencePreview ? setExperiencePreview(false) : setActiveView("menus"))} /></>;
  }

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-[#f5f6f1] px-4 py-5 text-slate-950 md:px-8">
        <div className="mx-auto max-w-5xl space-y-5">
          <header className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <button onClick={onBackToPlatform} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100">
                  <ArrowLeft size={16} /> Exit SSMT
                </button>
                <p className="mt-5 text-xs font-black uppercase tracking-[0.22em] text-emerald-600">Passcode Required</p>
                <h1 className="mt-2 text-4xl font-black">SSMT</h1>
                <p className="mt-3 max-w-2xl text-sm font-semibold leading-6 text-slate-600">
                  Culinary to IT programming opens after the shared SSMT passcode. This is a convenience gate, not personal identity tracking.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <CompassOneLogo />
                <VersionStamp />
              </div>
            </div>
          </header>

          <form onSubmit={submitPasscode} className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <label htmlFor="ssmt-passcode" className="text-sm font-black text-slate-900">SSMT passcode</label>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row">
              <input
                id="ssmt-passcode"
                type="password"
                inputMode="numeric"
                value={passcode}
                onChange={(event) => setPasscode(event.target.value)}
                className="min-h-12 flex-1 rounded-lg border border-slate-300 bg-white px-4 text-lg font-black tracking-normal outline-none focus:border-emerald-500"
                autoComplete="off"
              />
              <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-slate-950 px-5 text-sm font-black text-white hover:bg-slate-800">
                <ShieldCheck size={18} /> Unlock SSMT
              </button>
            </div>
            {passcodeError && <p className="mt-3 text-sm font-bold text-red-700">{passcodeError}</p>}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div data-testid="ssmt-page" data-active-view={activeView} className="ssmt-tool-page min-h-screen bg-[#f5f6f1] px-2 py-4 text-slate-950 md:px-3">
      <div className="mx-auto w-full max-w-[2760px] space-y-3">
        <header className={`rounded-lg border border-slate-200 bg-white shadow-sm ${activeView === "editor" ? "p-3" : "p-4"}`}>
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div className={activeView === "editor" ? "flex flex-wrap items-center gap-3" : ""}>
              {!accountMode && <button onClick={() => requestLeaveCurrentMenu(onBackToPlatform)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-700 hover:bg-slate-100">
                <ArrowLeft size={16} /> Exit SSMT
              </button>}
              {activeView !== "editor" && <p className="mt-3 text-xs font-black uppercase tracking-[0.22em] text-emerald-600">Culinary to IT programming</p>}
              <h1 className={activeView === "editor" ? "text-2xl font-black" : "mt-1 text-3xl font-black"}>SSMT</h1>
              {activeView !== "editor" && <p className="mt-2 max-w-4xl text-sm font-semibold leading-5 text-slate-600">
                Split pricing maintenance from menu programming so the menu editor has more working room for large Centric records.
              </p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PlatformSettings onOpenSmartsheetHealth={onOpenSmartsheetHealth} onOpenUserAdmin={onOpenUserAdmin} />
              <CompassOneLogo />
              <VersionStamp />
            </div>
          </div>
        </header>

        {dataStatus === "ready" && <div data-testid="ssmt-save-bar" className="flex items-center justify-end gap-2">
          <section
            data-testid="ssmt-workspace-sync"
            role="status"
            title={workspaceSync.message}
            aria-label={workspaceSync.message}
            className={`flex h-12 min-w-0 items-center rounded-lg border px-3 text-xs font-bold ${
              workspaceSync.state === "synced"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : workspaceSync.state === "saving"
                  ? "border-sky-200 bg-sky-50 text-sky-900"
                  : "border-amber-200 bg-amber-50 text-amber-900"
            }`}
          >
            <span className="truncate">{workspaceSync.state === "saving" ? "Saving..."
              : quietSessionRef.current ? (quietSessionRef.current.conflict || quietSessionRef.current.recoveryConflicts.length ? "Needs your choice" : workspaceSync.state === "fallback" ? (navigator.onLine ? "Save pending" : "Offline") : quietSessionRef.current.pending || !sameDisplayedWorkspace(quietSessionRef.current.base,latestWorkspaceRef.current) ? "Saving pending changes" : "Saved")
              : workspaceSync.state === "fallback" ? "Save failed: see details"
              : workspaceSync.state === "local" ? "Not saved yet"
              : lastSavedAt && Number.isFinite(Date.parse(lastSavedAt))
                ? `Last saved ${new Date(lastSavedAt).toLocaleString([], { hour: "numeric", minute: "2-digit" })}`
                : "Saved: time unavailable"}</span>
            <span className="sr-only">{workspaceSync.message}</span>
          </section>
          <button type="button" onClick={() => manualSaveWorkspace("SSMT workspace")} className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg bg-sky-700 px-3 py-2 text-sm font-black text-white hover:bg-sky-800 sm:px-5">
            <Save size={16} /> Save SSMT workspace
          </button>
        </div>}

        {dataStatus === "ready" && workspaceSync.state === "fallback" && (
          <div><p role="alert" className="text-sm font-bold text-amber-900">{workspaceSync.message}</p>{accountMode&&<button type="button" className="mt-2 rounded border bg-white p-2 font-bold" onClick={()=>recoveryBridgeRef.current.download()}>Download private draft</button>}</div>
        )}
        {quietNotices}



        {dataStatus !== "ready" && loadNotice}

        {reportedFlag && (
          <section className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold leading-6 text-emerald-950">
            {reportedFlag.count} saved item flag{reportedFlag.count === 1 ? "" : "s"} for {selectedMenu.name}. Latest flag saved for {reportedFlag.itemName}. Report email draft is ready for {ssmtData.reportRecipients.join(" and ")}.
            <a href={selectedFlagReportHref} className="ml-2 inline-flex items-center gap-1 underline">
              <Mail size={16} /> Open flag email
            </a>
          </section>
        )}

        <TicketFormNotice ticket={ticketForm?.menuId === selectedMenu.id ? ticketForm : null} />

        {copiedFieldNotice && (
          <section className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-black text-emerald-950">
            {copiedFieldNotice}
          </section>
        )}

        {activeView === "home" && (
          <main className="ssmt-pricing-workspace space-y-5">
            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Metric icon={ClipboardCheck} label="Parsed menus" value={metricValue(ssmtData.workbookStats.parsedMenuCount)} />
              <Metric icon={Tags} label="Pricing rows" value={metricValue(ssmtData.priceBook.length || ssmtData.workbookStats.parsedPricingRows)} />
              <Metric icon={Copy} label="Modifier groups" value={metricValue(ssmtData.workbookStats.parsedModifierGroupCount)} />
              <Metric icon={ShieldCheck} label="IT complete eligible" value={metricValue(downstreamReadyCount)} />
            </section>

            <section data-testid="ssmt-home-actions" className={`grid gap-4 ${accountMember?.isAdmin ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
              <button type="button" onClick={() => setActiveView("pricing")} aria-label="Pricing Structure" className="rounded-xl border-2 border-emerald-700 bg-emerald-700 p-6 text-left text-white shadow-md transition-colors hover:border-emerald-900 hover:bg-emerald-800 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-emerald-500">
                <DollarSign size={30} aria-hidden="true" />
                <h2 className="mt-4 text-2xl font-black">Pricing Structure</h2>
                <p className="mt-2 text-sm font-semibold leading-6 text-white/90">View the pricing book, keep SEA price + category as the selector, and add controlled pricing rows when the table needs one.</p>
              </button>
              <button type="button" onClick={() => setActiveView("menus")} aria-label="Menu Selector / New Menu" className="rounded-xl border-2 border-sky-700 bg-sky-700 p-6 text-left text-white shadow-md transition-colors hover:border-sky-900 hover:bg-sky-800 focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-sky-500">
                <ClipboardCheck size={30} aria-hidden="true" />
                <h2 className="mt-4 text-2xl font-black">Menu Selector / New Menu</h2>
                <p className="mt-2 text-sm font-semibold leading-6 text-white/90">Open an existing menu or create a new record by selecting the menu type first.</p>
              </button>
              {accountMember?.isAdmin && <button type="button" className="rounded-xl border-2 border-indigo-700 bg-indigo-700 p-6 text-left text-white" onClick={()=>setActiveView("assignments")}><h2 className="text-2xl font-black">Menu Assignments</h2><p>Create, assign and track menu progress.</p></button>}
            </section>

            <PromotionCalendar menus={menus} onOpenMenu={openMenu} />

            <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm font-bold leading-6 text-amber-950">
              SSMT workbook input creates app records and review flags only. Webtrition Report Menu Index remains deletion authority; SSMT-only and Webtrition-only differences do not delete operational records without Webtrition confirmation.
            </section>
          </main>
        )}

        {activeView === "pricing" && (
          <>
          <nav aria-label="Pricing tables" className="ssmt-compact-nav">
            <button aria-pressed={!pricingPlanMode&&!showPriceArchives} onClick={()=>{setPricingPlanMode(false);setShowPriceArchives(false);}}>Current table</button>
            <button aria-pressed={pricingPlanMode&&!showPriceArchives} disabled={!ssmtData.plannedPriceBook} onClick={()=>{setPricingPlanMode(true);setShowPriceArchives(false);}}>Planned changes</button>
            <button aria-pressed={showPriceArchives} onClick={()=>setShowPriceArchives(true)}>Archived tables</button>
          </nav>
          <fieldset disabled={accountMember?.role === "Experience"} className="min-w-0">
          {accountMember?.role === "Experience" && <p className="mb-3 font-bold">Pricing Structure - view only</p>}
          <main className="ssmt-pricing-workspace space-y-5">
            {plannedPricingNotice && <section data-testid="ssmt-pricing-warning" className="rounded-lg border-2 border-amber-400 bg-amber-50 p-4 text-base font-black text-amber-950">{plannedPricingNotice}</section>}
            <section data-testid="ssmt-price-increase-panel" className="rounded-xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-sky-50 p-6 shadow-md">
              <div className="ssmt-pricing-actions">
                <h2 className="font-black">Pricing Structure</h2>
                <button type="button" onClick={() => { setShowPriceArchives(false); startPricingPlan(); }} className="rounded border bg-emerald-700 text-white font-bold">Planning New Price Increase</button>
                {ssmtData.plannedPriceBook && <button type="button" onClick={deletePricingPlan} className="rounded border border-rose-300 text-rose-900 font-bold">Delete Planned Price Set</button>}
              </div>
              <details className="mt-2 text-sm text-slate-600"><summary className="cursor-pointer font-bold">How scheduled pricing works</summary><p>Plans copy active prices without changing today's table. Changed cells turn green. Confirm an effective date to schedule activation; the outgoing table is archived. Archived tables can become a new rollback plan.</p></details>
              {pricingPlanMode && ssmtData.plannedPriceBook && <div className="mt-5 rounded-xl border-2 border-purple-400 bg-purple-50 p-5"><p className="text-lg font-black text-purple-950">Editing the New Price Bracket. Green cells changed; gray cells still match the Current Price Bracket.</p>{ssmtData.plannedPriceBook.sourceArchiveId && <p className="mt-1 font-bold text-purple-800">Rollback plan copied from the table that began {ssmtData.plannedPriceBook.sourceArchiveEffectiveFrom}.</p>}<label className="mt-4 grid max-w-sm gap-2 text-base font-black">Effective date<input aria-label="Planned pricing effective date" type="date" min={localDateKey()} value={ssmtData.plannedPriceBook.effectiveDate || ""} onChange={(event) => setPlannedEffectiveDate(event.target.value)} className="rounded-lg border-2 border-purple-400 bg-white px-4 py-3 text-lg" /></label></div>}
              {showPriceArchives && <div data-testid="ssmt-price-archives" className="mt-5 space-y-3 rounded-xl border-2 border-slate-300 bg-slate-50 p-5"><h3 className="text-2xl font-black">Price Table Archive</h3><p className="font-semibold text-slate-700">Archived tables remain read-only. Planning a rollback copies the selected table into a new scheduled plan; it never overwrites active prices immediately.</p>{(ssmtData.priceBookArchives || []).length === 0 ? <p className="text-sm font-bold text-slate-600">No prior price tables have gone out of effect yet.</p> : ssmtData.priceBookArchives.map((archive) => <details key={archive.id} className="rounded-lg border border-slate-200 bg-white p-4"><summary className="cursor-pointer text-base font-black">Effective {archive.effectiveFrom} through {archive.effectiveTo} · {archive.priceBook.length} rows</summary><p className="mt-3 text-sm font-semibold text-slate-600">Read-only historical price table retained for audit.</p><button type="button" onClick={() => restoreArchivedPriceBook(archive)} className="mt-3 rounded-lg border-2 border-amber-400 bg-amber-50 px-4 py-2 font-black text-amber-950 hover:bg-amber-100">Plan rollback to this price table</button></details>)}</div>}
            </section>
            <details className="ssmt-pricing-tools rounded-lg border border-slate-200 bg-white p-3" hidden={showPriceArchives}>
              <summary className="cursor-pointer text-sm font-bold">Add pricing rows, export audit & source guidance</summary>
              <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.2em] text-emerald-600">SEA price + category</p>
                  <h3 className="font-bold">Pricing tools</h3>
                  <p className="mt-2 text-sm font-semibold text-slate-600">{ssmtData.areaOrder.join(", ")}</p>
                  <p className="mt-3 text-sm font-semibold text-slate-700">Deli and grill guidance: no included sides. The workbook guide retains its exact source names and values.</p>
                  <p className="mt-2 text-xs text-slate-600">All brackets appear in one table. ★ identifies a workbook bracket or an approved no-side bracket. No-side brackets use the approved retained market schedule; workbook brackets keep their original source prices. Unstarred brackets are retained for reassignment and removal.</p>
                  <button type="button" onClick={exportPricingAudit} disabled={dataStatus !== "ready"} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-4 py-2 text-sm font-black text-white hover:bg-emerald-800 disabled:opacity-50">
                    <Download size={16} aria-hidden="true" /> Export Pricing Audit
                  </button>
                  <p className="mt-1 text-xs text-slate-600">Excel report of current loaded prices and all menu/modifier links, including hidden menus. Save status is recorded in the report.</p>
                </div>
                <div className="ssmt-pricing-add grid gap-2 sm:grid-cols-2">
                  <label className="grid gap-1 text-sm font-bold text-slate-700">
                    <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">New pricing category</span>
                    <input aria-label="New pricing category" value={newPriceCategory} onChange={(event) => setNewPriceCategory(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold outline-none focus:border-emerald-500" />
                  </label>
                  <label className="grid gap-1 text-sm font-bold text-slate-700">
                    <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">New SEA price</span>
                    <input aria-label="New SEA price" value={newPriceSea} onChange={(event) => setNewPriceSea(event.target.value)} placeholder="$0.00" className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold outline-none focus:border-emerald-500" />
                  </label>
                  <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-black text-slate-700">
                    <input type="checkbox" checked={newPriceModifierOnly} onChange={(event) => setNewPriceModifierOnly(event.target.checked)} aria-label="New price modifier only" />
                    Modifier only
                  </label>
                  <button type="button" onClick={addPricingRow} className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-black text-white hover:bg-slate-800">
                    <Plus size={16} /> Add pricing row
                  </button>
                </div>
              </div>
            </details>

            <section data-testid="ssmt-price-bracket" hidden={showPriceArchives} className={`overflow-hidden rounded-xl bg-white shadow-sm ${pricingPlanMode && ssmtData.plannedPriceBook ? "border-4 border-purple-500 ring-4 ring-purple-100" : "border-2 border-slate-300"}`}>
              <div className={`flex flex-col gap-1 border-b px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${pricingPlanMode && ssmtData.plannedPriceBook ? "border-purple-300 bg-purple-50" : "border-slate-200 bg-slate-50"}`}>
                <div>
                  <p className={`text-xs font-black uppercase tracking-[0.18em] ${pricingPlanMode && ssmtData.plannedPriceBook ? "text-purple-700" : "text-slate-600"}`}>{pricingPlanMode && ssmtData.plannedPriceBook ? "Planned / New Price Bracket" : "Current Price Bracket"}</p>
                  <h3 className={`mt-1 text-2xl font-black ${pricingPlanMode && ssmtData.plannedPriceBook ? "text-purple-950" : "text-slate-950"}`}>{pricingPlanMode && ssmtData.plannedPriceBook ? "Future pricing being prepared" : "Pricing active across SSMT today"}</h3>
                </div>
                <span className={`w-fit rounded-full px-4 py-2 text-sm font-black uppercase tracking-[0.12em] ${pricingPlanMode && ssmtData.plannedPriceBook ? "bg-purple-700 text-white" : "bg-slate-800 text-white"}`}>{pricingPlanMode && ssmtData.plannedPriceBook ? "Not active yet" : "Active now"}</span>
              </div>
              <div className="flex flex-wrap items-end gap-4 border-b border-slate-200 px-5 py-3">
                <label className="grid gap-1 text-sm font-bold">Find pricing bracket<input type="search" aria-label="Find pricing bracket" value={priceBracketQuery} onChange={event => setPriceBracketQuery(event.target.value)} className="rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="flex items-center gap-2 py-2 text-sm font-bold"><input type="checkbox" checked={unstarredPricesOnly} onChange={event => setUnstarredPricesOnly(event.target.checked)} />Show unstarred brackets only</label>
                <p className="py-2 text-sm text-slate-600">{displayedPriceOptions.filter(isWorkbookPrice).length} starred · {displayedPriceOptions.filter(price => !isWorkbookPrice(price)).length} unstarred · {filteredPriceOptions.length} shown</p>
                <p className="w-full text-xs text-slate-600">E-S labels match workbook columns. File values stay visible below campus inputs; Missing means the file is blank. Tier and Canada values are source references, not campus assignments. Canada is CAD; other source columns are USD.</p>
              </div>
              <div className="ssmt-pricing-scroll max-h-[65vh] overflow-auto" role="region" aria-label="All pricing brackets" tabIndex={0}>
                <table className="min-w-[1800px] w-full border-collapse text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-black uppercase tracking-[0.12em] text-slate-500">
                    <tr>
                      <th className="min-w-[280px] border-b border-slate-200 px-4 py-3">SEA price + category</th>
                      <th className="border-b border-slate-200 px-4 py-3">Modifier only</th>
                      <th className="border-b border-slate-200 px-4 py-3">Tier pricing</th>
                      {priceBracketColumns.map((area) => <th key={area} className="whitespace-nowrap border-b border-slate-200 px-4 py-3">{guideColumnLabel(area)}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPriceOptions.map((price) => (
                      <tr key={price.id} className="odd:bg-white even:bg-slate-50/70">
                        <td className="min-w-[280px] border-b border-slate-100 px-4 py-3 font-black text-slate-950">
                          {isStarredPrice(price) && <span aria-label={isWorkbookPrice(price) ? "Workbook E-S source bracket" : "Approved no-side bracket"} title={isWorkbookPrice(price) ? "From workbook columns E through S" : "Approved no-side price from retained market schedule"} className="mb-1 block text-xs font-black text-emerald-800">★</span>}
                          {!isWorkbookPrice(price) && isStarredPrice(price) && <p className="mt-1 text-xs font-normal text-slate-500">Approved no-side market schedule</p>}
                          <span className="inline-flex items-center gap-3"><span>{price.selectorLabel}</span><span aria-label={`${priceMenuItemCounts.get(price.id) || 0} linked menu items for ${price.selectorLabel}`} title="Linked menu items across all menus, including hidden and historical menus" className="text-xs font-normal tabular-nums text-slate-500">{priceMenuItemCounts.get(price.id) || 0}</span></span>
                          {isWorkbookPrice(price) && <p className="mt-1 text-xs font-normal text-slate-500">{price.sourceGuide.sourceName} · source row {price.sourceGuide.sourceRow}</p>}
                          {!pricingPlanMode && <button type="button" aria-label={`Delete price row ${price.selectorLabel}`} onClick={() => setDeletePriceId(price.id)} className="mt-2 flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-1 text-xs font-bold text-red-800 hover:bg-red-100"><Trash2 size={13} /> Delete</button>}
                        </td>
                        <td className="border-b border-slate-100 px-4 py-3">
                          <input
                            type="checkbox"
                            checked={Boolean(price.modifierOnly)}
                            onChange={(event) => updatePricingRow(price.id, { modifierOnly: event.target.checked })}
                            aria-label={`Modifier only price ${price.selectorLabel}`}
                          />
                        </td>
                        <td className="border-b border-slate-100 px-4 py-3">
                          <input type="checkbox" checked={Boolean(price.tierPricing)} onChange={(event) => toggleTierPricing(price.id, event.target.checked)} disabled={pricingPlanMode} aria-label={`Tier pricing for ${price.selectorLabel}`} />
                        </td>
                        {price.tierPricing ? (
                          <td colSpan={priceBracketColumns.length} className="border-b border-slate-100 px-3 py-2">
                            <div className="grid gap-2 sm:grid-cols-[160px_160px_minmax(320px,1fr)] sm:items-end">
                              <label className="grid gap-1 text-xs font-black text-slate-700">Tier 1 price<input aria-label={`Tier 1 price for ${price.selectorLabel}`} value={price.tier1Price || ""} onChange={(event) => pricingPlanMode ? updatePlannedTierPrice(price.id, 1, event.target.value) : updateTierPrice(price.id, 1, event.target.value)} placeholder="0.00" className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold outline-none focus:border-emerald-500" /></label>
                              <label className="grid gap-1 text-xs font-black text-slate-700">Tier 2 price<input aria-label={`Tier 2 price for ${price.selectorLabel}`} value={price.tier2Price || ""} onChange={(event) => pricingPlanMode ? updatePlannedTierPrice(price.id, 2, event.target.value) : updateTierPrice(price.id, 2, event.target.value)} placeholder="0.00" className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold outline-none focus:border-emerald-500" /></label>
                              <p className="pb-1 text-xs font-bold text-slate-500">Tier 2: AUS, BNA, YVR, YYZ. All other areas use Tier 1.</p>
                            </div>
                          </td>
                        ) : priceBracketColumns.map((area) => (
                          <td key={area} className="border-b border-slate-100 px-2 py-2">
                            {ssmtData.areaOrder.includes(area) && <input aria-label={`${area} price for ${price.selectorLabel}`} value={price.areas?.[area] ?? ""} onChange={(event) => pricingPlanMode ? updatePlannedPricing(price.id, area, event.target.value) : updatePricingArea(price.id, area, event.target.value)} placeholder="0.00" className={`w-full min-w-[72px] rounded-md border px-2 py-1 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500 ${pricingPlanMode && (price.areas?.[area] || "") !== (ssmtData.priceBook.find((active) => active.id === price.id)?.areas?.[area] || "") ? "border-emerald-500 bg-emerald-100" : pricingPlanMode ? "border-slate-300 bg-slate-100" : "border-slate-300 bg-white"}`} />}
                            {isWorkbookPrice(price) && GUIDE_COLUMNS.includes(area) ? <span data-source-column={area} className="mt-1 block whitespace-nowrap text-xs text-slate-600" title={`Original workbook ${guideColumnLabel(area)} value`}>{ssmtData.areaOrder.includes(area) && "File: "}{price.sourceGuide.prices?.[area] == null ? "Missing" : `$${Number(price.sourceGuide.prices[area]).toFixed(2)}`}</span> : !ssmtData.areaOrder.includes(area) && <span className="text-xs text-slate-400">—</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </main>
          </fieldset>
          </>
        )}

        {activeView === "menus" && (
          <main className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
            {renderMenuSelector()}

            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-sky-600">Create record</p>
              <h2 className="mt-1 text-2xl font-black">New Menu</h2>
              <div className="mt-4 space-y-3">
                <label className="grid gap-1 text-sm font-bold text-slate-700">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">New menu type</span>
                  <select aria-label="New menu type" value={newMenuType} onChange={(event) => setNewMenuType(event.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold">
                    {menuTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                </label>
                {newMenuType!==OPENING_TYPE&&<>
                <label className="grid gap-1 text-sm font-bold text-slate-700">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">FIXY Designation</span>
                  <input aria-label="New menu FIXY designation" placeholder="e.g. MFP Test" value={newFixyDesignation} onChange={e=>setNewFixyDesignation(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold" />
                </label>
                </>}
                <label className="grid gap-1 text-sm font-bold text-slate-700">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">{newMenuType===OPENING_TYPE?"Building Code":"Menu Name"}</span>
                  <input aria-label={newMenuType===OPENING_TYPE?"Building Code":"New menu name"} placeholder={newMenuType===OPENING_TYPE?"Building Code":"Menu Name"} value={newMenuName} onChange={(event) => { setNewMenuName(event.target.value); setNewMenuNotice(""); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold outline-none focus:border-emerald-500" />
                </label>
                {newMenuNotice && <p role="alert" className="text-sm font-bold text-rose-700">{newMenuNotice}</p>}
                <button type="button" onClick={createNewMenu} disabled={isCreatingMenu} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-black text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60">
                  <Plus size={18} /> Create menu
                </button>
              </div>
            </section>
          </main>
        )}

        {activeView === "editor" && (
          <main data-opening={selectedMenu.type===OPENING_TYPE} className="ssmt-editor-workspace space-y-3">
            <SsmtOpeningPanel menu={selectedMenu} menus={menus} mrnMatchIndex={mrnMatchIndex} groups={ssmtData.modifierGroups} stationId={activeStationId} onStation={setActiveStationId} week={rotationWeek} onWeek={setRotationWeek} onChange={updateSelectedMenu} onReview={()=>setCleanReview(true)}/>
            <section data-testid="ssmt-menu-title" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm">
              <div className="min-w-0">
                <h2 className="text-xl font-black">{selectedMenu.name || "Unnamed menu"}</h2>
                <p className="text-sm font-bold text-slate-600">{selectedMenu.type}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canPreviewExperience && !experiencePreview && <button type="button" onClick={() => setExperiencePreview(true)} className="rounded-lg border border-indigo-700 bg-indigo-700 px-3 py-1.5 text-sm font-black text-white">View as Experience</button>}

                <button type="button" onClick={exportSelectedMenuForCentric} className="inline-flex items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-3 py-1.5 text-sm font-black text-white hover:bg-emerald-800">
                  <Download size={16} /> Export SSMT
                </button>
                <button type="button" onClick={() => setShowCentricIds(true)} className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-sm font-black text-emerald-950">Import Centric IDs</button>
                <button type="button" onClick={() => requestDelete({ type: "menu", id: selectedMenu.id, name: selectedMenu.name })} className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-black text-red-800 hover:bg-red-100">
                  <Trash2 size={16} /> Delete menu
                </button>
              </div>
            </section>

            <section data-testid="ssmt-phase-panel" className="grid gap-2 rounded-lg border border-slate-400 bg-slate-950 p-2 text-white shadow-sm lg:grid-cols-[minmax(200px,1fr)_minmax(200px,1fr)_minmax(240px,1.3fr)_auto] lg:items-end">
              <label className="grid gap-1 text-sm font-bold">
                <span className="text-xs font-black uppercase tracking-[0.16em] text-emerald-200">Current SSMT phase</span>
                <select value={selectedMenu.phase} onChange={(event) => updateSelectedMenuPhase(event.target.value)} className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-base font-black text-slate-950">
                  {ssmtData.workflowPhases.map((phase) => (
                    <option key={phase} disabled={phaseIsBlocked(phase)}>{phase}</option>
                  ))}
                </select>
              </label>
              <div className="rounded-lg border border-white/20 bg-white/10 px-3 py-2">
                <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-200">Item readiness</p>
                <p className="mt-1 text-base font-black">{lockedItemCount} of {selectedItemRows.length} item rows locked</p>
              </div>
              <div className="rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-sm font-bold leading-5">
                <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-200">Status</p>
                <p className="mt-1">{selectedMenu.status || selectedMenu.phase}</p>
                {!allItemRowsLocked && <p className="mt-1 text-amber-200">Lock all item rows before moving to the next phase.</p>}
                {phaseBlocker && <p role="alert" className="mt-1 text-amber-200">{phaseBlocker}</p>}
              </div>
                <label className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-black text-amber-950">
                  <input type="checkbox" checked={Boolean(selectedMenu.editSignal)} onChange={(event) => updateSelectedMenu({ editSignal: event.target.checked, status: event.target.checked ? "Edit / resubmission needed" : selectedMenu.phase })} />
                  Edit signal
                </label>
            </section>

            <section data-testid="ssmt-menu-metadata" className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
              <details open={selectedMenu.type !== OPENING_TYPE}><summary className="cursor-pointer font-bold">Menu details</summary><div aria-label="Menu details" className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                <label className="grid gap-1 text-sm font-bold text-slate-700">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">{selectedMenu.type===OPENING_TYPE?"Building Code":"Menu name"}</span>
                    <button
                      type="button"
                      aria-label={menuNameEditing ? "Done editing menu name" : "Edit menu name"}
                      onClick={() => setMenuNameEditing((current) => !current)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-black text-slate-700 hover:bg-slate-100"
                    >
                      {menuNameEditing ? <Save size={12} /> : <Pencil size={12} />}
                      {menuNameEditing ? "Done" : "Edit"}
                    </button>
                  </span>
                  <input
                    aria-label={selectedMenu.type===OPENING_TYPE?"Building Code":"Menu name"}
                    value={selectedMenu.name || ""}
                    readOnly={!menuNameEditing}
                    onChange={(event) => updateSelectedMenu({ name: event.target.value })}
                    onBlur={(event) => {
                      const cleanedName = event.target.value.trim();
                      if (cleanedName) updateSelectedMenu({ name: cleanedName });
                    }}
                    className={`rounded-lg border border-slate-300 px-3 py-2 font-bold outline-none focus:border-emerald-500 ${menuNameEditing ? "bg-white" : "cursor-default bg-slate-100 text-slate-700"}`}
                  />
                </label>
                <label className="grid gap-1 text-sm font-bold text-slate-700">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Menu bucket</span>
                  <select
                    aria-label="Menu bucket"
                    value={selectedMenu.hidden || menuIsAutoHibernated(selectedMenu) ? "Hibernated" : selectedMenu.type}
                    onChange={(event) => (event.target.value === "Hibernated" ? hibernateMenu(selectedMenu.id) : moveMenuToType(selectedMenu.id, event.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold outline-none focus:border-emerald-500"
                  >
                    {menuTypes.map((type) => <option key={type} value={type}>{type}</option>)}
                    <option value="Hibernated">Hibernated</option>
                  </select>
                </label>
                <label className="grid gap-1 text-sm font-bold text-slate-700">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Centric menu name</span>
                  <input
                    aria-label="Centric menu name"
                    value={selectedMenu.centricMenuName || ""}
                    onChange={(event) => updateSelectedMenu({ centricMenuName: event.target.value })}
                    placeholder="Enter Centric name"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="grid gap-1 text-sm font-bold text-slate-700">
                  <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Webtrition Master Menu name</span>
                  <input
                    aria-label="Webtrition Master Menu name"
                    value={selectedMenu.webtritionMasterMenuName || ""}
                    onChange={(event) => updateSelectedMenu({ webtritionMasterMenuName: event.target.value })}
                    placeholder="Enter Webtrition name"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold outline-none focus:border-emerald-500"
                  />
                </label>
                {showActiveDates && (
                  <section data-testid="ssmt-menu-schedule" className="grid gap-2 rounded-lg border border-purple-200 bg-purple-50 p-2 md:col-span-2 md:grid-cols-3">
                    <h3 className="text-xs font-black uppercase tracking-[0.16em] text-purple-800 md:col-span-3">{selectedMenu.type === "Promotion" ? "Promotion schedule" : "Active dates"}</h3>
                    <label className="grid gap-1 text-sm font-bold text-slate-700">
                      <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Active start</span>
                      <input type="date" aria-label="Active start" value={selectedMenu.activeStart || ""} onChange={(event) => updateSelectedMenu({ activeStart: event.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold" />
                    </label>
                    <label className="grid gap-1 text-sm font-bold text-slate-700">
                      <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Active end</span>
                      <input type="date" aria-label="Active end" value={selectedMenu.activeEnd || ""} onChange={(event) => updateSelectedMenu({ activeEnd: event.target.value })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-bold" />
                    </label>
                    {selectedMenu.type === "Promotion" && (
                      <div className="contents">
                        <div className="grid gap-3">
                          <label className="grid gap-1 text-sm font-bold text-purple-950">
                            <span className="text-xs font-black uppercase tracking-[0.14em] text-purple-700">Promotion schedule</span>
                            <select aria-label="Promotion schedule type" value={selectedMenu.promotionSchedule?.mode || "date-range"} onChange={(event) => updatePromotionSchedule({ mode: event.target.value })} className="rounded-lg border border-purple-300 bg-white px-3 py-2 font-black">
                              <option value="date-range">Every day in date range</option>
                              <option value="weekly">Repeat on selected weekdays</option>
                            </select>
                          </label>
                        </div>
                        {(selectedMenu.promotionSchedule?.mode || "date-range") === "weekly" && (
                          <div className="md:col-span-2">
                            <p className="text-xs font-black uppercase tracking-[0.14em] text-purple-700">Repeat every</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                              {PROMOTION_WEEKDAYS.map((weekday) => (
                                <label key={weekday.value} className="inline-flex items-center gap-2 rounded-lg border border-purple-300 bg-white px-3 py-2 text-sm font-black text-purple-950">
                                  <input type="checkbox" aria-label={weekday.label} checked={(selectedMenu.promotionSchedule?.weekdays || []).includes(weekday.value)} onChange={(event) => togglePromotionWeekday(weekday.value, event.target.checked)} />
                                  {weekday.label.slice(0, 3)}
                                </label>
                              ))}
                            </div>
                          </div>
                        )}
                        <details className="self-end rounded-lg border border-purple-200 bg-white p-2">
                          <summary className="cursor-pointer text-sm font-black text-purple-900">Skipped dates ({(selectedMenu.promotionSchedule?.skippedDates || []).length})</summary>
                          <div className="mt-2 flex flex-wrap items-end gap-2">
                            <label className="grid gap-1 text-sm font-bold text-purple-950">
                              <span>Skip a holiday or exception</span>
                              <input type="date" aria-label="Skip promotion date" value={newSkippedPromotionDate} onChange={(event) => setNewSkippedPromotionDate(event.target.value)} className="rounded-lg border border-purple-300 bg-white px-3 py-2 font-bold" />
                            </label>
                            <button type="button" onClick={addSkippedPromotionDate} disabled={!newSkippedPromotionDate} className="rounded-lg bg-purple-700 px-4 py-2 font-black text-white disabled:cursor-not-allowed disabled:opacity-50">Add skipped date</button>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {(selectedMenu.promotionSchedule?.skippedDates || []).map((date) => (
                              <button key={date} type="button" aria-label={`Remove skipped date ${date}`} onClick={() => updatePromotionSchedule({ skippedDates: (selectedMenu.promotionSchedule?.skippedDates || []).filter((value) => value !== date) })} className="rounded-full border border-purple-300 bg-white px-3 py-1 text-xs font-black text-purple-950">{date} ×</button>
                            ))}
                          </div>
                        </details>
                      </div>
                    )}
                  </section>
                )}

              </div>
              {selectedMenuFlags.length > 0 && (
                <div className="mt-3 flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-bold text-amber-950 sm:flex-row sm:items-center sm:justify-between">
                  <span>{selectedMenuFlags.length} saved flag{selectedMenuFlags.length === 1 ? "" : "s"} on this menu.</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {flagActions}
                    <button type="button" onClick={() => setClearFlagsPrompt(true)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-400 bg-white px-3 py-2 text-xs font-black text-slate-700 hover:bg-slate-100">
                      <Trash2 size={14} /> Clear flags
                    </button>
                  </div>
                </div>
              )}
            </details></section>

            {(selectedMenu.type!==OPENING_TYPE||!!activeStation)&&<section data-testid="ssmt-fixy-setup" aria-label="FIXY setup" className="rounded-lg border border-indigo-300 bg-indigo-50 p-2 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <label className="grid w-full gap-1 text-sm font-black text-indigo-950 sm:max-w-md">FIXY designation<input aria-label="Menu FIXY designation" placeholder="Required for FIXY/import" value={activeStation?.fixyDesignation || selectedMenu.fixyDesignation || ""} onChange={e=>activeStation ? updateSelectedMenu({stations:selectedMenu.stations.map(station=>station.id===activeStation.id?{...station,fixyDesignation:e.target.value}:station)}) : updateSelectedMenu({fixyDesignation:e.target.value})} className="min-h-11 w-full rounded-lg border border-indigo-300 bg-white px-3 py-2 text-base font-bold text-slate-950" /></label>
                  <button type="button" className="min-h-11 rounded-lg border-2 border-indigo-700 bg-indigo-700 px-5 py-2 text-sm font-black text-white shadow-sm hover:bg-indigo-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600" onClick={()=>{if(!(activeStation?.fixyDesignation || selectedMenu.fixyDesignation)?.trim()){setPhaseBlocker("Enter this menu’s FIXY designation before generating.");return;}if(!reuseDestination.items.length){setPhaseBlocker("This menu has zero items. Add an item before generating FIXY.");return;}const eligible = reuseDestination.items.find(item => isMenuItem(item) && !String(item.fohColumn || "").trim() && !item.lockedForCentric); if (!eligible) { setPhaseBlocker("All items already have FIXY or are locked. Add an item without FIXY or unlock it first."); return; } setReusePanel({mode:"fixy",item:eligible});}}>Generate FIXY</button>
              </div>
              {!(activeStation?.fixyDesignation || selectedMenu.fixyDesignation)?.trim() && <p className="mt-2 text-sm font-bold text-indigo-900">Enter a FIXY designation before generating FIXY or importing items.</p>}
            </section>}

            <section data-testid="ssmt-builder-sections" className="overflow-hidden rounded-lg border border-sky-300 bg-white shadow-sm shadow-sky-100">
              <div data-testid="ssmt-builder-section-main" className="m-2 flex flex-col gap-2 rounded-lg border border-sky-300 bg-gradient-to-r from-sky-50 to-white p-2 md:flex-row md:items-center md:justify-between">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-600 text-white shadow-sm">
                    <ListChecks size={20} />
                  </span>
                  <div>
                    <h2 className="text-xl font-black">Main Menu Items <span className="ml-1 text-base text-slate-700">Builder rows</span></h2>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="rounded border bg-white px-3 py-2 text-sm font-bold" onClick={()=>setReusePanel({mode:"items"})}>Add from Menu</button>
                  <button type="button" onClick={addItem} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-black text-slate-800 hover:bg-slate-100">
                    <Plus size={16} /> Add item
                  </button>
                  <button type="button" onClick={addDivider} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-black text-slate-800 hover:bg-slate-100">
                    <Plus size={16} /> Add divider
                  </button>
                  <button type="button" onClick={addSubmenuDivider} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-black text-white hover:bg-slate-800">
                    <Plus size={16} /> Add sub menu
                  </button>
                </div>
              </div>
              <div data-testid="ssmt-derived-source-preview" className="border-y border-sky-200 bg-sky-50/60 px-4 py-2 text-xs font-bold text-slate-600">
                {selectedDerivedMenus.length ? (
                  <span>Downstream SSMT menus after IT complete: {selectedDerivedMenus.map((entry) => `${entry.menu} (${entry.count})`).join(", ")}</span>
                ) : (
                  <span>Downstream SSMT menus appear here after this menu reaches IT complete.</span>
                )}
              </div>
              <label className="flex items-center gap-2 border-b border-slate-200 px-3 py-2 text-xs font-bold">Find item or MRN<input aria-label="Find builder item or MRN" type="search" value={builderQuery} onChange={event=>setBuilderQuery(event.target.value)} className="rounded border border-slate-300 px-2 py-1" placeholder="Name, description or exact MRN"/>{builderQuery&&<button type="button" onClick={()=>setBuilderQuery('')}>Show all rows</button>}</label>
              <div data-testid="ssmt-builder-scroll" className="max-h-[74vh] overflow-auto">
                <table className="w-full min-w-[2680px] table-fixed border-collapse text-left text-xs">
                  <colgroup>
                    <col className="w-[46px]" />
                    <col className={showItDietaryNames ? "w-[100px]" : "w-[52px]"} />
                    <col className="w-[240px]" />
                    <col className="w-[320px]" />
                    <col className="w-[400px]" />
                    <col className="w-[112px]" />
                    <col className="w-[72px]" />
                    <col className="w-[170px]" />
                    <col className="w-[118px]" />
                    <col className="w-[128px]" />
                    <col className="w-[130px]" />
                    <col className="w-[150px]" />
                    <col className="w-[160px]" />
                    <col className="w-[430px]" />
                    <col className="w-[140px]" />
                  </colgroup>
                  <thead className="sticky top-0 z-10 bg-slate-100 text-xs font-black uppercase tracking-[0.12em] text-slate-600 shadow-sm">
                    <tr>
                      {["Move", "Diet", "Fixy", "Label", "Description", "MRN", "Calories", "SEA price", "Category", "Secondary category", "Vegan / Vegetarian", "Scan & Pay", "Photo link", "Area prices", "Actions"].map((header) => (
                        <th key={header} className="border-b border-slate-400 px-2 py-1.5">{header}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody data-testid="ssmt-builder-body" onKeyDown={builderGridKeyDown}>
                    {(() => {
                      const visibleBuilderRows = builderRowsWithSharedMembership(builderItems);
                      let activeSectionTone = "main";
                      let activePalette = SSMT_BUILDER_MAIN_PALETTE;
                      let sectionColorIndex = 0;
                      return visibleBuilderRows.filter(item=>!builderQuery.trim()||item.recordType==="divider"||[item.name,item.label,item.description,item.mrn,item.fohColumn].some(value=>String(value||"").toLowerCase().includes(builderQuery.trim().toLowerCase()))).map((item) => (
                      item.recordType === "divider" ? (
                        (() => {
                          const isSubmenu = item.dividerKind === "submenu";
                          const submenuItems = isSubmenu
                            ? selectedItemRows.filter((candidate) => selectedSubmenuMemberships.membershipsForItem(candidate).includes(item.id))
                            : [];
                          const sharedItemCount = submenuItems.filter((candidate) => selectedSubmenuMemberships.membershipsForItem(candidate).length > 1).length;
                          const palette = isSubmenu
                            ? SSMT_SUBMENU_PALETTES[sectionColorIndex % SSMT_SUBMENU_PALETTES.length]
                            : SSMT_DIVIDER_PALETTES[sectionColorIndex % SSMT_DIVIDER_PALETTES.length];
                          sectionColorIndex += 1;
                          activePalette = palette;
                          activeSectionTone = isSubmenu ? "submenu" : "divider";
                          return (
                        <tr
                          key={item.id}
                          data-testid={`${isSubmenu ? "ssmt-row-submenu" : "ssmt-row-divider"}-${item.id}`}
                          data-row-kind={isSubmenu ? "submenu" : "divider"}
                          draggable
                          onDragStart={() => { draggedRowIdRef.current = item.id; }}
                          onDragOver={(event) => event.preventDefault()}
                          onDrop={() => moveRow(draggedRowIdRef.current, item.id)}
                          className={`${palette.headerRowClass} text-slate-950`}
                        >
                          <td className={`border-b px-2 py-2 ${palette.headerGripClass}`}><GripVertical size={16} /></td>
                          <td colSpan={13} className={`border-b px-2 py-2 ${palette.headerCellBorderClass}`}>
                            <div
                              data-testid={`${isSubmenu ? "ssmt-builder-section-submenu" : "ssmt-builder-section-divider"}-${item.id}`}
                              className={`flex flex-col gap-2 rounded-lg border p-2 md:flex-row md:items-center md:justify-between ${palette.headerBoxClass}`}
                            >
                              <label className="flex flex-1 flex-col gap-1 md:flex-row md:items-center">
                                <span className={`inline-flex items-center rounded-full px-2 py-1 text-[11px] font-black uppercase tracking-[0.14em] text-white ${palette.badgeClass}`}>
                                  {isSubmenu ? "Sub Menu" : "Divider"}
                                </span>
                                <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">{isSubmenu ? "Title" : "Title"}</span>
                                <input aria-label={isSubmenu ? "Sub menu title" : "Divider title"} value={item.title} onChange={(event) => updateDivider(item.id, event.target.value)} className="min-w-[260px] rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-black text-slate-950 outline-none focus:border-emerald-500" />
                                {isSubmenu && (
                                  <span className="text-xs font-black text-slate-700">
                                    {submenuItems.length} item{submenuItems.length === 1 ? "" : "s"}{sharedItemCount ? ` · ${sharedItemCount} shared` : ""}
                                  </span>
                                )}
                              </label>
                              <button type="button" onClick={() => requestDelete({ type: isSubmenu ? "submenu" : "divider", id: item.id, name: item.title || (isSubmenu ? "sub menu" : "divider") })} className="inline-flex items-center justify-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-black text-red-800 hover:bg-red-100" aria-label={isSubmenu ? `Delete sub menu ${item.title || "sub menu"}` : `Delete divider ${item.title || "divider"}`}>
                                <Trash2 size={13} /> Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                          );
                        })()
                      ) : (
                        (() => {
                          const sectionToneName = activeSectionTone;
                          const sectionTone = activePalette;
                          return (
                        <BuilderItemRow key={item._renderKey || item.id}
                          item={item}
                          sectionToneName={sectionToneName}
                          sectionTone={sectionTone}
                          selectedMenu={builderMenu}
                          showItDietaryNames={showItDietaryNames}
                          needsReview={!noExperienceReviewNeeded(item, mrnMatchIndex, selectedMenu.id)}
                          mrnMatches={matchingMrnItems(item.mrn, mrnMatchIndex, selectedMenu.id, item.id)}
                          submenuCount={selectedSubmenuMemberships.submenuRows.length}
                          membershipCount={selectedSubmenuMemberships.membershipsForItem(item).length}
                          modifierGroupIndex={modifierGroupIndex}
                          flagged={Boolean(existingFlagForItem(item))}
                          itemPriceOptions={itemPriceOptions}
                          areaOrder={ssmtData.areaOrder}
                          draggedRowIdRef={draggedRowIdRef}
                          updateItem={updateItem}
                          moveRow={moveRow}
                          copyLockedField={copyLockedField}
                          assignItemPrice={assignItemPrice}
                          setReusePanel={setReusePanel}
                          setSubmenuMembershipItemId={setSubmenuMembershipItemId}
                          openModifierDialog={openModifierDialog}
                          openFlagForItem={openFlagForItem}
                          requestDelete={requestDelete}
                          copyForCentric={copyForCentric}
                        />
                          );
                        })()
                      )
                    ));
                  })()}
                  </tbody>
                </table>
              </div>
            </section>
          </main>
        )}
      </div>

      {submenuMembershipItem && (
        <Modal title="Also in sub menus" onClose={() => setSubmenuMembershipItemId("")}>
          <div className="space-y-3">
            <p className="text-sm font-semibold leading-6 text-slate-700">
              {submenuMembershipItem.label || submenuMembershipItem.name} stays one item record. Select every Sub Menu where it should appear and be counted.
            </p>
            <div className="grid gap-2">
              {selectedSubmenuMemberships.submenuRows.map((submenu) => {
                const isPrimary = selectedSubmenuMemberships.primaryByItemId.get(submenuMembershipItem.id) === submenu.id;
                const isChecked = selectedSubmenuMemberships.membershipsForItem(submenuMembershipItem).includes(submenu.id);
                return (
                  <label key={submenu.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-black text-slate-800">
                    <span>{submenu.title || "Untitled sub menu"}</span>
                    <span className="flex items-center gap-2">
                      {isPrimary && <span className="text-xs font-bold text-slate-500">Primary</span>}
                      <input
                        type="checkbox"
                        aria-label={submenu.title || "Untitled sub menu"}
                        checked={isChecked}
                        disabled={isPrimary}
                        onChange={(event) => toggleAdditionalSubmenu(submenuMembershipItem.id, submenu.id, event.target.checked)}
                        className="h-4 w-4 accent-indigo-700"
                      />
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        </Modal>
      )}

      {showHibernated && <Modal title="Hibernated menus" onClose={()=>setShowHibernated(false)}><div className="space-y-2">{menus.filter(m=>m.hidden||menuIsAutoHibernated(m)).map(m=><div key={m.id} className="flex flex-wrap gap-2 rounded border p-2"><button className="underline" data-menu-name={m.name} onClick={()=>{openMenu(m.id);setShowHibernated(false);}}>{m.name}</button><button className="rounded border p-2" onClick={()=>setMenus(current=>current.map(candidate=>candidate.id===m.id?{...candidate,hidden:false,restoredActiveEnd:candidate.activeEnd || ""}:candidate))}>Restore</button></div>)}</div></Modal>}

      {showCentricIds && selectedMenu && <CentricIdPanel key={selectedMenu.id} menu={selectedMenu} groups={ssmtData.modifierGroups} onClose={()=>setShowCentricIds(false)} onApply={linked=>{updateSelectedMenu({centricLink:linked.centricLink});setCopiedFieldNotice("Centric IDs attached to this draft. Use Save SSMT workspace to persist.");}} />}
      {sidesPreview && <Modal title="Import Sides as Modifier Group" onClose={()=>setSidesPreview(null)}><p>Copy {sidesPreview.choices.length} sides into one new Force group. Title, minimum and maximum stay blank. All prices are zero.</p>{sidesPreview.choices.map(choice=><p key={choice.id}>{choice.label} | MRN {choice.mrn}</p>)}<button className="rounded border p-3" disabled={!sidesPreview.choices.length || modifierDialog?.item.lockedForCentric || modifierDialog?.groups.length>=MAX_MODIFIER_GROUPS_PER_ITEM} onClick={()=>{if(!modifierDialog || modifierDialog.item.lockedForCentric || modifierDialog.groups.length>=MAX_MODIFIER_GROUPS_PER_ITEM)return;const group=sidesPreview;setSsmtData(current=>({...current,modifierGroups:[...current.modifierGroups,group]}));updateItem(modifierDialog.item.id,{modifierGroups:[...(modifierDialog.item.modifierGroups || []),group.id]});setModifierDialog(current=>({...current,item:{...current.item,modifierGroups:[...(current.item.modifierGroups || []),group.id]},groups:[...current.groups,group]}));setSidesPreview(null);}}>Import sides</button></Modal>}
      {reusePanel && <SsmtReusePanel key={reusePanel.mode==="fixy" ? "fixy-batch" : `${reusePanel.item?.id || reusePanel.mode}-${reusePanel.initialSourceId || ""}-${reusePanel.initialItemId || ""}`} {...reusePanel} onChooseItem={item=>setReusePanel({mode:"fixy",item})} station={activeStation} menus={menus} menu={reuseDestination} groups={ssmtData.modifierGroups} onClose={()=>setReusePanel(null)} onApply={result=>{
        if(result.fixys){setMenus(current=>current.map(menu=>menu.id===selectedMenu.id?{...menu,items:menu.items.map(item=>result.fixys[item.id] && !item.lockedForCentric && isMenuItem(item)?{...item,fohColumn:result.fixys[item.id]}:item)}:menu));}
        else if (result.fixy) updateItem(reusePanel.item.id, {fohColumn:result.fixy});
        else {
          setSsmtData(current=>({...current,modifierGroups:[...current.modifierGroups,...result.groups]}));
          if(result.items) { result.items=result.items.map(copy=>({...copy,weeks:rotationWeek?[rotationWeek]:copy.weeks || []})); updateSelectedMenu({items:reusePanel.replaceItemId ? selectedMenu.items.flatMap(item=>item.id === reusePanel.replaceItemId ? result.items.map((copy,index)=>index === 0 ? {...copy,id:item.id,reviewInvalidated:!!item.reviewInvalidated || copy.mrn!==item.mrn,additionalSubmenuIds:item.additionalSubmenuIds || []} : copy) : [item]) : [...selectedMenu.items,...result.items]}); }
          else {
            updateItem(reusePanel.item.id,{modifierGroups:[...(reusePanel.item.modifierGroups||[]),...result.groups.map(g=>g.id)]});
            setModifierDialog(current=>current?{...current,item:{...current.item,modifierGroups:[...(current.item.modifierGroups||[]),...result.groups.map(g=>g.id)]},groups:[...current.groups,...result.groups]}:current);
          }
        }
      }}/>}

      {modifierDialog && !sidesPreview && (
        <Modal title="Modifier detail" size="wide" onClose={() => setModifierDialog(null)} headerContent={
          <>
            <h3 data-testid="modifier-item-heading" className="text-lg font-black text-slate-900">{modifierDialog.item.label || modifierDialog.item.name} <span className="break-all text-sm font-bold text-slate-600">MRN: {modifierDialog.item.mrn || "Not available"}</span></h3>
            {copiedFieldNotice && <p role="status" className="mt-1 break-words text-xs font-bold text-emerald-800">{copiedFieldNotice}</p>}
          </>
        }>
          <div className="space-y-3">
            <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
              <p className="text-sm font-semibold leading-6 text-slate-700">For {modifierDialog.item.label || modifierDialog.item.name}, copy places a modifier group on the SSMT clipboard for paste onto another item. Choose prices from Pricing Structure or the free modifier option.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="rounded border bg-white p-2 text-xs font-bold disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-60" title={modifierDialog.item.lockedForCentric ? "Unlock this item to load modifier groups from another menu." : "Load modifier groups from another menu"} disabled={Boolean(modifierDialog.item.lockedForCentric)} onClick={()=>setReusePanel({mode:"groups",item:modifierDialog.item})}>Load Modifier Groups</button>
                {modifierDialog.item.lockedForCentric && <span className="text-xs font-bold text-slate-600">Item locked: unlock it to load modifier groups.</span>}
                <button type="button" onClick={() => manualSaveWorkspace("modifiers")} className="inline-flex items-center justify-center gap-2 rounded-lg border border-sky-700 bg-sky-700 px-3 py-2 text-xs font-black text-white hover:bg-sky-800">
                  <Save size={14} /> Save modifiers
                </button>
                {modifierClipboard && (
                  <button type="button" onClick={() => pasteModifierGroup()} disabled={modifierDialog.groups.length >= MAX_MODIFIER_GROUPS_PER_ITEM} className="inline-flex items-center justify-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-3 py-2 text-xs font-black text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400">
                    <Copy size={14} /> Paste modifier group
                  </button>
                )}
                <button type="button" onClick={addModifierGroup} disabled={modifierDialog.groups.length >= MAX_MODIFIER_GROUPS_PER_ITEM} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-black text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400">
                  <Plus size={14} /> Add modifier group
                </button><button type="button" className="rounded border bg-white p-2 text-xs font-bold disabled:opacity-40" disabled={modifierDialog.item.lockedForCentric || modifierDialog.groups.length>=MAX_MODIFIER_GROUPS_PER_ITEM} onClick={()=>setSidesPreview(sidesModifierGroup(builderItems,ssmtData.areaOrder))}>Import Sides as Modifier Group</button>
              </div>
            </div>
            <div className="grid gap-2 md:grid-cols-4">
              {modifierClipboardSlots.map((slot, index) => (
                <div key={slot.id} className="rounded-lg border border-slate-300 bg-white p-2 text-xs font-bold text-slate-700">
                  <p className="font-black text-slate-950">{slot.label}: {slot.group?.name || "Empty slot"}</p>
                  {slot.group ? (
                    <div className="mt-2 flex items-stretch gap-1">
                      <button type="button" onClick={() => pasteModifierGroup(slot.group)} disabled={modifierDialog.groups.length >= MAX_MODIFIER_GROUPS_PER_ITEM} className="inline-flex w-3/4 items-center justify-center gap-1 rounded-md border border-emerald-700 bg-emerald-700 px-2 py-1 text-[11px] font-black text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-400">
                        <Copy size={13} /> Paste slot {index + 1}
                      </button>
                      <button type="button" onClick={() => clearModifierClipboardSlot(index)} aria-label={`Clear slot ${index + 1}`} className="inline-flex w-1/4 items-center justify-center rounded-md border border-red-300 bg-red-50 px-2 py-1 text-[11px] font-black text-red-800 hover:bg-red-100">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-[11px] text-slate-500">Save a group here.</p>
                  )}
                </div>
              ))}
            </div>
            {copiedModifierNotice && <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-black text-emerald-900">{copiedModifierNotice}</p>}
            {!modifierDialog.groups.length && (
              <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm font-bold text-slate-600">No modifier groups attached.</p>
            )}
            {resolveSsmtModifierPrices(modifierDialog.groups, ssmtData.priceBook).map((group) => {
              const modifierType = modifierTypeForGroup(group);
              const typeStyle = MODIFIER_TYPE_STYLES[modifierType] || MODIFIER_TYPE_STYLES.Addition;
              const ModifierTypeIcon = typeStyle.Icon;
              return (
              <section
                key={group.id}
                data-testid={`ssmt-modifier-group-${group.id}`}
                data-modifier-type={modifierType}
                draggable
                onDragStart={() => { draggedModifierGroupIdRef.current = group.id; }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => moveModifierGroup(draggedModifierGroupIdRef.current, group.id)}
                className={`overflow-hidden rounded-lg border ${typeStyle.borderClass} ${typeStyle.cardClass}`}
                style={group.lockedForCentric ? { borderColor: "#059669", borderWidth: "2px" } : undefined}
              >
                <div className={`grid gap-3 border-b p-3 lg:grid-cols-[auto_minmax(0,1fr)_230px_130px_130px] lg:items-end ${typeStyle.headerClass}`}>
                  <span className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-white shadow-sm ${typeStyle.iconClass}`} title={`${modifierType} modifier group`}>
                    <ModifierTypeIcon size={19} />
                  </span>
                  <label className="grid min-w-0 gap-1">
                    <CentricIdBadge menu={selectedMenu} type="Modifier Groups" localId={group.id} />
                    <span className={`text-xs font-bold ${modifierIsForced(group) ? "text-indigo-800" : "text-slate-600"}`} data-testid="modifier-required-status">{modifierIsForced(group) ? `Forced · choose at least ${group.minQty}` : "Optional · no minimum required"}</span>
                    <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Modifier group name</span>
                    <input
                      aria-label="Modifier group name"
                      value={group.name}
                      onChange={(event) => updateModifierGroupDraft(group.id, { name: event.target.value })}
                      onBlur={(event) => updateModifierGroup(group.id, { name: event.target.value })}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") updateModifierGroup(group.id, { name: event.currentTarget.value });
                      }}
                      readOnly={Boolean(group.lockedForCentric)}
                      className={`w-full min-w-0 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-black outline-none focus:border-emerald-500 ${group.lockedForCentric ? "cursor-copy bg-emerald-50" : "bg-white"}`}
                    />
                  </label>
                  <label className="grid min-w-0 gap-1">
                    <span className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">Modifier group type</span>
                    <select
                      aria-label="Modifier group type"
                      value={modifierType}
                      onChange={(event) => updateModifierGroup(group.id, { modifierType: event.target.value })}
                      disabled={Boolean(group.lockedForCentric)}
                      className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-black"
                    >
                      {MODIFIER_TYPES.map((type) => <option key={type} value={type}>{{Force: "Make It Mine", Remove: "Customize (Remove)", Addition: "Make It Better (Addition)", Custom: "Custom"}[type]}</option>)}
                    </select>
                  </label>
                  <label className="grid min-w-0 gap-1">
                    <span className="block max-w-full whitespace-normal text-[10px] font-black uppercase leading-3 tracking-[0.08em] text-slate-500">Min selections</span>
                    <input type="number" min="0" aria-label="Minimum selections" value={group.minQty ?? ""} onChange={(event) => updateModifierGroup(group.id, { minQty: event.target.value })} readOnly={Boolean(group.lockedForCentric)} className={`w-full min-w-0 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-black outline-none focus:border-emerald-500 ${group.lockedForCentric ? "cursor-copy bg-emerald-50" : "bg-white"}`} />
                  </label>
                  <label className="grid min-w-0 gap-1">
                    <span className="block max-w-full whitespace-normal text-[10px] font-black uppercase leading-3 tracking-[0.08em] text-slate-500">Max selections</span>
                    <input type="number" min="0" aria-label="Maximum selections" value={group.maxQty ?? ""} onChange={(event) => updateModifierGroup(group.id, { maxQty: event.target.value })} readOnly={Boolean(group.lockedForCentric)} className={`w-full min-w-0 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-black outline-none focus:border-emerald-500 ${group.lockedForCentric ? "cursor-copy bg-emerald-50" : "bg-white"}`} />
                  </label>
                  <div className="flex flex-wrap gap-2 lg:col-start-2 lg:col-span-4 lg:justify-start">
                    <button type="button" onClick={() => addModifierChoice(group.id)} disabled={Boolean(group.lockedForCentric)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-black text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400">
                      <Plus size={14} /> Add modifier item line
                    </button>
                    <button type="button" onClick={() => requestDelete({ type: "modifier-group", id: group.id, name: group.name })} disabled={Boolean(group.lockedForCentric)} className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-black text-red-800 hover:bg-red-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400">
                      <Trash2 size={14} /> Delete modifier group
                    </button>
                    {modifierClipboardSlots.map((slot, index) => (
                      <button key={slot.id} type="button" onClick={() => saveModifierGroupToClipboardSlot(group, index)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-black text-slate-800 hover:bg-slate-100">
                        <Copy size={14} /> Save group to slot {index + 1}
                      </button>
                    ))}
                    <button type="button" onClick={() => toggleModifierGroupLock(group.id)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-black ${group.lockedForCentric ? "border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800" : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100"}`} aria-label={`${group.lockedForCentric ? "Unlock" : "Lock"} modifier group ${group.name}`}>
                      {group.lockedForCentric ? <Lock size={14} /> : <Unlock size={14} />} {group.lockedForCentric ? "Locked" : "Lock group"}
                    </button>
                  </div>
                </div>

                <p className="px-3 py-2 text-xs text-slate-600">Arrow keys move between fields. Paste one Excel column into name, description, MRN or calories to fill down, replacing that column from the selected row and adding lines as needed.</p>
                <div className="max-h-[52vh] overflow-auto bg-white">
                  <table className="w-full min-w-[1340px] table-fixed border-collapse text-left text-xs">
                    <colgroup>
                      <col className="w-[155px]" />
                      <col className="w-[190px]" />
                      <col className="w-[96px]" />
                      <col className="w-[70px]" />
                      <col className="w-[130px]" />
                      <col className="w-[590px]" />
                      <col className="w-[109px]" />
                    </colgroup>
                    <thead className="sticky top-0 bg-slate-100 font-black uppercase tracking-[0.1em] text-slate-600">
                      <tr>
                        {["Modifier name", "Description", "MRN", "Calories", "Price", "Area prices", "Actions"].map((header) => (
                          <th key={header} className="border-b border-slate-400 px-2 py-1.5">{header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody onKeyDown={modifierGridKeyDown} onPaste={(event) => pasteModifierColumn(event, group)}>
                      {(group.choices || []).map((choice) => (
                        <tr key={choice.id} className="align-top odd:bg-white even:bg-slate-100/80">
                          <td className="border-b border-slate-400 px-2 py-0.5">
                            <CentricIdBadge menu={selectedMenu} type="Modifiers" localId={`${group.id}/${choice.id}`} />
                            <input
                              aria-label="Modifier name"
                              value={choice.label || ""}
                              onChange={(event) => updateModifierChoice(group.id, choice.id, { label: event.target.value })}
                              readOnly={Boolean(group.lockedForCentric)}
                              onClick={group.lockedForCentric ? (event) => { event.currentTarget.select(); copyForCentric(choice.label, "Modifier name"); } : undefined}
                              className={`w-full min-w-0 rounded-md border border-slate-300 px-2 py-1 text-xs font-normal outline-none focus:border-emerald-500 ${group.lockedForCentric ? "cursor-copy bg-emerald-50" : "bg-white"}`}
                            />
                          </td>
                          <td className="border-b border-slate-400 px-2 py-0.5">
                            <textarea
                              aria-label="Modifier description"
                              value={choice.description || ""}
                              onChange={(event) => updateModifierChoice(group.id, choice.id, { description: event.target.value })}
                              readOnly={Boolean(group.lockedForCentric)}
                              onClick={group.lockedForCentric ? (event) => { event.currentTarget.select(); copyForCentric(choice.description, "Modifier description"); } : undefined}
                              className={`h-10 w-full min-w-0 resize-y rounded-md border border-slate-300 px-2 py-1 text-xs font-normal leading-4 outline-none focus:border-emerald-500 ${group.lockedForCentric ? "cursor-copy bg-emerald-50" : "bg-white"}`}
                            />
                          </td>
                          <td className="border-b border-slate-400 px-2 py-0.5">
                            <input
                              aria-label="Modifier MRN"
                              value={choice.mrn || ""}
                              onChange={(event) => updateModifierChoice(group.id, choice.id, { mrn: event.target.value })}
                              readOnly={Boolean(group.lockedForCentric)}
                              title="Click to copy MRN"
                              onClick={(event) => { event.currentTarget.select(); copyForCentric(event.currentTarget.value, "Modifier MRN"); }}
                              className={`w-full min-w-0 rounded-md border border-slate-300 px-2 py-1 font-mono text-xs font-normal outline-none focus:border-emerald-500 ${group.lockedForCentric ? "cursor-copy bg-emerald-50" : "bg-white"}`}
                            />
                          </td>
                          <td className="border-b border-slate-400 px-2 py-0.5">
                            <input
                              aria-label="Modifier calories"
                              value={choice.calories || ""}
                              onChange={(event) => updateModifierChoice(group.id, choice.id, { calories: event.target.value })}
                              readOnly={Boolean(group.lockedForCentric)}
                              onClick={group.lockedForCentric ? (event) => { event.currentTarget.select(); copyForCentric(choice.calories, "Modifier calories"); } : undefined}
                              className={`w-full min-w-0 rounded-md border border-slate-300 px-2 py-1 text-xs font-normal outline-none focus:border-emerald-500 ${group.lockedForCentric ? "cursor-copy bg-emerald-50" : "bg-white"}`}
                            />
                          </td>
                          <td className="border-b border-slate-400 px-2 py-0.5">
                            <select
                              aria-label="Modifier price"
                              value={choice.priceSelectorId || ""}
                              onChange={(event) => updateModifierChoice(group.id, choice.id, { priceSelectorId: event.target.value })}
                              disabled={Boolean(group.lockedForCentric)}
                              className="w-full min-w-0 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-900"
                            >
                              <option value="">Select price (star = workbook or approved no-side)</option>
                              <option value={FREE_MODIFIER_PRICE_ID} data-price-kind="modifier">$0.00 - Modifier Free</option>
                              {categoryPriceOptions(modifierPriceOptions, choice.priceSelectorId).map((price) => (
                                <option key={price.id} value={price.id} data-price-kind={price.modifierOnly ? "modifier" : "standard"}>{categoryPriceLabel(price)}</option>
                              ))}
                            </select>
                            <p className="mt-0.5 text-[10px] font-bold leading-3 text-slate-500">{choice.price || "TBD"}</p>
                          </td>
                          <td className="border-b border-slate-400 px-2 py-0.5">
                            <div className={SSMT_AREA_PRICE_GRID_CLASS}>
                              {ssmtData.areaOrder.map((area) => (
                                <span key={area} className="flex min-w-0 flex-col items-center rounded border border-slate-300 bg-white px-1 py-0.5 text-center">
                                  <span className="font-black text-slate-500">{area}</span>
                                  <span>{choice.areaPrices?.[area] === 0 ? 0 : choice.areaPrices?.[area] || "TBD"}</span>
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="border-b border-slate-400 px-2 py-0.5">
                            <button type="button" aria-label="Delete modifier item line" onClick={() => requestDelete({ type: "modifier-item", groupId: group.id, id: choice.id, name: choice.label || "modifier item" })} disabled={Boolean(group.lockedForCentric)} className="inline-flex w-full min-w-0 items-center justify-center gap-1 rounded-md border border-red-300 bg-red-50 px-2 py-1 text-[11px] font-black text-red-800 hover:bg-red-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400">
                              <Trash2 size={13} /> Delete
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!group.choices?.length && (
                    <div className="p-4 text-sm font-bold text-slate-600">No modifier item lines yet.</div>
                  )}
                </div>
              </section>
              );
            })}
          </div>
        </Modal>
      )}

      {flagModals}

      {deletePriceId && <Modal title="Delete current pricing row" onClose={() => setDeletePriceId("")}>
        <div className="space-y-4">
          <p className="rounded border-2 border-amber-400 bg-amber-50 p-3 font-bold text-amber-950">Caution: remove {priceToDelete?.selectorLabel || "this row"} from the current price bracket?</p>
          <div className="space-y-1 font-semibold">
            <p>Menu items using this row: {deletePriceUsage.menuItems}</p>
            <p>Modifier choices using this row: {deletePriceUsage.modifierChoices}</p>
            <p>Saved clipboard choices using this row: {deletePriceUsage.clipboardChoices}</p>
          </div>
          <label className="grid gap-2 font-bold">Replacement pricing row
            <select aria-label="Replacement pricing row" value={replacementPriceId} onChange={event => setReplacementPriceId(event.target.value)} className="w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2">
              <option value="">{deletePriceUsage.total > 0 ? "Choose a replacement before deleting" : "No replacement needed (unused row)"}</option>
              {ssmtData.priceBook.filter(row => row.id !== deletePriceId && ssmtData.priceBook.filter(candidate => candidate.id === row.id).length === 1).sort(comparePricesHighToLow).map(row => <option key={row.id} value={row.id}>{isStarredPrice(row) ? "★ " : ""}{row.selectorLabel || row.category}</option>)}
            </select>
          </label>
          {deletePriceUsage.total > 0 && <p role="alert" className="font-bold text-red-800">Reassign these links before deleting. This includes historical or hidden menus. The selected replacement prices will apply to every linked item and modifier.</p>}
          {deletePriceUsage.inPlannedBook && <p className="font-bold text-amber-900">The planned price increase still contains this row and may restore it when activated.</p>}
          <p className="text-sm text-slate-700">Items and their other details are preserved. Reassignment updates price links and saved prices to the replacement. Planned pricing and pricing archives are preserved. Use Save SSMT workspace to save your change.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setDeletePriceId("")} className="rounded-lg border border-slate-300 px-4 py-2 font-bold">Cancel</button>
            <button type="button" disabled={!canDeletePrice} onClick={confirmDeletePrice} className="rounded-lg bg-red-700 px-4 py-2 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{replacementPriceId ? "Reassign and delete" : "Delete pricing row"}</button>
          </div>
        </div>
      </Modal>}
      {deleteRequest && (
        <DeleteConfirmationModal
          request={deleteRequest}
          confirmed={deleteConfirmed}
          onConfirmedChange={setDeleteConfirmed}
          confirmText={deleteConfirmText}
          onConfirmTextChange={setDeleteConfirmText}
          onClose={() => {
            setDeleteRequest(null);
            setDeleteConfirmed(false);
            setDeleteConfirmText("");
          }}
          onDelete={confirmDelete}
        />
      )}
      {clearFlagsPrompt && (
        <Modal title="Clear flags on this menu" onClose={() => setClearFlagsPrompt(false)}>
          <div className="space-y-4">
            <p className="text-sm font-semibold leading-6 text-slate-700">
              Clear all {selectedMenuFlags.length} saved flag{selectedMenuFlags.length === 1 ? "" : "s"} on {selectedMenu.name}? Flags are report-only and are not sent anywhere by clearing — use Report flags first if you still need to email them. This cannot be undone.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => setClearFlagsPrompt(false)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-black text-slate-800 hover:bg-slate-100">
                Keep flags
              </button>
              <button type="button" onClick={clearSelectedMenuFlags} className="inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-4 py-2 text-sm font-black text-white hover:bg-slate-800">
                <Trash2 size={16} /> Clear flags
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Metric({ icon: Icon, label, value }) {
  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-black uppercase tracking-[0.14em] text-slate-500">{label}</p>
        <Icon size={18} className="text-emerald-700" />
      </div>
      <p className="mt-3 text-3xl font-black text-slate-950">{value}</p>
    </article>
  );
}

function Modal({ title, children, onClose, size = "default", headerContent }) {
  const widthClass = size === "wide" ? "w-[98vw] max-w-[1700px]" : "w-full max-w-3xl";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[88vh] ${widthClass} ${headerContent ? "flex flex-col overflow-hidden" : "overflow-y-auto"} rounded-lg border border-slate-200 bg-white p-5 shadow-2xl`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex shrink-0 items-start justify-between gap-4">
          <h2 className="text-2xl font-black text-slate-950">{title}</h2>
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 hover:bg-slate-100" aria-label={`Close ${title}`}>
            <X size={18} />
          </button>
        </div>
        {headerContent ? (
          <>
            <div className="shrink-0 border-b border-slate-200 pb-3">{headerContent}</div>
            <div data-testid="modal-scroll-body" className="min-h-0 overflow-y-auto overscroll-contain pt-3">{children}</div>
          </>
        ) : children}
      </section>
    </div>
  );
}

function DeleteConfirmationModal({ request, confirmed, onConfirmedChange, confirmText, onConfirmTextChange, onClose, onDelete }) {
  const labelByType = {
    menu: "Delete menu",
    item: "Delete item",
    divider: "Delete divider",
    submenu: "Delete sub menu",
    "modifier-group": "Delete modifier group",
    "modifier-item": "Delete modifier item",
  };
  const title = labelByType[request.type] || "Delete item";
  const targetName = request.name || "selected item";
  const isMenuDelete = request.type === "menu";
  const deleteEnabled = isMenuDelete ? confirmText === targetName : confirmed;

  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm font-bold leading-6 text-slate-700">
          This deletes the app-side SSMT record only: <span className="font-black text-slate-950">{targetName}</span>.
        </p>
        {isMenuDelete ? (
          <label className="block rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-sm font-black text-red-900">
            <span>Retype menu name</span>
            <input
              value={confirmText}
              onChange={(event) => onConfirmTextChange(event.target.value)}
              aria-label="Retype menu name"
              className="mt-2 w-full rounded-md border border-red-300 bg-white px-3 py-2 text-sm font-bold text-slate-950 outline-none focus:border-red-600"
            />
          </label>
        ) : (
          <label className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-sm font-black text-red-900">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => onConfirmedChange(event.target.checked)}
              aria-label={`Confirm delete ${targetName}`}
            />
            Confirm delete
          </label>
        )}
        <button type="button" onClick={onDelete} disabled={!deleteEnabled} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-3 text-sm font-black text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:bg-slate-300">
          <Trash2 size={18} /> {title}
        </button>
      </div>
    </Modal>
  );
}
