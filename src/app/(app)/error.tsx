"use client";

import { Button } from "@/components/ui";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-2xl font-semibold">This page couldn’t load</h1>
      <p className="mt-2 text-muted">{error.message || "Something went wrong on our side."}</p>
      {error.digest && <p className="mt-1 text-xs text-faint">Reference: {error.digest}</p>}
      <Button variant="primary" className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
