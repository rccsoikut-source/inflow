"use client";

import { useState } from "react";
import { BookOpen, Check, Copy, Sparkles } from "lucide-react";
import { Dialog } from "@/components/dialog";
import { DEFAULT_COURSES, type CourseOrProduct } from "@/lib/courses";
import type { Language } from "@/lib/i18n";

export function CourseCatalogDialog({
  onSelectCourse,
  lang = "en",
}: {
  onSelectCourse: (formattedText: string) => void;
  lang?: Language;
}) {
  const [open, setOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isBn = lang === "bn";

  const handleInsert = (c: CourseOrProduct) => {
    const isProduct = c.category === "PRODUCT";
    const lines = [
      isProduct ? `📦 ${c.title}` : `📚 ${c.title}`,
      `────────────────────────────`,
      `🎯 ${isProduct ? "ধরন" : "টার্গেট শ্রেণি"}: ${c.targetClass}`,
      `💰 ${isProduct ? "মূল্য" : "কোর্স ফি"}: ৳${c.fee.toLocaleString()} (${c.duration})`,
      `✨ বিশেষ সুবিধাসমূহ:`,
      ...c.features.map((f) => `• ${f}`),
      `────────────────────────────`,
      isProduct
        ? `হোম ডেলিভারিতে অর্ডার করতে আপনার নাম, ঠিকানা ও মোবাইল নাম্বার দিন।`
        : `ভর্তি হতে বা ডেমো ক্লাসের রেজিস্ট্রেশনের জন্য মেসেজে রিপ্লাই দিন।`,
    ];

    const formatted = lines.join("\n");
    onSelectCourse(formatted);
    setCopiedId(c.id);
    setTimeout(() => {
      setOpen(false);
      setCopiedId(null);
    }, 600);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium text-muted hover:bg-ink/5 hover:text-ink transition"
        title="Browse courses, fees & syllabus"
      >
        <BookOpen size={14} className="text-jade" />
        <span>{isBn ? "কোর্স ক্যাটালগ" : "Courses"}</span>
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? "📚 কোর্স ও প্যাকেজ ক্যাটালগ" : "📚 Courses & Program Catalog"}
      >
        <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
          <p className="text-xs text-muted">
            {isBn
              ? "যেকোনো কোর্সের উপর 'চ্যাটে পাঠান' ক্লিক করলেই সম্পূর্ণ সিলেবাস, ক্লাসের সময় ও ফি স্বয়ংক্রিয়ভাবে মেসেজ বক্সে বসে যাবে।"
              : "Click 'Insert into Chat' to populate the message box with course outline, fees, and admission details."}
          </p>

          <div className="grid grid-cols-1 gap-2.5">
            {DEFAULT_COURSES.map((c) => (
              <div
                key={c.id}
                className="rounded-[10px] border border-line-soft bg-surface p-3.5 hover:border-line transition space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold text-ink">{c.title}</h4>
                    <p className="text-[11px] text-muted">
                      {c.targetClass} · {c.duration}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold text-xs text-jade bg-jade/10 px-2 py-0.5 rounded">
                    ৳{c.fee.toLocaleString()}
                  </span>
                </div>

                <ul className="text-[11px] text-muted space-y-0.5 pl-3 list-disc">
                  {c.features.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleInsert(c)}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-control)] bg-canvas border border-line px-2.5 py-1 text-xs font-medium text-ink-2 hover:bg-surface hover:border-jade hover:text-jade transition"
                  >
                    {copiedId === c.id ? (
                      <>
                        <Check size={12} className="text-jade" />
                        <span className="text-jade font-semibold">{isBn ? "যুক্ত হয়েছে!" : "Inserted!"}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={12} className="text-amber" />
                        <span>{isBn ? "চ্যাটে পাঠান" : "Insert into Chat"}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Dialog>
    </>
  );
}
