"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { buttonClass, Select } from "@/components/ui";
import type { Language } from "@/lib/i18n";

export function ExportFollowUpsButton({
  ownerId = "ALL",
  lang = "en",
  compact = false,
  label,
}: {
  ownerId?: string;
  lang?: Language;
  compact?: boolean;
  label?: string;
}) {
  const isBn = lang === "bn";
  const [scope, setScope] = useState<"today" | "7d" | "30d" | "all">("today");

  const href = `/api/reports/followups?scope=${scope}&ownerId=${encodeURIComponent(ownerId)}`;
  const buttonText = label ?? (isBn ? "Excel এক্সপোর্ট" : "Export Excel");

  return (
    <div className="inline-flex items-center gap-1.5">
      <Select
        value={scope}
        onChange={(e) => setScope(e.target.value as typeof scope)}
        aria-label="Export range"
        className={compact ? "h-8 w-auto min-w-[115px] text-xs" : "h-9 w-auto min-w-[130px] text-xs"}
      >
        <option value="today">{isBn ? "আজকের ফলো-আপ" : "Today's follow-ups"}</option>
        <option value="7d">{isBn ? "গত ৭ দিন" : "Last 7 days"}</option>
        <option value="30d">{isBn ? "গত ৩০ দিন" : "Last 30 days"}</option>
        <option value="all">{isBn ? "সব ফলো-আপ" : "All follow-ups"}</option>
      </Select>
      <a
        href={href}
        download
        className={buttonClass("secondary", compact ? "sm" : "md")}
        title={isBn ? "নোটসহ এক্সেল শিটে ডাউনলোড করুন" : "Download Excel report (.xlsx) with all notes"}
      >
        <FileDown size={15} className="text-jade" />
        <span>{buttonText}</span>
      </a>
    </div>
  );
}
