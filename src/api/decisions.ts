/* eslint-disable @typescript-eslint/no-explicit-any */
import axios from "axios";

/**
 * Saved decisions for one player in one round, straight from the server.
 *
 * The per-step routes only ever exposed POST /save, so previously-submitted
 * answers could not be read back and the UI leaned on localStorage as its
 * source of truth. GET /api/decisions is the counterpart to those saves:
 * components hydrate from here first and fall back to a local draft only for
 * work that was never submitted.
 *
 * A step is `null` when the player hasn't saved it yet.
 */
export type SavedDecisions = {
  userId: string;
  simulationId: string;
  roundNumber: number;
  stepOne: any | null;
  productCategory: any | null;
  stepFour: any | null;
  stepFive: any | null;
  stepEight: any | null;
  stepNine: any | null;
  pricing: any | null;
  sourcing: any | null;
};

export async function fetchSavedDecisions(round: number): Promise<SavedDecisions | null> {
  const userId = localStorage.getItem("userId");
  const simulationId = localStorage.getItem("simulationId");
  if (!userId || !simulationId) return null;

  try {
    const { data } = await axios.get(
      `${import.meta.env.VITE_BACKEND_URL}/api/decisions`,
      { params: { userId, simulationId, roundNumber: round } }
    );
    return data as SavedDecisions;
  } catch (err) {
    // A failed hydrate must not block the form — the player can still fill it
    // in and save; they just don't get their previous answers pre-filled.
    console.warn("Could not load saved decisions; starting from defaults.", err);
    return null;
  }
}
