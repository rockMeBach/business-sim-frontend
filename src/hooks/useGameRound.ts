import { useEffect, useState } from 'react';
import type { GameState } from '../types/game';

const DEFAULT_ROUND = { currentRound: 1, maxRounds: 8 };

export function useGameRound() {
  const [round, setRound] = useState(DEFAULT_ROUND);

  useEffect(() => {
    const stored = localStorage.getItem('gameState');
    if (!stored) return;
    try {
      const parsed: GameState = JSON.parse(stored);
      if (parsed.currentRound && parsed.maxRounds) {
        setRound({ currentRound: parsed.currentRound, maxRounds: parsed.maxRounds });
      }
    } catch {
      // malformed localStorage — keep defaults
    }
  }, []);

  return round;
}
