/** Timezone-aware helpers. All storage is UTC; display + scheduling use APP_TIMEZONE. */
export const appTz = () => process.env.APP_TIMEZONE || "Asia/Dhaka";

function parts(date: Date, tz = appTz()) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const o = Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, min: +o.minute, s: +o.second };
}

/** Offset (ms) of tz at the given instant: local − UTC */
function offsetMs(date: Date, tz = appTz()) {
  const p = parts(date, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s) - Math.floor(date.getTime() / 1000) * 1000;
}

/** "2026-11-29" for the instant in the app timezone */
export function dayKey(date: Date, tz = appTz()) {
  const p = parts(date, tz);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Interpret "YYYY-MM-DDTHH:mm" (or "YYYY-MM-DD") as wall-clock time in tz → UTC Date */
export function zonedToUtc(local: string, tz = appTz()): Date {
  const [d, t = "00:00"] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const [h, min] = t.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, day, h, min);
  let result = guess - offsetMs(new Date(guess), tz);
  // second pass handles DST transitions
  result = guess - offsetMs(new Date(result), tz);
  return new Date(result);
}

/** UTC Date → "YYYY-MM-DDTHH:mm" in tz (for <input type="datetime-local">) */
export function toLocalInput(date: Date, tz = appTz()) {
  const p = parts(date, tz);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
}

export function startOfDayUtc(key: string, tz = appTz()) {
  return zonedToUtc(`${key}T00:00`, tz);
}

export function addDaysKey(key: string, days: number) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function formatTime(date: Date, tz = appTz()) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", minute: "2-digit", hour12: true }).format(date);
}

export function formatDate(date: Date, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }, tz = appTz()) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...opts }).format(date);
}

export function formatDateTime(date: Date, tz = appTz()) {
  return `${formatDate(date, { day: "numeric", month: "short", year: "numeric" }, tz)}, ${formatTime(date, tz)}`;
}

/** Compact elapsed time: "45s", "12m", "3h 5m", "2d" */
export function elapsed(from: Date, now = new Date()) {
  const s = Math.max(0, Math.round((now.getTime() - from.getTime()) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

/** Inbox-list style: time today, weekday this week, else date */
export function smartStamp(date: Date, now = new Date(), tz = appTz()) {
  if (dayKey(date, tz) === dayKey(now, tz)) return formatTime(date, tz);
  const diffDays = (now.getTime() - date.getTime()) / 86_400_000;
  if (diffDays < 6) return formatDate(date, { weekday: "short" }, tz);
  return formatDate(date, { day: "numeric", month: "short" }, tz);
}
