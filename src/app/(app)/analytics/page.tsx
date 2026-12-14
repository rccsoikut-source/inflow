import { and, asc, count, eq, gte, isNotNull, sql, sum } from "drizzle-orm";
import Link from "next/link";
import { Card, PageHeader, cx } from "@/components/ui";
import { db } from "@/db";
import { activities, leads, pipelineStages, users } from "@/db/schema";
import { hasRole, requireUser } from "@/lib/auth";
import { money, sourceLabel } from "@/lib/format";
import { getLanguage } from "@/lib/i18n-server";
import { addDaysKey, dayKey, startOfDayUtc } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveCallStatus, resolveNeedLabel } from "@/lib/workspace-types";
import { RankedBars } from "./charts";

export const metadata = { title: "Analytics" };
export const dynamic = "force-dynamic";

const ranges = [7, 30, 90] as const;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const [user, lang, ws] = await Promise.all([requireUser(), getLanguage(), getWorkspaceConfig()]);
  const isBn = lang === "bn";
  if (!hasRole(user, "MANAGER")) {
    return (
      <div className="mx-auto max-w-md px-6 py-24 text-center">
        <h1 className="text-2xl font-semibold">Analytics is for managers</h1>
        <p className="mt-2 text-muted">Ask an admin to change your role if you need team reports.</p>
      </div>
    );
  }
  const sp = await searchParams;
  const range = ranges.find((r) => String(r) === sp.range) ?? 30;
  const today = dayKey(new Date());
  const fromKey = addDaysKey(today, -(range - 1));
  const from = startOfDayUtc(fromKey);

  const [created, callsLogged, wonRows, bySource, byNeed, byCallStatus, byStage, lostReasons, team] = await Promise.all([
    db.select({ n: count() }).from(leads).where(gte(leads.createdAt, from)),
    db.select({ n: count() }).from(activities).where(and(eq(activities.type, "CALL"), gte(activities.createdAt, from))),
    db.select({ n: count(), v: sum(leads.value) }).from(leads).innerJoin(pipelineStages, eq(pipelineStages.id, leads.stageId))
      .where(and(eq(pipelineStages.kind, "WON"), gte(leads.closedAt, from))),
    db.select({ source: leads.source, n: count() }).from(leads).where(gte(leads.createdAt, from)).groupBy(leads.source).orderBy(sql`count(*) desc`),
    db.select({ need: leads.need, n: count() }).from(leads).where(isNotNull(leads.need)).groupBy(leads.need).orderBy(sql`count(*) desc`),
    db.select({ status: leads.callStatus, n: count() }).from(leads).where(isNotNull(leads.callStatus)).groupBy(leads.callStatus).orderBy(sql`count(*) desc`),
    db.select({ name: pipelineStages.name, n: count(leads.id) }).from(pipelineStages)
      .leftJoin(leads, and(eq(leads.stageId, pipelineStages.id), gte(leads.createdAt, from)))
      .groupBy(pipelineStages.id, pipelineStages.name, pipelineStages.position).orderBy(asc(pipelineStages.position)),
    db.select({ reason: leads.lostReason, n: count() }).from(leads).where(and(isNotNull(leads.lostReason), gte(leads.closedAt, from)))
      .groupBy(leads.lostReason).orderBy(sql`count(*) desc`).limit(6),
    db.select({
      id: users.id,
      name: users.name,
      calls: sql<number>`(select count(*) from ${activities} a where a.user_id = "users"."id" and a.type = 'CALL' and a.created_at >= ${from.toISOString()}::timestamptz)`,
      won: sql<number>`(select count(*) from ${leads} l join ${pipelineStages} s on s.id = l.stage_id where l.owner_id = "users"."id" and s.kind = 'WON' and l.closed_at >= ${from.toISOString()}::timestamptz)`,
      wonValue: sql<number>`(select coalesce(sum(l.value),0) from ${leads} l join ${pipelineStages} s on s.id = l.stage_id where l.owner_id = "users"."id" and s.kind = 'WON' and l.closed_at >= ${from.toISOString()}::timestamptz)`,
      open: sql<number>`(select count(*) from ${leads} l join ${pipelineStages} s on s.id = l.stage_id where l.owner_id = "users"."id" and s.kind = 'OPEN')`,
    }).from(users).where(eq(users.active, true)).orderBy(asc(users.name)),
  ]);

  const createdN = created[0]?.n ?? 0;
  const callsN = callsLogged[0]?.n ?? 0;
  const wonN = wonRows[0]?.n ?? 0;
  const wonValue = Number(wonRows[0]?.v ?? 0);

  const kpis = [
    { label: isBn ? "নতুন লিডস" : "Leads created", value: String(createdN) },
    { label: isBn ? "কল ও ফলো-আপ লগ" : "Calls logged", value: String(callsN) },
    { label: isBn ? "কনফার্মড / জয়ী ডিল" : "Deals won", value: String(wonN), sub: createdN ? `${Math.round((wonN / createdN) * 100)}% of new leads` : undefined },
    { label: isBn ? "মোট অর্জিত আয়" : "Revenue won", value: money(wonValue) },
  ];

  return (
    <div className="mx-auto max-w-[1240px] px-5 py-8 sm:px-8">
      <PageHeader
        title={isBn ? "অ্যানালিটিক্স ও টিম রিপোর্ট" : "Analytics"}
        description={
          isBn
            ? "কাস্টমারের প্রয়োজন, কলের ফলাফল, টিম পারফরম্যান্স ও সেলস পাইপলাইনের পূর্ণাঙ্গ চিত্র।"
            : "Customer requirements, call outcomes, team follow-up performance, and sales pipeline."
        }
        actions={
          <div className="flex rounded-[var(--radius-control)] border border-line bg-surface p-0.5" role="group" aria-label="Date range">
            {ranges.map((r) => (
              <Link key={r} href={`/analytics?range=${r}`} prefetch={false} aria-current={r === range ? "true" : undefined}
                className={cx("inline-flex h-7 items-center rounded-[7px] px-3 text-[13px] font-medium", r === range ? "bg-ink text-white" : "text-muted hover:text-ink")}>
                {r} days
              </Link>
            ))}
          </div>
        }
      />

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-card)] border border-line-soft bg-line-soft lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="bg-surface px-5 py-4">
            <dt className="text-[13px] text-muted">{k.label}</dt>
            <dd className="tabular mt-1 font-display text-[28px] font-semibold">{k.value}</dd>
            {k.sub && <dd className="text-xs text-muted">{k.sub}</dd>}
          </div>
        ))}
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-base font-semibold">{isBn ? "কাস্টমারদের কী প্রয়োজন (Needs)" : "Customer needs"}</h2>
          <p className="mb-3 text-sm text-muted">{isBn ? "কোর্স, ভর্তি বা প্রোডাক্ট অনুযায়ী লিডের সংখ্যা" : "Breakdown of what leads are looking for"}</p>
          <RankedBars data={byNeed.map((n) => ({ label: resolveNeedLabel(n.need, lang, ws.needs), value: n.n }))} />
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold">{isBn ? "কল ও আগ্রহের ফলাফল (Call Outcomes)" : "Interest & call outcomes"}</h2>
          <p className="mb-3 text-sm text-muted">{isBn ? "আগ্রহী, চিন্তাভাবনা করে জানাবে ও অন্যান্য স্ট্যাটাস" : "Distribution across interest and call statuses"}</p>
          <RankedBars data={byCallStatus.map((c) => {
            const cs = resolveCallStatus(c.status, ws.callStatuses);
            return { label: cs ? (isBn ? cs.labelBn : cs.labelEn) : (c.status ?? ""), value: c.n };
          })} />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="overflow-x-auto p-5">
          <h2 className="mb-4 text-base font-semibold">{isBn ? "টিম ফলো-আপ ও কল পারফরম্যান্স" : "Team call & follow-up performance"}</h2>
          <table className="w-full min-w-[480px] text-sm">
            <thead className="text-left text-xs text-muted">
              <tr>
                <th className="pb-2 font-medium">{isBn ? "টিম মেম্বার" : "Teammate"}</th>
                <th className="pb-2 text-right font-medium">{isBn ? "কল লগ" : "Calls logged"}</th>
                <th className="pb-2 text-right font-medium">{isBn ? "চলমান লিড" : "Open leads"}</th>
                <th className="pb-2 text-right font-medium">{isBn ? "কনফার্ম" : "Won"}</th>
                <th className="pb-2 text-right font-medium">{isBn ? "মোট ভ্যালু" : "Won value"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-soft">
              {team.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 font-medium">{t.name}</td>
                  <td className="tabular py-2.5 text-right">{Number(t.calls)}</td>
                  <td className="tabular py-2.5 text-right">{Number(t.open)}</td>
                  <td className="tabular py-2.5 text-right">{Number(t.won)}</td>
                  <td className="tabular py-2.5 text-right">{money(Number(t.wonValue))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Card className="p-5">
          <h2 className="text-base font-semibold">{isBn ? "পাইপলাইন স্টেজ অনুযায়ী লিড" : "Pipeline by stage"}</h2>
          <p className="mb-3 text-sm text-muted">Leads created in this period, where they are now</p>
          <RankedBars data={byStage.map((s) => ({ label: s.name, value: Number(s.n) }))} />
          {lostReasons.length > 0 && (
            <>
              <h3 className="mt-5 font-sans text-[13px] font-semibold tracking-normal">Why deals were lost</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {lostReasons.map((r) => <li key={r.reason} className="flex justify-between"><span className="text-ink-2">{r.reason}</span><span className="tabular font-medium">{r.n}</span></li>)}
              </ul>
            </>
          )}
        </Card>
      </div>

      <div className="mt-6">
        <Card className="p-5">
          <h2 className="text-base font-semibold">{isBn ? "লিডের সোর্স" : "Where leads come from"}</h2>
          <p className="mb-3 text-sm text-muted">New leads in this period, by source</p>
          <RankedBars data={bySource.map((s) => ({ label: sourceLabel[s.source], value: s.n }))} />
        </Card>
      </div>
    </div>
  );
}
