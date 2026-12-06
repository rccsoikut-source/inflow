"use server";

import { and, eq, inArray, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { channels, posts, postTargets } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { publishPost } from "@/lib/scheduler";
import { zonedToUtc } from "@/lib/time";

const schema = z.object({
  id: z.string().optional(),
  body: z.string().trim().min(1, "Write the post text.").max(63206, "Facebook posts can be up to 63,206 characters."),
  mediaUrls: z.array(z.string().url("Each media link must be a full URL.")).max(10, "Up to 10 images or videos per post."),
  link: z.string().url("The link must be a full URL, starting with https://").optional().or(z.literal("")),
  channelIds: z.array(z.string()).min(1, "Choose at least one account to post to."),
  intent: z.enum(["draft", "schedule", "now"]),
  scheduledAt: z.string().optional(),
});

export type PostState = { error?: string; ok?: string };

export async function savePost(_: PostState, form: FormData): Promise<PostState> {
  const user = await requireUser();
  const parsed = schema.safeParse({
    id: form.get("id") || undefined,
    body: form.get("body"),
    mediaUrls: form.getAll("mediaUrls").map(String).filter(Boolean),
    link: form.get("link") ?? "",
    channelIds: form.getAll("channelIds").map(String),
    intent: form.get("intent"),
    scheduledAt: form.get("scheduledAt") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const d = parsed.data;

  const targets = await db.select().from(channels).where(inArray(channels.id, d.channelIds));
  if (targets.some((c) => c.platform === "WHATSAPP")) return { error: "WhatsApp doesn't support publishing posts." };
  if (targets.some((c) => c.platform === "INSTAGRAM") && d.mediaUrls.length === 0) {
    return { error: "Instagram needs at least one image or video. Add media or untick Instagram." };
  }
  if (targets.some((c) => c.platform === "INSTAGRAM") && d.body.length > 2200) return { error: "Instagram captions can be up to 2,200 characters." };

  let scheduledAt: Date | null = null;
  if (d.intent === "schedule") {
    if (!d.scheduledAt) return { error: "Pick a date and time to schedule." };
    scheduledAt = zonedToUtc(d.scheduledAt);
    if (scheduledAt.getTime() < Date.now() + 60_000) return { error: "Pick a time at least a minute from now, or choose Publish now." };
  }

  if (d.id) {
    const [existing] = await db.select().from(posts).where(eq(posts.id, d.id));
    if (!existing) return { error: "This post no longer exists." };
    if (["PUBLISHED", "PUBLISHING"].includes(existing.status)) return { error: "Published posts can't be edited here. Edit them on the platform." };
  }

  const values = {
    body: d.body,
    mediaUrls: d.mediaUrls,
    link: d.link || null,
    scheduledAt: d.intent === "now" ? new Date() : scheduledAt,
    status: d.intent === "draft" ? ("DRAFT" as const) : d.intent === "schedule" ? ("SCHEDULED" as const) : ("PUBLISHING" as const),
    updatedAt: new Date(),
  };
  const [post] = d.id
    ? await db.update(posts).set(values).where(eq(posts.id, d.id)).returning()
    : await db.insert(posts).values({ ...values, authorId: user.id }).returning();

  await db.delete(postTargets).where(and(eq(postTargets.postId, post!.id), notInArray(postTargets.channelId, d.channelIds)));
  await db.insert(postTargets).values(d.channelIds.map((channelId) => ({ postId: post!.id, channelId }))).onConflictDoNothing();

  let ok = d.intent === "draft" ? "Draft saved" : "Scheduled";
  if (d.intent === "now") {
    {
      const status = await publishPost(post!.id);
      if (status === "FAILED") {
        revalidatePath("/calendar");
        const [t] = await db.select({ error: postTargets.error }).from(postTargets).where(eq(postTargets.postId, post!.id)).limit(1);
        return { error: `Couldn't publish: ${t?.error ?? "unknown error"}` };
      }
      ok = status === "PARTIAL" ? "Published to some accounts. Check the post for errors." : "Published";
    }
  }
  revalidatePath("/calendar");
  revalidatePath("/");
  return { ok };
}

export async function deletePost(id: string) {
  await requireUser();
  const [p] = await db.select({ status: posts.status }).from(posts).where(eq(posts.id, id));
  if (p?.status === "PUBLISHING") throw new Error("This post is being published right now.");
  await db.delete(posts).where(eq(posts.id, id));
  revalidatePath("/calendar");
}
