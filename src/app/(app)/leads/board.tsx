"use client";

import { DndContext, DragOverlay, PointerSensor, KeyboardSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import clsx from "clsx";
import { CalendarClock, ChevronLeft, ChevronRight, Flame, MessageSquare } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Dialog } from "@/components/dialog";
import { Avatar, Button, ChannelGlyph, Input } from "@/components/ui";
import type { LeadSource, Priority, Temperature } from "@/db/schema";
import type { Language } from "@/lib/i18n";
import { money, sourceLabel, sourcePlatform } from "@/lib/format";
import { moveLead } from "./actions";
import { AssignFollowUpButton, ClaimLeadButton } from "./assign-controls";
import { HighPriorityDot, PRIORITY_ORDER, PrioritySelect } from "./priority-control";

export type BoardLead = {
  id: string;
  title: string;
  stageId: string;
  value: number | null;
  source: LeadSource;
  temperature: Temperature;
  priority: Priority;
  contactName: string;
  contactPhone: string | null;
  contactEmail?: string | null;
  ownerId: string | null;
  ownerName: string | null;
  need: string | null;
  needLabel: string | null;
  callStatus: string | null;
  callStatusLabel: string | null;
  callStatusClass: string | null;
  followUp: string | null; // ISO
  followUpInput: string;
  followUpLabel: string | null;
  lastComment?: {
    body: string;
    fullText: string;
    authorName: string | null;
    authorInitials: string | null;
    timeAgo: string;
    isTeamNote?: boolean;
    isUnreadForOwner?: boolean;
  } | null;
};
export type BoardStage = { id: string; name: string; color: string; kind: "OPEN" | "WON" | "LOST" };

export function Board({
  stages,
  initial,
  team = [],
  canManage = false,
  currentUserId,
  allowSelfEscalation = true,
  lang = "en",
  defaultFollowUpHour = 10,
}: {
  stages: BoardStage[];
  initial: BoardLead[];
  team?: { id: string; name: string }[];
  canManage?: boolean;
  currentUserId?: string;
  allowSelfEscalation?: boolean;
  lang?: Language;
  defaultFollowUpHour?: number;
}) {
  const [leads, setLeads] = useState(initial);
  const [liveQuery, setLiveQuery] = useState("");
  useEffect(() => {
    setLeads(initial);
  }, [initial]);
  useEffect(() => {
    const onSearch = (e: Event) => {
      setLiveQuery(((e as CustomEvent<string>).detail ?? "").trim().toLowerCase());
    };
    window.addEventListener("inflow:lead-search", onSearch);
    return () => window.removeEventListener("inflow:lead-search", onSearch);
  }, []);
  const [dragging, setDragging] = useState<BoardLead | null>(null);
  const [pendingLost, setPendingLost] = useState<{ leadId: string; stageId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const scrollRef = useRef<HTMLDivElement>(null);
  const panState = useRef<{ active: boolean; startX: number; scrollLeft: number }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
  });
  const [isPanning, setIsPanning] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor));

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollButtons);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateScrollButtons, leads, stages]);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const handleBoardMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (!target || target.closest("[data-board-card], button, a, input, select, textarea, label")) return;
    const el = scrollRef.current;
    if (!el) return;
    panState.current = { active: true, startX: e.pageX, scrollLeft: el.scrollLeft };
    setIsPanning(true);
  };

  const handleBoardMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!panState.current.active || !scrollRef.current) return;
    const dx = e.pageX - panState.current.startX;
    scrollRef.current.scrollLeft = panState.current.scrollLeft - dx;
  };

  const stopPanning = () => {
    if (!panState.current.active) return;
    panState.current.active = false;
    setIsPanning(false);
  };

  const byStage = useMemo(() => {
    const m = new Map<string, BoardLead[]>();
    for (const s of stages) m.set(s.id, []);
    for (const l of leads) {
      if (
        liveQuery &&
        !l.contactName.toLowerCase().includes(liveQuery) &&
        !(l.contactPhone ?? "").toLowerCase().includes(liveQuery) &&
        !(l.contactEmail ?? "").toLowerCase().includes(liveQuery) &&
        !l.title.toLowerCase().includes(liveQuery)
      ) {
        continue;
      }
      m.get(l.stageId)?.push(l);
    }
    for (const list of m.values()) {
      list.sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
    }
    return m;
  }, [leads, stages, liveQuery]);

  function handlePriorityChange(leadId: string, priority: Priority) {
    setLeads((ls) => ls.map((l) => (l.id === leadId ? { ...l, priority } : l)));
  }

  function commit(leadId: string, stageId: string, reason?: string) {
    const before = leads;
    setLeads((ls) => {
      const moved = ls.find((l) => l.id === leadId)!;
      return [{ ...moved, stageId }, ...ls.filter((l) => l.id !== leadId)];
    });
    start(async () => {
      try {
        await moveLead(leadId, stageId, reason);
      } catch (e) {
        setLeads(before);
        setError((e as Error).message);
      }
    });
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null);
    const stageId = e.over?.id as string | undefined;
    const lead = leads.find((l) => l.id === e.active.id);
    if (!stageId || !lead || lead.stageId === stageId) return;
    if (stages.find((s) => s.id === stageId)?.kind === "LOST") setPendingLost({ leadId: lead.id, stageId });
    else commit(lead.id, stageId);
  }

  return (
    <>
      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-coral-wash px-3 py-2 text-sm text-[#b23a17]">
          {error} <button className="ml-2 underline" onClick={() => setError(null)}>Dismiss</button>
        </p>
      )}
      <div className="mb-2 flex items-center justify-end gap-1.5">
        <span className="mr-auto text-[11px] text-muted hidden sm:inline">
          {lang === "bn" ? "বোর্ডের ফাঁকা জায়গায় ড্র্যাগ করে বা তীর চিহ্নে ক্লিক করে ডানে-বামে স্ক্রল করুন" : "Drag empty board space or use arrows to scroll columns"}
        </span>
        <button
          type="button"
          onClick={() => scrollByAmount(-320)}
          disabled={!canScrollLeft}
          aria-label="Scroll board left"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-ink-2 shadow-2xs transition hover:bg-sunk disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <ChevronLeft size={15} />
        </button>
        <button
          type="button"
          onClick={() => scrollByAmount(320)}
          disabled={!canScrollRight}
          aria-label="Scroll board right"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-line bg-surface text-ink-2 shadow-2xs transition hover:bg-sunk disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <ChevronRight size={15} />
        </button>
      </div>
      <DndContext sensors={sensors} onDragStart={(e) => setDragging(leads.find((l) => l.id === e.active.id) ?? null)} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
        <div
          ref={scrollRef}
          onScroll={updateScrollButtons}
          onMouseDown={handleBoardMouseDown}
          onMouseMove={handleBoardMouseMove}
          onMouseUp={stopPanning}
          onMouseLeave={stopPanning}
          className={clsx(
            "-mx-5 flex h-[calc(100vh-220px)] min-h-[360px] items-stretch gap-3 overflow-x-auto overflow-y-hidden px-5 pb-3 sm:-mx-8 sm:px-8",
            isPanning ? "cursor-grabbing select-none" : "cursor-grab",
          )}
        >
          {stages.map((s) => (
            <Column
              key={s.id}
              stage={s}
              leads={byStage.get(s.id) ?? []}
              team={team}
              canManage={canManage}
              currentUserId={currentUserId}
              allowSelfEscalation={allowSelfEscalation}
              lang={lang}
              defaultFollowUpHour={defaultFollowUpHour}
              onPriorityChange={handlePriorityChange}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>{dragging && <CardBody lead={dragging} lifted />}</DragOverlay>
      </DndContext>

      <LostReasonDialog
        open={!!pendingLost}
        onCancel={() => setPendingLost(null)}
        onConfirm={(reason) => {
          if (pendingLost) commit(pendingLost.leadId, pendingLost.stageId, reason);
          setPendingLost(null);
        }}
      />
    </>
  );
}

function Column({
  stage,
  leads,
  team,
  canManage,
  currentUserId,
  allowSelfEscalation,
  lang,
  defaultFollowUpHour,
  onPriorityChange,
}: {
  stage: BoardStage;
  leads: BoardLead[];
  team: { id: string; name: string }[];
  canManage: boolean;
  currentUserId?: string;
  allowSelfEscalation: boolean;
  lang: Language;
  defaultFollowUpHour: number;
  onPriorityChange: (leadId: string, priority: Priority) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const total = leads.reduce((a, l) => a + (l.value ?? 0), 0);
  return (
    <section
      ref={setNodeRef}
      aria-label={stage.name}
      className={clsx(
        "flex h-full w-[284px] shrink-0 flex-col overflow-hidden rounded-[var(--radius-card)] transition-colors",
        isOver ? "bg-jade-wash ring-2 ring-jade/30" : "bg-ink/[0.035]",
      )}
    >
      <div className="sticky top-0 z-10 shrink-0 border-b border-line-soft/60 bg-inherit px-3 pb-2 pt-3 backdrop-blur-xs">
        <header className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: stage.color }} />
          <h2 className="flex-1 truncate font-sans text-[14px] font-semibold tracking-normal">{stage.name}</h2>
          <span className="tabular text-xs text-muted">{leads.length}</span>
        </header>
        <p className="tabular mt-0.5 text-xs text-muted">{money(total)}</p>
      </div>
      <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2">
        {leads.map((l) => (
          <DraggableCard
            key={l.id}
            lead={l}
            team={team}
            canManage={canManage}
            currentUserId={currentUserId}
            allowSelfEscalation={allowSelfEscalation}
            lang={lang}
            defaultFollowUpHour={defaultFollowUpHour}
            onPriorityChange={onPriorityChange}
          />
        ))}
      </ol>
    </section>
  );
}

function DraggableCard({
  lead,
  team,
  canManage,
  currentUserId,
  allowSelfEscalation,
  lang,
  defaultFollowUpHour,
  onPriorityChange,
}: {
  lead: BoardLead;
  team: { id: string; name: string }[];
  canManage: boolean;
  currentUserId?: string;
  allowSelfEscalation: boolean;
  lang: Language;
  defaultFollowUpHour: number;
  onPriorityChange: (leadId: string, priority: Priority) => void;
}) {
  const canEdit = canManage || !lead.ownerId || lead.ownerId === currentUserId;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: lead.id, disabled: !canEdit });
  return (
    <li
      ref={setNodeRef}
      data-board-card="1"
      {...(canEdit ? listeners : {})}
      {...(canEdit ? attributes : {})}
      className={clsx(canEdit ? "touch-none cursor-auto" : "cursor-auto", isDragging && "opacity-30")}
    >
      <CardBody
        lead={lead}
        team={team}
        canManage={canManage}
        currentUserId={currentUserId}
        allowSelfEscalation={allowSelfEscalation}
        lang={lang}
        defaultFollowUpHour={defaultFollowUpHour}
        onPriorityChange={onPriorityChange}
      />
    </li>
  );
}

function CardBody({
  lead,
  lifted,
  team = [],
  canManage = false,
  currentUserId,
  allowSelfEscalation = true,
  lang = "en",
  defaultFollowUpHour = 10,
  onPriorityChange,
}: {
  lead: BoardLead;
  lifted?: boolean;
  team?: { id: string; name: string }[];
  canManage?: boolean;
  currentUserId?: string;
  allowSelfEscalation?: boolean;
  lang?: Language;
  defaultFollowUpHour?: number;
  onPriorityChange?: (leadId: string, priority: Priority) => void;
}) {
  const platform = sourcePlatform[lead.source];
  const late = lead.followUp ? new Date(lead.followUp).getTime() < Date.now() : false;
  const isHigh = lead.priority === "HIGH";
  return (
    <div
      className={clsx(
        "rounded-[11px] border p-3 transition-shadow",
        isHigh
          ? "border-purple-200 border-l-4 border-l-purple-600 bg-purple-50/70 hover:border-purple-300"
          : "border-line-soft bg-surface hover:border-line",
        lifted ? "rotate-[1.5deg] shadow-[var(--shadow-lift)] ring-1 ring-line" : "",
      )}
    >
      <Link href={`/leads/${lead.id}`} prefetch={false} draggable={false} className="block">
        <div className="flex items-start gap-2">
          <p className="line-clamp-2 flex-1 text-[13.5px] font-semibold leading-snug text-ink">{lead.contactName}</p>
          {isHigh && <HighPriorityDot />}
          {lead.temperature === "HOT" && <Flame size={15} className="mt-0.5 shrink-0 text-coral" aria-label="Hot lead" />}
        </div>
        {lead.contactPhone && lead.contactPhone !== lead.contactName && (
          <p className="tabular mt-0.5 text-[11.5px] text-muted">{lead.contactPhone}</p>
        )}
        <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-2">{lead.title}</p>
        {(lead.callStatusLabel || lead.needLabel) && (
          <div className="mt-2 flex flex-wrap gap-1">
            {lead.callStatusLabel && (
              <span className={clsx("inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-semibold ring-1 ring-inset", lead.callStatusClass)}>
                {lead.callStatusLabel}
              </span>
            )}
            {lead.needLabel && (
              <span className="inline-flex max-w-full items-center truncate rounded-full bg-sunk px-2 py-0.5 text-[10.5px] font-medium text-ink-2 ring-1 ring-line-soft">
                {lead.needLabel}
              </span>
            )}
          </div>
        )}
        <div className="mt-3 flex items-center gap-2 text-xs text-muted">
          {platform && <ChannelGlyph platform={platform} size={15} className="ring-0" />}
          <span className="truncate">{sourceLabel[lead.source]}</span>
          <span className="tabular ml-auto font-semibold text-ink">{lead.value ? money(lead.value) : ""}</span>
        </div>

        {/* Compact Last Comment Preview */}
        {lead.lastComment ? (
          <div
            title={lead.lastComment.fullText}
            className={clsx(
              "mt-2.5 flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-xs text-slate-500",
              lead.lastComment.isUnreadForOwner
                ? "border-sky-300 bg-sky-50/75"
                : lead.lastComment.isTeamNote
                  ? "border-sky-200/80 bg-sky-50/40"
                  : isHigh
                    ? "border-purple-200/70 bg-white/70"
                    : "border-line-soft/80 bg-sunk/60",
            )}
          >
            <MessageSquare
              size={12}
              className={clsx(
                "mt-0.5 shrink-0",
                lead.lastComment.isTeamNote || lead.lastComment.isUnreadForOwner
                  ? "text-sky-600"
                  : "text-slate-400",
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-1.5">
                <p className="line-clamp-2 min-w-0 flex-1 break-words text-[11.5px] leading-snug text-slate-600">
                  {lead.lastComment.body}
                </p>
                {lead.lastComment.isUnreadForOwner && (
                  <span
                    title="New team note on your assigned lead"
                    className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-600 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white"
                  >
                    <span className="relative flex h-1.5 w-1.5">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-200 opacity-85" />
                      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                    </span>
                    New
                  </span>
                )}
              </div>
              {(lead.lastComment.authorInitials ||
                lead.lastComment.timeAgo ||
                lead.lastComment.isTeamNote) && (
                <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                  {lead.lastComment.authorInitials && (
                    <span
                      className={clsx(
                        "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-semibold",
                        lead.lastComment.isTeamNote
                          ? "bg-sky-100 text-sky-700"
                          : "bg-ink/10 text-ink-2",
                      )}
                    >
                      {lead.lastComment.authorInitials}
                    </span>
                  )}
                  {lead.lastComment.authorName && (
                    <span className="truncate">{lead.lastComment.authorName.split(" ")[0]}</span>
                  )}
                  {lead.lastComment.isTeamNote && (
                    <span className="shrink-0 rounded-full bg-sky-100 px-1.5 py-[1px] text-[9px] font-medium text-sky-700">
                      Team Note
                    </span>
                  )}
                  {lead.lastComment.timeAgo && (
                    <span className="tabular ml-auto shrink-0">{lead.lastComment.timeAgo}</span>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div
            className={clsx(
              "mt-2.5 flex items-center gap-1.5 rounded-lg border border-dashed px-2 py-1.5 text-[11px] text-slate-400",
              isHigh ? "border-purple-200/60" : "border-line-soft/70",
            )}
          >
            <MessageSquare size={11} className="shrink-0 opacity-75" />
            <span>{lang === "bn" ? "এখনো কোনো মন্তব্য নেই" : "No comments yet"}</span>
          </div>
        )}
      </Link>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line-soft pt-2.5 text-xs">
          <PrioritySelect
            leadId={lead.id}
            value={lead.priority}
            onOptimisticChange={onPriorityChange ? (next) => onPriorityChange(lead.id, next) : undefined}
            lang={lang}
            compact
            disabled={!canManage && Boolean(lead.ownerId && lead.ownerId !== currentUserId)}
          />
          {lead.followUpLabel && (
            <span className={clsx("inline-flex items-center gap-1 font-medium", late ? "text-coral" : "text-ink-2")}>
              <CalendarClock size={13} /> {lead.followUpLabel}
            </span>
          )}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            {!lead.ownerId && (allowSelfEscalation || canManage) && (
              <ClaimLeadButton leadId={lead.id} lang={lang} compact />
            )}
            {canManage ? (
              <AssignFollowUpButton
                leadId={lead.id}
                contactName={lead.contactName}
                currentOwnerId={lead.ownerId}
                currentOwnerName={lead.ownerName}
                initialFollowUp={lead.followUpInput}
                team={team}
                currentUserId={currentUserId}
                lang={lang}
                defaultFollowUpHour={defaultFollowUpHour}
                mode="owner"
                compact
              />
            ) : (
              lead.ownerName && (
                <span title={lead.ownerName}>
                  <Avatar name={lead.ownerName} size={20} />
                </span>
              )
            )}
          </div>
        </div>
    </div>
  );
}

export function LostReasonDialog({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: (r: string) => void }) {
  const [reason, setReason] = useState("");
  const options = ["Price too high", "Chose a competitor", "No response", "Not a fit"];
  return (
    <Dialog open={open} onClose={onCancel} title="Why was this lead lost?">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(reason);
          setReason("");
        }}
        className="space-y-4"
      >
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <button key={o} type="button" onClick={() => setReason(o)}
              className={clsx("rounded-full border px-3 py-1 text-sm", reason === o ? "border-jade bg-jade-wash text-jade-deep" : "border-line hover:border-faint")}>
              {o}
            </button>
          ))}
        </div>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Or write a reason" />
        <p className="text-xs text-muted">This helps your monthly loss report. You can leave it blank.</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button variant="primary">Mark as lost</Button>
        </div>
      </form>
    </Dialog>
  );
}
