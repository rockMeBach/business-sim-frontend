import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import axios from 'axios';
import type { GameState } from './types/game';
import WelcomeScreen from './components/WelcomeScreen';
import PlayerSetup from './components/PlayerSetup';
import Profile from './routes/Profile';
import BusinessPlan from './routes/BusinessPlan';
import Decisions from './routes/Decisions';
import Analysis from './routes/Analysis';
import Communication from './routes/Communication';
import Results from './routes/Results';
import ErrorBoundary from './components/ErrorBoundary';
import { storeIdentity } from './utils/session';
import { useState, useEffect } from 'react';

const FRESH_GAME_STATE: GameState = {
  currentRound: 1,
  maxRounds: 3,
  players: [],
  started: false,
  finished: false,
};

function App() {
  const [gameState, setGameState] = useState<GameState>(FRESH_GAME_STATE);
  const [isLoading, setIsLoading] = useState(true);

  // localStorage caches identity (userId/simulationId/groupId/jwt) and
  // gameState.started indefinitely, with no way to notice when that cache
  // goes stale — e.g. an admin wipes/recreates players directly in Mongo
  // between test rounds, and the browser keeps trying to use a userId that
  // no longer exists. Validate the cached identity against the backend once
  // on load; if it's gone, wipe the cache and drop back to /setup for a
  // fresh login instead of silently failing on every page.
  useEffect(() => {
    const init = async () => {
      let restoredState = FRESH_GAME_STATE;
      const savedGameState = localStorage.getItem('gameState');
      if (savedGameState) {
        try {
          restoredState = JSON.parse(savedGameState);
        } catch (err) {
          console.error('Failed to parse saved game state:', err);
        }
      }

      const token = localStorage.getItem('jwt');
      if (token) {
        try {
          const res = await axios.get(
            `${import.meta.env.VITE_BACKEND_URL}/api/auth/me`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          // Identity still valid — resync in case the account moved groups
          // server-side since this cache was written. Username and cohort come
          // along so TopNav can show WHICH player this session is; without
          // them a browser holding another cohort's token looks identical to
          // your own, since usernames repeat across cohorts.
          storeIdentity(res.data);

          // Re-sync round progress from Mongo on every load, not just at
          // login — an already-"started" session never sees the login
          // screen again (the /setup route just redirects straight to
          // /decisions), so without this it would stay stuck on whatever
          // round it was on when the round-progress feature didn't exist
          // yet, even after the round gets scored server-side.
          const { currentRound, maxRounds } = res.data;
          if (typeof currentRound === 'number' && typeof maxRounds === 'number') {
            restoredState = { ...restoredState, currentRound, maxRounds };
          }

          setGameState(restoredState);
        } catch {
          ['jwt', 'userId', 'simulationId', 'groupId', 'username', 'groupName']
            .forEach((k) => localStorage.removeItem(k));
          localStorage.setItem('gameState', JSON.stringify(FRESH_GAME_STATE));
          setGameState(FRESH_GAME_STATE);
        }
      } else {
        setGameState(restoredState);
      }
      setIsLoading(false);
    };
    init();
  }, []);

  useEffect(() => {
    if (!isLoading) {
      localStorage.setItem('gameState', JSON.stringify(gameState));
    }
  }, [gameState, isLoading]);

  if (isLoading) {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }

  return (
    <BrowserRouter>
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<WelcomeScreen />} />

          <Route
            path="/setup"
            element={
              gameState.started ? (
                <Navigate to="/decisions" replace />
              ) : (
                <PlayerSetup
                  onComplete={(players, progress) => {
                    setGameState(prev => ({
                      ...prev,
                      players,
                      started: true,
                      // Resume point derived server-side from Mongo
                      // (PlayerRoundResult), not the old always-round-1
                      // default — replaces stale/absent local progress.
                      ...(progress ?? {}),
                    }));
                  }}
                />
              )
            }
          />

          <Route
            path="/game"
            element={<Navigate to="/decisions" replace />}
          />

          <Route path="/profile" element={<Profile />} />
          <Route path="/business-plan" element={<BusinessPlan />} />
          <Route
            path="/decisions"
            element={
              gameState.started ? (
                <Decisions gameState={gameState} onUpdateGame={setGameState} />
              ) : (
                <Navigate to="/setup" replace />
              )
            }
          />
          <Route path="/analysis" element={<Analysis />} />
          <Route path="/analysis/category/:categoryId/:segment" element={<Analysis />} />
          <Route path="/analysis/category/:categoryId" element={<Analysis />} />
          <Route path="/analysis/:segment" element={<Analysis />} />
          <Route path="/communication" element={<Communication />} />
          <Route path="/results" element={<Results />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
 
export default App;