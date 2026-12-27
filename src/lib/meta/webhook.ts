import "server-only";
import { and, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { channels, contacts, messages, type Attachment, type Platform } from "@/db/schema";
import { channelToken, type ChannelRow } from "@/lib/channels";
import { ingestEcho, ingestInbound, resolveContact, updateMessageStatus } from "@/lib/inbox/ingest";
import { createLead, pickAssignee } from "@/lib/leads";
import { graph } from "./graph";
import { fetchSenderProfile } from "./messaging";

// ─── Payload shapes (only the fields we use) ───────────────────────────

type MessagingEvent = {
  sender: { id: string };
  recipient: { id: string };
  timestamp: number;
  message?: {
    mid: string;
    text?: string;
    is_echo?: boolean;
    is_deleted?: boolean;
    attachments?: { type: string; payload?: { url?: string } }[];
  };
  postback?: { mid?: string; title?: string; payload?: string };
  read?: { watermark: number };
};

type Change = { field: string; value: Record<string, unknown> };
type Entry = { id: string; time?: number; messaging?: MessagingEvent[]; changes?: Change[] };
export type WebhookPayload = { object: "page" | "instagram" | "whatsapp_business_account" | string; entry: Entry[] };

// ─── Helpers ───────────────────────────────────────────────────────────

const channelCache = new Map<string, ChannelRow | null>();
async function findChannel(platform: Platform, externalId: string) {
  const key = `${platform}:${externalId}`;
  if (!channelCache.has(key)) {
    const [c] = await db
      .select()
      .from(channels)
      .where(and(eq(channels.platform, platform), eq(channels.externalId, externalId)))
      .limit(1);
    channelCache.set(key, c ?? null);
    setTimeout(() => channelCache.delete(key), 60_000);
  }
  return channelCache.get(key) ?? null;
}

function mapAttachments(list?: { type: string; payload?: { url?: string } }[]): Attachment[] {
  return (list ?? [])
    .filter((a) => a.payload?.url)
    .map((a) => ({
      type: (["image", "video", "audio"].includes(a.type) ? a.type : "file") as Attachment["type"],
      url: a.payload!.url!,
    }));
}

function attachmentLabel(atts: Attachment[]) {
  if (!atts.length) return "";
  const t = atts[0]!.type;
  return t === "image" ? "📷 Photo" : t === "video" ? "🎬 Video" : t === "audio" ? "🎤 Voice message" : "📎 File";
}

// ─── Messenger + Instagram DMs ─────────────────────────────────────────

async function handleMessaging(channel: ChannelRow, ownId: string, ev: MessagingEvent) {
  if (ev.read && ev.sender.id !== ownId) {
    // customer read our messages up to `watermark`
    await db
      .update(messages)
      .set({ status: "READ" })
      .where(
        and(
          eq(messages.direction, "OUTBOUND"),
          lte(messages.createdAt, new Date(ev.read.watermark)),
          sql`${messages.conversationId} in (select id from conversations where channel_id = ${channel.id} and external_id = ${ev.sender.id})`,
        ),
      );
    return;
  }

  const msg = ev.message;
  const text = msg?.text ?? ev.postback?.title ?? "";
  const mid = msg?.mid ?? ev.postback?.mid;
  if (!mid || msg?.is_deleted) return;
  const attachments = mapAttachments(msg?.attachments);
  const body = text || attachmentLabel(attachments);
  const at = new Date(ev.timestamp);

  if (msg?.is_echo || ev.sender.id === ownId) {
    await ingestEcho({ channel, recipientExternalId: ev.recipient.id, message: { externalId: mid, body, attachments, at } });
    return;
  }

  const profile = await fetchSenderProfile(channel, ev.sender.id);
  await ingestInbound({
    channel,
    kind: "MESSAGE",
    threadExternalId: ev.sender.id,
    sender: { externalId: ev.sender.id, ...profile },
    message: { externalId: mid, body, attachments, at },
  });
}

// ─── Comments ──────────────────────────────────────────────────────────

async function handleFacebookFeed(channel: ChannelRow, v: Record<string, unknown>) {
  if (v.item !== "comment" || v.verb !== "add") return;
  const from = v.from as { id: string; name?: string } | undefined;
  if (!from || from.id === channel.externalId) return; // our own reply
  const commentId = String(v.comment_id);
  const postId = String(v.post_id);
  const parentId = v.parent_id ? String(v.parent_id) : postId;
  // Replies to a comment stay in that comment's thread
  const threadId = parentId === postId ? commentId : parentId;
  await ingestInbound({
    channel,
    kind: "COMMENT",
    threadExternalId: threadId,
    postExternalId: postId,
    subject: (v.post as { message?: string } | undefined)?.message?.slice(0, 120) ?? "Comment on your post",
    sender: { externalId: from.id, name: from.name },
    message: {
      externalId: commentId,
      body: String(v.message ?? ""),
      attachments: v.photo ? [{ type: "image", url: String(v.photo) }] : [],
      at: v.created_time ? new Date(Number(v.created_time) * 1000) : new Date(),
    },
  });
}

async function handleInstagramComment(channel: ChannelRow, v: Record<string, unknown>) {
  const from = v.from as { id: string; username?: string } | undefined;
  if (!from || from.id === channel.externalId) return;
  const media = v.media as { id: string } | undefined;
  const commentId = String(v.id);
  const threadId = v.parent_id ? String(v.parent_id) : commentId;
  await ingestInbound({
    channel,
    kind: "COMMENT",
    threadExternalId: threadId,
    postExternalId: media?.id,
    subject: "Comment on your post",
    sender: { externalId: from.id, username: from.username, name: from.username ? `@${from.username}` : undefined },
    message: { externalId: commentId, body: String(v.text ?? ""), at: new Date() },
  });
}

// ─── Facebook Lead Ads ─────────────────────────────────────────────────

const FIELD_ALIASES: Record<string, "name" | "email" | "phone" | "company"> = {
  full_name: "name",
  name: "name",
  email: "email",
  work_email: "email",
  phone_number: "phone",
  phone: "phone",
  work_phone_number: "phone",
  company_name: "company",
};

async function handleLeadgen(channel: ChannelRow, v: Record<string, unknown>) {
  const leadgenId = String(v.leadgen_id);
  const token = channelToken(channel);
  const lead = await graph<{
    created_time: string;
    form_id?: string;
    ad_name?: string;
    campaign_name?: string;
    field_data: { name: string; values: string[] }[];
  }>(leadgenId, { token, params: { fields: "created_time,form_id,ad_name,campaign_name,field_data" } });

  const answers: Record<string, string> = {};
  const core: Partial<Record<"name" | "email" | "phone" | "company", string>> = {};
  let first = "";
  let last = "";
  for (const f of lead.field_data) {
    const val = f.values.join(", ");
    answers[f.name] = val;
    if (f.name === "first_name") first = val;
    else if (f.name === "last_name") last = val;
    else if (FIELD_ALIASES[f.name]) core[FIELD_ALIASES[f.name]!] = val;
  }
  core.name ||= [first, last].filter(Boolean).join(" ");

  let formName: string | undefined;
  if (lead.form_id) {
    try {
      formName = (await graph<{ name: string }>(lead.form_id, { token, params: { fields: "name" } })).name;
    } catch { /* optional */ }
  }

  const { contactId } = await resolveContact(channel, {
    externalId: `leadgen:${leadgenId}`,
    name: core.name || core.email || "Lead ad contact",
    phone: core.phone,
  });
  if (core.email || core.company) {
    await db.update(contacts).set({ email: core.email, company: core.company }).where(eq(contacts.id, contactId));
  }
  await createLead({
    contactId,
    phone: core.phone,
    title: formName ? `${formName}` : `Lead ad: ${lead.ad_name ?? lead.campaign_name ?? "Facebook"}`,
    source: "FACEBOOK_LEAD_AD",
    ownerId: await pickAssignee(),
    externalLeadId: leadgenId,
    formName,
    formAnswers: answers,
    note: `Submitted lead form${formName ? ` “${formName}”` : ""}${lead.campaign_name ? ` from campaign ${lead.campaign_name}` : ""}`,
  });
}

// ─── WhatsApp Cloud API ────────────────────────────────────────────────

type WaValue = {
  metadata: { phone_number_id: string; display_phone_number?: string };
  contacts?: { wa_id: string; profile?: { name?: string } }[];
  messages?: {
    from: string;
    id: string;
    timestamp: string;
    type: string;
    text?: { body: string };
    image?: { id: string; caption?: string };
    video?: { id: string; caption?: string };
    document?: { id: string; filename?: string; caption?: string };
    audio?: { id: string };
    button?: { text: string };
    interactive?: { button_reply?: { title: string }; list_reply?: { title: string } };
    location?: { latitude: number; longitude: number; name?: string };
    reaction?: { emoji: string };
  }[];
  statuses?: { id: string; status: "sent" | "delivered" | "read" | "failed"; errors?: { title?: string; message?: string }[] }[];
};

function waBody(m: NonNullable<WaValue["messages"]>[number]) {
  switch (m.type) {
    case "text": return m.text?.body ?? "";
    case "image": return m.image?.caption || "📷 Photo";
    case "video": return m.video?.caption || "🎬 Video";
    case "document": return m.document?.caption || `📎 ${m.document?.filename ?? "Document"}`;
    case "audio": return "🎤 Voice message";
    case "button": return m.button?.text ?? "";
    case "interactive": return m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "";
    case "location": return `📍 ${m.location?.name ?? `${m.location?.latitude}, ${m.location?.longitude}`}`;
    case "reaction": return `Reacted ${m.reaction?.emoji ?? ""}`;
    default: return `[${m.type}]`;
  }
}

async function handleWhatsApp(v: WaValue) {
  const channel = await findChannel("WHATSAPP", v.metadata.phone_number_id);
  if (!channel) return;

  for (const s of v.statuses ?? []) {
    const map = { sent: "SENT", delivered: "DELIVERED", read: "READ", failed: "FAILED" } as const;
    await updateMessageStatus(s.id, map[s.status], s.errors?.[0]?.message ?? s.errors?.[0]?.title);
  }

  for (const m of v.messages ?? []) {
    const profile = v.contacts?.find((c) => c.wa_id === m.from)?.profile;
    await ingestInbound({
      channel,
      kind: "MESSAGE",
      threadExternalId: m.from,
      sender: { externalId: m.from, name: profile?.name, phone: `+${m.from}` },
      message: { externalId: m.id, body: waBody(m), at: new Date(Number(m.timestamp) * 1000) },
    });
  }
}

// ─── Entry point ───────────────────────────────────────────────────────

export async function processWebhook(payload: WebhookPayload) {
  for (const entry of payload.entry ?? []) {
    if (payload.object === "whatsapp_business_account") {
      for (const c of entry.changes ?? []) if (c.field === "messages") await handleWhatsApp(c.value as unknown as WaValue);
      continue;
    }

    const platform: Platform = payload.object === "instagram" ? "INSTAGRAM" : "FACEBOOK";
    const channel = await findChannel(platform, entry.id);
    if (!channel) continue;

    for (const ev of entry.messaging ?? []) await handleMessaging(channel, entry.id, ev);
    for (const c of entry.changes ?? []) {
      if (platform === "FACEBOOK" && c.field === "feed") await handleFacebookFeed(channel, c.value);
      else if (platform === "FACEBOOK" && c.field === "leadgen") await handleLeadgen(channel, c.value);
      else if (platform === "INSTAGRAM" && c.field === "comments") await handleInstagramComment(channel, c.value);
    }
  }
}

export const _test = { waBody, mapAttachments };
