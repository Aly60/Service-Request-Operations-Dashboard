import { NextResponse } from "next/server";
import { verifyCsrf } from "../../../../lib/auth/csrf";
import { readCookieFromHeader, shouldUseSecureCookie } from "../../../../lib/auth/dal";
import { getSessionSecretBytes } from "../../../../lib/auth/secret";
import { sessionStore } from "../../../../lib/auth/session-store";
import { SESSION_COOKIE_NAME, verifySessionToken } from "../../../../lib/auth/token";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  const rawToken = readCookieFromHeader(request.headers.get("cookie"), SESSION_COOKIE_NAME);
  if (rawToken) {
    const tokenResult = await verifySessionToken(rawToken, getSessionSecretBytes());
    if ((tokenResult.ok || tokenResult.reason === "expired") && tokenResult.sessionId) {
      sessionStore.revoke(tokenResult.sessionId);
    }
  }

  const response = NextResponse.json(
    { Message: "Signed out." },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: shouldUseSecureCookie(request),
    maxAge: 0,
  });
  return response;
}
