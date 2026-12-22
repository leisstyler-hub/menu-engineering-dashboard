import ReportedMarketSignals from './ReportedMarketSignals.jsx';
import PairwiseViewport from './PairwiseViewport.jsx';
import IntelligenceDialog from './IntelligenceDialog.jsx';
import ConceptAffinity from '../../shared/ui/ConceptAffinity.jsx';
import MenuIntelligenceOverview from './MenuIntelligenceOverview.jsx';
import CommodityPortfolio from './CommodityPortfolio.jsx';
import CommodityIntelligence from './CommodityIntelligence.jsx';
import MarketExposureTrends from './MarketExposureTrends.jsx';
import useMarketTrends from './useMarketTrends.js';
import {scopePairwise} from './pairwiseScope.js';
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Grid3x3, Info, LayoutList, Maximize2, Minimize2, Search } from "lucide-react";
import CompassOneLogo from "../../shared/ui/CompassOneLogo.jsx";
import PlatformSettings from "../../shared/ui/PlatformSettings.jsx";
import VersionStamp from "../../shared/ui/VersionStamp.jsx";
import HISTORICAL_SNAPSHOT from "../../data/menuCrossUtilization.json";
import { findPair, sharedIngredients, portfolioCrossUseStats } from "./menuCrossUtilizationModel.js";

import {PILLARS,isRetiredConcept,pillarForConcept} from '../../shared/conceptPillars.js';
const HISTORICAL_DATA={...HISTORICAL_SNAPSHOT,pillars:PILLARS,menus:HISTORICAL_SNAPSHOT.menus.filter(m=>!isRetiredConcept(m.name)).map(m=>({...m,pillar:pillarForConcept(m.name)?.name||null})),pairs:HISTORICAL_SNAPSHOT.pairs.filter(p=>!isRetiredConcept(p.a)&&!isRetiredConcept(p.b))};

for(const menu of HISTORICAL_DATA.menus)menu.portfolio=portfolioCrossUseStats(menu,HISTORICAL_DATA.menus);

const percent = (value) => `${Math.round((value || 0) * 100)}%`;
const PairwiseDataContext = createContext(HISTORICAL_DATA);
const PairwiseMarketContext = createContext(null);

function pillarIndexForMenu(menuName) {
  const index = HISTORICAL_DATA.pillars.findIndex((pillar) => pillar.menus.includes(menuName));
  return index === -1 ? HISTORICAL_DATA.pillars.length : index;
}

function menuSortByPillarThenName(a, b) {
  const pillarDiff = pillarIndexForMenu(a.name) - pillarIndexForMenu(b.name);
  if (pillarDiff) return pillarDiff;
  return a.name.localeCompare(b.name);
}

function pillarCrossUseStats(pillar, menus, pairs) {
  const members = menus.filter((menu) => pillar.menus.includes(menu.name));
  const eligibleMembers = members.filter((menu) => menu.hasIngredientData);
  let total = 0;
  let count = 0;
  for (let i = 0; i < eligibleMembers.length; i += 1) {
    for (let j = i + 1; j < eligibleMembers.length; j += 1) {
      const pair = findPair(pairs, eligibleMembers[i].name, eligibleMembers[j].name);
      if (pair) {
        total += pair.overlapPercent;
        count += 1;
      }
    }
  }
  return { members, eligibleMembers, avgOverlap: count ? total / count : 0, pairCount: count };
}

function menuPillarCrossUsePercent(menu, menus) {
  if (!menu?.hasIngredientData) return null;
  if (!menu.pillar) return null;
  const pillarMenus = menus.filter((candidate) => candidate.name !== menu.name && candidate.hasIngredientData && candidate.pillar === menu.pillar);
  if (!pillarMenus.length) return 0;
  const otherKeys = new Set(pillarMenus.flatMap((candidate) => candidate.matchKeys));
  const sharedInsidePillar = menu.matchKeys.filter((key) => otherKeys.has(key)).length;
  return menu.matchKeys.length ? sharedInsidePillar / menu.matchKeys.length : 0;
}

function groupedMenusByPillar(menus) {
  const unassigned=menus.filter(menu=>!menu.pillar);
  return [...HISTORICAL_DATA.pillars
    .map((pillar) => ({
      pillar,
      menus: menus.filter((menu) => pillar.menus.includes(menu.name)).sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .filter((group) => group.menus.length), ...(unassigned.length?[{pillar:{name:'Needs pillar assignment',color:'#64748b'},menus:unassigned}]:[])];
}

export default function MenuCrossUtilizationTool({ onBackToPlatform, onOpenSmartsheetHealth }) {
  const market=useMarketTrends();
  const [source, setSource] = useState("recipes");
  const [recipeData, setRecipeData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [includeRa,setIncludeRa]=useState(false);
  const rawData = source === "history" ? HISTORICAL_DATA : (recipeData || HISTORICAL_DATA);
  const DATA=useMemo(()=>scopePairwise(rawData,includeRa),[rawData,includeRa]);
  const available = source === "history" || Boolean(recipeData);
  useEffect(() => {
    if (source !== "recipes") return undefined;
    const controller = new AbortController();
    const timeout = setTimeout(() => { controller.abort(); setLoadError('Recipe comparison request timed out. Retry or choose the historical snapshot.'); }, 20000);
    setLoadError("");
    setRecipeData(null);
    fetch("/api/recipe-pairwise", { cache: "no-store", signal: controller.signal })
      .then(response => { if (!response.ok) throw Error("unavailable"); return response.json(); })
      .then(payload => {
        if (!payload.ok || payload.data?.source !== "recipe-ingredient-presence" || !Array.isArray(payload.data.menus) || !Array.isArray(payload.data.pairs)) throw Error("invalid source");
        if (!controller.signal.aborted) setRecipeData(payload.data);
      })
      .catch(error => { if (error.name !== "AbortError") { setRecipeData(null); setLoadError("Recipe comparisons are unavailable. Retry or choose the historical shopping-list snapshot."); } })
      .finally(() => clearTimeout(timeout));
    return () => {clearTimeout(timeout);controller.abort();};
  }, [source, loadAttempt]);
  const [view, setView] = useState("overview");
  const [search, setSearch] = useState("");
  const [pillarFilter, setPillarFilter] = useState("All pillars");
  const [selectedPair, setSelectedPair] = useState(null);
  const [trendContext,setTrendContext]=useState(null);
  const openTrends=(categoryId=null,pair=null)=>{setTrendContext({categoryId,pair:pair?findPair(DATA.pairs,pair.a,pair.b):null});setSelectedPair(null);setIsMatrixExpanded(false);setView('trends');};
  const [isMatrixExpanded, setIsMatrixExpanded] = useState(false);
  const backgroundChromeRef = useRef(null);

  useEffect(() => {
    const node = backgroundChromeRef.current;
    if (node) node.inert = isMatrixExpanded;
    return () => {
      if (node) node.inert = false;
    };
  }, [isMatrixExpanded]);

  useEffect(() => {
    if (!isMatrixExpanded) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isMatrixExpanded]);

  useEffect(()=>{setSelectedPair(null);setTrendContext(null);},[includeRa,source,recipeData]);
  const menus = DATA.menus;
  const eligibleMenus = useMemo(() => menus.filter((menu) => menu.hasIngredientData).sort(menuSortByPillarThenName), [menus]);
  const maxOverlap = useMemo(() => DATA.pairs.reduce((max, pair) => Math.max(max, pair.overlapPercent), 0), [DATA]);

  const filteredMenus = useMemo(() => {
    const query = search.trim().toLowerCase();
    return menus.filter((menu) => {
      if (pillarFilter !== "All pillars" && menu.pillar !== pillarFilter) return false;
      if (query && !menu.name.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [menus, search, pillarFilter]);

  return (
    <PairwiseDataContext.Provider value={DATA}>
    <PairwiseMarketContext.Provider value={market}>
    <div className="min-h-screen bg-slate-50 px-3 py-3 text-slate-950">
      <div className="mx-auto max-w-[165rem] space-y-3">
        <div ref={backgroundChromeRef} className="space-y-3">
          <header className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div>
                <button onClick={onBackToPlatform} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100">
                  <ArrowLeft size={16} /> Back to Platform
                </button>
                <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-700">Culinary Tools / Menu Planning</p>
                <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Menu Intelligence</h1>
                <p className="mt-1 text-sm text-slate-500">Menu connections, ingredient reach and observed market movement.</p>
                <details className="mt-3 max-w-2xl text-xs leading-5 text-slate-500"><summary className="cursor-pointer font-semibold">About the comparison source</summary><p className="mt-2">
                  {source === "recipes" ? "Ingredient presence overlap from supplied recipe packets, using exact normalized ingredient names. This does not certify purchasing SKU equivalence." : "Historical ingredient/purchasing overlap from the August shopping-list snapshot."} This is guidance only, not an automatic rotation rule, and not proof of shared prep, recipes, labor, cost, or waste reduction.
                </p></details>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <PlatformSettings onOpenSmartsheetHealth={onOpenSmartsheetHealth} />
                <CompassOneLogo />
                <VersionStamp />
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="min-w-0 max-w-full text-sm font-bold">Comparison source <select aria-label="Comparison source" value={source} onChange={event => { setSource(event.target.value); setSelectedPair(null); }} className="mt-2 block w-full max-w-full rounded-lg border border-slate-300 bg-white p-2 sm:ml-2 sm:mt-0 sm:inline-block sm:w-auto">
                <option value="recipes">Recipe ingredient records</option>
                <option value="history">Historical shopping lists (August 3, 2026)</option>
              </select></label>
              {source === "recipes" && <button type="button" className="rounded-lg border px-3 py-2 text-sm font-bold" onClick={() => {setSelectedPair(null);setRecipeData(null);setLoadAttempt(value=>value+1);}}>Refresh recipe records</button>}
              <label className="flex min-h-[48px] items-center gap-2 rounded-lg bg-slate-50 px-3 text-sm font-semibold"><input type="checkbox" checked={includeRa} onChange={e=>setIncludeRa(e.target.checked)}/> Include RA menus</label>
            </div>
            {available && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs font-bold text-slate-600">
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1">{DATA.scope.account}</span>
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1">Report date {DATA.scope.reportDate}</span>
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1">{DATA.scope.mealPeriod}</span>
              <span className="rounded-full border border-slate-200 bg-white px-3 py-1">{DATA.scope.source}</span>
              {source === 'recipes' && <span className="rounded-full border border-slate-200 bg-white px-3 py-1" title={DATA.releaseVersion}>Data release {DATA.releaseVersion?.slice(0,12)}</span>}
            </div>}
          </header>

          <nav aria-label="Menu intelligence views" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['overview','Overview','Find menus and ingredient connections',LayoutList],
              ['matrix','Open Pairwise Matrix','Compare menus side by side',Grid3x3],
              ['intelligence','Commodity Intelligence','Explore ingredients and source reports',Search],
              ['trends','Market Trends','Explore history and published outlooks',Info],
            ].map(([key,label,description,Icon])=><button key={key} type="button" aria-label={label} aria-current={view===key?'page':undefined}
              onClick={()=>{if(key==='trends')openTrends();else{setView(key);setIsMatrixExpanded(false);}}}
              className={`min-h-[96px] min-w-0 rounded-xl border p-3 text-left transition sm:p-4 ${view===key?'border-emerald-800 bg-emerald-900 text-white shadow-sm':'border-slate-200 bg-white text-slate-800 hover:border-emerald-400 hover:bg-emerald-50'}`}>
              <Icon size={20} className="mb-2"/><span className="block text-sm font-bold sm:text-base">{label}</span><span className={`mt-1 hidden text-xs leading-5 sm:block ${view===key?'text-emerald-100':'text-slate-500'}`}>{description}</span>
            </button>)}
          </nav>
        </div>

        {view==='trends'?<MarketExposureTrends key={`${source}:${includeRa}:${trendContext?.categoryId}:${trendContext?.pair?.a}:${trendContext?.pair?.b}`} market={market} recipeData={recipeData?scopePairwise(recipeData,includeRa):null} categoryId={trendContext?.categoryId} pair={trendContext?.pair} onBackToPair={()=>{setSelectedPair(trendContext.pair);setView('matrix');}}/>:!available ? <div role="status" className="rounded-lg border border-amber-200 bg-white p-5">{loadError || "Loading recipe ingredient records..."}</div> : view === "overview" ? (
          <>
            <MenuIntelligenceOverview data={DATA} market={market} onPair={pair=>{setSelectedPair(pair);setView('matrix');setIsMatrixExpanded(false);}} onCommodities={()=>setView('intelligence')} onTrends={openTrends}/>
            <details className="rounded-xl border border-slate-200 bg-white p-5">
            <summary className="cursor-pointer text-sm font-bold text-slate-600">Browse pillars and all menus</summary>
            <div className="mt-5 space-y-3">
            <PillarStrategy pillars={DATA.pillars} menus={menus} />
            <ConceptAffinity data={DATA} includeRa={includeRa}/>
            <MenuTable
              menus={filteredMenus}
              search={search}
              setSearch={setSearch}
              pillarFilter={pillarFilter}
              setPillarFilter={setPillarFilter}
              pillars={DATA.pillars}
            />
            </div>
            </details>
          </>
        ) : view==='intelligence' ? <div key={`${source}:${DATA.releaseVersion}:${includeRa}`} className="space-y-6"><CommodityPortfolio data={DATA} market={market} onViewTrend={openTrends}/><details className="rounded-xl border bg-white p-5" open={source!=='recipes'}><summary className="cursor-pointer text-sm font-bold text-slate-600">Compare two menus ingredient by ingredient</summary><div className="mt-5"><CommodityIntelligence data={DATA} market={market} onViewTrend={openTrends}/></div></details></div> : (
          <PairwiseMatrix
            menus={eligibleMenus}
            pairs={DATA.pairs}
            maxOverlap={maxOverlap}
            selectedPair={selectedPair}
            setSelectedPair={setSelectedPair}
            isExpanded={isMatrixExpanded}
            onToggleExpand={setIsMatrixExpanded}
            onViewTrend={openTrends}
          />
        )}
      </div>
    </div>
    </PairwiseMarketContext.Provider>
    </PairwiseDataContext.Provider>
  );
}

function PillarStrategy({ pillars, menus }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Pillar Strategy</p>
      <h2 className="mt-1 text-2xl font-black">Cuisine pillar groupings</h2>
      <p className="mt-2 max-w-3xl text-sm font-semibold leading-6 text-slate-600">
        Pillars are set by the source document as a strategic cuisine grouping, not computed from ingredient data. Avg overlap below is this tool's own ingredient/purchasing Jaccard overlap among menus inside each pillar.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {pillars.map((pillar) => (
          <PillarCard key={pillar.name} pillar={pillar} menus={menus} />
        ))}
      </div>
    </section>
  );
}

function PillarCard({ pillar, menus }) {
  const DATA = useContext(PairwiseDataContext);
  const { members, avgOverlap } = useMemo(() => pillarCrossUseStats(pillar, menus, DATA.pairs), [pillar, menus]);

  return (
    <article data-testid={`pillar-overview-${pillar.name}`} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: pillar.color }} />
        <h3 className="text-sm font-black text-slate-950">{pillar.name}</h3>
      </div>
      <p className="mt-2 text-xs font-semibold text-slate-500">{members.length} menus</p>
      <p className="mt-1 text-lg font-black text-slate-950">{percent(avgOverlap)} <span className="text-xs font-bold text-slate-500">Pillar cross-utilization %</span></p>
      <div className="mt-3 flex flex-wrap gap-1">
        {members.map((menu) => (
          <span key={menu.name} className="rounded-full border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600">
            {menu.name}
            {menu.hasIngredientData ? <span className="ml-1 text-slate-950">{percent(menuPillarCrossUsePercent(menu, menus))}</span> : null}
          </span>
        ))}
      </div>
    </article>
  );
}

function MenuTable({ menus, search, setSearch, pillarFilter, setPillarFilter, pillars }) {
  const DATA = useContext(PairwiseDataContext);
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">All Menus</p>
          <h2 className="mt-1 text-2xl font-black">Menu cross-utilization list</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search menus"
              placeholder="Search menu"
              className="rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-sm font-semibold text-slate-800"
            />
          </div>
          <select
            aria-label="Filter menus by pillar"
            value={pillarFilter}
            onChange={(event) => setPillarFilter(event.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700"
          >
            <option>All pillars</option>
            {pillars.map((pillar) => (
              <option key={pillar.name}>{pillar.name}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-5 max-h-[36rem] overflow-auto rounded-xl border border-slate-200">
        <table aria-label="Menu ingredient coverage" className="w-full min-w-[900px] border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-slate-100">
            <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
              <th scope="col" className="px-4 py-4">Menu</th>
              <th scope="col" className="px-4 py-4">Pillar</th>
              <th scope="col" className="px-4 py-4 text-right">Eligible ingredients</th>
              <th scope="col" className="px-4 py-4 text-right">Portfolio shared ingredients</th>
              <th scope="col" className="px-4 py-4 text-right">Portfolio Cross-Use %</th>
              <th scope="col" className="px-4 py-4 text-right">Pillar Cross-Use %</th>
              <th scope="col" className="px-4 py-4 text-right">Unique ingredients</th>
            </tr>
          </thead>
          <tbody>
            {menus.map((menu) => (
              <tr key={menu.name} className="border-b border-slate-100 align-top even:bg-slate-50 hover:bg-emerald-50">
                <td className="px-4 py-4 font-bold text-slate-950">{menu.name}{menu.reportDates?.length>0&&<p className="mt-1 text-xs font-normal text-slate-500">Reports: {menu.reportDates.join(', ')} · {menu.versions.length} packet version{menu.versions.length===1?'':'s'}</p>}</td>
                <td className="px-4 py-4 text-slate-600">{menu.pillar || "Needs pillar assignment"}</td>
                {menu.hasIngredientData ? (
                  <>
                    <td className="px-4 py-4 text-right tabular-nums text-slate-700">{menu.portfolio.eligibleCount.toLocaleString()}</td>
                    <td className="px-4 py-4 text-right tabular-nums text-slate-700">{menu.portfolio.sharedWithAny.toLocaleString()}</td>
                    <td className="px-4 py-4 text-right tabular-nums font-bold text-slate-950">{percent(menu.portfolio.crossUsePercent)}</td>
                    <td className="px-4 py-4 text-right tabular-nums font-bold text-slate-950">{menu.pillar ? percent(menuPillarCrossUsePercent(menu, DATA.menus)) : 'Needs pillar assignment'}</td>
                    <td className="px-4 py-4 text-right tabular-nums text-slate-700">{menu.portfolio.uniqueCount.toLocaleString()}</td>
                  </>
                ) : (
                  <td className="px-4 py-4 text-amber-800" colSpan={5}>
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-black">{menu.coverageStatus || "no ingredient data"}</span>
                    {menu.coverageReasons?.map(reason=><p key={reason} className="mt-2 text-xs">{reason}</p>)}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function overlapColor(value, max) {
  const ratio = max ? Math.min(1, value / max) : 0;
  const alpha = 0.08 + ratio * 0.72;
  return `rgba(185, 28, 28, ${alpha.toFixed(3)})`;
}

function PairwiseMatrix({ menus, pairs, maxOverlap, selectedPair, setSelectedPair, isExpanded, onToggleExpand,onViewTrend }) {
  const DATA = useContext(PairwiseDataContext);
  const groupedMenus = useMemo(() => groupedMenusByPillar(menus), [menus]);
  const [cellTooltip,setCellTooltip]=useState(null);
  function showCellTooltip(event,label){
    const rect=event.currentTarget.getBoundingClientRect();
    setCellTooltip({label,x:Math.min(event.clientX||rect.right,window.innerWidth-260),y:Math.max(8,(event.clientY||rect.top)-44)});
  }
  const expandButtonRef = useRef(null);
  const matrixSectionRef = useRef(null);
  const restoreButtonRef = useRef(null);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const navigation = document.querySelector('.global-mobile-tool-nav');
    if (!navigation) return undefined;
    const measure = () => {
      const bounds = navigation.getBoundingClientRect();
      const inset = bounds.height ? Math.max(0, window.innerHeight - bounds.top + 8) : 0;
      matrixSectionRef.current?.style.setProperty('--pairwise-bottom-inset', `${inset}px`);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(navigation);
    window.addEventListener('resize', measure);
    measure();
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  useEffect(() => {
    if (!isExpanded) matrixSectionRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [isExpanded]);

  useEffect(() => {
    if (!isExpanded) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape" && !selectedPair) onToggleExpand(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isExpanded, onToggleExpand, selectedPair]);

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if(!isExpanded)return;
    }
    if (isExpanded) restoreButtonRef.current?.focus();
    else expandButtonRef.current?.focus();
  }, [isExpanded]);

  const cellFor = (a, b) => {
    if (a === b) return null;
    return findPair(pairs, a, b);
  };

  return (
    <section
      ref={matrixSectionRef}
      role={isExpanded ? "dialog" : undefined}
      aria-modal={isExpanded ? "true" : undefined}
      aria-labelledby={isExpanded ? "pairwise-matrix-heading" : undefined}
      className={
        isExpanded
          ? "fixed inset-0 z-50 !m-0 flex flex-col bg-slate-50 p-3 sm:p-5"
          : "flex h-[calc(100dvh-var(--pairwise-bottom-inset,0px))] flex-col rounded-lg border border-slate-200 bg-white p-2 shadow-sm sm:p-5"
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Pairwise Matrix</p>
          <h2 id="pairwise-matrix-heading" className="mt-1 text-lg font-black sm:text-2xl">Ingredient overlap by menu pair</h2>
          {isExpanded ? null : (
            <p className="mt-2 max-w-3xl text-sm font-semibold leading-6 text-slate-600">
              Hover a cell for a quick read, or click it for the full pair detail. Overlap is plain Jaccard on shared match keys (shared ingredients divided by union of ingredients). {DATA.source === 'recipe-ingredient-presence' ? 'Menus without verified packet coverage remain in the overview and are excluded from this grid.' : 'Chickle has no ingredient data and is excluded from this grid.'}
            </p>
          )}
        </div>
        {isExpanded ? (
          <button
            ref={restoreButtonRef}
            type="button"
            onClick={() => onToggleExpand(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-950 bg-slate-950 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800"
          >
            <Minimize2 size={16} /> Restore
          </button>
        ) : (
          <button
            ref={expandButtonRef}
            type="button"
            onClick={() => onToggleExpand(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100"
          >
            <Maximize2 size={16} /> Expand
          </button>
        )}
      </div>



      <div
        data-testid="pairwise-matrix-detail-row"
        className="mt-4 flex min-h-0 flex-1 flex-col"
      >
        <PairwiseViewport>
          <table className="table-fixed border-collapse text-xs" style={{ width: `max(100%, ${160 + menus.length * 56}px)` }}>
            <colgroup>
              <col style={{ width: 160 }} />
              {menus.map(menu => <col key={menu.name} />)}
            </colgroup>
            <thead>
              <tr>
                <th className="sticky left-0 top-0 z-30 bg-white p-1" />
                {groupedMenus.map((group) => (
                  <th
                    key={group.pillar.name}
                    data-testid={`pairwise-pillar-group-${group.pillar.name}`}
                    colSpan={group.menus.length}
                    className="sticky top-0 z-20 border-b border-l-4 bg-white p-2 text-left text-[11px] font-black uppercase tracking-[0.08em] text-slate-700"
                    style={{ borderLeftColor: group.pillar.color }}
                  >
                    {group.pillar.name}
                  </th>
                ))}
              </tr>
              <tr>
                <th className="sticky left-0 top-[35px] z-30 bg-white p-1" />
                {menus.map((menu) => (
                  <th key={menu.name} className="sticky top-[35px] z-10 border-l-2 bg-white p-1 font-bold text-slate-600" style={{ writingMode: "vertical-rl", height: 124, borderLeftColor: DATA.pillars.find((pillar) => pillar.name === menu.pillar)?.color || "#E2E8F0" }}>
                    {menu.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {menus.map((rowMenu) => (
                <tr key={rowMenu.name}>
                  <th className="sticky left-0 z-10 whitespace-nowrap border-l-4 bg-white p-1 text-right font-bold text-slate-600" style={{ borderLeftColor: DATA.pillars.find((pillar) => pillar.name === rowMenu.pillar)?.color || "#E2E8F0" }}>{rowMenu.name}</th>
                  {menus.map((colMenu) => {
                    const pair = cellFor(rowMenu.name, colMenu.name);
                    if (!pair) {
                      return (
                        <td
                          key={colMenu.name}
                          data-testid={`pairwise-self-cell-${rowMenu.name}`}
                          tabIndex={0}
                          onMouseMove={event=>showCellTooltip(event,`${rowMenu.name} x ${colMenu.name}`)}
                          onMouseLeave={()=>setCellTooltip(null)}
                          onFocus={event=>showCellTooltip(event,`${rowMenu.name} x ${colMenu.name}`)}
                          onBlur={()=>setCellTooltip(null)}
                          className="pairwise-hover-cell cursor-default border border-slate-200 bg-slate-900 p-0 text-center align-middle text-[10px] font-black leading-none text-white"
                          style={{ height: 56, minWidth: 56, width: 56 }}
                        >
                          100%
                        </td>
                      );
                    }
                    const isSelected = selectedPair && ((selectedPair.a === pair.a && selectedPair.b === pair.b));
                    const intensity = maxOverlap ? pair.overlapPercent / maxOverlap : 0;
                    return (
                      <td
                        key={colMenu.name}
                        title={`${rowMenu.name} × ${colMenu.name}: ${percent(pair.overlapPercent)} overlap, ${pair.sharedCount} shared ingredients`}
                        tabIndex={0}
                        onMouseMove={event=>showCellTooltip(event,`${rowMenu.name} x ${colMenu.name}`)}
                        onMouseLeave={()=>setCellTooltip(null)}
                        onFocus={event=>showCellTooltip(event,`${rowMenu.name} x ${colMenu.name}`)}
                        onBlur={()=>setCellTooltip(null)}
                        aria-haspopup="dialog"
                        onKeyDown={event=>{if(event.key==='Escape')setCellTooltip(null);if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelectedPair(pair);}}}
                        onClick={() => setSelectedPair(pair)}
                        className={`pairwise-hover-cell cursor-pointer border p-0 text-center align-middle text-[10px] font-black leading-none ${isSelected ? "border-2 border-slate-950" : "border-red-100"} ${intensity > 0.45 ? "text-white" : "text-red-950"}`}
                        style={{ height: 56, minWidth: 56, width: 56, backgroundColor: overlapColor(pair.overlapPercent, maxOverlap) }}
                      >
                        {percent(pair.overlapPercent)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </PairwiseViewport>

        {selectedPair&&<IntelligenceDialog title="Pair commodity analytics" closeLabel="Close pair analytics" onClose={()=>setSelectedPair(null)}><PairDetail pair={selectedPair} menus={menus} onViewTrend={onViewTrend}/></IntelligenceDialog>}
      </div>
      {cellTooltip&&<div role="tooltip" className="pointer-events-none fixed z-[60] max-w-[250px] rounded-md bg-slate-950 px-3 py-2 text-sm font-bold text-white shadow-lg" style={{left:Math.max(8,cellTooltip.x),top:cellTooltip.y}}>{cellTooltip.label}</div>}
      {!isExpanded&&<details className="mt-4"><summary className="cursor-pointer text-sm font-bold">Pillar cross-utilization %</summary><PillarCrossUseStrip pillars={DATA.pillars} menus={menus}/></details>}
    </section>
  );
}

function PillarCrossUseStrip({ pillars, menus }) {
  const DATA = useContext(PairwiseDataContext);
  return (
    <div className="mt-4 rounded-lg border border-red-100 bg-red-50 p-3">
      <p className="text-xs font-black uppercase tracking-[0.16em] text-red-700">Pillar cross-utilization %</p>
      <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
        {pillars.map((pillar) => {
          const { members, eligibleMembers, avgOverlap, pairCount } = pillarCrossUseStats(pillar, menus, DATA.pairs);
          return (
            <div key={pillar.name} data-testid={`pillar-cross-use-${pillar.name}`} className="rounded-lg border border-red-100 bg-white p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-black text-slate-950">{pillar.name}</span>
                <span className="text-lg font-black text-red-700">{percent(avgOverlap)}</span>
              </div>
              <p className="mt-1 text-[11px] font-bold text-slate-500">
                {eligibleMembers.length}/{members.length} menus with ingredient data, {pairCount} menu pairs
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PairDetail({ pair, menus,onViewTrend }) {
  const DATA = useContext(PairwiseDataContext);
  const market=useContext(PairwiseMarketContext);
  const isRecipe = DATA.source === 'recipe-ingredient-presence';
  if (!pair) {
    return (
      <aside className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-sm font-semibold text-slate-500">
        <Info size={16} className="mb-2" />
        Click any matrix cell to see % overlap, shared ingredients, and {isRecipe ? 'ingredient reuse' : 'purchasing reuse'} notes for that menu pair.
      </aside>
    );
  }

  const menuA = menus.find((menu) => menu.name === pair.a);
  const menuB = menus.find((menu) => menu.name === pair.b);
  const shared = sharedIngredients(menus, pair.a, pair.b).map((key) => DATA.ingredientLabels[key]).sort();
  const pairData={...DATA,menus:DATA.menus.filter(menu=>menu.name===pair.a||menu.name===pair.b)};

  return (
    <aside data-testid="pair-detail-panel" className="min-w-0 space-y-4 rounded-lg border border-slate-200 bg-white p-3 sm:p-5">
      <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Pair Detail</p>
      <h3 className="mt-1 text-xl font-black">{pair.a} × {pair.b}</h3>

      <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-700">% Overlap</p>
        <p className="text-3xl font-black text-emerald-900">{percent(pair.overlapPercent)}</p>
        <p className="mt-1 text-xs font-semibold text-emerald-800">{pair.sharedCount} shared ingredients ({isRecipe ? 'ingredient name overlap only' : 'ingredient/purchasing overlap only'})</p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-bold text-slate-600">
        <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">{pair.a}: {menuA?.portfolio.eligibleCount ?? "—"} eligible {isRecipe ? 'ingredients' : 'SKUs'}</span>
        <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1">{pair.b}: {menuB?.portfolio.eligibleCount ?? "—"} eligible {isRecipe ? 'ingredients' : 'SKUs'}</span>
      </div>
      <p className="mt-2 text-[11px] font-semibold text-slate-500">Small menus can show noisier percentages against large menus — check eligible {isRecipe ? 'ingredient' : 'SKU'} counts above before over-reading a big-looking percentage.</p>

      {isRecipe&&<CommodityIntelligence key={`${pair.a}:${pair.b}`} data={DATA} market={market} pair={pair} onViewTrend={onViewTrend}/>}
      {isRecipe&&<ReportedMarketSignals labels={[...new Set(pairData.menus.flatMap(menu=>menu.matchKeys))].map(key=>DATA.ingredientLabels[key])}/>}
      <details className="mt-4">
        <summary className="cursor-pointer text-sm font-bold">Shared ingredients ({shared.length})</summary>
        <div data-testid="pair-detail-shared-ingredients" className="mt-2 max-h-96 space-y-1 overflow-y-auto pr-1">
          {shared.map((label) => (
            <p key={label} className="rounded-lg border border-slate-100 bg-slate-50 px-2 py-1 text-xs font-semibold text-slate-700">{label}</p>
          ))}
        </div>
      </details>
      <div data-testid="pair-detail-reuse-opportunity" className="mt-4 rounded-lg border border-sky-200 bg-sky-50 p-3">
        <p className="text-xs font-black uppercase tracking-[0.12em] text-sky-700">Ordering / reuse opportunity</p>
        <p className="mt-1 text-xs font-semibold leading-5 text-sky-900">
          {isRecipe ? `${pair.sharedCount} exact ingredient name matches are a planning/reuse signal. Purchasing identity, prices and pack compatibility still need confirmation.` : `${pair.sharedCount} ingredients purchased by both menus is a purchasing/ordering reuse signal, not proof of a shared recipe. Use this as a data-based starting point for menu-planning conversations, not an automatic rotation decision.`}
        </p>
      </div>
    </aside>
  );
}
