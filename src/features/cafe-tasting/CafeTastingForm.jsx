import React, { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Camera, CheckCircle2, Download, Loader2, Plus, Settings2, Smartphone, X } from "lucide-react";
import { getRecipeLibraryPhoto } from "../../data/recipeLibraryAssets.js";
import { normalizeRecipeLibraryItem } from "../recipe-database/recipeLibraryModel.js";

const SLOT_COUNT = 4;
const MAX_PHOTO_COUNT = 3;
const INSTALL_SESSION_KEY = "cafeTastingInstallPromptSeen";
const INSTALL_DISMISSED_KEY = "cafeTastingInstallPromptDismissed";

function isInstalledApp() {
  return window.matchMedia("(display-mode: standalone)").matches
    || window.matchMedia("(display-mode: minimal-ui)").matches
    || window.navigator.standalone === true;
}

function isMobileOrTablet() {
  return window.matchMedia("(max-width: 1024px), (pointer: coarse)").matches;
}

function isIosDevice() {
  return /iPad|iPhone|iPod/.test(window.navigator.userAgent)
    || (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
}

function storageHas(storage, key) {
  try { return storage.getItem(key) === "true"; } catch { return false; }
}

function storageSet(storage, key) {
  try { storage.setItem(key, "true"); } catch {}
}

const TWO_OPTION_FIELDS = ["1. Plate Appeal", "1. Plate Arrangement", "1. Plate Edges", "1. Garnish"];
const PORTION_OPTION_FIELDS = ["2. Protein Portion", "2. Side 1 Portion", "2. Side 2 Portion", "2. Sauce Portion"];
const FIVE_OPTION_FIELDS = ["3. Temperature", "3. Doneness", "3. Seasoning", "3. Flavor Balance", "3. Texture", "3. Overall Taste"];
const ALIGNED_OPTION_FIELDS = ["4. Cooking Method", "4. Ingredients", "4. Correct Sides", "4. Substitutions"];
const RATING_FIELDS = [...TWO_OPTION_FIELDS, ...PORTION_OPTION_FIELDS, ...FIVE_OPTION_FIELDS, ...ALIGNED_OPTION_FIELDS];

// Mirrors the section names already used in the "Reporting Automation to Chef/Director"
// email template, so the form reads the same way the resulting email does.
const RATING_SECTIONS = [
  { number: 1, title: "Visual Presentation", fields: TWO_OPTION_FIELDS, noteKey: "1. Plating Notes", noteLabel: "Plating Notes", badge: "bg-sky-100 text-sky-700", border: "border-sky-200" },
  { number: 2, title: "Portion Accuracy", fields: PORTION_OPTION_FIELDS, noteKey: "2. Portion Notes", noteLabel: "Portion Notes", badge: "bg-amber-100 text-amber-700", border: "border-amber-200" },
  { number: 3, title: "Taste & Seasoning", fields: FIVE_OPTION_FIELDS, noteKey: "3. Taste Notes", noteLabel: "Taste Notes", badge: "bg-rose-100 text-rose-700", border: "border-rose-200" },
  { number: 4, title: "Menu Alignment", fields: ALIGNED_OPTION_FIELDS, noteKey: "4. Recipe Notes", noteLabel: "Recipe Notes", badge: "bg-violet-100 text-violet-700", border: "border-violet-200" },
];

const NOTE_FIELDS = RATING_SECTIONS.map((section) => ({ key: section.noteKey, label: section.noteLabel }));

// Best-guess keyword -> Station Name mapping from the menu name. Menu Library menu names
// are cafe-specific rotation names (e.g. "AMZ: Andes"), not the fixed Station Name list, so
// this is a heuristic starting point -- Station stays visible and editable so it can be
// corrected when the guess misses.
const STATION_KEYWORDS = [
  ["breakfast", "Breakfast"],
  ["fish", "Fish Market"],
  ["salt & char", "Salt & Char"],
  ["salt and char", "Salt & Char"],
  ["street eats", "Street Eats"],
  ["taco", "Taco Total"],
  ["yakisoba", "WOK"],
  ["teriyaki", "WOK"],
  ["wok", "WOK"],
  ["pizza", "Pizza"],
  ["flatbread", "Pizza"],
  ["pho", "Noodles"],
  ["chiang mai", "Noodles"],
  ["noodle", "Noodles"],
  ["greens & grains", "Salad"],
  ["greens and grains", "Salad"],
  ["global grains", "Salad"],
  ["salad", "Salad"],
  ["sandwich", "Deli"],
  ["paninoteca", "Deli"],
  ["carvery", "Grill"],
  ["bbq", "Grill"],
  ["grill", "Grill"],
  ["bibimbowl", "Glo-Bowl"],
  ["bowl inc", "Glo-Bowl"],
  ["q bowl", "Glo-Bowl"],
  ["poke", "Glo-Bowl"],
  ["market window", "Market Window"],
  ["smoothie", "Market Window"],
  ["roti", "Roti"],
];

function guessStationFromMenu(menu, stationOptions) {
  if (!menu) return "";
  const normalized = menu.toLowerCase();
  const match = STATION_KEYWORDS.find(([keyword]) => normalized.includes(keyword));
  const guess = match ? match[1] : "Global";
  return stationOptions.length && !stationOptions.includes(guess) ? "" : guess;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function emptyRatings() {
  return Object.fromEntries(RATING_FIELDS.map((field) => [field, ""]));
}

function emptyNotes() {
  return Object.fromEntries(NOTE_FIELDS.map(({ key }) => [key, ""]));
}

function emptySlots() {
  return Array.from({ length: SLOT_COUNT }, () => ({ itemKey: "", raw: null }));
}

function itemPhoto(row) {
  if (!row) return null;
  const documents = Array.isArray(row.recipe_documents) ? row.recipe_documents : [];
  const photoDocument = documents.find((document) => document?.document_type === "item-photo" && document?.is_active !== false);
  if (photoDocument?.signed_url) {
    return { src: photoDocument.signed_url, alt: row.display_name || row.recipe_name || "Menu item photo" };
  }
  const localPhoto = getRecipeLibraryPhoto(row.raw || row);
  return localPhoto ? { src: localPhoto.src, alt: localPhoto.alt || row.display_name } : null;
}

function itemLabel(row) {
  const name = row.display_name || row.recipe_name || row.short_name || "Unnamed item";
  const portion = row.portion_oz != null && row.portion_oz !== "" ? ` (${row.portion_oz} oz)` : "";
  return `${name}${portion}`;
}

const ITEM_CATEGORY_ORDER = ["Entree", "Sides", "Sub Recipes", "Extensions", "Other"];

function itemCategoryLabel(row) {
  const category = String(row?.category || row?.category_group || "").trim().toLowerCase();
  if (category === "entree") return "Entree";
  if (category === "side") return "Sides";
  if (category === "subrecipe" || category === "sub recipe") return "Sub Recipes";
  if (category === "extension") return "Extensions";
  return "Other";
}

function groupVisibleMenuItems(rows, allowedCategories = ITEM_CATEGORY_ORDER) {
  const visible = new Map();
  rows.forEach((row) => {
    const key = itemLabel(row).trim().toLowerCase();
    if (!visible.has(key)) visible.set(key, row);
  });
  return allowedCategories.map((label) => ({ label, rows: Array.from(visible.values()).filter((row) => itemCategoryLabel(row) === label).sort((a, b) => itemLabel(a).localeCompare(itemLabel(b))) })).filter((group) => group.rows.length);
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.message || `Request to ${url} failed.`);
  }
  return payload;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Unable to read the selected photo."));
    reader.readAsDataURL(file);
  });
}


function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => { URL.revokeObjectURL(objectUrl); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error("Unable to prepare the selected photo.")); };
    image.src = objectUrl;
  });
}

function canvasToJpeg(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Unable to prepare the selected photo.")), "image/jpeg", quality);
  });
}

function isHeicPhoto(file) {
  const name = String(file?.name || "").toLowerCase();
  const type = String(file?.type || "").toLowerCase();
  return type === "image/heic" || type === "image/heif" || name.endsWith(".heic") || name.endsWith(".heif");
}

async function browserReadablePhoto(file) {
  if (!isHeicPhoto(file)) return file;
  const { default: heic2any } = await import("heic2any");
  const converted = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 });
  const jpeg = Array.isArray(converted) ? converted[0] : converted;
  if (!(jpeg instanceof Blob)) throw new Error("Unable to convert the selected HEIC photo.");
  return new File([jpeg], `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
}

async function preparePhotoUpload(file) {
  const readableFile = await browserReadablePhoto(file);
  const image = await loadPhoto(readableFile);
  const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  let quality = 0.82;
  let dataUrl = "";
  do {
    dataUrl = await readFileAsDataUrl(await canvasToJpeg(canvas, quality));
    quality -= 0.12;
  } while (dataUrl.length > 3_500_000 && quality >= 0.46);
  if (dataUrl.length > 3_500_000) throw new Error("The selected photo is too large to upload. Please choose a smaller photo.");
  const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
  return { dataUrl, fileName: `${baseName}.jpg` };
}

export default function CafeTastingForm({ onBackToPlatform }) {
  const [schema, setSchema] = useState(null);
  const [schemaError, setSchemaError] = useState("");
  const [menus, setMenus] = useState([]);
  const [selectedMenu, setSelectedMenu] = useState("");
  const [menuItems, setMenuItems] = useState([]);
  const [menuItemsLoading, setMenuItemsLoading] = useState(false);
  const [slots, setSlots] = useState(emptySlots());

  const [date, setDate] = useState(todayIso());
  const [cafeName, setCafeName] = useState("");
  const [stationName, setStationName] = useState("");
  const [stationTouched, setStationTouched] = useState(false);
  const [tasters, setTasters] = useState([]);
  const [dishName, setDishName] = useState("");
  const [dishNameTouched, setDishNameTouched] = useState(false);
  const [actualPortion, setActualPortion] = useState("");
  const [ratings, setRatings] = useState(emptyRatings());
  const [notes, setNotes] = useState(emptyNotes());
  const [strengths, setStrengths] = useState("");
  const [opportunities, setOpportunities] = useState("");
  const [photoFiles, setPhotoFiles] = useState([]);
  const [photoPreviews, setPhotoPreviews] = useState([]);
  const [photoError, setPhotoError] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState(null);

  const [showRouting, setShowRouting] = useState(false);
  const [routes, setRoutes] = useState([]);
  const [installEligible, setInstallEligible] = useState(() => isMobileOrTablet() && !isInstalledApp());
  const [showInstallSuggestion, setShowInstallSuggestion] = useState(() => isMobileOrTablet()
    && !isInstalledApp()
    && !storageHas(window.sessionStorage, INSTALL_SESSION_KEY)
    && !storageHas(window.localStorage, INSTALL_DISMISSED_KEY));
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState(null);

  useEffect(() => {
    const onBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setDeferredInstallPrompt(event);
    };
    const onInstalled = () => {
      setInstallEligible(false);
      setShowInstallSuggestion(false);
      setShowInstallHelp(false);
      setDeferredInstallPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  useEffect(() => {
    let cancelled = false;
    fetchJson("/api/smartsheet/records?dataset=cafe-tasting&diagnostic=columns")
      .then((payload) => {
        if (cancelled) return;
        setSchema(payload.rawColumns || []);
      })
      .catch((error) => {
        if (!cancelled) setSchemaError(error.message);
      });
    fetchJson("/api/recipe-library?scope=summary")
      .then((payload) => {
        if (cancelled) return;
        setMenus((payload.menus || []).map((entry) => entry.menu).filter(Boolean));
      })
      .catch(() => {});
    fetchJson("/api/smartsheet/records?dataset=cafe-tasting-routing")
      .then((payload) => {
        if (cancelled) return;
        setRoutes(payload.records || []);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!selectedMenu) {
      setMenuItems([]);
      return;
    }
    let cancelled = false;
    setMenuItemsLoading(true);
    fetchJson(`/api/recipe-library?scope=menu&menu=${encodeURIComponent(selectedMenu)}`)
      .then((payload) => {
        if (cancelled) return;
        setMenuItems((payload.rows || []).map(normalizeRecipeLibraryItem));
      })
      .catch(() => {
        if (!cancelled) setMenuItems([]);
      })
      .finally(() => {
        if (!cancelled) setMenuItemsLoading(false);
      });
    return () => { cancelled = true; };
  }, [selectedMenu]);

  const columnByTitle = useMemo(() => {
    const map = new Map();
    (schema || []).forEach((column) => map.set(column.title, column));
    return map;
  }, [schema]);

  const cafeOptions = useMemo(() => Array.from(new Set(routes
    .map((route) => String(route.Cafe || "").trim())
    .filter(Boolean)))
    .sort((left, right) => left.localeCompare(right)), [routes]);
  const stationOptions = useMemo(() => columnByTitle.get("Station Name")?.options || [], [columnByTitle]);
  const tasterOptions = useMemo(() => columnByTitle.get("Taster")?.contactOptions || [], [columnByTitle]);
  const optionsFor = (title) => columnByTitle.get(title)?.options || [];

  const targetPortionSummary = useMemo(() => {
    const selectedRows = slots.map((slot) => slot.raw).filter(Boolean);
    const missingRows = selectedRows.filter((row) => {
      const weight = Number(row.portion_oz);
      return !Number.isFinite(weight) || weight <= 0;
    });
    const total = selectedRows.reduce((sum, row) => sum + Number(row.portion_oz || 0), 0);
    return {
      value: selectedRows.length && !missingRows.length && total > 0 ? Math.round(total * 100) / 100 : "",
      missingRows,
    };
  }, [slots]);
  const targetPortion = targetPortionSummary.value;

  const routingPreview = useMemo(() => {
    const normalizedCafe = cafeName.trim().toLowerCase();
    if (!normalizedCafe) return null;
    const match = routes.find((route) => String(route.Cafe || "").trim().toLowerCase() === normalizedCafe);
    if (!match) return { found: false };
    return { found: true, chef: match["Chef Contact"] || "", director: match["Director Contact"] || "" };
  }, [cafeName, routes]);

  const entreeMenuItems = useMemo(() => groupVisibleMenuItems(menuItems, ["Entree"]), [menuItems]);
  const accompanimentMenuItems = useMemo(() => groupVisibleMenuItems(menuItems, ["Sides", "Extensions"]), [menuItems]);

  const autoDishName = useMemo(() => slots
    .filter((slot) => slot.raw)
    .map((slot) => slot.raw.display_name || slot.raw.recipe_name || "")
    .filter(Boolean)
    .join(" | "), [slots]);

  useEffect(() => {
    if (!dishNameTouched) setDishName(autoDishName);
  }, [autoDishName, dishNameTouched]);

  const autoStation = useMemo(() => guessStationFromMenu(selectedMenu, stationOptions), [selectedMenu, stationOptions]);

  useEffect(() => {
    if (!stationTouched) setStationName(autoStation);
  }, [autoStation, stationTouched]);

  function updateSlot(index, itemKey) {
    const row = menuItems.find((candidate) => String(candidate.item_key ?? candidate.id) === itemKey) || null;
    setSlots((current) => current.map((slot, slotIndex) => (slotIndex === index ? { itemKey, raw: row } : slot)));
  }

  function handlePhotoChange(event) {
    const files = Array.from(event.target.files || []);
    if (files.length > MAX_PHOTO_COUNT) {
      setPhotoFiles([]);
      setPhotoPreviews([]);
      setPhotoError("Choose up to three photos.");
      event.target.value = "";
      return;
    }
    setPhotoError("");
    setPhotoFiles(files);
    Promise.all(files.map((file) => readFileAsDataUrl(file).catch(() => "")))
      .then(setPhotoPreviews);
  }

  function resetForNextDish() {
    setDate(todayIso());
    setCafeName("");
    setTasters([]);
    setSlots(emptySlots());
    setSelectedMenu("");
    setStationName("");
    setStationTouched(false);
    setMenuItems([]);
    setDishName("");
    setDishNameTouched(false);
    setActualPortion("");
    setRatings(emptyRatings());
    setNotes(emptyNotes());
    setStrengths("");
    setOpportunities("");
    setPhotoFiles([]);
    setPhotoPreviews([]);
    setPhotoError("");
  }

  function startNewSubmission() {
    resetForNextDish();
    setSubmitError("");
    setSubmitSuccess(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError("");
    setSubmitSuccess(null);

    if (!cafeName.trim() || !stationName || !dishName.trim() || !tasters.length) {
      setSubmitError("Cafe, Station, Dish, and at least one Taster are required.");
      return;
    }
    if (targetPortionSummary.missingRows.length) {
      setSubmitError("Target weight is unavailable because a selected item is missing its Supabase portion weight.");
      return;
    }

    const record = {
      Date: date,
      "Cafe Name": cafeName.trim(),
      "Station Name": stationName,
      "Dish Name": dishName.trim(),
      Taster: tasters,
      ...ratings,
      ...notes,
      "5. Strengths": strengths,
      "5. Opportunities": opportunities,
    };
    if (targetPortion !== "") record["2.Target_Portion"] = Number(targetPortion);
    if (actualPortion !== "") record["2.Actual_Portion"] = Number(actualPortion);

    setSubmitting(true);
    try {
      const result = await fetchJson("/api/smartsheet/records?dataset=cafe-tasting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "addTastingSubmission", record }),
      });

      let uploadedPhotoCount = 0;
      if (photoFiles.length && result.rowId) {
        for (const photoFile of photoFiles) {
          const preparedPhoto = await preparePhotoUpload(photoFile);
          await fetchJson("/api/smartsheet/records?dataset=cafe-tasting", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "uploadTastingPhoto", rowId: result.rowId, fileName: preparedPhoto.fileName, dataBase64: preparedPhoto.dataUrl }),
          });
          uploadedPhotoCount += 1;
        }
      }

      setSubmitSuccess({
        rowId: result.rowId || "",
        date: record.Date,
        cafe: record["Cafe Name"],
        station: record["Station Name"],
        dish: record["Dish Name"],
        tasters: tasterOptions
          .filter((option) => record.Taster.includes(option.email))
          .map((option) => option.name || option.email),
        photoCount: uploadedPhotoCount,
      });
    } catch (error) {
      setSubmitError(error.message || "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  function dismissInstallForSession() {
    storageSet(window.sessionStorage, INSTALL_SESSION_KEY);
    setShowInstallSuggestion(false);
  }

  function dismissInstallForever() {
    storageSet(window.localStorage, INSTALL_DISMISSED_KEY);
    setShowInstallSuggestion(false);
  }

  async function requestInstall() {
    if (!deferredInstallPrompt) {
      setShowInstallHelp(true);
      return;
    }
    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice.catch(() => null);
    setDeferredInstallPrompt(null);
    if (choice?.outcome === "accepted") {
      setInstallEligible(false);
      setShowInstallSuggestion(false);
    }
  }

  const referencePhoto = itemPhoto(slots[0]?.raw);

  if (submitSuccess) {
    return (
      <div className="min-h-screen bg-[#f4f8f7] px-3 py-5 text-slate-950 sm:px-4 sm:py-8">
        <main className="mx-auto flex max-w-2xl flex-col gap-4">
          <button type="button" onClick={onBackToPlatform} className="inline-flex w-fit items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50">
            <ArrowLeft size={16} /> Platform Home
          </button>

          <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-white shadow-sm">
            <div className="bg-emerald-700 px-5 py-6 text-white sm:px-7">
              <div className="flex items-center gap-3">
                <CheckCircle2 size={34} aria-hidden="true" />
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-emerald-100">Cafe Tasting</p>
                  <h1 className="mt-1 text-2xl font-black">Tasting submitted</h1>
                </div>
              </div>
              <p className="mt-3 text-sm font-semibold text-emerald-50">Your tasting report was saved successfully.</p>
            </div>

            <div className="p-5 sm:p-7">
              <img src="/brand/compass-one-culinary.svg" alt="Compass One Culinary" className="h-auto w-[180px] max-w-full" width="1000" height="330" />
              <h2 className="mt-6 text-lg font-black text-slate-950">Submission report</h2>
              <dl className="mt-3 grid grid-cols-1 gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2">
                <ReportDetail label="Dish" value={submitSuccess.dish} />
                <ReportDetail label="Cafe" value={submitSuccess.cafe} />
                <ReportDetail label="Station" value={submitSuccess.station} />
                <ReportDetail label="Date" value={submitSuccess.date} />
                <ReportDetail label="Taster(s)" value={submitSuccess.tasters.join(", ") || "Recorded"} />
                <ReportDetail label="Photos" value={submitSuccess.photoCount ? `${submitSuccess.photoCount} uploaded` : "Not included"} />
              </dl>
              {submitSuccess.rowId ? <p className="mt-3 text-xs font-semibold text-slate-400">Submission reference: {submitSuccess.rowId}</p> : null}
              <button type="button" onClick={startNewSubmission} className="mt-6 inline-flex w-full items-center justify-center rounded-2xl bg-emerald-600 px-6 py-4 text-base font-black text-white shadow-sm hover:bg-emerald-700">
                Make another submission
              </button>
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f8f7] pb-16 text-slate-950">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-3 py-4 sm:px-4 sm:py-6">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToPlatform}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={16} /> Platform Home
          </button>
          <button
            type="button"
            onClick={() => setShowRouting(true)}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
          >
            <Settings2 size={16} /> Manage Routing
          </button>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">
            <div className="min-w-0 flex-1">
              <img src="/brand/compass-one-culinary.svg" alt="Compass One Culinary" className="h-auto w-[190px] max-w-full" width="1000" height="330" />
              <p className="mt-4 text-xs font-black uppercase tracking-[0.14em] text-[#b99b55]">Programming &amp; Auditing</p>
              <h1 className="mt-1 text-2xl font-black text-slate-950">Cafe Tasting Form</h1>
              <p className="mt-1 text-sm font-medium text-slate-500">Taste the plate, capture clear feedback, and submit it straight to the Cafe Tasting Submission Worksheet.</p>
            </div>
            {installEligible ? (
              <button type="button" onClick={requestInstall} className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100">
                <Download size={14} /> Install app
              </button>
            ) : null}
          </div>
        </div>

        {showInstallSuggestion ? (
          <aside className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 shadow-sm" aria-label="Cafe Tasting install recommendation">
            <div className="flex items-start gap-3">
              <Smartphone size={20} className="mt-0.5 shrink-0 text-emerald-700" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-black text-slate-900">Keep Cafe Tasting handy</p>
                <p className="mt-0.5 text-xs font-medium leading-5 text-slate-600">Add this form to your home screen for quicker tasting rounds.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={requestInstall} className="rounded-full bg-emerald-700 px-3 py-2 text-xs font-black text-white hover:bg-emerald-800">Add to Home Screen</button>
                  <button type="button" onClick={dismissInstallForSession} className="rounded-full border border-emerald-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-emerald-100">Not now</button>
                  <button type="button" onClick={dismissInstallForever} className="px-2 py-2 text-xs font-bold text-slate-500 underline-offset-4 hover:text-slate-700 hover:underline">Don't ask again</button>
                </div>
              </div>
            </div>
          </aside>
        ) : null}

        {showInstallHelp ? <InstallHelpDialog ios={isIosDevice()} onClose={() => setShowInstallHelp(false)} /> : null}

        {showRouting ? <RoutingManager onRoutesChanged={setRoutes} onClose={() => setShowRouting(false)} /> : null}

        {schemaError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{schemaError}</div>
        ) : null}
        {submitError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{submitError}</div>
        ) : null}
        {submitSuccess ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
            Submitted {submitSuccess.dish} for {submitSuccess.cafe}. Ready for the next dish.
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black text-slate-950">Tasting Details</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Date">
                <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} required />
              </Field>
              <Field label="Cafe Name">
                <select
                  value={cafeName}
                  onChange={(event) => setCafeName(event.target.value)}
                  className={inputClass}
                  required
                >
                  <option value="">Select a cafe</option>
                  {cafeOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <span className="text-sm font-bold text-slate-700">Tasters</span>
                <div className="mt-1 grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                  {tasterOptions.map((option) => {
                    const checked = tasters.includes(option.email);
                    return <label key={option.email} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm font-semibold ${checked ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-700"}`}><input type="checkbox" checked={checked} onChange={() => setTasters((current) => checked ? current.filter((email) => email !== option.email) : [...current, option.email])} className="h-4 w-4 accent-emerald-600" />{option.name || option.email}</label>;
                  })}
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black text-slate-950">What are you Tasting?</h2>
            <Field label="Menu">
              <select value={selectedMenu} onChange={(event) => { setSelectedMenu(event.target.value); setStationTouched(false); setSlots(emptySlots()); }} className={inputClass}>
                <option value="">Select a menu</option>
                {menus.map((menu) => <option key={menu} value={menu}>{menu}</option>)}
              </select>
            </Field>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-100 p-4">
              <p className="text-xs font-black uppercase tracking-[0.12em] text-slate-500">Submission Info</p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><p className="text-xs font-bold text-slate-500">Station</p><p className="mt-1 text-sm font-black text-slate-800">{stationName || "Select a menu"}</p></div>
                <div><p className="text-xs font-bold text-slate-500">Email Routing</p>{routingPreview ? routingPreview.found ? <p className="mt-1 text-sm font-black text-slate-800">{routingPreview.chef || "No chef contact"}{routingPreview.director ? ` ? ${routingPreview.director}` : ""}</p> : <p className="mt-1 text-sm font-bold text-amber-700">No routing set up for this cafe</p> : <p className="mt-1 text-sm font-bold text-slate-500">Select a cafe</p>}</div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {slots.map((slot, index) => {
                const groups = index === 0 ? entreeMenuItems : accompanimentMenuItems;
                const emptyLabel = index === 0 ? "Select an entree" : "Select a side or extension";
                const unavailableLabel = index === 0 ? "No entrees available" : "No sides or extensions available";
                return (
                <Field key={index} label={index === 0 ? "Entree" : `Item ${index + 1} · Side / Extension`}>
                  <select
                    value={slot.itemKey}
                    onChange={(event) => updateSlot(index, event.target.value)}
                    className={inputClass}
                    disabled={!selectedMenu || menuItemsLoading}
                  >
                    <option value="">{menuItemsLoading ? "Loading items…" : groups.length ? emptyLabel : unavailableLabel}</option>
                    {groups.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.rows.map((row) => {
                          const key = String(row.item_key ?? row.id);
                          return <option key={key} value={key}>{itemLabel(row)}</option>;
                        })}
                      </optgroup>
                    ))}
                  </select>
                </Field>
                );
              })}
            </div>

            {referencePhoto ? (
              <div className="mt-4 flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <img src={referencePhoto.src} alt={referencePhoto.alt} className="h-24 w-24 rounded-xl object-cover" />
                <p className="text-sm font-semibold text-slate-600">Reference photo for {slots[0]?.raw?.display_name}</p>
              </div>
            ) : null}

            {slots[0]?.raw?.description ? (
              <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-black uppercase tracking-wide text-amber-700">Item Description</p>
                <p className="mt-1 text-sm font-medium text-amber-900">{slots[0].raw.description}</p>
                <p className="mt-1 text-xs font-semibold text-amber-700">If this description mentions a choice (side, sauce, etc.), use the extra item slots below to record what was actually plated.</p>
              </div>
            ) : null}

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Target Weight (auto)">
                <input type="text" value={targetPortion === "" ? "" : `${targetPortion} oz`} readOnly className={`${inputClass} bg-slate-100`} />
                {targetPortionSummary.missingRows.length ? <p className="mt-1 text-xs font-bold text-amber-700">A selected item is missing its Supabase portion weight. Target weight will remain blank until the source is complete.</p> : null}
              </Field>
              <Field label="Actual Weight (weigh &amp; enter, number only)">
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={actualPortion}
                  onChange={(event) => setActualPortion(event.target.value)}
                  className={inputClass}
                  placeholder="e.g. 15.1"
                />
              </Field>
              <Field label="Dish Name">
                <input
                  type="text"
                  value={dishName}
                  onChange={(event) => { setDishNameTouched(true); setDishName(event.target.value); }}
                  className={inputClass}
                  placeholder="Auto-fills from selected items"
                  required
                />
                {dishNameTouched && autoDishName && autoDishName !== dishName ? (
                  <button
                    type="button"
                    onClick={() => { setDishNameTouched(false); setDishName(autoDishName); }}
                    className="mt-1 w-fit text-xs font-black uppercase tracking-wide text-emerald-700 hover:text-emerald-800"
                  >
                    Reset to "{autoDishName}"
                  </button>
                ) : null}
              </Field>
            </div>
          </section>

          {RATING_SECTIONS.map((section) => (
            <section key={section.number} className={`rounded-3xl border bg-white p-5 shadow-sm ${section.border}`}>
              <div className="flex items-center gap-3">
                <span className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-black ${section.badge}`}>{section.number}</span>
                <h2 className="text-lg font-black text-slate-950">{section.title}</h2>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {section.fields.map((field) => <RatingSelect key={field} field={field} value={ratings[field]} options={ratingOptionsFor(field, optionsFor)} onChange={(value) => setRatings((current) => ({ ...current, [field]: value }))} />)}
              </div>
              <div className="mt-4 border-t border-slate-100 pt-4"><Field label={section.noteLabel}><textarea value={notes[section.noteKey]} onChange={(event) => setNotes((current) => ({ ...current, [section.noteKey]: event.target.value }))} className={`${inputClass} min-h-[84px]`} /></Field></div>
            </section>
          ))}

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-black text-slate-950">Summary &amp; Photo</h2>
            <div className="mt-3 grid grid-cols-1 gap-3">
              <Field label="What's Working:">
                <textarea value={strengths} onChange={(event) => setStrengths(event.target.value)} className={`${inputClass} min-h-[70px]`} />
              </Field>
              <Field label="What can be improved:">
                <textarea value={opportunities} onChange={(event) => setOpportunities(event.target.value)} className={`${inputClass} min-h-[70px]`} />
              </Field>
              <Field label="Photos (optional, 3 max)">
                <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
                  <Camera size={18} />
                  {photoFiles.length ? `${photoFiles.length} photo${photoFiles.length === 1 ? "" : "s"} selected` : "Take or choose photos"}
                  <input type="file" accept="image/*,.heic,.heif,image/heic,image/heif" capture="environment" multiple onChange={handlePhotoChange} className="hidden" />
                </label>
                {photoError ? <p className="mt-2 text-sm font-bold text-rose-600">{photoError}</p> : null}
                {photoPreviews.length ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {photoPreviews.map((preview, index) => preview ? <img key={`${photoFiles[index]?.name}-${index}`} src={preview} alt={`Selected preview ${index + 1}`} className="h-32 w-32 rounded-xl object-cover" /> : null)}
                  </div>
                ) : null}
              </Field>
            </div>
          </section>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-base font-black text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
            {submitting ? "Submittingâ€¦" : "Submit Tasting"}
          </button>
        </form>
      </div>
    </div>
  );
}

function ReportDetail({ label, value }) {
  return (
    <div>
      <dt className="text-xs font-black uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 text-sm font-black text-slate-800">{value}</dd>
    </div>
  );
}

function ratingOptionsFor(field, optionsFor) {
  const liveOptions = optionsFor(field);
  if (liveOptions.length) return liveOptions;
  if (TWO_OPTION_FIELDS.includes(field)) return ["Met Standard", "Needs Adjustment"];
  if (PORTION_OPTION_FIELDS.includes(field)) return ["Below", "Meets", "Above Standard"];
  if (FIVE_OPTION_FIELDS.includes(field)) return ["5 (Great)", "4", "3", "2", "1 (Poor)"];
  if (ALIGNED_OPTION_FIELDS.includes(field)) return ["Aligned", "Adjusted"];
  return [];
}

function RatingSelect({ field, value, options, onChange }) {
  return (
    <Field label={field.replace(/^\d\.\s*/, "")}>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
        <option value="">Not rated</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </Field>
  );
}

function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-bold text-slate-700">{label}</span>
      {children}
    </label>
  );
}

const inputClass = "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-100";

function splitEmails(value) {
  return String(value || "").split(/[;,]/).map((email) => email.trim()).filter(Boolean);
}

function InstallHelpDialog({ ios, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/40 p-3 sm:items-center" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="install-cafe-tasting-title" className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.14em] text-[#b99b55]">Compass One Culinary</p>
            <h2 id="install-cafe-tasting-title" className="mt-1 text-xl font-black text-slate-950">Install Cafe Tasting</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close install instructions" className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"><X size={16} /></button>
        </div>
        <p className="mt-4 text-sm font-medium leading-6 text-slate-600">
          {ios ? <>Tap <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.</> : <>Open your browser menu, then choose <strong>Install app</strong> or <strong>Add to Home Screen</strong>.</>}
        </p>
        <button type="button" onClick={onClose} className="mt-5 w-full rounded-2xl bg-slate-950 px-4 py-3 text-sm font-black text-white hover:bg-slate-800">Done</button>
      </section>
    </div>
  );
}

function RoutingManager({ onRoutesChanged, onClose }) {
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [cafe, setCafe] = useState("");
  const [chefEmails, setChefEmails] = useState([""]);
  const [directorEmails, setDirectorEmails] = useState([""]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [drafts, setDrafts] = useState({});

  function loadRoutes() {
    setLoading(true);
    fetchJson("/api/smartsheet/records?dataset=cafe-tasting-routing")
      .then((payload) => {
        const records = payload.records || [];
        setRoutes(records);
        setDrafts(Object.fromEntries(records.map((route) => [route.__smartsheetRowId, { cafe: route.Cafe || "", chefContact: splitEmails(route["Chef Contact"]).join(", "), directorContact: splitEmails(route["Director Contact"]).join(", ") }])));
        onRoutesChanged?.(records);
      })
      .catch((error) => setLoadError(error.message))
      .finally(() => setLoading(false));
  }

  useEffect(loadRoutes, []);

  async function handleAddRoute(event) {
    event.preventDefault();
    setSaveError("");
    setSaveSuccess("");
    if (!cafe.trim()) {
      setSaveError("Cafe is required.");
      return;
    }
    setSaving(true);
    try {
      await fetchJson("/api/smartsheet/records?dataset=cafe-tasting-routing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "addRoutingRoute",
          cafe: cafe.trim(),
          chefContact: chefEmails.map((email) => email.trim()).filter(Boolean),
          directorContact: directorEmails.map((email) => email.trim()).filter(Boolean),
        }),
      });
      setSaveSuccess(`Added routing for ${cafe.trim()}.`);
      setCafe("");
      setChefEmails([""]);
      setDirectorEmails([""]);
      loadRoutes();
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  }

  function updateEmailList(list, setList, index, value) {
    setList(list.map((entry, entryIndex) => (entryIndex === index ? value : entry)));
  }

  async function saveRoute(rowId) {
    const draft = drafts[rowId];
    setSaveError("");
    setSaveSuccess("");
    setSaving(true);
    try {
      await fetchJson("/api/smartsheet/records?dataset=cafe-tasting-routing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "updateRoutingRoute", rowId, cafe: draft.cafe, chefContact: splitEmails(draft.chefContact), directorContact: splitEmails(draft.directorContact) }) });
      setSaveSuccess(`Saved routing for ${draft.cafe}.`);
      loadRoutes();
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="routing-title" className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-4"><div><h2 id="routing-title" className="text-lg font-black text-slate-950">Routing Table</h2><p className="mt-1 text-sm font-medium text-slate-500">Controls who gets the Chef/Director email alert for each cafe.</p></div><button type="button" onClick={onClose} aria-label="Close routing table" className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>

      {saveError ? <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{saveError}</div> : null}
      {saveSuccess ? <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">{saveSuccess}</div> : null}

      <form onSubmit={handleAddRoute} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Cafe">
          <input type="text" value={cafe} onChange={(event) => setCafe(event.target.value)} className={inputClass} placeholder="New cafe name" />
        </Field>
        <div />
        <EmailListField label="Chef Contact email(s)" emails={chefEmails} setEmails={setChefEmails} updateEmailList={updateEmailList} />
        <EmailListField label="Director Contact email(s)" emails={directorEmails} setEmails={setDirectorEmails} updateEmailList={updateEmailList} />
        <button
          type="submit"
          disabled={saving}
          className="sm:col-span-2 inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-sm font-black text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? "Addingâ€¦" : "Add Cafe to Routing Table"}
        </button>
      </form>

      <div className="mt-5 border-t border-slate-100 pt-4">
        {loading ? <p className="text-sm font-semibold text-slate-500">Loading routing tableâ€¦</p> : null}
        {loadError ? <p className="text-sm font-semibold text-rose-600">{loadError}</p> : null}
        {!loading && !loadError ? (
          <ul className="flex flex-col gap-2">
            {routes.map((route) => (
              <li key={route.__smartsheetRowId} className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-[1fr_1.3fr_1.3fr_auto] sm:items-end">
                <Field label="Cafe"><input className={inputClass} value={drafts[route.__smartsheetRowId]?.cafe || ""} onChange={(event) => setDrafts((current) => ({ ...current, [route.__smartsheetRowId]: { ...current[route.__smartsheetRowId], cafe: event.target.value } }))} /></Field>
                <Field label="Chef email(s)"><input className={inputClass} value={drafts[route.__smartsheetRowId]?.chefContact || ""} onChange={(event) => setDrafts((current) => ({ ...current, [route.__smartsheetRowId]: { ...current[route.__smartsheetRowId], chefContact: event.target.value } }))} placeholder="Separate with commas" /></Field>
                <Field label="Director email(s)"><input className={inputClass} value={drafts[route.__smartsheetRowId]?.directorContact || ""} onChange={(event) => setDrafts((current) => ({ ...current, [route.__smartsheetRowId]: { ...current[route.__smartsheetRowId], directorContact: event.target.value } }))} placeholder="Separate with commas" /></Field>
                <button type="button" disabled={saving} onClick={() => saveRoute(route.__smartsheetRowId)} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-60">Save</button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      </section>
    </div>
  );
}

function EmailListField({ label, emails, setEmails, updateEmailList }) {
  return (
    <div className="flex flex-col gap-1 text-sm sm:col-span-1">
      <span className="font-bold text-slate-700">{label}</span>
      {emails.map((email, index) => (
        <input
          key={index}
          type="email"
          value={email}
          onChange={(event) => updateEmailList(emails, setEmails, index, event.target.value)}
          className={inputClass}
          placeholder="name@compass-usa.com"
        />
      ))}
      <button
        type="button"
        onClick={() => setEmails([...emails, ""])}
        className="w-fit text-xs font-black uppercase tracking-wide text-emerald-700 hover:text-emerald-800"
      >
        <Plus size={14} className="inline" /> Add another email
      </button>
    </div>
  );
}
