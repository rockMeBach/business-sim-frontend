import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HelpCircle, Trophy } from 'lucide-react';
import type { GameState } from '../types/game';
import TopNav from '../components/TopNav';
import RoundsStrip from '../components/RoundStrip';
import DecisionPanel from '../components/DecisionPanel';
import RoundLeaderboard from '../components/RoundLeaderboard';

interface DecisionsProps {
  gameState: GameState;
  onUpdateGame: (state: GameState) => void;
}

export default function Decisions({ gameState, onUpdateGame }: DecisionsProps) {
  const navigate = useNavigate();
  const [activePlayerIndex, setActivePlayerIndex] = useState(() => {
    const stored = Number(localStorage.getItem('activePlayerIndex') ?? '0');
    return Number.isFinite(stored) && stored >= 0 && stored < gameState.players.length ? stored : 0;
  });
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  useEffect(() => {
    localStorage.setItem('activePlayerIndex', String(activePlayerIndex));
  }, [activePlayerIndex]);

  const currentPlayer = gameState.players[activePlayerIndex];

  const handleNextPlayer = () => {
    if (activePlayerIndex < gameState.players.length - 1) {
      setActivePlayerIndex(activePlayerIndex + 1);
    } else {
      setShowLeaderboard(true);
    }
  };

  const handleNextRound = () => {
    if (gameState.currentRound < gameState.maxRounds) {
      onUpdateGame({
        ...gameState,
        currentRound: gameState.currentRound + 1,
      });
      setActivePlayerIndex(0);
      setShowLeaderboard(false);
    } else {
      onUpdateGame({
        ...gameState,
        finished: true,
      });
    }
  };

  const handleStartNewGame = () => {
    localStorage.removeItem('activePlayerIndex');
    localStorage.removeItem('selectedSupplierId');
    Object.keys(localStorage)
      .filter((key) => key.startsWith('decision-completion:') || key.startsWith('decision-active-section:'))
      .forEach((key) => localStorage.removeItem(key));

    onUpdateGame({
      currentRound: 1,
      maxRounds: 8,
      players: [],
      started: false,
      finished: false,
    });

    navigate('/setup', { replace: true });
  };

  if (!currentPlayer) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-slate-600 font-medium">No player found. Please complete setup first.</div>
      </div>
    );
  }

  if (showLeaderboard) {
    return (
      <RoundLeaderboard
        simulationId={localStorage.getItem('simulationId') || ''}
        groupId={localStorage.getItem('groupId') || ''}
        roundNumber={gameState.currentRound}
        maxRounds={gameState.maxRounds}
        onNextRound={handleNextRound}
        onStartNewGame={handleStartNewGame}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto py-4 px-4">
        <TopNav />

        <div className="mt-4 bg-white border border-slate-200 rounded-lg shadow-sm px-4 py-4">
          <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 md:gap-6">
            <div className="flex-1 min-w-0">
              <h2 className="text-lg md:text-xl font-bold text-slate-900">
                Round {gameState.currentRound} of {gameState.maxRounds}
              </h2>
              <p className="text-xs md:text-sm text-slate-600 mt-1 line-clamp-2">Make and save all decisions for this round.</p>

              <div className="mt-3 overflow-x-auto">
                <RoundsStrip currentRound={gameState.currentRound} maxRounds={gameState.maxRounds} />
              </div>
            </div>

            <div className="flex items-center gap-3 md:gap-4 flex-wrap">
              <button className="flex items-center gap-2 px-3 md:px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium rounded-md transition text-sm md:text-base">
                <HelpCircle className="w-5 h-5" />
                <span className="hidden sm:inline">Game Guide</span>
              </button>

              <div className="flex items-center gap-2 text-xs md:text-sm whitespace-nowrap">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span className="font-semibold text-slate-900">{currentPlayer.score} pts</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6">
        <DecisionPanel
          player={currentPlayer}
          round={gameState.currentRound}
          onComplete={handleNextPlayer}
          onUpdatePlayer={(updatedPlayer) => {
            const updatedPlayers = [...gameState.players];
            updatedPlayers[activePlayerIndex] = updatedPlayer;
            onUpdateGame({
              ...gameState,
              players: updatedPlayers,
            });
          }}
        />
      </div>
    </div>
  );
}
