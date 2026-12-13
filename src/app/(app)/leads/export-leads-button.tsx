"use client";

import { Calendar, FileSpreadsheet, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Dialog } from "@/components/dialog";
import { Button, Field, Input, Select, cx } from "@/components/ui";
import type { Language } from "@/lib/i18n";

export type CategoryOption = {
  id: string;
  label: string;
};

export function ExportLeadsButton({
  categories,
  todayKey,
  lang = "en",
}: {
  categories: CategoryOption[];
  todayKey: string;
  lang?: Language;
}) {
  const isBn = lang === "bn";
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("ALL");
  const [mode, setMode] = useState<"today" | "specific" | "lifetime">("today");
  const [rangeType, setRangeType] = useState<"single" | "range">("single");
  const [singleDate, setSingleDate] = useState(todayKey);
  const [fromDate, setFromDate] = useState(todayKey);
  const [toDate, setToDate] = useState(todayKey);

  const [matchCount, setMatchCount] = useState<number | null>(null);
  const [loadingCount, setLoadingCount] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const queryParams = useMemo(() => {
    const p = new URLSearchParams();
    p.set("category", category);
    p.set("mode", mode);
    if (mode === "specific") {
      if (rangeType === "single") {
        p.set("from", singleDate || todayKey);
        p.set("to", singleDate || todayKey);
      } else {
        p.set("from", fromDate || todayKey);
        p.set("to", toDate || fromDate || todayKey);
      }
    }
    return p.toString();
  }, [category, mode, rangeType, singleDate, fromDate, toDate, todayKey]);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    setLoadingCount(true);
    setError(null);
    fetch(`/api/leads/export?preview=1&${queryParams}`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error("Failed to load preview count.");
        return (await r.json()) as { count: number };
      })
      .then((d) => setMatchCount(d.count))
      .catch((err) => {
        if ((err as Error).name !== "AbortError") {
          setError((err as Error).message);
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoadingCount(false);
      });

    return () => ctrl.abort();
  }, [open, queryParams]);

  const handleDownload = async () => {
    setDownloading(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/export?${queryParams}`);
      if (!res.ok) throw new Error(isBn ? "Excel ফাইল তৈরি করা যায়নি।" : "Could not generate Excel file.");
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") ?? "";
      const match = /filename="([^"]+)"/.exec(cd);
      const filename = match?.[1] ?? `inflow-leads-${todayKey}.xlsx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <FileSpreadsheet size={15} className="text-jade" />
        <span>{isBn ? "Excel এক্সপোর্ট" : "Export Excel"}</span>
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? "📊 লিডস Excel (.xlsx) এক্সপোর্ট" : "📊 Export Leads to Excel (.xlsx)"}
      >
        <div className="space-y-5">
          {/* Category Filter */}
          <Field label={isBn ? "ক্যাটাগরি ফিল্টার (Category)" : "Category Filter"}>
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="ALL">{isBn ? "সব ক্যাটাগরি (All Categories)" : "All Categories"}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
              <option value="UNCATEGORIZED">{isBn ? "ক্যাটাগরি ছাড়া (Uncategorized)" : "Uncategorized"}</option>
            </Select>
          </Field>

          {/* Date / Calendar Filter */}
          <div className="space-y-3">
            <span className="flex items-center gap-1.5 text-[13px] font-medium text-ink-2">
              <Calendar size={14} className="text-jade" />
              {isBn ? "তারিখ / ক্যালেন্ডার ফিল্টার" : "Date / Calendar Filter"}
            </span>

            <div className="grid grid-cols-3 gap-1.5 rounded-[10px] border border-line bg-sunk p-1">
              {(
                [
                  { id: "today", label: isBn ? "আজকের (Today)" : "Today" },
                  { id: "specific", label: isBn ? "নির্দিষ্ট তারিখ" : "Specific Date" },
                  { id: "lifetime", label: isBn ? "সব (Lifetime)" : "Lifetime" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={cx(
                    "rounded-[7px] px-2.5 py-1.5 text-xs font-medium transition",
                    mode === item.id ? "bg-ink text-white shadow-xs" : "text-ink-2 hover:bg-surface",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {mode === "specific" && (
              <div className="space-y-3 rounded-[10px] border border-line-soft bg-canvas/50 p-3">
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setRangeType("single")}
                    className={cx(
                      "rounded-full border px-3 py-1 font-medium transition",
                      rangeType === "single"
                        ? "border-jade bg-jade-wash text-jade-deep"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {isBn ? "একটি নির্দিষ্ট দিন" : "Single Date"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRangeType("range")}
                    className={cx(
                      "rounded-full border px-3 py-1 font-medium transition",
                      rangeType === "range"
                        ? "border-jade bg-jade-wash text-jade-deep"
                        : "border-line bg-surface text-muted hover:text-ink",
                    )}
                  >
                    {isBn ? "তারিখের রেঞ্জ (থেকে - পর্যন্ত)" : "Date Range"}
                  </button>
                </div>

                {rangeType === "single" ? (
                  <Field label={isBn ? "তারিখ নির্বাচন করুন" : "Select Date"}>
                    <Input
                      type="date"
                      value={singleDate}
                      onChange={(e) => setSingleDate(e.target.value)}
                      className="bg-surface"
                    />
                  </Field>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={isBn ? "শুরু (From)" : "From Date"}>
                      <Input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="bg-surface"
                      />
                    </Field>
                    <Field label={isBn ? "শেষ (To)" : "To Date"}>
                      <Input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className="bg-surface"
                      />
                    </Field>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Count Preview */}
          <div className="flex items-center justify-between rounded-[10px] border border-jade/25 bg-jade-wash/50 px-3.5 py-2.5">
            <span className="text-xs font-medium text-jade-deep">
              {isBn ? "ম্যাচিং লিড সংখ্যা:" : "Matching leads preview:"}
            </span>
            <span className="tabular inline-flex items-center gap-1.5 text-sm font-bold text-jade-deep">
              {loadingCount ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>{isBn ? "হিসাব হচ্ছে…" : "Checking…"}</span>
                </>
              ) : (
                <span>
                  {matchCount ?? 0} {isBn ? "টি লিড" : matchCount === 1 ? "lead" : "leads"}
                </span>
              )}
            </span>
          </div>

          <p className="text-xs text-muted">
            {isBn
              ? "ডাউনলোড হওয়া .xlsx ফাইলে Name, Phone Number (০ সহ টেক্সট ফরম্যাটে), Category, Handled By এবং সর্বশেষ ২টি নোট থাকবে।"
              : "Exports Name, Phone Number (text with leading zeros), Category, Handled By, and the last 2 notes."}
          </p>

          {error && (
            <p role="alert" className="rounded-lg bg-coral-wash px-3 py-2 text-xs font-medium text-[#b23a17]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-line-soft pt-3">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {isBn ? "বাতিল" : "Cancel"}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={downloading || loadingCount || matchCount === 0}
              onClick={handleDownload}
            >
              {downloading ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />}
              <span>
                {downloading
                  ? isBn
                    ? "ডাউনলোড হচ্ছে…"
                    : "Downloading…"
                  : isBn
                    ? `ডাউনলোড (${matchCount ?? 0})`
                    : `Download .xlsx (${matchCount ?? 0})`}
              </span>
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
