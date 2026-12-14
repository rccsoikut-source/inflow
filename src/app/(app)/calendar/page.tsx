import { and, asc, gte, isNotNull, isNull, lt } from "drizzle-orm";
import { ChevronLeft, ChevronRight, PhoneCall } from "lucide-react";
import Link from "next/link";
import { Card, PageHeader, buttonClass, cx } from "@/components/ui";
import { db } from "@/db";
import { leads } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getLanguage } from "@/lib/i18n-server";
import { leadScope } from "@/lib/scope";
import { addDaysKey, dayKey, formatDate, formatTime, startOfDayUtc } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveCallStatus, resolveNeedLabel } from "@/lib/workspace-types";

export const metadata = { title: "Follow-up Calendar" };
export const dynamic = "force-dynamic";

const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

type Search = { month?: string };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Search> }) {
  const [user, sp, lang, ws] = await Promise.all([requireUser(), searchParams, getLanguage(), getWorkspaceConfig()]);
  const isBn = lang === "bn";
  const now = new Date();
  const today = dayKey(now);
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : today.slice(0, 7);
  const first = `${month}-01`;
  const [y, m] = month.split("-").map(Number);
  const nextMonth = new Date(Date.UTC(y!, m!, 1)).toISOString().slice(0, 7);
  const prevMonth = new Date(Date.UTC(y!, m! - 2, 1)).toISOString().slice(0, 7);
  const offset = (new Date(Date.UTC(y!, m! - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const gridStart = addDaysKey(first, -offset);
  const days = Array.from({ length: 42 }, (_, i) => addDaysKey(gridStart, i));
  const visibleDays = days[35]!.slice(0, 7) === month ? days : days.slice(0, 35);

  const [followUps, overdueFollowUps, upcomingFollowUps] = await Promise.all([
    db.query.leads.findMany({
      where: and(
        isNull(leads.closedAt),
        isNotNull(leads.nextFollowUpAt),
        gte(leads.nextFollowUpAt, startOfDayUtc(visibleDays[0]!)),
        lt(leads.nextFollowUpAt, startOfDayUtc(addDaysKey(visibleDays.at(-1)!, 1))),
        leadScope(user),
      ),
      orderBy: asc(leads.nextFollowUpAt),
      with: {
        contact: { columns: { name: true, phone: true } },
        owner: { columns: { name: true } },
        stage: { columns: { name: true, color: true } },
      },
    }),
    db.query.leads.findMany({
      where: and(
        isNull(leads.closedAt),
        isNotNull(leads.nextFollowUpAt),
        lt(leads.nextFollowUpAt, startOfDayUtc(today)),
        leadScope(user),
      ),
      orderBy: asc(leads.nextFollowUpAt),
      limit: 10,
      with: {
        contact: { columns: { name: true, phone: true } },
        owner: { columns: { name: true } },
      },
    }),
    db.query.leads.findMany({
      where: and(
        isNull(leads.closedAt),
        isNotNull(leads.nextFollowUpAt),
        gte(leads.nextFollowUpAt, startOfDayUtc(today)),
        leadScope(user),
      ),
      orderBy: asc(leads.nextFollowUpAt),
      limit: 12,
      with: {
        contact: { columns: { name: true, phone: true } },
        owner: { columns: { name: true } },
      },
    }),
  ]);

  const followUpsByDay = new Map<string, typeof followUps>();
  for (const f of followUps) {
    const k = dayKey(f.nextFollowUpAt!);
    followUpsByDay.set(k, [...(followUpsByDay.get(k) ?? []), f]);
  }

  const monthName = formatDate(startOfDayUtc(first), { month: "long", year: "numeric" });

  return (
    <div className="px-5 py-8 sm:px-8">
      <PageHeader
        title={isBn ? "ফলো-আপ ক্যালেন্ডার" : "Follow-up Calendar"}
        description={
          isBn
            ? "প্রতিটি লিডের নির্ধারিত কল ও ফলো-আপের সময়সূচী এক নজরে দেখুন।"
            : "All scheduled customer follow-up calls across your pipeline."
        }
        actions={
          <Link href="/leads" prefetch={false} className={buttonClass("primary")}>
            {isBn ? "লিডস তালিকায় যান" : "Open Leads"}
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_300px]">
        <div>
          <div className="mb-3 flex items-center gap-2">
            <h2 className="mr-auto text-xl font-semibold">{monthName}</h2>
            <Link href={`/calendar?month=${prevMonth}`} prefetch={false} className={buttonClass("secondary", "sm")} aria-label="Previous month"><ChevronLeft size={16} /></Link>
            <Link href={`/calendar?month=${today.slice(0, 7)}`} prefetch={false} className={buttonClass("secondary", "sm")}>{isBn ? "আজ" : "Today"}</Link>
            <Link href={`/calendar?month=${nextMonth}`} prefetch={false} className={buttonClass("secondary", "sm")} aria-label="Next month"><ChevronRight size={16} /></Link>
          </div>

          {/* Month grid (tablet and up) */}
          <div className="hidden overflow-hidden rounded-[var(--radius-card)] border border-line-soft bg-line-soft md:block">
            <div className="grid grid-cols-7 gap-px">
              {weekdays.map((w) => <div key={w} className="bg-sunk px-3 py-2 text-xs font-medium text-muted">{w}</div>)}
              {visibleDays.map((d) => {
                const inMonth = d.slice(0, 7) === month;
                const dayFollowUps = followUpsByDay.get(d) ?? [];
                return (
                  <div key={d} className={cx("relative min-h-[124px] bg-surface p-1.5", !inMonth && "bg-sunk/70")}>
                    <div className="flex items-center justify-between px-1 pb-1">
                      <span className={cx("tabular inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-medium",
                        d === today ? "bg-jade text-white" : inMonth ? "text-ink" : "text-faint")}>
                        {Number(d.slice(8))}
                      </span>
                      {dayFollowUps.length > 0 && (
                        <span className="tabular text-[11px] font-medium text-muted">{dayFollowUps.length}</span>
                      )}
                    </div>
                    <ul className="space-y-1">
                      {dayFollowUps.slice(0, 4).map((l) => {
                        const late = l.nextFollowUpAt! < now;
                        return (
                          <li key={l.id}>
                            <Link
                              href={`/leads/${l.id}`}
                              prefetch={false}
                              title={`${l.contact.name} · ${l.need ? resolveNeedLabel(l.need, lang, ws.needs) : l.title}${l.owner ? ` (${l.owner.name})` : ""}`}
                              className={cx(
                                "block rounded-[6px] px-1.5 py-1 text-[11.5px] leading-tight hover:brightness-[.97] border-l-[3px]",
                                late
                                  ? "bg-coral-wash/90 border-coral text-[#8c270b] ring-1 ring-coral/30"
                                  : "bg-amber-wash/90 border-amber text-[#6c4800] ring-1 ring-amber/30",
                              )}
                            >
                              <span className="flex items-center gap-1">
                                <PhoneCall size={10} className="shrink-0" />
                                <span className="tabular font-semibold">{formatTime(l.nextFollowUpAt!).replace(" ", "")}</span>
                                {l.owner && <span className="ml-auto truncate text-[10px] opacity-80">{l.owner.name.split(" ")[0]}</span>}
                              </span>
                              <span className="mt-0.5 block truncate font-medium">{l.contact.name}</span>
                            </Link>
                          </li>
                        );
                      })}
                      {dayFollowUps.length > 4 && <li className="px-1.5 text-xs text-muted">+{dayFollowUps.length - 4} more</li>}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Agenda (phones) */}
          <ol className="space-y-4 md:hidden">
            {[...followUpsByDay.keys()].sort().filter((d) => d.slice(0, 7) === month).map((d) => {
              const dayF = followUpsByDay.get(d) ?? [];
              return (
                <li key={d}>
                  <p className="pb-1.5 text-sm font-semibold">{d === today ? "Today" : formatDate(startOfDayUtc(d), { weekday: "long", day: "numeric", month: "short" })}</p>
                  <ul className="space-y-1.5">
                    {dayF.map((l) => (
                      <li key={l.id}>
                        <Link href={`/leads/${l.id}`} prefetch={false} className="flex items-center gap-3 rounded-[10px] border-l-[3px] border-amber bg-amber-wash/80 px-3 py-2.5 text-sm text-[#6c4800] ring-1 ring-amber/30">
                          <PhoneCall size={14} className="shrink-0" />
                          <span className="tabular w-16 shrink-0 font-semibold">{formatTime(l.nextFollowUpAt!)}</span>
                          <span className="min-w-0 flex-1 truncate font-medium">{l.contact.name} · {l.need ? resolveNeedLabel(l.need, lang, ws.needs) : l.title}</span>
                          {l.owner && <span className="text-xs opacity-75">{l.owner.name.split(" ")[0]}</span>}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
            {followUpsByDay.size === 0 && <p className="text-muted">{isBn ? "এই মাসে কোনো ফলো-আপ নেই।" : "No follow-ups scheduled this month."}</p>}
          </ol>

          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Legend">
            <li className="flex items-center gap-1.5"><span className="h-3 w-4 rounded-[3px] bg-amber-wash border-l-[3px] border-amber ring-1 ring-amber/30" />{isBn ? "নির্ধারিত ফলো-আপ" : "Scheduled follow-up"}</li>
            <li className="flex items-center gap-1.5"><span className="h-3 w-4 rounded-[3px] bg-coral-wash border-l-[3px] border-coral ring-1 ring-coral/30" />{isBn ? "সময় অতিক্রান্ত (Overdue)" : "Overdue follow-up"}</li>
          </ul>
        </div>

        <aside className="space-y-6">
          {overdueFollowUps.length > 0 && (
            <Card className="p-4 border-coral/30 bg-coral-wash/30">
              <h2 className="pb-3 text-base font-semibold text-[#8c270b]">
                {isBn ? "বকেয়া ফলো-আপ (Overdue)" : "Overdue follow-ups"}
              </h2>
              <ul className="space-y-2">
                {overdueFollowUps.map((l) => (
                  <li key={l.id}>
                    <Link href={`/leads/${l.id}`} prefetch={false} className="block rounded-[10px] border border-coral/30 bg-surface p-2.5 hover:border-coral">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-coral flex items-center gap-1">
                          <PhoneCall size={11} />
                          {formatDate(l.nextFollowUpAt!, { month: "short", day: "numeric" })} · {formatTime(l.nextFollowUpAt!)}
                        </span>
                        {l.owner && <span className="text-muted truncate">{l.owner.name.split(" ")[0]}</span>}
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold">{l.contact.name}</p>
                      <p className="truncate text-xs text-muted">
                        {l.need ? resolveNeedLabel(l.need, lang, ws.needs) : l.title}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <div>
            <h2 className="pb-3 text-base font-semibold">{isBn ? "আসন্ন ফলো-আপ সমূহ" : "Upcoming follow-ups"}</h2>
            {upcomingFollowUps.length === 0 ? (
              <p className="text-sm text-muted">{isBn ? "কোনো ফলো-আপ শিডিউল করা নেই।" : "No upcoming lead follow-ups."}</p>
            ) : (
              <ul className="space-y-2">
                {upcomingFollowUps.map((l) => (
                  <li key={l.id}>
                    <Link href={`/leads/${l.id}`} prefetch={false} className="block rounded-[12px] border border-line-soft bg-surface p-3 hover:border-jade/50">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-amber flex items-center gap-1">
                          <PhoneCall size={11} />
                          {formatDate(l.nextFollowUpAt!, { month: "short", day: "numeric" })} · {formatTime(l.nextFollowUpAt!)}
                        </span>
                        {l.owner && <span className="text-muted truncate">{l.owner.name.split(" ")[0]}</span>}
                      </div>
                      <p className="mt-1 truncate text-sm font-semibold">{l.contact.name}</p>
                      <p className="truncate text-xs text-muted">
                        {l.need ? resolveNeedLabel(l.need, lang, ws.needs) : l.title}
                        {l.callStatus ? ` · ${(() => { const cs = resolveCallStatus(l.callStatus, ws.callStatuses); return cs ? (isBn ? cs.labelBn : cs.labelEn) : l.callStatus; })()}` : ""}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
