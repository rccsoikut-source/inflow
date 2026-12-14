import { asc } from "drizzle-orm";
import Link from "next/link";
import { Avatar, Badge, Card, PageHeader, cx } from "@/components/ui";
import { db } from "@/db";
import { pipelineStages, users } from "@/db/schema";
import { hasRole, requireUser } from "@/lib/auth";
import { translations } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n-server";
import { formatDateTime } from "@/lib/time";
import { getWorkspaceConfig } from "@/lib/workspace";
import {
  AddTeammateForm,
  DropdownOptionsForm,
  LanguagePreferencesForm,
  NewStageForm,
  PasswordForm,
  ProfileForm,
  StageRow,
  TeammateControls,
  WorkspaceCustomizationForm,
} from "./forms";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [user, sp, lang, wsConfig] = await Promise.all([
    requireUser(),
    searchParams,
    getLanguage(),
    getWorkspaceConfig(),
  ]);
  const isAdmin = hasRole(user, "ADMIN");
  const isManager = hasRole(user, "MANAGER");
  const isBn = lang === "bn";
  const t = translations[lang];

  const tabs = [
    { id: "workspace", label: isBn ? "ওয়ার্কস্পেস ও নিয়ম" : "Workspace & Rules", show: isAdmin },
    { id: "options", label: isBn ? "ড্রপডাউন অপশন" : "Needs & Outcomes", show: isAdmin },
    { id: "pipeline", label: t.tab_pipeline, show: isManager },
    { id: "team", label: t.tab_team, show: isAdmin },
    { id: "preferences", label: t.tab_preferences, show: true },
    { id: "account", label: isBn ? "আমার প্রোফাইল" : "My Profile", show: true },
  ].filter((tabItem) => tabItem.show);
  const tab = tabs.find((tabItem) => tabItem.id === sp.tab)?.id ?? tabs[0]?.id ?? "account";

  return (
    <div className="mx-auto max-w-[980px] px-5 py-8 sm:px-8">
      <PageHeader title={t.settings_title} />
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line" aria-label="Settings sections">
        {tabs.map((tabItem) => (
          <Link
            key={tabItem.id}
            href={`/settings?tab=${tabItem.id}`}
            prefetch={false}
            aria-current={tab === tabItem.id ? "page" : undefined}
            className={cx(
              "-mb-px shrink-0 border-b-2 px-3 pb-2.5 text-sm font-medium",
              tab === tabItem.id ? "border-jade text-ink" : "border-transparent text-muted hover:text-ink",
            )}
          >
            {tabItem.label}
          </Link>
        ))}
      </nav>

      {tab === "workspace" && isAdmin && (
        <Card className="p-6">
          <WorkspaceCustomizationForm initialConfig={wsConfig} lang={lang} />
        </Card>
      )}
      {tab === "options" && isAdmin && (
        <Card className="p-6">
          <DropdownOptionsForm initialConfig={wsConfig} lang={lang} />
        </Card>
      )}
      {tab === "pipeline" && isManager && <PipelineTab />}
      {tab === "team" && isAdmin && <TeamTab meId={user.id} />}
      {tab === "preferences" && (
        <Card className="p-6">
          <LanguagePreferencesForm currentLang={lang} />
        </Card>
      )}
      {tab === "account" && (
        <div className="space-y-6">
          <Card className="p-6">
            <div className="mb-5">
              <h2 className="text-base font-semibold">
                {isBn ? "ব্যক্তিগত প্রোফাইল এডিট করুন" : "Edit Your Profile"}
              </h2>
              <p className="text-sm text-muted">
                {isBn
                  ? "আপনার নাম, ইমেইল, ফোন নাম্বার, পদবী ও প্রোফাইল ছবি আপডেট করুন।"
                  : "Update your name, email, phone number, job title, and avatar photo."}
              </p>
            </div>
            <ProfileForm
              initial={{
                name: user.name,
                email: user.email,
                phone: user.phone ?? "",
                jobTitle: user.jobTitle ?? "",
                avatarUrl: user.avatarUrl ?? "",
              }}
              lang={lang}
            />
          </Card>

          <Card className="p-6">
            <h2 className="mb-1 text-base font-semibold">
              {isBn ? "পাসওয়ার্ড পরিবর্তন করুন" : "Change Password"}
            </h2>
            <p className="mb-5 text-sm text-muted">
              {user.email} · {user.role.toLowerCase()}
            </p>
            <PasswordForm />
          </Card>
        </div>
      )}
    </div>
  );
}

async function TeamTab({ meId }: { meId: string }) {
  const team = await db.select().from(users).orderBy(asc(users.name));
  return (
    <div className="space-y-6">
      <Card>
        <ul className="divide-y divide-line-soft">
          {team.map((u) => (
            <li key={u.id} className={cx("flex flex-wrap items-center gap-3 px-5 py-3.5", !u.active && "opacity-60")}>
              <Avatar name={u.name} src={u.avatarUrl} size={34} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {u.name}
                  {u.id === meId && <span className="font-normal text-muted"> (you)</span>}
                  {u.jobTitle && <span className="ml-2 text-xs font-normal text-muted">· {u.jobTitle}</span>}
                  {!u.active && <Badge className="ml-2">Deactivated</Badge>}
                </p>
                <p className="text-xs text-muted">
                  {u.email}
                  {u.phone && ` · ${u.phone}`}
                  {u.lastSeenAt && ` · last signed in ${formatDateTime(u.lastSeenAt)}`}
                </p>
              </div>
              <TeammateControls id={u.id} role={u.role} active={u.active} isMe={u.id === meId} />
            </li>
          ))}
        </ul>
      </Card>
      <Card className="p-5">
        <h2 className="text-base font-semibold">Add a teammate</h2>
        <p className="mb-4 text-sm text-muted">
          Agents can view all previous leads, follow-ups, and reports across the team, claim unassigned leads, and update leads assigned to them. Managers see everything and can assign or edit any lead and pipeline stage. Admins also customize workspace branding, rules, and team members.
        </p>
        <AddTeammateForm />
      </Card>
    </div>
  );
}

async function PipelineTab() {
  const stages = await db.select().from(pipelineStages).orderBy(asc(pipelineStages.position));
  const open = stages.filter((s) => s.kind === "OPEN");
  return (
    <Card className="p-5">
      <h2 className="text-base font-semibold">Pipeline stages</h2>
      <p className="mb-2 text-sm text-muted">The columns on your Leads board, in order. Moving a lead to Won or Lost closes it.</p>
      <ul className="divide-y divide-line-soft">
        {stages.map((s) => (
          <StageRow key={s.id} stage={s} first={open[0]?.id === s.id} last={open.at(-1)?.id === s.id} />
        ))}
      </ul>
      <NewStageForm />
    </Card>
  );
}
