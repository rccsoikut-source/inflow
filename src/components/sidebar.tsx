"use client";

import clsx from "clsx";
import { BarChart3, CalendarDays, KanbanSquare, LogOut, Settings, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/login/actions";
import { type Language, translations } from "@/lib/i18n";
import { Avatar } from "./ui";
import { Logo } from "./logo";

const nav = [
  { href: "/", key: "nav_today" as const, icon: Sun },
  { href: "/leads", key: "nav_leads" as const, icon: KanbanSquare, countKey: "dueFollowUps" as const },
  { href: "/calendar", key: "nav_calendar" as const, icon: CalendarDays },
  { href: "/analytics", key: "nav_analytics" as const, icon: BarChart3, managers: true },
  { href: "/settings", key: "nav_settings" as const, icon: Settings },
];

export function Sidebar({
  user,
  counts,
  lang = "en",
  brandName = "Rcc CRM",
  logoUrl = null,
}: {
  user: { name: string; role: string; jobTitle?: string | null; avatarUrl?: string | null };
  counts: { dueFollowUps: number };
  lang?: Language;
  brandName?: string;
  logoUrl?: string | null;
}) {
  const path = usePathname();
  const t = translations[lang];
  const items = nav.filter((n) => !("managers" in n) || user.role !== "AGENT");
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));

  return (
    <>
      {/* Desktop rail */}
      <aside className="sticky top-0 hidden h-dvh w-[224px] shrink-0 flex-col border-r border-line-soft px-3 py-5 md:flex">
        <Link href="/" prefetch={false} className="px-2.5 pb-7">
          <Logo name={brandName} logoUrl={logoUrl} />
        </Link>
        <nav className="flex flex-col gap-0.5" aria-label="Main">
          {items.map(({ href, key, icon: Icon, countKey }) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              aria-current={active(href) ? "page" : undefined}
              className={clsx(
                "group flex h-9 items-center gap-3 rounded-lg px-2.5 text-[14px] font-medium transition-colors",
                active(href) ? "bg-surface text-ink shadow-[var(--shadow-lift)]" : "text-muted hover:bg-ink/[0.04] hover:text-ink",
              )}
            >
              <Icon size={17} strokeWidth={active(href) ? 2.3 : 1.9} className={active(href) ? "text-jade" : ""} />
              <span className="flex-1">{t[key]}</span>
              {countKey && counts[countKey] > 0 && (
                <span className="tabular rounded-full bg-coral px-1.5 text-[11px] font-semibold leading-[18px] text-white">
                  {counts[countKey]}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-1.5 rounded-lg px-2 py-2">
          <Link
            href="/settings?tab=account"
            prefetch={false}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-1 transition hover:bg-ink/[0.04]"
            title="Edit profile"
          >
            <Avatar name={user.name} src={user.avatarUrl} size={30} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-semibold">{user.name}</p>
              <p className="truncate text-xs capitalize text-muted">
                {user.jobTitle || user.role.toLowerCase()}
              </p>
            </div>
          </Link>
          <form action={logout}>
            <button className="rounded-md p-1.5 text-muted hover:bg-ink/5 hover:text-ink" aria-label="Sign out" title="Sign out">
              <LogOut size={16} />
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile bottom bar */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-surface/95 backdrop-blur md:hidden">
        {items.slice(0, 5).map(({ href, key, icon: Icon, countKey }) => (
          <Link key={href} href={href} prefetch={false} aria-current={active(href) ? "page" : undefined}
            className={clsx("relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active(href) ? "text-jade" : "text-muted")}>
            <Icon size={19} />
            {t[key]}
            {countKey && counts[countKey] > 0 && <span className="absolute right-[calc(50%-18px)] top-1.5 h-2 w-2 rounded-full bg-coral" />}
          </Link>
        ))}
      </nav>
    </>
  );
}
