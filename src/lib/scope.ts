import { eq, isNull, or, type SQL } from "drizzle-orm";
import { conversations, leads } from "@/db/schema";
import type { CurrentUser } from "./auth";

/** Agents see their own + unassigned work; managers and admins see everything. */
export function conversationScope(user: CurrentUser): SQL | undefined {
  return user.role === "AGENT" ? or(eq(conversations.assigneeId, user.id), isNull(conversations.assigneeId)) : undefined;
}

export function leadScope(user: CurrentUser): SQL | undefined {
  return user.role === "AGENT" ? or(eq(leads.ownerId, user.id), isNull(leads.ownerId)) : undefined;
}
