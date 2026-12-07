import { and, asc, count, desc, eq, gte, isNull, lt, sql, type SQL } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import * as XLSX from "xlsx";
import { db } from "@/db";
import { contacts, leads } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { getLanguage } from "@/lib/i18n-server";
import { leadScope } from "@/lib/scope";
import { addDaysKey, dayKey, startOfDayUtc } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import { resolveNeedLabel } from "@/lib/workspace-types";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

  const rows = await db
    .select({
      contactName: contacts.name,
      contactPhone: contacts.phone,
      need: leads.need,
    })
    .from(leads)
    .innerJoin(contacts, eq(contacts.id, leads.contactId))
    .where(and(...where))
    .orderBy(
      sql`CASE WHEN ${leads.priority} = 'HIGH' THEN 0 WHEN ${leads.priority} = 'MEDIUM' THEN 1 ELSE 2 END`,
      desc(leads.createdAt),
      asc(leads.position),
    );

  const sheetRows = rows.map((r) => ({
    Name: r.contactName || "",
    "Phone Number": r.contactPhone ? String(r.contactPhone) : "",
    Category: r.need ? resolveNeedLabel(r.need, lang, ws.needs) : lang === "bn" ? "ক্যাটাগরি নেই" : "Uncategorized",
  }));

  const wsSheet = XLSX.utils.json_to_sheet(sheetRows, {
    header: ["Name", "Phone Number", "Category"],
  });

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
  wsSheet["!cols"] = [{ wch: 28 }, { wch: 18 }, { wch: 30 }];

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
