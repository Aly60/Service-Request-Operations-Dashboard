import { expect, test, type Page } from "@playwright/test";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Service operations" })).toBeVisible();
}

test("protects dashboard route and rejects invalid credentials", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("heading", { name: "Sign in to Dispatch Console" })).toBeVisible();

  await page.getByLabel("Work email").fill("admin@dispatch.local");
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password." })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("enforces Read-only Viewer permissions in UI and API", async ({ page }) => {
  await signIn(page, "viewer@dispatch.local", "ViewerDispatch!2026");
  await expect(page.getByText("Read-only Viewer")).toBeVisible();

  await page.getByRole("button", { name: "SR-1001" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Read-only access: only an Operations Admin can cancel pending requests.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel request" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close request details" }).click();

  const apiResult = await page.request.post("/api/requests/SR-1001/cancel");
  expect(apiResult.status()).toBe(403);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login\?reason=signed_out/);
  await expect(page.getByText("You have been signed out.")).toBeVisible();
});

test("signs in as Admin, filters/paginates queue, cancels a request, and signs out", async ({ page }, testInfo) => {
  await signIn(page, "admin@dispatch.local", "AdminDispatch!2026");
  await expect(page.getByText("Operations Admin")).toBeVisible();
  await expect(page.getByRole("button", { name: "SR-1001" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Select Cedar Transport" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("desktop.png"), fullPage: true });

  await page.getByLabel("Filter by status").selectOption("Pending");
  await expect(page.getByText("9 requests")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Request ID" }).click();
  await expect(page.locator("tbody tr").first().getByRole("button", { name: "SR-1001" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search requests" }).fill("SR-1001");
  await expect(page.getByRole("button", { name: "SR-1001" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search requests" }).fill("no-such-request");
  await expect(page.getByText("No matching requests.", { exact: false })).toBeVisible();

  await page.getByRole("searchbox", { name: "Search requests" }).fill("");
  await page.getByLabel("Filter by status").selectOption("All");
  await page.getByRole("button", { name: "SR-1001" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Pickup coordinates")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel request" }).click();
  await dialog.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(dialog.getByText("Request cancelled.")).toBeVisible();
  await dialog.getByRole("button", { name: "Close request details" }).click();
  await expect(dialog).not.toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login\?reason=signed_out/);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
});

test("recovers from a list failure", async ({ page }) => {
  await signIn(page, "viewer@dispatch.local", "ViewerDispatch!2026");
  let failing = true;
  await page.route(/\/api\/requests\?/, async route => {
    if (failing) await route.fulfill({ status: 503, json: { Message: "Temporarily unavailable." } });
    else await route.continue();
  });
  await page.getByLabel("Filter by status").selectOption("Pending");
  await expect(page.getByRole("alert").filter({ hasText: "Temporarily unavailable." })).toBeVisible();
  failing = false;
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("button", { name: "SR-1005" })).toBeVisible();
});

test("supports a narrow viewport and keyboard-operated details and map selection", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "viewer@dispatch.local", "ViewerDispatch!2026");
  const request = page.getByRole("button", { name: "SR-1005" });
  await expect(request).toBeVisible();
  await request.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).not.toBeVisible();
  const marker = page.getByRole("button", { name: "Select Cedar Transport" });
  await expect(marker).toBeVisible();
  await marker.click();
  await expect(marker).toHaveAttribute("aria-pressed", "true");
});

test("shows loading and retries a failed cancellation", async ({ page }) => {
  await signIn(page, "admin@dispatch.local", "AdminDispatch!2026");
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/api\/requests\?/, async route => { await gate; await route.continue(); });
  let failCancellation = true;
  await page.route(/\/api\/requests\/SR-1005\/cancel$/, async route => {
    if (failCancellation) await route.fulfill({ status: 503, json: { Message: "Please try again." } });
    else await route.continue();
  });
  await page.reload();
  await expect(page.getByText("Loading requests…")).toBeVisible();
  release();
  await page.getByRole("button", { name: "SR-1005" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel request" }).click();
  await dialog.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Please try again.");
  failCancellation = false;
  await dialog.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(dialog.getByText("Request cancelled.")).toBeVisible();
});

test("redirects to login with an alert when a session expires mid-session", async ({ page }) => {
  await signIn(page, "admin@dispatch.local", "AdminDispatch!2026");
  await expect(page.getByText("Live connection")).toBeVisible();
  await page.route(/\/api\/operations\/events/, async route => {
    await route.fulfill({ status: 401, json: { Message: "Session expired. Please sign in again." } });
  });

  await expect(page).toHaveURL(/\/login\?reason=expired/, { timeout: 15_000 });
  await expect(page.getByRole("alert").filter({ hasText: "Your session has expired." })).toBeVisible();
});
