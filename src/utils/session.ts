/**
 * Who is logged in, and how to stop being them.
 *
 * Usernames are only unique WITHIN a cohort — every group has its own
 * player1..playerN — so "player1" alone doesn't identify a session. Nothing in
 * the UI showed the cohort, and there was no sign-out anywhere in the app:
 * once gameState.started was true, /setup redirected straight to /decisions,
 * and App.tsx kept revalidating the stored JWT on every load. A browser that
 * had ever logged into one cohort was permanently stuck as that player, while
 * silently showing another cohort's results to someone who believed they were
 * looking at their own.
 */

const IDENTITY_KEYS = ["jwt", "userId", "simulationId", "groupId", "username", "groupName"] as const;

export type SessionIdentity = {
  userId: string | null;
  username: string | null;
  groupName: string | null;
};

export function readIdentity(): SessionIdentity {
  return {
    userId: localStorage.getItem("userId"),
    username: localStorage.getItem("username"),
    groupName: localStorage.getItem("groupName"),
  };
}

/** Persist identity from a /auth/login or /auth/me response. */
export function storeIdentity(data: {
  token?: string;
  userId: string;
  username?: string;
  simulationId: string;
  groupId: string;
  groupName?: string;
}): void {
  if (data.token) localStorage.setItem("jwt", data.token);
  localStorage.setItem("userId", data.userId);
  localStorage.setItem("simulationId", data.simulationId);
  localStorage.setItem("groupId", data.groupId);
  if (data.username) localStorage.setItem("username", data.username);
  if (data.groupName) localStorage.setItem("groupName", data.groupName);
}

/**
 * Clears the session and reloads at /setup.
 *
 * Drafts are deliberately left alone: they're already scoped per
 * user+simulation+round, so they can't leak to the next player, and wiping
 * them would lose unsaved work for anyone who signs out to check something and
 * signs back in. `gameState` must go, though — its `started` flag is what
 * makes /setup redirect away from the login screen.
 */
export function signOut(): void {
  IDENTITY_KEYS.forEach((key) => localStorage.removeItem(key));
  localStorage.removeItem("gameState");
  localStorage.removeItem("activePlayerIndex");
  window.location.href = "/setup";
}
