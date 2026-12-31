import { createRoadmap, expect, expectAccessible, expectNoSidewaysScroll, registerLearner, test } from "../support/app";

const PUBLIC_PAGES = ["/login", "/register", "/forgot-password", "/reset-password", "/reset-password#token", "/verify-email#token", "/no-such-page"];
const APP_PAGES = ["/dashboard", "/profile", "/profile/resume", "/onboarding?step=skills", "/assessment", "/roadmap", "/roadmap/revise", "/tasks", "/mentor", "/practice", "/analytics", "/settings"];
const PHONE = { width: 390, height: 800 };

const checkPages = async (page: Parameters<typeof expectAccessible>[0], paths: string[]) => {
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    await expectAccessible(page);
    await page.setViewportSize(PHONE);
    await expectNoSidewaysScroll(page);
    await expectAccessible(page);
    await page.setViewportSize({ width: 1280, height: 720 });
  }
};

test("public pages are accessible and fit a phone", async ({ page }) => {
  test.slow();
  await checkPages(page, PUBLIC_PAGES);
});

test("app pages are accessible and fit a phone", async ({ page }) => {
  test.slow();
  await registerLearner(page);
  await createRoadmap(page);
  await checkPages(page, APP_PAGES);
});

test("a phone reaches every page and logs out", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await registerLearner(page);
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await page.waitForURL("**/tasks");
  const menu = page.getByRole("dialog", { name: "Menu" });
  await page.getByRole("button", { name: "Menu" }).click();
  await expectAccessible(page);
  await menu.getByRole("link", { name: "Analytics" }).click();
  await page.waitForURL("**/analytics");
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "Menu" }).click();
  await menu.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL("**/login");
});

test("pages need a session", async ({ page }) => {
  for (const path of APP_PAGES) {
    await page.goto(path);
    expect(new URL(page.url()).pathname, path).toBe("/login");
  }
});

test("security headers are set, and injected scripts do not run", async ({ page, problems }) => {
  const response = await page.goto("/login");
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();

  const nonces = [headers["content-security-policy"], (await page.request.get("/login")).headers()["content-security-policy"]];
  expect(nonces[0]).not.toBe(nonces[1]);

  await page.route("**/login", async (route) => {
    const original = await route.fetch();
    const body = (await original.text()).replace("</body>", "<script>window.hacked = true</script></body>");
    await route.fulfill({ response: original, body });
  });
  await page.goto("/login");
  await expect.poll(() => problems).toEqual([expect.stringContaining("Executing inline script violates")]);
  problems.length = 0;
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
});
