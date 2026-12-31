import { expect, linkFromEmail, newAccount, PASSWORD, register, test } from "../support/app";

test("register, verify the email, reset the password and log in again", async ({ page }) => {
  const account = newAccount();
  await page.goto("/register");
  await page.getByLabel("Full name").fill(account.name);
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL("**/onboarding");

  await page.goto(await linkFromEmail(account.email, "Verify"));
  await page.getByRole("button", { name: "Verify email" }).click();
  await expect(page.getByRole("status")).toHaveText("Your email address is verified.");
  await page.goto("/settings");
  await expect(page.getByText("Verified. You can use it")).toBeVisible();

  await page.getByRole("button", { name: /, account$/ }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL("**/login");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  // Both pages have an Email field, so typing too early would fill the wrong one.
  await page.waitForURL("**/forgot-password");
  await page.getByLabel("Email").fill(account.email);
  await page.getByRole("button", { name: "Send link" }).click();
  await expect(page.getByRole("status")).toContainText(`If ${account.email} has an account`);

  const link = await linkFromEmail(account.email, "Reset");
  await page.goto(link);
  await page.getByLabel("New password").fill("a different password");
  await page.getByRole("button", { name: "Save password" }).click();
  await page.waitForURL("**/dashboard");

  await page.goto("/settings");
  await page.getByRole("button", { name: /, account$/ }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL("**/login");
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(account.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("don't match an account");
  await page.getByLabel("Password").fill("a different password");
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard");

  await page.goto("about:blank");
  await page.goto(link);
  await page.getByLabel("New password").fill("one more password");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByRole("link", { name: "Request a new link" })).toBeVisible();
});

test("change the password, then delete the account", async ({ page, browser }) => {
  const account = await register(page);
  const phone = await browser.newContext();
  await phone.request.post("/api/v1/auth/login", { data: { email: account.email, password: PASSWORD } });
  expect((await phone.request.get("/api/v1/auth/me")).status()).toBe(200);

  await page.goto("/settings");
  await page.getByLabel("Current password").fill("not my password");
  await page.getByLabel("New password").fill("a different password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("That's not your current password.")).toBeVisible();
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Your other devices were signed out.")).toBeVisible();
  expect((await phone.request.get("/api/v1/auth/me")).status()).toBe(401);
  await phone.close();

  await page.getByRole("button", { name: "Delete account…" }).click();
  await page.getByLabel("Password", { exact: true }).fill("a different password");
  await page.getByRole("button", { name: "Delete my account for good" }).click();
  await page.waitForURL("**/register");
  await page.goto("/dashboard");
  await page.waitForURL("**/login");
});
