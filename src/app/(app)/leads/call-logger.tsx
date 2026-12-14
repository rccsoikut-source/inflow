"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { CalendarClock, Check, Phone, PhoneCall, UserCheck, UserPlus } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { Button, Field, Input, Select, Textarea, cx } from "@/components/ui";
import type { Language } from "@/lib/i18n";
import {
  DEFAULT_CALL_STATUSES,
  DEFAULT_NEEDS,
  type CallStatusOption,
  type LeadNeedOption,
} from "@/lib/workspace-types";
import { logLeadCall, type FormState } from "./actions";
import { computePresetDatetime } from "./assign-controls";

export function CallLoggerForm({
  leadId,
  contactName,
  phone,
  initialNeed,
  initialCallStatus,
  initialFollowUp,
  initialOwnerId,
  team,
  canAssign,
  currentUserId,
  allowSelfEscalation = true,
  lang = "en",
  needs = DEFAULT_NEEDS,
  callStatuses = DEFAULT_CALL_STATUSES,
  defaultFollowUpHour = 10,
  onSaved,
}: {
  leadId: string;
  contactName: string;
  phone?: string | null;
  initialNeed?: string | null;
  initialCallStatus?: string | null;
  initialFollowUp?: string;
  initialOwnerId?: string | null;
  team: { id: string; name: string }[];
  canAssign: boolean;
  currentUserId?: string;
  allowSelfEscalation?: boolean;
  lang?: Language;
  needs?: LeadNeedOption[];
  callStatuses?: CallStatusOption[];
  defaultFollowUpHour?: number;
  onSaved?: () => void;
}) {
  const isKnownNeed = !initialNeed || needs.some((n) => n.id === initialNeed);
  const [need, setNeed] = useState(initialNeed ? (isKnownNeed ? initialNeed : "OTHER") : "");
  const [customNeed, setCustomNeed] = useState(initialNeed && !isKnownNeed ? initialNeed : "");
  const [callStatus, setCallStatus] = useState(initialCallStatus ?? callStatuses[0]?.id ?? "INTERESTED");
  const [followUp, setFollowUp] = useState(initialFollowUp ?? "");
  const [escalateToId, setEscalateToId] = useState(initialOwnerId ?? "");
  const [note, setNote] = useState("");
  const [showSaved, setShowSaved] = useState(false);

  const router = useRouter();
  const [state, action, pending] = useActionState<FormState, FormData>(logLeadCall.bind(null, leadId), {});
  const lastSavedAtRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (state.ok && state.savedAt && state.savedAt !== lastSavedAtRef.current) {
      lastSavedAtRef.current = state.savedAt;
      setNote("");
      setShowSaved(true);
      router.refresh();
      const t = setTimeout(() => {
        setShowSaved(false);
        onSaved?.();
      }, 1500);
      return () => clearTimeout(t);
    }
  }, [state, onSaved, router]);

  const isBn = lang === "bn";

  const setPreset = (daysFromNow: number, hour: number) => {
    setFollowUp(computePresetDatetime(daysFromNow, hour));
  };

  return (
    <form
      action={action}
      className="space-y-4"
    >
      {/* Phone dial banner */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-line-soft bg-canvas/70 px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="text-xs text-muted">{isBn ? "কাস্টমার / লিড:" : "Lead Contact:"}</p>
          <p className="truncate text-sm font-semibold text-ink">
            {contactName} {phone ? `· ${phone}` : ""}
          </p>
        </div>
        {phone ? (
          <a
            href={`tel:${phone}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-jade px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-jade-deep transition"
          >
            <PhoneCall size={13} />
            <span>{isBn ? "এখনই কল করুন" : `Call ${phone}`}</span>
          </a>
        ) : (
          <span className="text-xs text-muted">{isBn ? "ফোন নাম্বার যুক্ত নেই" : "No phone number"}</span>
        )}
      </div>

      {/* Dropdown 1: Need / Requirement & Dropdown 2: Interest / Call Status */}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={isBn ? "কাস্টমারের কী প্রয়োজন? (Need)" : "Customer Need / Requirement"}>
          <Select name="need" value={need} onChange={(e) => setNeed(e.target.value)}>
            <option value="">{isBn ? "-- প্রয়োজন নির্বাচন করুন --" : "-- Select requirement --"}</option>
            {needs.map((n) => (
              <option key={n.id} value={n.id}>
                {isBn ? n.labelBn : n.labelEn}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={isBn ? "আগ্রহ / কলের ফলাফল (Interest Status)" : "Interest / Call Outcome"}>
          <Select name="callStatus" value={callStatus} onChange={(e) => setCallStatus(e.target.value)} required>
            {callStatuses.map((s) => (
              <option key={s.id} value={s.id}>
                {isBn ? s.labelBn : s.labelEn}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      {need === "OTHER" && (
        <Field label={isBn ? "কাস্টম প্রয়োজন লিখুন" : "Specify custom requirement"}>
          <Input
            name="customNeed"
            value={customNeed}
            onChange={(e) => setCustomNeed(e.target.value)}
            placeholder={isBn ? "যেমন: স্পোকেন ইংলিশ ব্যাচ বা স্পেশাল প্রোডাক্ট…" : "e.g. Spoken English batch or specific item…"}
          />
        </Field>
      )}

      {/* Multiple Notes: What the customer told us */}
      <Field
        label={isBn ? "কথা বলার পর নোট লিখুন (একাধিক নোট সংরক্ষণ হবে)" : "Call Note / Customer Feedback (adds to timeline)"}
        hint={
          isBn
            ? "প্রতিবার কল বা কথা বলার পর নতুন নোট সেভ করলে আগের নোটগুলোর সাথে যুক্ত হয়ে থাকবে।"
            : "Each submission saves a new timestamped note while preserving all previous notes."
        }
      >
        <Textarea
          name="note"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            isBn
              ? "কাস্টমার কী বলেছেন, বাজেট বা ভর্তি সম্পর্কে কী জানালেন তা বিস্তারিত লিখুন…"
              : "Write what the customer said, questions asked, pricing discussed, or next steps…"
          }
        />
      </Field>

      {/* Follow-up Date & Time + Quick Presets */}
      <div className="space-y-2 rounded-[10px] border border-line-soft bg-sunk/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
            <CalendarClock size={14} className="text-amber" />
            {isBn ? "পরবর্তী ফলো-আপ তারিখ (ড্যাশবোর্ড ও ক্যালেন্ডারে দেখাবে)" : "Next Follow-up Date (shows on Dashboard & Calendar)"}
          </span>
          {followUp && (
            <button
              type="button"
              onClick={() => setFollowUp("")}
              className="text-xs text-muted hover:text-coral underline"
            >
              {isBn ? "তারিখ মুছুন" : "Clear"}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setPreset(0, 18)}
            className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-jade hover:text-jade transition"
          >
            {isBn ? "আজ সন্ধ্যা ৬টা" : "Today 6 PM"}
          </button>
          <button
            type="button"
            onClick={() => setPreset(1, defaultFollowUpHour)}
            className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-jade hover:text-jade transition"
          >
            {isBn ? `কাল ${defaultFollowUpHour > 12 ? `${defaultFollowUpHour - 12}PM` : `${defaultFollowUpHour}AM`}` : `Tomorrow ${defaultFollowUpHour > 12 ? `${defaultFollowUpHour - 12} PM` : `${defaultFollowUpHour} AM`}`}
          </button>
          <button
            type="button"
            onClick={() => setPreset(2, defaultFollowUpHour)}
            className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-jade hover:text-jade transition"
          >
            {isBn ? "২ দিন পর" : "In 2 Days"}
          </button>
          <button
            type="button"
            onClick={() => setPreset(7, defaultFollowUpHour)}
            className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-jade hover:text-jade transition"
          >
            {isBn ? "১ সপ্তাহ পর" : "In 1 Week"}
          </button>
        </div>

        <Input
          name="nextFollowUpAt"
          type="datetime-local"
          value={followUp}
          onChange={(e) => setFollowUp(e.target.value)}
          className="h-9 bg-surface"
        />
      </div>

      {/* Escalate / Assign to Employee (Admin / Manager) OR Self-assign (Agent) */}
      {canAssign ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium text-ink-2">
              {isBn ? "ফলো-আপের জন্য ইউজার অ্যাসাইন করুন" : "Assign User for Follow-up"}
            </span>
            {currentUserId && escalateToId !== currentUserId && (
              <button
                type="button"
                onClick={() => setEscalateToId(currentUserId)}
                className="inline-flex items-center gap-1 rounded-full bg-amber-wash px-2.5 py-0.5 text-[11px] font-semibold text-[#8a5e00] hover:bg-amber/20 transition"
              >
                <UserPlus size={11} />
                <span>{isBn ? "এসাইন টু মি" : "Assign to me"}</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <UserCheck size={16} className="shrink-0 text-muted" />
            <Select name="escalateToId" value={escalateToId} onChange={(e) => setEscalateToId(e.target.value)}>
              <option value="">{isBn ? "আনঅ্যাসাইনড" : "Unassigned"}</option>
              {team.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      ) : (
        allowSelfEscalation &&
        !initialOwnerId && (
          <label className="flex items-center gap-2 rounded-[10px] border border-amber/30 bg-amber-wash/50 px-3 py-2 text-xs font-medium text-[#8a5e00] cursor-pointer select-none">
            <input type="checkbox" name="assignToMe" value="1" defaultChecked className="rounded text-jade focus:ring-jade/20" />
            <span>
              {isBn
                ? "এসাইন টু মি — এই লিডটি আমার নিজের নামে ফলো-আপের জন্য নিন"
                : "Assign to me — claim this unassigned lead for my follow-up"}
            </span>
          </label>
        )
      )}

      {/* Submit + Feedback */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Button type="submit" variant="primary" disabled={pending}>
          <Phone size={14} />
          <span>{pending ? (isBn ? "সংরক্ষণ হচ্ছে…" : "Saving…") : isBn ? "কল ও নোট সেভ করুন" : "Save Call & Note"}</span>
        </Button>

        {showSaved && (
          <span className="inline-flex items-center gap-1 text-sm font-medium text-jade">
            <Check size={15} /> {isBn ? "সংরক্ষিত হয়েছে!" : "Call & note saved!"}
          </span>
        )}
        {state.error && <span role="alert" className="text-sm text-coral">{state.error}</span>}
      </div>
    </form>
  );
}

export function QuickCallButton({
  leadId,
  contactName,
  phone,
  initialNeed,
  initialCallStatus,
  initialFollowUp,
  initialOwnerId,
  team,
  canAssign,
  currentUserId,
  allowSelfEscalation = true,
  lang = "en",
  needs = DEFAULT_NEEDS,
  callStatuses = DEFAULT_CALL_STATUSES,
  defaultFollowUpHour = 10,
  compact = false,
}: {
  leadId: string;
  contactName: string;
  phone?: string | null;
  initialNeed?: string | null;
  initialCallStatus?: string | null;
  initialFollowUp?: string;
  initialOwnerId?: string | null;
  team: { id: string; name: string }[];
  canAssign: boolean;
  currentUserId?: string;
  allowSelfEscalation?: boolean;
  lang?: Language;
  needs?: LeadNeedOption[];
  callStatuses?: CallStatusOption[];
  defaultFollowUpHour?: number;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const isBn = lang === "bn";

  return (
    <>
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className={cx(
          "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-jade/30 bg-jade/10 font-medium text-jade-deep hover:bg-jade/20 transition",
          compact ? "h-7 px-2 text-xs" : "h-8 px-2.5 text-xs",
        )}
        title={isBn ? "কল লগ ও ফলো-আপ করুন" : "Call & log follow-up"}
      >
        <PhoneCall size={13} />
        <span>{isBn ? "কল / লগ" : "Call / Log"}</span>
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? `📞 কল ও ফলো-আপ — ${contactName}` : `📞 Call & Follow-up — ${contactName}`}
      >
        <CallLoggerForm
          leadId={leadId}
          contactName={contactName}
          phone={phone}
          initialNeed={initialNeed}
          initialCallStatus={initialCallStatus}
          initialFollowUp={initialFollowUp}
          initialOwnerId={initialOwnerId}
          team={team}
          canAssign={canAssign}
          currentUserId={currentUserId}
          allowSelfEscalation={allowSelfEscalation}
          lang={lang}
          needs={needs}
          callStatuses={callStatuses}
          defaultFollowUpHour={defaultFollowUpHour}
          onSaved={() => setOpen(false)}
        />
      </Dialog>
    </>
  );
}
