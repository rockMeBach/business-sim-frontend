/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { LogIn, Play } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import type { Player } from "../types/game";
import { purgeLegacyGlobalDecisionKeys } from "../utils/decisionStorage";
import { storeIdentity } from "../utils/session";

interface PlayerSetupProps {
  onComplete: (players: Player[], progress?: { currentRound: number; maxRounds: number }) => void;
}

type Simulation = {
  _id: string;
  name: string;
};

type Group = {
  _id: string;
  name: string;
};

export default function PlayerSetup({ onComplete }: PlayerSetupProps) {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [simulationName, setSimulationName] = useState("");
  const [groupName, setGroupName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  // Server-derived resume point (mongo: PlayerRoundResult) — replaces the
  // old behavior of always starting fresh at round 1 in a new browser/device
  // or after player data gets recreated server-side.
  const [progress, setProgress] = useState<{ currentRound: number; maxRounds: number } | null>(null);

  // Groups are loaded up front (not tied to any account) so the player can
  // pick which one they belong to before entering credentials — usernames
  // are only unique WITHIN a group, so the group is part of identifying
  // the account, not just a display label shown after login.
  useEffect(() => {
    const loadGroups = async () => {
      try {
        const simsRes = await axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/simulation/list`);
        const sims: Simulation[] = Array.isArray(simsRes.data) ? simsRes.data : [];
        const sim = sims[0];
        if (!sim) return;
        setSimulationName(sim.name);

        const groupsRes = await axios.get(`${import.meta.env.VITE_BACKEND_URL}/api/group/by-simulation/${sim._id}`);
        const grps: Group[] = Array.isArray(groupsRes.data) ? groupsRes.data : [];
        setGroups(grps);
      } catch {
        setError("Failed to load groups. Please refresh.");
      }
    };
    loadGroups();
  }, []);

  const canLogin = username.trim() && password.trim() && selectedGroupId;
  const handleLogin = async () => {
    try {
      setLoading(true);
      setError(null);

      const res = await axios.post(
        `${import.meta.env.VITE_BACKEND_URL}/api/auth/login`,
        { username, password, groupId: selectedGroupId }
      );

      const { token, userId, simulationId, groupId, groupName: cohort, currentRound, maxRounds } = res.data;

      // Drop the pre-scoping global decision keys before establishing the new
      // identity. They belong to whoever used this browser last, and any
      // component still reading a bare key would otherwise hand this player
      // someone else's answers.
      purgeLegacyGlobalDecisionKeys();

      const resolvedCohort = cohort || groups.find((g) => g._id === groupId)?.name || "";
      storeIdentity({ token, userId, username, simulationId, groupId, groupName: resolvedCohort });

      if (typeof currentRound === "number" && typeof maxRounds === "number") {
        setProgress({ currentRound, maxRounds });
      }

      setGroupName(resolvedCohort);
      setLoggedIn(true);
    } catch (err: any) {
      setError(err.response?.data?.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleStartGame = () => {
    const player: Player = {
      id: "player-1",
      name: username,
      company: groupName || "Group",
      score: 0,
      decisions: {},
    };

    onComplete([player], progress ?? undefined);
    navigate("/decisions", { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 p-4 py-12">
      <div className="max-w-xl mx-auto bg-white rounded-2xl shadow-xl p-8">

        <h1 className="text-3xl font-bold text-center mb-8">
          Simulation Login
        </h1>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded">
            {error}
          </div>
        )}
        {!loggedIn && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (canLogin) handleLogin();
            }}
          >
            <select
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg bg-white text-slate-900"
            >
              <option value="" disabled>
                {groups.length ? "Select your group" : "Loading groups..."}
              </option>
              {groups.map((g) => (
                <option key={g._id} value={g._id}>{g.name}</option>
              ))}
            </select>

            <input
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg"
            />

            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-2 border rounded-lg"
            />

            <button
              type="submit"
              disabled={loading || !canLogin}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white py-3 rounded-xl flex items-center justify-center gap-2"
            >
              <LogIn className="w-5 h-5" />
              {loading ? "Logging in..." : "Login"}
            </button>
          </form>
        )}
        {loggedIn && (
          <div className="space-y-4 mt-6">
            <div className="p-3 bg-slate-50 border rounded-lg text-sm text-slate-700">
              <div>
                <span className="font-medium text-slate-500">Simulation:</span> {simulationName || "—"}
              </div>
              <div>
                <span className="font-medium text-slate-500">Group:</span> {groupName || "—"}
              </div>
              {progress && (
                <div>
                  <span className="font-medium text-slate-500">Resuming at:</span> Round {progress.currentRound} of {progress.maxRounds}
                </div>
              )}
            </div>

            <button
              onClick={handleStartGame}
              className="w-full bg-green-600 hover:bg-green-700 disabled:bg-slate-300 text-white py-3 rounded-xl flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5" />
              Start Game
            </button>
          </div>
        )}
      </div>
    </div>
  );
}