import "server-only";
import { hmacSha256Hex } from "@/lib/crypto";
import { env } from "@/lib/env";

export class GraphError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: number,
    public subcode?: number,
    public fbtraceId?: string,
  ) {
    super(message);
    this.name = "GraphError";
  }
  /** 190 = invalid/expired token, 102 = session, 10/200-299 = permission */
  get isAuthError() {
    return this.code === 190 || this.code === 102;
  }
  get isPermissionError() {
    return this.code === 10 || (this.code !== undefined && this.code >= 200 && this.code < 300);
  }
}

type Params = Record<string, string | number | boolean | undefined | null>;

export const graphBase = () => `https://graph.facebook.com/${env().META_GRAPH_VERSION}`;

/**
 * Thin Graph API client. Adds `appsecret_proof` (recommended by Meta for server calls)
 * and turns Graph error payloads into typed GraphErrors.
 */
export async function graph<T = unknown>(
  path: string,
  opts: { token: string; method?: "GET" | "POST" | "DELETE"; params?: Params; body?: unknown } ,
): Promise<T> {
  const url = new URL(`${graphBase()}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(opts.params ?? {})) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  url.searchParams.set("access_token", opts.token);
  if (env().META_APP_SECRET) {
    url.searchParams.set("appsecret_proof", hmacSha256Hex(env().META_APP_SECRET, opts.token));
  }

  const res = await fetch(url, {
    method: opts.method ?? "GET",
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON */
  }

  if (!res.ok || (json && typeof json === "object" && "error" in json)) {
    const e = (json as { error?: { message?: string; code?: number; error_subcode?: number; fbtrace_id?: string; error_user_msg?: string } })?.error;
    throw new GraphError(
      e?.error_user_msg || e?.message || `Graph API request failed (${res.status})`,
      res.status,
      e?.code,
      e?.error_subcode,
      e?.fbtrace_id,
    );
  }
  return json as T;
}

export function describeGraphError(err: unknown): string {
  if (err instanceof GraphError) {
    if (err.isAuthError) return "The connection to Meta expired. Reconnect this channel in Settings.";
    if (err.isPermissionError) return `Meta refused this action (missing permission): ${err.message}`;
    return err.message;
  }
  if (err instanceof Error && (err.message === "fetch failed" || err.name === "TimeoutError")) {
    return "Couldn't reach Meta. Check the server's internet connection and try again.";
  }
  return err instanceof Error ? err.message : "Unknown error";
}
