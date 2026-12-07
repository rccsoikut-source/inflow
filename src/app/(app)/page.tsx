import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, lte, sql, sum } from "drizzle-orm";
import { db } from "@/db";
import { activities, leads, pipelineStages, users } from "@/db/schema";
import { hasRole, requireUser } from "@/lib/auth";
import { money } from "@/lib/format";
import { getLanguage } from "@/lib/i18n-server";
import { leadScope } from "@/lib/scope";
import { addDaysKey, dayKey, formatDate, formatTime, startOfDayUtc, toLocalInput } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveCallStatus, resolveNeedLabel } from "@/lib/workspace-types";
import { DashboardFollowUpCalendar, TeamFollowUpMonitor, type DashboardFollowUpLead } from "./dashboard-followups";
import { BulkImportButton } from "./leads/bulk-import";
import { ExportFollowUpsButton } from "./leads/export-report-button";
import { NewLeadButton } from "./leads/new-lead";

export const metadata = { title: "Today" };
export const dynamic = "force-dynamic";

function greeting(now: Date, isBn: boolean) {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: process.env.APP_TIMEZONE || "Asia/Dhaka",
    }).format(now),
  );
  if (isBn) {
    return h < 12 ? "শুভ সকাল" : h < 17 ? "শুভ অপরাহ্ন" : "শুভ সন্ধ্যা";
  }
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function TodayPage() {
  const [user, lang, ws] = await Promise.all([requireUser(), getLanguage(), getWorkspaceConfig()]);
  const isBn = lang === "bn";
  const canManage = hasRole(user, "MANAGER");
  const now = new Date();
  const today = dayKey(now);
  const startToday = startOfDayUtc(today);
  const endToday = startOfDayUtc(addDaysKey(today, 1));
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);

  const [allOpenLeads, team, stages, [newLeads], [openLeadsCount], [callsWeek], [pipeline]] = await Promise.all([
    db.query.leads.findMany({
      where: and(isNull(leads.closedAt), leadScope(user)),
      orderBy: [
        sql`CASE WHEN ${leads.priority} = 'HIGH' THEN 0 WHEN ${leads.priority} = 'MEDIUM' THEN 1 ELSE 2 END`,
        asc(leads.nextFollowUpAt),
        desc(leads.updatedAt),
      ],
      limit: 120,
      with: {
        contact: { columns: { name: true, phone: true } },
        stage: { columns: { name: true, color: true } },
        owner: { columns: { id: true, name: true } },
        activities: {
          where: inArray(activities.type, ["CALL", "NOTE"]),
          orderBy: desc(activities.createdAt),
        },
      },
    }),
    db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name)),
    db.select({ id: pipelineStages.id, name: pipelineStages.name }).from(pipelineStages).where(eq(pipelineStages.kind, "OPEN")).orderBy(asc(pipelineStages.position)),
    db.select({ n: count() }).from(leads).where(gte(leads.createdAt, startToday)),
    db.select({ n: count() }).from(leads).where(and(isNull(leads.closedAt), leadScope(user))),
    db.select({ n: count() }).from(activities).where(and(eq(activities.type, "CALL"), gte(activities.createdAt, weekAgo))),
    db
      .select({ v: sum(leads.value) })
      .from(leads)
      .innerJoin(pipelineStages, eq(pipelineStages.id, leads.stageId))
      .where(and(eq(pipelineStages.kind, "OPEN"), leadScope(user))),
  ]);

  const dashboardLeads: DashboardFollowUpLead[] = allOpenLeads.map((l) => {
    const statusOpt = resolveCallStatus(l.callStatus, ws.callStatuses);
    const fu = l.nextFollowUpAt;
    const isOverdue = Boolean(fu && fu < now);
    const fuDay = fu ? dayKey(fu) : null;
    const fuDisplay = fu
      ? fuDay === today
        ? `${isBn ? "আজ" : "Today"} ${formatTime(fu)}`
        : `${formatDate(fu, { month: "short", day: "numeric" })} · ${formatTime(fu)}`
      : null;

    return {
      id: l.id,
      title: l.title,
      priority: l.priority,
      contactName: l.contact.name,
      contactPhone: l.contact.phone,
      stageName: l.stage.name,
      stageColor: l.stage.color,
      ownerId: l.ownerId,
      ownerName: l.owner?.name ?? null,
      need: l.need,
      needLabel: l.need ? resolveNeedLabel(l.need, lang, ws.needs) : null,
      callStatus: l.callStatus,
      callStatusLabel: statusOpt ? (isBn ? statusOpt.labelBn : statusOpt.labelEn) : l.callStatus,
      callStatusClass: statusOpt?.badgeClass ?? null,
      followUpIso: fu ? fu.toISOString() : null,
      followUpDayKey: fuDay,
      followUpInput: fu ? toLocalInput(fu) : "",
      followUpDisplay: fuDisplay,
      isOverdue,
      latestNote: l.activities[0]?.body ?? null,
      notesCount: l.activities.length,
    };
  });

  const dueTodayCount = dashboardLeads.filter((l) => l.followUpIso && (l.isOverdue || l.followUpDayKey === today)).length;
  const overdueCount = dashboardLeads.filter((l) => l.isOverdue).length;

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-8 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <div>
          <p className="text-muted">{formatDate(now, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h1 className="mt-1 text-[34px] font-semibold leading-tight">
            {greeting(now, isBn)}, {user.name.split(" ")[0]}.
          </h1>
          <p className="mt-1 max-w-[65ch] text-[15px] text-ink-2">
            {dueTodayCount === 0
              ? isBn
                ? "আজকের জন্য কোনো বকেয়া ফলো-আপ নেই। নিচে আপনার ক্যালেন্ডার ও টিমের লিডগুলো দেখুন।"
                : "No follow-ups due today. Review your follow-up calendar and assigned leads below."
              : overdueCount > 0
              ? isBn
                ? `আজ ও বকেয়া মিলিয়ে ${dueTodayCount} টি ফলো-আপ রয়েছে (যার মধ্যে ${overdueCount} টির সময় অতিক্রান্ত হয়েছে)।`
                : `${dueTodayCount} follow-up${dueTodayCount === 1 ? "" : "s"} due (${overdueCount} overdue).`
              : isBn
              ? `আজকের জন্য ${dueTodayCount} টি ফলো-আপ নির্ধারিত আছে।`
              : `${dueTodayCount} follow-up${dueTodayCount === 1 ? "" : "s"} scheduled for today.`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportFollowUpsButton ownerId={canManage ? "ALL" : user.id} lang={lang} />
          <BulkImportButton
            stages={stages}
            team={team}
            canAssign={canManage}
            lang={lang}
            needs={ws.needs}
            leadSources={ws.leadSources}
            require11DigitPhone={ws.require11DigitPhone}
            allowSelfEscalation={ws.allowSelfEscalation}
          />
          <NewLeadButton
            stages={stages}
            team={team}
            canAssign={canManage}
            lang={lang}
            needs={ws.needs}
            leadSources={ws.leadSources}
            require11DigitPhone={ws.require11DigitPhone}
            allowSelfEscalation={ws.allowSelfEscalation}
          />
        </div>
      </header>

      <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line-soft bg-line-soft lg:grid-cols-4">
        {[
          { label: isBn ? "আজকের নতুন লিড" : "New leads today", value: String(newLeads?.n ?? 0) },
          { label: isBn ? "চলমান লিডস" : "Open leads", value: String(openLeadsCount?.n ?? 0) },
          { label: isBn ? "গত ৭ দিনের কল লগ" : "Calls logged (7 days)", value: String(callsWeek?.n ?? 0) },
          { label: isBn ? "ওপেন পাইপলাইন" : "Open pipeline", value: money(pipeline?.v ? Number(pipeline.v) : 0) },
        ].map((k) => (
          <div key={k.label} className="bg-surface px-5 py-4">
            <dt className="text-[13px] text-muted">{k.label}</dt>
            <dd className="tabular mt-1 font-display text-[26px] font-semibold">{k.value}</dd>
          </div>
        ))}
      </dl>

      <div className="space-y-6">
        <DashboardFollowUpCalendar
          leads={dashboardLeads}
          todayKey={today}
          team={team}
          canManage={canManage}
          currentUserId={user.id}
          allowSelfEscalation={ws.allowSelfEscalation}
          lang={lang}
          needs={ws.needs}
          callStatuses={ws.callStatuses}
          defaultFollowUpHour={ws.defaultFollowUpHour}
        />

        <TeamFollowUpMonitor
          leads={dashboardLeads}
          team={team}
          canManage={canManage}
          currentUserId={user.id}
          lang={lang}
          needs={ws.needs}
          callStatuses={ws.callStatuses}
          defaultFollowUpHour={ws.defaultFollowUpHour}
          allowSelfEscalation={ws.allowSelfEscalation}
        />
      </div>
    </div>
  );
}
