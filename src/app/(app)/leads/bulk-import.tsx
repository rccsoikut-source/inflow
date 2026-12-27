"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { Check, Download, FileSpreadsheet, Loader2, Upload, XCircle } from "lucide-react";
import Link from "next/link";
import * as XLSX from "xlsx";
import { Dialog } from "@/components/dialog";
import { Button, Field, Select, Textarea, cx } from "@/components/ui";
import type { LeadSource } from "@/db/schema";
import type { Language } from "@/lib/i18n";
import { formatBdLocalPhone, isValidBdPhone, normalizePhone } from "@/lib/phone";
import {
  DEFAULT_LEAD_SOURCES,
  DEFAULT_NEEDS,
  type LeadNeedOption,
  type LeadSourceOption,
} from "@/lib/workspace-types";
import { bulkImportLeads } from "./actions";

type ParsedLeadRow = {
  phone: string;
  name: string;
  source: string;
  need: string;
  note: string;
  valid: boolean;
  reason?: string;
};

function pickColumn(row: Record<string, unknown>, candidates: string[]): string {
  for (const [k, v] of Object.entries(row)) {
    const key = k.trim().toLowerCase();
    if (candidates.some((c) => key.includes(c))) {
      return String(v ?? "").trim();
    }
  }
  return "";
}

export function BulkImportButton({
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
  const [mode, setMode] = useState<"file" | "paste">("file");
  const [pasteText, setPasteText] = useState("");
  const [fileRows, setFileRows] = useState<ParsedLeadRow[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);

  const [defaultSource, setDefaultSource] = useState<LeadSource>(
    (activeSources[0]?.id as LeadSource) ?? "FACEBOOK",
  );
  const [defaultStageId, setDefaultStageId] = useState(stages[0]?.id ?? "");
  const [defaultNeed, setDefaultNeed] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [assignToMe, setAssignToMe] = useState(false);

  const [pending, start] = useTransition();
  const [result, setResult] = useState<{
    importedCount: number;
    duplicateCount: number;
    skippedCount: number;
    duplicates: { row: number; phone: string; leadId: string; assignee: string; stage: string }[];
    errors: string[];
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateRow = (raw: {
    phone: string;
    name?: string;
    source?: string;
    need?: string;
    note?: string;
  }): ParsedLeadRow => {
    const normalized = normalizePhone(raw.phone);
    const valid = require11DigitPhone
      ? isValidBdPhone(raw.phone)
      : Boolean(normalized && normalized.length >= 6);
    const digitsCount = raw.phone.replace(/\D/g, "").length;
    return {
      phone: formatBdLocalPhone(raw.phone) || raw.phone.replace(/[\s-]/g, ""),
      name: (raw.name ?? "").trim(),
      source: (raw.source ?? "").trim(),
      need: (raw.need ?? "").trim(),
      note: (raw.note ?? "").trim(),
      valid,
      reason: valid
        ? undefined
        : require11DigitPhone
        ? `${digitsCount} digits (11-digit BD required)`
        : "Invalid phone",
    };
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setResult(null);
    setFileName(file.name);

    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "array" });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) return;
    const sheet = wb.Sheets[firstSheetName]!;
    const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      raw: false,
      defval: "",
    });

    const parsed: ParsedLeadRow[] = jsonRows
      .map((r) => {
        let phone = pickColumn(r, ["phone", "mobile", "number", "tel", "contact", "ফোন", "নাম্বার", "মোবাইল"]);
        // Fallback: if no recognized phone header, take first column that looks like digits
        if (!phone) {
          const firstVal = Object.values(r)[0];
          phone = String(firstVal ?? "").trim();
        }
        const name = pickColumn(r, ["name", "student", "customer", "নাম", "শিক্ষার্থী"]);
        const source = pickColumn(r, ["platform", "source", "channel", "প্ল্যাটফর্ম", "সোর্স"]);
        const need = pickColumn(r, ["need", "course", "requirement", "program", "প্রয়োজন", "কোর্স"]);
        const note = pickColumn(r, ["note", "comment", "remark", "নোট"]);
        return validateRow({ phone, name, source, need, note });
      })
      .filter((r) => r.phone.length > 0 || r.name.length > 0);

    setFileRows(parsed);
    e.target.value = "";
  };

  const pastedRows = useMemo(() => {
    if (!pasteText.trim()) return [];
    return pasteText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const sep = line.includes("\t") ? "\t" : ",";
        const parts = line.split(sep).map((p) => p.trim());
        // If only 1 part -> phone. If 2+ parts -> detect which one is the phone number!
        if (parts.length === 1) {
          return validateRow({ phone: parts[0]! });
        }
        const firstDigits = parts[0]!.replace(/\D/g, "");
        const secondDigits = (parts[1] ?? "").replace(/\D/g, "");
        if (/^\d{6,15}$/.test(firstDigits)) {
          return validateRow({
            phone: parts[0]!,
            name: parts[1],
            need: parts[2],
            note: parts[3],
          });
        } else if (/^\d{6,15}$/.test(secondDigits)) {
          return validateRow({
            name: parts[0],
            phone: parts[1]!,
            need: parts[2],
            note: parts[3],
          });
        }
        return validateRow({
          phone: parts[0]!,
          name: parts[1],
          need: parts[2],
          note: parts[3],
        });
      });
  }, [pasteText, require11DigitPhone]);

  const activeRows = mode === "file" ? fileRows : pastedRows;
  const validRows = activeRows.filter((r) => r.valid);
  const invalidRows = activeRows.filter((r) => !r.valid);

  const downloadSampleExcel = () => {
    const sampleData = [
      {
        Phone: "01712345678",
        Name: "Rahim Ahmed",
        Platform: "Facebook",
        Need: "Cadet College Admission",
        Note: "Asked about Class 7 batch fee",
      },
      {
        Phone: "01855667788",
        Name: "",
        Platform: "WhatsApp",
        Need: "Online Course / Coaching",
        Note: "Name not provided yet",
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    ws["!cols"] = [{ wch: 15 }, { wch: 18 }, { wch: 14 }, { wch: 26 }, { wch: 30 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Bulk Leads Template");
    XLSX.writeFile(wb, "bulk-leads-template.xlsx");
  };

  const handleImport = () => {
    if (!activeRows.length) return;
    setResult(null);
    start(async () => {
      const res = await bulkImportLeads({
        rows: activeRows.map((r) => ({
          phone: r.phone,
          name: r.name,
          source: r.source,
          need: r.need,
          note: r.note,
        })),
        defaultSource,
        defaultStageId: defaultStageId || stages[0]?.id || "",
        defaultNeed,
        ownerId,
        assignToMe,
      });
      setResult({
        importedCount: res.importedCount,
        duplicateCount: res.duplicateCount ?? 0,
        skippedCount: res.skippedCount,
        duplicates: res.duplicates ?? [],
        errors: res.errors,
      });
      if (res.importedCount > 0) {
        setPasteText("");
        setFileRows([]);
        setFileName(null);
      }
    });
  };

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setResult(null);
          setOpen(true);
        }}
      >
        <Upload size={15} />
        <span>{isBn ? "বাল্ক ইমপোর্ট" : "Bulk import"}</span>
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={isBn ? "📥 বাল্ক লিড ইমপোর্ট (Excel / Copy-Paste)" : "📥 Bulk Lead Import"}
      >
        <div className="space-y-4">
          {/* Mode Switcher + Sample Download */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex rounded-[var(--radius-control)] border border-line bg-sunk/50 p-0.5">
              <button
                type="button"
                onClick={() => setMode("file")}
                className={cx(
                  "rounded-[6px] px-3 py-1 text-xs font-medium transition",
                  mode === "file" ? "bg-ink text-white" : "text-muted hover:text-ink",
                )}
              >
                {isBn ? "Excel / CSV ফাইল" : "Upload Excel / CSV"}
              </button>
              <button
                type="button"
                onClick={() => setMode("paste")}
                className={cx(
                  "rounded-[6px] px-3 py-1 text-xs font-medium transition",
                  mode === "paste" ? "bg-ink text-white" : "text-muted hover:text-ink",
                )}
              >
                {isBn ? "কপি-পেস্ট করুন" : "Paste Numbers / Lines"}
              </button>
            </div>

            <button
              type="button"
              onClick={downloadSampleExcel}
              className="inline-flex items-center gap-1 text-xs font-medium text-jade hover:underline"
            >
              <Download size={13} />
              <span>{isBn ? "নমুনা Excel (.xlsx)" : "Sample Excel (.xlsx)"}</span>
            </button>
          </div>

          {mode === "file" ? (
            <div className="rounded-[10px] border border-dashed border-line bg-canvas/60 p-4 text-center">
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              <FileSpreadsheet size={28} className="mx-auto text-jade mb-2" />
              <p className="text-xs font-medium text-ink">
                {fileName
                  ? fileName
                  : isBn
                  ? "আপনার Excel (.xlsx, .xls) বা CSV ফাইল আপলোড করুন"
                  : "Choose an Excel (.xlsx, .xls) or CSV file"}
              </p>
              <p className="mt-1 text-[11px] text-muted">
                {isBn
                  ? "কলাম: Phone (১১ ডিজিট বাধ্যতামূলক), Name (ঐচ্ছিক), Platform, Need, Note"
                  : "Columns: Phone (11 digits required), Name (optional), Platform, Need, Note"}
              </p>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="mt-3"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={13} /> {isBn ? "ফাইল সিলেক্ট করুন" : "Select file"}
              </Button>
            </div>
          ) : (
            <Field
              label={isBn ? "প্রতি লাইনে একটি করে নাম্বার বা তথ্য পেস্ট করুন:" : "Paste one lead per line:"}
              hint={
                isBn
                  ? "উদাহরণ: 01712345678 অথবা 01712345678, রহিম, Cadet College Admission, নোট"
                  : "Example: 01712345678 or 01712345678, Rahim, Cadet College Admission, note"
              }
            >
              <Textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={"01712345678\n01812345678, Nadia Islam, Online Course\n01911223344"}
                className="font-mono text-xs"
              />
            </Field>
          )}

          {/* Default Settings for Imported Rows */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 rounded-[10px] bg-sunk/40 p-3 border border-line-soft">
            <Field label={isBn ? "ডিফল্ট প্ল্যাটফর্ম" : "Default Platform"}>
              <Select
                value={defaultSource}
                onChange={(e) => setDefaultSource(e.target.value as LeadSource)}
                className="h-8 text-xs"
              >
                {activeSources.map((s) => (
                  <option key={s.id} value={s.id}>
                    {isBn ? s.labelBn : s.labelEn}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label={isBn ? "ডিফল্ট প্রয়োজন (ঐচ্ছিক)" : "Default Need (Optional)"}>
              <Select
                value={defaultNeed}
                onChange={(e) => setDefaultNeed(e.target.value)}
                className="h-8 text-xs"
              >
                <option value="">{isBn ? "-- প্রয়োজন নির্বাচন --" : "-- None --"}</option>
                {needs.map((n) => (
                  <option key={n.id} value={n.id}>
                    {isBn ? n.labelBn : n.labelEn}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label={isBn ? "পাইপলাইন স্টেজ" : "Stage"}>
              <Select
                value={defaultStageId}
                onChange={(e) => setDefaultStageId(e.target.value)}
                className="h-8 text-xs"
              >
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>

            {canAssign ? (
              <Field label={isBn ? "এস্কেলেট / অ্যাসাইন" : "Assign / Pool"}>
                <Select
                  value={ownerId}
                  onChange={(e) => setOwnerId(e.target.value)}
                  className="h-8 text-xs"
                >
                  <option value="">{isBn ? "কালেক্টেড পুল (সবার জন্য)" : "Save to Pool (Unassigned)"}</option>
                  {team.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : allowSelfEscalation ? (
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs font-medium text-ink-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={assignToMe}
                    onChange={(e) => setAssignToMe(e.target.checked)}
                    className="rounded text-jade focus:ring-jade/20"
                  />
                  <span>{isBn ? "সরাসরি আমার কাছে নিন" : "Escalate to me now"}</span>
                </label>
              </div>
            ) : null}
          </div>

          {/* Live Validation Preview */}
          {activeRows.length > 0 && (
            <div className="rounded-[10px] border border-line-soft bg-surface overflow-hidden">
              <div className="flex items-center justify-between border-b border-line-soft bg-canvas/50 px-3 py-2 text-xs">
                <span className="font-semibold text-ink-2">
                  {isBn ? "প্রিভিউ:" : "Preview:"} {activeRows.length} {isBn ? "টি সারি" : "rows"}
                </span>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-semibold text-jade">
                    <Check size={12} /> {validRows.length} {isBn ? "সঠিক" : "valid"}
                  </span>
                  {invalidRows.length > 0 && (
                    <span className="inline-flex items-center gap-1 font-semibold text-coral">
                      <XCircle size={12} /> {invalidRows.length} {isBn ? "বাতিল হবে" : "invalid"}
                    </span>
                  )}
                </div>
              </div>
              <div className="max-h-36 overflow-y-auto">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b border-line-soft text-muted bg-sunk/30">
                    <tr>
                      <th className="px-2.5 py-1.5">Phone</th>
                      <th className="px-2.5 py-1.5">Name</th>
                      <th className="px-2.5 py-1.5">Need</th>
                      <th className="px-2.5 py-1.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-soft/60">
                    {activeRows.slice(0, 25).map((r, i) => (
                      <tr key={i} className={!r.valid ? "bg-coral-wash/40" : ""}>
                        <td className="px-2.5 py-1.5 font-mono">{r.phone || "—"}</td>
                        <td className="px-2.5 py-1.5 truncate max-w-[110px]">{r.name || <span className="text-muted italic">(auto)</span>}</td>
                        <td className="px-2.5 py-1.5 truncate max-w-[110px]">{r.need || "—"}</td>
                        <td className="px-2.5 py-1.5">
                          {r.valid ? (
                            <span className="text-jade font-semibold">✓ Ready</span>
                          ) : (
                            <span className="text-coral font-semibold">{r.reason}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {activeRows.length > 25 && (
                  <p className="px-3 py-1.5 text-center text-[11px] text-muted">
                    +{activeRows.length - 25} more rows…
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Result Banner */}
          {result && (
            <div className="rounded-[10px] border border-jade/30 bg-jade-wash p-3 text-xs text-jade-deep space-y-2">
              <p className="font-semibold flex items-center gap-1.5">
                <Check size={14} />
                {isBn
                  ? `সফলভাবে ${result.importedCount} টি নতুন লিড ইমপোর্ট করা হয়েছে!${result.duplicateCount > 0 ? ` (${result.duplicateCount} টি ডুপ্লিকেট লিডে নোট যুক্ত হয়েছে)` : ""}${result.skippedCount > 0 ? ` (${result.skippedCount} টি ভুল নাম্বার বাদ)` : ""}`
                  : `Imported ${result.importedCount} new leads!${result.duplicateCount > 0 ? ` (${result.duplicateCount} existing duplicates updated with re-inquiry note)` : ""}${result.skippedCount > 0 ? ` (${result.skippedCount} invalid rows skipped)` : ""}`}
              </p>
              {result.duplicates.length > 0 && (
                <ul className="space-y-1 text-[11px] text-amber-900">
                  {result.duplicates.map((d) => (
                    <li key={`${d.row}-${d.leadId}`} className="flex flex-wrap items-center justify-between gap-2 rounded bg-amber-wash/80 px-2 py-1">
                      <span>
                        Row {d.row} ({d.phone}): Lead already exists under {d.assignee} in {d.stage}
                      </span>
                      <Link
                        href={`/leads/${d.leadId}`}
                        prefetch={false}
                        onClick={() => setOpen(false)}
                        className="font-semibold text-jade-deep underline hover:text-ink"
                      >
                        {isBn ? "লিড দেখুন →" : "Open Lead →"}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {result.errors.length > 0 && (
                <ul className="list-disc pl-4 text-[11px] text-[#8c270b]">
                  {result.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex justify-end gap-2 pt-2 border-t border-line-soft">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {isBn ? "বন্ধ করুন" : "Close"}
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={pending || validRows.length === 0}
              onClick={handleImport}
            >
              {pending ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>{isBn ? "ইমপোর্ট হচ্ছে…" : "Importing…"}</span>
                </>
              ) : (
                <span>
                  {isBn
                    ? `ইমপোর্ট করুন (${validRows.length} টি)`
                    : `Import ${validRows.length} Valid Leads`}
                </span>
              )}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
