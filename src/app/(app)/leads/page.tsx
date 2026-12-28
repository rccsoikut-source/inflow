import { and, asc, count, desc, eq, ilike, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import { Bell, LayoutGrid, List } from "lucide-react";
import Link from "next/link";
import { Card, EmptyState, PageHeader, Select, buttonClass, cx } from "@/components/ui";
import { db } from "@/db";
import { activities, contacts, leads, pipelineStages, users, type LeadSource } from "@/db/schema";
import { hasRole, requireUser } from "@/lib/auth";
import { initials, money, sourceLabel } from "@/lib/format";
import { getLanguage } from "@/lib/i18n-server";
import { normalizePhone } from "@/lib/phone";
import { leadScope } from "@/lib/scope";
import { dayKey, elapsed, formatDate, formatTime, toLocalInput } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveCallStatus, resolveNeedLabel } from "@/lib/workspace-types";
import { Board, type BoardLead } from "./board";
import { BulkImportButton } from "./bulk-import";
import { ExportLeadsButton } from "./export-leads-button";
import { ExportFollowUpsButton } from "./export-report-button";
import { LeadsTable } from "./leads-table";
import { NewLeadButton } from "./new-lead";
import { LeadsSearchInput } from "./search-input";

export const metadata = { title: "Leads" };
export const dynamic = "force-dynamic";

type Search = { q?: string; owner?: string; source?: string; callStatus?: string; need?: string; view?: string };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [user, sp, lang, ws] = await Promise.all([requireUser(), searchParams, getLanguage(), getWorkspaceConfig()]);
  const isBn = lang === "bn";
  const canManage = hasRole(user, "MANAGER");
  const view = sp.view === "list" ? "list" : "board";

  const filters: (SQL | undefined)[] = [leadScope(user)];
  if (sp.owner === "me") filters.push(eq(leads.ownerId, user.id));
  else if (sp.owner === "none") filters.push(isNull(leads.ownerId));
  else if (sp.owner) filters.push(eq(leads.ownerId, sp.owner));

  if (sp.source && sp.source in sourceLabel) filters.push(eq(leads.source, sp.source as LeadSource));
  if (sp.callStatus) filters.push(eq(leads.callStatus, sp.callStatus));
  if (sp.need) filters.push(eq(leads.need, sp.need));

  if (sp.q) {
    const q = `%${sp.q.trim()}%`;
    const normQ = normalizePhone(sp.q);
    filters.push(
      normQ
        ? or(
            ilike(leads.title, q),
            ilike(contacts.name, q),
            ilike(contacts.phone, q),
            ilike(contacts.email, q),
            ilike(leads.normalizedPhone, `%${normQ}%`),
          )
        : or(ilike(leads.title, q), ilike(contacts.name, q), ilike(contacts.phone, q), ilike(contacts.email, q)),
    );
  }

  const [stages, rows, team, [poolCount]] = await Promise.all([
    db.select().from(pipelineStages).orderBy(asc(pipelineStages.position)),
    db
      .select({ lead: leads, contact: contacts, owner: { id: users.id, name: users.name } })
      .from(leads)
      .innerJoin(contacts, eq(contacts.id, leads.contactId))
      .leftJoin(users, eq(users.id, leads.ownerId))
      .where(and(...filters))
      .orderBy(
        sql`CASE WHEN ${leads.priority} = 'HIGH' THEN 0 WHEN ${leads.priority} = 'MEDIUM' THEN 1 ELSE 2 END`,
        asc(leads.position),
      ),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name)),
    db.select({ n: count() }).from(leads).where(and(isNull(leads.closedAt), isNull(leads.ownerId))),
  ]);

  const knownNeedIds = new Set(ws.needs.map((n) => n.id));
  const extraNeedIds = Array.from(
    new Set(rows.map((r) => r.lead.need).filter((n): n is string => Boolean(n && !knownNeedIds.has(n)))),
  );
  const exportCategories = [
    ...ws.needs.map((n) => ({ id: n.id, label: isBn ? n.labelBn : n.labelEn })),
    ...extraNeedIds.map((n) => ({ id: n, label: n })),
  ];

  // Fetch only the single newest comment per lead, and only for the board view
  const leadIds = view === "board" ? rows.map((r) => r.lead.id) : [];
  const ownerByLeadId = new Map(rows.map((r) => [r.lead.id, r.lead.ownerId]));
  const commentRows = leadIds.length
    ? await db
        .selectDistinctOn([activities.leadId], {
          leadId: activities.leadId,
          userId: activities.userId,
          type: activities.type,
          body: activities.body,
          meta: activities.meta,
          createdAt: activities.createdAt,
          userName: users.name,
        })
        .from(activities)
        .leftJoin(users, eq(users.id, activities.userId))
        .where(
          and(
            inArray(activities.leadId, leadIds),
            inArray(activities.type, ["NOTE", "CALL", "MEETING", "FOLLOW_UP", "CREATED"]),
            ne(activities.body, "Lead created"),
            ne(activities.body, ""),
          ),
        )
        .orderBy(activities.leadId, desc(activities.createdAt))
    : [];

  const lastCommentByLead = new Map<string, BoardLead["lastComment"]>();
  for (const c of commentRows) {
    const raw = c.body.trim();
    if (!raw) continue;
    // Show the human note portion before "[Status: ...]" if present, falling back to full text
    const noteBeforeMeta = raw.split(/\n\n\[Status:/)[0]?.trim() || raw;
    const snippet = noteBeforeMeta.replace(/\s+/g, " ");
    const leadOwnerId = ownerByLeadId.get(c.leadId) ?? null;
    const isTeamNote =
      c.meta?.isTeamNote === "true" ||
      Boolean(
        leadOwnerId &&
          c.userId &&
          c.userId !== leadOwnerId &&
          (c.type === "NOTE" || c.type === "CALL" || c.type === "MEETING"),
      );
    const isUnreadForOwner = Boolean(
      leadOwnerId === user.id && c.userId && c.userId !== user.id && isTeamNote,
    );
    lastCommentByLead.set(c.leadId, {
      body: snippet,
      fullText: raw,
      authorName: c.userName ?? null,
      authorInitials: c.userName ? initials(c.userName) : null,
      timeAgo: `${elapsed(c.createdAt)} ago`,
      isTeamNote,
      isUnreadForOwner,
    });
  }

  const today = dayKey(new Date());
  const boardLeads: BoardLead[] = rows.map(({ lead, contact, owner }) => {
    const statusOpt = resolveCallStatus(lead.callStatus, ws.callStatuses);
    return {
      id: lead.id,
      title: lead.title,
      stageId: lead.stageId,
      value: lead.value,
      source: lead.source,
      temperature: lead.temperature,
      priority: lead.priority,
      contactName: contact.name,
      contactPhone: contact.phone,
      contactEmail: contact.email,
      ownerId: lead.ownerId,
      ownerName: owner?.name ?? null,
      need: lead.need,
      needLabel: lead.need ? resolveNeedLabel(lead.need, lang, ws.needs) : null,
      callStatus: lead.callStatus,
      callStatusLabel: statusOpt ? (isBn ? statusOpt.labelBn : statusOpt.labelEn) : lead.callStatus,
      callStatusClass: statusOpt?.badgeClass ?? null,
      followUp: lead.nextFollowUpAt?.toISOString() ?? null,
      followUpInput: lead.nextFollowUpAt ? toLocalInput(lead.nextFollowUpAt) : "",
      followUpLabel: lead.nextFollowUpAt
        ? dayKey(lead.nextFollowUpAt) === today
          ? `Today ${formatTime(lead.nextFollowUpAt)}`
          : formatDate(lead.nextFollowUpAt, { day: "numeric", month: "short" })
        : null,
      lastComment: lastCommentByLead.get(lead.id) ?? null,
    };
  });
  const teamUpdatedLeads = boardLeads.filter((l) => l.lastComment?.isUnreadForOwner);
  const stageMap = new Map(stages.map((s) => [s.id, s]));
  const openValue = rows.filter((r) => stageMap.get(r.lead.stageId)?.kind === "OPEN").reduce((a, r) => a + (r.lead.value ?? 0), 0);
  const qs = (patch: Partial<Search>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/leads?${p}`;
  };

  return (
    <div className={view === "board" ? "px-5 pt-5 pb-2 sm:px-8" : "px-5 py-8 sm:px-8"}>
      <PageHeader
        title={isBn ? "লিডস ও কালেকশন পুল" : "Leads & Collection Pool"}
        description={`${rows.length} ${rows.length === 1 ? "lead" : "leads"} · ${money(openValue)} open in the pipeline`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportLeadsButton categories={exportCategories} todayKey={today} lang={lang} />
            <ExportFollowUpsButton
              ownerId={sp.owner === "me" ? user.id : sp.owner === "none" ? "UNASSIGNED" : sp.owner || "ALL"}
              lang={lang}
              label={isBn ? "ফলো-আপ রিপোর্ট" : "Follow-up Report"}
            />
            <BulkImportButton
              stages={stages.filter((s) => s.kind === "OPEN")}
              team={team}
              canAssign={canManage}
              lang={lang}
              needs={ws.needs}
              leadSources={ws.leadSources}
              require11DigitPhone={ws.require11DigitPhone}
              allowSelfEscalation={ws.allowSelfEscalation}
            />
            <NewLeadButton
              stages={stages.filter((s) => s.kind === "OPEN")}
              team={team}
              canAssign={canManage}
              lang={lang}
              needs={ws.needs}
              leadSources={ws.leadSources}
              require11DigitPhone={ws.require11DigitPhone}
              allowSelfEscalation={ws.allowSelfEscalation}
            />
          </div>
        }
      />

      {/* Quick Pool Tabs */}
      <div className={view === "board" ? "mb-3 flex flex-wrap gap-2" : "mb-4 flex flex-wrap gap-2"}>
        <Link
          href={qs({ owner: undefined })}
          prefetch={false}
          className={cx(
            "inline-flex h-8 items-center rounded-full border px-3.5 text-xs font-medium transition",
            !sp.owner ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-faint",
          )}
        >
          {isBn ? "সব লিডস" : "All Leads"}
        </Link>
        <Link
          href={qs({ owner: "none" })}
          prefetch={false}
          className={cx(
            "inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition",
            sp.owner === "none" ? "border-amber bg-amber text-white" : "border-line bg-surface text-ink-2 hover:border-faint",
          )}
        >
          <span>{isBn ? "কালেক্টেড পুল (সবার জন্য)" : "Collected Pool (Unassigned)"}</span>
          {(poolCount?.n ?? 0) > 0 && (
            <span className={cx("tabular rounded-full px-1.5 text-[10px] font-bold", sp.owner === "none" ? "bg-white/25 text-white" : "bg-amber-wash text-[#8a5e00]")}>
              {poolCount?.n}
            </span>
          )}
        </Link>
        <Link
          href={qs({ owner: "me" })}
          prefetch={false}
          className={cx(
            "inline-flex h-8 items-center rounded-full border px-3.5 text-xs font-medium transition",
            sp.owner === "me" ? "border-jade bg-jade text-white" : "border-line bg-surface text-ink-2 hover:border-faint",
          )}
        >
          {isBn ? "আমার এস্কেলেট করা লিডস" : "My Escalated Leads"}
        </Link>
      </div>

      <form className={view === "board" ? "mb-3 flex flex-wrap items-center gap-2" : "mb-5 flex flex-wrap items-center gap-2"} role="search">
        <input type="hidden" name="view" value={view} />
        <LeadsSearchInput
          initialQuery={sp.q ?? ""}
          placeholder={isBn ? "নাম, ফোন, ইমেইল খুঁজুন…" : "Search name, phone, email or deal"}
          clearLabel={isBn ? "সার্চ মুছুন" : "Clear search"}
          className="w-64 max-w-full"
        />
        <Select name="owner" defaultValue={sp.owner ?? ""} className="w-40">
          <option value="">{isBn ? "সবাই (Everyone)" : "Everyone"}</option>
          <option value="me">{isBn ? "আমার লিডস" : "My leads"}</option>
          <option value="none">{isBn ? "কালেক্টেড পুল (Unassigned)" : "Collected Pool (Unassigned)"}</option>
          {team.map((u) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </Select>
        <Select name="callStatus" defaultValue={sp.callStatus ?? ""} className="w-44">
          <option value="">{isBn ? "সব আগ্রহ/স্ট্যাটাস" : "All call outcomes"}</option>
          {ws.callStatuses.map((s) => (
            <option key={s.id} value={s.id}>{isBn ? s.labelBn : s.labelEn}</option>
          ))}
        </Select>
        <Select name="need" defaultValue={sp.need ?? ""} className="w-44">
          <option value="">{isBn ? "সব প্রয়োজন (Need)" : "All needs"}</option>
          {ws.needs.map((n) => (
            <option key={n.id} value={n.id}>{isBn ? n.labelBn : n.labelEn}</option>
          ))}
        </Select>
        <Select name="source" defaultValue={sp.source ?? ""} className="w-36">
          <option value="">{isBn ? "সব সোর্স" : "All sources"}</option>
          {Object.entries(sourceLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        <button className={buttonClass("secondary")}>{isBn ? "ফিল্টার" : "Filter"}</button>
        {(sp.q || sp.owner || sp.source || sp.callStatus || sp.need) && (
          <Link href={`/leads?view=${view}`} prefetch={false} className="text-sm text-muted hover:text-ink">{isBn ? "রিসেট" : "Clear"}</Link>
        )}
        <div className="ml-auto flex rounded-[var(--radius-control)] border border-line bg-surface p-0.5" role="group" aria-label="View">
          {(["board", "list"] as const).map((v) => (
            <Link key={v} href={qs({ view: v })} prefetch={false} aria-current={view === v ? "true" : undefined}
              className={cx("inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium capitalize", view === v ? "bg-ink text-white" : "text-muted hover:text-ink")}>
              {v === "board" ? <LayoutGrid size={14} /> : <List size={14} />} {v}
            </Link>
          ))}
        </div>
      </form>

      {teamUpdatedLeads.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-sky-200 bg-sky-50/75 px-3 py-2 text-xs text-sky-900">
          <span className="inline-flex items-center gap-1.5 font-medium text-sky-800">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-sky-600" />
            </span>
            <Bell size={13} className="text-sky-600" />
            {isBn
              ? `আপনার লিডে টিমের নতুন নোট (${teamUpdatedLeads.length}):`
              : `${teamUpdatedLeads.length} new team note${teamUpdatedLeads.length > 1 ? "s" : ""} on your leads:`}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {teamUpdatedLeads.slice(0, 4).map((l) => (
              <Link
                key={l.id}
                href={`/leads/${l.id}`}
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-sky-800 transition hover:border-sky-300 hover:bg-sky-100/60"
              >
                <span className="truncate max-w-36">{l.title || l.contactName || l.contactPhone}</span>
                {l.lastComment?.authorName && (
                  <span className="text-sky-600">· {l.lastComment.authorName.split(" ")[0]}</span>
                )}
              </Link>
            ))}
          </div>
        </div>
      )}

      {view === "board" ? (
        <Board
          stages={stages}
          initial={boardLeads}
          team={team}
          canManage={canManage}
          currentUserId={user.id}
          allowSelfEscalation={ws.allowSelfEscalation}
          lang={lang}
          defaultFollowUpHour={ws.defaultFollowUpHour}
        />
      ) : rows.length === 0 ? (
        <Card><EmptyState title="No leads match" body="Try clearing the filters, or add a lead by hand." /></Card>
      ) : (
        <LeadsTable
          initial={boardLeads}
          stages={stages}
          team={team}
          canManage={canManage}
          currentUserId={user.id}
          allowSelfEscalation={ws.allowSelfEscalation}
          lang={lang}
          needs={ws.needs}
          callStatuses={ws.callStatuses}
          defaultFollowUpHour={ws.defaultFollowUpHour}
        />
      )}
    </div>
  );
}
