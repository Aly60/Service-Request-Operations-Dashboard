import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { errorResponse } from "../api";
import type { SessionInfo } from "../domain";
import { hasPermission, type Permission } from "./permissions";
import { getSessionSecretBytes } from "./secret";
import { sessionStore } from "./session-store";
import { SESSION_COOKIE_NAME, signSessionToken, verifySessionToken } from "./token";

export type VerifiedSession = SessionInfo & { SessionId: string };

export type SessionCheckResult =
  | { ok: true; session: VerifiedSession }
  | { ok: false; reason: "missing" | "expired" | "invalid" };

export type ApiAuthResult =
  | { ok: true; session: VerifiedSession }
  | { ok: false; response: Response };

/** Extracts a named cookie value from an HTTP Cookie header. */
export function readCookieFromHeader(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const segment of cookieHeader.split(";")) {
    const separator = segment.indexOf("=");
    if (separator === -1) continue;
    const key = segment.slice(0, separator).trim();
    if (key === name) {
      const value = segment.slice(separator + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

/** Verifies both cryptographic HMAC signature and server-side SessionStore state. */
export async function verifyCookieSession(rawToken: string | undefined, now = Date.now()): Promise<SessionCheckResult> {
  const tokenResult = await verifySessionToken(rawToken, getSessionSecretBytes(), now);
  if (!tokenResult.ok) {
    return { ok: false, reason: tokenResult.reason };
  }

  const storeResult = sessionStore.verify(tokenResult.sessionId, now);
  if (!storeResult.ok) {
    return { ok: false, reason: storeResult.reason };
  }

  return {
    ok: true,
    session: {
      SessionId: storeResult.record.SessionId,
      User: storeResult.record.User,
      ExpiresAt: new Date(storeResult.record.ExpiresAt).toISOString(),
    },
  };
}

/** Creates a server-tracked session and returns its signed cookie value and expiration. */
export async function createSignedSession(user: SessionInfo["User"], now = Date.now(), ttlMs?: number) {
  const record = sessionStore.create(user, now, ttlMs);
  const token = await signSessionToken(record.SessionId, record.ExpiresAt, getSessionSecretBytes());
  return {
    token,
    expiresAtMs: record.ExpiresAt,
    session: {
      User: record.User,
      ExpiresAt: new Date(record.ExpiresAt).toISOString(),
    } satisfies SessionInfo,
  };
}

/** Memoized session reader for Server Components within a single render pass. */
export const getCurrentSession = cache(async (): Promise<SessionCheckResult> => {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifyCookieSession(rawToken);
});

/** Guards protected Server Components, redirecting unauthenticated or expired requests to /login. */
export async function requireSession(): Promise<VerifiedSession> {
  const result = await getCurrentSession();
  if (!result.ok) {
    redirect(result.reason === "expired" ? "/login?reason=expired" : "/login");
  }
  return result.session;
}

/** Authenticates an API Route Handler request via its HttpOnly session cookie. */
export async function authenticateApiRequest(request: Request, now = Date.now()): Promise<ApiAuthResult> {
  const rawToken = readCookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  const result = await verifyCookieSession(rawToken, now);
  if (!result.ok) {
    const message = result.reason === "expired"
      ? "Session expired. Please sign in again."
      : "Authentication required.";
    return { ok: false, response: errorResponse(message, 401) };
  }
  return { ok: true, session: result.session };
}

/** Enforces both authentication (401) and RBAC permission (403) on an API Route Handler. */
export async function authorizeApiRequest(
  request: Request,
  permission: Permission,
  now = Date.now(),
): Promise<ApiAuthResult> {
  const auth = await authenticateApiRequest(request, now);
  if (!auth.ok) return auth;
  if (!hasPermission(auth.session.User.Role, permission)) {
    return {
      ok: false,
      response: errorResponse("Insufficient permissions. Operations Admin role required.", 403),
    };
  }
  return auth;
}

/** Determines whether session cookies should carry the Secure attribute for this request. */
export function shouldUseSecureCookie(request: Request): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.NODE_ENV !== "production") return false;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedProto) return forwardedProto === "https";
  return new URL(request.url).protocol === "https:";
}
