import clsx, { type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import type { Platform } from "@/db/schema";
import { initials } from "@/lib/format";

export const cx = (...c: ClassValue[]) => twMerge(clsx(c));

// ─── Buttons ───────────────────────────────────────────────────────────

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-jade text-white hover:bg-jade-deep shadow-[inset_0_-1px_0_rgb(0_0_0/0.15)]",
  secondary: "bg-surface text-ink border border-line hover:border-faint",
  ghost: "text-ink-2 hover:bg-ink/5",
  danger: "bg-surface text-coral border border-coral/30 hover:bg-coral-wash",
};

export function buttonClass(variant: Variant = "secondary", size: "sm" | "md" = "md") {
  return cx(
    "inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-control)] font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap",
    size === "sm" ? "h-8 px-2.5 text-[13px]" : "h-9 px-3.5 text-sm",
    variants[variant],
  );
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return <button className={cx(buttonClass(variant, size), className)} {...props} />;
}

// ─── Form controls ─────────────────────────────────────────────────────

const control =
  "w-full rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-ink placeholder:text-faint transition-colors hover:border-faint focus:border-jade focus:outline-none focus:ring-3 focus:ring-jade/15";

export function Input({ className, ref, ...props }: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }) {
  return <input ref={ref} className={cx(control, "h-9", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(control, "py-2 leading-relaxed", className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(control, "h-9 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%235e6b65%22 stroke-width=%222.5%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[right_10px_center] bg-no-repeat pr-8", className)} {...props}>
      {children}
    </select>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("block space-y-1.5", className)}>
      <span className="block text-[13px] font-medium text-ink-2">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

// ─── Surfaces ──────────────────────────────────────────────────────────

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx("rounded-[var(--radius-card)] border border-line-soft bg-surface", className)}>{children}</section>;
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pb-6">
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight">{title}</h1>
        {description && <p className="mt-1 max-w-[62ch] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <p className="font-display text-lg font-semibold">{title}</p>
      <p className="mt-1 max-w-[42ch] text-muted">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

// ─── Badges ────────────────────────────────────────────────────────────

type Tone = "neutral" | "jade" | "amber" | "coral";
const tones: Record<Tone, string> = {
  neutral: "bg-sunk text-ink-2 ring-line",
  jade: "bg-jade-wash text-jade-deep ring-jade/20",
  amber: "bg-amber-wash text-[#8a5e00] ring-amber/25",
  coral: "bg-coral-wash text-[#b23a17] ring-coral/25",
};

export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-xs font-medium ring-1 ring-inset", tones[tone], className)}>
      {children}
    </span>
  );
}

// ─── Identity ──────────────────────────────────────────────────────────

const avatarHues = ["#0b6e4f", "#3b5bdb", "#a6418c", "#c2571a", "#1f7a8c", "#6b4fbb", "#5c7c2b"];

export function Avatar({ name, src, size = 36, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const hue = avatarHues[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % avatarHues.length];
  return (
    <span
      className={cx("relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, background: hue, fontSize: size * 0.38 }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        initials(name) || "?"
      )}
    </span>
  );
}

const platformColor: Record<Platform, string> = { FACEBOOK: "var(--color-fb)", INSTAGRAM: "var(--color-ig)", WHATSAPP: "var(--color-wa)" };

/** Small channel marker used on avatars, rows and calendar chips. */
export function ChannelGlyph({ platform, size = 16, className }: { platform: Platform; size?: number; className?: string }) {
  return (
    <span
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full text-white ring-2 ring-surface", className)}
      style={{ width: size, height: size, background: platformColor[platform] }}
      aria-label={platform.toLowerCase()}
      role="img"
    >
      <svg viewBox="0 0 16 16" width={size * 0.62} height={size * 0.62} fill="currentColor" aria-hidden>
        {platform === "FACEBOOK" && <path d="M9.2 16V9h2.3l.4-2.7H9.2V4.6c0-.8.2-1.3 1.3-1.3H12V.9A19 19 0 0 0 9.9.8C7.8.8 6.4 2 6.4 4.4v1.9H4V9h2.4v7h2.8Z" />}
        {platform === "INSTAGRAM" && (
          <path fillRule="evenodd" d="M4.5 1h7A3.5 3.5 0 0 1 15 4.5v7a3.5 3.5 0 0 1-3.5 3.5h-7A3.5 3.5 0 0 1 1 11.5v-7A3.5 3.5 0 0 1 4.5 1Zm0 1.6A1.9 1.9 0 0 0 2.6 4.5v7c0 1 .9 1.9 1.9 1.9h7c1 0 1.9-.9 1.9-1.9v-7c0-1-.9-1.9-1.9-1.9h-7ZM8 4.6a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8Zm0 1.6a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Zm3.7-2.5a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6Z" />
        )}
        {platform === "WHATSAPP" && (
          <path d="M8 .8a7.2 7.2 0 0 0-6.2 10.9L.8 15.2l3.6-1A7.2 7.2 0 1 0 8 .8Zm3.6 10.1c-.2.4-.9.8-1.3.9-.4 0-.8.2-2.6-.5a8.6 8.6 0 0 1-3.4-3c-.3-.4-.9-1.2-.9-2.2 0-1 .6-1.6.8-1.8.2-.2.4-.3.6-.3h.4c.1 0 .3 0 .5.4l.7 1.6v.5l-.3.5-.3.3c-.1.1-.2.3 0 .5.2.3.7 1.1 1.4 1.7.9.8 1.7 1.1 2 1.2.2.1.4.1.5 0l.7-.9c.2-.2.3-.2.5-.1l1.6.8c.2.1.4.2.4.3.1.1.1.6-.1 1.1Z" />
        )}
      </svg>
    </span>
  );
}
