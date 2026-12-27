import "server-only";
import { and, asc, count, eq, inArray, min, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities, conversations, leads, pipelineStages, users, type LeadSource } from "@/db/schema";
import { sourceLabel } from "./format";
import { normalizePhone } from "./phone";
import { formatDateTime } from "./time";

export async function firstOpenStageId() {
  const [s] = await db
    .select({ id: pipelineStages.id })
    .from(pipelineStages)
    .where(eq(pipelineStages.kind, "OPEN"))
    .orderBy(asc(pipelineStages.position))
    .limit(1);
  if (!s) throw new Error("Create at least one open pipeline stage in Settings.");
  return s.id;
}

/** Position that places a card at the top of a column. */
export async function topPosition(stageId: string) {
  const [r] = await db.select({ p: min(leads.position) }).from(leads).where(eq(leads.stageId, stageId));
  return (r?.p ?? 1024) - 1024;
}

/** Round-robin by load: the active teammate with the fewest open conversations. */
export async function pickAssignee(): Promise<string | null> {
  const load = db
    .select({ assigneeId: conversations.assigneeId, n: count().as("n") })
    .from(conversations)
    .where(eq(conversations.status, "OPEN"))
    .groupBy(conversations.assigneeId)
    .as("load");
  const [u] = await db
    .select({ id: users.id })
    .from(users)
    .leftJoin(load, eq(load.assigneeId, users.id))
    .where(and(eq(users.active, true), inArray(users.role, ["AGENT", "MANAGER"])))
    .orderBy(sql`coalesce(${load.n}, 0) asc`, asc(users.createdAt))
    .limit(1);
  return u?.id ?? null;
}

export type ExistingLeadMatch = {
  lead: typeof leads.$inferSelect;
  ownerName: string;
  stageName: string;
};

export async function findLeadByNormalizedPhone(
  normalizedPhone: string | null | undefined,
): Promise<ExistingLeadMatch | null> {
  if (!normalizedPhone) return null;
  const [row] = await db
    .select({
      lead: leads,
      ownerName: users.name,
      stageName: pipelineStages.name,
    })
    .from(leads)
    .innerJoin(pipelineStages, eq(pipelineStages.id, leads.stageId))
    .leftJoin(users, eq(users.id, leads.ownerId))
    .where(eq(leads.normalizedPhone, normalizedPhone))
    .limit(1);

  if (!row) return null;
  return {
    lead: row.lead,
    ownerName: row.ownerName ?? "Unassigned",
    stageName: row.stageName,
  };
}

export async function upsertReInquiry(
  existing: ExistingLeadMatch,
  input: { source: LeadSource; note?: string; userId?: string | null },
) {
  const now = new Date();
  const baseMsg = `Re-inquired via ${sourceLabel[input.source]} on ${formatDateTime(now)}`;
  const body = input.note?.trim() ? `${baseMsg} — ${input.note.trim()}` : baseMsg;

  await db
    .update(leads)
    .set({ updatedAt: now, lastContactAt: now })
    .where(eq(leads.id, existing.lead.id));

  await db.insert(activities).values({
    leadId: existing.lead.id,
    userId: input.userId ?? null,
    type: "NOTE",
    body,
  });

  return existing;
}

export type CreateLeadResult = {
  lead: typeof leads.$inferSelect;
  duplicate: boolean;
  existingAssignee: string;
  existingStage: string;
};

export async function createLeadDetailed(input: {
  contactId: string;
  title: string;
  source: LeadSource;
  ownerId?: string | null;
  value?: number | null;
  stageId?: string;
  temperature?: "HOT" | "WARM" | "COLD";
  externalLeadId?: string;
  formName?: string;
  formAnswers?: Record<string, string>;
  need?: string | null;
  createdById?: string | null;
  note?: string;
  phone?: string | null;
  normalizedPhone?: string | null;
}): Promise<CreateLeadResult | null> {
  let norm = normalizePhone(input.normalizedPhone ?? input.phone);
  if (!norm) {
    const [c] = await db.query.contacts.findMany({
      where: (t, { eq: eqCol }) => eqCol(t.id, input.contactId),
      columns: { normalizedPhone: true, phone: true },
      limit: 1,
    });
    norm = c?.normalizedPhone ?? normalizePhone(c?.phone);
  }

  if (norm) {
    const existing = await findLeadByNormalizedPhone(norm);
    if (existing) {
      await upsertReInquiry(existing, {
        source: input.source,
        note: input.note,
        userId: input.createdById,
      });
      return {
        lead: existing.lead,
        duplicate: true,
        existingAssignee: existing.ownerName,
        existingStage: existing.stageName,
      };
    }
  }

  const stageId = input.stageId ?? (await firstOpenStageId());

  try {
    const [lead] = await db
      .insert(leads)
      .values({
        contactId: input.contactId,
        title: input.title,
        source: input.source,
        ownerId: input.ownerId ?? null,
        value: input.value ?? null,
        stageId,
        temperature: input.temperature ?? (input.source === "FACEBOOK_LEAD_AD" ? "HOT" : "WARM"),
        position: await topPosition(stageId),
        externalLeadId: input.externalLeadId,
        formName: input.formName,
        formAnswers: input.formAnswers,
        need: input.need ?? null,
        normalizedPhone: norm,
        lastContactAt: new Date(),
      })
      .onConflictDoNothing({ target: leads.externalLeadId })
      .returning();

    if (!lead) return null; // duplicate lead-ad delivery

    await db.insert(activities).values({
      leadId: lead.id,
      userId: input.createdById ?? null,
      type: "CREATED",
      body: input.note ?? "Lead created",
    });

    const [stage] = await db
      .select({ name: pipelineStages.name })
      .from(pipelineStages)
      .where(eq(pipelineStages.id, stageId))
      .limit(1);
    const [owner] = lead.ownerId
      ? await db.select({ name: users.name }).from(users).where(eq(users.id, lead.ownerId)).limit(1)
      : [];

    return {
      lead,
      duplicate: false,
      existingAssignee: owner?.name ?? "Unassigned",
      existingStage: stage?.name ?? "New",
    };
  } catch (err) {
    // Handle race condition hitting PostgreSQL unique constraint leads_normalized_phone_uq (23505)
    const code = (err as { code?: string; cause?: { code?: string } })?.code ?? (err as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505" && norm) {
      const existing = await findLeadByNormalizedPhone(norm);
      if (existing) {
        await upsertReInquiry(existing, {
          source: input.source,
          note: input.note,
          userId: input.createdById,
        });
        return {
          lead: existing.lead,
          duplicate: true,
          existingAssignee: existing.ownerName,
          existingStage: existing.stageName,
        };
      }
    }
    throw err;
  }
}

export async function createLead(input: Parameters<typeof createLeadDetailed>[0]) {
  const res = await createLeadDetailed(input);
  return res?.lead ?? null;
}
