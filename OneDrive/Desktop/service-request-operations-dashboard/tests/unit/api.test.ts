import { afterEach, describe, expect, it } from "vitest";
import { POST as login } from "../../app/api/auth/login/route";
import { POST as logout } from "../../app/api/auth/logout/route";
import { GET as me } from "../../app/api/auth/me/route";
import { GET as events } from "../../app/api/operations/events/route";
import { GET as snapshot } from "../../app/api/operations/snapshot/route";
import { GET as providers } from "../../app/api/providers/route";
import { GET as detail } from "../../app/api/requests/[id]/route";
import { POST as cancel } from "../../app/api/requests/[id]/cancel/route";
import { GET as list } from "../../app/api/requests/route";
import { GET as summary } from "../../app/api/requests/summary/route";
import { sessionStore } from "../../lib/auth/session-store";

const context = (id: string) => ({ params: Promise.resolve({ id }) });

async function signInAs(email: string, password: string): Promise<string> {
  const response = await login(new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ Email: email, Password: password }),
  }));
  expect(response.status).toBe(200);
  const setCookie = response.headers.get("set-cookie") ?? "";
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie.toLowerCase()).toContain("samesite=lax");
  return setCookie.split(";")[0];
}

afterEach(() => {
  sessionStore.clear();
});

describe("local API handlers", () => {
  it("rejects unauthenticated requests across all protected endpoints with 401", async () => {
    expect((await me(new Request("http://localhost/api/auth/me"))).status).toBe(401);
    expect((await list(new Request("http://localhost/api/requests"))).status).toBe(401);
    expect((await summary(new Request("http://localhost/api/requests/summary"))).status).toBe(401);
    expect((await detail(new Request("http://localhost/api/requests/SR-1001"), context("SR-1001"))).status).toBe(401);
    expect((await cancel(new Request("http://localhost/api/requests/SR-1001/cancel", { method: "POST" }), context("SR-1001"))).status).toBe(401);
    expect((await providers(new Request("http://localhost/api/providers"))).status).toBe(401);
    expect((await snapshot(new Request("http://localhost/api/operations/snapshot"))).status).toBe(401);
    expect((await events(new Request("http://localhost/api/operations/events?after=0"))).status).toBe(401);
  });

  it("rejects invalid login credentials and cross-site POST requests", async () => {
    const badLogin = await login(new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ Email: "admin@dispatch.local", Password: "wrong" }),
    }));
    expect(badLogin.status).toBe(401);

    const crossSite = await login(new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "cross-site",
        Origin: "https://evil.example",
      },
      body: JSON.stringify({ Email: "admin@dispatch.local", Password: "AdminDispatch!2026" }),
    }));
    expect(crossSite.status).toBe(403);
  });

  it("returns PascalCase pages and rejects invalid list parameters for authenticated users", async () => {
    const cookie = await signInAs("viewer@dispatch.local", "ViewerDispatch!2026");

    const meResponse = await me(new Request("http://localhost/api/auth/me", { headers: { Cookie: cookie } }));
    expect(meResponse.status).toBe(200);
    expect(await meResponse.json()).toMatchObject({ User: { Role: "Read-only Viewer" } });

    const response = await list(new Request("http://localhost/api/requests?status=Pending&page=1&pageSize=3", { headers: { Cookie: cookie } }));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ Page: 1, PageSize: 3, Total: 9, TotalPages: 3 });

    expect((await list(new Request("http://localhost/api/requests?sort=unknown", { headers: { Cookie: cookie } }))).status).toBe(400);
    expect((await events(new Request("http://localhost/api/operations/events?after=-1", { headers: { Cookie: cookie } }))).status).toBe(400);
  });

  it("forbids Read-only Viewer cancellation with 403 and enforces Admin cancellation + logout revocation", async () => {
    const viewerCookie = await signInAs("viewer@dispatch.local", "ViewerDispatch!2026");
    const forbidden = await cancel(
      new Request("http://localhost/api/requests/SR-1001/cancel", { method: "POST", headers: { Cookie: viewerCookie } }),
      context("SR-1001"),
    );
    expect(forbidden.status).toBe(403);

    const adminCookie = await signInAs("admin@dispatch.local", "AdminDispatch!2026");
    expect((await detail(new Request("http://localhost/api/requests/missing", { headers: { Cookie: adminCookie } }), context("missing"))).status).toBe(404);
    expect((await cancel(new Request("http://localhost/api/requests/missing/cancel", { method: "POST", headers: { Cookie: adminCookie } }), context("missing"))).status).toBe(404);
    expect((await cancel(new Request("http://localhost/api/requests/SR-1002/cancel", { method: "POST", headers: { Cookie: adminCookie } }), context("SR-1002"))).status).toBe(409);
    expect((await cancel(new Request("http://localhost/api/requests/SR-1001/cancel", { method: "POST", headers: { Cookie: adminCookie } }), context("SR-1001"))).status).toBe(200);
    expect((await cancel(new Request("http://localhost/api/requests/SR-1001/cancel", { method: "POST", headers: { Cookie: adminCookie } }), context("SR-1001"))).status).toBe(409);

    const logoutResponse = await logout(new Request("http://localhost/api/auth/logout", {
      method: "POST",
      headers: { Cookie: adminCookie },
    }));
    expect(logoutResponse.status).toBe(200);
    expect((await me(new Request("http://localhost/api/auth/me", { headers: { Cookie: adminCookie } }))).status).toBe(401);
  });
});
