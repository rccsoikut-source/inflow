import type { NextRequest } from "next/server";
import { safeEqual } from "./crypto";
import { env } from "./env";

/** Accepts `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this automatically). */
export function cronAuthorized(req: NextRequest) {
  const header = req.headers.get("authorization") ?? "";
  return safeEqual(header, `Bearer ${env().CRON_SECRET}`);
}
