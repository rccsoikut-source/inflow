import type { Language } from "./i18n";

export type LeadNeedOption = {
  id: string;
  labelEn: string;
  labelBn: string;
};

export const LEAD_NEEDS: LeadNeedOption[] = [
  { id: "CADET_ADMISSION", labelEn: "Cadet College Admission", labelBn: "ক্যাডেট কলেজ ভর্তি" },
  { id: "SCHOOL_ADMISSION", labelEn: "Zilla / Govt School Admission", labelBn: "জিলা / সরকারি স্কুল ভর্তি" },
  { id: "ONLINE_COURSE", labelEn: "Online Course / Coaching", labelBn: "অনলাইন কোর্স / কোচিং" },
  { id: "MODEL_TEST", labelEn: "Online Model Test / Exam Batch", labelBn: "অনলাইন মডেল টেস্ট ব্যাচ" },
  { id: "FOUNDATION", labelEn: "Math / English Foundation", labelBn: "গণিত ও ইংরেজি ফাউন্ডেশন" },
  { id: "BOOKS_MATERIAL", labelEn: "Guide Books / Study Material", labelBn: "গাইড বই ও স্টাডি মেটেরিয়াল" },
  { id: "ECOMMERCE", labelEn: "E-commerce Product / Order", labelBn: "ই-কমার্স পণ্য / অর্ডার" },
  { id: "COUNSELING", labelEn: "General Counseling / Info", labelBn: "সাধারণ তথ্য / কাউন্সেলিং" },
  { id: "OTHER", labelEn: "Other (Custom)", labelBn: "অন্যান্য" },
];

export type CallStatusId =
  | "INTERESTED"
  | "THINKING"
  | "CALLBACK"
  | "CONFIRMED"
  | "NO_ANSWER"
  | "NOT_INTERESTED";

export type CallStatusOption = {
  id: CallStatusId;
  labelEn: string;
  labelBn: string;
  tone: "jade" | "amber" | "coral" | "neutral";
  badgeClass: string;
  suggestedTemp: "HOT" | "WARM" | "COLD";
};

export const CALL_STATUSES: CallStatusOption[] = [
  {
    id: "INTERESTED",
    labelEn: "Interested",
    labelBn: "আগ্রহী (Interested)",
    tone: "jade",
    badgeClass: "bg-jade-wash text-jade-deep ring-jade/25",
    suggestedTemp: "HOT",
  },
  {
    id: "THINKING",
    labelEn: "Thinking / Will Inform Later",
    labelBn: "চিন্তাভাবনা করে জানাবে",
    tone: "amber",
    badgeClass: "bg-amber-wash text-[#8a5e00] ring-amber/30",
    suggestedTemp: "WARM",
  },
  {
    id: "CALLBACK",
    labelEn: "Requested Call Back",
    labelBn: "পরে কল করতে বলেছে",
    tone: "amber",
    badgeClass: "bg-sky-50 text-sky-700 ring-sky-200",
    suggestedTemp: "WARM",
  },
  {
    id: "CONFIRMED",
    labelEn: "Confirmed / Enrolled",
    labelBn: "ভর্তি / অর্ডার কনফার্ম",
    tone: "jade",
    badgeClass: "bg-jade text-white ring-jade",
    suggestedTemp: "HOT",
  },
  {
    id: "NO_ANSWER",
    labelEn: "No Answer / Busy",
    labelBn: "ফোন ধরেনি / ব্যস্ত",
    tone: "neutral",
    badgeClass: "bg-sunk text-ink-2 ring-line",
    suggestedTemp: "WARM",
  },
  {
    id: "NOT_INTERESTED",
    labelEn: "Not Interested",
    labelBn: "আগ্রহী নয়",
    tone: "coral",
    badgeClass: "bg-coral-wash text-[#b23a17] ring-coral/30",
    suggestedTemp: "COLD",
  },
];

export function getNeedLabel(need?: string | null, lang: Language = "en"): string {
  if (!need) return "";
  const found = LEAD_NEEDS.find((n) => n.id === need);
  if (!found) return need;
  return lang === "bn" ? found.labelBn : found.labelEn;
}

export function getCallStatusOption(status?: string | null): CallStatusOption | undefined {
  if (!status) return undefined;
  return CALL_STATUSES.find((s) => s.id === status);
}

export function getCallStatusLabel(status?: string | null, lang: Language = "en"): string {
  if (!status) return "";
  const found = getCallStatusOption(status);
  if (!found) return status;
  return lang === "bn" ? found.labelBn : found.labelEn;
}
