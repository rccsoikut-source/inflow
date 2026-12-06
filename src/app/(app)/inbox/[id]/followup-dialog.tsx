"use client";

import { useState, useTransition } from "react";
import { CalendarClock, Check, Clock, Loader2 } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { Button, Input, Textarea, cx } from "@/components/ui";
import type { Language } from "@/lib/i18n";
import { scheduleFollowUp } from "../actions";

export function FollowUpDialog({
  conversationId,
  leadId,
  currentFollowUp,
  lang = "en",
}: {
  conversationId: string;
  leadId?: string;
  currentFollowUp?: Date | null;
  lang?: Language;
}) {
  const [open, setOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const [success, setSuccess] = useState(false);

  const isBn = lang === "bn";

  const getPresetDate = (hoursFromNow: number) => {
    const d = new Date(Date.now() + hoursFromNow * 3600 * 1000);
    return d.toISOString().slice(0, 16);
  };

  const presets = [
    { label: isBn ? "আজ সন্ধ্যা ৬টা" : "Today 6 PM", val: () => {
      const d = new Date();
      d.setHours(18, 0, 0, 0);
      if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
      return d.toISOString().slice(0, 16);
    }},
    { label: isBn ? "কাল সকাল ১০টা" : "Tomorrow 10 AM", val: () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(10, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    }},
    { label: isBn ? "কাল বিকাল ৪টা" : "Tomorrow 4 PM", val: () => {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(16, 0, 0, 0);
      return d.toISOString().slice(0, 16);
    }},
    { label: isBn ? "৩ দিন পর" : "In 3 Days", val: () => getPresetDate(72) },
    { label: isBn ? "১ সপ্তাহ পর" : "In 1 Week", val: () => getPresetDate(168) },
  ];

  const handlePreset = (presetFn: () => string) => {
    setSelectedDate(presetFn());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDate) return;

    start(async () => {
      await scheduleFollowUp({
        conversationId,
        leadId,
        targetDate: new Date(selectedDate).toISOString(),
        note: note.trim() || undefined,
      });
      setSuccess(true);
      setTimeout(() => {
        setOpen(false);
        setSuccess(false);
      }, 1200);
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setSelectedDate(getPresetDate(24));
        }}
        className="w-full flex items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-2 hover:bg-canvas transition"
      >
        <CalendarClock size={14} className="text-amber" />
        <span>{isBn ? "ভর্তি ফলো-আপ শিডিউল" : "Schedule Follow-up"}</span>
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? "⏰ ভর্তি ফলো-আপ রিমাইন্ডার" : "⏰ Schedule Admission Follow-up"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold text-muted mb-1.5">
              {isBn ? "কুইক টাইম প্রিসেট:" : "Quick Time Presets:"}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => handlePreset(p.val)}
                  className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-2 hover:bg-canvas transition"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-2 mb-1">
              {isBn ? "ফলো-আপের তারিখ ও সময় নির্বাচন করুন:" : "Target Date & Time:"}
            </label>
            <Input
              type="datetime-local"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              required
              className="h-8 text-xs font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-2 mb-1">
              {isBn ? "ফলো-আপ নোট / রিমাইন্ডার কারণ:" : "Follow-up Note / Reason:"}
            </label>
            <Textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                isBn
                  ? "যেমন: ডেমো ক্লাসের ফিডব্যাক নেওয়া, বাবার সাথে কথা বলে ফি কনফার্ম করবেন…"
                  : "e.g. Call regarding demo class feedback, confirm course enrollment…"
              }
              className="text-xs"
            />
          </div>

          {currentFollowUp && (
            <p className="text-[11px] text-muted flex items-center gap-1">
              <Clock size={12} />
              <span>
                {isBn ? "আগের ফলো-আপ ছিল: " : "Current follow-up was: "}
                {new Date(currentFollowUp).toLocaleString()}
              </span>
            </p>
          )}

          {success && (
            <div className="p-2 rounded bg-jade/10 text-jade-deep text-xs font-semibold flex items-center gap-1.5 border border-jade/30">
              <Check size={14} />
              <span>{isBn ? "ফলো-আপ রিমাইন্ডার সফলভাবে সেট হয়েছে!" : "Follow-up scheduled successfully!"}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-line-soft">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="h-8 rounded-[var(--radius-control)] border border-line px-3 text-xs font-medium text-ink-2 hover:bg-canvas"
            >
              {isBn ? "বাতিল" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={pending || !selectedDate}
              className="h-8 inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-jade px-4 text-xs font-semibold text-white shadow hover:bg-jade-deep disabled:opacity-50 transition"
            >
              {pending ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>{isBn ? "সেভ হচ্ছে…" : "Saving…"}</span>
                </>
              ) : (
                <span>{isBn ? "রিমাইন্ডার সেট করুন" : "Set Follow-up"}</span>
              )}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
