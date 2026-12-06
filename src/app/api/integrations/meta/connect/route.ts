import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { env, metaConfigured } from "@/lib/env";
import { authorizeUrl } from "@/lib/meta/oauth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user || !hasRole(user, "ADMIN")) return NextResponse.redirect(`${env().APP_URL}/settings?error=admin_only`);
  if (!metaConfigured()) return NextResponse.redirect(`${env().APP_URL}/settings?error=meta_not_configured`);

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(state));
  res.cookies.set("meta_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/api/integrations/meta",
  });
  return res;
}
