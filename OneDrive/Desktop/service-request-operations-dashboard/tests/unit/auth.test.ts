import { afterEach, describe, expect, it } from "vitest";
import { createSignedSession, verifyCookieSession } from "../../lib/auth/dal";
import { hasPermission } from "../../lib/auth/permissions";
import { getSessionSecretBytes } from "../../lib/auth/secret";
import { sessionStore } from "../../lib/auth/session-store";
import { signSessionToken, verifySessionToken } from "../../lib/auth/token";
import { authenticateCredentials } from "../../lib/auth/users";

afterEach(() => {
  sessionStore.clear();
});

describe("authentication, RBAC, and session tokens", () => {
  it("authenticates seeded synthetic credentials and rejects invalid ones", () => {
    const admin = authenticateCredentials("ADMIN@dispatch.local", "AdminDispatch!2026");
    expect(admin).toMatchObject({ Email: "admin@dispatch.local", Role: "Operations Admin" });

    const viewer = authenticateCredentials("viewer@dispatch.local", "ViewerDispatch!2026");
    expect(viewer).toMatchObject({ Email: "viewer@dispatch.local", Role: "Read-only Viewer" });

    expect(authenticateCredentials("admin@dispatch.local", "wrong-password")).toBeNull();
    expect(authenticateCredentials("nobody@dispatch.local", "AdminDispatch!2026")).toBeNull();
  });

  it("enforces role permissions for cancellation", () => {
    expect(hasPermission("Operations Admin", "dashboard:view")).toBe(true);
    expect(hasPermission("Operations Admin", "requests:cancel")).toBe(true);
    expect(hasPermission("Read-only Viewer", "dashboard:view")).toBe(true);
    expect(hasPermission("Read-only Viewer", "requests:read")).toBe(true);
    expect(hasPermission("Read-only Viewer", "requests:cancel")).toBe(false);
  });

  it("rejects tampered, expired, and revoked session tokens", async () => {
    const admin = authenticateCredentials("admin@dispatch.local", "AdminDispatch!2026")!;
    const now = 1_700_000_000_000;
    const created = await createSignedSession(admin, now, 60_000);

    expect(await verifyCookieSession(created.token, now + 10_000)).toMatchObject({
      ok: true,
      session: { User: { Email: "admin@dispatch.local", Role: "Operations Admin" } },
    });

    // Tampered signature must fail.
    const [id, exp, sig] = created.token.split(".");
    const tampered = `${id}.${exp}.${sig.slice(0, -2)}aa`;
    expect(await verifyCookieSession(tampered, now + 10_000)).toEqual({ ok: false, reason: "invalid" });

    // Expired token must report expired.
    expect(await verifyCookieSession(created.token, now + 60_001)).toEqual({ ok: false, reason: "expired" });

    // Revoked session cannot be replayed even before expiration timestamp.
    const second = await createSignedSession(admin, now, 60_000);
    const verifiedToken = await verifySessionToken(second.token, getSessionSecretBytes(), now);
    expect(verifiedToken.ok).toBe(true);
    if (verifiedToken.ok) {
      sessionStore.revoke(verifiedToken.sessionId);
    }
    expect(await verifyCookieSession(second.token, now + 1_000)).toEqual({ ok: false, reason: "invalid" });

    // Direct token signature check rejects unknown signing key.
    const foreign = await signSessionToken("session_1234567890123456", now + 60_000, new Uint8Array(32).fill(9));
    expect(await verifySessionToken(foreign, getSessionSecretBytes(), now)).toMatchObject({ ok: false, reason: "invalid" });
  });
});
