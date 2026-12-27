"use client";

import { Check, Loader2, Plus } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/dialog";
import { Button, Field, Input, Select, Textarea, cx } from "@/components/ui";
import type { Language } from "@/lib/i18n";
import { isValidBdPhone, normalizePhone } from "@/lib/phone";
import {
  DEFAULT_LEAD_SOURCES,
  DEFAULT_NEEDS,
  type LeadNeedOption,
  type LeadSourceOption,
} from "@/lib/workspace-types";
import { createManualLead, type FormState } from "./actions";

export { ClaimLeadButton } from "./assign-controls";

export function NewLeadButton({
  stages,
  team,
  canAssign,
  lang = "en",
  needs = DEFAULT_NEEDS,
  leadSources = DEFAULT_LEAD_SOURCES,
  require11DigitPhone = true,
  allowSelfEscalation = true,
}: {
  stages: { id: string; name: string }[];
  team: { id: string; name: string }[];
  canAssign: boolean;
  lang?: Language;
  needs?: LeadNeedOption[];
  leadSources?: LeadSourceOption[];
  require11DigitPhone?: boolean;
  allowSelfEscalation?: boolean;
}) {
  const isBn = lang === "bn";
  const enabledSources = leadSources.filter((s) => s.enabled);
  const activeSources = enabledSources.length ? enabledSources : DEFAULT_LEAD_SOURCES;
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<string>(activeSources[0]?.id ?? "FACEBOOK");
  const [phoneInput, setPhoneInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [noteInput, setNoteInput] = useState("");
  const [stayOpen, setStayOpen] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const [state, action, pending] = useActionState<FormState, FormData>(createManualLead, {});
  const lastSavedAt = useRef<number | undefined>(undefined);
  const phoneRef = useRef<HTMLInputElement>(null);

  const rawDigits = phoneInput.replace(/\D/g, "");
  const normalizedPhone = normalizePhone(phoneInput);
  const localDigitCount = normalizedPhone && /^8801\d{9}$/.test(normalizedPhone) ? 11 : rawDigits.length;
  const isValid11Digits = require11DigitPhone
    ? isValidBdPhone(phoneInput)
    : Boolean(normalizedPhone && normalizedPhone.length >= 6);

  useEffect(() => {
    if (state.ok && state.savedAt && state.savedAt !== lastSavedAt.current) {
      lastSavedAt.current = state.savedAt;
      setPhoneInput("");
      setNameInput("");
      setNoteInput("");
      setClientError(null);
      if (state.stayOpen) {
        setSavedNotice(true);
        phoneRef.current?.focus();
        const t = setTimeout(() => setSavedNotice(false), 2500);
        return () => clearTimeout(t);
      } else {
        setOpen(false);
      }
    }
  }, [state]);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!isValid11Digits) {
      e.preventDefault();
      setClientError(
        require11DigitPhone
          ? isBn
            ? `সঠিক ১১ ডিজিটের মোবাইল নাম্বার দিন (যেমন 017... বা +88017...)।`
            : `Enter a valid 11-digit BD phone number (e.g. 017... or +88017...).`
          : isBn
          ? "সঠিক ফোন নাম্বার দিন।"
          : "Enter a valid phone number.",
      );
      phoneRef.current?.focus();
      return;
    }
    setClientError(null);
  };

  return (
    <>
      <Button
        variant="primary"
        onClick={() => {
          setClientError(null);
          setSavedNotice(false);
          setOpen(true);
        }}
      >
        <Plus size={16} /> {isBn ? "লিড কালেক্ট করুন" : "Collect lead"}
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? "📥 নতুন লিড কালেক্ট ও সেভ করুন" : "📥 Collect & Save Lead"}
      >
        <form action={action} onSubmit={handleSubmit} className="space-y-4">
          <input type="hidden" name="source" value={source} />
          <input type="hidden" name="stayOpen" value={stayOpen ? "1" : "0"} />

          {/* Platform selector pills */}
          <div>
            <span className="block text-[13px] font-medium text-ink-2 mb-1.5">
              {isBn ? "কোন প্ল্যাটফর্ম থেকে লিড এসেছে?" : "Platform / Source"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {activeSources.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSource(p.id)}
                  className={cx(
                    "rounded-full border px-3 py-1 text-xs font-medium transition",
                    source === p.id
                      ? "border-ink bg-ink text-white"
                      : "border-line bg-surface text-ink-2 hover:border-faint",
                  )}
                >
                  {isBn ? p.labelBn : p.labelEn}
                </button>
              ))}
            </div>
          </div>

          {/* Phone (Strictly 11 digits) & Name (Optional) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[13px] font-medium text-ink-2">
                  {require11DigitPhone
                    ? isBn ? "ফোন নাম্বার (১১ ডিজিট) *" : "Phone Number (11 digits) *"
                    : isBn ? "ফোন নাম্বার *" : "Phone Number *"}
                </span>
                {require11DigitPhone && (
                  <span
                    className={cx(
                      "tabular text-[11px] font-semibold",
                      isValid11Digits ? "text-jade" : rawDigits.length > 0 ? "text-coral" : "text-muted",
                    )}
                  >
                    {isValid11Digits ? "✓ 11/11" : `${localDigitCount}/11`}
                  </span>
                )}
              </div>
              <Input
                ref={phoneRef}
                name="phone"
                type="tel"
                inputMode="tel"
                value={phoneInput}
                onChange={(e) => {
                  const raw = e.target.value.replace(/[^\d+\s-]/g, "");
                  setPhoneInput(raw);
                  if (clientError) setClientError(null);
                }}
                placeholder="01712345678"
                required
                autoFocus
                className={cx(
                  !isValid11Digits && rawDigits.length > 0 && "border-coral focus:border-coral focus:ring-coral/15",
                )}
              />
              {require11DigitPhone && (
                <span className="mt-1 block text-[11px] text-muted">
                  {isBn ? "১১ ডিজিট পূর্ণ না হলে সেভ হবে না।" : "Strictly 11 digits required."}
                </span>
              )}
            </div>

            <Field label={isBn ? "নাম (ঐচ্ছিক)" : "Name (Optional)"}>
              <Input
                name="name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={isBn ? "নাম না থাকলে খালি রাখুন" : "Leave blank if unknown"}
              />
            </Field>
          </div>

          {/* Need & Title */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label={isBn ? "কী প্রয়োজন (ঐচ্ছিক)" : "Requirement / Need (Optional)"}>
              <Select name="need" defaultValue="">
                <option value="">{isBn ? "-- প্রয়োজন নির্বাচন --" : "-- Select requirement --"}</option>
                {needs.map((n) => (
                  <option key={n.id} value={n.id}>
                    {isBn ? n.labelBn : n.labelEn}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label={isBn ? "বিষয় / কোর্স (ঐচ্ছিক)" : "Topic / Deal Title (Optional)"}>
              <Input
                name="title"
                placeholder={isBn ? "যেমন: ক্লাস ৭ ক্যাডেট ব্যাচ" : "e.g. Class 7 Cadet Batch"}
              />
            </Field>
          </div>

          {/* Stage, Value, Assign */}
          <div className="grid grid-cols-2 gap-3">
            <Field label={isBn ? "পাইপলাইন স্টেজ" : "Stage"}>
              <Select name="stageId" defaultValue={stages[0]?.id}>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>

            {canAssign ? (
              <Field label={isBn ? "এস্কেলেট / অ্যাসাইন" : "Assign / Pool"}>
                <Select name="ownerId" defaultValue="">
                  <option value="">{isBn ? "কালেক্টেড পুল (সবার জন্য)" : "Save to Pool (Unassigned)"}</option>
                  {team.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : allowSelfEscalation ? (
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs font-medium text-ink-2 cursor-pointer select-none">
                  <input type="checkbox" name="assignToMe" className="rounded text-jade focus:ring-jade/20" />
                  <span>{isBn ? "সরাসরি আমার কাছে নিন" : "Escalate to me now"}</span>
                </label>
              </div>
            ) : (
              <div className="flex items-end pb-2 text-xs text-muted">
                {isBn ? "কালেক্টেড পুলে সেভ হবে।" : "Saves to Collected Pool."}
              </div>
            )}
          </div>

          <Field label={isBn ? "প্রাথমিক নোট (ঐচ্ছিক)" : "Initial Note (Optional)"}>
            <Textarea
              name="note"
              rows={2}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder={isBn ? "ফেসবুক/হোয়াটসঅ্যাপে কাস্টমার কী লিখেছেন…" : "Any details from Facebook/WhatsApp message…"}
            />
          </Field>

          {(clientError || state.error) && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-coral/30 bg-coral-wash px-3 py-2 text-xs font-medium text-[#b23a17]">
              <span>{clientError || state.error}</span>
              {!clientError && state.duplicateLeadId && (
                <Link
                  href={`/leads/${state.duplicateLeadId}`}
                  prefetch={false}
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 rounded-md bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-ink shadow-2xs ring-1 ring-coral/30 hover:bg-white transition"
                >
                  <span>{isBn ? "আগের লিড দেখুন →" : "Open Existing Lead →"}</span>
                </Link>
              )}
            </div>
          )}

          {savedNotice && (
            <p aria-live="polite" className="flex items-center gap-1.5 rounded-lg bg-jade-wash px-3 py-2 text-xs font-semibold text-jade-deep">
              <Check size={14} />
              <span>{isBn ? "লিড সেভ হয়েছে! পরের নাম্বার দিন।" : "Lead saved to pool! Enter the next one."}</span>
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-line-soft">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {isBn ? "বন্ধ করুন" : "Close"}
            </Button>
            <Button
              type="submit"
              variant="secondary"
              disabled={pending}
              onClick={() => setStayOpen(true)}
            >
              {pending && stayOpen ? <Loader2 size={14} className="animate-spin" /> : null}
              <span>{isBn ? "সেভ ও আরেকটি কালেক্ট" : "Save & Collect Next"}</span>
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={pending}
              onClick={() => setStayOpen(false)}
            >
              {pending && !stayOpen ? <Loader2 size={14} className="animate-spin" /> : null}
              <span>{isBn ? "লিড সেভ করুন" : "Save Lead"}</span>
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
