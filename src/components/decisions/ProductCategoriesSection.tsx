/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import axios from 'axios';
import { Lock } from 'lucide-react';
import ImpactPie from '../charts/ImpactPies';
import { formatNumber, formatRupees } from '../../utils/format';
import { readDraft, writeDraft } from '../../utils/decisionStorage';
import { fetchSavedDecisions } from '../../api/decisions';

interface ProductCategoriesSectionProps {
  round: number;
  onComplete: (data: any) => void;
  onCategorySelectionChange?: (selectedCategoryNames: string[]) => void;
  showMinimal?: boolean;
}

type PricingTiers = {
  premium: number;
  standard: number;
  basic: number;
  discount: number;
};

type Category = {
  _id: string;
  name: string;
  pricingTiers: PricingTiers;
  baseMonthlyDemand: number;
  baseCost?: number;
  /** Buying price at the cheapest quality level, derived server-side. */
  basePrice?: number;
  isCustom?: boolean;
  createdByUserId?: string;
};

export default function ProductCategoriesSection({
  round,
  onComplete,
  onCategorySelectionChange,
  showMinimal = false,
}: ProductCategoriesSectionProps) {
  const userId = localStorage.getItem('userId') || '';
  const [categories, setCategories] = useState<Category[]>([]);
  const [selections, setSelections] = useState<Record<string, boolean>>({});
  // One warehouse serves every category, so this is a single figure rather
  // than the per-category map it used to be.
  const [warehouseCapacity, setWarehouseCapacity] = useState<number | ''>('');
  // Riders hired in Step 4 and the per-rider throughput constants, so the
  // capacity entered here can be checked against the fleet that has to move it.
  const [riders, setRiders] = useState(0);
  const [riderThroughput, setRiderThroughput] = useState({ hoursPerWeek: 40, itemsPerHour: 10 });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectionStorageKey = 'step2_selections';
  const capacityStorageKey = 'step2_warehouse_capacity';

  const fetchAll = async () => {
    try {
      const catRes = await axios.get(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-two/categories`,
        { params: userId ? { userId } : undefined }
      );

      const fetchedCategories = catRes.data || [];
      setCategories(fetchedCategories);

      // Server first: what this player actually saved for this round. A local
      // draft only fills in for edits that were never submitted.
      const savedDecisions = await fetchSavedDecisions(round);
      const savedCategories: any[] | null = savedDecisions?.productCategory?.categories ?? null;
      const draftSelections = readDraft<Record<string, boolean>>(selectionStorageKey, round);

      const savedSelections: Record<string, boolean> | null = savedCategories
        ? savedCategories.reduce(
            (acc, c) => ({ ...acc, [String(c.categoryId)]: c.enabled !== false }),
            {} as Record<string, boolean>
          )
        : draftSelections;

      const initialSelections = (fetchedCategories as Category[]).reduce(
        (acc, cat) => ({
          ...acc,
          // Categories absent from a saved set were deliberately deselected,
          // so they stay off; with no saved set at all we default to on.
          [cat._id]: savedSelections
            ? savedSelections[cat._id] ?? false
            : true,
        }),
        {} as Record<string, boolean>
      );
      setSelections(initialSelections);

      setRiders(savedDecisions?.stepFour?.deliveryFleet?.ridersPerCity ?? 0);

      // 40 hrs/week and 10 items/hour are config, not literals in the UI, so
      // the rule can be tuned without a rebuild.
      try {
        const cfg = await axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/delivery-config`);
        if (cfg.data?.riderThroughput) setRiderThroughput(cfg.data.riderThroughput);
      } catch {
        // Fall back to the defaults already in state.
      }

      const savedCapacity = savedDecisions?.productCategory?.warehouseCapacity;
      const draftCapacity = readDraft<number | ''>(capacityStorageKey, round);
      setWarehouseCapacity(
        typeof savedCapacity === 'number'
          ? savedCapacity
          : typeof draftCapacity === 'number'
          ? draftCapacity
          : ''
      );
    } catch {
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // Re-hydrate when the round advances — each round has its own answers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round]);

  useEffect(() => {
    if (!categories.length) return;

    writeDraft(selectionStorageKey, round, selections);

    const selectedNames = categories
      .filter((cat) => selections[cat._id])
      .map((cat) => cat.name.toLowerCase());

    onCategorySelectionChange?.(selectedNames);
  }, [categories, selections, onCategorySelectionChange, selectionStorageKey, round]);

  useEffect(() => {
    writeDraft(capacityStorageKey, round, warehouseCapacity);
  }, [warehouseCapacity, capacityStorageKey, round]);

  // Can the fleet actually move what the warehouse can hold? One rider works
  // hoursPerWeek and delivers itemsPerHour, so the fleet's weekly ceiling is
  // riders x hours x items. Warehouse capacity above that is unusable — the
  // units would be stocked and never delivered.
  const riderWeeklyCapacity = riders * riderThroughput.hoursPerWeek * riderThroughput.itemsPerHour;
  const capacityValue = typeof warehouseCapacity === 'number' ? warehouseCapacity : 0;
  const ridersNeeded = Math.ceil(
    capacityValue / (riderThroughput.hoursPerWeek * riderThroughput.itemsPerHour)
  );
  const shortOfRiders = capacityValue > 0 && capacityValue > riderWeeklyCapacity;

  const toggleCategory = (categoryId: string) => {
    setSelections((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }));
  };

  // Adding and removing categories is an admin-only operation — players
  // choose from the seeded catalogue rather than defining their own.

  const handleSubmit = async () => {
    const selectedCategories = Object.entries(selections)
      .filter(([, enabled]) => enabled)
      .map(([id]) => ({
        categoryId: id,
        enabled: true,
      }));

    if (selectedCategories.length === 0) {
      setError('Select at least one category');
      return;
    }

    try {
      setSaving(true);
      setError(null);

      await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-two/save`,
        {
          userId: localStorage.getItem('userId'),
          simulationId: localStorage.getItem('simulationId'),
          roundNumber: round,
          categories: selectedCategories,
          warehouseCapacity: warehouseCapacity === '' ? null : warehouseCapacity,
        }
      );

      onComplete({ categories: selections });
    } catch {
      setError('Failed to save');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div>Loading...</div>;

  if (showMinimal) {
    return (
      <div>
        <h2 className="text-2xl font-bold mb-2">Product Categories</h2>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold">Product Categories</h2>
        <p className="text-slate-600">
          Choose categories to include and review pricing tiers.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg">
          {error}
        </div>
      )}

      {/* One warehouse serves every category, so capacity is set once here
          rather than per category card. */}
      <div className="mb-6 bg-white border border-emerald-200 rounded-2xl p-5">
        <label className="block text-sm font-semibold text-slate-700 mb-2">
          Weekly Warehouse Capacity (units)
        </label>
        <input
          type="number"
          min={0}
          value={warehouseCapacity}
          onChange={(e) =>
            setWarehouseCapacity(e.target.value === '' ? '' : Number(e.target.value))
          }
          placeholder="e.g. 2500"
          className="w-full max-w-xs px-3 py-2 border border-emerald-200 rounded-lg focus:border-emerald-500 focus:outline-none"
        />
        <span className="text-xs text-slate-500 mt-2 block">
          Shared across all categories — total units you can move each week.
          Demand beyond this is wasted.
        </span>

        {/* Stocking more than the fleet can deliver is the single easiest way
            to throw away demand, so the shortfall is stated up front rather
            than only showing up in the results. */}
        {capacityValue > 0 && (
          <div
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              shortOfRiders
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <p className="font-semibold">
              {shortOfRiders ? 'Not enough riders to deliver this capacity' : 'Fleet can deliver this capacity'}
            </p>
            <p className="mt-0.5">
              {riders} rider{riders === 1 ? '' : 's'} x {riderThroughput.hoursPerWeek} hrs x{' '}
              {riderThroughput.itemsPerHour} items/hr ={' '}
              <strong>{riderWeeklyCapacity.toLocaleString('en-IN')}</strong> units/week
              {shortOfRiders && (
                <>
                  {' '}— you need <strong>{ridersNeeded}</strong> rider{ridersNeeded === 1 ? '' : 's'} for{' '}
                  {capacityValue.toLocaleString('en-IN')} units. Hire more in Delivery, or lower the capacity.
                </>
              )}
            </p>
          </div>
        )}
      </div>


      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {categories.map((category) => (
          <div
            key={category._id}
            className={`bg-white border rounded-2xl p-5 shadow-sm transition-all ${
              selections[category._id]
                ? 'border-blue-600 ring-1 ring-blue-200'
                : 'border-slate-200'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={!!selections[category._id]}
                  onChange={() => toggleCategory(category._id)}
                  className="w-4 h-4"
                />
                <span className="font-semibold text-slate-800 text-lg">
                  {category.name}
                </span>
              </label>
              <div className="flex items-center gap-2 flex-wrap justify-end">
                <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-1 rounded-full whitespace-nowrap">
                  Total Demand: {formatNumber(category.baseMonthlyDemand)}
                </span>
                <span
                  title="Buying price at the cheapest quality level"
                  className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-full whitespace-nowrap"
                >
                  Base Price: {formatRupees(category.basePrice)}
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-2 text-xs">
              <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
                <div className="text-blue-700 font-semibold">Premium</div>
                <div className="text-blue-900 font-bold text-sm">{category.pricingTiers.premium}</div>
              </div>
              <div className="bg-gradient-to-br from-cyan-50 to-cyan-100 rounded-lg p-3 border border-cyan-200">
                <div className="text-cyan-700 font-semibold">Standard</div>
                <div className="text-cyan-900 font-bold text-sm">{category.pricingTiers.standard}</div>
              </div>
              <div className="bg-gradient-to-br from-sky-50 to-sky-100 rounded-lg p-3 border border-sky-200">
                <div className="text-sky-700 font-semibold">Basic</div>
                <div className="text-sky-900 font-bold text-sm">{category.pricingTiers.basic}</div>
              </div>
              <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-lg p-3 border border-slate-200">
                <div className="text-slate-700 font-semibold">Discount</div>
                <div className="text-slate-900 font-bold text-sm">{category.pricingTiers.discount}</div>
              </div>
            </div>

            <div className="mt-4">
              <span className="text-xs text-slate-500 block">
                Cost: {formatRupees(category.baseCost)} per unit
              </span>
            </div>

            <div className="mt-4">
              <ImpactPie
                title={`${category.name} Pricing Tiers`}
                data={[
                  { name: 'Premium', value: category.pricingTiers.premium },
                  { name: 'Standard', value: category.pricingTiers.standard },
                  { name: 'Basic', value: category.pricingTiers.basic },
                  { name: 'Discount', value: category.pricingTiers.discount },
                ]}
              />
            </div>
          </div>
        ))}
      </div>

      {round < 8 && (
        <div className="bg-slate-50 border rounded-xl p-4 mb-6">
          <Lock className="inline w-4 h-4 mr-2" />
          More categories unlock in future rounds.
        </div>
      )}

      <button
        onClick={handleSubmit}
        disabled={saving}
        className="w-full bg-blue-600 text-white py-3 rounded-xl font-semibold hover:bg-blue-700 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save Product Selection'}
      </button>
    </div>
  );
}
