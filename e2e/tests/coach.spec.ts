import type { Page } from "@playwright/test";
import { callApi, createRoadmap, expect, expectAccessible, expectNoSidewaysScroll, groqRequests, registerLearner, test } from "../support/app";
import { LIMIT_MESSAGE } from "../support/ai-answers";

const LAST_LINE = "Why compare angles?";

const takeQuizBadly = async (page: Page, skill: string) => {
  await page.goto(`/practice?skill=${skill}`);
  await page.getByRole("button", { name: "Start practice" }).click();
  await page.waitForURL(/practice\/[0-9a-f-]{36}/);
  for (let number = 1; number <= 5; number++) {
    await expect(page.getByText(`Question ${number} of 5`)).toBeVisible();
    if (number <= 3) await page.getByRole("radio", { name: /Deletes the text/ }).check();
    else await page.getByRole("main").getByRole("textbox").fill("Overlap keeps sentences whole.");
    await page.getByRole("button", { name: "Next" }).click();
  }
  await page.getByRole("button", { name: "Submit quiz" }).click();
  await expect(page.getByText("Revise these topics")).toBeVisible();
};

test("the mentor streams, saves and never runs what the AI writes", async ({ page }) => {
  const { email } = await registerLearner(page);
  const outside: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith("http://localhost")) outside.push(request.url());
  });
  await page.goto("/mentor");
  await page.getByLabel("Message").fill("How does vector search work?");
  await page.getByLabel("Message").press("Enter");
  await expect(page.getByText(/Vectors turn meaning/)).toBeVisible();
  await expect(page.getByText(LAST_LINE)).toBeHidden();
  await page.waitForURL(/mentor\/[0-9a-f-]{36}/);
  await page.reload();
  await expect(page.getByText(LAST_LINE)).toBeVisible();
  await expect(page.locator("[role=log] img, [role=log] script")).toHaveCount(0);
  expect(await page.evaluate(() => "hacked" in window)).toBe(false);
  expect(outside).toEqual([]);
  await expectAccessible(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await expectNoSidewaysScroll(page);
  expect(await groqRequests()).not.toContain(email);

  await page.getByRole("button", { name: "Delete conversation" }).click();
  await page.getByRole("button", { name: "Delete for good?" }).click();
  await page.waitForURL("**/mentor");
});

test("poor practice leads to a change the user can accept", async ({ page }) => {
  await registerLearner(page);
  await createRoadmap(page);
  type Task = { id: string; date: string; skills: { slug: string }[] };
  const tasks = (await callApi<{ tasks: Task[] }>(page, "GET", "/tasks?view=upcoming")).tasks;
  const skill = tasks.find(({ skills }) => skills.length === 1)?.skills[0]?.slug ?? "";
  expect(skill).not.toBe("");
  await takeQuizBadly(page, skill);
  await expectAccessible(page);
  await takeQuizBadly(page, skill);

  // With the planned sessions finished, the roadmap no longer covers the skill.
  const today = (await callApi<{ tasks: Task[] }>(page, "GET", "/tasks/today")).tasks;
  for (const task of [...today, ...tasks].filter(({ skills }) => skills.some(({ slug }) => slug === skill))) {
    await callApi(page, "PATCH", `/tasks/${task.id}/status`, { status: "DONE" });
  }
  await page.goto("/dashboard");
  await expect(page.getByText(/^Add "/).first()).toBeVisible();
  await page.getByRole("button", { name: "Change my roadmap" }).first().click();
  await expect(async () => {
    const { plans } = await callApi<{ plans: { status: string }[] }>(page, "GET", "/study-plans");
    expect(plans.map(({ status }) => status)).toEqual(["ACTIVE", "ARCHIVED"]);
  }).toPass();
});

test("a usage limit is explained and the question is kept", async ({ page }) => {
  await registerLearner(page);
  await page.goto("/mentor");
  await page.getByLabel("Message").fill(LIMIT_MESSAGE);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("limit");
  await expect(page.getByLabel("Message")).toHaveValue(LIMIT_MESSAGE);
});
