import type { SQL } from "drizzle-orm";
import type { CurrentUser } from "./auth";

/**
 * All signed-in team members (including newly added users/agents) can view
 * previous conversations, leads, calendar follow-ups, and reports across the workspace.
 * Mutation checks (e.g. only owner or manager can modify an already-assigned lead) remain enforced in actions.
 */
export function conversationScope(_user: CurrentUser): SQL | undefined {
  return undefined;
}

export function leadScope(_user: CurrentUser): SQL | undefined {
  return undefined;
}
