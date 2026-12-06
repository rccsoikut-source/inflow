import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md px-6 py-24 text-center">
      <h1 className="text-2xl font-semibold">Nothing here</h1>
      <p className="mt-2 text-muted">That lead, conversation or page doesn’t exist, or it was deleted.</p>
      <Link href="/" className={`${buttonClass("primary")} mt-6`}>Back to Today</Link>
    </div>
  );
}
