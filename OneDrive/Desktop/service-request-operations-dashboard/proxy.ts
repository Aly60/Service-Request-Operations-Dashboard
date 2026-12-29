import { NextResponse, type NextRequest } from "next/server";
import { hasConfiguredAuthSecret, getSessionSecretBytes } from "./lib/auth/secret";
import { parseSessionToken, SESSION_COOKIE_NAME, verifySessionToken } from "./lib/auth/token";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rawToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const now = Date.now();

  let hasActiveCookie = false;
  let isExpired = false;

  if (rawToken) {
    if (hasConfiguredAuthSecret()) {
      const verified = await verifySessionToken(rawToken, getSessionSecretBytes(), now);
      hasActiveCookie = verified.ok;
      isExpired = !verified.ok && verified.reason === "expired";
    } else {
      // Optimistic structural/expiry check in Proxy; authoritative HMAC + SessionStore check runs in DAL.
      const parsed = parseSessionToken(rawToken);
      if (parsed) {
        hasActiveCookie = parsed.expiresAtMs > now;
        isExpired = parsed.expiresAtMs <= now;
      }
    }
  }

  if (pathname === "/login") {
    // Let app/login/page.tsx perform authoritative SessionStore checks so expired/revoked
    // cookies cannot trigger an optimistic Proxy <-> Server Component redirect loop.
    return NextResponse.next();
  }

  if (!hasActiveCookie) {
    const loginUrl = new URL("/login", request.url);
    if (isExpired) loginUrl.searchParams.set("reason", "expired");
    if (pathname !== "/") loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$).*)"],
};
