/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import axios from "axios";
import FeatureCatalog from "../FeatureCatalog";
import RDInvestmentSlider from "../RDInvestmentSlider";
import QualitySelector from "../QualitySelector";
import ProductCategoriesSection from "./ProductCategoriesSection";
import { formatRupees } from "../../utils/format";
import { fetchSavedDecisions } from "../../api/decisions";

export default function PricingInnovationPage({ round, onComplete }: any) {
  const [categories, setCategories] = useState<any[]>([]);
  const [features, setFeatures] = useState<any[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [rdInvestment, setRdInvestment] = useState(0);
  const [marginMultiplier, setMarginMultiplier] = useState(1.2);
  const [globalQualityLevel, setGlobalQualityLevel] = useState(3);
  const [saving, setSaving] = useState(false);

  /* ================= LOAD DATA ================= */
  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/pricing/categories`)
      .then(res => {
        setCategories(
          res.data.map((c: any) => ({
            categoryId: c._id,
            name: c.name,
            basePrice: c.basePrice ?? c.baseCost ?? 0,
            baseMonthlyDemand: c.baseMonthlyDemand,
          }))
        );
      });

    axios
      .get(`${import.meta.env.VITE_BACKEND_URL}/api/pricing/config`)
      .then(res => {
        setFeatures(res.data.features);
        setConfig(res.data.config);
      });

    // This page kept no state of its own between visits — quality level,
    // margin, R&D and feature picks all reset to defaults on every reload,
    // even after a successful save. Restore them from the server.
    fetchSavedDecisions(round).then(saved => {
      const pricing = saved?.pricing;
      if (!pricing) return;
      if (typeof pricing.rdInvestment === "number") setRdInvestment(pricing.rdInvestment);
      if (Array.isArray(pricing.selectedFeatures)) setSelectedFeatures(pricing.selectedFeatures);
      const firstCategory = pricing.categories?.[0];
      if (firstCategory) {
        if (typeof firstCategory.qualityLevel === "number") {
          setGlobalQualityLevel(firstCategory.qualityLevel);
        }
        if (typeof firstCategory.marginMultiplier === "number") {
          setMarginMultiplier(firstCategory.marginMultiplier);
        }
      }
    });
  }, [round]);

  const pricingCategories = categories.filter(c =>
    selectedCategories.includes(c.name.toLowerCase())
  );

  const qualityMultiplierFor = (level: number) =>
    config?.qualityMultipliers?.[String(level)] ?? 1;

  /**
   * Buying and selling price PER UNIT, in rupees.
   *
   * Both used to be derived from baseMonthlyDemand — a unit count — so the
   * cards labelled "FINAL BUYING PRICE" and "FINAL SELLING PRICE" were showing
   * quantities dressed up as money (Food read ₹4,950 because its demand was
   * 4,950, and rose whenever demand rose). Price is base price x quality
   * multiplier, then x margin, which is exactly what the scoring engine
   * charges and earns per unit: COGS = cpMult x baseUnitPrice and revenue =
   * spMultBase x baseUnitPrice, where spMultBase = cpMult x spMult.
   */
  const pricesFor = (basePrice: number) => {
    const buyingPrice = basePrice * qualityMultiplierFor(globalQualityLevel);
    const margin = typeof marginMultiplier === "number" ? marginMultiplier : 1;
    return { buyingPrice, sellingPrice: buyingPrice * margin };
  };

  /* ================= SAVE ================= */
const handleSave = async () => {
  setSaving(true);
const pricingCategoriesData = pricingCategories.map(cat => {
  const qualityMultiplier = qualityMultiplierFor(globalQualityLevel);

  const safeMargin =
    typeof marginMultiplier === "number"
      ? marginMultiplier
      : 1;

  const baseMonthlyDemand =
    typeof cat.baseMonthlyDemand === "number"
      ? cat.baseMonthlyDemand
      : 0;

  // Prices are per unit, off the base price — NOT off baseMonthlyDemand, which
  // is a unit count. See pricesFor() above. The server recomputes
  // finalSellingPrice from qualityPrice x marginMultiplier on save
  // (controllers/pricingSave.controller.js), so the two agree by construction.
  const { buyingPrice: qualityPrice, sellingPrice: finalSellingPrice } =
    pricesFor(cat.basePrice);

  // monthlyRevenue used to be sent here as finalSellingPrice * demand. It was
  // never read by the scoring engine, and because the server overwrote
  // finalSellingPrice without recomputing it, the stored value contradicted
  // its own row (Food: price 30,294 x demand 4,950 = 149,955,300, but the
  // record said 62,481,375). Revenue is derived per segment by the scoring
  // engine instead — see utils/scoringEngine/marketShare.js.

  return {
    categoryId: cat.categoryId,
    name: cat.name,

    baseMonthlyDemand,

    qualityLevel: globalQualityLevel,
    qualityMultiplier,
    qualityPrice,

    marginMultiplier: safeMargin,
    finalSellingPrice
  };
});


  await axios.post(
    `${import.meta.env.VITE_BACKEND_URL}/api/pricing/save`,
    {
      userId: localStorage.getItem("userId"),
      simulationId: localStorage.getItem("simulationId"),
      round,
      categories: pricingCategoriesData,
      selectedFeatures,
      rdInvestment
    }
  );

  setSaving(false);
  onComplete();
};



  /* ================= UI ================= */
  return (
    <div className="space-y-6">
      {/* PART 1: PRODUCT CATEGORIES SELECTION */}
      <ProductCategoriesSection
        round={round}
        onComplete={() => {}}
        onCategorySelectionChange={setSelectedCategories}
        showMinimal={true}
      />

      {/* PART 2: GLOBAL QUALITY SELECTOR (Only Once) */}
      {categories.length > 0 && (
        <div className="bg-white border rounded-2xl p-4 md:p-5">
          <h3 className="font-bold text-base md:text-lg mb-4">Select Quality Level (Applied to All Categories)</h3>
          <QualitySelector
            value={globalQualityLevel}
            onChange={(v: number) => setGlobalQualityLevel(v)}
            config={config}
          />

          {/* Show adjusted demand for each category */}
          <div className="mt-6 space-y-3">
            <h4 className="font-semibold text-slate-700 text-sm md:text-base">Buying Price by Category:</h4>
            {categories.map(cat => {
              const isSelected = selectedCategories.includes(cat.name.toLowerCase());
              const { buyingPrice } = pricesFor(cat.basePrice);

              return (
                <div
                  key={cat.categoryId}
                  className={`flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-lg ${
                    isSelected ? 'bg-slate-50' : 'bg-slate-50/60 opacity-70'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-medium text-sm md:text-base truncate">{cat.name}</span>
                    {!isSelected && (
                      <span className="ml-2 text-xs text-slate-500">Not selected</span>
                    )}
                    <p className="text-xs md:text-sm text-slate-600">
                      Base Price: {formatRupees(cat.basePrice)}
                    </p>
                  </div>
                  <div className="text-right w-full sm:w-auto">
                    {isSelected ? (
                      <div className="bg-gradient-to-br from-green-50 to-green-100 border-2 border-green-300 rounded-xl p-3 md:p-4 w-full sm:min-w-[200px]">
                        <p className="text-xs font-semibold text-green-700 mb-1">FINAL BUYING PRICE</p>
                        <p className="text-2xl md:text-3xl font-bold text-green-700">
                          {formatRupees(Math.round(buyingPrice))}
                        </p>
                        <p className="text-[11px] text-green-700/70 mt-1">per unit</p>
                      </div>
                    ) : (
                      <div className="bg-gray-50 border-2 border-gray-200 rounded-xl p-3 md:p-4 w-full sm:min-w-[200px]">
                        <p className="text-xs font-semibold text-gray-400 mb-1">FINAL BUYING PRICE</p>
                        <p className="text-2xl md:text-3xl font-bold text-gray-400">—</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PART 3: MARGIN MULTIPLIER INPUT & CALCULATED PRICES */}
      {categories.length > 0 && (
        <div className="bg-white border rounded-2xl p-4 md:p-6">
          <h3 className="font-bold text-base md:text-lg mb-4">Set Margin Multiplier</h3>
          
          <div className="mb-6 p-4 bg-blue-50 rounded-lg border">
            <label className="block text-xs md:text-sm font-medium mb-2">Margin Multiplier</label>
            <input
              type="number"
              min={0.5}
              max={5}
              step={0.1}
              value={marginMultiplier}
              onChange={(e) => setMarginMultiplier(+e.target.value)}
              className="w-full px-3 md:px-4 py-2 border rounded-lg text-base md:text-lg font-semibold"
            />
            <p className="text-xs text-slate-600 mt-2">
              Enter a multiplier to calculate final prices based on base prices
            </p>
          </div>

          <div className="space-y-4">
            <h4 className="font-semibold text-slate-700 text-sm md:text-base">Calculated Prices:</h4>
            {categories.map(cat => {
              const isSelected = selectedCategories.includes(cat.name.toLowerCase());
              const { sellingPrice } = pricesFor(cat.basePrice);

              return (
                <div
                  key={cat.categoryId}
                  className={`border rounded-xl p-4 md:p-6 transition-all ${
                    isSelected 
                      ? 'bg-white border-blue-200 shadow-md' 
                      : 'bg-slate-50/60 opacity-70 border-slate-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <h5 className="font-bold text-base md:text-xl text-slate-900 truncate">{cat.name}</h5>
                      {!isSelected && (
                        <p className="text-xs text-slate-500 mt-1">Not selected in categories</p>
                      )}
                      <p className="text-xs md:text-sm text-slate-600 mt-2">
                        <span className="font-medium">Base Price: </span>
                        {formatRupees(cat.basePrice)}
                      </p>
                    </div>
                    <div className="text-right w-full sm:w-auto">
                      {isSelected ? (
                        <div className="bg-gradient-to-br from-blue-50 to-blue-100 border-2 border-blue-300 rounded-xl p-3 md:p-4 w-full sm:min-w-[200px]">
                          <p className="text-xs font-semibold text-blue-700 mb-1">FINAL SELLING PRICE</p>
                          <p className="text-2xl md:text-3xl font-bold text-blue-700">
                            {formatRupees(Math.round(sellingPrice))}
                          </p>
                          <p className="text-[11px] text-blue-700/70 mt-1">per unit</p>
                        </div>
                      ) : (
                        <div className="bg-slate-100 border border-slate-300 rounded-xl p-3 md:p-4 w-full sm:min-w-[200px]">
                          <p className="text-xs font-semibold text-slate-500 mb-1">FINAL SELLING PRICE</p>
                          <p className="text-xl md:text-2xl font-bold text-slate-400">—</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <RDInvestmentSlider value={rdInvestment} onChange={setRdInvestment} />

      <FeatureCatalog
        features={features}
        selected={selectedFeatures}
        round={round}
        onToggle={(key: string) =>
          setSelectedFeatures(prev =>
            prev.includes(key)
              ? prev.filter(k => k !== key)
              : [...prev, key]
          )
        }
      />

      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl transition-all text-sm md:text-base"
      >
        {saving ? "Saving..." : "Save Pricing Strategy"}
      </button>
    </div>
  );
}