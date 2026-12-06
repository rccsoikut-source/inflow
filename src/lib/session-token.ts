// Edge-safe (used by proxy.ts): only jose, no Node APIs, no DB.
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "inflow_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days

export type SessionClaims = { sub: string; role: "ADMIN" | "MANAGER" | "AGENT"; v: number };

const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET ?? "");

export async function signSession(claims: SessionClaims) {
  return new SignJWT({ role: claims.role, v: claims.v })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub) return null;
    return { sub: payload.sub, role: payload.role as SessionClaims["role"], v: Number(payload.v) };
  } catch {
    return null;
  }
}
