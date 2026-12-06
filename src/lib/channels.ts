import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { channels } from "@/db/schema";
import { decrypt } from "./crypto";
import { GraphError } from "./meta/graph";

export type ChannelRow = typeof channels.$inferSelect;

export function channelToken(channel: Pick<ChannelRow, "accessTokenEnc">) {
  return decrypt(channel.accessTokenEnc);
}

/** Flag a channel when Meta rejects its token, so admins see it in Settings. */
export async function noteChannelError(channelId: string, err: unknown) {
  if (err instanceof GraphError && err.isAuthError) {
    await db
      .update(channels)
      .set({ status: "ERROR", lastError: err.message })
      .where(eq(channels.id, channelId));
  }
}
