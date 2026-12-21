"use client";

import { PhoneCall } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Avatar, Badge, Card, ChannelGlyph, cx } from "@/components/ui";
import type { Priority } from "@/db/schema";
import { money, sourceLabel, sourcePlatform } from "@/lib/format";
import type { Language } from "@/lib/i18n";
import type { CallStatusOption, LeadNeedOption } from "@/lib/workspace-types";
import { AssignFollowUpButton, ClaimLeadButton } from "./assign-controls";
import type { BoardLead, BoardStage } from "./board";
import { QuickCallButton } from "./call-logger";
import { HighPriorityDot, PrioritySelect, sortByPriority } from "./priority-control";

export function LeadsTable({
  initial,
  stages,
  team,
  canManage,
  currentUserId,
  allowSelfEscalation,
  lang,
  needs,
  callStatuses,
  defaultFollowUpHour,
}: {
  initial: BoardLead[];
  stages: BoardStage[];
  team: { id: string; name: string }[];
  canManage: boolean;
  currentUserId: string;
  allowSelfEscalation: boolean;
  lang: Language;
  needs: LeadNeedOption[];
  callStatuses: CallStatusOption[];
  defaultFollowUpHour: number;
}) {
  const isBn = lang === "bn";
  const [items, setItems] = useState(initial);
  const [liveQuery, setLiveQuery] = useState("");

  useEffect(() => {
    setItems(initial);
  }, [initial]);

  useEffect(() => {
    const onSearch = (e: Event) => {
      setLiveQuery(((e as CustomEvent<string>).detail ?? "").trim().toLowerCase());
    };
    window.addEventListener("inflow:lead-search", onSearch);
    return () => window.removeEventListener("inflow:lead-search", onSearch);
  }, []);

  const stageMap = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);
  const sorted = useMemo(() => {
    const filtered = liveQuery
      ? items.filter(
          (l) =>
            l.contactName.toLowerCase().includes(liveQuery) ||
            (l.contactPhone ?? "").toLowerCase().includes(liveQuery) ||
            (l.contactEmail ?? "").toLowerCase().includes(liveQuery) ||
            l.title.toLowerCase().includes(liveQuery),
        )
      : items;
    return sortByPriority(filtered);
  }, [items, liveQuery]);

  const handlePriorityChange = (leadId: string, priority: Priority) => {
    setItems((prev) => prev.map((l) => (l.id === leadId ? { ...l, priority } : l)));
  };

  return (
    <Card className="overflow-x-auto">
      <table className="w-full min-w-[1040px] text-left">
        <thead className="border-b border-line-soft text-[13px] text-muted">
          <tr>
            <th className="px-5 py-3 font-medium">Contact</th>
            <th className="px-3 py-3 font-medium">Priority</th>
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
          {sorted.map((l) => {
            const st = stageMap.get(l.stageId)!;
            const p = sourcePlatform[l.source];
            const isHigh = l.priority === "HIGH";
            const canEdit = canManage || !l.ownerId || l.ownerId === currentUserId;
            const overdue = l.followUp && new Date(l.followUp) < new Date();
            return (
              <tr
                key={l.id}
                className={cx(
                  "transition-colors",
                  isHigh
                    ? "border-l-4 border-l-purple-600 bg-purple-50/70 hover:bg-purple-100/60"
                    : "hover:bg-sunk",
                )}
              >
                <td className="px-5 py-3">
                  <div className="flex items-center gap-2">
                    <Link href={`/leads/${l.id}`} prefetch={false} className="font-semibold text-ink hover:underline">
                      {l.contactName}
                    </Link>
                    {isHigh && <HighPriorityDot label={isBn ? "হাই প্রায়োরিটি" : "High priority"} />}
                  </div>
                  {l.contactPhone && (
                    <a href={`tel:${l.contactPhone}`} className="inline-flex items-center gap-1 text-xs text-muted hover:text-jade">
                      <PhoneCall size={11} /> {l.contactPhone}
                    </a>
                  )}
                </td>
                <td className="px-3 py-3">
                  <PrioritySelect
                    leadId={l.id}
                    value={l.priority}
                    onOptimisticChange={(next) => handlePriorityChange(l.id, next)}
                    lang={lang}
                    compact
                    disabled={!canEdit}
                  />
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
                <td className="tabular px-3 py-3 text-right font-medium text-ink">{l.value ? money(l.value) : "—"}</td>
                <td className={cx("px-3 py-3 text-[13px]", overdue ? "font-semibold text-coral" : "text-ink-2")}>
                  {l.followUpLabel ?? "—"}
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
                    {l.ownerId !== currentUserId && (canManage || (!l.ownerId && allowSelfEscalation)) && (
                      <ClaimLeadButton leadId={l.id} lang={lang} compact />
                    )}
                    {canEdit ? (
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
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
