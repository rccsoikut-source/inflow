import { and, asc, count, desc, eq, gte, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import * as XLSX from "xlsx";
import { db } from "@/db";
import { activities, leads } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getLanguage } from "@/lib/i18n-server";
import { leadScope } from "@/lib/scope";
import { addDaysKey, dayKey, formatDateTime, startOfDayUtc } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveNeedLabel } from "@/lib/workspace-types";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function formatExportNote(
  act: { body: string; createdAt: Date; type: string; user: { name: string } | null } | undefined,
) {
  if (!act) return "";
  const who = act.user?.name ? `${act.user.name} · ` : "";
  return `[${formatDateTime(act.createdAt)} · ${who}${act.type}] ${act.body.trim()}`;
}

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const [ws, lang] = await Promise.all([getWorkspaceConfig(), getLanguage()]);
  const sp = req.nextUrl.searchParams;

  const category = sp.get("category") ?? "ALL";
  const mode = sp.get("mode") ?? "lifetime"; // today | specific | lifetime
  const fromParam = sp.get("from") ?? "";
  const toParam = sp.get("to") ?? "";
  const preview = sp.get("preview") === "1";

  const today = dayKey(new Date());
  const where: (SQL | undefined)[] = [leadScope(user)];

  if (category === "UNCATEGORIZED") {
    where.push(isNull(leads.need));
  } else if (category && category !== "ALL") {
    where.push(eq(leads.need, category));
  }

  if (mode === "today") {
    where.push(gte(leads.createdAt, startOfDayUtc(today)), lt(leads.createdAt, startOfDayUtc(addDaysKey(today, 1))));
  } else if (mode === "specific") {
    const validFrom = DATE_RE.test(fromParam) ? fromParam : today;
    const validTo = DATE_RE.test(toParam) ? toParam : validFrom;
    const [startKey, endKey] = validFrom <= validTo ? [validFrom, validTo] : [validTo, validFrom];
    where.push(gte(leads.createdAt, startOfDayUtc(startKey)), lt(leads.createdAt, startOfDayUtc(addDaysKey(endKey, 1))));
  }

  if (preview) {
    const [total] = await db.select({ n: count() }).from(leads).where(and(...where));
    return NextResponse.json({ count: total?.n ?? 0 });
  }

  const rows = await db.query.leads.findMany({
    where: and(...where),
    orderBy: [
      sql`CASE WHEN ${leads.priority} = 'HIGH' THEN 0 WHEN ${leads.priority} = 'MEDIUM' THEN 1 ELSE 2 END`,
      desc(leads.createdAt),
      asc(leads.position),
    ],
    with: {
      contact: { columns: { name: true, phone: true } },
      owner: { columns: { name: true } },
      activities: {
        where: inArray(activities.type, ["NOTE", "CALL", "MEETING", "FOLLOW_UP", "CREATED"]),
        orderBy: desc(activities.createdAt),
        with: { user: { columns: { name: true } } },
      },
    },
  });

  const headers = ["Name", "Phone Number", "Category", "Handled By", "Last Note 1", "Last Note 2"];

  const sheetRows = rows.map((r) => {
    const noteCandidates = r.activities.filter((a) => {
      if (a.type !== "CREATED") return true;
      const body = a.body.trim();
      return body !== "" && body !== "Lead created";
    });
    const lastTwo = noteCandidates.slice(0, 2);
    const lastInteractionActor = r.activities.find((a) => a.type !== "CREATED" && a.user?.name)?.user?.name;
    const handledBy = r.owner?.name ?? (lastInteractionActor ? `${lastInteractionActor} (Pool)` : "Unassigned");

    return {
      Name: r.contact?.name || "",
      "Phone Number": r.contact?.phone ? String(r.contact.phone) : "",
      Category: r.need ? resolveNeedLabel(r.need, lang, ws.needs) : lang === "bn" ? "ক্যাটাগরি নেই" : "Uncategorized",
      "Handled By": handledBy,
      "Last Note 1": formatExportNote(lastTwo[0]),
      "Last Note 2": formatExportNote(lastTwo[1]),
    };
  });

  const wsSheet = XLSX.utils.json_to_sheet(sheetRows, { header: headers });

  // Preserve leading zeros (e.g., 017...) by forcing column B cells to text format
  for (let rowIdx = 1; rowIdx <= sheetRows.length; rowIdx++) {
    const ref = XLSX.utils.encode_cell({ r: rowIdx, c: 1 });
    const cell = wsSheet[ref];
    if (cell) {
      cell.t = "s";
      cell.v = String(cell.v ?? "");
      cell.z = "@";
    }
  }
  wsSheet["!cols"] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 24 },
    { wch: 22 },
    { wch: 42 },
    { wch: 42 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsSheet, "Leads");
  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;

  const slugCategory = category === "ALL" ? "all" : category.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const filename = `inflow-leads-${slugCategory}-${mode}-${today}.xlsx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
