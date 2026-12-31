import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";
import { CONTROL_URL } from "./config";
import type { Mail } from "./stand-ins";

export const PASSWORD = "correct horse battery";
export type Account = { name: string; email: string; password: string };
export const newAccount = (): Account => ({ name: "Test Learner", email: `${randomUUID()}@example.com`, password: PASSWORD });

type Fixtures = { problems: string[] };

/** Fails a test on any script error or blocked resource, even when the page looks right. */
export const test = base.extend<Fixtures>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(error.message));
      // Expected API errors, such as a wrong password, are logged by the browser as failed resources.
      page.on("console", (message) => {
        if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) problems.push(message.text());
      });
      await use(problems);
      expect(problems, "script errors and blocked resources").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Calls the API with the browser's own session. */
export const callApi = async <T>(page: Page, method: "GET" | "POST" | "PUT" | "PATCH", path: string, data?: unknown): Promise<T> => {
  const response = await page.request.fetch(`/api/v1${path}`, { method, data });
  if (!response.ok()) throw new Error(`${method} ${path} answered ${response.status()}: ${await response.text()}`);
  return (response.status() === 204 ? undefined : await response.json()) as T;
};

export const register = async (page: Page): Promise<Account> => {
  const account = newAccount();
  await callApi(page, "POST", "/auth/register", { fullName: account.name, email: account.email, password: account.password });
  await callApi(page, "PATCH", "/auth/me", { timeZone: "Asia/Kolkata" });
  return account;
};

type Catalogue = { skills: { id: string; slug: string }[] };
type Roles = { targetRoles: { id: string }[] };

/** An account that has finished onboarding with a two-week goal. */
export const registerLearner = async (page: Page): Promise<Account> => {
  const account = await register(page);
  const { user } = await callApi<{ user: { today: string } }>(page, "GET", "/auth/me");
  const { skills } = await callApi<Catalogue>(page, "GET", "/skills");
  const { targetRoles } = await callApi<Roles>(page, "GET", "/target-roles");
  const ratings = skills.filter(({ slug }) => ["javascript", "react", "nodejs"].includes(slug)).map(({ id }) => ({ skillId: id, selfRating: "ADVANCED" }));
  await callApi(page, "PUT", "/skills/me", { skills: ratings, otherSkills: [] });
  await callApi(page, "PUT", "/career-profile", {
    personal: { fullName: account.name, currentRole: "Full Stack Developer", yearsExperience: 4, currentSalary: 900_000 },
    objective: {
      targetRoleId: targetRoles[0]?.id, targetTitle: "AI Full Stack Engineer", targetSalary: 1_500_000, startDate: user.today, durationDays: 14,
      dailyMinutesMin: 240, dailyMinutesMax: 300,
    },
  });
  await callApi(page, "POST", "/career-profile/complete");
  return account;
};

export const createRoadmap = async (page: Page): Promise<void> => {
  await page.goto("/roadmap");
  await page.getByRole("button", { name: "Create roadmap" }).click();
  await expect(page.getByText("2 weeks to AI Full Stack Engineer")).toBeVisible({ timeout: 30_000 });
};

/** The link in the newest matching email. */
export const linkFromEmail = async (to: string, subject: string): Promise<string> => {
  let link = "";
  await expect(async () => {
    const mails = (await (await fetch(`${CONTROL_URL}/mails`)).json()) as Mail[];
    const mail = mails.findLast((entry) => entry.to.includes(to) && entry.subject.includes(subject));
    link = /https?:\/\/\S+#\S+/.exec(mail?.text ?? "")?.[0] ?? "";
    expect(link).not.toBe("");
  }).toPass({ timeout: 10_000 });
  return link;
};

export const groqRequests = async (): Promise<string> => (await fetch(`${CONTROL_URL}/groq-requests`)).text();

export const expectAccessible = async (page: Page): Promise<void> => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`), page.url()).toEqual([]);
};

export const expectNoSidewaysScroll = async (page: Page): Promise<void> => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), page.url()).toBeLessThanOrEqual(0);
};
