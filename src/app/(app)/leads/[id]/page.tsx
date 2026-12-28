import { asc, desc, eq } from "drizzle-orm";
import { ArrowLeft, CalendarClock, Flame, PhoneCall, Tag, UserCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, Card, ChannelGlyph, cx } from "@/components/ui";
import { db } from "@/db";
import { activities, leads, pipelineStages, users } from "@/db/schema";
import { hasRole, requireUser } from "@/lib/auth";
import { initials, money, sourceLabel, sourcePlatform } from "@/lib/format";
import { getLanguage } from "@/lib/i18n-server";
import { elapsed, formatDateTime, toLocalInput } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveCallStatus, resolveNeedLabel } from "@/lib/workspace-types";
import { AssignFollowUpButton, ClaimLeadButton } from "../assign-controls";
import { CallLoggerForm } from "../call-logger";
import { HighPriorityDot, PrioritySelect } from "../priority-control";
import { ActivityComposer, ContactForm, DealForm, StageStepper } from "./client";

export const dynamic = "force-dynamic";

const activityTone: Record<string, string> = {
  CREATED: "bg-jade", NOTE: "bg-faint", CALL: "bg-[#3b5bdb]", MEETING: "bg-[#a6418c]",
  STAGE_CHANGE: "bg-amber", ASSIGNED: "bg-ink-2", FOLLOW_UP: "bg-coral",
};

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, lang, ws] = await Promise.all([params, requireUser(), getLanguage(), getWorkspaceConfig()]);
  const isBn = lang === "bn";
  const lead = await db.query.leads.findFirst({
    where: eq(leads.id, id),
    with: {
      contact: true,
      stage: true,
      owner: { columns: { id: true, name: true } },
      activities: { orderBy: desc(activities.createdAt), with: { user: { columns: { id: true, name: true, avatarUrl: true } } } },
    },
  });
  if (!lead) notFound();

  const [stages, team] = await Promise.all([
    db.select().from(pipelineStages).orderBy(asc(pipelineStages.position)),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name)),
  ]);
  const platform = sourcePlatform[lead.source];
  const canManage = hasRole(user, "MANAGER");
  const editable = user.role !== "AGENT" || !lead.ownerId || lead.ownerId === user.id;
  const canAssignToMe = lead.ownerId !== user.id && (canManage || (!lead.ownerId && ws.allowSelfEscalation));
  const statusOpt = resolveCallStatus(lead.callStatus, ws.callStatuses);
  const needText = resolveNeedLabel(lead.need, lang, ws.needs);

  return (
    <div className="mx-auto max-w-[1180px] px-5 py-8 sm:px-8">
      <Link href="/leads" prefetch={false} className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft size={15} /> Leads</Link>

      <header className="mt-4 flex flex-wrap items-center gap-4 pb-6">
        <Avatar name={lead.contact.name} src={lead.contact.avatarUrl} size={56} />
        <div className="min-w-0 flex-1">
          <h1 className="flex flex-wrap items-center gap-2 text-[28px] font-semibold leading-tight">
            {lead.contact.name}
            {lead.priority === "HIGH" && <HighPriorityDot label={isBn ? "হাই প্রায়োরিটি" : "High priority"} />}
            {lead.temperature === "HOT" && <Flame size={20} className="text-coral" aria-label="Hot lead" />}
            {statusOpt && (
              <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", statusOpt.badgeClass)}>
                {isBn ? statusOpt.labelBn : statusOpt.labelEn}
              </span>
            )}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
            <span className="text-ink-2">{lead.title}</span>
            <span className="inline-flex items-center gap-1.5">{platform && <ChannelGlyph platform={platform} size={15} className="ring-0" />}{sourceLabel[lead.source]}</span>
            <span>Added {formatDateTime(lead.createdAt)}</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {needText && (
              <span className="inline-flex items-center gap-1 rounded-md bg-sunk px-2 py-0.5 text-xs font-medium text-ink-2 ring-1 ring-line-soft">
                <Tag size={12} className="text-jade" /> {isBn ? "প্রয়োজন:" : "Need:"} {needText}
              </span>
            )}
            {lead.owner && (
              <span className="inline-flex items-center gap-1 rounded-md bg-sunk px-2 py-0.5 text-xs font-medium text-ink-2 ring-1 ring-line-soft">
                <UserCheck size={12} className="text-muted" /> {isBn ? "দায়িত্বে:" : "Assigned:"} {lead.owner.name}
              </span>
            )}
            {lead.nextFollowUpAt && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-wash px-2 py-0.5 text-xs font-medium text-[#8a5e00] ring-1 ring-amber/30">
                <CalendarClock size={12} /> {isBn ? "ফলো-আপ:" : "Follow-up:"} {formatDateTime(lead.nextFollowUpAt)}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PrioritySelect leadId={lead.id} value={lead.priority} lang={lang} disabled={!editable} />
          {canAssignToMe && <ClaimLeadButton leadId={lead.id} lang={lang} />}
          {canManage && (
            <AssignFollowUpButton
              leadId={lead.id}
              contactName={lead.contact.name}
              currentOwnerId={lead.ownerId}
              currentOwnerName={lead.owner?.name ?? null}
              initialFollowUp={lead.nextFollowUpAt ? toLocalInput(lead.nextFollowUpAt) : ""}
              team={team}
              currentUserId={user.id}
              lang={lang}
              defaultFollowUpHour={ws.defaultFollowUpHour}
              mode="button"
            />
          )}
          {lead.contact.phone && (
            <a
              href={`tel:${lead.contact.phone}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-jade px-3.5 py-2 text-xs font-semibold text-white shadow hover:bg-jade-deep transition"
            >
              <PhoneCall size={14} />
              <span>{lead.contact.phone}</span>
            </a>
          )}
          <p className="tabular font-display text-[30px] font-semibold">{money(lead.value)}</p>
        </div>
      </header>

      {editable ? (
        <StageStepper leadId={lead.id} stages={stages} current={lead.stageId} />
      ) : (
        <p className="rounded-lg bg-amber-wash px-4 py-3 text-sm text-[#8a5e00]">
          {isBn
            ? `এই লিডটি ${lead.owner?.name}-এর দায়িত্বে আছে। আপনি নিচে টিম নোট/মন্তব্য যোগ করতে পারবেন, তবে স্টেজ, প্রায়োরিটি বা মালিকানা শুধু দায়িত্বপ্রাপ্ত এজেন্ট বা ম্যানেজার পরিবর্তন করতে পারবেন।`
            : `This lead belongs to ${lead.owner?.name}. You can view details and post a Team Note below, while stage, priority, and ownership changes remain limited to ${lead.owner?.name} or a manager.`}
        </p>
      )}
      {lead.stage.kind === "LOST" && lead.lostReason && <p className="mt-2 text-sm text-muted">Lost reason: {lead.lostReason}</p>}

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          {editable && (
            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <PhoneCall size={18} className="text-jade" />
                  {isBn ? "কল ও ফলো-আপ লগ করুন" : "Call & Follow-up Log"}
                </h2>
              </div>
              <CallLoggerForm
                leadId={lead.id}
                contactName={lead.contact.name}
                phone={lead.contact.phone}
                initialNeed={lead.need}
                initialCallStatus={lead.callStatus}
                initialFollowUp={lead.nextFollowUpAt ? toLocalInput(lead.nextFollowUpAt) : ""}
                initialOwnerId={lead.ownerId}
                team={team}
                canAssign={canManage}
                currentUserId={user.id}
                allowSelfEscalation={ws.allowSelfEscalation}
                lang={lang}
                needs={ws.needs}
                callStatuses={ws.callStatuses}
                defaultFollowUpHour={ws.defaultFollowUpHour}
              />
            </Card>
          )}

          <section>
            <h2 className="pb-3 text-lg font-semibold">{isBn ? "নোট ও অ্যাক্টিভিটি টাইমলাইন" : "Notes & Activity Timeline"}</h2>
            <ActivityComposer
              leadId={lead.id}
              isTeamNote={!editable}
              ownerName={lead.owner?.name ?? null}
              lang={lang}
            />
            <ol className="relative mt-5 space-y-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-line">
              {lead.activities.map((a) => {
                const metaStatus = a.meta?.callStatus ? resolveCallStatus(a.meta.callStatus, ws.callStatuses) : undefined;
                const metaNeed = a.meta?.need ? resolveNeedLabel(a.meta.need, lang, ws.needs) : "";
                const isCommentActivity = ["NOTE", "CALL", "MEETING"].includes(a.type);
                const isTeamNote =
                  a.meta?.isTeamNote === "true" ||
                  Boolean(lead.ownerId && a.user?.id && a.user.id !== lead.ownerId && isCommentActivity);
                const authorName = a.user?.name ?? "Inflow";
                return (
                  <li key={a.id} className="relative pl-7">
                    <span className={`absolute left-0 top-1.5 h-[11px] w-[11px] rounded-full ring-4 ring-canvas ${isTeamNote ? "bg-sky-500" : activityTone[a.type] ?? "bg-faint"}`} />
                    <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ink/10 px-1 text-[10px] font-semibold text-ink-2">
                        {initials(authorName)}
                      </span>
                      <span className="font-semibold text-ink">{authorName}</span>
                      <span>
                        {a.type === "CALL" ? "logged a call" : a.type === "MEETING" ? "logged a meeting" : a.type === "NOTE" ? "added a note" : ""}
                      </span>
                      {isTeamNote && (
                        <span className="inline-flex items-center rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
                          Team Note
                        </span>
                      )}
                      <span>· {elapsed(a.createdAt)} ago</span>
                      <span className="text-[11px] text-faint">({formatDateTime(a.createdAt)})</span>
                    </div>
                    {a.meta && (metaStatus || metaNeed) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {metaStatus && (
                          <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", metaStatus.badgeClass)}>
                            {isBn ? metaStatus.labelBn : metaStatus.labelEn}
                          </span>
                        )}
                        {metaNeed && (
                          <span className="inline-flex items-center rounded-full bg-sunk px-2 py-0.5 text-[11px] font-medium text-ink-2 ring-1 ring-line">
                            {metaNeed}
                          </span>
                        )}
                      </div>
                    )}
                    <p
                      className={`mt-1.5 whitespace-pre-wrap ${
                        isCommentActivity
                          ? isTeamNote
                            ? "rounded-[10px] border-l-2 border-l-sky-500 bg-sky-50/40 px-3.5 py-2.5 ring-1 ring-sky-200/70"
                            : "rounded-[10px] bg-surface px-3.5 py-2.5 ring-1 ring-line-soft"
                          : "text-ink-2"
                      }`}
                    >
                      {a.body}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        <aside className="space-y-6">
          <Card className="p-5">
            <h2 className="pb-4 text-base font-semibold">Deal</h2>
            <DealForm
              key={`${lead.ownerId ?? "none"}-${lead.nextFollowUpAt?.toISOString() ?? ""}`}
              leadId={lead.id}
              team={team}
              canAssign={canManage}
              disabled={!editable}
              initial={{
                title: lead.title,
                value: lead.value?.toString() ?? "",
                temperature: lead.temperature,
                ownerId: lead.ownerId ?? "",
                nextFollowUpAt: lead.nextFollowUpAt ? toLocalInput(lead.nextFollowUpAt) : "",
              }}
            />
          </Card>
          <Card className="p-5">
            <h2 className="pb-4 text-base font-semibold">Contact</h2>
            <ContactForm contactId={lead.contactId} leadId={lead.id} disabled={!editable}
              initial={{ name: lead.contact.name, phone: lead.contact.phone ?? "", email: lead.contact.email ?? "", company: lead.contact.company ?? "" }} />
          </Card>
          {lead.formAnswers && (
            <Card className="p-5">
              <h2 className="text-base font-semibold">Lead form answers</h2>
              {lead.formName && <p className="text-sm text-muted">{lead.formName}</p>}
              <dl className="mt-3 space-y-2.5 text-sm">
                {Object.entries(lead.formAnswers).map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted">{k.replace(/_/g, " ").replace(/\?$/, "")}</dt>
                    <dd className="font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}
