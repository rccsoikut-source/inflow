"use client";

import { CalendarClock, Check, Loader2, Pencil, UserCheck, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Dialog } from "@/components/dialog";
import { Avatar, Button, Field, Input, Select, Textarea, cx } from "@/components/ui";
import type { Language } from "@/lib/i18n";
import { claimLead, escalateLead } from "./actions";

export function toLocalDatetimeInputValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function computePresetDatetime(daysFromNow: number, hour: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, 0, 0, 0);
  if (daysFromNow === 0 && d.getTime() < Date.now()) {
    d.setDate(d.getDate() + 1);
  }
  return toLocalDatetimeInputValue(d);
}

/** One-click self-assignment button ("Assign to me"). */
export function ClaimLeadButton({
  leadId,
  lang = "en",
  compact = false,
  className,
}: {
  leadId: string;
  lang?: Language;
  compact?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const isBn = lang === "bn";
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={pending}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setError(null);
          start(async () => {
            const res = await claimLead(leadId);
            if (res?.error) setError(res.error);
            else router.refresh();
          });
        }}
        className={cx(
          "inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-amber/40 bg-amber-wash font-semibold text-[#8a5e00] hover:bg-amber/20 disabled:opacity-50 transition",
          compact ? "h-7 px-2 text-xs" : "h-8 px-3 text-xs",
          className,
        )}
        title={isBn ? "নিজের ফলো-আপের জন্য এই লিডটি অ্যাসাইন করুন (Assign to me)" : "Assign this lead to yourself for follow-up"}
      >
        {pending ? <Loader2 size={12} className="animate-spin" /> : <UserPlus size={13} />}
        <span>{isBn ? "এসাইন টু মি" : "Assign to me"}</span>
      </button>
      {error && <span className="text-[11px] text-coral">{error}</span>}
    </span>
  );
}

/** Admin / Manager dialog trigger to assign any team member + follow-up schedule for a lead. */
export function AssignFollowUpButton({
  leadId,
  contactName,
  currentOwnerId,
  currentOwnerName,
  initialFollowUp = "",
  team,
  currentUserId,
  lang = "en",
  defaultFollowUpHour = 10,
  mode = "button",
  compact = false,
}: {
  leadId: string;
  contactName: string;
  currentOwnerId: string | null;
  currentOwnerName: string | null;
  initialFollowUp?: string;
  team: { id: string; name: string }[];
  currentUserId?: string;
  lang?: Language;
  defaultFollowUpHour?: number;
  /** "owner" renders an interactive owner chip / "Assign" pill for table & card cells; "button" renders an action button. */
  mode?: "owner" | "button";
  compact?: boolean;
}) {
  const router = useRouter();
  const isBn = lang === "bn";
  const [open, setOpen] = useState(false);
  const [ownerId, setOwnerId] = useState(currentOwnerId ?? "");
  const [followUp, setFollowUp] = useState(initialFollowUp);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const openModal = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setOwnerId(currentOwnerId ?? "");
    setFollowUp(initialFollowUp);
    setNote("");
    setError(null);
    setOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await escalateLead(leadId, ownerId || null, note, followUp);
      if (res?.error) {
        setError(res.error);
      } else {
        setOpen(false);
        router.refresh();
      }
    });
  };

  return (
    <>
      {mode === "owner" ? (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={openModal}
          className={cx(
            "group inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs transition",
            currentOwnerName
              ? "border-line-soft bg-surface text-ink-2 hover:border-jade/50 hover:bg-jade-wash/40"
              : "border-dashed border-ink/25 bg-canvas text-muted hover:border-jade hover:text-jade",
          )}
          title={isBn ? "ফলো-আপের জন্য ইউজার অ্যাসাইন / পরিবর্তন করুন" : "Assign or change user for follow-up"}
        >
          {currentOwnerName ? (
            <>
              <Avatar name={currentOwnerName} size={20} />
              <span className="font-medium truncate max-w-[96px]">{currentOwnerName.split(" ")[0]}</span>
              <Pencil size={11} className="text-muted opacity-70 group-hover:text-jade" />
            </>
          ) : (
            <>
              <UserCheck size={12} />
              <span className="font-medium">{isBn ? "অ্যাসাইন" : "Assign"}</span>
            </>
          )}
        </button>
      ) : (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={openModal}
          className={cx(
            "inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-ink/20 bg-surface font-medium text-ink hover:border-ink/40 hover:bg-sunk transition",
            compact ? "h-7 px-2 text-xs" : "h-8 px-3 text-xs",
          )}
          title={isBn ? "ফলো-আপের জন্য টিম মেম্বারকে অ্যাসাইন করুন" : "Assign lead to a user for follow-up"}
        >
          <UserCheck size={13} className="text-jade" />
          <span>{currentOwnerName ? (isBn ? "রি-অ্যাসাইন" : "Reassign") : isBn ? "অ্যাসাইন করুন" : "Assign"}</span>
        </button>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? `👤 ফলো-আপ অ্যাসাইন — ${contactName}` : `👤 Assign Lead for Follow-up — ${contactName}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13px] font-medium text-ink-2">
                {isBn ? "কাকে অ্যাসাইন করবেন? (ইউজার নির্বাচন)" : "Assign to User / Teammate"}
              </span>
              {currentUserId && ownerId !== currentUserId && (
                <button
                  type="button"
                  onClick={() => setOwnerId(currentUserId)}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-wash px-2.5 py-0.5 text-[11px] font-semibold text-[#8a5e00] hover:bg-amber/20 transition"
                >
                  <UserPlus size={11} />
                  <span>{isBn ? "এসাইন টু মি" : "Assign to me"}</span>
                </button>
              )}
            </div>
            <Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
              <option value="">{isBn ? "আনঅ্যাসাইনড (কালেক্টেড পুল)" : "Unassigned (Return to Collected Pool)"}</option>
              {team.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-2 rounded-[10px] border border-line-soft bg-sunk/40 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
                <CalendarClock size={14} className="text-amber" />
                {isBn ? "ফলো-আপ তারিখ ও সময় (ঐচ্ছিক)" : "Follow-up Date & Time (Optional)"}
              </span>
              {followUp && (
                <button
                  type="button"
                  onClick={() => setFollowUp("")}
                  className="text-xs text-muted hover:text-coral underline"
                >
                  {isBn ? "মুছুন" : "Clear"}
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFollowUp(computePresetDatetime(0, 18))}
                className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-jade hover:text-jade transition"
              >
                {isBn ? "আজ সন্ধ্যা ৬টা" : "Today 6 PM"}
              </button>
              <button
                type="button"
                onClick={() => setFollowUp(computePresetDatetime(1, defaultFollowUpHour))}
                className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-jade hover:text-jade transition"
              >
                {isBn
                  ? `কাল ${defaultFollowUpHour > 12 ? `${defaultFollowUpHour - 12}PM` : `${defaultFollowUpHour}AM`}`
                  : `Tomorrow ${defaultFollowUpHour > 12 ? `${defaultFollowUpHour - 12} PM` : `${defaultFollowUpHour} AM`}`}
              </button>
              <button
                type="button"
                onClick={() => setFollowUp(computePresetDatetime(2, defaultFollowUpHour))}
                className="rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-ink-2 hover:border-jade hover:text-jade transition"
              >
                {isBn ? "২ দিন পর" : "In 2 Days"}
              </button>
            </div>

            <Input
              type="datetime-local"
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              className="h-9 bg-surface"
            />
          </div>

          <Field label={isBn ? "ফলো-আপ নির্দেশনা / নোট (ঐচ্ছিক)" : "Follow-up Instruction / Note (Optional)"}>
            <Textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isBn
                  ? "যেমন: কাস্টমারকে কোর্স ফি এবং ক্লাস টাইম বুঝিয়ে বলবেন…"
                  : "e.g. Call regarding admission batch schedule and discount…"
              }
            />
          </Field>

          {error && (
            <p role="alert" className="rounded-lg bg-coral-wash px-3 py-2 text-xs font-medium text-[#b23a17]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line-soft">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              <span>{pending ? (isBn ? "অ্যাসাইন হচ্ছে…" : "Assigning…") : isBn ? "অ্যাসাইন সংরক্ষণ করুন" : "Save Assignment"}</span>
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
