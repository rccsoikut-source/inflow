"use client";

import clsx from "clsx";
import { Check, MessageSquareText, Phone, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import type { Language } from "@/lib/i18n";
import { addActivity, moveLead, updateContact, updateLead, type FormState } from "../actions";
import { LostReasonDialog } from "../board";

type Stage = { id: string; name: string; color: string; kind: "OPEN" | "WON" | "LOST" };

/** Pipeline stages are a real sequence, so they read as a stepper. */
export function StageStepper({ leadId, stages, current }: { leadId: string; stages: Stage[]; current: string }) {
  const [active, setActive] = useState(current);
  const [lostFor, setLostFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const open = stages.filter((s) => s.kind === "OPEN");
  const closed = stages.filter((s) => s.kind !== "OPEN");
  const idx = open.findIndex((s) => s.id === active);
  const activeStage = stages.find((s) => s.id === active);

  const go = (stageId: string, reason?: string) => {
    const prev = active;
    setActive(stageId);
    start(async () => {
      try { await moveLead(leadId, stageId, reason); } catch (e) { setActive(prev); setError((e as Error).message); }
    });
  };

  return (
    <div aria-busy={pending}>
      <div className="flex flex-wrap items-center gap-2">
        <ol className="flex min-w-0 flex-1 overflow-hidden rounded-[10px] border border-line bg-surface">
          {open.map((s, i) => {
            const done = activeStage?.kind === "WON" || (idx >= 0 && i < idx);
            const here = s.id === active;
            return (
              <li key={s.id} className="min-w-0 flex-1">
                <button
                  onClick={() => go(s.id)}
                  aria-current={here ? "step" : undefined}
                  className={clsx(
                    "flex h-10 w-full items-center justify-center gap-1.5 truncate border-r border-line px-3 text-[13px] font-medium last:border-r-0",
                    here ? "bg-ink text-white" : done ? "bg-jade-wash text-jade-deep" : "text-muted hover:bg-sunk hover:text-ink",
                  )}
                >
                  {done && <Check size={14} />} <span className="truncate">{s.name}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {closed.map((s) => (
          <Button key={s.id} size="md" variant={s.kind === "WON" ? "primary" : "danger"}
            className={clsx(active === s.id && "ring-2 ring-offset-2", s.kind === "WON" ? "ring-jade" : "ring-coral")}
            onClick={() => (s.kind === "LOST" ? setLostFor(s.id) : go(s.id))}>
            {active === s.id ? `${s.name} ✓` : `Mark ${s.name.toLowerCase()}`}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-coral">{error}</p>}
      <LostReasonDialog open={!!lostFor} onCancel={() => setLostFor(null)} onConfirm={(r) => { go(lostFor!, r); setLostFor(null); }} />
    </div>
  );
}

function SavedNote({ state }: { state: FormState }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!state.ok) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 2200);
    return () => clearTimeout(t);
  }, [state]);
  if (state.error) {
    return (
      <span role="alert" className="inline-flex flex-wrap items-center gap-2 text-sm text-coral">
        <span>{state.error}</span>
        {state.duplicateLeadId && (
          <Link href={`/leads/${state.duplicateLeadId}`} prefetch={false} className="font-semibold text-jade underline">
            Open Existing Lead →
          </Link>
        )}
      </span>
    );
  }
  return <span aria-live="polite" className={clsx("text-sm text-jade transition-opacity", show ? "opacity-100" : "opacity-0")}>Saved</span>;
}

export function DealForm({
  leadId, initial, team, canAssign, disabled = false,
}: {
  leadId: string;
  initial: { title: string; value: string; temperature: string; ownerId: string; nextFollowUpAt: string };
  team: { id: string; name: string }[];
  canAssign: boolean;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateLead.bind(null, leadId), {});
  return (
    <form action={action} className="space-y-4">
      <fieldset disabled={disabled} className="space-y-4 disabled:opacity-75">
        <Field label="Deal"><Input name="title" defaultValue={initial.title} required /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Value (৳)"><Input name="value" defaultValue={initial.value} inputMode="numeric" /></Field>
          <Field label="Temperature">
            <Select name="temperature" defaultValue={initial.temperature}>
              <option value="HOT">Hot</option><option value="WARM">Warm</option><option value="COLD">Cold</option>
            </Select>
          </Field>
        </div>
        <Field label="Owner">
          <Select name="ownerId" defaultValue={initial.ownerId} disabled={!canAssign || disabled}>
            <option value="">Unassigned</option>
            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </Select>
        </Field>
        {!canAssign && <input type="hidden" name="ownerId" value={initial.ownerId} />}
        <Field label="Next follow-up" hint="You'll see it on Today when it's due.">
          <Input name="nextFollowUpAt" type="datetime-local" defaultValue={initial.nextFollowUpAt} />
        </Field>
        {!disabled && (
          <div className="flex items-center gap-3">
            <Button variant="primary" disabled={pending}>{pending ? "Saving…" : "Save deal"}</Button>
            <SavedNote state={state} />
          </div>
        )}
      </fieldset>
    </form>
  );
}

export function ContactForm({ contactId, leadId, initial, disabled = false }: { contactId: string; leadId: string; initial: { name: string; phone: string; email: string; company: string }; disabled?: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateContact.bind(null, contactId, leadId), {});
  return (
    <form action={action} className="space-y-3">
      <fieldset disabled={disabled} className="space-y-3 disabled:opacity-75">
        <Field label="Name"><Input name="name" defaultValue={initial.name} required /></Field>
        <Field label="Phone"><Input name="phone" type="tel" defaultValue={initial.phone} /></Field>
        <Field label="Email"><Input name="email" type="email" defaultValue={initial.email} /></Field>
        <Field label="Company"><Input name="company" defaultValue={initial.company} /></Field>
        {!disabled && (
          <div className="flex items-center gap-3">
            <Button disabled={pending}>{pending ? "Saving…" : "Save contact"}</Button>
            <SavedNote state={state} />
          </div>
        )}
      </fieldset>
    </form>
  );
}

const kinds = [
  { v: "NOTE", label: "Note", icon: MessageSquareText },
  { v: "CALL", label: "Call", icon: Phone },
  { v: "MEETING", label: "Meeting", icon: Users },
] as const;

export function ActivityComposer({
  leadId,
  isTeamNote = false,
  ownerName,
  lang = "en",
}: {
  leadId: string;
  isTeamNote?: boolean;
  ownerName?: string | null;
  lang?: Language;
}) {
  const router = useRouter();
  const isBn = lang === "bn";
  const [kind, setKind] = useState<(typeof kinds)[number]["v"]>("NOTE");
  const [state, action, pending] = useActionState<FormState, FormData>(addActivity.bind(null, leadId), {});
  const ref = useRef<HTMLFormElement>(null);
  const lastSavedAt = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (state.ok && state.savedAt !== lastSavedAt.current) {
      lastSavedAt.current = state.savedAt;
      ref.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  const placeholder = isTeamNote
    ? isBn
      ? `${ownerName ? `${ownerName}-এর` : "দায়িত্বপ্রাপ্ত এজেন্টের"} লিডের জন্য টিম নোট বা মন্তব্য লিখুন…`
      : `Add a collaborative team note for ${ownerName ?? "the assigned agent"}…`
    : kind === "CALL"
    ? "What did you talk about?"
    : kind === "MEETING"
    ? "Who did you meet and what was agreed?"
    : "Add a note for the team";

  return (
    <form
      ref={ref}
      action={action}
      className={clsx(
        "rounded-[12px] border bg-surface focus-within:ring-3",
        isTeamNote
          ? "border-sky-200 focus-within:border-sky-500 focus-within:ring-sky-500/15"
          : "border-line focus-within:border-jade focus-within:ring-jade/15",
      )}
    >
      <input type="hidden" name="type" value={kind} />
      {isTeamNote && (
        <div className="flex items-center justify-between gap-2 border-b border-sky-100 bg-sky-50/60 px-3 py-1.5 text-[11.5px] font-medium text-sky-800 rounded-t-[11px]">
          <span className="inline-flex items-center gap-1.5">
            <Users size={12} />
            {isBn
              ? `টিম নোট (${ownerName ? `দায়িত্বে: ${ownerName}` : "সহযোগী মন্তব্য"})`
              : `Collaborative Team Note${ownerName ? ` · notifies ${ownerName}` : ""}`}
          </span>
        </div>
      )}
      <Textarea
        name="body"
        rows={3}
        placeholder={placeholder}
        className="border-0 shadow-none ring-0 hover:border-0 focus:ring-0"
      />
      <div className="flex items-center gap-1 border-t border-line-soft px-2 py-2">
        {kinds.map(({ v, label, icon: Icon }) => (
          <button key={v} type="button" onClick={() => setKind(v)} aria-pressed={kind === v}
            className={clsx("inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium", kind === v ? "bg-ink text-white" : "text-muted hover:bg-ink/5")}>
            <Icon size={14} /> {label}
          </button>
        ))}
        {state.error && <span className="ml-2 text-sm text-coral">{state.error}</span>}
        <Button variant="primary" size="sm" className="ml-auto" disabled={pending}>
          {isTeamNote
            ? isBn
              ? "টিম নোট যোগ করুন"
              : "Add Team Note"
            : kind === "NOTE"
            ? "Add note"
            : `Log ${kind.toLowerCase()}`}
        </Button>
      </div>
    </form>
  );
}
