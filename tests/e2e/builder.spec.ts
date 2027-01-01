import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { saveCourseDraft, submitCourse } from "../../supabase/functions/_shared/course-actions.ts";
import { getFile } from "../../supabase/functions/_shared/file-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { completeUpload, createUpload } from "../../supabase/functions/_shared/video-actions.ts";
import { picture } from "../file-samples";
import { admin, person, testPorts } from "../integration/local";

const ORIGIN = "http://localhost:3111";
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0).reverse()) await step(); });

async function check(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  // A button that has just been enabled is still fading in, see MISTAKES #12.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
}

async function open(page: Page) {
  const creator = await person("creator");
  clean.push(creator.removeRole, () => admin.from("courses").update({ deleted_at: new Date().toISOString() }).eq("creator_id", creator.id));
  const actions = [["save-course-draft", saveCourseDraft(admin)], ["submit-course", submitCourse(admin)], ["create-upload", createUpload(admin, null)], ["complete-upload", completeUpload(admin, null)], ["get-file", getFile(admin)]] as const;
  for (const [name, action] of actions) {
    const handle = createHandler(action as Parameters<typeof createHandler>[0], testPorts([ORIGIN]));
    await page.route(`**/functions/v1/${name}`, async (route) => {
      const request = route.request();
      const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
    });
  }
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: creator.email });
  await page.goto(`/confirm?type=email&token_hash=${link.data.properties!.hashed_token}`);
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Learning", exact: true })).toBeVisible();
  await page.goto("/creator/courses");
  return creator;
}

const saved = (page: Page) => expect(page.getByText("All changes saved")).toBeVisible({ timeout: 10_000 });
const next = (page: Page) => page.getByRole("button", { name: "Next" }).click();

test("a creator builds a course, reorders it and sends it for review", async ({ page }) => {
  test.slow();
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => { if (message.text().includes("Content Security Policy")) problems.push(message.text()); });
  const creator = await open(page);
  await expect(page.getByText("No courses yet")).toBeVisible();
  await page.getByLabel("New course title").fill("Drawing for complete beginners");
  await page.getByRole("button", { name: "Create course" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Drawing for complete beginners" })).toBeVisible();

  await page.getByLabel("Category").selectOption({ index: 1 });
  await page.getByLabel("What learners will be able to do").fill("Draw a cube\nShade it");
  await saved(page);
  await page.locator("input[type=file]").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from(picture(1280, 720)) });
  await expect(page.getByText("Thumbnail added")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("img", { name: "Thumbnail of Drawing for complete beginners" })).toHaveJSProperty("naturalWidth", 1280);
  await check(page);

  await next(page);
  await page.getByRole("button", { name: "Add section" }).click();
  await page.getByRole("button", { name: "Add lesson" }).click();
  await page.getByRole("button", { name: "Add lesson" }).click();
  await page.getByLabel("Title of lesson 1.1").fill("Lines");
  await page.getByLabel("Title of lesson 1.2").fill("Shapes");
  await page.getByLabel("Type of lesson 1.1").selectOption("article");
  await page.getByLabel("Type of lesson 1.2").selectOption("article");
  await page.getByRole("button", { name: "Move Shapes up" }).click();
  await expect(page.getByLabel("Title of lesson 1.1")).toHaveValue("Shapes");
  {
    // Both ends of the drag must be on screen, as they are for someone dragging.
    await page.getByTestId("drag").nth(1).evaluate((handle) => handle.scrollIntoView({ block: "start" }));
    await page.getByTestId("drag").nth(1).dragTo(page.getByRole("listitem").filter({ has: page.getByLabel("Title of lesson 1.2") }));
    await expect(page.getByLabel("Title of lesson 1.1")).toHaveValue("Lines");
    await page.getByRole("button", { name: "Move Lines down" }).click();
  }
  await saved(page);
  await check(page);

  await next(page);
  await page.getByLabel("Text of Shapes").fill("A circle, a square and a triangle.");
  await page.getByLabel("Text of Lines").fill("Draw ten straight lines.");
  await next(page);
  await page.getByLabel("Price in rupees").fill("0.5");
  await expect(page.getByText("Not saved: enter 0 or at least 1 rupee", { exact: false })).toBeVisible();
  await page.getByLabel("Price in rupees").fill("499");
  await saved(page);
  await check(page);

  // Everything is still there after a reload.
  await page.reload();
  await next(page);
  await expect(page.getByLabel("Title of lesson 1.1")).toHaveValue("Shapes");
  await expect(page.getByLabel("Title of lesson 1.2")).toHaveValue("Lines");
  for (let step = 0; step < 3; step += 1) await next(page);
  await expect(page.getByText("₹499")).toBeVisible();
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P10a-builder.png`, fullPage: true });
  const submit = page.getByRole("button", { name: "Submit for review" });
  const daysAgo = (days: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(Date.now() - days * 86_400_000);
  await page.getByLabel("I have the right to use everything").check();
  await page.getByLabel("The course promises no guaranteed results").check();
  await page.getByLabel("Was any material made with AI?").selectOption("Yes");
  await expect(submit).toBeDisabled();
  await page.getByLabel("Is it about finance, health or law?").selectOption("Finance");
  await expect(submit).toBeDisabled();
  await page.getByLabel("Does it show share prices?").selectOption("Yes");
  await page.getByLabel("Date of the newest share price shown").fill(daysAgo(5));
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P22a-declare.png`, fullPage: true });
  await submit.click();
  await expect(page.getByText("Share prices must be at least 30 days old", { exact: false })).toBeVisible();
  await page.getByLabel("Date of the newest share price shown").fill(daysAgo(45));
  await submit.click();
  await expect(page.getByRole("heading", { name: "Sent for review" })).toBeVisible();
  await check(page);

  const version = await admin.from("course_versions").select("status, price_paise, uses_ai, price_data_until, courses!course_versions_course_id_fkey!inner(creator_id)").eq("courses.creator_id", creator.id);
  expect(version.data).toMatchObject([{ status: "submitted", price_paise: 49900, uses_ai: true, price_data_until: daysAgo(45) }]);
  expect(problems).toEqual([]);
});
