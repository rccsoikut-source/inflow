"use server";

import bcrypt from "bcryptjs";
import { and, count, eq, ne, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { channels, leads, pipelineStages, quickReplies, users, workspaceSettings } from "@/db/schema";
import { requireRole, requireUser, startSession } from "@/lib/auth";
import { encrypt } from "@/lib/crypto";
import type { CustomerTagConfig, InboxTabConfig, Language } from "@/lib/i18n";
import { describeGraphError, graph } from "@/lib/meta/graph";
import { syncChannelInsights } from "@/lib/meta/insights";
import { CALL_STATUS_BADGE_MAP, DEFAULT_WORKSPACE_CONFIG, type WorkspaceConfig } from "@/lib/workspace-types";

export type State = { error?: string; ok?: string };
const done = (ok: string): State => { revalidatePath("/settings"); return { ok }; };

// ─── Channels ──────────────────────────────────────────────────────────

export async function connectWhatsApp(_: State, form: FormData): Promise<State> {
  const user = await requireRole("ADMIN");
  const d = z.object({
    phoneNumberId: z.string().trim().regex(/^\d+$/, "The phone number ID is the long number from WhatsApp Manager → API Setup."),
    wabaId: z.string().trim().regex(/^\d+$/, "The WhatsApp Business Account ID should be numbers only."),
    token: z.string().trim().min(20, "Paste a permanent System User access token."),
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { error: d.error.issues[0]!.message };
  const { phoneNumberId, wabaId, token } = d.data;

  try {
    const info = await graph<{ display_phone_number: string; verified_name: string }>(phoneNumberId, {
      token, params: { fields: "display_phone_number,verified_name" },
    });
    // Route this WABA's webhooks to our app
    await graph(`${wabaId}/subscribed_apps`, { token, method: "POST" });
    await db.insert(channels).values({
      platform: "WHATSAPP", externalId: phoneNumberId, name: info.verified_name, handle: info.display_phone_number,
      accessTokenEnc: encrypt(token), wabaId, connectedById: user.id,
    }).onConflictDoUpdate({
      target: [channels.platform, channels.externalId],
      set: { name: info.verified_name, handle: info.display_phone_number, accessTokenEnc: encrypt(token), wabaId, status: "CONNECTED", lastError: null },
    });
    return done(`Connected ${info.display_phone_number}`);
  } catch (err) {
    return { error: describeGraphError(err) };
  }
}

export async function disconnectChannel(id: string) {
  await requireRole("ADMIN");
  // Keep history: mark disconnected rather than deleting conversations
  await db.update(channels).set({ status: "DISCONNECTED", accessTokenEnc: encrypt("revoked") }).where(eq(channels.id, id));
  revalidatePath("/settings");
}

export async function syncNow(id: string): Promise<State> {
  await requireRole("MANAGER");
  const [c] = await db.select().from(channels).where(eq(channels.id, id));
  if (!c) return { error: "Channel not found." };
  if (c.externalId.startsWith("demo-")) return { ok: "Demo channels don't sync." };
  try { await syncChannelInsights(c); return done("Synced"); } catch (e) { return { error: describeGraphError(e) }; }
}

// ─── Team ──────────────────────────────────────────────────────────────

const roleSchema = z.enum(["ADMIN", "MANAGER", "AGENT"]);

export async function addTeammate(_: State, form: FormData): Promise<State> {
  await requireRole("ADMIN");
  const d = z.object({
    name: z.string().trim().min(1, "Add a name."),
    email: z.string().trim().toLowerCase().email("That email doesn't look right."),
    role: roleSchema,
    password: z.string().min(10, "Temporary passwords need at least 10 characters."),
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { error: d.error.issues[0]!.message };
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, d.data.email));
  if (exists) return { error: "Someone with that email is already on the team." };
  await db.insert(users).values({ name: d.data.name, email: d.data.email, role: d.data.role, passwordHash: await bcrypt.hash(d.data.password, 12) });
  revalidatePath("/settings");
  revalidatePath("/leads");
  revalidatePath("/");
  return done(`Added ${d.data.name}. Share the temporary password with them privately.`);
}

async function adminsLeft(excluding: string) {
  const [r] = await db.select({ n: count() }).from(users).where(and(eq(users.role, "ADMIN"), eq(users.active, true), ne(users.id, excluding)));
  return r?.n ?? 0;
}

export async function updateTeammate(id: string, patch: { role?: "ADMIN" | "MANAGER" | "AGENT"; active?: boolean }) {
  const me = await requireRole("ADMIN");
  if ((patch.role && patch.role !== "ADMIN") || patch.active === false) {
    if (id === me.id && (await adminsLeft(id)) === 0) throw new Error("You're the only admin. Make someone else an admin first.");
  }
  await db.update(users).set({
    ...(patch.role ? { role: patch.role } : {}),
    ...(patch.active !== undefined ? { active: patch.active } : {}),
    sessionVersion: sql`${users.sessionVersion} + 1`, // sign them out so the change applies now
  }).where(eq(users.id, id));
  revalidatePath("/settings");
}

export async function resetPassword(id: string, password: string): Promise<State> {
  await requireRole("ADMIN");
  if (password.length < 10) return { error: "At least 10 characters." };
  await db.update(users).set({ passwordHash: await bcrypt.hash(password, 12), sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, id));
  return done("Password reset");
}

export async function changeOwnPassword(_: State, form: FormData): Promise<State> {
  const me = await requireUser();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next.length < 10) return { error: "Use at least 10 characters for your new password." };
  const [u] = await db.select().from(users).where(eq(users.id, me.id));
  if (!u || !(await bcrypt.compare(current, u.passwordHash))) return { error: "Your current password isn't right." };
  const [updated] = await db.update(users)
    .set({ passwordHash: await bcrypt.hash(next, 12), sessionVersion: sql`${users.sessionVersion} + 1` })
    .where(eq(users.id, me.id)).returning();
  await startSession(updated!); // keep this device signed in, sign out the others
  return done("Password changed. Other devices have been signed out.");
}

// ─── Pipeline ──────────────────────────────────────────────────────────

export async function saveStage(_: State, form: FormData): Promise<State> {
  await requireRole("MANAGER");
  const d = z.object({
    id: z.string().optional(),
    name: z.string().trim().min(1, "Name the stage."),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  }).safeParse({ id: form.get("id") || undefined, name: form.get("name"), color: form.get("color") });
  if (!d.success) return { error: d.error.issues[0]!.message };
  if (d.data.id) {
    await db.update(pipelineStages).set({ name: d.data.name, color: d.data.color }).where(eq(pipelineStages.id, d.data.id));
    return done("Stage saved");
  }
  // New open stages go just before Won/Lost
  const all = await db.select().from(pipelineStages);
  const lastOpen = Math.max(-1, ...all.filter((s) => s.kind === "OPEN").map((s) => s.position));
  await db.update(pipelineStages).set({ position: sql`${pipelineStages.position} + 1` }).where(sql`${pipelineStages.position} > ${lastOpen}`);
  await db.insert(pipelineStages).values({ name: d.data.name, color: d.data.color, position: lastOpen + 1 });
  return done("Stage added");
}

export async function moveStage(id: string, dir: -1 | 1) {
  await requireRole("MANAGER");
  const all = (await db.select().from(pipelineStages)).sort((a, b) => a.position - b.position);
  const i = all.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= all.length || all[j]!.kind !== "OPEN" || all[i]!.kind !== "OPEN") return;
  await db.update(pipelineStages).set({ position: all[j]!.position }).where(eq(pipelineStages.id, all[i]!.id));
  await db.update(pipelineStages).set({ position: all[i]!.position }).where(eq(pipelineStages.id, all[j]!.id));
  revalidatePath("/settings");
}

export async function deleteStage(id: string): Promise<State> {
  await requireRole("MANAGER");
  const [s] = await db.select().from(pipelineStages).where(eq(pipelineStages.id, id));
  if (!s) return { error: "Stage not found." };
  if (s.kind !== "OPEN") return { error: "Won and Lost stages can be renamed but not removed." };
  const [n] = await db.select({ n: count() }).from(leads).where(eq(leads.stageId, id));
  if (n!.n > 0) return { error: `Move the ${n!.n} lead${n!.n === 1 ? "" : "s"} in “${s.name}” to another stage first.` };
  const [open] = await db.select({ n: count() }).from(pipelineStages).where(eq(pipelineStages.kind, "OPEN"));
  if (open!.n <= 1) return { error: "Keep at least one open stage." };
  await db.delete(pipelineStages).where(eq(pipelineStages.id, id));
  return done("Stage removed");
}

// ─── Saved replies ─────────────────────────────────────────────────────

export async function addQuickReply(_: State, form: FormData): Promise<State> {
  await requireRole("MANAGER");
  const d = z.object({
    shortcut: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,24}$/, "Shortcuts use letters, numbers and dashes, no spaces."),
    body: z.string().trim().min(1, "Write the reply text."),
  }).safeParse(Object.fromEntries(form));
  if (!d.success) return { error: d.error.issues[0]!.message };
  const r = await db.insert(quickReplies).values(d.data).onConflictDoNothing().returning();
  if (!r.length) return { error: `/${d.data.shortcut} already exists.` };
  return done("Saved reply added");
}

export async function deleteQuickReply(id: string) {
  await requireRole("MANAGER");
  await db.delete(quickReplies).where(eq(quickReplies.id, id));
  revalidatePath("/settings");
}

// ─── Preferences & Tabs ────────────────────────────────────────────────

export async function updateLanguage(lang: Language): Promise<State> {
  await requireUser();
  const c = await cookies();
  c.set("inflow_lang", lang, { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
  return { ok: lang === "bn" ? "ভাষা বাংলায় পরিবর্তন করা হয়েছে।" : "Language changed to English." };
}

export async function updateCustomTabs(config: {
  inboxTabs: InboxTabConfig[];
  customerTags: CustomerTagConfig[];
}): Promise<State> {
  await requireUser();
  const c = await cookies();
  c.set("inflow_tabs_config", JSON.stringify(config), { path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
  return { ok: "Tabs and tags updated successfully." };
}

// ─── User Profile ──────────────────────────────────────────────────────

export async function updateOwnProfile(_: State, form: FormData): Promise<State> {
  const me = await requireUser();
  const parsed = z
    .object({
      name: z.string().trim().min(1, "Name cannot be empty."),
      email: z.string().trim().toLowerCase().email("Enter a valid email address."),
      phone: z.string().trim().optional().default(""),
      jobTitle: z.string().trim().optional().default(""),
      avatarUrl: z.string().trim().optional().default(""),
    })
    .safeParse(Object.fromEntries(form));

  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const d = parsed.data;

  if (d.email !== me.email) {
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.email, d.email), ne(users.id, me.id)));
    if (existing) return { error: "Another teammate is already using that email." };
  }

  await db
    .update(users)
    .set({
      name: d.name,
      email: d.email,
      phone: d.phone || null,
      jobTitle: d.jobTitle || null,
      avatarUrl: d.avatarUrl || null,
    })
    .where(eq(users.id, me.id));

  revalidatePath("/", "layout");
  revalidatePath("/settings");
  return { ok: "Profile updated successfully." };
}

// ─── Admin Workspace Customization ─────────────────────────────────────

export async function updateWorkspaceSettings(config: WorkspaceConfig): Promise<State> {
  await requireRole("ADMIN");
  const resolvedName =
    (config.workspaceName || config.brandName || "").trim() || DEFAULT_WORKSPACE_CONFIG.workspaceName;
  const normalized: WorkspaceConfig = {
    workspaceName: resolvedName,
    brandName: resolvedName,
    logoUrl: config.logoUrl?.trim() || null,
    require11DigitPhone: Boolean(config.require11DigitPhone),
    allowSelfEscalation: Boolean(config.allowSelfEscalation),
    autoAssignOnCall: Boolean(config.autoAssignOnCall),
    defaultFollowUpHour: Math.min(23, Math.max(0, Number(config.defaultFollowUpHour) || 10)),
    needs: config.needs
      .map((n) => ({
        id: n.id.trim() || n.labelEn.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
        labelEn: n.labelEn.trim(),
        labelBn: n.labelBn.trim() || n.labelEn.trim(),
      }))
      .filter((n) => n.id && n.labelEn),
    callStatuses: config.callStatuses
      .map((s) => ({
        id: s.id.trim() || s.labelEn.trim().toUpperCase().replace(/[^A-Z0-9]+/g, "_"),
        labelEn: s.labelEn.trim(),
        labelBn: s.labelBn.trim() || s.labelEn.trim(),
        tone: s.tone,
        badgeClass: CALL_STATUS_BADGE_MAP[s.tone] ?? CALL_STATUS_BADGE_MAP.neutral,
        suggestedTemp: s.suggestedTemp,
      }))
      .filter((s) => s.id && s.labelEn),
    leadSources: config.leadSources.length ? config.leadSources : DEFAULT_WORKSPACE_CONFIG.leadSources,
  };

  if (normalized.needs.length === 0) return { error: "Keep at least one requirement option." };
  if (normalized.callStatuses.length === 0) return { error: "Keep at least one call outcome option." };

  await db
    .insert(workspaceSettings)
    .values({ key: "config", value: normalized, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: workspaceSettings.key,
      set: { value: normalized, updatedAt: new Date() },
    });

  revalidatePath("/", "layout");
  revalidatePath("/login");
  revalidatePath("/leads");
  revalidatePath("/calendar");
  revalidatePath("/analytics");
  revalidatePath("/settings");
  return { ok: "Workspace customization saved!" };
}

export async function resetWorkspaceSettings(): Promise<State> {
  await requireRole("ADMIN");
  await db
    .insert(workspaceSettings)
    .values({ key: "config", value: DEFAULT_WORKSPACE_CONFIG, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: workspaceSettings.key,
      set: { value: DEFAULT_WORKSPACE_CONFIG, updatedAt: new Date() },
    });
  revalidatePath("/", "layout");
  revalidatePath("/login");
  revalidatePath("/leads");
  revalidatePath("/settings");
  return { ok: "Reset to default workspace settings." };
}

