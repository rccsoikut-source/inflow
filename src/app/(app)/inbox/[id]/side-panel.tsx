"use client";

import { useState, useTransition } from "react";
import { Plus, Tag as TagIcon, X } from "lucide-react";
import { Button, Select, cx } from "@/components/ui";
import {
  type CustomerTagConfig,
  DEFAULT_CUSTOMER_TAGS,
  type Language,
  TAG_COLOR_CLASSES,
  translations,
} from "@/lib/i18n";
import { assignConversation, setConversationStatus, updateContactTags } from "../actions";

export function ContactTagEditor({
  contactId,
  initialTags,
  availableTags = DEFAULT_CUSTOMER_TAGS,
  lang = "en",
}: {
  contactId: string;
  initialTags: string[];
  availableTags?: CustomerTagConfig[];
  lang?: Language;
}) {
  const [tags, setTags] = useState<string[]>(initialTags ?? []);
  const [newTag, setNewTag] = useState("");
  const [pending, start] = useTransition();

  const t = translations[lang];

  const toggleTag = (tagId: string) => {
    const next = tags.includes(tagId) ? tags.filter((item) => item !== tagId) : [...tags, tagId];
    setTags(next);
    start(async () => {
      await updateContactTags(contactId, next);
    });
  };

  const addCustomTag = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTag.trim();
    if (!clean || tags.includes(clean)) return;
    const next = [...tags, clean];
    setTags(next);
    setNewTag("");
    start(async () => {
      await updateContactTags(contactId, next);
    });
  };

  const removeTag = (item: string) => {
    const next = tags.filter((x) => x !== item);
    setTags(next);
    start(async () => {
      await updateContactTags(contactId, next);
    });
  };

  const visibleAvailable = availableTags.filter((x) => x.visible);

  return (
    <div className="space-y-2.5 rounded-[12px] border border-line-soft bg-surface p-3.5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
          <TagIcon size={14} className="text-muted" /> {t.customer_tags_title}
        </h3>
        {pending && <span className="text-[11px] text-muted">{t.saving}</span>}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {visibleAvailable.map((tagConf) => {
          const isActive = tags.includes(tagConf.id);
          const colorCls = TAG_COLOR_CLASSES[tagConf.color] ?? TAG_COLOR_CLASSES.jade;
          const label = lang === "bn" ? tagConf.labelBn || tagConf.labelEn : tagConf.labelEn;
          return (
            <button
              key={tagConf.id}
              type="button"
              onClick={() => toggleTag(tagConf.id)}
              className={cx(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition",
                isActive
                  ? colorCls.activeBorder
                  : "border-line bg-canvas/60 text-muted hover:border-faint hover:text-ink"
              )}
            >
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {tags.filter((tagItem) => !visibleAvailable.some((p) => p.id === tagItem)).length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1">
          {tags
            .filter((tagItem) => !visibleAvailable.some((p) => p.id === tagItem))
            .map((tagItem) => (
              <span
                key={tagItem}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-sunk px-2 py-0.5 text-xs font-medium text-ink-2"
              >
                {tagItem}
                <button
                  type="button"
                  onClick={() => removeTag(tagItem)}
                  className="rounded hover:text-coral"
                  aria-label={`Remove ${tagItem}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
        </div>
      )}

      <form onSubmit={addCustomTag} className="flex gap-1.5 pt-1">
        <input
          type="text"
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          placeholder={t.add_custom_tag}
          className="h-7 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-canvas px-2 text-xs focus:border-jade focus:outline-none"
        />
        <button
          type="submit"
          disabled={!newTag.trim()}
          className="h-7 rounded-[var(--radius-control)] border border-line bg-canvas px-2 text-xs font-medium text-ink-2 hover:bg-surface disabled:opacity-40"
        >
          <Plus size={13} />
        </button>
      </form>
    </div>
  );
}

export function ConversationControls({
  id, status, assigneeId, team, userId, canAssignOthers,
}: {
  id: string;
  status: "OPEN" | "PENDING" | "CLOSED";
  assigneeId: string | null;
  team: { id: string; name: string }[];
  userId: string;
  canAssignOthers: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<void>) => start(async () => { try { setError(null); await fn(); } catch (e) { setError((e as Error).message); } });
  const options = canAssignOthers ? team : team.filter((t) => t.id === userId || t.id === assigneeId);

  return (
    <div className="space-y-3" aria-busy={pending}>
      <label className="block space-y-1.5">
        <span className="text-[13px] font-medium text-ink-2">Assigned to</span>
        <Select value={assigneeId ?? ""} onChange={(e) => run(() => assignConversation(id, e.target.value || null))}>
          <option value="">Unassigned</option>
          {options.map((u) => <option key={u.id} value={u.id}>{u.id === userId ? `${u.name} (you)` : u.name}</option>)}
        </Select>
      </label>
      <div className="flex gap-2">
        {status !== "CLOSED" ? (
          <>
            <Button variant="primary" className="flex-1" onClick={() => run(() => setConversationStatus(id, "CLOSED"))}>Close</Button>
            {status === "OPEN" && <Button className="flex-1" onClick={() => run(() => setConversationStatus(id, "PENDING"))} title="Waiting on the customer">Snooze</Button>}
          </>
        ) : (
          <Button className="flex-1" onClick={() => run(() => setConversationStatus(id, "OPEN"))}>Reopen</Button>
        )}
      </div>
      {status === "PENDING" && <p className="text-xs text-muted">Snoozed until the customer writes back.</p>}
      {error && <p role="alert" className="text-sm text-coral">{error}</p>}
    </div>
  );
}
