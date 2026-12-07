export function Logo({
  className = "",
  name = "Rcc CRM",
  logoUrl = null,
}: {
  className?: string;
  name?: string;
  logoUrl?: string | null;
}) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      {logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={logoUrl}
          alt={name}
          width={28}
          height={28}
          className="h-7 w-7 shrink-0 rounded-[7px] object-cover ring-1 ring-line-soft"
          referrerPolicy="no-referrer"
        />
      ) : (
        <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden className="shrink-0">
          <rect width="32" height="32" rx="9" fill="#0b6e4f" />
          <circle cx="16" cy="16" r="8.5" fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="3" />
          <path d="M16 7.5a8.5 8.5 0 0 1 8.5 8.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          <circle cx="16" cy="16" r="3" fill="#fff" />
        </svg>
      )}
      <span className="truncate font-display text-[19px] font-semibold tracking-tight">{name}</span>
    </span>
  );
}
