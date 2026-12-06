import type { LeadSource, Platform } from "@/db/schema";

export function money(value: number | null | undefined, currency = "BDT") {
  if (value == null) return "—";
  if (currency === "BDT") return `৳${new Intl.NumberFormat("en-IN").format(value)}`;
  return new Intl.NumberFormat("en", { style: "currency", currency, maximumFractionDigits: 0 }).format(value);
}

export function compact(n: number | null | undefined) {
  if (n == null) return "—";
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export const platformLabel: Record<Platform, string> = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  WHATSAPP: "WhatsApp",
};

export const sourceLabel: Record<LeadSource, string> = {
  FACEBOOK: "Messenger",
  INSTAGRAM: "Instagram",
  WHATSAPP: "WhatsApp",
  FACEBOOK_LEAD_AD: "Lead ad",
  WEBSITE: "Website",
  REFERRAL: "Referral",
  MANUAL: "Added by hand",
};

export const sourcePlatform: Partial<Record<LeadSource, Platform>> = {
  FACEBOOK: "FACEBOOK",
  FACEBOOK_LEAD_AD: "FACEBOOK",
  INSTAGRAM: "INSTAGRAM",
  WHATSAPP: "WHATSAPP",
};
