/**
 * Phone number normalization utilities for Rcc CRM.
 * Converts Bangladeshi numbers (`017...`, `88017...`, `+880 1712-345678`, etc.)
 * into canonical `8801XXXXXXXXX` digits so duplicate leads are always caught.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (!digits) return null;

  // Handle +88001XXXXXXXXX typo -> 8801XXXXXXXXX
  if (/^88001[3-9]\d{8}$/.test(digits)) {
    return `880${digits.slice(4)}`;
  }
  // Canonical BD 13-digit format: 8801XXXXXXXXX
  if (/^8801\d{9}$/.test(digits)) {
    return digits;
  }
  // Local BD 11-digit format: 01XXXXXXXXX -> 8801XXXXXXXXX
  if (/^01\d{9}$/.test(digits)) {
    return `88${digits}`;
  }
  return digits;
}

/** True when `raw` normalizes to a valid 11-digit Bangladeshi mobile (`8801XXXXXXXXX`). */
export function isValidBdPhone(raw: string | null | undefined): boolean {
  const norm = normalizePhone(raw);
  return Boolean(norm && /^8801\d{9}$/.test(norm));
}

/** Returns local 11-digit BD format (`01XXXXXXXXX`) when applicable, else trimmed input. */
export function formatBdLocalPhone(raw: string | null | undefined): string {
  const norm = normalizePhone(raw);
  if (norm && /^8801\d{9}$/.test(norm)) return norm.slice(2);
  return (raw ?? "").trim();
}
