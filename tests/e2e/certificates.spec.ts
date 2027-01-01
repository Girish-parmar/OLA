import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { moderatePost, revokeCertificate, verifyCertificate } from "../../supabase/functions/_shared/certificate-actions.ts";
import { saveProgress } from "../../supabase/functions/_shared/learning-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { enrol, smallCourse } from "../integration/learning-fixtures";
import { admin, person, testPorts } from "../integration/local";
import { check, signInAs } from "./review-helpers";

const ports = testPorts(["http://localhost:3111"]);
const handlers = {
  "verify-certificate": createHandler(verifyCertificate(admin), ports), "revoke-certificate": createHandler(revokeCertificate(admin), ports),
  "moderate-post": createHandler(moderatePost(admin), ports), "save-progress": createHandler(saveProgress(admin), ports),
};
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0)) await step(); });

async function open(context: BrowserContext, one: Parameters<typeof signInAs>[1] | null): Promise<Page> {
  if (one) await signInAs(context, one);
  const page = await context.newPage();
  await page.route("**/functions/v1/*", async (route) => {
    const request = route.request();
    const handle = handlers[request.url().split("/").at(-1) as keyof typeof handlers];
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  return page;
}
async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  await check(page);
}
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P12a-${name}-${test.info().project.name}.png`, fullPage: true });
};
const save = (user: string, lesson: string) => admin.rpc("save_progress", { p_user: user, p_lesson: lesson, p_position: 0, p_ranges: [], p_complete: true });
/** A learner who still has the reading lesson to do. */
async function almostDone() {
  const [creator, learner] = await Promise.all([person("creator", "Ravi Kumar"), person("user", "Meena Shah")]);
  const course = await smallCourse(creator.id);
  clean.push(course.remove, creator.removeRole);
  await enrol(learner.id, course.courseId);
  const state = (await learner.client.rpc("learning_state", { p_slug: course.slug })).data as { lessons: { id: string }[] };
  const reading = state.lessons.find(({ id }) => id !== course.lessonId)!.id;
  expect((await save(learner.id, course.lessonId)).error).toBeNull();
  return { course, learner, reading };
}

test("a learner finishes, anyone checks the certificate, and staff revoke it", async ({ context, browser }) => {
  test.setTimeout(90_000);
  const options = { baseURL: "http://localhost:3111", viewport: test.info().project.use.viewport, colorScheme: test.info().project.use.colorScheme };
  const { course, learner, reading } = await almostDone();
  const page = await open(context, learner);
  await page.goto("/learn/certificates");
  await expect(page.getByText("You have no certificates yet.")).toBeVisible();
  await page.goto(`/learn/${course.slug}/${reading}`);
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await page.getByRole("link", { name: "See your certificate" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Certificate of completion" })).toBeVisible();
  await expect(page.getByText("Meena Shah")).toBeVisible();
  await expect(page.getByRole("img", { name: /^QR code/ })).toBeVisible();
  const code = page.url().split("/").at(-1)!;
  await expect(page.getByText(code, { exact: true })).toBeVisible();
  await settled(page);
  await shot(page, "certificate");
  // On paper the words are dark, also for people who use the dark theme.
  await page.emulateMedia({ media: "print" });
  expect(await page.getByText("Meena Shah").evaluate((element) => getComputedStyle(element).color)).toBe("rgb(22, 33, 31)");
  await expect(page.getByRole("button", { name: "Copy link" })).toBeHidden();
  await page.emulateMedia({ media: null });
  if (process.env.SHOTS && test.info().project.name === "phone-dark") await page.pdf({ path: `${process.env.SHOTS}/P12a.pdf`, format: "A4", printBackground: false });

  const other = await browser.newContext(options);
  const employer = await open(other, null);
  await employer.goto("/");
  await employer.getByRole("contentinfo").getByRole("link", { name: "Verify certificate" }).click();
  await employer.getByLabel("Certificate code").fill("7K2QF");
  await employer.getByRole("button", { name: "Check" }).click();
  await expect(employer.getByText("A code has 20 letters and digits. Check it and try again.")).toBeVisible();
  await settled(employer);
  await employer.getByLabel("Certificate code").fill(code.toLowerCase().replaceAll("-", " "));
  await employer.getByRole("button", { name: "Check" }).click();
  await expect(employer.getByRole("heading", { name: "This certificate is real" })).toBeVisible();
  await expect(employer.getByText("Meena Shah")).toBeVisible();
  await expect(employer.getByRole("button", { name: /^Revoke/ })).toHaveCount(0);
  await settled(employer);
  await shot(employer, "check");

  const office = await browser.newContext(options);
  const staff = await person("admin");
  clean.push(staff.removeRole);
  const desk = await open(office, staff);
  await desk.goto(`/verify/${code}`);
  await desk.getByRole("button", { name: "Revoke: Meena Shah" }).click();
  await settled(desk);
  await desk.getByLabel("Reason").fill("Someone else took the course");
  await desk.getByRole("button", { name: "Revoke", exact: true }).click();
  await expect(desk.getByRole("heading", { name: "This certificate is not valid any more" })).toBeVisible();
  await office.close();

  await employer.reload();
  await expect(employer.getByRole("heading", { name: "This certificate is not valid any more" })).toBeVisible();
  await expect(employer.getByText("Someone else took the course")).toHaveCount(0);
  await settled(employer);
  await employer.goto("/verify/00000-00000-00000-00000");
  await expect(employer.getByRole("heading", { name: "No certificate has this code" })).toBeVisible();
  await settled(employer);
  await other.close();

  await page.reload();
  await expect(page.getByText("Reason: Someone else took the course")).toBeVisible();
  await settled(page);
  await page.getByRole("main").getByRole("link", { name: "My certificates" }).click();
  await expect(page.getByText("Revoked")).toBeVisible();
  await settled(page);
});

test("staff hide a review and a question, and bring one back", async ({ context }) => {
  const { course, learner, reading } = await almostDone();
  const words = `Rude words ${course.slug}`;
  expect((await admin.rpc("submit_review", { p_user: learner.id, p_course: course.courseId, p_rating: 1, p_body: words })).error).toBeNull();
  expect((await admin.rpc("post_question", { p_user: learner.id, p_lesson: reading, p_thread: null, p_body: "My number is private" })).error).toBeNull();
  const staff = await person("admin");
  clean.push(staff.removeRole);
  const page = await open(context, staff);
  await page.goto("/admin/legal");
  await page.getByRole("tab", { name: "Reviews" }).click();
  const review = page.getByRole("listitem").filter({ hasText: words });
  await review.getByRole("button", { name: /^Hide/ }).click();
  await page.getByLabel("Reason").fill("Rude words used");
  await page.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(review).toHaveCount(0);
  await page.getByLabel("Show", { exact: true }).selectOption("hidden");
  await expect(review).toContainText("Hidden because: Rude words used");
  await settled(page);
  await shot(page, "reviews");

  await page.goto(`/learn/${course.slug}/${reading}`);
  const question = page.getByRole("listitem").filter({ hasText: "My number is private" });
  await question.getByRole("button", { name: /^Hide/ }).click();
  await page.getByLabel("Reason").fill("Private details inside");
  await page.getByRole("button", { name: "Hide", exact: true }).click();
  await expect(question.getByText("Hidden", { exact: true })).toBeVisible();
  const read = async () => ((await learner.client.rpc("lesson_questions", { p_lesson: reading })).data as { total: number }).total;
  await expect.poll(read).toBe(0);
  await settled(page);
  await question.getByRole("button", { name: /^Show again/ }).click();
  await page.getByLabel("Reason").fill("The number was made up");
  await page.getByRole("button", { name: "Show again", exact: true }).click();
  await expect(question.getByText("Hidden", { exact: true })).toHaveCount(0);
  await expect.poll(read).toBe(1);
});
