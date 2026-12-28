"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { activities, contacts, leads, pipelineStages, users, type LeadSource, type Priority } from "@/db/schema";
import { hasRole, requireRole, requireUser, type CurrentUser } from "@/lib/auth";
import { sourceLabel } from "@/lib/format";
import { createLeadDetailed, findLeadByNormalizedPhone, topPosition, upsertReInquiry } from "@/lib/leads";
import { formatBdLocalPhone, isValidBdPhone, normalizePhone } from "@/lib/phone";
import { formatDateTime, zonedToUtc } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveCallStatus, resolveNeedLabel } from "@/lib/workspace-types";

async function loadExistingLead(leadId: string) {
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId)).limit(1);
  if (!lead) throw new Error("Lead not found.");
  return lead;
}

async function loadLeadFor(user: CurrentUser, leadId: string) {
  const lead = await loadExistingLead(leadId);
  if (user.role === "AGENT" && lead.ownerId && lead.ownerId !== user.id) {
    throw new Error("This lead belongs to a teammate. Ask a manager to reassign it.");
  }
  return lead;
}

const log = (
  leadId: string,
  userId: string,
  type: (typeof activities.$inferInsert)["type"],
  body: string,
  meta?: Record<string, string>,
) => db.insert(activities).values({ leadId, userId, type, body, meta: meta ?? null });

export async function moveLead(leadId: string, stageId: string, lostReason?: string) {
  const user = await requireUser();
  const lead = await loadLeadFor(user, leadId);
  if (lead.stageId === stageId) return { ok: true };
  const [to] = await db.select().from(pipelineStages).where(eq(pipelineStages.id, stageId)).limit(1);
  const [from] = await db.select().from(pipelineStages).where(eq(pipelineStages.id, lead.stageId)).limit(1);
  if (!to) throw new Error("Stage not found.");

  await db
    .update(leads)
    .set({
      stageId,
      position: await topPosition(stageId),
      closedAt: to.kind === "OPEN" ? null : new Date(),
      lostReason: to.kind === "LOST" ? lostReason?.trim() || null : null,
      ownerId: lead.ownerId ?? user.id, // whoever works an unassigned lead picks it up
      updatedAt: new Date(),
    })
    .where(eq(leads.id, leadId));
  await log(leadId, user.id, "STAGE_CHANGE", `Moved from ${from?.name ?? "?"} to ${to.name}${to.kind === "LOST" && lostReason ? `: ${lostReason}` : ""}`);
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/");
  revalidatePath("/calendar");
  return { ok: true };
}

const leadForm = z.object({
  name: z.string().trim().optional().default(""),
  phone: z
    .string()
    .trim()
    .refine((v) => v.replace(/\D/g, "").length >= 6, "Enter a valid phone number."),
  email: z.string().trim().email("That email doesn't look right.").optional().or(z.literal("")),
  title: z.string().trim().optional().default(""),
  value: z.coerce.number().int().min(0).optional().or(z.literal("")),
  source: z.enum(["FACEBOOK", "INSTAGRAM", "WHATSAPP", "FACEBOOK_LEAD_AD", "WEBSITE", "REFERRAL", "MANUAL"]),
  stageId: z.string().min(1),
  ownerId: z.string().optional().default(""),
  assignToMe: z.string().optional().default(""),
  need: z.string().optional().default(""),
  note: z.string().trim().optional().default(""),
  stayOpen: z.string().optional().default(""),
});

export type FormState = {
  error?: string;
  ok?: boolean;
  leadId?: string;
  duplicateLeadId?: string;
  savedAt?: number;
  stayOpen?: boolean;
};

export async function createManualLead(_: FormState, form: FormData): Promise<FormState> {
  const [user, ws] = await Promise.all([requireUser(), getWorkspaceConfig()]);
  const parsed = leadForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const d = parsed.data;

  const normalized = normalizePhone(d.phone);
  if (!normalized || normalized.length < 6) {
    return { error: "Enter a valid phone number." };
  }
  if (ws.require11DigitPhone && !isValidBdPhone(d.phone)) {
    return { error: "Phone number must be a valid 11-digit Bangladeshi number (e.g. 01712345678 or +8801712345678)." };
  }

  const displayPhone = formatBdLocalPhone(d.phone);
  const userNote = d.note
    ? `Collected from ${sourceLabel[d.source]} by ${user.name}: ${d.note}`
    : `Collected from ${sourceLabel[d.source]} by ${user.name}`;

  // Check duplicate by normalized_phone before creating contact or lead
  const existing = await findLeadByNormalizedPhone(normalized);
  if (existing) {
    await upsertReInquiry(existing, {
      source: d.source,
      note: d.note ? `${d.note} (by ${user.name})` : `attempted by ${user.name}`,
      userId: user.id,
    });
    revalidatePath("/leads");
    revalidatePath(`/leads/${existing.lead.id}`);
    revalidatePath("/");
    return {
      error: `Lead already exists under ${existing.ownerName} in ${existing.stageName}`,
      duplicateLeadId: existing.lead.id,
      savedAt: Date.now(),
    };
  }

  const contactName = d.name || displayPhone;
  const dealTitle =
    d.title || (d.need ? resolveNeedLabel(d.need, "en", ws.needs) : `${sourceLabel[d.source]} Lead`);

  let ownerId: string | null = null;
  if (d.assignToMe === "on" && (ws.allowSelfEscalation || hasRole(user, "MANAGER"))) {
    ownerId = user.id;
  } else if (hasRole(user, "MANAGER") && d.ownerId) {
    ownerId = d.ownerId;
  }

  const [existingContact] = await db
    .select({ id: contacts.id })
    .from(contacts)
    .where(eq(contacts.normalizedPhone, normalized))
    .limit(1);

  const contactId = existingContact
    ? existingContact.id
    : (
        await db
          .insert(contacts)
          .values({
            name: contactName,
            phone: displayPhone,
            normalizedPhone: normalized,
            email: d.email || null,
          })
          .returning({ id: contacts.id })
      )[0]!.id;

  const res = await createLeadDetailed({
    contactId,
    phone: displayPhone,
    normalizedPhone: normalized,
    title: dealTitle,
    source: d.source,
    stageId: d.stageId,
    value: d.value === "" || d.value === undefined ? null : d.value,
    ownerId,
    need: d.need || null,
    createdById: user.id,
    note: userNote,
  });

  if (res?.duplicate) {
    revalidatePath("/leads");
    revalidatePath(`/leads/${res.lead.id}`);
    revalidatePath("/");
    return {
      error: `Lead already exists under ${res.existingAssignee} in ${res.existingStage}`,
      duplicateLeadId: res.lead.id,
      savedAt: Date.now(),
    };
  }

  revalidatePath("/leads");
  revalidatePath("/");
  return {
    ok: true,
    leadId: res!.lead.id,
    savedAt: Date.now(),
    stayOpen: d.stayOpen === "1",
  };
}

export async function claimLead(leadId: string): Promise<FormState> {
  const [user, ws] = await Promise.all([requireUser(), getWorkspaceConfig()]);
  if (!ws.allowSelfEscalation && !hasRole(user, "MANAGER")) {
    return { error: "Self-escalation is disabled by the admin." };
  }
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId)).limit(1);
  if (!lead) return { error: "Lead not found." };
  if (lead.ownerId === user.id) {
    return { ok: true, savedAt: Date.now() };
  }
  if (lead.ownerId && !hasRole(user, "MANAGER")) {
    return { error: "This lead has already been assigned to another teammate." };
  }

  await db
    .update(leads)
    .set({ ownerId: user.id, updatedAt: new Date() })
    .where(eq(leads.id, leadId));

  await log(leadId, user.id, "ASSIGNED", `Assigned to ${user.name} (Assign to me)`, {
    escalatedTo: user.id,
  });

  revalidatePath("/");
  revalidatePath("/leads");
  revalidatePath("/calendar");
  revalidatePath(`/leads/${leadId}`);
  return { ok: true, savedAt: Date.now() };
}

function parseSourceText(raw: string | undefined, fallback: LeadSource): LeadSource {
  const s = (raw ?? "").trim().toLowerCase();
  if (!s) return fallback;
  if (s.includes("fb") || s.includes("facebook") || s.includes("ফেসবুক")) return "FACEBOOK";
  if (s.includes("wa") || s.includes("whatsapp") || s.includes("হোয়াটস") || s.includes("হোয়াটস")) return "WHATSAPP";
  if (s.includes("ig") || s.includes("insta") || s.includes("ইনস্টা")) return "INSTAGRAM";
  if (s.includes("web") || s.includes("site") || s.includes("ওয়েব") || s.includes("ওয়েব")) return "WEBSITE";
  if (s.includes("ref") || s.includes("রেফার")) return "REFERRAL";
  if (s.includes("phone") || s.includes("call") || s.includes("direct") || s.includes("manual") || s.includes("ফোন")) return "MANUAL";
  return fallback;
}

export async function bulkImportLeads(input: {
  rows: {
    phone: string;
    name?: string;
    source?: string;
    need?: string;
    title?: string;
    note?: string;
  }[];
  defaultSource: LeadSource;
  defaultStageId: string;
  defaultNeed?: string;
  ownerId?: string;
  assignToMe?: boolean;
}) {
  const [user, ws] = await Promise.all([requireUser(), getWorkspaceConfig()]);
  if (!input.rows.length) {
    return { ok: false, importedCount: 0, skippedCount: 0, errors: ["No rows provided."] };
  }

  let finalOwnerId: string | null = null;
  if (input.assignToMe && (ws.allowSelfEscalation || hasRole(user, "MANAGER"))) {
    finalOwnerId = user.id;
  } else if (hasRole(user, "MANAGER") && input.ownerId) {
    finalOwnerId = input.ownerId;
  }

  let importedCount = 0;
  let duplicateCount = 0;
  let skippedCount = 0;
  const errors: string[] = [];
  const duplicates: { row: number; phone: string; leadId: string; assignee: string; stage: string }[] = [];

  for (let idx = 0; idx < input.rows.length; idx++) {
    const row = input.rows[idx]!;
    const normalized = normalizePhone(row.phone);

    if (ws.require11DigitPhone && !isValidBdPhone(row.phone)) {
      skippedCount++;
      errors.push(`Row ${idx + 1} (${row.phone || "empty"}): Must be an 11-digit BD number (017... / +88017...).`);
      continue;
    }
    if (!ws.require11DigitPhone && (!normalized || normalized.length < 6)) {
      skippedCount++;
      errors.push(`Row ${idx + 1} (${row.phone || "empty"}): Invalid phone number.`);
      continue;
    }

    const displayPhone = formatBdLocalPhone(row.phone);
    const src = parseSourceText(row.source, input.defaultSource);

    // Match need by id, English label, or Bengali label
    let matchedNeed: string | null = input.defaultNeed || null;
    if (row.need?.trim()) {
      const needle = row.need.trim().toLowerCase();
      const found = ws.needs.find(
        (n) =>
          n.id.toLowerCase() === needle ||
          n.labelEn.toLowerCase() === needle ||
          n.labelBn.toLowerCase() === needle,
      );
      matchedNeed = found ? found.id : row.need.trim();
    }

    const existing = await findLeadByNormalizedPhone(normalized);
    if (existing) {
      await upsertReInquiry(existing, {
        source: src,
        note: row.note?.trim() ? `Bulk import by ${user.name}: ${row.note.trim()}` : `Bulk import by ${user.name}`,
        userId: user.id,
      });
      duplicateCount++;
      duplicates.push({
        row: idx + 1,
        phone: displayPhone,
        leadId: existing.lead.id,
        assignee: existing.ownerName,
        stage: existing.stageName,
      });
      continue;
    }

    const contactName = row.name?.trim() || displayPhone;
    const dealTitle =
      row.title?.trim() ||
      (matchedNeed ? resolveNeedLabel(matchedNeed, "en", ws.needs) : `${sourceLabel[src]} Lead`);

    const [existingContact] = await db
      .select({ id: contacts.id })
      .from(contacts)
      .where(eq(contacts.normalizedPhone, normalized!))
      .limit(1);

    const contactId = existingContact
      ? existingContact.id
      : (
          await db
            .insert(contacts)
            .values({ name: contactName, phone: displayPhone, normalizedPhone: normalized })
            .returning({ id: contacts.id })
        )[0]!.id;

    const res = await createLeadDetailed({
      contactId,
      phone: displayPhone,
      normalizedPhone: normalized,
      title: dealTitle,
      source: src,
      stageId: input.defaultStageId,
      ownerId: finalOwnerId,
      need: matchedNeed,
      createdById: user.id,
      note: row.note?.trim()
        ? `Bulk imported (${sourceLabel[src]}) by ${user.name}: ${row.note.trim()}`
        : `Bulk imported (${sourceLabel[src]}) by ${user.name}`,
    });

    if (res?.duplicate) {
      duplicateCount++;
      duplicates.push({
        row: idx + 1,
        phone: displayPhone,
        leadId: res.lead.id,
        assignee: res.existingAssignee,
        stage: res.existingStage,
      });
      continue;
    }

    importedCount++;
  }

  revalidatePath("/leads");
  revalidatePath("/");
  return {
    ok: true,
    importedCount,
    duplicateCount,
    skippedCount,
    duplicates: duplicates.slice(0, 15),
    errors: errors.slice(0, 15),
  };
}

const updateForm = z.object({
  title: z.string().trim().min(1),
  value: z.string().trim(),
  temperature: z.enum(["HOT", "WARM", "COLD"]),
  ownerId: z.string(),
  nextFollowUpAt: z.string(),
});

export async function updateLead(leadId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const lead = await loadLeadFor(user, leadId);
  const parsed = updateForm.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Check the highlighted fields." };
  const d = parsed.data;

  const ownerId = hasRole(user, "MANAGER") ? d.ownerId || null : lead.ownerId ?? user.id;
  const followUp = d.nextFollowUpAt ? zonedToUtc(d.nextFollowUpAt) : null;
  const value = d.value === "" ? null : Math.max(0, Math.round(Number(d.value.replace(/[^\d.]/g, ""))));

  await db
    .update(leads)
    .set({ title: d.title, value: Number.isFinite(value) ? value : null, temperature: d.temperature, ownerId, nextFollowUpAt: followUp, updatedAt: new Date() })
    .where(eq(leads.id, leadId));

  if (ownerId !== lead.ownerId) {
    const [o] = ownerId ? await db.select({ name: users.name }).from(users).where(eq(users.id, ownerId)) : [];
    await log(leadId, user.id, "ASSIGNED", o ? `Assigned to ${o.name}` : "Unassigned");
  }
  if (followUp?.getTime() !== lead.nextFollowUpAt?.getTime() && followUp) {
    await log(leadId, user.id, "FOLLOW_UP", `Follow-up set for ${formatDateTime(followUp)}`);
  }
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
  revalidatePath("/");
  revalidatePath("/calendar");
  return { ok: true };
}

export async function addActivity(leadId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const lead = await loadExistingLead(leadId);
  const body = String(form.get("body") ?? "").trim();
  const type = z.enum(["NOTE", "CALL", "MEETING"]).catch("NOTE").parse(form.get("type"));
  if (!body) return { error: "Write something first." };

  const isTeamNote = Boolean(lead.ownerId && lead.ownerId !== user.id);
  await log(leadId, user.id, type, body, isTeamNote ? { isTeamNote: "true" } : undefined);

  const now = new Date();
  await db
    .update(leads)
    .set(type !== "NOTE" ? { lastContactAt: now, updatedAt: now } : { updatedAt: now })
    .where(eq(leads.id, leadId));

  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
  revalidatePath("/calendar");
  revalidatePath("/");
  return { ok: true, savedAt: Date.now() };
}

export async function updateContact(contactId: string, leadId: string, _: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  await loadLeadFor(user, leadId);
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Name can't be empty."),
      phone: z.string().trim(),
      email: z.string().trim().email("That email doesn't look right.").or(z.literal("")),
      company: z.string().trim(),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const d = parsed.data;
  const normalized = normalizePhone(d.phone);
  if (normalized) {
    const existing = await findLeadByNormalizedPhone(normalized);
    if (existing && existing.lead.id !== leadId) {
      return {
        error: `Lead already exists under ${existing.ownerName} in ${existing.stageName}`,
        duplicateLeadId: existing.lead.id,
      };
    }
  }
  const displayPhone = d.phone ? formatBdLocalPhone(d.phone) : null;
  await db
    .update(contacts)
    .set({
      name: d.name,
      phone: displayPhone,
      normalizedPhone: normalized,
      email: d.email || null,
      company: d.company || null,
      updatedAt: new Date(),
    })
    .where(eq(contacts.id, contactId));
  await db
    .update(leads)
    .set({ normalizedPhone: normalized, updatedAt: new Date() })
    .where(eq(leads.id, leadId));
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/leads");
  revalidatePath("/calendar");
  revalidatePath("/");
  return { ok: true, savedAt: Date.now() };
}

export async function deleteLead(leadId: string) {
  await requireRole("MANAGER");
  await db.delete(leads).where(and(eq(leads.id, leadId)));
  revalidatePath("/leads");
  revalidatePath("/");
  revalidatePath("/calendar");
  redirect("/leads");
}

const callLogSchema = z.object({
  need: z.string().trim().optional().default(""),
  customNeed: z.string().trim().optional().default(""),
  callStatus: z.string().trim().min(1, "Select an interest / call status."),
  note: z.string().trim().optional().default(""),
  nextFollowUpAt: z.string().trim().optional().default(""),
  escalateToId: z.string().trim().optional().default(""),
  assignToMe: z.string().trim().optional().default(""),
});

export async function logLeadCall(leadId: string, _: FormState, form: FormData): Promise<FormState> {
  const [user, ws] = await Promise.all([requireUser(), getWorkspaceConfig()]);
  const lead = await loadLeadFor(user, leadId);

  const parsed = callLogSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const d = parsed.data;

  const finalNeed =
    d.need === "OTHER" && d.customNeed
      ? d.customNeed
      : d.need || lead.need || "";

  const statusOpt = resolveCallStatus(d.callStatus, ws.callStatuses);
  const followUp = d.nextFollowUpAt ? zonedToUtc(d.nextFollowUpAt) : null;
  const canAssign = hasRole(user, "MANAGER");
  const wantAssignToMe = d.assignToMe === "1" || d.assignToMe === "on";
  const newOwnerId = canAssign
    ? d.escalateToId || null
    : lead.ownerId ?? ((wantAssignToMe && ws.allowSelfEscalation) || ws.autoAssignOnCall ? user.id : null);

  const updatePatch: Partial<typeof leads.$inferInsert> = {
    need: finalNeed || null,
    callStatus: d.callStatus,
    lastContactAt: new Date(),
    updatedAt: new Date(),
    ownerId: newOwnerId,
  };

  if (statusOpt) {
    updatePatch.temperature = statusOpt.suggestedTemp;
  }
  updatePatch.nextFollowUpAt = followUp;

  await db.update(leads).set(updatePatch).where(eq(leads.id, leadId));

  const needText = finalNeed ? resolveNeedLabel(finalNeed, "en", ws.needs) : "";
  const statusText = statusOpt ? statusOpt.labelEn : d.callStatus;
  const summaryParts = [
    `Status: ${statusText}`,
    needText ? `Need: ${needText}` : null,
    followUp ? `Follow-up: ${formatDateTime(followUp)}` : null,
  ].filter(Boolean);

  const activityBody = d.note
    ? `${d.note}\n\n[${summaryParts.join(" · ")}]`
    : summaryParts.join(" · ");

  await log(leadId, user.id, "CALL", activityBody, {
    need: finalNeed,
    callStatus: d.callStatus,
    followUpAt: followUp ? followUp.toISOString() : "",
  });

  if (newOwnerId !== lead.ownerId) {
    const [o] = newOwnerId
      ? await db.select({ name: users.name }).from(users).where(eq(users.id, newOwnerId))
      : [];
    await log(
      leadId,
      user.id,
      "ASSIGNED",
      o
        ? canAssign
          ? `Assigned to ${o.name} for follow-up`
          : `Assigned to ${o.name} (Assign to me)`
        : "Unassigned",
      newOwnerId ? { escalatedTo: newOwnerId } : undefined,
    );
  }

  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  return { ok: true, savedAt: Date.now() };
}

export async function escalateLead(
  leadId: string,
  ownerId: string | null,
  note?: string,
  nextFollowUpAt?: string,
): Promise<FormState> {
  const user = await requireRole("MANAGER");
  const lead = await loadLeadFor(user, leadId);

  const cleanOwnerId = ownerId?.trim() || null;
  const [o] = cleanOwnerId
    ? await db
        .select({ name: users.name })
        .from(users)
        .where(and(eq(users.id, cleanOwnerId), eq(users.active, true)))
        .limit(1)
    : [];

  if (cleanOwnerId && !o) {
    return { error: "Selected employee was not found or is inactive." };
  }

  const followUp =
    nextFollowUpAt === undefined
      ? lead.nextFollowUpAt
      : nextFollowUpAt.trim()
      ? zonedToUtc(nextFollowUpAt.trim())
      : null;

  await db
    .update(leads)
    .set({
      ownerId: cleanOwnerId,
      nextFollowUpAt: followUp ?? null,
      updatedAt: new Date(),
    })
    .where(eq(leads.id, leadId));

  const msg = [
    o ? `Assigned to ${o.name} for follow-up` : "Unassigned",
    followUp ? `Follow-up: ${formatDateTime(followUp)}` : null,
    note?.trim() ? `Note: ${note.trim()}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  await log(leadId, user.id, "ASSIGNED", msg, {
    escalatedTo: cleanOwnerId ?? "",
    followUpAt: followUp ? followUp.toISOString() : "",
  });

  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  return { ok: true, savedAt: Date.now() };
}

export async function updateLeadPriority(leadId: string, priority: Priority): Promise<FormState> {
  const parsed = z.enum(["LOW", "MEDIUM", "HIGH"]).safeParse(priority);
  if (!parsed.success) return { error: "Invalid priority value." };

  const user = await requireUser();
  const lead = await loadLeadFor(user, leadId);
  if (lead.priority === parsed.data) return { ok: true, savedAt: Date.now() };

  await db
    .update(leads)
    .set({ priority: parsed.data, updatedAt: new Date() })
    .where(eq(leads.id, leadId));

  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  revalidatePath("/");
  revalidatePath("/calendar");
  return { ok: true, savedAt: Date.now() };
}
