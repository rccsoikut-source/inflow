import { sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { channels } from "@/db/schema";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { encrypt, safeEqual } from "@/lib/crypto";
import { env } from "@/lib/env";
import { describeGraphError } from "@/lib/meta/graph";
import { exchangeCode, listManagedPages, subscribePage } from "@/lib/meta/oauth";

export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(`${env().APP_URL}/settings?${q}`);
  const user = await getCurrentUser();
  if (!user || !hasRole(user, "ADMIN")) return back("error=admin_only");

  const p = req.nextUrl.searchParams;
  if (p.get("error")) return back(`error=${encodeURIComponent(p.get("error_description") ?? "Meta login was cancelled")}`);
  const state = req.cookies.get("meta_oauth_state")?.value ?? "";
  if (!state || !safeEqual(state, p.get("state") ?? "")) return back("error=invalid_state");

  try {
    const userToken = await exchangeCode(p.get("code") ?? "");
    const pages = await listManagedPages(userToken);
    let connected = 0;

    for (const page of pages) {
      const upsert = (values: typeof channels.$inferInsert) =>
        db
          .insert(channels)
          .values(values)
          .onConflictDoUpdate({
            target: [channels.platform, channels.externalId],
            set: {
              name: sql`excluded.name`,
              handle: sql`excluded.handle`,
              avatarUrl: sql`excluded.avatar_url`,
              accessTokenEnc: sql`excluded.access_token_enc`,
              pageId: sql`excluded.page_id`,
              status: "CONNECTED",
              lastError: null,
            },
          });

      await upsert({
        platform: "FACEBOOK",
        externalId: page.id,
        name: page.name,
        avatarUrl: page.picture?.data?.url,
        accessTokenEnc: encrypt(page.access_token),
        connectedById: user.id,
      });
      connected++;
      try {
        await subscribePage(page.id, page.access_token);
      } catch (err) {
        console.warn(`[meta] could not subscribe page ${page.id}:`, describeGraphError(err));
      }

      const ig = page.instagram_business_account;
      if (ig) {
        await upsert({
          platform: "INSTAGRAM",
          externalId: ig.id,
          name: ig.name || ig.username || page.name,
          handle: ig.username ? `@${ig.username}` : null,
          avatarUrl: ig.profile_picture_url,
          accessTokenEnc: encrypt(page.access_token),
          pageId: page.id,
          connectedById: user.id,
        });
        connected++;
      }
    }

    const res = back(`connected=${connected}`);
    res.cookies.delete({ name: "meta_oauth_state", path: "/api/integrations/meta" });
    return res;
  } catch (err) {
    return back(`error=${encodeURIComponent(describeGraphError(err))}`);
  }
}
