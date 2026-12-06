"use server";

import { and, desc, eq, isNull, ne, type SQL } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { channels, contacts, conversations, leads, messages, users, activities, pipelineStages } from "@/db/schema";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { noteChannelError } from "@/lib/channels";
import { markResponded } from "@/lib/inbox/ingest";
import { createLead } from "@/lib/leads";
import { describeGraphError } from "@/lib/meta/graph";
import { replyToComment, replyWindow, sendDirectMessage, sendWhatsAppTemplate } from "@/lib/meta/messaging";

/** Channels created by `db:seed --demo` don't talk to Meta. */
const isDemo = (c: { externalId: string }) => c.externalId.startsWith("demo-");

async function load(user: CurrentUser, conversationId: string) {
  const row = await db.query.conversations.findFirst({
    where: eq(conversations.id, conversationId),
    with: { channel: true },
  });
  if (!row) throw new Error("Conversation not found.");
  if (user.role === "AGENT" && row.assigneeId && row.assigneeId !== user.id) {
    throw new Error("This conversation is assigned to a teammate.");
  }
  return row;
}

export type SendState = { error?: string; ok?: number };

export async function sendReply(conversationId: string, _: SendState, form: FormData): Promise<SendState> {
  const user = await requireUser();
  const body = String(form.get("body") ?? "").trim();
  const internal = form.get("internal") === "on";
  if (!body) return { error: "Write a message first." };
  if (body.length > 4096) return { error: "Messages can be up to 4,096 characters." };

  const conv = await load(user, conversationId);
  const [msg] = await db
    .insert(messages)
    .values({ conversationId, direction: "OUTBOUND", body, internal, authorId: user.id, status: internal ? "SENT" : "QUEUED" })
    .returning();

  // Whoever answers an unassigned conversation owns it
  if (!conv.assigneeId) await db.update(conversations).set({ assigneeId: user.id }).where(eq(conversations.id, conversationId));

  if (internal) {
    revalidatePath(`/inbox/${conversationId}`);
    return { ok: Date.now() };
  }

  try {
    let externalId: string;
    if (isDemo(conv.channel)) {
      externalId = `demo-out-${msg!.id}`;
    } else if (conv.kind === "COMMENT") {
      // Replies go under the top-level comment (Instagram only allows one level of nesting)
      externalId = await replyToComment(conv.channel, conv.externalId, body);
    } else {
      const window = replyWindow(conv.channel.platform, conv.lastInboundAt);
      if (!window.open) throw new Error(window.reason);
      externalId = await sendDirectMessage(conv.channel, conv.externalId, body, window);
    }
    await db.update(messages).set({ externalId, status: "SENT" }).where(eq(messages.id, msg!.id));
    await markResponded(conversationId, new Date());
  } catch (err) {
    await noteChannelError(conv.channelId, err);
    const error = describeGraphError(err);
    await db.update(messages).set({ status: "FAILED", error }).where(eq(messages.id, msg!.id));
    revalidatePath(`/inbox/${conversationId}`);
    return { error };
  }

  revalidatePath(`/inbox/${conversationId}`);
  revalidatePath("/inbox");
  return { ok: Date.now() };
}

export async function sendTemplate(conversationId: string, name: string, language: string): Promise<SendState> {
  const user = await requireUser();
  const conv = await load(user, conversationId);
  if (conv.channel.platform !== "WHATSAPP") return { error: "Templates are only for WhatsApp." };
  try {
    const externalId = isDemo(conv.channel) ? `demo-tpl-${Date.now()}` : await sendWhatsAppTemplate(conv.channel, conv.externalId, name, language);
    await db.insert(messages).values({ conversationId, direction: "OUTBOUND", body: `Template: ${name}`, externalId, status: "SENT", authorId: user.id });
    await markResponded(conversationId, new Date());
  } catch (err) {
    return { error: describeGraphError(err) };
  }
  revalidatePath(`/inbox/${conversationId}`);
  return { ok: Date.now() };
}

export async function setConversationStatus(conversationId: string, status: "OPEN" | "PENDING" | "CLOSED") {
  const user = await requireUser();
  await load(user, conversationId);
  await db
    .update(conversations)
    .set({ status, ...(status === "CLOSED" ? { waitingSince: null, unread: 0 } : {}) })
    .where(eq(conversations.id, conversationId));
  revalidatePath("/inbox");
  revalidatePath(`/inbox/${conversationId}`);
}

export async function assignConversation(conversationId: string, assigneeId: string | null) {
  const user = await requireUser();
  await load(user, conversationId);
  if (user.role === "AGENT" && assigneeId && assigneeId !== user.id) throw new Error("Agents can only take conversations for themselves.");
  if (assigneeId) {
    const [u] = await db.select({ id: users.id }).from(users).where(and(eq(users.id, assigneeId), eq(users.active, true)));
    if (!u) throw new Error("That teammate isn't active.");
  }
  await db.update(conversations).set({ assigneeId }).where(eq(conversations.id, conversationId));
  revalidatePath(`/inbox/${conversationId}`);
}

export async function createLeadFromConversation(conversationId: string) {
  const user = await requireUser();
  const conv = await load(user, conversationId);
  const [open] = await db.select({ id: leads.id }).from(leads).where(and(eq(leads.contactId, conv.contactId), isNull(leads.closedAt))).limit(1);
  if (open) redirect(`/leads/${open.id}`);
  const lead = await createLead({
    contactId: conv.contactId,
    title: conv.kind === "COMMENT" ? "Enquiry from a comment" : "New enquiry",
    source: conv.channel.platform,
    ownerId: conv.assigneeId ?? user.id,
    createdById: user.id,
    note: `Created from the ${conv.channel.platform.toLowerCase()} inbox by ${user.name}`,
  });
  redirect(`/leads/${lead!.id}`);
}

export async function updateContactTags(contactId: string, tags: string[]) {
  await requireUser();
  await db.update(contacts).set({ tags, updatedAt: new Date() }).where(eq(contacts.id, contactId));
  revalidatePath("/inbox");
  revalidatePath("/inbox/[id]", "page");
  return { ok: true, tags };
}

export async function getBulkEligibleRecipients(filter: {
  channelId?: string;
  tag?: string;
  excludeSpam?: boolean;
}) {
  await requireUser();
  const where: (SQL | undefined)[] = [ne(conversations.status, "CLOSED")];

  if (filter.channelId && filter.channelId !== "ALL") {
    where.push(eq(conversations.channelId, filter.channelId));
  }

  const rows = await db
    .select({
      id: conversations.id,
      channelId: conversations.channelId,
      channelName: channels.name,
      platform: channels.platform,
      contactId: contacts.id,
      contactName: contacts.name,
      avatarUrl: contacts.avatarUrl,
      tags: contacts.tags,
      lastMessageAt: conversations.lastMessageAt,
    })
    .from(conversations)
    .innerJoin(channels, eq(channels.id, conversations.channelId))
    .innerJoin(contacts, eq(contacts.id, conversations.contactId))
    .where(and(...where))
    .orderBy(desc(conversations.lastMessageAt))
    .limit(200);

  let filtered = rows;
  if (filter.tag && filter.tag !== "ALL") {
    filtered = filtered.filter((r) => r.tags && r.tags.includes(filter.tag!));
  }
  if (filter.excludeSpam) {
    filtered = filtered.filter((r) => !r.tags || !r.tags.includes("Spam"));
  }

  return filtered;
}

export async function sendBulkAnnouncement({
  conversationIds,
  body,
}: {
  conversationIds: string[];
  body: string;
}) {
  const user = await requireUser();
  const text = body.trim();
  if (!text) throw new Error("Announcement message cannot be empty.");
  if (conversationIds.length === 0) throw new Error("No recipients selected.");

  let sentCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  for (const convId of conversationIds) {
    try {
      const conv = await db.query.conversations.findFirst({
        where: eq(conversations.id, convId),
        with: { channel: true },
      });
      if (!conv) {
        failedCount++;
        continue;
      }

      const [msg] = await db
        .insert(messages)
        .values({
          conversationId: conv.id,
          direction: "OUTBOUND",
          body: text,
          internal: false,
          authorId: user.id,
          status: "QUEUED",
        })
        .returning();

      if (isDemo(conv.channel)) {
        await db
          .update(messages)
          .set({ externalId: `demo-bulk-${msg!.id}`, status: "SENT" })
          .where(eq(messages.id, msg!.id));
        await markResponded(conv.id, new Date());
        sentCount++;
      } else if (conv.kind === "COMMENT") {
        const externalId = await replyToComment(conv.channel, conv.externalId, text);
        await db
          .update(messages)
          .set({ externalId, status: "SENT" })
          .where(eq(messages.id, msg!.id));
        await markResponded(conv.id, new Date());
        sentCount++;
      } else {
        const win = replyWindow(conv.channel.platform, conv.lastInboundAt);
        if (!win.open) {
          await db
            .update(messages)
            .set({ status: "FAILED", error: win.reason })
            .where(eq(messages.id, msg!.id));
          failedCount++;
          errors.push(`${conv.id}: ${win.reason}`);
          continue;
        }
        const externalId = await sendDirectMessage(conv.channel, conv.externalId, text, win);
        await db
          .update(messages)
          .set({ externalId, status: "SENT" })
          .where(eq(messages.id, msg!.id));
        await markResponded(conv.id, new Date());
        sentCount++;
      }
    } catch (err) {
      failedCount++;
      errors.push((err as Error).message);
    }
  }

  revalidatePath("/inbox");
  return { ok: true, sentCount, failedCount, errors };
}

// ─── Enrollment, Orders & Follow-ups ───────────────────────────────────

export async function scheduleFollowUp({
  conversationId,
  leadId,
  targetDate,
  note,
}: {
  conversationId: string;
  leadId?: string;
  targetDate: string;
  note?: string;
}) {
  const user = await requireUser();
  const conv = await load(user, conversationId);

  let targetLeadId = leadId;
  if (!targetLeadId) {
    const [open] = await db
      .select({ id: leads.id })
      .from(leads)
      .where(and(eq(leads.contactId, conv.contactId), isNull(leads.closedAt)))
      .limit(1);

    if (open) {
      targetLeadId = open.id;
    } else {
      const created = await createLead({
        contactId: conv.contactId,
        title: "Follow-up Enquiry",
        source: conv.channel.platform,
        ownerId: conv.assigneeId ?? user.id,
        createdById: user.id,
        note: note || "Scheduled follow-up",
      });
      targetLeadId = created?.id;
    }
  }

  if (!targetLeadId) throw new Error("Could not find or create lead.");

  const followUpDate = new Date(targetDate);
  await db
    .update(leads)
    .set({
      nextFollowUpAt: followUpDate,
      updatedAt: new Date(),
    })
    .where(eq(leads.id, targetLeadId));

  if (note) {
    await db.insert(activities).values({
      leadId: targetLeadId,
      userId: user.id,
      type: "FOLLOW_UP",
      body: `Follow-up set for ${followUpDate.toLocaleString()}: ${note}`,
    });
  }

  revalidatePath("/");
  revalidatePath("/inbox");
  revalidatePath(`/inbox/${conversationId}`);
  return { ok: true };
}

export async function saveEnrollmentOrder({
  conversationId,
  contactId,
  leadId,
  programTitle,
  category,
  studentName,
  grade,
  guardianName,
  phone,
  totalFee,
  discount = 0,
  paidAmount = 0,
  paymentMethod,
  trxId,
  deliveryAddress,
  notes,
  sendReceipt = true,
}: {
  conversationId: string;
  contactId: string;
  leadId?: string;
  programTitle: string;
  category: string;
  studentName: string;
  grade?: string;
  guardianName?: string;
  phone?: string;
  totalFee: number;
  discount?: number;
  paidAmount?: number;
  paymentMethod: string;
  trxId?: string;
  deliveryAddress?: string;
  notes?: string;
  sendReceipt?: boolean;
}) {
  const user = await requireUser();
  const conv = await load(user, conversationId);

  const finalAmount = Math.max(0, totalFee - (discount || 0));
  const dueAmount = Math.max(0, finalAmount - (paidAmount || 0));

  const wonStage = await db.query.pipelineStages.findFirst({
    where: eq(pipelineStages.kind, "WON"),
  });

  const formAnswers: Record<string, string> = {
    programTitle,
    category,
    studentName,
    grade: grade || "",
    guardianName: guardianName || "",
    phone: phone || "",
    totalFee: String(totalFee),
    discount: String(discount || 0),
    paidAmount: String(paidAmount || 0),
    dueAmount: String(dueAmount),
    paymentMethod,
    trxId: trxId || "",
    deliveryAddress: deliveryAddress || "",
    notes: notes || "",
    enrolledAt: new Date().toISOString(),
  };

  let activeLeadId = leadId;
  if (activeLeadId) {
    await db
      .update(leads)
      .set({
        title: `${programTitle} - ${studentName}`,
        value: finalAmount,
        stageId: wonStage?.id ?? undefined,
        formAnswers,
        updatedAt: new Date(),
      })
      .where(eq(leads.id, activeLeadId));
  } else {
    const [open] = await db
      .select({ id: leads.id })
      .from(leads)
      .where(and(eq(leads.contactId, contactId), isNull(leads.closedAt)))
      .limit(1);

    if (open) {
      activeLeadId = open.id;
      await db
        .update(leads)
        .set({
          title: `${programTitle} - ${studentName}`,
          value: finalAmount,
          stageId: wonStage?.id ?? undefined,
          formAnswers,
          updatedAt: new Date(),
        })
        .where(eq(leads.id, open.id));
    } else {
      const created = await createLead({
        contactId,
        title: `${programTitle} - ${studentName}`,
        source: conv.channel.platform,
        ownerId: conv.assigneeId ?? user.id,
        createdById: user.id,
        value: finalAmount,
        stageId: wonStage?.id,
        note: `Enrolled in ${programTitle}. Fee: ৳${finalAmount}, Paid: ৳${paidAmount}`,
      });
      activeLeadId = created?.id;
    }
  }

  const [existingContact] = await db
    .select({ tags: contacts.tags })
    .from(contacts)
    .where(eq(contacts.id, contactId));

  const currentTags = existingContact?.tags ?? [];
  const newTags = Array.from(new Set([...currentTags, "Enrolled", "Customer"]));
  await db
    .update(contacts)
    .set({ tags: newTags, phone: phone || undefined, updatedAt: new Date() })
    .where(eq(contacts.id, contactId));

  if (activeLeadId) {
    await db.insert(activities).values({
      leadId: activeLeadId,
      userId: user.id,
      type: "CREATED",
      body: `✅ Enrollment Confirmed: ${programTitle}\nStudent: ${studentName}\nPaid: ৳${paidAmount} via ${paymentMethod} (${trxId || "N/A"})\nDue: ৳${dueAmount}`,
    });
  }

  if (sendReceipt) {
    const isAdmission = category === "ADMISSION" || category === "COURSE" || category === "EXAM";
    const receiptLines = [
      isAdmission ? `🎓 ভর্তি নিশ্চিতকরণ রসিদ (Admission Receipt)` : `📦 অর্ডার নিশ্চিতকরণ রসিদ (Order Confirmation)`,
      `────────────────────────────`,
      `শিক্ষার্থী/গ্রাহক: ${studentName}`,
      grade ? `শ্রেণি/লেভেল: ${grade}` : null,
      guardianName ? `অভিভাবক: ${guardianName}` : null,
      `কোর্স/আইটেম: ${programTitle}`,
      `মোট ফি/মূল্য: ৳${totalFee.toLocaleString()}`,
      (discount || 0) > 0 ? `ছাড়: ৳${discount.toLocaleString()}` : null,
      `পরিশোধিত: ৳${(paidAmount || 0).toLocaleString()} (${paymentMethod}${trxId ? ` - TrxID: ${trxId}` : ""})`,
      `বকেয়া: ৳${dueAmount.toLocaleString()}`,
      deliveryAddress ? `ডেলিভারি ঠিকানা: ${deliveryAddress}` : null,
      `স্ট্যাটাস: সফলভাবে সম্পন্ন ✅`,
      `────────────────────────────`,
      isAdmission
        ? `আমাদের একাডেমিতে আপনাকে স্বাগতম! যেকোনো তথ্যের জন্য এখানে যোগাযোগ করুন।`
        : `আপনার অর্ডারের জন্য ধন্যবাদ! শীঘ্রই আপনার পার্সেল ডেলিভারি করা হবে।`,
    ].filter(Boolean) as string[];

    const receiptText = receiptLines.join("\n");

    const [msg] = await db
      .insert(messages)
      .values({
        conversationId,
        direction: "OUTBOUND",
        body: receiptText,
        internal: false,
        authorId: user.id,
        status: isDemo(conv.channel) ? "SENT" : "QUEUED",
        externalId: isDemo(conv.channel) ? `demo-receipt-${Date.now()}` : undefined,
      })
      .returning();

    if (!isDemo(conv.channel)) {
      try {
        const win = replyWindow(conv.channel.platform, conv.lastInboundAt);
        if (win.open) {
          const extId = await sendDirectMessage(conv.channel, conv.externalId, receiptText, win);
          await db.update(messages).set({ externalId: extId, status: "SENT" }).where(eq(messages.id, msg!.id));
        }
      } catch (err) {
        // ignore send error if window closed
      }
    }

    await markResponded(conversationId, new Date());
  }

  revalidatePath("/");
  revalidatePath("/inbox");
  revalidatePath(`/inbox/${conversationId}`);
  return { ok: true, leadId: activeLeadId };
}



