"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** Native <dialog> – focus trapping, Esc to close and backdrop for free. */
export function Dialog({
  open,
  onClose,
  title,
  children,
  side = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className={
        side
          ? "m-0 ml-auto h-dvh max-h-dvh w-full max-w-[560px] bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/30 open:animate-rise"
          : "m-auto w-[min(520px,calc(100vw-32px))] rounded-[var(--radius-card)] bg-surface p-0 text-ink shadow-2xl backdrop:bg-ink/30 open:animate-rise"
      }
    >
      <div className="flex items-center justify-between border-b border-line-soft px-6 py-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-ink/5 hover:text-ink" aria-label="Close">
          <X size={18} />
        </button>
      </div>
      <div className={side ? "h-[calc(100dvh-61px)] overflow-y-auto px-6 py-5" : "px-6 py-5"}>{open && children}</div>
    </dialog>
  );
}
