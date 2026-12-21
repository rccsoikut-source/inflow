"use client";

import { Loader2, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cx } from "@/components/ui";

export function LeadsSearchInput({
  initialQuery = "",
  placeholder,
  clearLabel = "Clear search",
  className,
}: {
  initialQuery?: string;
  placeholder: string;
  clearLabel?: string;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(initialQuery);
  const [isPending, startTransition] = useTransition();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const urlQ = searchParams.get("q") ?? "";

  // Sync if URL query is changed externally (e.g., Clear all link or browser back/forward)
  useEffect(() => {
    setValue(urlQ);
    window.dispatchEvent(new CustomEvent("inflow:lead-search", { detail: urlQ }));
  }, [urlQ]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const pushSearchUrl = (nextRaw: string) => {
    const trimmed = nextRaw.trim();
    const currentTrimmed = (searchParams.get("q") ?? "").trim();
    if (trimmed === currentTrimmed) return;

    const params = new URLSearchParams(searchParams.toString());
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");

    const qs = params.toString();
    const target = qs ? `${pathname}?${qs}` : pathname;
    startTransition(() => {
      router.replace(target, { scroll: false });
    });
  };

  const emitInstantFilter = (q: string) => {
    window.dispatchEvent(new CustomEvent("inflow:lead-search", { detail: q }));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setValue(next);
    emitInstantFilter(next);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      pushSearchUrl(next);
    }, 300);
  };

  const handleClear = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setValue("");
    emitInstantFilter("");
    pushSearchUrl("");
    inputRef.current?.focus();
  };

  return (
    <div className={cx("relative flex items-center", className)}>
      <Search size={14} className="pointer-events-none absolute left-3 text-muted" aria-hidden />
      <input
        ref={inputRef}
        type="text"
        name="q"
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        autoComplete="off"
        className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-surface pl-8 pr-8 text-[14px] text-ink placeholder:text-faint outline-none transition hover:border-faint focus:border-jade focus:ring-3 focus:ring-jade/15"
      />
      {(value.length > 0 || isPending) && (
        <div className="absolute right-2 flex items-center gap-1">
          {isPending && <Loader2 size={13} className="animate-spin text-muted" aria-hidden />}
          {value.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={clearLabel}
              title={clearLabel}
              className="inline-flex h-5 w-5 items-center justify-center rounded-full text-muted transition hover:bg-sunk hover:text-ink"
            >
              <X size={13} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
