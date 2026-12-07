import { and, count, isNotNull, isNull, lte } from "drizzle-orm";
import { Sidebar } from "@/components/sidebar";
import { db } from "@/db";
import { leads } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { getLanguage } from "@/lib/i18n-server";
import { leadScope } from "@/lib/scope";
import { addDaysKey, dayKey, startOfDayUtc } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, lang, ws] = await Promise.all([requireUser(), getLanguage(), getWorkspaceConfig()]);
  const endToday = startOfDayUtc(addDaysKey(dayKey(new Date()), 1));
  const [due] = await db
    .select({ n: count() })
    .from(leads)
    .where(and(isNull(leads.closedAt), isNotNull(leads.nextFollowUpAt), lte(leads.nextFollowUpAt, endToday), leadScope(user)));

  return (
    <div className="flex min-h-dvh">
      <Sidebar
        user={user}
        counts={{ dueFollowUps: due?.n ?? 0 }}
        lang={lang}
        brandName={ws.workspaceName}
        logoUrl={ws.logoUrl}
      />
      <main className="min-w-0 flex-1 pb-20 md:pb-0">{children}</main>
    </div>
  );
}
