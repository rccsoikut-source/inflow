"use client";

import clsx from "clsx";
import { Lock, SendHorizontal, StickyNote } from "lucide-react";
import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Button, Select } from "@/components/ui";
import type { Language } from "@/lib/i18n";
import { CourseCatalogDialog } from "./course-catalog-dialog";
import { sendReply, sendTemplate, type SendState } from "../actions";

type QuickReply = { shortcut: string; body: string };

export function Composer({
  conversationId, quickReplies, window, templates, placeholder, lang = "en",
}: {
  conversationId: string;
  quickReplies: QuickReply[];
  window: { open: boolean; reason?: string; canUseTemplate?: boolean; note?: string };
  templates: { name: string; language: string }[];
  placeholder: string;
  lang?: Language;
}) {
  const [state, action, pending] = useActionState<SendState, FormData>(sendReply.bind(null, conversationId), {});
  const [text, setText] = useState("");
  const [internal, setInternal] = useState(!window.open);
  const [pick, setPick] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (state.ok) { setText(""); taRef.current?.focus(); }
  }, [state.ok]);

  const slash = text.match(/^\/(\S*)$/);
  const matches = useMemo(
    () => (slash ? quickReplies.filter((q) => q.shortcut.startsWith(slash[1]!.toLowerCase())).slice(0, 6) : []),
    [slash, quickReplies],
  );

  const apply = (q: QuickReply) => { setText(q.body); setPick(0); taRef.current?.focus(); };
  const locked = !window.open && !internal;

  return (
    <div className="border-t border-line-soft bg-canvas px-4 pb-4 pt-3 sm:px-6">
      {!window.open && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-[10px] bg-amber-wash px-3.5 py-2.5 text-sm text-[#7a5300]">
          <Lock size={15} className="shrink-0" />
          <span className="flex-1">{window.reason}</span>
          {window.canUseTemplate && <TemplateSender conversationId={conversationId} templates={templates} />}
        </div>
      )}
      {window.open && window.note && <p className="mb-2 text-xs text-muted">{window.note}</p>}

      <form ref={formRef} action={action}
        className={clsx("relative rounded-[12px] border transition-colors focus-within:ring-3",
          internal ? "border-amber/50 bg-amber-wash/60 focus-within:ring-amber/20" : "border-line bg-surface focus-within:border-jade focus-within:ring-jade/15")}>
        {matches.length > 0 && (
          <ul role="listbox" aria-label="Quick replies" className="absolute bottom-full left-0 mb-2 w-[min(440px,100%)] overflow-hidden rounded-[12px] border border-line bg-surface shadow-[var(--shadow-lift)]">
            {matches.map((q, i) => (
              <li key={q.shortcut} role="option" aria-selected={i === pick}>
                <button type="button" onMouseDown={(e) => { e.preventDefault(); apply(q); }}
                  className={clsx("block w-full px-3.5 py-2.5 text-left", i === pick ? "bg-jade-wash" : "hover:bg-sunk")}>
                  <span className="text-[13px] font-semibold">/{q.shortcut}</span>
                  <span className="block truncate text-[13px] text-muted">{q.body}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <input type="hidden" name="internal" value={internal ? "on" : ""} />
        <textarea
          ref={taRef}
          name="body"
          rows={3}
          value={text}
          disabled={locked}
          onChange={(e) => { setText(e.target.value); setPick(0); }}
          onKeyDown={(e) => {
            if (matches.length) {
              if (e.key === "ArrowDown") { e.preventDefault(); setPick((p) => (p + 1) % matches.length); return; }
              if (e.key === "ArrowUp") { e.preventDefault(); setPick((p) => (p - 1 + matches.length) % matches.length); return; }
              if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); apply(matches[pick]!); return; }
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (text.trim()) formRef.current?.requestSubmit(); }
          }}
          placeholder={internal ? "Write a note only your team can see" : locked ? "Replies are closed for this conversation" : placeholder}
          className="block w-full resize-none bg-transparent px-3.5 py-3 text-[14px] leading-relaxed placeholder:text-faint focus:outline-none disabled:cursor-not-allowed"
        />
        <div className="flex items-center gap-2 px-2 pb-2">
          <button type="button" onClick={() => setInternal((v) => !v)} aria-pressed={internal}
            className={clsx("inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium", internal ? "bg-amber/20 text-[#7a5300]" : "text-muted hover:bg-ink/5")}>
            <StickyNote size={14} /> {internal ? "Team note" : "Add note"}
          </button>
          <CourseCatalogDialog onSelectCourse={(txt) => { setText(txt); taRef.current?.focus(); }} lang={lang} />
          <span className="hidden text-xs text-faint sm:inline">Type / for saved replies</span>
          {state.error && <span role="alert" className="min-w-0 flex-1 truncate text-right text-[13px] text-coral" title={state.error}>{state.error}</span>}
          <Button variant="primary" size="sm" className="ml-auto" disabled={pending || !text.trim() || locked}>
            {pending ? "Sending…" : internal ? "Save note" : <>Send <SendHorizontal size={14} /></>}
          </Button>
        </div>
      </form>
    </div>
  );
}

function TemplateSender({ conversationId, templates }: { conversationId: string; templates: { name: string; language: string }[] }) {
  const [sel, setSel] = useState(templates[0] ? `${templates[0].name}|${templates[0].language}` : "");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!templates.length) return <span className="text-xs">No approved templates found in WhatsApp Manager.</span>;
  return (
    <span className="flex items-center gap-2">
      <Select value={sel} onChange={(e) => setSel(e.target.value)} className="h-8 w-48 text-[13px]" aria-label="Template">
        {templates.map((t) => <option key={`${t.name}|${t.language}`} value={`${t.name}|${t.language}`}>{t.name} ({t.language})</option>)}
      </Select>
      <Button size="sm" disabled={pending} onClick={() => start(async () => {
        const [n, l] = sel.split("|");
        const r = await sendTemplate(conversationId, n!, l!);
        setMsg(r.error ?? "Template sent");
      })}>{pending ? "Sending…" : "Send template"}</Button>
      {msg && <span className="text-xs">{msg}</span>}
    </span>
  );
}
