import "server-only";
import { and, eq, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { channels, posts, postTargets } from "@/db/schema";
import { noteChannelError } from "./channels";
import { describeGraphError } from "./meta/graph";
import { publishToChannel } from "./meta/publish";

/** Publish one post to every target that hasn't succeeded yet. */
export async function publishPost(postId: string) {
  const [post] = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
  if (!post) throw new Error("Post not found");

  const targets = await db
    .select({ target: postTargets, channel: channels })
    .from(postTargets)
    .innerJoin(channels, eq(channels.id, postTargets.channelId))
    .where(and(eq(postTargets.postId, postId), inArray(postTargets.status, ["PENDING", "FAILED"])));

  for (const { target, channel } of targets) {
    try {
      // Channels created by `db:seed --demo` simulate a successful publish
      const r = channel.externalId.startsWith("demo-")
        ? { externalId: `demo-post-${target.id}`, permalink: undefined }
        : await publishToChannel(channel, { body: post.body, mediaUrls: post.mediaUrls, link: post.link });
      await db
        .update(postTargets)
        .set({ status: "PUBLISHED", externalId: r.externalId, permalink: r.permalink, error: null, publishedAt: new Date() })
        .where(eq(postTargets.id, target.id));
    } catch (err) {
      await noteChannelError(channel.id, err);
      await db.update(postTargets).set({ status: "FAILED", error: describeGraphError(err) }).where(eq(postTargets.id, target.id));
    }
  }

  const all = await db.select({ status: postTargets.status }).from(postTargets).where(eq(postTargets.postId, postId));
  const ok = all.filter((t) => t.status === "PUBLISHED").length;
  const status = ok === all.length ? "PUBLISHED" : ok > 0 ? "PARTIAL" : "FAILED";
  await db
    .update(posts)
    .set({ status, publishedAt: ok ? new Date() : null, updatedAt: new Date() })
    .where(eq(posts.id, postId));
  return status;
}

/** Claim and publish every scheduled post that is due. Safe to run concurrently. */
export async function publishDuePosts(now = new Date()) {
  const claimed = await db
    .update(posts)
    .set({ status: "PUBLISHING", updatedAt: now })
    .where(and(eq(posts.status, "SCHEDULED"), lte(posts.scheduledAt, now)))
    .returning({ id: posts.id });

  const results: { id: string; status: string }[] = [];
  for (const { id } of claimed) {
    try {
      results.push({ id, status: await publishPost(id) });
    } catch (err) {
      await db.update(posts).set({ status: "FAILED" }).where(eq(posts.id, id));
      results.push({ id, status: `FAILED: ${(err as Error).message}` });
    }
  }
  return results;
}
