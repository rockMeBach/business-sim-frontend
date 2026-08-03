import { TrendingUp, AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import type { Player } from '../../types/game';

interface AnalysisTabProps {
  player: Player;
  round: number;
  allPlayers: Player[];
}

type SegmentKey = 'premium' | 'standard' | 'basic' | 'discount';
const SEGMENT_KEYS: SegmentKey[] = ['premium', 'standard', 'basic', 'discount'];

const formatCurrency = (amount: number) => {
  const crores = amount / 10000000;
  if (Math.abs(crores) >= 1) return `₹${crores.toFixed(2)} Cr`;
  return `₹${(amount / 100000).toFixed(2)} L`;
};

export default function AnalysisTab({ player, round, allPlayers }: AnalysisTabProps) {
  const avgScore = allPlayers.reduce((sum, p) => sum + p.score, 0) / allPlayers.length;
  const ranking = [...allPlayers].sort((a, b) => b.score - a.score).findIndex(p => p.id === player.id) + 1;
  const maxScore = Math.max(...allPlayers.map(p => p.score), 1);

  const breakdown = player.lastRoundBreakdown?.roundNumber === round ? player.lastRoundBreakdown : undefined;

  if (!breakdown) {
    return (
      <div className="space-y-6">
        <div>
          <h3 className="text-xl font-bold text-slate-900 mb-4">Round {round} Performance Analysis</h3>
          <p className="text-slate-600">Strategic insights based on your decisions</p>
        </div>
        <div className="flex flex-col items-center justify-center text-center gap-3 py-16 bg-slate-50 rounded-xl border-2 border-dashed border-slate-200">
          <Clock className="w-10 h-10 text-slate-400" />
          <p className="font-semibold text-slate-700">Results not available yet</p>
          <p className="text-sm text-slate-500 max-w-md">
            Round {round} is scored once every player in your group has submitted their decisions. Check back after the group finishes.
          </p>
        </div>
      </div>
    );
  }

  const { totalRevenue, totalGrossProfit, totalOperatingProfit, turnoverBonus, costBreakdown, perCategory } = breakdown;

  const grossMarginPct = totalRevenue > 0 ? (totalGrossProfit / totalRevenue) * 100 : 0;

  const costEntries = [
    { label: 'Rider Cost', value: costBreakdown.riderCost },
    { label: 'Fleet Cost', value: costBreakdown.fleetCost },
    { label: 'Technology Cost', value: costBreakdown.techCost },
    { label: 'Marketing Cost', value: costBreakdown.marketingCost },
    { label: 'HR Cost', value: costBreakdown.hrCost },
  ];
  const totalCosts = costEntries.reduce((sum, c) => sum + c.value, 0);
  const largestCost = costEntries.reduce((a, b) => (b.value > a.value ? b : a), costEntries[0]);

  const bestCategory = perCategory.length
    ? perCategory.reduce((best, cat) => {
        const catScore = SEGMENT_KEYS.reduce((sum, seg) => sum + cat.segments[seg].localScore, 0);
        const bestScore = SEGMENT_KEYS.reduce((sum, seg) => sum + best.segments[seg].localScore, 0);
        return catScore > bestScore ? cat : best;
      }, perCategory[0])
    : null;

  const insights = [
    {
      type: totalOperatingProfit >= 0 ? 'positive' : 'warning',
      title: 'Profitability',
      desc: totalOperatingProfit >= 0
        ? `You generated ${formatCurrency(totalOperatingProfit)} in operating profit at a ${grossMarginPct.toFixed(1)}% gross margin.`
        : `You posted an operating loss of ${formatCurrency(Math.abs(totalOperatingProfit))} this round — costs outpaced gross profit.`,
    },
    {
      type: 'neutral',
      title: 'Cost Structure',
      desc: totalCosts > 0
        ? `${largestCost.label} is your biggest expense at ${formatCurrency(largestCost.value)} (${((largestCost.value / totalCosts) * 100).toFixed(0)}% of total costs).`
        : 'No operating costs recorded for this round.',
    },
    ...(bestCategory
      ? [{
          type: 'positive' as const,
          title: 'Top Category',
          desc: `${bestCategory.categoryName} is your strongest category, qualifying in ${
            SEGMENT_KEYS.filter((seg) => bestCategory.segments[seg].qualifies).length
          } of 4 segments.`,
        }]
      : []),
    ...(turnoverBonus > 0
      ? [{
          type: 'positive' as const,
          title: 'Supplier Turnover Bonus',
          desc: `You earned an extra ${formatCurrency(turnoverBonus)} for crossing your supplier's turnover threshold.`,
        }]
      : []),
    {
      type: player.score > avgScore ? 'positive' : 'warning',
      title: 'Competitive Position',
      desc: `You're ranked #${ranking} out of ${allPlayers.length} players. ${
        player.score > avgScore
          ? 'Above average performance!'
          : 'Room for strategic improvement'
      }`,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-xl font-bold text-slate-900 mb-4">Round {round} Performance Analysis</h3>
        <p className="text-slate-600">Strategic insights based on your decisions</p>
      </div>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-xl p-6 border border-blue-200">
          <div className="text-3xl font-bold text-blue-700 mb-1">{perCategory.length}</div>
          <div className="text-sm text-blue-600 font-medium">Categories Scored</div>
          <div className="text-xs text-slate-600 mt-1">Active in your platform</div>
        </div>

        <div className={`bg-gradient-to-br rounded-xl p-6 border ${
          totalOperatingProfit >= 0
            ? 'from-green-50 to-green-100 border-green-200'
            : 'from-red-50 to-red-100 border-red-200'
        }`}>
          <div className={`text-3xl font-bold mb-1 ${totalOperatingProfit >= 0 ? 'text-green-700' : 'text-red-700'}`}>
            {formatCurrency(totalOperatingProfit)}
          </div>
          <div className={`text-sm font-medium ${totalOperatingProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>Operating Profit</div>
          <div className="text-xs text-slate-600 mt-1">This round</div>
        </div>

        <div className="bg-gradient-to-br from-amber-50 to-amber-100 rounded-xl p-6 border border-amber-200">
          <div className="text-3xl font-bold text-amber-700 mb-1">#{ranking}</div>
          <div className="text-sm text-amber-600 font-medium">Current Rank</div>
          <div className="text-xs text-slate-600 mt-1">Out of {allPlayers.length} players</div>
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="font-semibold text-slate-900">Strategic Insights</h4>
        {insights.map((insight, index) => (
          <div
            key={index}
            className={`flex gap-4 p-4 rounded-xl border-2 ${
              insight.type === 'positive'
                ? 'bg-green-50 border-green-200'
                : insight.type === 'warning'
                ? 'bg-amber-50 border-amber-200'
                : 'bg-blue-50 border-blue-200'
            }`}
          >
            <div className="flex-shrink-0 mt-1">
              {insight.type === 'positive' ? (
                <CheckCircle2 className="w-5 h-5 text-green-600" />
              ) : insight.type === 'warning' ? (
                <AlertCircle className="w-5 h-5 text-amber-600" />
              ) : (
                <TrendingUp className="w-5 h-5 text-blue-600" />
              )}
            </div>
            <div>
              <div className="font-semibold text-slate-900 mb-1">{insight.title}</div>
              <div className="text-sm text-slate-600">{insight.desc}</div>
            </div>
          </div>
        ))}
      </div>

      {perCategory.length > 0 && (
        <div className="space-y-3">
          <h4 className="font-semibold text-slate-900">Category Performance</h4>
          <div className="space-y-2">
            {perCategory.map((cat) => {
              const catRevenue = SEGMENT_KEYS.reduce((sum, seg) => sum + cat.segments[seg].expectedRevenue, 0);
              const catProfit = SEGMENT_KEYS.reduce((sum, seg) => sum + cat.segments[seg].grossProfit, 0);
              const qualifyingSegments = SEGMENT_KEYS.filter((seg) => cat.segments[seg].qualifies);

              return (
                <div key={cat.categoryId} className="flex items-center justify-between p-4 bg-white rounded-lg border border-slate-200">
                  <div>
                    <div className="font-medium text-slate-900">{cat.categoryName}</div>
                    <div className="text-xs text-slate-500 mt-1">
                      {qualifyingSegments.length > 0
                        ? `Qualifies in ${qualifyingSegments.join(', ')}`
                        : 'No qualifying segments'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-slate-900">{formatCurrency(catRevenue)}</div>
                    <div className={`text-xs ${catProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(catProfit)} profit
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="bg-slate-50 rounded-xl p-6">
        <h4 className="font-semibold text-slate-900 mb-4">Cost Breakdown</h4>
        <div className="space-y-3">
          {costEntries.map((cost) => (
            <div key={cost.label}>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-slate-600">{cost.label}</span>
                <span className="font-bold text-slate-900">{formatCurrency(cost.value)}</span>
              </div>
              <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-600 rounded-full"
                  style={{ width: `${totalCosts > 0 ? (cost.value / totalCosts) * 100 : 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-slate-50 rounded-xl p-6">
        <h4 className="font-semibold text-slate-900 mb-4">Score Comparison</h4>
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-slate-600">Your Score</span>
              <span className="font-bold text-slate-900">{player.score} pts</span>
            </div>
            <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full"
                style={{ width: `${Math.min((player.score / maxScore) * 100, 100)}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between text-sm mb-2">
              <span className="text-slate-600">Average Score</span>
              <span className="font-bold text-slate-900">{Math.round(avgScore)} pts</span>
            </div>
            <div className="h-3 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-slate-400 rounded-full"
                style={{ width: `${Math.min((avgScore / maxScore) * 100, 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
