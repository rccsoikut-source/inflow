import type { Language } from "./i18n";

export type LeadNeedOption = {
  id: string;
  labelEn: string;
  labelBn: string;
};

export type CallStatusTone = "jade" | "amber" | "sky" | "coral" | "neutral";

export type CallStatusOption = {
  id: string;
  labelEn: string;
  labelBn: string;
  tone: CallStatusTone;
  badgeClass: string;
  suggestedTemp: "HOT" | "WARM" | "COLD";
};

export type LeadSourceOption = {
  id: "FACEBOOK" | "WHATSAPP" | "INSTAGRAM" | "WEBSITE" | "REFERRAL" | "MANUAL";
  labelEn: string;
  labelBn: string;
  enabled: boolean;
};

export type WorkspaceConfig = {
  workspaceName: string;
  brandName: string;
  logoUrl: string | null;
  require11DigitPhone: boolean;
  allowSelfEscalation: boolean;
  autoAssignOnCall: boolean;
  defaultFollowUpHour: number;
  needs: LeadNeedOption[];
  callStatuses: CallStatusOption[];
  leadSources: LeadSourceOption[];
};

export const CALL_STATUS_BADGE_MAP: Record<CallStatusTone, string> = {
  jade: "bg-jade-wash text-jade-deep ring-jade/25",
  amber: "bg-amber-wash text-[#8a5e00] ring-amber/30",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  coral: "bg-coral-wash text-[#b23a17] ring-coral/30",
  neutral: "bg-sunk text-ink-2 ring-line",
};

export const DEFAULT_NEEDS: LeadNeedOption[] = [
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

export const DEFAULT_CALL_STATUSES: CallStatusOption[] = [
  {
    id: "INTERESTED",
    labelEn: "Interested",
    labelBn: "আগ্রহী (Interested)",
    tone: "jade",
    badgeClass: CALL_STATUS_BADGE_MAP.jade,
    suggestedTemp: "HOT",
  },
  {
    id: "THINKING",
    labelEn: "Thinking / Will Inform Later",
    labelBn: "চিন্তাভাবনা করে জানাবে",
    tone: "amber",
    badgeClass: CALL_STATUS_BADGE_MAP.amber,
    suggestedTemp: "WARM",
  },
  {
    id: "CALLBACK",
    labelEn: "Requested Call Back",
    labelBn: "পরে কল করতে বলেছে",
    tone: "sky",
    badgeClass: CALL_STATUS_BADGE_MAP.sky,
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
    badgeClass: CALL_STATUS_BADGE_MAP.neutral,
    suggestedTemp: "WARM",
  },
  {
    id: "NOT_INTERESTED",
    labelEn: "Not Interested",
    labelBn: "আগ্রহী নয়",
    tone: "coral",
    badgeClass: CALL_STATUS_BADGE_MAP.coral,
    suggestedTemp: "COLD",
  },
];

export const DEFAULT_LEAD_SOURCES: LeadSourceOption[] = [
  { id: "FACEBOOK", labelEn: "Facebook", labelBn: "ফেসবুক", enabled: true },
  { id: "WHATSAPP", labelEn: "WhatsApp", labelBn: "হোয়াটসঅ্যাপ", enabled: true },
  { id: "INSTAGRAM", labelEn: "Instagram", labelBn: "ইনস্টাগ্রাম", enabled: true },
  { id: "WEBSITE", labelEn: "Website", labelBn: "ওয়েবসাইট", enabled: true },
  { id: "REFERRAL", labelEn: "Referral", labelBn: "রেফারেল", enabled: true },
  { id: "MANUAL", labelEn: "Phone / Direct", labelBn: "সরাসরি ফোন", enabled: true },
];

export const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = {
  workspaceName: "Rcc CRM",
  brandName: "Rcc CRM",
  logoUrl: null,
  require11DigitPhone: true,
  allowSelfEscalation: true,
  autoAssignOnCall: true,
  defaultFollowUpHour: 10,
  needs: DEFAULT_NEEDS,
  callStatuses: DEFAULT_CALL_STATUSES,
  leadSources: DEFAULT_LEAD_SOURCES,
};

export function resolveNeedLabel(
  need?: string | null,
  lang: Language = "en",
  needs: LeadNeedOption[] = DEFAULT_NEEDS,
): string {
  if (!need) return "";
  const found = needs.find((n) => n.id === need);
  if (!found) return need;
  return lang === "bn" ? found.labelBn || found.labelEn : found.labelEn;
}

export function resolveCallStatus(
  status?: string | null,
  statuses: CallStatusOption[] = DEFAULT_CALL_STATUSES,
): CallStatusOption | undefined {
  if (!status) return undefined;
  return statuses.find((s) => s.id === status);
}
