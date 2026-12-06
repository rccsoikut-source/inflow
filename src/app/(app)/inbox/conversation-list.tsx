import { and, asc, desc, eq, isNotNull, ne, sql, type SQL } from "drizzle-orm";
import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { ResponseClock } from "@/components/response-clock";
import { Avatar, ChannelGlyph, cx } from "@/components/ui";
import { db } from "@/db";
import { channels, contacts, conversations, messages, type Platform } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth";
import { responseTargetMinutes } from "@/lib/config";
import {
  TAG_COLOR_CLASSES,
  translations,
} from "@/lib/i18n";
import { getLanguage, getTabsConfig } from "@/lib/i18n-server";
import { conversationScope } from "@/lib/scope";
import { smartStamp } from "@/lib/time";
import { BulkMessageDialog } from "./bulk-message-dialog";

export type InboxView = "waiting" | "mine" | "open" | "closed" | string;

export function parseView(v?: string): InboxView {
  return v || "waiting";
}

export async function ConversationList({
  user,
  view,
  platform,
  channelId,
  tag,
  activeId,
}: {
  user: CurrentUser;
  view: InboxView;
  platform?: Platform;
  channelId?: string;
  tag?: string;
  activeId?: string;
}) {
  const [lang, tabsConfig] = await Promise.all([getLanguage(), getTabsConfig()]);
  const t = translations[lang];

  const activeInboxTabs = tabsConfig.inboxTabs.filter((tab) => tab.visible);
  const activeCustomerTags = tabsConfig.customerTags.filter((tagItem) => tagItem.visible);

  const where: (SQL | undefined)[] = [conversationScope(user)];
  if (view === "waiting") where.push(isNotNull(conversations.waitingSince), ne(conversations.status, "CLOSED"));
  if (view === "mine") where.push(eq(conversations.assigneeId, user.id), ne(conversations.status, "CLOSED"));
  if (view === "open") where.push(ne(conversations.status, "CLOSED"));
  if (view === "closed") where.push(eq(conversations.status, "CLOSED"));
  if (platform) where.push(eq(channels.platform, platform));
  if (channelId) where.push(eq(conversations.channelId, channelId));
  if (tag) where.push(sql`${tag} = ANY(${contacts.tags})`);

  // Fetch all connected channels for page filtering & bulk announcements
  const allChannels = await db
    .select({
      id: channels.id,
      name: channels.name,
      platform: channels.platform,
      handle: channels.handle,
    })
    .from(channels)
    .where(eq(channels.status, "CONNECTED"))
    .orderBy(asc(channels.name));

  const rows = await db
    .select({
      c: conversations,
      platform: channels.platform,
      channelName: channels.name,
      contactName: contacts.name,
      contactAvatar: contacts.avatarUrl,
      contactTags: contacts.tags,
    })
    .from(conversations)
    .innerJoin(channels, eq(channels.id, conversations.channelId))
    .innerJoin(contacts, eq(contacts.id, conversations.contactId))
    .where(and(...where))
    .orderBy(view === "waiting" ? asc(conversations.waitingSince) : desc(conversations.lastMessageAt))
    .limit(100);

  const full = rows.length
    ? await db.query.conversations.findMany({
        where: (tbl, { inArray }) => inArray(tbl.id, rows.map((r) => r.c.id)),
        with: {
          contact: { columns: { name: true, avatarUrl: true, tags: true } },
          messages: {
            orderBy: desc(messages.createdAt),
            limit: 1,
            columns: { body: true, direction: true, internal: true },
          },
        },
      })
    : [];
  const byId = new Map(full.map((f) => [f.id, f]));
  const target = responseTargetMinutes();
  const now = new Date();

  const q = (patch: Record<string, string | undefined>) => {
    const merged = { view, platform, channelId, tag, ...patch };
    const p = new URLSearchParams(
      Object.entries(merged).filter(([, v]) => v) as [string, string][]
    );
    return `?${p.toString()}`;
  };

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line-soft px-4 pb-3 pt-4">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h1 className="text-[20px] font-semibold">{t.inbox_title}</h1>
            <Link
              href="/settings?tab=tabs"
              title={t.customize_tabs}
              className="p-1 rounded text-muted hover:text-ink hover:bg-ink/5 transition"
            >
              <SlidersHorizontal size={14} />
            </Link>
          </div>
          <BulkMessageDialog channels={allChannels} lang={lang} />
        </div>

        {/* Customizable View Switcher */}
        <nav className="mt-3 flex gap-1 overflow-x-auto" aria-label="Inbox views">
          {activeInboxTabs.map((v) => {
            const label = lang === "bn" ? v.labelBn || v.labelEn : v.labelEn;
            return (
              <Link
                key={v.id}
                href={`/inbox${q({ view: v.id })}`}
                aria-current={view === v.id ? "page" : undefined}
                className={cx(
                  "h-7 shrink-0 rounded-full px-2.5 text-[12px] font-medium leading-7 transition",
                  view === v.id ? "bg-ink text-white" : "text-muted hover:bg-ink/5 hover:text-ink"
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Page / Channel Filter (প্রতিটি পেজের আলাদা অপশন) */}
        <div className="mt-2.5">
          <span className="block text-[11px] font-semibold text-muted mb-1">
            {t.page_filter_label}
          </span>
          <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none">
            <Link
              href={`/inbox${q({ channelId: undefined, platform: undefined })}`}
              className={cx(
                "shrink-0 rounded-md px-2 py-1 text-[11px] font-medium border transition",
                !channelId && !platform
                  ? "bg-surface font-semibold text-ink border-ink ring-1 ring-ink"
                  : "bg-canvas border-line text-muted hover:text-ink hover:bg-surface"
              )}
            >
              {t.all_pages}
            </Link>
            {allChannels.map((ch) => {
              const isActive = channelId === ch.id;
              return (
                <Link
                  key={ch.id}
                  href={`/inbox${q({ channelId: isActive ? undefined : ch.id, platform: undefined })}`}
                  className={cx(
                    "shrink-0 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium border transition",
                    isActive
                      ? "bg-surface font-semibold text-ink border-ink ring-1 ring-ink"
                      : "bg-canvas border-line text-muted hover:text-ink hover:bg-surface"
                  )}
                  title={`${ch.name} (${ch.platform})`}
                >
                  <ChannelGlyph platform={ch.platform} size={12} className="ring-0" />
                  <span className="truncate max-w-[110px]">{ch.name}</span>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Customizable Customer Category / Tag Filter */}
        <div className="mt-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold text-muted">
              {t.customer_tags_label}
            </span>
            <Link
              href="/settings?tab=tabs"
              className="text-[10px] text-muted hover:text-jade hover:underline flex items-center gap-0.5"
            >
              <span>+ {t.customize_tabs}</span>
            </Link>
          </div>
          <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none">
            <Link
              href={`/inbox${q({ tag: undefined })}`}
              className={cx(
                "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium border transition",
                !tag
                  ? "bg-ink text-white border-ink"
                  : "bg-surface border-line text-muted hover:text-ink"
              )}
            >
              {t.all_customers}
            </Link>
            {activeCustomerTags.map((tagItem) => {
              const isActive = tag === tagItem.id;
              const label = lang === "bn" ? tagItem.labelBn || tagItem.labelEn : tagItem.labelEn;
              const colorCls = TAG_COLOR_CLASSES[tagItem.color] ?? TAG_COLOR_CLASSES.jade;
              return (
                <Link
                  key={tagItem.id}
                  href={`/inbox${q({ tag: isActive ? undefined : tagItem.id })}`}
                  className={cx(
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium border transition",
                    isActive
                      ? `${colorCls.pill} font-semibold ring-1`
                      : "bg-surface border-line text-muted hover:text-ink"
                  )}
                >
                  {label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="px-5 py-10 text-center text-muted text-xs">
          {view === "waiting"
            ? t.nobody_waiting
            : channelId || tag
            ? t.no_conversations_filter
            : t.no_conversations}
        </p>
      ) : (
        <ul className="flex-1 overflow-y-auto divide-y divide-line-soft/40">
          {rows.map(({ c, platform: p, channelName, contactTags }) => {
            const f = byId.get(c.id);
            const last = f?.messages?.[0];
            const late = c.waitingSince && now.getTime() - c.waitingSince.getTime() > target * 60_000;
            const tags = contactTags ?? [];

            return (
              <li key={c.id}>
                <Link
                  href={`/inbox/${c.id}${q({})}`}
                  aria-current={activeId === c.id ? "true" : undefined}
                  className={cx(
                    "flex gap-2.5 border-l-[3px] px-3.5 py-2.5 transition-colors",
                    activeId === c.id
                      ? "border-jade bg-surface"
                      : "border-transparent hover:bg-surface/60"
                  )}
                >
                  <ResponseClock since={c.waitingSince?.toISOString() ?? null} targetMinutes={target} size={42}>
                    <span className="relative block">
                      <Avatar name={f?.contact?.name ?? "Customer"} src={f?.contact?.avatarUrl} size={34} />
                      <ChannelGlyph platform={p} size={14} className="absolute -bottom-0.5 -right-1" />
                    </span>
                  </ResponseClock>

                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className={cx("truncate text-[13.5px]", c.unread ? "font-bold" : "font-semibold")}>
                        {f?.contact?.name ?? "Customer"}
                      </span>
                      <span
                        className={cx(
                          "tabular ml-auto shrink-0 text-[11px]",
                          late ? "font-semibold text-coral" : "text-muted"
                        )}
                      >
                        {smartStamp(c.lastMessageAt)}
                      </span>
                    </span>

                    {/* Page Name & Customer Segment Badges */}
                    <span className="flex items-center gap-1.5 flex-wrap my-0.5">
                      <span className="text-[10px] text-muted truncate max-w-[130px]">
                        {channelName}
                      </span>
                      {tags.map((tagId) => {
                        const conf = tabsConfig.customerTags.find((tagConf) => tagConf.id === tagId);
                        const colorCls = conf ? TAG_COLOR_CLASSES[conf.color] : TAG_COLOR_CLASSES.jade;
                        const label = conf
                          ? lang === "bn"
                            ? conf.labelBn || conf.labelEn
                            : conf.labelEn
                          : tagId;
                        return (
                          <span
                            key={tagId}
                            className={cx(
                              "rounded px-1.5 py-0.2 text-[9.5px] font-medium leading-tight",
                              colorCls.badge
                            )}
                          >
                            {label}
                          </span>
                        );
                      })}
                    </span>

                    {c.kind === "COMMENT" && (
                      <span className="block truncate text-[11px] text-muted">
                        Comment · {c.subject}
                      </span>
                    )}

                    <span
                      className={cx(
                        "mt-0.5 block truncate text-[12.5px]",
                        c.unread ? "text-ink" : "text-muted"
                      )}
                    >
                      {last?.direction === "OUTBOUND" && (last.internal ? "Note: " : "You: ")}
                      {last?.body}
                    </span>
                  </span>

                  {c.unread > 0 && (
                    <span className="tabular mt-1 h-4 min-w-4 shrink-0 rounded-full bg-jade px-1 text-center text-[10px] font-semibold leading-4 text-white">
                      {c.unread}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
