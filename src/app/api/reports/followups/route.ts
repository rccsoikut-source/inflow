import { and, desc, eq, gte, inArray, lt, or, type SQL } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import * as XLSX from "xlsx";
import { db } from "@/db";
import { activities, leads } from "@/db/schema";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { sourceLabel } from "@/lib/format";
import { getLanguage } from "@/lib/i18n-server";
import { addDaysKey, dayKey, formatDateTime, startOfDayUtc } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveCallStatus, resolveNeedLabel } from "@/lib/workspace-types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const [ws, lang] = await Promise.all([getWorkspaceConfig(), getLanguage()]);
  const sp = req.nextUrl.searchParams;
  const scope = sp.get("scope") ?? "today"; // today | 7d | 30d | all
  const ownerFilter = sp.get("ownerId") ?? "ALL";
  const canManage = hasRole(user, "MANAGER");

  const now = new Date();
  const today = dayKey(now);
  const startToday = startOfDayUtc(today);
  const endToday = startOfDayUtc(addDaysKey(today, 1));

  const actWhere: (SQL | undefined)[] = [
    inArray(activities.type, ["CALL", "NOTE", "FOLLOW_UP", "MEETING"]),
  ];

  if (scope === "today") {
    actWhere.push(gte(activities.createdAt, startToday), lt(activities.createdAt, endToday));
  } else if (scope === "7d") {
    actWhere.push(gte(activities.createdAt, startOfDayUtc(addDaysKey(today, -6))));
  } else if (scope === "30d") {
    actWhere.push(gte(activities.createdAt, startOfDayUtc(addDaysKey(today, -29))));
  }

  if (!canManage) {
    actWhere.push(eq(activities.userId, user.id));
  }

  const rows = await db.query.activities.findMany({
    where: and(...actWhere),
    orderBy: desc(activities.createdAt),
    limit: 2000,
    with: {
      user: { columns: { id: true, name: true, email: true } },
      lead: {
        with: {
          contact: true,
          stage: true,
          owner: { columns: { id: true, name: true } },
          activities: {
            where: inArray(activities.type, ["CALL", "NOTE", "MEETING", "FOLLOW_UP"]),
            orderBy: desc(activities.createdAt),
            with: { user: { columns: { name: true } } },
          },
        },
      },
    },
  });

  const filteredRows = canManage && ownerFilter !== "ALL"
    ? ownerFilter === "UNASSIGNED"
      ? rows.filter((r) => !r.lead?.ownerId)
      : rows.filter((r) => r.userId === ownerFilter || r.lead?.ownerId === ownerFilter)
    : rows;

  const sheetRows = filteredRows.map((a, idx) => {
    const lead = a.lead;
    const needId = a.meta?.need || lead?.need;
    const statusId = a.meta?.callStatus || lead?.callStatus;
    const needLabel = needId ? resolveNeedLabel(needId, lang, ws.needs) : "";
    const statusOpt = statusId ? resolveCallStatus(statusId, ws.callStatuses) : undefined;
    const statusLabel = statusOpt
      ? lang === "bn"
        ? statusOpt.labelBn
        : statusOpt.labelEn
      : statusId ?? "";

    const allNotesHistory = (lead?.activities ?? [])
      .map(
        (noteAct) =>
          `[${formatDateTime(noteAct.createdAt)} · ${noteAct.user?.name ?? "System"} (${noteAct.type})]: ${noteAct.body}`,
      )
      .join("\n---\n");

    return {
      SL: idx + 1,
      "Follow-up Date & Time": formatDateTime(a.createdAt),
      "Activity Type": a.type,
      "Followed Up By": a.user?.name ?? "System",
      "Lead / Contact Name": lead?.contact?.name ?? "",
      "Phone Number": lead?.contact?.phone ?? "",
      "Platform / Source": lead ? sourceLabel[lead.source] : "",
      "Deal / Title": lead?.title ?? "",
      "Customer Need": needLabel,
      "Interest / Call Status": statusLabel,
      "Pipeline Stage": lead?.stage?.name ?? "",
      Temperature: lead?.temperature ?? "",
      "Deal Value (BDT)": lead?.value ?? "",
      "Follow-up Note": a.body,
      "All Notes History": allNotesHistory,
      "Next Follow-up Scheduled": lead?.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : "",
      "Assigned Owner": lead?.owner?.name ?? "Unassigned",
    };
  });

  // Also build Employee Summary sheet
  const summaryMap = new Map<
    string,
    {
      Employee: string;
      "Total Follow-ups": number;
      Calls: number;
      Notes: number;
      Interested: number;
      Thinking: number;
      Confirmed: number;
      "Not Interested": number;
    }
  >();

  for (const a of filteredRows) {
    const empName = a.user?.name ?? "System";
    const cur = summaryMap.get(empName) ?? {
      Employee: empName,
      "Total Follow-ups": 0,
      Calls: 0,
      Notes: 0,
      Interested: 0,
      Thinking: 0,
      Confirmed: 0,
      "Not Interested": 0,
    };
    cur["Total Follow-ups"] += 1;
    if (a.type === "CALL") cur.Calls += 1;
    if (a.type === "NOTE") cur.Notes += 1;
    const st = a.meta?.callStatus || a.lead?.callStatus;
    if (st === "INTERESTED") cur.Interested += 1;
    else if (st === "THINKING") cur.Thinking += 1;
    else if (st === "CONFIRMED") cur.Confirmed += 1;
    else if (st === "NOT_INTERESTED") cur["Not Interested"] += 1;
    summaryMap.set(empName, cur);
  }

  const wb = XLSX.utils.book_new();

  const detailData =
    sheetRows.length > 0
      ? sheetRows
      : [
          {
            SL: "",
            "Follow-up Date & Time": "",
            "Activity Type": "",
            "Followed Up By": "",
            "Lead / Contact Name": "No follow-ups recorded in this period",
            "Phone Number": "",
            "Platform / Source": "",
            "Deal / Title": "",
            "Customer Need": "",
            "Interest / Call Status": "",
            "Pipeline Stage": "",
            Temperature: "",
            "Deal Value (BDT)": "",
            "Follow-up Note": "",
            "All Notes History": "",
            "Next Follow-up Scheduled": "",
            "Assigned Owner": "",
          },
        ];

  const wsDetail = XLSX.utils.json_to_sheet(detailData);
  wsDetail["!cols"] = [
    { wch: 5 },
    { wch: 20 },
    { wch: 12 },
    { wch: 18 },
    { wch: 22 },
    { wch: 15 },
    { wch: 16 },
    { wch: 26 },
    { wch: 24 },
    { wch: 22 },
    { wch: 15 },
    { wch: 12 },
    { wch: 14 },
    { wch: 40 },
    { wch: 50 },
    { wch: 20 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, "Follow-up Report");

  const summaryRows = Array.from(summaryMap.values());
  const wsSummary = XLSX.utils.json_to_sheet(
    summaryRows.length > 0
      ? summaryRows
      : [{ Employee: "No data", "Total Follow-ups": 0, Calls: 0, Notes: 0 }],
  );
  wsSummary["!cols"] = [
    { wch: 22 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 15 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Employee Summary");

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const filename = `followup-report-${scope}-${today}.xlsx`;

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
