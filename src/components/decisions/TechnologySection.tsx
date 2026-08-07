/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import axios from "axios";
import { Laptop } from "lucide-react";
import { formatCurrency, formatNumber } from "../../utils/format";
import { readDraft, writeDraft } from "../../utils/decisionStorage";
import { fetchSavedDecisions } from "../../api/decisions";

interface TechnologySectionProps {
  round: number;
  onComplete: (data: any) => void;
}

const STORAGE_KEY = "step5_technology_state";

export default function TechnologySection({ round, onComplete }: TechnologySectionProps) {
  const [config, setConfig] = useState<any>(null);
  const [selections, setSelections] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [websiteBudget, setWebsiteBudget] = useState(0);

  /* ===== LOAD CONFIG & STATE ===== */
  useEffect(() => {
    const load = async () => {
      const { data } = await axios.get(
        `${import.meta.env.VITE_BACKEND_URL}/api/technology-config`
      );
      setConfig(data);

      // Server first — what this player saved for this round. The draft is a
      // fallback for edits that were never submitted.
      const savedDecisions = await fetchSavedDecisions(round);
      const stepFive = savedDecisions?.stepFive;
      const draft = readDraft<any>(STORAGE_KEY, round);

      if (stepFive) {
        setSelections({
          customerFacing: stepFive.customerFacing ?? {},
          operations: stepFive.operations ?? {}
        });
        setWebsiteBudget(stepFive.websiteBudget ?? draft?.websiteBudget ?? 0);
      } else if (draft) {
        setSelections(draft);
        setWebsiteBudget(draft.websiteBudget || 0);
      } else {
        setSelections({
          customerFacing: {
            mobileApp: true,
            voiceOrdering: false,
            websiteDevelopment: false
          },
          operations: {
            darkStoreSystem: true,
            riderApp: true,
            demandForecastingAI: false,
            dynamicPricing: false,
            supplyChainAnalytics: false
          }
        });
        setWebsiteBudget(0);
      }
      setLoading(false);
    };
    load();
    // Re-hydrate when the round advances.
  }, [round]);

  /* ===== TOGGLE ===== */
  const toggle = (section: string, key: string) => {
    setSelections((prev: any) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: !prev[section]?.[key]
      }
    }));
  };

  /* ===== LIVE CALCULATION ===== */
  useEffect(() => {
    if (!config || !selections) return;

    const calculate = async () => {
      const { data } = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-five/calculate`,
        {
          ...selections,
          websiteBudget
        }
      );
      setResult(data);
      writeDraft(STORAGE_KEY, round, { ...selections, websiteBudget });
    };

    calculate();
  }, [selections, websiteBudget, config, round]);

  /* ===== SAVE ===== */
  const handleSave = async () => {
    setSaving(true);
    await axios.post(
      `${import.meta.env.VITE_BACKEND_URL}/api/step-five/save`,
      {
        userId: localStorage.getItem("userId"),
        simulationId: localStorage.getItem("simulationId"),
        roundNumber: round,
        ...selections,
        websiteBudget
      }
    );
    onComplete({ selections, result });
    setSaving(false);
  };

  if (loading || !selections) {
    return <div>Loading Technology Setup...</div>;
  }

  /* The server now includes the website budget in totalTechnologyCost (it is
     charged in the P&L, not merely displayed), so this must NOT add it again
     — doing so would double-count it on screen against what's billed. */
  const totalCostWithWebsite = result?.totalTechnologyCost || 0;

  /* Rupees per slider notch, served by /api/technology-config from the same
     constant the backend charges (utils/websiteBudget.js). */
  const websiteBudgetUnit = config?.websiteBudgetUnit ?? 35000;

  const extraKpi = { label: "Website Budget", value: `+${formatCurrency(Number(websiteBudget) * websiteBudgetUnit)}` };

  /* ===== UI ===== */
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* LEFT SIDE */}
      <div className="lg:col-span-2 space-y-8">
        <h2 className="text-2xl font-bold">Technology & Platform</h2>

        {/* CUSTOMER FACING */}
        <Section title="Customer Facing Systems" subtitle="User experience & growth drivers">
          {Object.entries(config.customerFacing).map(([key, value]: any) => {
            return (
              <TechOption
                key={key}
                label={formatLabel(key)}
                checked={!!selections.customerFacing[key]}
                required={key === "mobileApp"}
                cost={value.cost}
                impact={["Improved customer experience"]}
                onToggle={() => toggle("customerFacing", key)}
              />
            );
          })}
        </Section>

        {/* OPERATIONS */}
        <Section title="Operations & Intelligence" subtitle="Efficiency, margins & scalability">
          {Object.entries(config.operations).map(([key, value]: any) => (
            <TechOption
              key={key}
              label={formatLabel(key)}
              checked={!!selections.operations[key]}
              required={key === "darkStoreSystem" || key === "riderApp"}
              cost={value.cost}
              impact={getOperationImpact(key, value)}
              onToggle={() => toggle("operations", key)}
            />
          ))}
        </Section>

        {/* WEBSITE SLIDER */}
        <div className="bg-blue-50 border border-blue-200 p-6 rounded-xl">
          <label className="text-lg font-semibold text-blue-900 mb-2 block">
            Website Development Budget: {formatCurrency(Number(websiteBudget) * websiteBudgetUnit)}
          </label>
          <input
            type="range"
            min="0"
            max="100"
            value={websiteBudget}
            onChange={(e) => setWebsiteBudget(Number(e.target.value))}
            className="w-full h-2 bg-blue-300 rounded-lg appearance-none cursor-pointer"
          />
          <div className="flex justify-between text-xs text-blue-700 mt-2">
            <span>{formatCurrency(0)}</span>
            <span>{formatCurrency(100 * websiteBudgetUnit)}</span>
          </div>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-semibold"
        >
          {saving ? "Saving..." : "Save Technology Setup"}
        </button>
      </div>

      {/* RIGHT SIDE – IMPACT */}
      <div className="space-y-6 sticky top-6 h-fit">
        {result && (
          <ImpactCard
            title="Total Technology Cost"
            icon={<Laptop className="w-6 h-6 text-blue-600" />}
            cost={totalCostWithWebsite}
            kpis={[
              { label: "Conversion", value: `+${formatNumber(result.kpis?.customerFacing?.conversion || 0)}%` },
              { label: "Basket Size", value: `+${formatNumber(result.kpis?.customerFacing?.basketSize || 0)}%` },
              { label: "Waste Reduction", value: `${formatNumber(result.kpis?.operations?.wasteReduction || 0)}%` },
              { label: "Decision Quality", value: `+${formatNumber(result.kpis?.operations?.decisionQuality || 0)}%` },
              extraKpi
            ]}
          />
        )}
      </div>
    </div>
  );
}

/* ================= COMPONENTS ================= */

function Section({ title, subtitle, children }: any) {
  return (
    <div>
      <h3 className="text-xl font-semibold">{title}</h3>
      <p className="text-sm text-slate-500 mb-4">{subtitle}</p>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function TechOption({ label, checked, required, cost, impact, onToggle }: any) {
  return (
    <label
      className={`flex items-start justify-between gap-4 p-4 rounded-xl border cursor-pointer transition ${
        checked ? "bg-green-50 border-green-400" : "border-slate-200"
      } ${required && "opacity-80 cursor-not-allowed bg-blue-50 border-blue-300"}`}
    >
      <div className="flex gap-3">
        <input type="checkbox" checked={checked} disabled={required} onChange={onToggle} />
        <div>
          <div className="font-semibold">{label}</div>
          {cost && <div className="text-xs text-slate-600">Cost: {formatCurrency(Number(cost))}</div>}
          {impact && (
            <ul className="mt-1 text-xs text-green-700 list-disc ml-4">
              {impact.map((i: string) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </label>
  );
}

function ImpactCard({ title, icon, cost, kpis }: any) {
  return (
    <div className="rounded-2xl border bg-white p-6 shadow-md">
      <div className="flex items-center gap-4 mb-4">
        <div className="h-12 w-12 rounded-2xl bg-blue-100 flex items-center justify-center">
          {icon}
        </div>
        <h4 className="font-semibold">{title}</h4>
      </div>

      <div className="text-3xl font-bold mb-4">{formatCurrency(cost)}</div>

      <div className="grid grid-cols-2 gap-2">
        {kpis.map((k: any) => (
          <div
            key={k.label}
            className="bg-green-100 text-green-700 rounded-lg px-3 py-2 text-xs font-semibold flex justify-between"
          >
            <span>{k.label}</span>
            <span>{k.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================= HELPERS ================= */

function formatLabel(key: string) {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, (s) => s.toUpperCase());
}

function getOperationImpact(key: string, value: any) {
  switch (key) {
    case "demandForecastingAI":
      return [`${value.wasteReductionPercent || 0}% waste reduction`, "+10% planning accuracy"];
    case "dynamicPricing":
      return ["+8% margin", "+5% revenue uplift"];
    case "supplyChainAnalytics":
      return ["+15% decision quality", "+10% cost efficiency"];
    default:
      return ["Operational efficiency boost"];
  }
}
