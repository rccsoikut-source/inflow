import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";
import { getWorkspaceConfig } from "@/lib/workspace";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const rings = [
  { name: "Nusrat", wait: 0.18, color: "var(--color-jade)" },
  { name: "Arif", wait: 0.62, color: "var(--color-amber)" },
  { name: "Tania", wait: 1, color: "var(--color-coral)" },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const [{ next }, ws] = await Promise.all([searchParams, getWorkspaceConfig()]);

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(420px,1fr)_1.15fr]">
      <div className="flex flex-col justify-between px-8 py-10 sm:px-14">
        <Logo name={ws.workspaceName} logoUrl={ws.logoUrl} />
        <div className="mx-auto w-full max-w-sm py-12">
          <h1 className="text-[32px] font-semibold leading-tight">Sign in to your team</h1>
          <p className="mt-2 text-muted">Manage leads, customer calls, follow-up schedules and team assignments in one place.</p>
          <div className="mt-8">
            <LoginForm next={next} />
          </div>
        </div>
        <p className="text-xs text-faint">Accounts are created by your {ws.workspaceName} admin.</p>
      </div>

      <div className="relative hidden overflow-hidden bg-ink text-white lg:flex lg:flex-col lg:justify-center lg:px-16">
        <p className="font-display text-[64px] font-semibold leading-[0.95] tracking-[-0.03em] xl:text-[84px]">
          Every lead
          <br />
          followed up
          <br />
          <span className="text-white/35">right on time.</span>
        </p>
        <ul className="mt-14 flex gap-8" aria-hidden>
          {rings.map((r) => (
            <li key={r.name} className="flex flex-col items-center gap-2">
              <svg width="72" height="72" className="-rotate-90">
                <circle cx="36" cy="36" r="33" fill="none" stroke="rgb(255 255 255 / .12)" strokeWidth="3" />
                <circle cx="36" cy="36" r="33" fill="none" stroke={r.color} strokeWidth="3" strokeLinecap="round"
                  strokeDasharray={207.3} strokeDashoffset={207.3 * (1 - r.wait)} />
              </svg>
              <span className="text-sm text-white/60">{r.name}</span>
            </li>
          ))}
        </ul>
        <p className="mt-6 max-w-[44ch] text-white/55">
          Track customer needs, call outcomes, multi-notes, and follow-up schedules across your entire team.
        </p>
      </div>
    </main>
  );
}
