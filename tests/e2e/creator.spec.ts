import { expect, type Page, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { postQuestion } from "../../supabase/functions/_shared/learning-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { enrol, smallCourse } from "../integration/learning-fixtures";
import { admin, person, testPorts } from "../integration/local";
import { check, signInAs } from "./review-helpers";

const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0)) await step(); });
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P26a-${name}-${test.info().project.name}.png`, fullPage: true });
};
async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  await check(page);
}

test("a creator sees their numbers and students, and answers a question", async ({ page, context }) => {
  test.setTimeout(90_000);
  const [creator, learner] = await Promise.all([person("creator", "Ravi Kumar"), person("user", "Meena Shah")]);
  const course = await smallCourse(creator.id);
  clean.push(course.remove, creator.removeRole);
  await enrol(learner.id, course.courseId);
  const asked = await admin.rpc("post_question", { p_user: learner.id, p_lesson: course.lessonId, p_thread: null, p_body: "Which colours should I start with?" });
  expect(asked.error).toBeNull();
  const handle = createHandler(postQuestion(admin), testPorts(["http://localhost:3111"]));
  await page.route("**/functions/v1/post-question", async (route) => {
    const request = route.request();
    const response = await handle(new Request(request.url(), { method: request.method(), headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  await signInAs(context, creator);
  await page.goto("/learn/settings");
  await page.getByRole("link", { name: "Creator home" }).click();

  const numbers = page.getByRole("region", { name: "Your numbers" });
  await expect(numbers).toContainText("Learners1");
  await expect(numbers).toContainText("Completed their course0%");
  const questions = page.getByRole("region", { name: "Questions waiting for an answer" });
  await expect(questions).toContainText("Which colours should I start with?");
  await expect(questions).toContainText("Meena");
  await settled(page);
  await shot(page, "home");
  await questions.getByLabel("Your reply").fill("Start with two: one dark, one light.");
  await questions.getByRole("button").click();
  await expect(questions.getByText("No questions are waiting.")).toBeVisible();

  const menu = page.getByRole("navigation", { name: "Main" });
  await menu.getByRole("link", { name: "Students" }).click();
  await expect(page.getByRole("heading", { name: "Meena", exact: true })).toBeVisible();
  for (const secret of [learner.email, "Shah", learner.id]) expect(await page.content()).not.toContain(secret);
  await page.getByLabel("Course").selectOption({ label: "Video test course" });
  await expect(page.getByRole("heading", { name: "Meena", exact: true })).toBeVisible();
  await settled(page);
  await shot(page, "students");

  await menu.getByRole("link", { name: "Profile" }).click();
  const address = page.getByLabel("Address of your page");
  await address.fill("Ravi Kumar");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Use 2 to 120 small letters, digits and single hyphens.")).toBeVisible();
  await settled(page);
  await shot(page, "profile");
  const slug = `ravi-${randomUUID().slice(0, 8)}`;
  await address.fill(slug);
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByRole("dialog")).toContainText(`/creators/${slug}`);
  await settled(page);
  await page.getByRole("button", { name: "Yes, use this address" }).click();
  await page.getByRole("link", { name: "Open your page" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ravi Kumar" })).toBeVisible();
});

test("changing an id reveals nothing of another creator, and a learner has no creator pages", async ({ browser }) => {
  const [creator, other, learner] = await Promise.all([person("creator", "Ravi Kumar"), person("creator", "Sunita Rao"), person("user", "Meena Shah")]);
  const course = await smallCourse(creator.id);
  clean.push(course.remove, creator.removeRole, other.removeRole);
  await enrol(learner.id, course.courseId);
  const use = { baseURL: "http://localhost:3111", viewport: test.info().project.use.viewport, colorScheme: test.info().project.use.colorScheme };

  expect((await other.client.rpc("creator_students", { p_course: course.courseId })).data).toEqual({ total: 0, rows: [] });
  const theirs = await browser.newContext(use);
  await signInAs(theirs, other);
  const page = await theirs.newPage();
  await page.goto("/creator");
  await expect(page.getByRole("heading", { name: "You have no courses yet" })).toBeVisible();
  await settled(page);
  await page.goto(`/creator/courses/${course.courseId}`);
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByText("Video test course")).toHaveCount(0);
  await page.goto("/creator/students");
  await expect(page.getByText("No students yet.")).toBeVisible();
  await theirs.close();

  const learners = await browser.newContext(use);
  await signInAs(learners, learner);
  const closed = await learners.newPage();
  for (const path of ["/creator", "/creator/students", "/creator/profile"]) {
    await closed.goto(path);
    await expect(closed.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(closed.getByRole("navigation", { name: "Main" })).toHaveCount(0);
    await expect(closed.getByText("Students")).toHaveCount(0);
  }
  await learners.close();
});
