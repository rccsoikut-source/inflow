import "server-only";
import type { ChannelRow } from "@/lib/channels";
import { channelToken } from "@/lib/channels";
import { graph } from "./graph";

export type PublishInput = { body: string; mediaUrls: string[]; link?: string | null };
export type PublishResult = { externalId: string; permalink?: string };

const isVideo = (url: string) => /\.(mp4|mov|m4v)(\?|$)/i.test(url);

export async function publishToChannel(channel: ChannelRow, post: PublishInput): Promise<PublishResult> {
  if (channel.platform === "FACEBOOK") return publishFacebook(channel, post);
  if (channel.platform === "INSTAGRAM") return publishInstagram(channel, post);
  throw new Error("WhatsApp doesn't support publishing posts.");
}

async function publishFacebook(channel: ChannelRow, post: PublishInput): Promise<PublishResult> {
  const token = channelToken(channel);
  const page = channel.externalId;
  let id: string;

  if (post.mediaUrls.length === 1 && isVideo(post.mediaUrls[0]!)) {
    const r = await graph<{ id: string }>(`${page}/videos`, {
      token, method: "POST", body: { file_url: post.mediaUrls[0], description: post.body },
    });
    id = r.id;
  } else if (post.mediaUrls.length === 1) {
    const r = await graph<{ id: string; post_id?: string }>(`${page}/photos`, {
      token, method: "POST", body: { url: post.mediaUrls[0], caption: post.body },
    });
    id = r.post_id ?? r.id;
  } else if (post.mediaUrls.length > 1) {
    const photoIds: string[] = [];
    for (const url of post.mediaUrls) {
      const r = await graph<{ id: string }>(`${page}/photos`, { token, method: "POST", body: { url, published: false } });
      photoIds.push(r.id);
    }
    const r = await graph<{ id: string }>(`${page}/feed`, {
      token,
      method: "POST",
      body: { message: post.body, attached_media: photoIds.map((media_fbid) => ({ media_fbid })) },
    });
    id = r.id;
  } else {
    const r = await graph<{ id: string }>(`${page}/feed`, {
      token, method: "POST", body: { message: post.body, ...(post.link ? { link: post.link } : {}) },
    });
    id = r.id;
  }

  let permalink: string | undefined;
  try {
    permalink = (await graph<{ permalink_url?: string }>(id, { token, params: { fields: "permalink_url" } })).permalink_url;
  } catch { /* non-critical */ }
  return { externalId: id, permalink };
}

async function waitForContainer(id: string, token: string) {
  // Video containers are processed asynchronously; poll until ready (max ~2 min).
  for (let i = 0; i < 24; i++) {
    const s = await graph<{ status_code?: string; status?: string }>(id, { token, params: { fields: "status_code,status" } });
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`Instagram couldn't process the media: ${s.status ?? s.status_code}`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error("Instagram is still processing the video. Try publishing again in a few minutes.");
}

async function publishInstagram(channel: ChannelRow, post: PublishInput): Promise<PublishResult> {
  if (post.mediaUrls.length === 0) throw new Error("Instagram posts need at least one image or video.");
  const token = channelToken(channel);
  const ig = channel.externalId;
  const caption = post.link ? `${post.body}\n\n${post.link}` : post.body;

  let creationId: string;
  if (post.mediaUrls.length === 1) {
    const url = post.mediaUrls[0]!;
    const body = isVideo(url) ? { media_type: "REELS", video_url: url, caption } : { image_url: url, caption };
    creationId = (await graph<{ id: string }>(`${ig}/media`, { token, method: "POST", body })).id;
    if (isVideo(url)) await waitForContainer(creationId, token);
  } else {
    const children: string[] = [];
    for (const url of post.mediaUrls.slice(0, 10)) {
      const body = isVideo(url)
        ? { media_type: "VIDEO", video_url: url, is_carousel_item: true }
        : { image_url: url, is_carousel_item: true };
      const c = (await graph<{ id: string }>(`${ig}/media`, { token, method: "POST", body })).id;
      if (isVideo(url)) await waitForContainer(c, token);
      children.push(c);
    }
    creationId = (
      await graph<{ id: string }>(`${ig}/media`, {
        token, method: "POST", body: { media_type: "CAROUSEL", children: children.join(","), caption },
      })
    ).id;
  }

  const published = await graph<{ id: string }>(`${ig}/media_publish`, { token, method: "POST", body: { creation_id: creationId } });
  let permalink: string | undefined;
  try {
    permalink = (await graph<{ permalink?: string }>(published.id, { token, params: { fields: "permalink" } })).permalink;
  } catch { /* non-critical */ }
  return { externalId: published.id, permalink };
}
