import "server-only";
import { and, asc, count, eq, inArray, min, sql } from "drizzle-orm";
import { db } from "@/db";
import { activities, conversations, leads, pipelineStages, users, type LeadSource } from "@/db/schema";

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

export async function createLead(input: {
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
}) {
  const stageId = input.stageId ?? (await firstOpenStageId());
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
  return lead;
}
