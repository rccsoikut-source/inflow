"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, PhoneCall, Users } from "lucide-react";
import Link from "next/link";
import { Avatar, Badge, Card, cx } from "@/components/ui";
import type { Priority } from "@/db/schema";
import type { Language } from "@/lib/i18n";
import {
  DEFAULT_CALL_STATUSES,
  DEFAULT_NEEDS,
  type CallStatusOption,
  type LeadNeedOption,
} from "@/lib/workspace-types";
import { AssignFollowUpButton, ClaimLeadButton } from "./leads/assign-controls";
import { QuickCallButton } from "./leads/call-logger";
import { ExportFollowUpsButton } from "./leads/export-report-button";
import { HighPriorityDot, PrioritySelect, sortByPriority } from "./leads/priority-control";

export type DashboardFollowUpLead = {
  id: string;
  title: string;
  priority: Priority;
  contactName: string;
  contactPhone: string | null;
  stageName: string;
  stageColor: string;
  ownerId: string | null;
  ownerName: string | null;
  need: string | null;
  needLabel: string | null;
  callStatus: string | null;
  callStatusLabel: string | null;
  callStatusClass: string | null;
  followUpIso: string | null;
  followUpDayKey: string | null; // YYYY-MM-DD in app timezone
  followUpInput: string;
  followUpDisplay: string | null;
  isOverdue: boolean;
  latestNote: string | null;
  notesCount: number;
};

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function addDays(dayStr: string, delta: number) {
  const [y, m, d] = dayStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + delta));
  return dt.toISOString().slice(0, 10);
}

export function DashboardFollowUpCalendar({
  leads,
  todayKey,
  team,
  canManage,
  currentUserId,
  allowSelfEscalation = true,
  lang = "en",
  needs = DEFAULT_NEEDS,
  callStatuses = DEFAULT_CALL_STATUSES,
  defaultFollowUpHour = 10,
}: {
  leads: DashboardFollowUpLead[];
  todayKey: string;
  team: { id: string; name: string }[];
  canManage: boolean;
  currentUserId?: string;
  allowSelfEscalation?: boolean;
  lang?: Language;
  needs?: LeadNeedOption[];
  callStatuses?: CallStatusOption[];
  defaultFollowUpHour?: number;
}) {
  const isBn = lang === "bn";
  const [month, setMonth] = useState(todayKey.slice(0, 7));
  const [selectedDay, setSelectedDay] = useState<string | null>(todayKey);

  const byDay = useMemo(() => {
    const map = new Map<string, DashboardFollowUpLead[]>();
    for (const l of leads) {
      if (!l.followUpDayKey) continue;
      map.set(l.followUpDayKey, [...(map.get(l.followUpDayKey) ?? []), l]);
    }
    return map;
  }, [leads]);

  const { visibleDays, monthLabel } = useMemo(() => {
    const first = `${month}-01`;
    const [y, m] = month.split("-").map(Number);
    const offset = (new Date(Date.UTC(y!, m! - 1, 1)).getUTCDay() + 6) % 7;
    const start = addDays(first, -offset);
    const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
    const trimmed = days[35]!.slice(0, 7) === month ? days : days.slice(0, 35);
    const label = new Intl.DateTimeFormat(isBn ? "bn-BD" : "en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(y!, m! - 1, 1)));
    return { visibleDays: trimmed, monthLabel: label };
  }, [month, isBn]);

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const next = new Date(Date.UTC(y!, m! - 1 + delta, 1)).toISOString().slice(0, 7);
    setMonth(next);
  };

  const dayLeads = useMemo(() => {
    if (!selectedDay) {
      return leads.filter((l) => l.followUpIso);
    }
    if (selectedDay === todayKey) {
      // On today, show today's AND overdue follow-ups so nothing is missed
      return leads.filter((l) => l.followUpDayKey === todayKey || l.isOverdue);
    }
    return byDay.get(selectedDay) ?? [];
  }, [selectedDay, todayKey, leads, byDay]);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-5 py-4">
        <div className="flex items-center gap-2">
          <CalendarDays size={18} className="text-jade" />
          <h2 className="text-lg font-semibold">
            {isBn ? "ফলো-আপ ক্যালেন্ডার" : "Follow-up Calendar"}
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="rounded-md border border-line bg-surface p-1 text-muted hover:text-ink"
            aria-label="Previous month"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="min-w-[116px] text-center text-xs font-semibold">{monthLabel}</span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="rounded-md border border-line bg-surface p-1 text-muted hover:text-ink"
            aria-label="Next month"
          >
            <ChevronRight size={15} />
          </button>
          <button
            type="button"
            onClick={() => {
              setMonth(todayKey.slice(0, 7));
              setSelectedDay(todayKey);
            }}
            className="ml-1 rounded-md border border-line bg-surface px-2 py-1 text-xs font-medium text-ink-2 hover:bg-sunk"
          >
            {isBn ? "আজ" : "Today"}
          </button>
          <Link href="/calendar" prefetch={false} className="ml-2 text-xs font-medium text-jade hover:underline">
            {isBn ? "পূর্ণ ক্যালেন্ডার" : "Full view"}
          </Link>
        </div>
      </div>

      <div className="grid divide-y divide-line-soft lg:grid-cols-[320px_1fr] lg:divide-x lg:divide-y-0">
        {/* Mini Month Calendar Grid */}
        <div className="p-4">
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted mb-1.5">
            {WEEKDAYS.map((w) => (
              <div key={w} className="py-1">{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {visibleDays.map((d) => {
              const inMonth = d.slice(0, 7) === month;
              const items = byDay.get(d) ?? [];
              const hasOverdue = items.some((x) => x.isOverdue);
              const isSelected = selectedDay === d;
              const isToday = d === todayKey;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDay(isSelected ? null : d)}
                  className={cx(
                    "relative flex h-10 flex-col items-center justify-center rounded-lg text-xs transition",
                    isSelected
                      ? "bg-ink text-white font-semibold"
                      : isToday
                      ? "bg-jade-wash text-jade-deep font-semibold ring-1 ring-jade/30"
                      : inMonth
                      ? "hover:bg-sunk text-ink"
                      : "text-faint hover:bg-sunk/60",
                  )}
                >
                  <span className="tabular">{Number(d.slice(8))}</span>
                  {items.length > 0 && (
                    <span
                      className={cx(
                        "mt-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none",
                        isSelected
                          ? "bg-white text-ink"
                          : hasOverdue
                          ? "bg-coral text-white"
                          : "bg-amber text-white",
                      )}
                    >
                      {items.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-amber" /> {isBn ? "নির্ধারিত" : "Scheduled"}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-coral" /> {isBn ? "সময় অতিক্রান্ত" : "Overdue"}
            </span>
            <button
              type="button"
              onClick={() => setSelectedDay(null)}
              className={cx("underline hover:text-ink", selectedDay === null && "font-semibold text-jade")}
            >
              {isBn ? "সব দেখুন" : "All scheduled"}
            </button>
          </div>
        </div>

        {/* Selected Date Follow-ups List */}
        <div className="flex flex-col">
          <div className="flex items-center justify-between border-b border-line-soft bg-canvas/50 px-4 py-2.5 text-xs">
            <span className="font-semibold text-ink-2">
              {selectedDay === todayKey
                ? isBn
                  ? "আজকের ও বকেয়া ফলো-আপ"
                  : "Due Today & Overdue"
                : selectedDay
                ? isBn
                  ? `${selectedDay} তারিখের ফলো-আপ`
                  : `Follow-ups on ${selectedDay}`
                : isBn
                ? "সব নির্ধারিত ফলো-আপ"
                : "All Scheduled Follow-ups"}
            </span>
            <span className="tabular text-muted">{dayLeads.length} {isBn ? "টি" : "leads"}</span>
          </div>

          {dayLeads.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
              <PhoneCall size={24} className="text-faint mb-2" />
              <p className="text-sm font-medium text-ink-2">
                {isBn ? "এই তারিখে কোনো ফলো-আপ নেই" : "No follow-ups on this date"}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {isBn
                  ? "যেকোনো লিডে কল করে ফলো-আপ তারিখ সেট করলে এখানে ও ক্যালেন্ডারে দেখাবে।"
                  : "Log a call on any lead with a follow-up date to see it here."}
              </p>
            </div>
          ) : (
            <ul className="max-h-[340px] divide-y divide-line-soft overflow-y-auto">
              {dayLeads.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-sunk/60">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/leads/${l.id}`} prefetch={false} className="font-semibold text-ink hover:underline">
                        {l.contactName}
                      </Link>
                      {l.callStatusLabel && (
                        <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset", l.callStatusClass)}>
                          {l.callStatusLabel}
                        </span>
                      )}
                      {l.needLabel && (
                        <span className="rounded bg-sunk px-1.5 py-0.5 text-[10.5px] font-medium text-ink-2 ring-1 ring-line-soft">
                          {l.needLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {l.title} · {l.stageName}
                      {l.ownerName ? ` · 👤 ${l.ownerName}` : ""}
                    </p>
                    {l.latestNote && (
                      <p className="mt-1 line-clamp-1 text-xs text-ink-2 italic">“{l.latestNote}”</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {l.followUpDisplay && (
                      <span className={cx("tabular text-xs font-semibold mr-1", l.isOverdue ? "text-coral" : "text-ink-2")}>
                        {l.followUpDisplay}
                      </span>
                    )}
                    {l.ownerId !== currentUserId && (canManage || (!l.ownerId && allowSelfEscalation)) && (
                      <ClaimLeadButton leadId={l.id} lang={lang} compact />
                    )}
                    {canManage && (
                      <AssignFollowUpButton
                        leadId={l.id}
                        contactName={l.contactName}
                        currentOwnerId={l.ownerId}
                        currentOwnerName={l.ownerName}
                        initialFollowUp={l.followUpInput}
                        team={team}
                        currentUserId={currentUserId}
                        lang={lang}
                        defaultFollowUpHour={defaultFollowUpHour}
                        mode="owner"
                        compact
                      />
                    )}
                    {(() => {
                      const canEdit = canManage || !l.ownerId || l.ownerId === currentUserId;
                      return canEdit ? (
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
                          currentUserId={currentUserId}
                          allowSelfEscalation={allowSelfEscalation}
                          lang={lang}
                          needs={needs}
                          callStatuses={callStatuses}
                          defaultFollowUpHour={defaultFollowUpHour}
                          compact
                        />
                      ) : (
                        <Link
                          href={`/leads/${l.id}`}
                          prefetch={false}
                          className="inline-flex h-7 items-center rounded-[var(--radius-control)] border border-line bg-surface px-2 text-xs font-medium text-ink-2 hover:border-faint"
                        >
                          {isBn ? "দেখুন" : "View"}
                        </Link>
                      );
                    })()}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}

export function TeamFollowUpMonitor({
  leads,
  team,
  canManage,
  currentUserId,
  lang = "en",
  needs = DEFAULT_NEEDS,
  callStatuses = DEFAULT_CALL_STATUSES,
  defaultFollowUpHour = 10,
  allowSelfEscalation = true,
}: {
  leads: DashboardFollowUpLead[];
  team: { id: string; name: string }[];
  canManage: boolean;
  currentUserId: string;
  lang?: Language;
  needs?: LeadNeedOption[];
  callStatuses?: CallStatusOption[];
  defaultFollowUpHour?: number;
  allowSelfEscalation?: boolean;
}) {
  const isBn = lang === "bn";
  const [items, setItems] = useState(leads);
  const hasOwnLeads = leads.some((l) => l.ownerId === currentUserId);
  const [selectedOwner, setSelectedOwner] = useState<string>(canManage || !hasOwnLeads ? "ALL" : currentUserId);

  useEffect(() => {
    setItems(leads);
  }, [leads]);

  const statsByOwner = useMemo(() => {
    const map = new Map<string, { total: number; overdue: number }>();
    for (const l of items) {
      const key = l.ownerId ?? "UNASSIGNED";
      const cur = map.get(key) ?? { total: 0, overdue: 0 };
      cur.total += 1;
      if (l.isOverdue) cur.overdue += 1;
      map.set(key, cur);
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const base =
      selectedOwner === "ALL"
        ? items
        : selectedOwner === "UNASSIGNED"
        ? items.filter((l) => !l.ownerId)
        : items.filter((l) => l.ownerId === selectedOwner);
    return sortByPriority(base);
  }, [items, selectedOwner]);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Users size={18} className="text-jade" />
            {canManage
              ? isBn
                ? "টিম ফলো-আপ মনিটর (কে কোন লিড ফলো-আপ করছে)"
                : "Team Follow-up Monitor (Who is following up on which lead)"
              : isBn
              ? "আমার এস্কেলেট করা লিডস ও ফলো-আপ"
              : "My Escalated Leads & Follow-ups"}
          </h2>
          <p className="text-xs text-muted mt-0.5">
            {canManage
              ? isBn
                ? "এডমিন ড্যাশবোর্ড থেকে প্রতিটি এম্প্লয়ির অ্যাসাইন ও এস্কেলেট করা লিডের অবস্থা, নোট ও ফলো-আপ তারিখ দেখুন।"
                : "Track every employee's escalated leads, customer needs, call notes, and follow-up schedule."
              : isBn
              ? "আপনাকে এস্কেলেট করা লিডগুলোতে কল করুন, কাস্টমারের প্রয়োজন ও নোট লিখুন এবং ফলো-আপ তারিখ সেট করুন।"
              : "Call leads escalated to you, record customer needs & multiple notes, and schedule follow-ups."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <ExportFollowUpsButton ownerId={selectedOwner} lang={lang} compact />
          <Link href="/leads?view=list" prefetch={false} className="text-xs font-medium text-jade hover:underline">
            {isBn ? "সব লিডস দেখুন" : "Open leads list"}
          </Link>
        </div>
      </div>

      {/* Employee Filter Pills (visible to all team members so new users see previous team leads) */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-line-soft bg-canvas/50 px-5 py-2.5">
        <button
          type="button"
          onClick={() => setSelectedOwner("ALL")}
          className={cx(
            "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition",
            selectedOwner === "ALL"
              ? "border-ink bg-ink text-white"
              : "border-line bg-surface text-muted hover:text-ink",
          )}
        >
          {isBn ? "সবাই" : "All Team"} ({items.length})
        </button>
        {!canManage && (
          <button
            type="button"
            onClick={() => setSelectedOwner(currentUserId)}
            className={cx(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
              selectedOwner === currentUserId
                ? "border-jade bg-jade text-white"
                : "border-line bg-surface text-ink-2 hover:border-faint",
            )}
          >
            <span>{isBn ? "আমার লিডস" : "My Leads"}</span>
            <span className={cx("tabular rounded-full px-1.5 text-[10px] font-semibold", selectedOwner === currentUserId ? "bg-white/20 text-white" : "bg-sunk text-muted")}>
              {statsByOwner.get(currentUserId)?.total ?? 0}
            </span>
          </button>
        )}
        {team
          .filter((u) => canManage || u.id !== currentUserId)
          .map((u) => {
            const st = statsByOwner.get(u.id) ?? { total: 0, overdue: 0 };
            const active = selectedOwner === u.id;
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => setSelectedOwner(u.id)}
                className={cx(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
                  active
                    ? "border-jade bg-jade text-white"
                    : "border-line bg-surface text-ink-2 hover:border-faint",
                )}
              >
                <span>{u.name.split(" ")[0]}</span>
                <span className={cx("tabular rounded-full px-1.5 text-[10px] font-semibold", active ? "bg-white/20 text-white" : "bg-sunk text-muted")}>
                  {st.total}
                </span>
                {st.overdue > 0 && (
                  <span className="tabular rounded-full bg-coral px-1.5 text-[10px] font-semibold text-white">
                    {st.overdue} late
                  </span>
                )}
              </button>
            );
          })}
        {(statsByOwner.get("UNASSIGNED")?.total ?? 0) > 0 && (
          <button
            type="button"
            onClick={() => setSelectedOwner("UNASSIGNED")}
            className={cx(
              "shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition",
              selectedOwner === "UNASSIGNED"
                ? "border-amber bg-amber text-white"
                : "border-line bg-surface text-muted hover:text-ink",
            )}
          >
            {isBn ? "কালেক্টেড পুল" : "Collected Pool"} ({statsByOwner.get("UNASSIGNED")?.total ?? 0})
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted">
          {isBn ? "এই তালিকায় কোনো লিড নেই।" : "No open leads in this view."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead className="border-b border-line-soft text-[12px] text-muted bg-canvas/30">
              <tr>
                <th className="px-5 py-2.5 font-medium">{isBn ? "লিড ও ফোন" : "Lead & Phone"}</th>
                <th className="px-3 py-2.5 font-medium">{isBn ? "প্রায়োরিটি" : "Priority"}</th>
                <th className="px-3 py-2.5 font-medium">{isBn ? "প্রয়োজন (Need)" : "Requirement / Need"}</th>
                <th className="px-3 py-2.5 font-medium">{isBn ? "আগ্রহের অবস্থা" : "Interest Status"}</th>
                <th className="px-3 py-2.5 font-medium">{isBn ? "সর্বশেষ নোট" : "Latest Note"}</th>
                <th className="px-3 py-2.5 font-medium">{isBn ? "ফলো-আপ" : "Next Follow-up"}</th>
                <th className="px-3 py-2.5 font-medium">{isBn ? "দায়িত্বপ্রাপ্ত" : "Assigned To"}</th>
                <th className="px-5 py-2.5 text-right font-medium">{isBn ? "অ্যাকশন" : "Action"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft text-sm">
              {filtered.map((l) => (
                <tr
                  key={l.id}
                  className={cx(
                    "transition-colors",
                    l.priority === "HIGH"
                      ? "border-l-4 border-l-purple-600 bg-purple-50/70 hover:bg-purple-100/60"
                      : "hover:bg-sunk/50",
                  )}
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Link href={`/leads/${l.id}`} prefetch={false} className="font-semibold text-ink hover:underline">
                        {l.contactName}
                      </Link>
                      {l.priority === "HIGH" && <HighPriorityDot />}
                    </div>
                    <span className="block text-xs text-muted truncate max-w-[190px]">{l.title}</span>
                    {l.contactPhone && (
                      <a href={`tel:${l.contactPhone}`} className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-jade hover:underline">
                        <PhoneCall size={11} /> {l.contactPhone}
                      </a>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <PrioritySelect
                      leadId={l.id}
                      value={l.priority}
                      onOptimisticChange={(next) =>
                        setItems((prev) => prev.map((x) => (x.id === l.id ? { ...x, priority: next } : x)))
                      }
                      lang={lang}
                      compact
                      disabled={!canManage && Boolean(l.ownerId && l.ownerId !== currentUserId)}
                    />
                  </td>
                  <td className="px-3 py-3">
                    {l.needLabel ? (
                      <span className="inline-block rounded-md bg-sunk px-2 py-0.5 text-xs font-medium text-ink-2 ring-1 ring-line-soft">
                        {l.needLabel}
                      </span>
                    ) : (
                      <span className="text-xs text-faint">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {l.callStatusLabel ? (
                      <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", l.callStatusClass)}>
                        {l.callStatusLabel}
                      </span>
                    ) : (
                      <Badge><span className="h-1.5 w-1.5 rounded-full" style={{ background: l.stageColor }} />{l.stageName}</Badge>
                    )}
                  </td>
                  <td className="max-w-[230px] px-3 py-3">
                    {l.latestNote ? (
                      <div>
                        <p className="line-clamp-2 text-xs text-ink-2">{l.latestNote}</p>
                        {l.notesCount > 1 && (
                          <Link href={`/leads/${l.id}`} prefetch={false} className="text-[10.5px] font-medium text-jade hover:underline">
                            +{l.notesCount - 1} {isBn ? "টি আগের নোট" : "more notes"}
                          </Link>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-faint">{isBn ? "নোট নেই" : "No notes yet"}</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {l.followUpDisplay ? (
                      <span className={cx("tabular text-xs font-semibold", l.isOverdue ? "text-coral" : "text-ink-2")}>
                        {l.followUpDisplay}
                      </span>
                    ) : (
                      <span className="text-xs text-faint">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    {canManage ? (
                      <AssignFollowUpButton
                        leadId={l.id}
                        contactName={l.contactName}
                        currentOwnerId={l.ownerId}
                        currentOwnerName={l.ownerName}
                        initialFollowUp={l.followUpInput}
                        team={team}
                        currentUserId={currentUserId}
                        lang={lang}
                        defaultFollowUpHour={defaultFollowUpHour}
                        mode="owner"
                      />
                    ) : l.ownerName ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium">
                        <Avatar name={l.ownerName} size={22} />
                        <span>{l.ownerName.split(" ")[0]}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-amber font-medium">{isBn ? "আনঅ্যাসাইনড" : "Unassigned"}</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {l.ownerId !== currentUserId && (canManage || (!l.ownerId && allowSelfEscalation)) && (
                        <ClaimLeadButton leadId={l.id} lang={lang} compact />
                      )}
                      {canManage || !l.ownerId || l.ownerId === currentUserId ? (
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
                          currentUserId={currentUserId}
                          allowSelfEscalation={allowSelfEscalation}
                          lang={lang}
                          needs={needs}
                          callStatuses={callStatuses}
                          defaultFollowUpHour={defaultFollowUpHour}
                          compact
                        />
                      ) : (
                        <Link
                          href={`/leads/${l.id}`}
                          prefetch={false}
                          className="inline-flex h-7 items-center rounded-[var(--radius-control)] border border-line bg-surface px-2.5 text-xs font-medium text-ink-2 hover:border-faint"
                        >
                          {isBn ? "দেখুন" : "View"}
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
