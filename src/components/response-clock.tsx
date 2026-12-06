"use client";

import { useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";

/**
 * Inflow's signature element: a ring around the customer's avatar that fills
 * as they wait for a reply. Jade → amber at half the target → coral when overdue.
 */
export function ResponseClock({
  since,
  targetMinutes = 15,
  size = 44,
  children,
  showLabel = false,
}: {
  since: string | null;
  targetMinutes?: number;
  size?: number;
  children: ReactNode;
  showLabel?: boolean;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    if (!since) return;
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [since]);

  const waitedMin = since && now ? Math.max(0, (now - new Date(since).getTime()) / 60_000) : 0;
  const ratio = since ? Math.min(1, waitedMin / targetMinutes) : 0;
  const tone = !since ? "idle" : ratio >= 1 ? "late" : ratio >= 0.5 ? "soon" : "ok";
  const color = { idle: "transparent", ok: "var(--color-jade)", soon: "var(--color-amber)", late: "var(--color-coral)" }[tone];

  const stroke = 2.5;
  const r = size / 2 - stroke / 2;
  const c = 2 * Math.PI * r;

  return (
    <span className="inline-flex flex-col items-center gap-1">
      <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
          {since && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line-soft)" strokeWidth={stroke} />}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - ratio)}
            className={clsx("transition-[stroke-dashoffset] duration-700", tone === "late" && "overdue-pulse")}
          />
        </svg>
        <span className="relative">{children}</span>
      </span>
      {showLabel && since && now && (
        <span className={clsx("tabular text-[11px] font-semibold leading-none", tone === "late" ? "text-coral" : tone === "soon" ? "text-amber" : "text-jade")}>
          {fmt(waitedMin)}
        </span>
      )}
      <span className="sr-only">{since ? `Waiting ${fmt(waitedMin)} for a reply` : "Replied"}</span>
    </span>
  );
}

function fmt(min: number) {
  if (min < 1) return "now";
  if (min < 60) return `${Math.floor(min)}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h ${Math.floor(min % 60)}m`;
  return `${Math.floor(h / 24)}d`;
}
