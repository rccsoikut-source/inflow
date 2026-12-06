import { and, asc, count, eq, ilike, isNull, or, type SQL } from "drizzle-orm";
import { LayoutGrid, List, PhoneCall } from "lucide-react";
import Link from "next/link";
import { Avatar, Badge, Card, ChannelGlyph, EmptyState, Input, PageHeader, Select, buttonClass, cx } from "@/components/ui";
import { db } from "@/db";
import { contacts, leads, pipelineStages, users, type LeadSource } from "@/db/schema";
import { hasRole, requireUser } from "@/lib/auth";
import { money, sourceLabel, sourcePlatform } from "@/lib/format";
import { getLanguage } from "@/lib/i18n-server";
import { leadScope } from "@/lib/scope";
import { dayKey, formatDate, formatTime, toLocalInput } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveCallStatus, resolveNeedLabel } from "@/lib/workspace-types";
import { AssignFollowUpButton, ClaimLeadButton } from "./assign-controls";
import { Board, type BoardLead } from "./board";
import { BulkImportButton } from "./bulk-import";
import { QuickCallButton } from "./call-logger";
import { ExportFollowUpsButton } from "./export-report-button";
import { NewLeadButton } from "./new-lead";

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
  else if (sp.owner && canManage) filters.push(eq(leads.ownerId, sp.owner));

  if (sp.source && sp.source in sourceLabel) filters.push(eq(leads.source, sp.source as LeadSource));
  if (sp.callStatus) filters.push(eq(leads.callStatus, sp.callStatus));
  if (sp.need) filters.push(eq(leads.need, sp.need));

  if (sp.q) {
    const q = `%${sp.q.trim()}%`;
    filters.push(or(ilike(leads.title, q), ilike(contacts.name, q), ilike(contacts.phone, q), ilike(contacts.email, q)));
  }

  const [stages, rows, team, [poolCount]] = await Promise.all([
    db.select().from(pipelineStages).orderBy(asc(pipelineStages.position)),
    db
      .select({ lead: leads, contact: contacts, owner: { id: users.id, name: users.name } })
      .from(leads)
      .innerJoin(contacts, eq(contacts.id, leads.contactId))
      .leftJoin(users, eq(users.id, leads.ownerId))
      .where(and(...filters))
      .orderBy(asc(leads.position)),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name)),
    db.select({ n: count() }).from(leads).where(and(isNull(leads.closedAt), isNull(leads.ownerId))),
  ]);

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
      contactName: contact.name,
      contactPhone: contact.phone,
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
    };
  });
  const stageMap = new Map(stages.map((s) => [s.id, s]));
  const openValue = rows.filter((r) => stageMap.get(r.lead.stageId)?.kind === "OPEN").reduce((a, r) => a + (r.lead.value ?? 0), 0);
  const qs = (patch: Partial<Search>) => {
    const p = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/leads?${p}`;
  };

  return (
    <div className="px-5 py-8 sm:px-8">
      <PageHeader
        title={isBn ? "লিডস ও কালেকশন পুল" : "Leads & Collection Pool"}
        description={`${rows.length} ${rows.length === 1 ? "lead" : "leads"} · ${money(openValue)} open in the pipeline`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ExportFollowUpsButton ownerId={canManage ? "ALL" : user.id} lang={lang} />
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
      <div className="mb-4 flex flex-wrap gap-2">
        <Link
          href={qs({ owner: undefined })}
          className={cx(
            "inline-flex h-8 items-center rounded-full border px-3.5 text-xs font-medium transition",
            !sp.owner ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink-2 hover:border-faint",
          )}
        >
          {isBn ? "সব লিডস" : "All Leads"}
        </Link>
        <Link
          href={qs({ owner: "none" })}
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
          className={cx(
            "inline-flex h-8 items-center rounded-full border px-3.5 text-xs font-medium transition",
            sp.owner === "me" ? "border-jade bg-jade text-white" : "border-line bg-surface text-ink-2 hover:border-faint",
          )}
        >
          {isBn ? "আমার এস্কেলেট করা লিডস" : "My Escalated Leads"}
        </Link>
      </div>

      <form className="mb-5 flex flex-wrap items-center gap-2" role="search">
        <input type="hidden" name="view" value={view} />
        <Input name="q" defaultValue={sp.q} placeholder={isBn ? "নাম, ফোন, ইমেইল খুঁজুন…" : "Search name, phone, email or deal"} className="w-60 max-w-full" />
        <Select name="owner" defaultValue={sp.owner ?? ""} className="w-40">
          <option value="">{isBn ? "সবাই (Everyone)" : "Everyone"}</option>
          <option value="me">{isBn ? "আমার লিডস" : "My leads"}</option>
          <option value="none">{isBn ? "কালেক্টেড পুল (Unassigned)" : "Collected Pool (Unassigned)"}</option>
          {canManage && team.map((u) => (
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
          <Link href={`/leads?view=${view}`} className="text-sm text-muted hover:text-ink">{isBn ? "রিসেট" : "Clear"}</Link>
        )}
        <div className="ml-auto flex rounded-[var(--radius-control)] border border-line bg-surface p-0.5" role="group" aria-label="View">
          {(["board", "list"] as const).map((v) => (
            <Link key={v} href={qs({ view: v })} aria-current={view === v ? "true" : undefined}
              className={cx("inline-flex h-7 items-center gap-1.5 rounded-[7px] px-2.5 text-[13px] font-medium capitalize", view === v ? "bg-ink text-white" : "text-muted hover:text-ink")}>
              {v === "board" ? <LayoutGrid size={14} /> : <List size={14} />} {v}
            </Link>
          ))}
        </div>
      </form>

      {view === "board" ? (
        <Board
          key={JSON.stringify(sp)}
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
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left">
            <thead className="border-b border-line-soft text-[13px] text-muted">
              <tr>
                <th className="px-5 py-3 font-medium">Contact</th>
                <th className="px-3 py-3 font-medium">Deal & Need</th>
                <th className="px-3 py-3 font-medium">Call Status</th>
                <th className="px-3 py-3 font-medium">Stage</th>
                <th className="px-3 py-3 text-right font-medium">Value</th>
                <th className="px-3 py-3 font-medium">Follow-up</th>
                <th className="px-3 py-3 font-medium">Owner</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {boardLeads.map((l) => {
                const st = stageMap.get(l.stageId)!;
                const p = sourcePlatform[l.source];
                return (
                  <tr key={l.id} className="hover:bg-sunk">
                    <td className="px-5 py-3">
                      <Link href={`/leads/${l.id}`} className="font-semibold hover:underline block">{l.contactName}</Link>
                      {l.contactPhone && (
                        <a href={`tel:${l.contactPhone}`} className="inline-flex items-center gap-1 text-xs text-muted hover:text-jade">
                          <PhoneCall size={11} /> {l.contactPhone}
                        </a>
                      )}
                    </td>
                    <td className="max-w-[240px] px-3 py-3">
                      <p className="truncate text-ink-2">{l.title}</p>
                      {l.needLabel && (
                        <span className="mt-0.5 inline-block rounded bg-sunk px-1.5 py-0.5 text-[11px] font-medium text-muted ring-1 ring-line-soft">
                          {l.needLabel}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      {l.callStatusLabel ? (
                        <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", l.callStatusClass)}>
                          {l.callStatusLabel}
                        </span>
                      ) : (
                        <span className="text-xs text-faint">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <Badge><span className="h-2 w-2 rounded-full" style={{ background: st.color }} />{st.name}</Badge>
                      <span className="mt-1 flex items-center gap-1 text-[11px] text-muted">
                        {p && <ChannelGlyph platform={p} size={12} className="ring-0" />}{sourceLabel[l.source]}
                      </span>
                    </td>
                    <td className="tabular px-3 py-3 text-right font-medium">{l.value ? money(l.value) : "—"}</td>
                    <td className={cx("px-3 py-3 text-[13px]", l.followUp && new Date(l.followUp) < new Date() ? "font-semibold text-coral" : "text-ink-2")}>{l.followUpLabel ?? "—"}</td>
                    <td className="px-3 py-3">
                      {canManage ? (
                        <AssignFollowUpButton
                          leadId={l.id}
                          contactName={l.contactName}
                          currentOwnerId={l.ownerId}
                          currentOwnerName={l.ownerName}
                          initialFollowUp={l.followUpInput}
                          team={team}
                          currentUserId={user.id}
                          lang={lang}
                          defaultFollowUpHour={ws.defaultFollowUpHour}
                          mode="owner"
                        />
                      ) : l.ownerName ? (
                        <span className="inline-flex items-center gap-2 text-sm">
                          <Avatar name={l.ownerName} size={22} />
                          {l.ownerName.split(" ")[0]}
                        </span>
                      ) : (
                        <span className="text-xs text-muted">{isBn ? "আনঅ্যাসাইনড" : "Unassigned"}</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {l.ownerId !== user.id && (canManage || (!l.ownerId && ws.allowSelfEscalation)) && (
                          <ClaimLeadButton leadId={l.id} lang={lang} compact />
                        )}
                        <QuickCallButton
                          leadId={l.id}
                          contactName={l.contactName}
                          phone={l.contactPhone}
                          initialNeed={l.need}
                          initialCallStatus={l.callStatus}
                          initialFollowUp={l.followUpInput}
                          initialOwnerId={l.ownerId}
                          team={team}
                          canAssign={canManage}
                          currentUserId={user.id}
                          allowSelfEscalation={ws.allowSelfEscalation}
                          lang={lang}
                          needs={ws.needs}
                          callStatuses={ws.callStatuses}
                          defaultFollowUpHour={ws.defaultFollowUpHour}
                          compact
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
