"use client";

import { useState, useTransition } from "react";
import type { Priority } from "@/db/schema";
import type { Language } from "@/lib/i18n";
import { cx } from "@/components/ui";
import { updateLeadPriority } from "./actions";

export const PRIORITY_ORDER: Record<Priority, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

export function sortByPriority<T extends { priority: Priority }>(items: T[]): T[] {
  return [...items].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
}

export function HighPriorityDot({ label = "High priority" }: { label?: string }) {
  return (
    <span className="relative inline-flex h-2.5 w-2.5 shrink-0" title={label} aria-label={label}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-purple-500 opacity-75" />
      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-purple-600 to-rose-500 shadow-[0_0_8px_rgba(168,85,247,0.85)]" />
    </span>
  );
}

const selectTone: Record<Priority, string> = {
  HIGH: "border-purple-300 bg-purple-100/90 text-purple-900 font-semibold focus:border-purple-500 focus:ring-purple-500/20",
  MEDIUM: "border-line bg-surface text-ink-2 font-medium focus:border-jade focus:ring-jade/20",
  LOW: "border-line-soft bg-sunk text-muted font-medium focus:border-jade focus:ring-jade/20",
};

export function PrioritySelect({
  leadId,
  value,
  onOptimisticChange,
  lang = "en",
  compact = false,
  disabled = false,
}: {
  leadId: string;
  value: Priority;
  onOptimisticChange?: (next: Priority) => void;
  lang?: Language;
  compact?: boolean;
  disabled?: boolean;
}) {
  const isBn = lang === "bn";
  const [local, setLocal] = useState<Priority>(value);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const current = onOptimisticChange ? value : local;

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    e.stopPropagation();
    const next = e.target.value as Priority;
    const prev = current;
    setError(null);

    if (onOptimisticChange) onOptimisticChange(next);
    else setLocal(next);

    start(async () => {
      const res = await updateLeadPriority(leadId, next);
      if (res?.error) {
        if (onOptimisticChange) onOptimisticChange(prev);
        else setLocal(prev);
        setError(res.error);
      }
    });
  };

  return (
    <span className="inline-flex items-center gap-1" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
      <select
        aria-label={isBn ? "লিড প্রায়োরিটি" : "Lead priority"}
        value={current}
        onChange={handleChange}
        disabled={disabled || pending}
        className={cx(
          "cursor-pointer rounded-[var(--radius-control)] border outline-none transition focus:ring-2 disabled:opacity-60",
          compact ? "h-7 px-2 text-[11.5px]" : "h-8 px-2.5 text-xs",
          selectTone[current],
        )}
      >
        <option value="HIGH">{isBn ? "হাই (High)" : "High"}</option>
        <option value="MEDIUM">{isBn ? "মিডিয়াম (Medium)" : "Medium"}</option>
        <option value="LOW">{isBn ? "লো (Low)" : "Low"}</option>
      </select>
      {error && <span className="text-[11px] text-coral" title={error}>!</span>}
    </span>
  );
}
