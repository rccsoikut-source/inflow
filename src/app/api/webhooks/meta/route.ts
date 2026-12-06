import { eq } from "drizzle-orm";
import { after, NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { hmacSha256Hex, safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";
import { processWebhook, type WebhookPayload } from "@/lib/meta/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Meta's one-time subscription handshake. */
export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  if (p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === env().META_WEBHOOK_VERIFY_TOKEN && env().META_WEBHOOK_VERIFY_TOKEN) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

/** One endpoint for Page (Messenger, comments, lead ads), Instagram and WhatsApp events. */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  const signature = req.headers.get("x-hub-signature-256") ?? "";
  const expected = `sha256=${hmacSha256Hex(env().META_APP_SECRET, raw)}`;
  if (!env().META_APP_SECRET || !safeEqual(signature, expected)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: WebhookPayload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const [event] = await db.insert(webhookEvents).values({ object: payload.object, payload }).returning({ id: webhookEvents.id });

  // Acknowledge immediately (Meta retries slow responses), process after the response.
  after(async () => {
    try {
      await processWebhook(payload);
      await db.update(webhookEvents).set({ processedAt: new Date() }).where(eq(webhookEvents.id, event!.id));
    } catch (err) {
      console.error("[webhook] processing failed", err);
      await db.update(webhookEvents).set({ error: String((err as Error).stack ?? err) }).where(eq(webhookEvents.id, event!.id));
    }
  });

  return NextResponse.json({ received: true });
}
