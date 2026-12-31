import { PDFDocument, StandardFonts } from "pdf-lib";
import type { Page } from "@playwright/test";
import { expect, expectAccessible, groqRequests, register, test } from "../support/app";

const createResume = async (): Promise<Buffer> => {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const page = document.addPage();
  const lines = ["Test Learner", "private.person@example.com | +91 98765 43210", "Full Stack Developer, Analytical Engines Ltd, 2022 to 2026", "Built invoice screens in React and TypeScript, with Node.js and PostgreSQL"];
  lines.forEach((text, row) => page.drawText(text, { x: 40, y: 780 - row * 18, size: 11, font }));
  return Buffer.from(await document.save());
};

const saveStep = async (page: Page, nextHeading: string) => {
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByRole("heading", { name: nextHeading, level: 1 })).toBeVisible();
};

test("onboarding from a resume to a measured skill gap", async ({ page }) => {
  await register(page);
  await page.goto("/onboarding");
  const upload = page.getByLabel("Resume PDF");
  await upload.setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: Buffer.from("not a pdf") });
  await expect(page.getByText("isn't a PDF")).toBeVisible();
  await upload.setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: await createResume() });
  await page.getByRole("button", { name: "Analyse with AI" }).click();
  await expect(page.getByText("AI read these details")).toBeVisible();
  expect(await groqRequests()).not.toMatch(/private\.person|98765/);
  await page.getByRole("button", { name: "Add to my profile" }).click();

  await expect(page.getByRole("textbox", { name: "Current role" })).toHaveValue("Full Stack Developer");
  await saveStep(page, "Your skills");
  await page.getByLabel("React", { exact: true }).selectOption({ label: "Advanced" });
  await saveStep(page, "Your projects");
  await expect(page.getByLabel("Name")).toHaveValue("Invoice generator");
  await saveStep(page, "Your goal");
  await page.getByLabel("Closest role").selectOption({ label: "AI Full Stack Engineer" });
  await page.getByLabel("Target salary in LPA").fill("15");
  await page.getByLabel("Least hours a day").fill("4");
  await page.getByLabel("Most hours a day").fill("5");
  await page.getByRole("button", { name: "Save and finish" }).click();
  await page.waitForURL("**/assessment");

  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("checkbox", { name: "React", exact: true }).check();
  await page.getByRole("checkbox", { name: /written and coding/ }).check();
  await page.getByRole("button", { name: "Start assessment" }).click();
  await expect(page.getByText("Question 1 of 4")).toBeVisible();
  await page.getByRole("radio").first().check();
  await expect(page.getByText("All answers saved")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Question 2 of 4")).toBeVisible();
  for (const question of [2, 3]) {
    await expect(page.getByText(`Question ${question} of 4`)).toBeVisible();
    await page.getByRole("button", { name: "I don't know, skip" }).click();
  }
  await page.getByRole("textbox").fill("I would profile the page first.");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Submit assessment" }).click();
  await expect(page.getByRole("heading", { name: "Assessment results" })).toBeVisible();
  await page.locator("details").last().locator("summary").click();
  await expect(page.getByText("Say why size matters.")).toBeVisible();
  await expectAccessible(page);

  await page.goto("/dashboard");
  const goal = page.getByRole("region", { name: "Your career goal" });
  await expect(goal.getByRole("heading", { name: "AI Full Stack Engineer" })).toBeVisible();
  await expect(goal.getByText("₹15 LPA")).toBeVisible();
});
