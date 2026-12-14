export default function LeadsLoading() {
  return (
    <div className="px-5 pt-5 pb-2 sm:px-8 animate-pulse" aria-busy="true" aria-label="Loading leads">
      {/* Header skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div className="space-y-2">
          <div className="h-8 w-56 rounded-lg bg-ink/10" />
          <div className="h-4 w-40 rounded bg-ink/[0.06]" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="h-9 w-28 rounded-[var(--radius-control)] bg-ink/[0.07]" />
          <div className="h-9 w-32 rounded-[var(--radius-control)] bg-ink/[0.07]" />
          <div className="h-9 w-28 rounded-[var(--radius-control)] bg-ink/[0.07]" />
          <div className="h-9 w-28 rounded-[var(--radius-control)] bg-jade/25" />
        </div>
      </div>

      {/* Pool tabs skeleton */}
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="h-8 w-24 rounded-full bg-ink/10" />
        <div className="h-8 w-44 rounded-full bg-ink/[0.07]" />
        <div className="h-8 w-36 rounded-full bg-ink/[0.07]" />
      </div>

      {/* Filter bar skeleton */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="h-9 w-60 rounded-[var(--radius-control)] bg-surface border border-line-soft" />
        <div className="h-9 w-40 rounded-[var(--radius-control)] bg-surface border border-line-soft" />
        <div className="h-9 w-44 rounded-[var(--radius-control)] bg-surface border border-line-soft" />
        <div className="h-9 w-36 rounded-[var(--radius-control)] bg-surface border border-line-soft" />
        <div className="ml-auto h-9 w-32 rounded-[var(--radius-control)] bg-surface border border-line-soft" />
      </div>

      {/* Kanban columns skeleton */}
      <div className="-mx-5 flex h-[calc(100vh-220px)] min-h-[360px] gap-3 overflow-hidden px-5 sm:-mx-8 sm:px-8">
        {[0, 1, 2, 3, 4].map((col) => (
          <div
            key={col}
            className="flex h-full w-[284px] shrink-0 flex-col rounded-[var(--radius-card)] bg-ink/[0.035] p-3"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="h-4 w-28 rounded bg-ink/10" />
              <div className="h-4 w-6 rounded bg-ink/[0.06]" />
            </div>
            <div className="space-y-2.5">
              {[0, 1, 2].map((card) => (
                <div key={card} className="rounded-[11px] border border-line-soft bg-surface p-3 space-y-2.5">
                  <div className="h-4 w-3/4 rounded bg-ink/10" />
                  <div className="h-3 w-1/2 rounded bg-ink/[0.06]" />
                  <div className="flex gap-1.5">
                    <div className="h-5 w-16 rounded-full bg-ink/[0.06]" />
                    <div className="h-5 w-24 rounded-full bg-ink/[0.06]" />
                  </div>
                  <div className="h-8 w-full rounded-lg bg-ink/[0.04]" />
                  <div className="flex items-center justify-between pt-1 border-t border-line-soft">
                    <div className="h-6 w-20 rounded bg-ink/[0.07]" />
                    <div className="h-6 w-16 rounded bg-ink/[0.07]" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
