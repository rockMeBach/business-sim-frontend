/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import axios from 'axios';
import { readDraft, writeDraft } from '../../utils/decisionStorage';
import { fetchSavedDecisions } from '../../api/decisions';

interface BusinessModelSectionProps {
  round: number;
  onComplete: (data: any) => void;
}

type MarketPosition = { _id: string; name: string; description?: string; focus?: string };

const STORAGE_KEY = 'step1_positioning';

export default function BusinessModelSection({ round, onComplete }: BusinessModelSectionProps) {
  // Was usePersistentState('step1_positioning'), a browser-global key with no
  // player or round in it — so the next player to log in inherited these picks.
  const [positioning, setPositioning] = useState<string[]>([]);
  const [marketPositions, setMarketPositions] = useState<MarketPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const fetchOptions = async () => {
      try {
        setLoading(true);
        setError(null);
        const { data } = await axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/step-one/options`);
        if (cancelled) return;
        setMarketPositions(data?.marketPositions ?? []);

        const saved = await fetchSavedDecisions(round);
        if (cancelled) return;
        const savedIds: string[] | undefined = saved?.stepOne?.marketPositionIds?.map(String);
        setPositioning(savedIds?.length ? savedIds : readDraft<string[]>(STORAGE_KEY, round) ?? []);
      } catch (err) {
        console.error(err);
        if (!cancelled) setError('Failed to load options. Please retry.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchOptions();
    return () => { cancelled = true; };
  }, [round]);

  const handlePositioningChange = (posId: string) => {
    const newPositioning = positioning.includes(posId)
      ? positioning.filter((id: string) => id !== posId)
      : [...positioning, posId];
    setPositioning(newPositioning);
    writeDraft(STORAGE_KEY, round, newPositioning);
  };

  const handleSubmit = async () => {
    if (positioning.length === 0) {
      setError('Please select at least one Market Position');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const token = localStorage.getItem('jwt');
      const userId = localStorage.getItem('userId');
      const simulationId = localStorage.getItem('simulationId');

      await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/step-one/save`,
        {
          userId,
          simulationId,
          roundNumber: round,
          marketPositionIds: positioning,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      onComplete({
        marketPositioning: positioning,
      });
    } catch (err: any) {
      console.error('Error response:', err.response?.data);
      setError(err.response?.data?.message || 'Failed to save. Please retry.');
      setLoading(false);
    }
  };

  if (loading && marketPositions.length === 0) return <div>Loading options...</div>;

  return (
    <div>
      <h2 className="text-2xl font-bold text-slate-900 mb-6">Market Positioning</h2>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg">
          {error}
        </div>
      )}

      <div className="space-y-6">
        <div>
          <label className="block text-sm font-semibold text-slate-900 mb-3">
            Market Positioning (Select one or more)
          </label>
          <div className="grid gap-3">
            {marketPositions.map((pos) => (
              <label
                key={pos._id}
                className={`flex items-start gap-3 p-4 border-2 rounded-xl cursor-pointer transition-all ${
                  positioning.includes(pos._id)
                    ? 'border-blue-600 bg-blue-50'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="checkbox"
                  name="positioning"
                  value={pos._id}
                  checked={positioning.includes(pos._id)}
                  onChange={() => handlePositioningChange(pos._id)}
                  className="mt-1"
                />
                <div>
                  <div className="font-semibold text-slate-900">{pos.name}</div>
                  <div className="text-sm text-slate-600">{pos.description}</div>
                  {pos.focus && (
                    <div className="text-xs text-slate-500 mt-1">Focus: {pos.focus}</div>
                  )}
                </div>
              </label>
            ))}
          </div>
        </div>
      </div>

      <button
        onClick={handleSubmit}
        disabled={positioning.length === 0 || loading}
        className="mt-6 w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold px-6 py-3 rounded-xl transition-all"
      >
        {loading ? 'Saving...' : 'Save Market Positioning'}
      </button>
    </div>
  );
}