import "server-only";
import { env } from "@/lib/env";
import { graph, graphBase } from "./graph";

/** Permissions requested in Facebook Login for Business. */
export const META_SCOPES = [
  "business_management",
  "pages_show_list",
  "pages_manage_metadata",
  "pages_read_engagement",
  "pages_read_user_content",
  "pages_manage_engagement",
  "pages_manage_posts",
  "pages_messaging",
  "read_insights",
  "leads_retrieval",
  "instagram_basic",
  "instagram_manage_messages",
  "instagram_manage_comments",
  "instagram_content_publish",
  "instagram_manage_insights",
];

export const redirectUri = () => `${env().APP_URL}/api/integrations/meta/callback`;

export function authorizeUrl(state: string) {
  const url = new URL(`https://www.facebook.com/${env().META_GRAPH_VERSION}/dialog/oauth`);
  url.searchParams.set("client_id", env().META_APP_ID);
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("state", state);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", META_SCOPES.join(","));
  return url.toString();
}

/** code → short-lived user token → long-lived (≈60 day) user token */
export async function exchangeCode(code: string): Promise<string> {
  const short = new URL(`${graphBase()}/oauth/access_token`);
  short.search = new URLSearchParams({
    client_id: env().META_APP_ID,
    client_secret: env().META_APP_SECRET,
    redirect_uri: redirectUri(),
    code,
  }).toString();
  const r1 = await fetch(short, { cache: "no-store" });
  const j1 = (await r1.json()) as { access_token?: string; error?: { message: string } };
  if (!j1.access_token) throw new Error(j1.error?.message ?? "Could not exchange the Meta login code");

  const long = new URL(`${graphBase()}/oauth/access_token`);
  long.search = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: env().META_APP_ID,
    client_secret: env().META_APP_SECRET,
    fb_exchange_token: j1.access_token,
  }).toString();
  const r2 = await fetch(long, { cache: "no-store" });
  const j2 = (await r2.json()) as { access_token?: string; error?: { message: string } };
  if (!j2.access_token) throw new Error(j2.error?.message ?? "Could not get a long-lived Meta token");
  return j2.access_token;
}

export type ManagedPage = {
  id: string;
  name: string;
  access_token: string; // page token – does not expire when derived from a long-lived user token
  picture?: { data?: { url?: string } };
  instagram_business_account?: {
    id: string;
    username?: string;
    name?: string;
    profile_picture_url?: string;
  };
};

export async function listManagedPages(userToken: string): Promise<ManagedPage[]> {
  const out: ManagedPage[] = [];
  let after: string | undefined;
  do {
    const res = await graph<{ data: ManagedPage[]; paging?: { cursors?: { after?: string }; next?: string } }>(
      "me/accounts",
      {
        token: userToken,
        params: {
          fields: "id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url}",
          limit: 100,
          after,
        },
      },
    );
    out.push(...res.data);
    after = res.paging?.next ? res.paging.cursors?.after : undefined;
  } while (after);
  return out;
}

/** Subscribe the app to this Page's webhooks (Messenger, comments, lead ads). */
export async function subscribePage(pageId: string, pageToken: string) {
  await graph(`${pageId}/subscribed_apps`, {
    token: pageToken,
    method: "POST",
    params: { subscribed_fields: "messages,messaging_postbacks,message_echoes,message_reads,feed,leadgen" },
  });
}
