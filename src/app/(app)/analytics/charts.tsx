"use client";

import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--color-faint)", fontSize: 12, tickLine: false, axisLine: false } as const;
const grid = { stroke: "var(--color-line-soft)", vertical: false } as const;
const nf = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function Tip({ active, payload, label, unit = "" }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[10px] bg-ink px-3 py-2 text-xs text-white shadow-lg">
      <p className="mb-1 text-white/60">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="tabular flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-white/80">{p.name}</span>
          <span className="ml-auto pl-3 font-semibold">{p.value?.toLocaleString()}{unit}</span>
        </p>
      ))}
    </div>
  );
}

export type Series = { key: string; name: string; color: string };

/** Followers per account over time. Direct end-labels give identity beyond color. */
export function GrowthChart({ data, series }: { data: Record<string, string | number | null>[]; series: Series[] }) {
  if (!data.length) return <p className="py-16 text-center text-sm text-muted">No insight data yet. It syncs every 6 hours once accounts are connected.</p>;
  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-4 text-xs text-ink-2" aria-label="Legend">
        {series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span className="h-[3px] w-4 rounded-full" style={{ background: s.color }} />{s.name}</li>)}
      </ul>
      <ResponsiveContainer width="100%" height={260}>
        <LineChart data={data} margin={{ top: 8, right: 64, bottom: 0, left: 0 }}>
          <CartesianGrid {...grid} />
          <XAxis dataKey="label" {...axis} minTickGap={28} />
          <YAxis {...axis} width={44} tickFormatter={(v) => nf.format(v)} domain={["auto", "auto"]} />
          <Tooltip content={<Tip />} cursor={{ stroke: "var(--color-faint)", strokeDasharray: "3 3" }} />
          {series.map((s) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false}
              activeDot={{ r: 5, stroke: "var(--color-surface)", strokeWidth: 2 }} connectNulls>
              <LabelList dataKey={s.key} content={(p) => {
                const { x, y, index, value } = p as { x: number; y: number; index: number; value: number };
                if (index !== data.length - 1 || value == null) return null;
                return <text x={x + 8} y={y + 4} fontSize={12} fill="var(--color-ink-2)" fontWeight={600}>{nf.format(value)}</text>;
              }} />
            </Line>
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Median first-reply minutes per day, with the team target as a reference line. */
export function ResponseChart({ data, target }: { data: { label: string; minutes: number | null }[]; target: number }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 16, right: 8, bottom: 0, left: 0 }} barCategoryGap={3}>
        <CartesianGrid {...grid} />
        <XAxis dataKey="label" {...axis} minTickGap={20} />
        <YAxis {...axis} width={36} />
        <Tooltip content={<Tip unit=" min" />} cursor={{ fill: "var(--color-ink)", fillOpacity: 0.04 }} />
        <ReferenceLine y={target} stroke="var(--color-coral)" strokeDasharray="4 4"
          label={{ value: `Target ${target} min`, position: "insideTopLeft", fontSize: 11, fill: "var(--color-coral)" }} />
        <Bar dataKey="minutes" name="Median first reply" fill="var(--color-jade)" radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Horizontal bars, sorted, labeled at the end — reads like a ranked list. */
export function RankedBars({ data, unit = "" }: { data: { label: string; value: number }[]; unit?: string }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-muted">No data in this period.</p>;
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 38)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, bottom: 0, left: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" {...axis} width={110} tick={{ fill: "var(--color-ink-2)", fontSize: 13 }} />
        <Tooltip content={<Tip unit={unit} />} cursor={{ fill: "var(--color-ink)", fillOpacity: 0.04 }} />
        <Bar dataKey="value" name="Leads" fill="var(--color-jade)" radius={[0, 4, 4, 0]} maxBarSize={24}>
          <LabelList dataKey="value" position="right" fontSize={12} fill="var(--color-ink-2)" fontWeight={600} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
