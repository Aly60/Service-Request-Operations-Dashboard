import { NextResponse } from "next/server";
import { errorResponse } from "../../../../lib/api";
import { verifyCsrf } from "../../../../lib/auth/csrf";
import { createSignedSession, shouldUseSecureCookie } from "../../../../lib/auth/dal";
import { SESSION_COOKIE_NAME } from "../../../../lib/auth/token";
import { authenticateCredentials } from "../../../../lib/auth/users";
import type { LoginRequest } from "../../../../lib/domain";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const csrfError = verifyCsrf(request);
  if (csrfError) return csrfError;

  let body: Partial<LoginRequest>;
  try {
    body = (await request.json()) as Partial<LoginRequest>;
  } catch {
    return errorResponse("Invalid JSON request body.", 400);
  }

  if (typeof body.Email !== "string" || typeof body.Password !== "string" || !body.Email.trim() || !body.Password) {
    return errorResponse("Email and Password are required.", 400);
  }

  const user = authenticateCredentials(body.Email, body.Password);
  if (!user) {
    return errorResponse("Invalid email or password.", 401);
  }

  const { token, expiresAtMs, session } = await createSignedSession(user);
  const response = NextResponse.json(session, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: shouldUseSecureCookie(request),
    expires: new Date(expiresAtMs),
  });
  return response;
}
