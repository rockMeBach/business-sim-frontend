/**
 * Scoped draft storage for decision inputs.
 *
 * Decision state used to be written to bare keys — "step2_selections",
 * "step8_marketing_state", "selectedSupplierId" and friends — with nothing
 * identifying WHOSE answers they were or WHICH round they belonged to. On a
 * shared browser that meant player B opened the game pre-filled with player
 * A's decisions, and saving without touching anything wrote A's answers into
 * B's record. Advancing a round had the same problem: round 2 opened showing
 * round 1's inputs.
 *
 * Every key now carries userId + simulationId + round, so drafts can't leak
 * across players, simulations or rounds.
 *
 * IMPORTANT: this is a DRAFT CACHE, not the source of truth. The server is
 * authoritative — see src/api/decisions.ts. Drafts exist so a page refresh
 * mid-edit doesn't lose unsaved work; anything already saved should be
 * hydrated from the backend.
 */

function identity() {
  return {
    userId: localStorage.getItem("userId") ?? "anon",
    simulationId: localStorage.getItem("simulationId") ?? "nosim",
  };
}

/** e.g. "step8_marketing_state:64f…a1:64f…b2:r3" */
export function scopedKey(base: string, round: number): string {
  const { userId, simulationId } = identity();
  return `${base}:${userId}:${simulationId}:r${round}`;
}

export function readDraft<T>(base: string, round: number): T | null {
  try {
    const raw = localStorage.getItem(scopedKey(base, round));
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeDraft(base: string, round: number, value: unknown): void {
  try {
    localStorage.setItem(scopedKey(base, round), JSON.stringify(value));
  } catch {
    // Quota or private-mode failures shouldn't break the form.
  }
}

export function clearDraft(base: string, round: number): void {
  localStorage.removeItem(scopedKey(base, round));
}

/**
 * Removes the pre-scoping global keys. They can never be correct now — they
 * hold whichever player last used this browser — so leaving them would keep
 * seeding the wrong answers into components that still read a bare key.
 */
const LEGACY_GLOBAL_KEYS = [
  "step1_positioning",
  "step2_selections",
  "step2_capacities",
  "step2_warehouse_capacity",
  "step4_delivery_state",
  "step5_technology_state",
  "step8_marketing_state",
  "selectedSupplierId",
];

export function purgeLegacyGlobalDecisionKeys(): void {
  for (const key of LEGACY_GLOBAL_KEYS) localStorage.removeItem(key);
}

/** Drops every draft for a player/simulation, e.g. on logout or new game. */
export function clearAllDrafts(): void {
  const { userId, simulationId } = identity();
  const suffix = `:${userId}:${simulationId}:r`;
  const doomed: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.includes(suffix)) doomed.push(key);
  }
  doomed.forEach((key) => localStorage.removeItem(key));
}
