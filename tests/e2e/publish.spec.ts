import { expect, test } from "@playwright/test";
import { admin, person, visitor } from "../integration/local";
import { check, connectReview, sentCourse, signInAs, tickAll } from "./review-helpers";

const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0).reverse()) await step(); });

test("a course is public only after it is approved and published", async ({ page, context }) => {
  const [creator, boss] = await Promise.all([person("creator"), person("admin")]);
  clean.push(creator.removeRole, boss.removeRole);
  const course = await sentCourse(creator, { p_uses_ai: true });
  clean.push(course.remove);
  const { slug } = (await admin.from("courses").select("slug").eq("id", course.courseId).single()).data as { slug: string };
  // Asked of the database: the site may keep an earlier "not found" for a few minutes.
  const isPublic = async () => (await visitor().rpc("course_detail", { p_slug: slug })).data !== null;
  await connectReview(page);
  await signInAs(context, boss);
  await page.goto(`/admin/courses/${course.versionId}`);
  await tickAll(page);
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  expect(await isPublic()).toBe(false);

  await page.getByRole("button", { name: "Publish" }).click();
  const dialog = page.getByRole("dialog", { name: `Publish ${course.title}?` });
  await expect(dialog).toBeVisible();
  await check(page);
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("heading", { name: "Published" })).toBeVisible();
  expect(await isPublic()).toBe(true);
  await page.goto(`/courses/${slug}`);
  await expect(page.getByRole("heading", { level: 1, name: course.title })).toBeVisible();
  await expect(page.getByText("Some material in this course was made with AI.")).toBeVisible();
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/CR10-course.png` });

  // Taken down, then put back.
  await page.goto(`/admin/courses/${course.versionId}`);
  await page.getByRole("button", { name: "Take down" }).click();
  const takeDown = page.getByRole("dialog", { name: `Take down ${course.title}?` });
  await check(page);
  await takeDown.getByLabel("Reason").fill("Reported and confirmed.");
  await takeDown.getByRole("button", { name: "Take down" }).click();
  await expect(page.getByRole("heading", { name: "Taken down" })).toBeVisible();
  expect(await isPublic()).toBe(false);
  await check(page);
  await page.goto("/admin/courses");
  await page.getByRole("region", { name: "Taken down" }).getByRole("link", { name: course.title }).click();
  await page.getByRole("button", { name: "Publish" }).click();
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("heading", { name: "Published" })).toBeVisible();
  expect(await isPublic()).toBe(true);
});
