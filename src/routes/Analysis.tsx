/* eslint-disable @typescript-eslint/no-explicit-any */
/* Full updated AnalysisPage with dashboard UI */
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import TopNav from "../components/TopNav";
import { ChevronRight } from "lucide-react";
import RoundsStrip from "../components/RoundStrip";
import { HelpCircle, Trophy } from "lucide-react";
import CategorySummary from "../components/CategorySummary";
import { useGameRound } from "../hooks/useGameRound";
import { formatMultiplier, formatNumber } from "../utils/format";
import { fetchSavedDecisions } from "../api/decisions";


// ---------------- TYPES ----------------

type Category = { _id: string; name: string };

type Breakdown = {
  multiplier: number;
  keyIndicator: string;
  achievedPoints: number;
  yourTotalScore?: number;
  totalScore?: number;
};

type Multiplier = {
  title: string;
  description: string;
  multiplier?: number;
  value?: number;
};

type AnalysisData = {
  coreScore: number;
  breakdown: Breakdown[];
  multiplierOnCoreScore: number;
  multipliers?: Multiplier[];
  coreMultipliers?: Multiplier[];
  totalScore?: number;
  finalScore?: number;
  competitors?: { name: string; score: number; isYou?: boolean }[];
  market?: {
    marketShare: number;
    totalMarketSize: number;
    yourSales: number;
    // Demand your market share won but your supplier couldn't fulfill this
    // round (Excel "Supplier" sheet: reliability + lead-time stockouts).
    // Optional: the mock /api/analysis endpoint (shown before the real
    // scoring-engine fetch resolves) doesn't have this field at all.
    wastedDemand?: number;
  };
};

type Segment = "premium" | "standard" | "basic" | "discount";
const SEGMENTS: Segment[] = ["premium", "standard", "basic", "discount"];

/** One week of the round's operating cycle, as scored server-side. */
type WeeklyFulfillment = {
  week: number;
  demand: number;
  backlogIn: number;
  totalDemand: number;
  warehouseCapacity: number | null;
  riderCapacity: number;
  received: number;
  pendingSupply: number;
  sold: number;
  ownFleetDelivered: number;
  thirdPartyDelivered: number;
  backlogOut: number;
  closingInventory: number;
};

export default function AnalysisPage() {
  const navigate = useNavigate();
  const { categoryId, segment } = useParams<{ categoryId?: string; segment?: Segment }>();
  const { currentRound, maxRounds } = useGameRound();

  const [categories, setCategories] = useState<Category[]>([]);
  // Segments this player actually competes in, per category, taken from the
  // engine's own `qualifies` flag. Listing all four let players open segments
  // they never positioned into and read numbers that didn't apply to them.
  const [segmentsByCategory, setSegmentsByCategory] = useState<Record<string, Segment[]>>({});
  const [weeklyFulfillment, setWeeklyFulfillment] = useState<WeeklyFulfillment[]>([]);
  const [closingInventory, setClosingInventory] = useState(0);
  const [closingBacklog, setClosingBacklog] = useState(0);
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  // True once the real scoring-engine data (market/competitors) has loaded
  // for the CURRENT category+segment. Starts false on every new selection so
  // the mock placeholder never gets mistaken for a real, scored result.
  const [isRealMarketData, setIsRealMarketData] = useState(false);
  // The round you're CURRENTLY deciding never has a computed result — scoring
  // only runs once a round closes — so analysis covers completed rounds only.
  // When nothing has been scored yet (still in round 1) there is no round to
  // view at all, and the page renders an empty state instead of a selector.
  const lastCompletedRound = currentRound - 1;
  const hasCompletedRound = lastCompletedRound >= 1;
  const [roundOverride, setRoundOverride] = useState<number | null>(null);
  const viewingRound = roundOverride ?? lastCompletedRound;

  // Derived directly from the URL + loaded categories on every render —
  // deliberately NOT separate useState synced via an effect. That indirect
  // pattern (categoryId param -> effect -> setActiveCategory) meant
  // activeCategory only updated after an async re-fetch resolved, leaving a
  // window where the page kept showing the previous category/segment's data
  // regardless of how the URL got there. Deriving synchronously removes
  // that window entirely.
  const activeCategory = categories.find((c) => c._id === categoryId) ?? null;
  const activeSegment = segment && SEGMENTS.includes(segment) ? segment : null;

  // ---------------- LOAD CATEGORIES ----------------
  useEffect(() => {
    if (!hasCompletedRound) return;
    let cancelled = false;

    const loadCategories = async () => {
      const res = await axios.get(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-two/categories`
      );
      if (cancelled) return;
      const all: Category[] = res.data || [];

      // Which categories this player actually played in the round being
      // viewed, read from the server. This used to come out of the shared
      // "step2_selections" localStorage key, which belonged to whoever last
      // used the browser and reflected the CURRENT round, not the one on
      // screen — so the analysis sidebar could list another player's
      // categories entirely.
      const saved = await fetchSavedDecisions(viewingRound);
      if (cancelled) return;

      const played = saved?.productCategory?.categories;
      if (played?.length) {
        const enabled = new Set(
          played.filter((c: any) => c.enabled !== false).map((c: any) => String(c.categoryId))
        );
        setCategories(all.filter((c) => enabled.has(String(c._id))));
      } else {
        setCategories(all);
      }

      // Ask the scored result which segments this player competed in. Doing it
      // from `qualifies` rather than re-deriving the rule here keeps the
      // sidebar honest if the gating model ever changes.
      const userId = localStorage.getItem("userId");
      const simulationId = localStorage.getItem("simulationId");
      const groupId = localStorage.getItem("groupId");
      if (!userId || !simulationId || !groupId) return;

      try {
        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/scoring/my-result`,
          { params: { userId, simulationId, groupId, roundNumber: viewingRound } }
        );
        if (cancelled) return;

        const map: Record<string, Segment[]> = {};
        for (const cat of data.perCategory ?? []) {
          map[String(cat.categoryId)] = SEGMENTS.filter((s) => cat.segments?.[s]?.qualifies);
        }
        setSegmentsByCategory(map);
        setWeeklyFulfillment(data.weeklyFulfillment ?? []);
        setClosingInventory(data.closingInventory ?? 0);
        setClosingBacklog(data.closingBacklog ?? 0);
      } catch {
        // Round not scored yet — leave the map empty and fall back to all
        // segments rather than hiding everything.
        if (!cancelled) {
          setSegmentsByCategory({});
          setWeeklyFulfillment([]);
        }
      }
    };
    loadCategories();

    return () => { cancelled = true; };
  }, [viewingRound, hasCompletedRound]);

  // Deep-linking straight to a category (e.g. pasting a URL) should expand
  // its segment list in the sidebar to match.
  useEffect(() => {
    if (categoryId) setExpandedCategory(categoryId);
  }, [categoryId]);

  // ---------------- LOAD ANALYSIS ----------------
  useEffect(() => {
    // Category selected but no segment yet (e.g. just clicked a category
    // header, which navigates to a segment-less URL) — clear any
    // previously-loaded segment's data instead of leaving it on screen.
    // Without this, clicking a different category appeared to do nothing:
    // the sidebar highlighted the new category, but the content pane kept
    // showing the last-viewed segment's numbers since this effect never
    // even ran for a category-only URL.
    // Nothing has been scored yet (still in round 1) — there is no completed
    // round to analyse, so don't fetch at all. Fetching here would 404 on
    // my-result and quietly fall through to the mock placeholder data.
    if (!activeCategory || !activeSegment || !hasCompletedRound) {
      setAnalysisData(null);
      setIsRealMarketData(false);
      return;
    }
    const category = activeCategory;
    const segment = activeSegment;
    // Guards against a stale response from a previous category/segment
    // landing after a newer click's — without this, rapidly switching
    // segments could let an older click's fetch overwrite fresher state.
    let cancelled = false;
    setAnalysisData(null);
    setIsRealMarketData(false);

    // The whole page is backed by the real scoring engine (utils/scoringEngine,
    // PlayerRoundResult) once this round has been scored — coreScore/breakdown/
    // multipliers/totalScore are real per-category, per-segment numbers now,
    // not the old mock's tier-only (category-independent) placeholders. Falls
    // back to the mock analysis data if the round hasn't been scored yet
    // (my-result 404s).
    const loadRealMarketData = async (base: AnalysisData) => {
      const backend = import.meta.env.VITE_BACKEND_URL;
      const userId = localStorage.getItem("userId");
      const simulationId = localStorage.getItem("simulationId");
      const groupId = localStorage.getItem("groupId");
      if (!userId || !simulationId || !groupId) {
        console.warn(
          "Analysis: no userId/simulationId/groupId in localStorage — showing mock market/competitors data, not real scoring-engine results. Log in again from Setup."
        );
        return;
      }

      try {
        const params = { userId, simulationId, groupId, roundNumber: viewingRound };
        const [myResultRes, landscapeRes] = await Promise.all([
          axios.get(`${backend}/api/scoring/my-result`, { params }),
          axios.get(`${backend}/api/scoring/competitive-landscape`, {
            params: { ...params, categoryId: category._id, segment }
          })
        ]);
        if (cancelled) return;

        const seg = myResultRes.data.perCategory?.find(
          (c: any) => String(c.categoryId) === String(category._id)
        )?.segments?.[segment];

        if (seg) setIsRealMarketData(true);

        setAnalysisData((prev) => ({
          ...(prev ?? base),
          market: seg
            ? {
                marketShare: seg.marketShare * 100,
                totalMarketSize: seg.totalMarketSize,
                yourSales: seg.actualSold,
                wastedDemand: seg.wastedDemand
              }
            : undefined,
          // Shaped server-side to match this page's existing Breakdown/
          // Multiplier types exactly, so no field-mapping is needed here.
          coreScore: seg ? seg.coreScore : base.coreScore,
          breakdown: seg?.breakdown?.length ? seg.breakdown : base.breakdown,
          multiplierOnCoreScore: seg ? seg.finalMultiplier : base.multiplierOnCoreScore,
          multipliers: seg?.multipliers?.length ? seg.multipliers : base.multipliers,
          totalScore: seg ? seg.localScore : base.totalScore,
          competitors: landscapeRes.data.competitors?.length ? landscapeRes.data.competitors : base.competitors
        }));
      } catch (err) {
        // Round not scored yet, or engine unreachable — keep mock data as fallback,
        // but log it: silently showing mock numbers (e.g. a fake 0 wastedDemand,
        // since the mock schema never had that field) is misleading otherwise.
        if (!cancelled) {
          console.warn(
            "Analysis: real scoring-engine fetch failed, showing mock market/competitors data instead.",
            (err as any)?.response?.status, (err as any)?.response?.data ?? err
          );
        }
      }
    };

    const loadAnalysis = async () => {
      try {
        const res = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/analysis/${category.name}/${segment}`
        );
        if (cancelled) return;
        const base: AnalysisData = res.data.analysis || res.data;
        setAnalysisData(base);
        await loadRealMarketData(base);
      } catch (error) {
        if (!cancelled) console.error("Failed to load analysis:", error);
      }
    };
    loadAnalysis();

    return () => { cancelled = true; };
  }, [activeCategory?._id, activeSegment, viewingRound, hasCompletedRound]);

  return (
    <div className="min-h-screen bg-slate-50 ">
      <div className="max-w-7xl mx-auto py-4 px-4">
        <TopNav />
         {/* ROUNDS HEADER (added) */}
        <div className="mt-4 bg-white border border-slate-200 rounded-lg shadow-sm px-4 py-4">
          <div className="flex flex-col md:flex-row items-start justify-between gap-4 md:gap-6">
            <div className="flex-1 min-w-0">
              <h2 className="text-xl font-bold text-slate-900">Round {currentRound} of {maxRounds}</h2>
              <p className="text-sm text-slate-600 mt-1 line-clamp-2">
                Foundation: Fruits, dairy, cooking staples, snacks, beverages
              </p>

              <div className="mt-3 overflow-x-auto">
                <RoundsStrip currentRound={currentRound} maxRounds={maxRounds} />
              </div>
            </div>

            <div className="flex items-center gap-4 flex-wrap">
              {hasCompletedRound ? (
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  Viewing analysis for:
                  <select
                    value={viewingRound}
                    onChange={(e) => setRoundOverride(Number(e.target.value))}
                    className="border border-slate-300 rounded-md px-2 py-1.5 text-sm font-medium text-slate-900 bg-white"
                  >
                    {Array.from({ length: lastCompletedRound }, (_, i) => i + 1).map((r) => (
                      <option key={r} value={r}>Round {r}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <span className="text-sm text-slate-500">
                  Analysis unlocks once Round 1 is scored
                </span>
              )}

              <button
                onClick={() => {}}
                className="flex items-center gap-2 px-3 md:px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium rounded-md transition text-sm md:text-base"
              >
                <HelpCircle className="w-5 h-5" />
                <span className="hidden sm:inline">Game Guide</span>
              </button>

              <div className="flex items-center gap-2 text-sm whitespace-nowrap">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span className="font-semibold text-slate-900">0 pts</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col lg:flex-row gap-6">
        {/* LEFT SIDEBAR */}
        <div className="w-full lg:w-72">
          <div className="bg-white rounded-xl shadow-lg p-4 sticky top-4">
            <div className="mb-4">
              <h3 className="font-bold text-black text-lg">Categories</h3>
              <p className="text-xs text-slate-600 mt-1">Select category & segment to analyze</p>
            </div>

            <div className="space-y-2">
              {categories.map((cat) => {
                const isActive = activeCategory?._id === cat._id;
                const isExpanded = expandedCategory === cat._id;

                return (
                  <div key={cat._id}>
                    {/* CATEGORY ROW */}
                    <button
                      onClick={() => {
                        setExpandedCategory(isExpanded ? null : cat._id);
                        navigate(`/analysis/category/${cat._id}`);
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left transition-all ${
                        isActive
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-sm font-medium">{cat.name}</span>
                      <ChevronRight
                        className={`w-4 h-4 transition-transform duration-200 ${
                          isExpanded ? 'rotate-90' : 'rotate-0'
                        }`}
                      />
                    </button>

                    {/* SEGMENT PANEL */}
                    {isExpanded && (
                      <div className="mt-2 ml-3 space-y-1">
                        {(segmentsByCategory[cat._id] ?? SEGMENTS).length === 0 && (
                          <p className="px-3 py-2 text-xs text-slate-500">
                            You didn't compete in any segment of this category.
                          </p>
                        )}
                        {(segmentsByCategory[cat._id] ?? SEGMENTS).map((seg) => {
                          const segmentActive = activeSegment === seg && activeCategory?._id === cat._id;

                          return (
                            <button
                              key={seg}
                              onClick={() => {
                                navigate(`/analysis/category/${cat._id}/${seg}`);
                              }}
                              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left text-sm transition-all ${
                                segmentActive
                                  ? 'bg-green-100 text-green-700 font-medium'
                                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                segmentActive ? 'bg-green-600' : 'bg-slate-400'
                              }`} />
                              {seg.charAt(0).toUpperCase() + seg.slice(1)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* MAIN CONTENT */}
            <div className="flex-1 space-y-6 w-full">
                   {!analysisData && (
            activeCategory ? (
              <CategorySummary
                category={activeCategory}
                onSegmentClick={(seg: Segment) => {
                  navigate(`/analysis/category/${activeCategory._id}/${seg}`);
                }}
              />
            ) : (
              <div>Select category & segment</div>
            ) 
          )}

          {analysisData && (
            <>
              {!isRealMarketData && (
                <div className="bg-slate-100 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-600">
                  Showing estimated preview data — this round hasn't been scored yet, so nothing on this page below is your real result yet.
                </div>
              )}

              {/* KPI ROW */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
                <Card label="Core Score" value={formatNumber(analysisData.coreScore)} color="blue" />
                <Card label="Multiplier" value={formatMultiplier(analysisData.multiplierOnCoreScore)} color="emerald" />
                <Card label="Total Score" value={formatNumber(analysisData.totalScore ?? analysisData.finalScore ?? 0)} color="amber" />
                <Card label="Market Share" value={`${formatNumber(analysisData.market?.marketShare ?? 0)}%`} color="violet" />
              </div>

              {/* BREAKDOWN BARS */}
              <div className="bg-white border rounded-2xl p-4 md:p-6">
                <h3 className="font-bold mb-4 text-base md:text-lg">Core Score Breakdown</h3>
                <div className="space-y-4">
                  {analysisData.breakdown.map((b, i) => (
                    <div key={i}>
                      <div className="flex justify-between text-xs md:text-sm mb-1">
                        <span className="truncate pr-2">{b.keyIndicator}</span>
                        <span className="font-bold whitespace-nowrap">
                          {formatNumber(b.totalScore ?? b.yourTotalScore ?? 0)}
                        </span>
                      </div>
                      <div className="h-3 bg-slate-100 rounded-full">
                        <div
                          className="h-3 bg-blue-500 rounded-full"
                          style={{ width: `${Math.min(b.achievedPoints, 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* MULTIPLIERS */}

<div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 md:p-5">
  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 mb-4">
    <div>
      <h3 className="text-base md:text-lg font-semibold text-slate-900">Multipliers on Core Score</h3>
      <p className="text-xs text-slate-500 mt-1">Every decision affects demand — grouped by category</p>
    </div>
    <span className="text-emerald-600 font-bold text-lg md:text-xl whitespace-nowrap">{formatMultiplier(analysisData.multiplierOnCoreScore)}</span>
  </div>

  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
    {(analysisData.multipliers ?? analysisData.coreMultipliers)?.map((m, i) => {
      const val = m.value ?? m.multiplier ?? 1;
      const positive = val >= 1;
      return (
        <div
          key={i}
          className={`flex items-center justify-between px-3 md:px-4 py-2 md:py-3 rounded-xl border transition-all
          ${positive ? 'border-blue-200 bg-blue-50/40' : 'border-red-200 bg-red-50/40'}`}
        >
          <div className="min-w-0 mr-2">
            <p className="text-xs md:text-sm font-semibold text-slate-900 truncate">{m.title}</p>
            <p className="text-xs text-slate-500 line-clamp-2">{m.description}</p>
          </div>

          <span
            className={`ml-2 text-xs md:text-sm font-bold px-2 md:px-3 py-1 rounded-lg whitespace-nowrap
            ${positive ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}
          >
            {formatMultiplier(val)}
          </span>
        </div>
      );
    })}
  </div>

  <div className="mt-5 bg-blue-50 border border-blue-200 rounded-xl p-3 md:p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-2">
    <div>
      <p className="text-xs text-blue-600 font-medium">Core × Multiplier</p>
      <p className="text-sm font-semibold text-slate-900">Your Total Score</p>
    </div>
    <span className="text-2xl font-bold text-blue-600">
      {formatNumber(analysisData.totalScore ?? analysisData.finalScore ?? 0)}
    </span>
  </div>
</div>


{/* WEEKLY INVENTORY & FULFILLMENT */}
<WeeklyInventoryTable weeks={weeklyFulfillment} closingInventory={closingInventory} closingBacklog={closingBacklog} />

{/* COMPETITORS + MARKET SHARE */}
{analysisData && (
  <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">

    {/* Competitive Landscape */}
    <div className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl shadow-sm p-4 md:p-5">
      <h2 className="text-base md:text-lg font-bold text-slate-900 mb-1">Competitive Landscape</h2>
      <p className="text-xs text-slate-500 mb-4">Score comparison — all companies in this segment</p>

      <div className="space-y-3">
        {analysisData.competitors?.map((c, i) => {
          const max = Math.max(...analysisData.competitors!.map(x => x.score));
          const pct = (c.score / max) * 100;
          // Names are the players' real usernames now, so the old
          // name-contains-"you" heuristic would misfire on anyone called
          // e.g. "youssef" — trust the server's explicit flag only.
          const isYou = c.isYou === true;

          return (
            <div key={i}>
              <div className="flex justify-between text-xs md:text-sm mb-1">
                <span className={`${isYou ? "font-semibold text-blue-600" : "text-slate-600"} truncate`}>
                  {/* Guard against a name that is already "You" (older
                      anonymized payloads) rendering as "You (You)". */}
                  {c.name}{isYou && c.name.toLowerCase() !== "you" ? " (You)" : ""}
                </span>
                <span className={`${isYou ? "font-bold text-blue-600" : "font-semibold"} whitespace-nowrap ml-2`}>
                  {formatNumber(c.score)}
                </span>
              </div>

              <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${isYou ? 'bg-blue-500' : 'bg-slate-300'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-3 border-t text-xs md:text-sm flex justify-between font-semibold">
        <span>Total segment score</span>
        <span className="whitespace-nowrap ml-2">
          {formatNumber(analysisData.competitors?.reduce((a, b) => a + b.score, 0) ?? 0)}
        </span>
      </div>
    </div>

    {/* Market Share Donut */}
    <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl shadow-sm p-4 md:p-5 flex flex-col">
      <h2 className="text-base md:text-lg font-bold text-slate-900 mb-1">Market Share</h2>
      <p className="text-xs text-slate-500 mb-4">Your position within the segment</p>

      {analysisData.market && (
        <>
          <div className="flex-1 flex items-center justify-center">
            <div className="relative w-32 h-32 md:w-40 md:h-40">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <circle cx="60" cy="60" r="48" fill="none" stroke="#e2e8f0" strokeWidth="10" />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#2563eb"
                  strokeWidth="10"
                  strokeDasharray={`${analysisData.market.marketShare * 3.016} ${301.6 - analysisData.market.marketShare * 3.016}`}
                  strokeLinecap="round"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-2xl md:text-3xl font-bold text-blue-600">
                  {formatNumber(analysisData.market.marketShare)}%
                </span>
                <span className="text-xs text-slate-400">share</span>
              </div>
            </div>
          </div>

          <div className="divide-y mt-4 text-xs md:text-sm">
            <div className="flex justify-between py-2">
              <span>Total segment size</span>
              <span className="font-semibold whitespace-nowrap ml-2">{formatNumber(analysisData.market.totalMarketSize)}</span>
            </div>
            <div className="flex justify-between py-2">
              <span>Your sales</span>
              <span className="font-semibold text-blue-600 whitespace-nowrap ml-2">{formatNumber(analysisData.market.yourSales)}</span>
            </div>
            <div className="flex justify-between py-2">
              <span>Wasted demand (stockouts)</span>
              <span className="font-semibold text-red-600 whitespace-nowrap ml-2">{formatNumber(analysisData.market.wastedDemand ?? 0)}</span>
            </div>
          </div>
        </>
      )}
    </div>
  </div>
)}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Card({ label, value, color }: any) {
  return (
    <div className={`p-4 rounded-xl border bg-${color}-50 border-${color}-200`}>
      <p className="text-xs font-semibold">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}

/**
 * The round's week-by-week operating cycle.
 *
 * A round is one month of money but four weeks of operations, and the market
 * share you win is only the FIRST of four gates — it still has to be supplied,
 * stored and delivered. This table shows where each week's demand went.
 *
 * Nothing is destroyed. Customers you couldn't serve stay queued as backlog
 * and are served as soon as stock allows; stock the warehouse had no room for
 * waits with the supplier and lands when space frees up. Both carry into the
 * next round, which is why the table adds up rather than leaking.
 *
 * Every figure comes from the scoring engine's own run
 * (PlayerRoundResult.weeklyFulfillment); nothing is recomputed here.
 */
function WeeklyInventoryTable({
  weeks,
  closingInventory,
  closingBacklog,
}: {
  weeks: WeeklyFulfillment[];
  closingInventory: number;
  closingBacklog: number;
}) {
  if (!weeks.length) return null;

  const round = (n: number) => Math.round(n).toLocaleString("en-IN");
  const total = (pick: (w: WeeklyFulfillment) => number) =>
    weeks.reduce((sum, w) => sum + pick(w), 0);

  // Which gate held this week back — the one worth pointing at.
  const limiterFor = (w: WeeklyFulfillment) => {
    if (w.backlogOut < 0.5) return null;
    if (w.pendingSupply > 0.5)
      return { label: "Warehouse full", tone: "text-amber-700 bg-amber-50 border-amber-200" };
    return { label: "Waiting on supplier", tone: "text-orange-700 bg-orange-50 border-orange-200" };
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-4 md:p-5">
      <div className="mb-4">
        <h2 className="text-base md:text-lg font-bold text-slate-900">Inventory &amp; Fulfillment by Week</h2>
        <p className="text-xs text-slate-500">
          Your market share for the round, split across the four weeks, then put through supply,
          warehouse space and delivery. Customers you can&apos;t serve stay in the queue — they are
          not lost, and neither is stock your warehouse had no room for.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs md:text-sm border-collapse">
          <thead>
            <tr className="text-left text-slate-500 border-b border-slate-200">
              <th className="py-2 pr-3 font-semibold">Week</th>
              <th className="py-2 px-3 font-semibold text-right">New demand</th>
              <th className="py-2 px-3 font-semibold text-right">Queued</th>
              <th className="py-2 px-3 font-semibold text-right">Warehouse</th>
              <th className="py-2 px-3 font-semibold text-right">Riders</th>
              <th className="py-2 px-3 font-semibold text-right">From supplier</th>
              <th className="py-2 px-3 font-semibold text-right">Sold</th>
              <th className="py-2 px-3 font-semibold text-right">Left over</th>
              <th className="py-2 pl-3 font-semibold">Still waiting</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => {
              const limiter = limiterFor(w);
              return (
                <tr key={w.week} className="border-b border-slate-100 last:border-0">
                  <td className="py-2 pr-3 font-semibold text-slate-900 whitespace-nowrap">Week {w.week}</td>
                  <td className="py-2 px-3 text-right text-slate-700">{round(w.demand)}</td>
                  <td className="py-2 px-3 text-right text-slate-500">
                    {w.backlogIn > 0.5 ? `+${round(w.backlogIn)}` : "—"}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700">
                    {w.warehouseCapacity == null ? "—" : round(w.warehouseCapacity)}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700">{round(w.riderCapacity)}</td>
                  <td className="py-2 px-3 text-right text-slate-700">
                    {round(w.received)}
                    {w.pendingSupply > 0.5 && (
                      <span className="block text-[11px] text-amber-600">
                        {round(w.pendingSupply)} still in transit
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right font-semibold text-emerald-700">
                    {round(w.sold)}
                    {w.thirdPartyDelivered > 0.5 && (
                      <span className="block text-[11px] font-normal text-slate-500">
                        {round(w.thirdPartyDelivered)} by 3rd party
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-right text-slate-700">{round(w.closingInventory)}</td>
                  <td className="py-2 pl-3">
                    {limiter ? (
                      <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-medium ${limiter.tone}`}>
                        {round(w.backlogOut)} queued · {limiter.label}
                      </span>
                    ) : (
                      <span className="text-[11px] text-emerald-600">All served</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-200 font-semibold text-slate-900">
              <td className="py-2 pr-3">Round</td>
              <td className="py-2 px-3 text-right">{round(total((w) => w.demand))}</td>
              <td className="py-2 px-3 text-right text-slate-400">—</td>
              <td className="py-2 px-3 text-right text-slate-400">—</td>
              <td className="py-2 px-3 text-right text-slate-400">—</td>
              <td className="py-2 px-3 text-right">{round(total((w) => w.received))}</td>
              <td className="py-2 px-3 text-right text-emerald-700">{round(total((w) => w.sold))}</td>
              <td className="py-2 px-3 text-right">{round(closingInventory)}</td>
              <td className="py-2 pl-3 text-amber-700 font-medium">{round(closingBacklog)} carried over</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="mt-3 text-[11px] text-slate-500">
        Warehouse and Riders are your weekly ceilings — stock you can hold, and units your own fleet
        can deliver. Anything above the rider ceiling still ships, but a third party carries it and
        charges per order. Left-over stock, queued customers and stock still in transit all carry
        into the next round.
      </p>
    </div>
  );
}
