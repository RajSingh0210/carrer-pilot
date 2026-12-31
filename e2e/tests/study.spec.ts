import { callApi, createRoadmap, expect, expectAccessible, registerLearner, test } from "../support/app";

test("create a roadmap and study for a day", async ({ page }) => {
  await registerLearner(page);
  await createRoadmap(page);

  await page.goto("/tasks");
  const tasks = page.getByRole("checkbox", { name: /^Done:/ });
  await expect(tasks.first()).toBeVisible();
  await page.getByRole("button", { name: "Start timer", exact: true }).first().click();
  await expect(page.getByRole("timer")).toContainText(/0:00:0[1-9]/);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
  await tasks.first().click();
  await expect(page.getByRole("timer")).toBeHidden();
  await expect(tasks.first()).toBeChecked();

  await page.getByLabel("What did you study today?").fill("PostgreSQL indexes");
  await page.getByLabel(/How confident/).selectOption({ label: "Fairly" });
  await page.getByRole("button", { name: "Save check-in" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.goto("/analytics");
  await expect(page.locator("figure").first()).toBeVisible();
  await page.goto("/roadmap");
  await page.getByRole("link", { name: "Open week 1" }).click();
  await expect(page.getByRole("heading", { name: "Week 1 of 2" })).toBeVisible();
  await expectAccessible(page);
});

test("rewriting a week makes a new version and keeps the old one", async ({ page }) => {
  await registerLearner(page);
  await createRoadmap(page);
  await page.getByRole("link", { name: "Week 2" }).click();
  await page.getByLabel("What should change?").fill("Make it harder");
  await page.getByRole("button", { name: "Rewrite week 2" }).click();
  await page.waitForURL("**/roadmap");
  await expect(page.getByRole("listitem").filter({ hasText: "Version 2" }).getByText("In use")).toBeVisible({ timeout: 30_000 });
  const { plans } = await callApi<{ plans: { version: number; status: string }[] }>(page, "GET", "/study-plans");
  expect(plans.map(({ version, status }) => [version, status])).toEqual([[2, "ACTIVE"], [1, "ARCHIVED"]]);
});
