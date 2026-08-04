/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import axios from 'axios';
import { Lock, Plus, Trash2, X } from 'lucide-react';
import ImpactPie from '../charts/ImpactPies';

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
  isCustom?: boolean;
  createdByUserId?: string;
};

const EMPTY_TIERS: PricingTiers = { premium: 0, standard: 0, basic: 0, discount: 0 };

const LOCAL_COMPETITION_OPTIONS = [
  { value: 'less', label: 'Less' },
  { value: 'med', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'veryHigh', label: 'Very High' },
];

export default function ProductCategoriesSection({
  round,
  onComplete,
  onCategorySelectionChange,
  showMinimal = false,
}: ProductCategoriesSectionProps) {
  const userId = localStorage.getItem('userId') || '';
  const [categories, setCategories] = useState<Category[]>([]);
  const [selections, setSelections] = useState<Record<string, boolean>>({});
  const [capacities, setCapacities] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectionStorageKey = 'step2_selections';
  const capacityStorageKey = 'step2_capacities';

  const [showAddForm, setShowAddForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newCategory, setNewCategory] = useState({
    name: '',
    baseCost: '',
    baseMonthlyDemand: '',
    pricingTiers: { ...EMPTY_TIERS },
    segmentDemand: { ...EMPTY_TIERS },
    localCompetitionIntensity: 'med',
  });

  const fetchAll = async () => {
    try {
      const catRes = await axios.get(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-two/categories`,
        { params: userId ? { userId } : undefined }
      );

      const fetchedCategories = catRes.data || [];
      setCategories(fetchedCategories);

      const savedSelectionsRaw = localStorage.getItem(selectionStorageKey);
      const savedSelections = savedSelectionsRaw
        ? (JSON.parse(savedSelectionsRaw) as Record<string, boolean>)
        : null;

      const initialSelections = (fetchedCategories as Category[]).reduce(
        (acc, cat) => ({
          ...acc,
          [cat._id]: savedSelections?.[cat._id] ?? true,
        }),
        {} as Record<string, boolean>
      );
      setSelections(initialSelections);

      const savedCapacitiesRaw = localStorage.getItem(capacityStorageKey);
      const savedCapacities = savedCapacitiesRaw
        ? (JSON.parse(savedCapacitiesRaw) as Record<string, number>)
        : {};
      setCapacities(savedCapacities);
    } catch {
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!categories.length) return;

    localStorage.setItem(selectionStorageKey, JSON.stringify(selections));

    const selectedNames = categories
      .filter((cat) => selections[cat._id])
      .map((cat) => cat.name.toLowerCase());

    onCategorySelectionChange?.(selectedNames);
  }, [categories, selections, onCategorySelectionChange, selectionStorageKey]);

  useEffect(() => {
    localStorage.setItem(capacityStorageKey, JSON.stringify(capacities));
  }, [capacities, capacityStorageKey]);

  const toggleCategory = (categoryId: string) => {
    setSelections((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }));
  };

  const setCapacity = (categoryId: string, value: number) => {
    setCapacities((prev) => ({
      ...prev,
      [categoryId]: value,
    }));
  };

  const handleCreateCategory = async () => {
    if (!userId) {
      setError('You must be logged in to add a category');
      return;
    }
    if (!newCategory.name.trim() || !newCategory.baseCost || !newCategory.baseMonthlyDemand) {
      setError('Name, base cost, and base monthly demand are required');
      return;
    }

    try {
      setCreating(true);
      setError(null);

      const res = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-two/categories/custom`,
        {
          userId,
          name: newCategory.name.trim(),
          baseCost: Number(newCategory.baseCost),
          baseMonthlyDemand: Number(newCategory.baseMonthlyDemand),
          pricingTiers: newCategory.pricingTiers,
          segmentDemand: newCategory.segmentDemand,
          localCompetitionIntensity: newCategory.localCompetitionIntensity,
        }
      );

      const created: Category = res.data;
      setCategories((prev) => [...prev, created]);
      setSelections((prev) => ({ ...prev, [created._id]: true }));
      setNewCategory({
        name: '',
        baseCost: '',
        baseMonthlyDemand: '',
        pricingTiers: { ...EMPTY_TIERS },
        segmentDemand: { ...EMPTY_TIERS },
        localCompetitionIntensity: 'med',
      });
      setShowAddForm(false);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to create category');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteCategory = async (category: Category) => {
    if (!userId) return;
    if (!window.confirm(`Remove "${category.name}"? This cannot be undone.`)) return;

    try {
      await axios.delete(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-two/categories/custom/${category._id}`,
        { params: { userId } }
      );
      setCategories((prev) => prev.filter((c) => c._id !== category._id));
      setSelections((prev) => {
        const next = { ...prev };
        delete next[category._id];
        return next;
      });
      setCapacities((prev) => {
        const next = { ...prev };
        delete next[category._id];
        return next;
      });
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to remove category');
    }
  };

  const handleSubmit = async () => {
    const selectedCategories = Object.entries(selections)
      .filter(([, enabled]) => enabled)
      .map(([id]) => ({
        categoryId: id,
        enabled: true,
        warehouseCapacity: capacities[id] ?? null,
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
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold">Product Categories</h2>
          <p className="text-slate-600">
            Choose categories to include and review pricing tiers.
          </p>
        </div>
        <button
          onClick={() => setShowAddForm((v) => !v)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl whitespace-nowrap"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {showAddForm ? 'Cancel' : 'Add My Own Category'}
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg">
          {error}
        </div>
      )}

      {showAddForm && (
        <div className="mb-8 bg-white border-2 border-blue-200 rounded-2xl p-5 space-y-4">
          <h3 className="font-semibold text-slate-900">New Category</h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="text-sm">
              <span className="block text-slate-600 mb-1">Category Name</span>
              <input
                type="text"
                value={newCategory.name}
                onChange={(e) => setNewCategory((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 border rounded-lg"
                placeholder="e.g. Electronics"
              />
            </label>
            <label className="text-sm">
              <span className="block text-slate-600 mb-1">Base Cost (₹/unit)</span>
              <input
                type="number"
                value={newCategory.baseCost}
                onChange={(e) => setNewCategory((p) => ({ ...p, baseCost: e.target.value }))}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </label>
            <label className="text-sm">
              <span className="block text-slate-600 mb-1">Base Monthly Demand (units)</span>
              <input
                type="number"
                value={newCategory.baseMonthlyDemand}
                onChange={(e) => setNewCategory((p) => ({ ...p, baseMonthlyDemand: e.target.value }))}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </label>
          </div>

          <div>
            <span className="block text-sm text-slate-600 mb-2">Pricing Tiers (reference selling price per segment)</span>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(Object.keys(EMPTY_TIERS) as (keyof PricingTiers)[]).map((tier) => (
                <label key={tier} className="text-xs">
                  <span className="block text-slate-500 mb-1 capitalize">{tier}</span>
                  <input
                    type="number"
                    value={newCategory.pricingTiers[tier]}
                    onChange={(e) =>
                      setNewCategory((p) => ({
                        ...p,
                        pricingTiers: { ...p.pricingTiers, [tier]: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-2 py-1.5 border rounded-lg"
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-sm text-slate-600 mb-2">Segment Demand Split (%)</span>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(Object.keys(EMPTY_TIERS) as (keyof PricingTiers)[]).map((tier) => (
                <label key={tier} className="text-xs">
                  <span className="block text-slate-500 mb-1 capitalize">{tier}</span>
                  <input
                    type="number"
                    value={newCategory.segmentDemand[tier]}
                    onChange={(e) =>
                      setNewCategory((p) => ({
                        ...p,
                        segmentDemand: { ...p.segmentDemand, [tier]: Number(e.target.value) },
                      }))
                    }
                    className="w-full px-2 py-1.5 border rounded-lg"
                  />
                </label>
              ))}
            </div>
          </div>

          <label className="block text-sm max-w-xs">
            <span className="block text-slate-600 mb-1">Local Competition Intensity</span>
            <select
              value={newCategory.localCompetitionIntensity}
              onChange={(e) => setNewCategory((p) => ({ ...p, localCompetitionIntensity: e.target.value }))}
              className="w-full px-3 py-2 border rounded-lg bg-white"
            >
              {LOCAL_COMPETITION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>

          <button
            onClick={handleCreateCategory}
            disabled={creating}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold rounded-xl"
          >
            {creating ? 'Creating...' : 'Create Category'}
          </button>
        </div>
      )}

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
                {category.isCustom && (
                  <span className="text-[10px] uppercase font-bold tracking-wide text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                    My Category
                  </span>
                )}
              </label>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-1 rounded-full whitespace-nowrap">
                  Total Demand: {category.baseMonthlyDemand}
                </span>
                {category.isCustom && category.createdByUserId === userId && (
                  <button
                    onClick={() => handleDeleteCategory(category)}
                    title="Remove category"
                    className="text-slate-400 hover:text-red-600 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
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
              <label className="block text-sm font-semibold text-slate-700 mb-2">
                Monthly Warehouse Capacity (units)
              </label>
              <input
                type="number"
                min={0}
                value={capacities[category._id] ?? ''}
                onChange={(e) => setCapacity(category._id, Number(e.target.value))}
                placeholder={`e.g. ${category.baseMonthlyDemand}`}
                className="w-full px-3 py-2 border border-emerald-200 rounded-lg focus:border-emerald-500 focus:outline-none"
              />
              <span className="text-xs text-slate-500 mt-1 block">
                Cost: ₹{category.baseCost?.toLocaleString() || 'N/A'} per unit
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
          More categories unlock in future rounds — or add your own anytime above.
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
