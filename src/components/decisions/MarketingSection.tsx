/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import axios from "axios";
import { formatCurrency } from "../../utils/format";
import { readDraft, writeDraft } from "../../utils/decisionStorage";
import { fetchSavedDecisions } from "../../api/decisions";

interface MarketingSectionProps {
  round: number;
  onComplete: (data: any) => void;
}

const STORAGE_KEY = "step8_marketing_state";

// Google/Facebook ads are budget sliders: the player picks the spend, so the
// cost charged IS the slider value. The config's `cost` (25,000 / 20,000) is a
// per-unit spend step used by the scoring engine, NOT a flat charge — reading
// it as one is why the card showed "Cost: 25,000" while the slider still read
// 10,000, and why the total silently changed the moment the slider was moved.
// The backend (stepEight.controller) already charges `budget`, so this brings
// the UI in line with what actually gets billed.
const SLIDER_KEYS = new Set(["googleAds", "facebookAds"]);
const DEFAULT_MIN_BUDGET = 10000;
const DEFAULT_MAX_BUDGET = 500000;

// Budget sliders move in flat ₹10,000 notches so every stop lands on a round
// number the player would actually pick — ₹0.10 L, ₹0.20 L, ₹0.30 L and so on.
// The step used to be derived as (max - min) / 20, which works out to ₹24,500
// and produced arbitrary-looking values like ₹0.34 L.
const DEFAULT_BUDGET_STEP = 10000;

const isSliderChannel = (key: string, conf: any) =>
  SLIDER_KEYS.has(key) || conf?.minBudget !== undefined;

export default function MarketingSection({ round, onComplete }: MarketingSectionProps) {
  const [config, setConfig] = useState<any>(null);
  const [state, setState] = useState<any>(null);
  const [impact, setImpact] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const computeTotalCost = (s: any, cfg: any) => {
    if (!s) return 0;
    const sumSection = (sectionName: 'acquisition'|'retention'|'partnerships') =>
      Object.entries(s[sectionName] || {}).reduce((acc: number, [key, item]: any) => {
        if (!item?.enabled) return acc;
        const conf = cfg?.[sectionName]?.[key] || {};

        // Slider channels are charged at whatever the player set the budget
        // to — never the config's per-unit `cost`, which would disagree with
        // the slider the user is looking at (and with the backend).
        if (isSliderChannel(key, conf)) {
          return acc + (typeof item.budget === 'number' ? item.budget : DEFAULT_MIN_BUDGET);
        }
        if (typeof item?.budget === 'number') return acc + item.budget;
        if (typeof conf.cost === 'number') return acc + conf.cost;
        return acc;
      }, 0);
    return sumSection('acquisition') + sumSection('retention') + sumSection('partnerships');
  };

  useEffect(() => {
    const load = async () => {
      try {
        const { data } = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/marketing-config`
        );

        console.log("Raw API response:", data);
        const organizedConfig = {
          acquisition: {
            googleAds: data.marketing?.googleAds,
            facebookAds: data.marketing?.facebookAds,
            referralProgram: data.marketing?.referralProgram,
            firstOrderDiscount: data.marketing?.firstOrderDiscount,
            influencerMarketing: data.marketing?.influencerMarketing,
          },
          retention: {
            pushNotifications: data.marketing?.pushNotifications,
            loyaltyProgram: data.marketing?.loyaltyProgram,
            emailAndSMS: data.marketing?.emailAndSMS,
            cashbackOption: data.marketing?.cashbackOption,
          },
          partnerships: {
            creditCardOffers: data.marketing?.creditCardOffers,
            corporateTieUps: data.marketing?.corporateTieUps,
            housingSociety: data.marketing?.housingSociety,
          },
        };

        console.log("Organized config:", organizedConfig);

        setConfig(organizedConfig);
        const buildSectionDefaults = (sectionConfig: any) => {
          const defaults: any = {};
          Object.entries(sectionConfig || {}).forEach(([key, val]: any) => {
            if (!val) return;
            // Seed slider channels with their starting budget so the charged
            // amount matches the slider before it's ever dragged.
            if (isSliderChannel(key, val)) {
              defaults[key] = { enabled: false, budget: val.minBudget ?? DEFAULT_MIN_BUDGET };
            } else if (val.minPercent !== undefined) {
              defaults[key] = { enabled: false, percent: val.minPercent };
            } else if (val.minCost !== undefined) {
              defaults[key] = { enabled: false, cost: val.minCost };
            } else {
              defaults[key] = { enabled: false };
            }
          });
          return defaults;
        };

        const baseState = {
          acquisition: buildSectionDefaults(organizedConfig.acquisition),
          retention: buildSectionDefaults(organizedConfig.retention),
          partnerships: buildSectionDefaults(organizedConfig.partnerships),
        };

        // Hydrate from the SERVER first — that's what was actually submitted
        // for this player and round. A local draft is only a fallback for
        // edits that were never saved.
        const savedDecisions = await fetchSavedDecisions(round);
        const serverMarketing = savedDecisions?.stepEight?.marketing ?? null;
        const draft = readDraft<any>(STORAGE_KEY, round);
        const source = serverMarketing ?? draft;

        if (source) {
          const mergeSection = (sectionName: 'acquisition'|'retention'|'partnerships') => {
            const base = baseState[sectionName];
            const incoming = source[sectionName] || {};
            const merged: any = {};
            Object.keys(base).forEach(key => {
              const entry = incoming[key] ? { ...base[key], ...incoming[key] } : base[key];
              // Budgets stored before the slider used round notches can sit
              // off the step grid (e.g. 34,500). Snap them on load, or the
              // slider would jump to the nearest notch while the Cost label
              // kept showing the old off-grid figure.
              if (typeof entry.budget === 'number') {
                entry.budget = Math.round(entry.budget / DEFAULT_BUDGET_STEP) * DEFAULT_BUDGET_STEP;
              }
              merged[key] = entry;
            });
            return merged;
          };

          setState({
            acquisition: mergeSection('acquisition'),
            retention: mergeSection('retention'),
            partnerships: mergeSection('partnerships'),
          });
        } else {
          setState(baseState);
        }

        setLoading(false);
      } catch (error) {
        console.error("Error loading marketing config:", error);
        setLoading(false);
      }
    };

    load();
    // Re-hydrate when the round advances — each round has its own saved answers.
  }, [round]);

  useEffect(() => {
    if (!state) return;

    // Draft only — scoped to this player/simulation/round so it can't be
    // picked up by anyone else. The server copy is written on Save.
    writeDraft(STORAGE_KEY, round, state);

    axios
      .post(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-eight/calculate`,
        state
      )
      .then(res => setImpact(res.data))
      .catch(() => {});
  }, [state, round]);

  const handleSave = async () => {
    setSaving(true);

    await axios.post(
      `${import.meta.env.VITE_BACKEND_URL}/api/step-eight/save`,
      {
        userId: localStorage.getItem("userId"),
        simulationId: localStorage.getItem("simulationId"),
        roundNumber: round,
        ...state
      }
    );

    onComplete({ ...state, impact });
    setSaving(false);
  };

  if (loading || !config || !state) {
    return <div className="p-6">Loading Marketing Setup...</div>;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6 lg:gap-8 px-4 md:px-0">
      <div className="lg:col-span-2 space-y-4 md:space-y-6">
        <h2 className="text-xl md:text-2xl lg:text-3xl font-bold">Marketing & Growth</h2>

        <Section title="Customer Acquisition" accent="violet">
          {Object.entries(config.acquisition).map(([key, val]: any) => {
            const dataObj = state.acquisition[key];
            const labelMap: any = {
              googleAds: "Google Ads",
              facebookAds: "Instagram Ads",
              influencerMarketing: "Influencer Marketing",
              referralProgram: "Referral Program",
              firstOrderDiscount: "First Order Discount",
            };
            const descMap: any = {
              googleAds: "Search advertising",
              facebookAds: "Visual social ads",
              influencerMarketing: "Creators and influencers",
              referralProgram: "Invite friends and earn",
              firstOrderDiscount: "Critical conversion driver",
            };

            if (isSliderChannel(key, val)) {
              const minBudget = val.minBudget ?? DEFAULT_MIN_BUDGET;
              const maxBudget = val.maxBudget ?? DEFAULT_MAX_BUDGET;
              return (
                <BudgetOption
                  key={key}
                  label={labelMap[key] || key}
                  desc={descMap[key] || ""}
                  data={dataObj}
                  min={minBudget}
                  max={maxBudget}
                  step={val.budgetStep ?? DEFAULT_BUDGET_STEP}
                  accent="violet"
                  onToggle={() => toggle(state, setState, "acquisition", key)}
                  onChange={(v:number)=>update(state,setState,"acquisition",key,"budget",v)}
                />
              );
            }

            return (
              <Checkbox
                key={key}
                label={labelMap[key] || key}
                checked={!!dataObj?.enabled}
                cost={val.cost}
                accent="violet"
                onToggle={() => {
                  const current = state.acquisition[key] || {};
                  setState({
                    ...state,
                    acquisition: {
                      ...state.acquisition,
                      [key]: { ...current, enabled: !current.enabled }
                    }
                  });
                }}
              />
            );
          })}
        </Section>

        <Section title="Retention" accent="fuchsia">
          {Object.entries(config.retention).map(([key, val]: any) => {
            const dataObj = state.retention[key];
            const labelMap: any = {
              pushNotifications: "Push Notifications",
              loyaltyProgram: "Loyalty Program",
              emailAndSMS: "Email & SMS",
              cashbackOption: "Cashback Option",
            };
            return (
              <Checkbox
                key={key}
                label={labelMap[key] || key}
                checked={!!dataObj?.enabled}
                cost={val.cost}
                accent="fuchsia"
                onToggle={() => {
                  const current = state.retention[key] || {};
                  setState({
                    ...state,
                    retention: {
                      ...state.retention,
                      [key]: { ...current, enabled: !current.enabled }
                    }
                  });
                }}
              />
            );
          })}
        </Section>

        <Section title="Partnerships" accent="amber">
          {Object.entries(config.partnerships || {}).map(([key, val]: any) => {
            const dataObj = state.partnerships[key];
            const labelMap: any = {
              creditCardOffers: "Credit Card Offers",
              corporateTieUps: "Corporate Tie-ups",
              housingSociety: "Housing Society",
            };

            return (
              <Checkbox
                key={key}
                label={labelMap[key] || key}
                checked={!!dataObj?.enabled}
                cost={val.cost}
                accent="amber"
                onToggle={() => {
                  const current = state.partnerships[key] || {};
                  setState({
                    ...state,
                    partnerships: {
                      ...state.partnerships,
                      [key]: { ...current, enabled: !current.enabled }
                    }
                  });
                }}
              />
            );
          })}
        </Section>

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 disabled:from-slate-300 disabled:to-slate-300 text-white font-semibold py-3 rounded-xl shadow-sm"
        >
          {saving ? "Saving..." : "Save Marketing Strategy"}
        </button>
      </div>
      <div className="space-y-6 sticky top-6 h-fit">
        <ImpactCard impact={impact} fallbackTotalCost={computeTotalCost(state, config)} />
      </div>
    </div>
  );
}

function toggle(state:any,set:any,section:string,key:string){
  const current = state[section]?.[key] || { enabled: false };
  const updated = {
    ...state,
    [section]: {
      ...state[section],
      [key]: {
        ...current,
        enabled: !current.enabled
      }
    }
  };
  set(updated);
}

function update(state:any,set:any,section:string,key:string,field:string,value:number){
  set({
    ...state,
    [section]: {
      ...state[section],
      [key]: { ...state[section][key], [field]: value }
    }
  });
}

// Distinct accent per sub-section (acquisition/retention/partnerships) so
// Marketing reads visually differently from the blue-dominated rest of the
// decision flow, and each sub-section is easy to tell apart at a glance.
// Tailwind's JIT scanner needs full literal class names, so accents are a
// lookup table rather than string-interpolated `bg-${accent}-100`.
const ACCENTS: Record<string, { headerBorder: string; title: string; card: string; range: string }> = {
  violet: {
    headerBorder: 'border-l-4 border-l-violet-500',
    title: 'text-violet-900',
    card: 'border-violet-200 bg-gradient-to-br from-violet-50 to-white',
    range: 'accent-violet-600',
  },
  fuchsia: {
    headerBorder: 'border-l-4 border-l-fuchsia-500',
    title: 'text-fuchsia-900',
    card: 'border-fuchsia-200 bg-gradient-to-br from-fuchsia-50 to-white',
    range: 'accent-fuchsia-600',
  },
  amber: {
    headerBorder: 'border-l-4 border-l-amber-500',
    title: 'text-amber-900',
    card: 'border-amber-200 bg-gradient-to-br from-amber-50 to-white',
    range: 'accent-amber-600',
  },
};

function Section({ title, children, accent = 'violet' }: any) {
  const styles = ACCENTS[accent] || ACCENTS.violet;
  return (
    <div className={`bg-white border rounded-xl md:rounded-2xl p-4 md:p-5 space-y-3 md:space-y-4 shadow-sm ${styles.headerBorder}`}>
      <h3 className={`font-semibold text-base md:text-lg ${styles.title}`}>{title}</h3>
      {children}
    </div>
  );
}

function BudgetOption({ label, desc, data, min, max, step, accent = 'violet', onToggle, onChange }: any) {
  const stepValue = step ?? DEFAULT_BUDGET_STEP;
  const minValue = min ?? 0;
  // Snap the top of the range onto the step grid so the final notch is
  // reachable — otherwise a max that isn't a whole number of steps above min
  // can never be selected.
  const rawMax = max ?? minValue;
  const maxValue = rawMax > minValue
    ? minValue + Math.round((rawMax - minValue) / stepValue) * stepValue
    : minValue;
  const value = data?.budget ?? minValue;
  // The budget the player picked IS the cost — so this figure moves with the
  // slider instead of sitting on a static config number.
  const costValue = value;
  const styles = ACCENTS[accent] || ACCENTS.violet;

  return (
    <div className={`border rounded-xl p-4 space-y-2 ${styles.card}`}>
      <label className="flex gap-3 items-center">
        <input type="checkbox" checked={!!data?.enabled} onChange={onToggle} className={styles.range} />
        <span className="font-medium">{label}</span>
      </label>

      <p className="text-xs text-slate-600">{desc}</p>

      <div className="text-sm font-semibold text-slate-800">
        Cost: {formatCurrency(costValue)}
      </div>
      {data?.enabled && (
        <div className="mt-2 space-y-1">
          <input
            type="range"
            min={minValue}
            max={maxValue}
            step={stepValue}
            value={value}
            onChange={(e) => onChange(+e.target.value)}
            className={`w-full ${styles.range}`}
          />

          <div className="text-xs text-slate-600 flex justify-between">
            <span>{formatCurrency(minValue)}</span>
            <span className="font-semibold">{formatCurrency(value)}</span>
            <span>{formatCurrency(maxValue)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function Checkbox({ label, checked, cost, accent = 'violet', onToggle }: any) {
  const costValue = cost ?? 0;
  const styles = ACCENTS[accent] || ACCENTS.violet;
  return (
    <label className={`flex gap-3 p-4 border rounded-xl cursor-pointer flex-col ${styles.card}`}>
      <div className="flex gap-3">
        <input type="checkbox" checked={checked} onChange={onToggle} className={styles.range} />
        <span className="font-medium">{label}</span>
      </div>
      <div className="text-sm font-semibold text-slate-800">
        Cost: {formatCurrency(costValue)}
      </div>
    </label>
  );
}

function ImpactCard({ impact, fallbackTotalCost }: any) {
  return (
    <div className="rounded-xl md:rounded-2xl border border-fuchsia-200 bg-gradient-to-br from-fuchsia-50 via-white to-violet-50 p-4 md:p-6 shadow-md">
      <div className="flex items-center gap-3 md:gap-4 mb-3 md:mb-4">
        <div>
          <h4 className="font-semibold text-sm md:text-base">Impact Summary</h4>
          <p className="text-xs text-slate-500">Monthly impact</p>
        </div>
      </div>
      <div className="text-2xl md:text-3xl font-bold mb-3 md:mb-4 text-fuchsia-900">
        {(() => {
          const total = (fallbackTotalCost && fallbackTotalCost > 0)
            ? fallbackTotalCost
            : (impact?.totalCost ?? 0);
          return `${formatCurrency(total)} / month`;
        })()}
      </div>
    </div>
  );
}