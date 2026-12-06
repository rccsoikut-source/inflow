import "server-only";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { channels, insightsDaily } from "@/db/schema";
import { channelToken, noteChannelError, type ChannelRow } from "@/lib/channels";
import { dayKey } from "@/lib/time";
import { graph } from "./graph";

type InsightResponse = { data: { name: string; values?: { value: number }[]; total_value?: { value: number } }[] };

/**
 * Meta retires insight metrics regularly (e.g. Page reach metrics were deprecated in 2026),
 * so each metric is requested separately and the first one that works wins.
 */
async function firstMetric(path: string, token: string, candidates: string[], extra: Record<string, string> = {}) {
  for (const metric of candidates) {
    try {
      const r = await graph<InsightResponse>(`${path}/insights`, { token, params: { metric, period: "day", ...extra } });
      const row = r.data[0];
      const v = row?.total_value?.value ?? row?.values?.at(-1)?.value;
      if (typeof v === "number") return v;
    } catch {
      /* metric unavailable on this API version / account → try next */
    }
  }
  return null;
}

async function fetchChannelStats(channel: ChannelRow) {
  const token = channelToken(channel);
  if (channel.platform === "FACEBOOK") {
    const page = await graph<{ followers_count?: number; fan_count?: number }>(channel.externalId, {
      token,
      params: { fields: "followers_count,fan_count" },
    });
    return {
      followers: page.followers_count ?? page.fan_count ?? null,
      views: await firstMetric(channel.externalId, token, ["page_media_view", "page_views_total", "page_impressions"]),
      reach: await firstMetric(channel.externalId, token, ["page_total_media_view_unique", "page_impressions_unique"]),
      engagements: await firstMetric(channel.externalId, token, ["page_post_engagements"]),
    };
  }
  if (channel.platform === "INSTAGRAM") {
    const acct = await graph<{ followers_count?: number }>(channel.externalId, { token, params: { fields: "followers_count" } });
    const totals = { metric_type: "total_value" };
    return {
      followers: acct.followers_count ?? null,
      views: await firstMetric(channel.externalId, token, ["views"], totals),
      reach: await firstMetric(channel.externalId, token, ["reach"]),
      engagements: await firstMetric(channel.externalId, token, ["total_interactions", "accounts_engaged"], totals),
    };
  }
  return null; // WhatsApp: conversation metrics come from our own data
}

export async function syncChannelInsights(channel: ChannelRow) {
  try {
    const stats = await fetchChannelStats(channel);
    if (!stats) return;
    await db
      .insert(insightsDaily)
      .values({ channelId: channel.id, date: dayKey(new Date()), ...stats })
      .onConflictDoUpdate({
        target: [insightsDaily.channelId, insightsDaily.date],
        set: {
          followers: sql`excluded.followers`,
          views: sql`excluded.views`,
          reach: sql`excluded.reach`,
          engagements: sql`excluded.engagements`,
        },
      });
    await db.update(channels).set({ lastSyncedAt: new Date(), status: "CONNECTED", lastError: null }).where(eq(channels.id, channel.id));
  } catch (err) {
    await noteChannelError(channel.id, err);
    throw err;
  }
}

export async function syncAllInsights() {
  const list = await db.select().from(channels).where(eq(channels.status, "CONNECTED"));
  const results = await Promise.allSettled(list.map(syncChannelInsights));
  return { synced: results.filter((r) => r.status === "fulfilled").length, failed: results.filter((r) => r.status === "rejected").length };
}
