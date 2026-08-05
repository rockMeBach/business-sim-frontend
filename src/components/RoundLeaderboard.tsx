import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Trophy, Medal, Crown, ChevronRight, RefreshCw, Clock } from 'lucide-react';
import { formatNumber } from '../utils/format';

interface LeaderboardPlayer {
  userId: string;
  username: string;
  roundScore: number | null;
  hasSubmitted: boolean;
  cumulativeScore: number;
  cumulativeRank: number;
}

interface RoundLeaderboardProps {
  simulationId: string;
  groupId: string;
  roundNumber: number;
  maxRounds: number;
  onNextRound: () => void;
  onStartNewGame: () => void;
}

export default function RoundLeaderboard({
  simulationId,
  groupId,
  roundNumber,
  maxRounds,
  onNextRound,
  onStartNewGame,
}: RoundLeaderboardProps) {
  const [players, setPlayers] = useState<LeaderboardPlayer[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isGameOver = roundNumber === maxRounds;

  const fetchLeaderboard = useCallback(async () => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL;

    try {
      setLoading(true);
      setError(null);

      const { data } = await axios.get(`${backendUrl}/api/scoring/leaderboard`, {
        params: { simulationId, groupId, roundNumber },
      });
      let rows: LeaderboardPlayer[] = data.players;

      // Group-relative stats (avg quality level, min/max corporate spend,
      // etc.) only make sense once everyone's decisions are in, so scores
      // for this round are computed here — the one place we know the whole
      // group has actually finished — rather than by each player on submit.
      const allSubmitted = rows.length > 0 && rows.every((p) => p.hasSubmitted);
      const alreadyCalculated = rows.some((p) => p.roundScore !== null);

      if (allSubmitted && !alreadyCalculated) {
        setCalculating(true);
        await axios.post(`${backendUrl}/api/scoring/calculate-round`, {
          simulationId, groupId, roundNumber,
        });
        const refetched = await axios.get(`${backendUrl}/api/scoring/leaderboard`, {
          params: { simulationId, groupId, roundNumber },
        });
        rows = refetched.data.players;
        setCalculating(false);
      }

      const sorted = [...rows].sort((a, b) => a.cumulativeRank - b.cumulativeRank);
      setPlayers(sorted);
    } catch {
      setError('Failed to load leaderboard.');
      setCalculating(false);
    } finally {
      setLoading(false);
    }
  }, [simulationId, groupId, roundNumber]);

  useEffect(() => {
    fetchLeaderboard();
  }, [fetchLeaderboard]);

  const pendingCount = players?.filter((p) => !p.hasSubmitted).length ?? 0;
  const topPlayer = players?.[0];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 p-3 md:p-4 py-8 md:py-12">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-6">
          <Trophy className="w-12 h-12 md:w-16 md:h-16 text-amber-500 mx-auto mb-3 md:mb-4" />
          <h1 className="text-2xl md:text-4xl font-bold text-slate-900 mb-2">
            {isGameOver ? 'Final Results!' : `Round ${roundNumber} Complete!`}
          </h1>
          <p className="text-sm md:text-base text-slate-600">
            {isGameOver ? 'Competition has ended. Here are the winners!' : 'Cumulative standings'}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">{error}</div>
        )}

        {calculating && (
          <div className="mb-4 flex items-center gap-2 p-3 md:p-4 bg-blue-50 border border-blue-200 rounded-xl text-blue-800 text-sm md:text-base">
            <RefreshCw className="w-5 h-5 flex-shrink-0 animate-spin" />
            <span>Everyone's finished — calculating final scores for this round…</span>
          </div>
        )}

        {!calculating && pendingCount > 0 && players && (
          <div className="mb-4 flex items-center justify-between gap-3 p-3 md:p-4 bg-amber-50 border border-amber-200 rounded-xl">
            <div className="flex items-center gap-2 text-amber-800 text-sm md:text-base">
              <Clock className="w-5 h-5 flex-shrink-0" />
              <span>Waiting for {pendingCount} of {players.length} players to finish this round</span>
            </div>
            <button
              onClick={fetchLeaderboard}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-800 font-medium rounded-lg text-sm transition-all flex-shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        )}

        {loading && !players ? (
          <div className="text-center text-slate-600 py-12">Loading leaderboard...</div>
        ) : players && players.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-xl p-8 mb-6 text-center text-slate-600">
            No players found for this simulation/group. This usually means the session
            (simulationId/groupId) doesn't match any players on the backend — try logging
            in again from Setup.
          </div>
        ) : (
          players && (
            <div className="bg-white rounded-2xl shadow-xl p-4 md:p-8 mb-6">
              <div className="space-y-3 md:space-y-4">
                {players.map((player) => {
                  const isWinner = player.cumulativeRank === 1;
                  const isSecond = player.cumulativeRank === 2;
                  const isThird = player.cumulativeRank === 3;

                  return (
                    <div
                      key={player.userId}
                      className={`flex items-center gap-3 md:gap-4 p-3 md:p-4 rounded-xl transition-all ${
                        isWinner
                          ? 'bg-gradient-to-r from-amber-50 to-amber-100 border-2 border-amber-300'
                          : isSecond
                          ? 'bg-gradient-to-r from-slate-50 to-slate-100 border-2 border-slate-300'
                          : isThird
                          ? 'bg-gradient-to-r from-orange-50 to-orange-100 border-2 border-orange-300'
                          : 'bg-slate-50 border border-slate-200'
                      } ${!player.hasSubmitted ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-center justify-center w-10 h-10 md:w-12 md:h-12 rounded-full bg-white shadow-sm flex-shrink-0">
                        {isWinner ? (
                          <Crown className="w-5 h-5 md:w-7 md:h-7 text-amber-500" />
                        ) : isSecond ? (
                          <Medal className="w-5 h-5 md:w-7 md:h-7 text-slate-500" />
                        ) : isThird ? (
                          <Medal className="w-5 h-5 md:w-7 md:h-7 text-orange-600" />
                        ) : (
                          <span className="text-sm md:text-lg font-bold text-slate-600">{player.cumulativeRank}</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-slate-900 text-sm md:text-lg truncate">{player.username}</h3>
                        <p className="text-xs md:text-sm text-slate-600">
                          {player.hasSubmitted
                            ? `This round: ${formatNumber(player.roundScore ?? 0)} pts`
                            : 'Still playing this round'}
                        </p>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <div className="text-lg md:text-2xl font-bold text-slate-900">
                          {formatNumber(player.cumulativeScore)}
                        </div>
                        <div className="text-xs md:text-sm text-slate-600">total points</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}

        {isGameOver ? (
          <div className="text-center">
            {topPlayer && (
              <div className="bg-white rounded-xl p-4 md:p-6 mb-4 md:mb-6">
                <h2 className="text-lg md:text-2xl font-bold text-slate-900 mb-2">
                  Congratulations {topPlayer.username}!
                </h2>
                <p className="text-xs md:text-base text-slate-600">
                  Won the Quick Commerce Simulation with {formatNumber(topPlayer.cumulativeScore)} total points!
                </p>
              </div>
            )}
            <button
              onClick={onStartNewGame}
              disabled={calculating}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold px-6 md:px-8 py-2 md:py-3 rounded-xl transition-all text-sm md:text-base"
            >
              Start New Game
            </button>
          </div>
        ) : (
          <div className="text-center">
            <button
              onClick={onNextRound}
              disabled={pendingCount > 0 || calculating}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold px-6 md:px-8 py-2 md:py-3 rounded-xl transition-all inline-flex items-center gap-2 text-sm md:text-base"
            >
              Continue to Round {roundNumber + 1}
              <ChevronRight className="w-4 h-4 md:w-5 md:h-5" />
            </button>
            {(pendingCount > 0 || calculating) && (
              <p className="mt-2 text-xs md:text-sm text-slate-500">
                {calculating
                  ? 'Calculating final scores…'
                  : 'Waiting for all players to finish this round before continuing.'}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
