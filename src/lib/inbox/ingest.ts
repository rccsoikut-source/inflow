import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  contactIdentities,
  contacts,
  conversations,
  leads,
  messages,
  type Attachment,
  type LeadSource,
} from "@/db/schema";
import type { ChannelRow } from "@/lib/channels";
import { createLead, pickAssignee } from "@/lib/leads";
import { formatBdLocalPhone, normalizePhone } from "@/lib/phone";

type Sender = { externalId: string; name?: string; username?: string; avatarUrl?: string; phone?: string };

const leadSourceFor: Record<ChannelRow["platform"], LeadSource> = {
  FACEBOOK: "FACEBOOK",
  INSTAGRAM: "INSTAGRAM",
  WHATSAPP: "WHATSAPP",
};

/** Find or create the contact behind a platform identity. */
export async function resolveContact(channel: ChannelRow, sender: Sender) {
  const [existing] = await db
    .select({ contactId: contactIdentities.contactId })
    .from(contactIdentities)
    .where(and(eq(contactIdentities.channelId, channel.id), eq(contactIdentities.externalId, sender.externalId)))
    .limit(1);
  if (existing) {
    // fill in a better name if we only had a placeholder
    if (sender.name) {
      await db
        .update(contacts)
        .set({ name: sender.name, avatarUrl: sender.avatarUrl ?? sql`${contacts.avatarUrl}`, updatedAt: new Date() })
        .where(and(eq(contacts.id, existing.contactId), sql`${contacts.name} like 'Unknown %'`));
    }
    return { contactId: existing.contactId, isNew: false };
  }

  // WhatsApp ids are phone numbers → normalize and merge with a contact that already has this phone
  const normalized = normalizePhone(sender.phone);
  let contactId: string | undefined;
  if (normalized || sender.phone) {
    const [byPhone] = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(
        normalized && sender.phone
          ? sql`(${contacts.normalizedPhone} = ${normalized} OR ${contacts.phone} = ${sender.phone})`
          : normalized
          ? eq(contacts.normalizedPhone, normalized)
          : eq(contacts.phone, sender.phone!),
      )
      .limit(1);
    contactId = byPhone?.id;
  }
  let isNew = false;
  if (!contactId) {
    const [c] = await db
      .insert(contacts)
      .values({
        name: sender.name || (sender.username ? `@${sender.username}` : `Unknown ${channel.platform.toLowerCase()} user`),
        phone: sender.phone ? formatBdLocalPhone(sender.phone) : undefined,
        normalizedPhone: normalized,
        avatarUrl: sender.avatarUrl,
      })
      .returning({ id: contacts.id });
    contactId = c!.id;
    isNew = true;
  }
  await db
    .insert(contactIdentities)
    .values({ contactId, channelId: channel.id, platform: channel.platform, externalId: sender.externalId, username: sender.username })
    .onConflictDoNothing();
  return { contactId, isNew };
}

export async function ingestInbound(input: {
  channel: ChannelRow;
  kind: "MESSAGE" | "COMMENT";
  threadExternalId: string;
  sender: Sender;
  message: { externalId: string; body: string; attachments?: Attachment[]; at: Date };
  postExternalId?: string;
  subject?: string;
}) {
  const { channel, kind, sender, message } = input;

  // Webhooks are retried by Meta – ignore anything we've already stored.
  const [dupe] = await db.select({ id: messages.id }).from(messages).where(eq(messages.externalId, message.externalId)).limit(1);
  if (dupe) return { duplicate: true as const };

  const { contactId, isNew } = await resolveContact(channel, sender);

  let [conv] = await db
    .select()
    .from(conversations)
    .where(and(eq(conversations.channelId, channel.id), eq(conversations.kind, kind), eq(conversations.externalId, input.threadExternalId)))
    .limit(1);

  if (!conv) {
    [conv] = await db
      .insert(conversations)
      .values({
        channelId: channel.id,
        contactId,
        kind,
        externalId: input.threadExternalId,
        postExternalId: input.postExternalId,
        subject: input.subject,
        assigneeId: await pickAssignee(),
        lastMessageAt: message.at,
        lastInboundAt: message.at,
        waitingSince: message.at,
        unread: 1,
      })
      .onConflictDoNothing()
      .returning();
    if (!conv) {
      // lost a race with a parallel webhook – re-read
      [conv] = await db
        .select()
        .from(conversations)
        .where(and(eq(conversations.channelId, channel.id), eq(conversations.kind, kind), eq(conversations.externalId, input.threadExternalId)))
        .limit(1);
    }
  } else {
    await db
      .update(conversations)
      .set({
        unread: sql`${conversations.unread} + 1`,
        lastMessageAt: message.at,
        lastInboundAt: message.at,
        waitingSince: sql`coalesce(${conversations.waitingSince}, ${message.at.toISOString()}::timestamptz)`,
        status: "OPEN",
      })
      .where(eq(conversations.id, conv.id));
  }

  const inserted = await db
    .insert(messages)
    .values({
      conversationId: conv!.id,
      direction: "INBOUND",
      body: message.body,
      attachments: message.attachments?.length ? message.attachments : null,
      externalId: message.externalId,
      status: "RECEIVED",
      createdAt: message.at,
    })
    .onConflictDoNothing()
    .returning({ id: messages.id });

  // Every new person who DMs you becomes a lead; comments don't (too noisy).
  if (isNew && kind === "MESSAGE") {
    await createLead({
      contactId,
      phone: sender.phone,
      title: `New enquiry via ${channel.platform === "FACEBOOK" ? "Messenger" : channel.platform === "INSTAGRAM" ? "Instagram" : "WhatsApp"}`,
      source: leadSourceFor[channel.platform],
      ownerId: conv!.assigneeId,
      note: `Started a conversation: “${message.body.slice(0, 140)}”`,
    });
  } else {
    await db
      .update(leads)
      .set({ lastContactAt: message.at, updatedAt: message.at })
      .where(and(eq(leads.contactId, contactId), sql`${leads.closedAt} is null`));
  }

  return { duplicate: false as const, conversationId: conv!.id, messageId: inserted[0]?.id };
}

/** A message sent from outside Inflow (e.g. Meta Business Suite) – keep the thread complete. */
export async function ingestEcho(input: {
  channel: ChannelRow;
  recipientExternalId: string;
  message: { externalId: string; body: string; attachments?: Attachment[]; at: Date };
}) {
  const [exists] = await db.select({ id: messages.id }).from(messages).where(eq(messages.externalId, input.message.externalId)).limit(1);
  if (exists) return;
  const [conv] = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.channelId, input.channel.id),
        eq(conversations.kind, "MESSAGE"),
        eq(conversations.externalId, input.recipientExternalId),
      ),
    )
    .limit(1);
  if (!conv) return;
  await db.insert(messages).values({
    conversationId: conv.id,
    direction: "OUTBOUND",
    body: input.message.body,
    attachments: input.message.attachments?.length ? input.message.attachments : null,
    externalId: input.message.externalId,
    status: "SENT",
    createdAt: input.message.at,
  }).onConflictDoNothing();
  await markResponded(conv.id, input.message.at);
}

export async function markResponded(conversationId: string, at: Date) {
  await db
    .update(conversations)
    .set({
      waitingSince: null,
      lastMessageAt: at,
      firstResponseAt: sql`coalesce(${conversations.firstResponseAt}, ${at.toISOString()}::timestamptz)`,
    })
    .where(eq(conversations.id, conversationId));
}

const statusRank = { QUEUED: 0, SENT: 1, DELIVERED: 2, READ: 3, FAILED: 4, RECEIVED: -1 } as const;

export async function updateMessageStatus(externalId: string, status: "SENT" | "DELIVERED" | "READ" | "FAILED", error?: string) {
  const allowed = (Object.keys(statusRank) as (keyof typeof statusRank)[]).filter(
    (s) => s !== "RECEIVED" && statusRank[s] < statusRank[status],
  );
  await db
    .update(messages)
    .set({ status, error: error ?? null })
    .where(and(eq(messages.externalId, externalId), inArray(messages.status, allowed)));
}
