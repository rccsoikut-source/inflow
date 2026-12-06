import "server-only";
import type { ChannelRow } from "@/lib/channels";
import { channelToken } from "@/lib/channels";
import { graph } from "./graph";

const HOUR = 3_600_000;

export type ReplyWindow =
  | { open: true; mode: "standard" | "human_agent" }
  | { open: false; reason: string; canUseTemplate: boolean };

/**
 * Meta only lets businesses message people who wrote in recently:
 *  • Messenger / Instagram: 24h standard window, up to 7 days with the HUMAN_AGENT tag
 *  • WhatsApp: 24h customer-service window; after that only approved templates
 */
export function replyWindow(platform: ChannelRow["platform"], lastInboundAt: Date | null, now = Date.now()): ReplyWindow {
  if (!lastInboundAt) {
    return platform === "WHATSAPP"
      ? { open: false, reason: "This person hasn't messaged you yet. Start with an approved template.", canUseTemplate: true }
      : { open: false, reason: "You can only reply after this person messages you first.", canUseTemplate: false };
  }
  const age = now - lastInboundAt.getTime();
  if (age < 24 * HOUR) return { open: true, mode: "standard" };
  if (platform === "WHATSAPP") {
    return { open: false, reason: "The 24-hour WhatsApp window is closed. Send an approved template to reopen it.", canUseTemplate: true };
  }
  if (age < 7 * 24 * HOUR) return { open: true, mode: "human_agent" };
  return { open: false, reason: "Meta closes replies 7 days after the customer's last message.", canUseTemplate: false };
}

/** Send a DM. Returns the platform message id. */
export async function sendDirectMessage(
  channel: ChannelRow,
  recipientId: string,
  text: string,
  window: Extract<ReplyWindow, { open: true }>,
): Promise<string> {
  const token = channelToken(channel);

  if (channel.platform === "WHATSAPP") {
    const res = await graph<{ messages: { id: string }[] }>(`${channel.externalId}/messages`, {
      token,
      method: "POST",
      body: { messaging_product: "whatsapp", recipient_type: "individual", to: recipientId, type: "text", text: { preview_url: true, body: text } },
    });
    return res.messages[0]!.id;
  }

  // Messenger and Instagram DMs both go through the Page's /messages edge
  const pageId = channel.platform === "INSTAGRAM" ? channel.pageId ?? channel.externalId : channel.externalId;
  const res = await graph<{ message_id: string }>(`${pageId}/messages`, {
    token,
    method: "POST",
    body: {
      recipient: { id: recipientId },
      message: { text },
      ...(window.mode === "human_agent"
        ? { messaging_type: "MESSAGE_TAG", tag: "HUMAN_AGENT" }
        : { messaging_type: "RESPONSE" }),
    },
  });
  return res.message_id;
}

export async function sendWhatsAppTemplate(channel: ChannelRow, to: string, name: string, language = "en_US") {
  const res = await graph<{ messages: { id: string }[] }>(`${channel.externalId}/messages`, {
    token: channelToken(channel),
    method: "POST",
    body: { messaging_product: "whatsapp", to, type: "template", template: { name, language: { code: language } } },
  });
  return res.messages[0]!.id;
}

export async function listWhatsAppTemplates(channel: ChannelRow) {
  if (!channel.wabaId) return [];
  const res = await graph<{ data: { name: string; language: string; status: string; category: string }[] }>(
    `${channel.wabaId}/message_templates`,
    { token: channelToken(channel), params: { fields: "name,language,status,category", limit: 100 } },
  );
  return res.data.filter((t) => t.status === "APPROVED");
}

/** Public reply under a comment. Returns the new comment id. */
export async function replyToComment(channel: ChannelRow, commentId: string, text: string): Promise<string> {
  const token = channelToken(channel);
  const edge = channel.platform === "INSTAGRAM" ? "replies" : "comments";
  const res = await graph<{ id: string }>(`${commentId}/${edge}`, {
    token,
    method: "POST",
    body: { message: text },
  });
  return res.id;
}

/** Best-effort profile lookup for a new sender. */
export async function fetchSenderProfile(channel: ChannelRow, senderId: string) {
  try {
    const token = channelToken(channel);
    if (channel.platform === "FACEBOOK") {
      const p = await graph<{ first_name?: string; last_name?: string; name?: string; profile_pic?: string }>(senderId, {
        token,
        params: { fields: "first_name,last_name,profile_pic" },
      });
      return { name: [p.first_name, p.last_name].filter(Boolean).join(" ") || undefined, avatarUrl: p.profile_pic };
    }
    if (channel.platform === "INSTAGRAM") {
      const p = await graph<{ name?: string; username?: string; profile_pic?: string }>(senderId, {
        token,
        params: { fields: "name,username,profile_pic" },
      });
      return { name: p.name || p.username, username: p.username, avatarUrl: p.profile_pic };
    }
  } catch {
    /* profile access can be restricted by the user's privacy settings */
  }
  return {};
}
