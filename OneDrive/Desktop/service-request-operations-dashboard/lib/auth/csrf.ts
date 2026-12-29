import { errorResponse } from "../api";

function resolveExpectedOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host")?.trim();
  if (!host) return url.origin;
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = forwardedProto || url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** Validates Fetch Metadata and Origin headers on state-changing requests to mitigate CSRF. */
export function verifyCsrf(request: Request): Response | null {
  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return errorResponse("Cross-site requests are not permitted.", 403);
  }

  const origin = request.headers.get("origin")?.trim();
  if (origin) {
    let parsedOrigin: string;
    try {
      parsedOrigin = new URL(origin).origin;
    } catch {
      return errorResponse("Invalid request origin.", 403);
    }
    const expectedOrigin = resolveExpectedOrigin(request);
    const requestOrigin = new URL(request.url).origin;
    if (parsedOrigin !== expectedOrigin && parsedOrigin !== requestOrigin) {
      return errorResponse("Invalid request origin.", 403);
    }
  }

  return null;
}
