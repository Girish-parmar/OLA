import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { createDataRequest } from "../../supabase/functions/_shared/legal-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { enrol, smallCourse } from "../integration/learning-fixtures";
import { admin, ago, person, testPorts, visitor } from "../integration/local";
import { check, signInAs } from "./review-helpers";

const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0)) await step(); });
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P27a-${name}-${test.info().project.name}.png`, fullPage: true });
};
const phone = () => test.info().project.name !== "desktop";
async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  await check(page);
}
async function learnerWith(context: BrowserContext) {
  const [creator, learner] = await Promise.all([person("creator", "Ravi Kumar"), person("user", "Meena Shah")]);
  const course = await smallCourse(creator.id);
  clean.push(course.remove, creator.removeRole);
  await signInAs(context, learner);
  return { course, learner };
}

test("home, my courses and the wishlist follow what the learner does", async ({ page, context }) => {
  test.setTimeout(90_000);
  const { course, learner } = await learnerWith(context);
  await page.goto("/learn");
  await expect(page.getByRole("heading", { name: "You have no courses yet" })).toBeVisible();
  await settled(page);

  await page.goto(`/courses/${course.slug}`);
  const wish = page.getByRole("button", { name: "Save for later" });
  await wish.click();
  await expect(page.getByRole("button", { name: "Saved. Remove from wishlist" })).toBeVisible();
  await settled(page);
  await shot(page, "course");
  await page.goto("/learn/wishlist");
  await expect(page.getByRole("link", { name: "Video test course" })).toBeVisible();
  await settled(page);
  await shot(page, "wishlist");
  await page.getByRole("button", { name: "Remove: Video test course" }).click();
  await expect(page.getByText("You have no saved courses.", { exact: false })).toBeVisible();

  await enrol(learner.id, course.courseId);
  await page.goto("/learn");
  await expect(page.getByRole("heading", { name: "Continue learning" })).toBeVisible();
  await expect(page.getByText("Next lesson: Welcome")).toBeVisible();
  await page.getByRole("link", { name: "Start: Video test course" }).click();
  await expect(page).toHaveURL(new RegExp(`/learn/${course.slug}/${course.lessonId}$`));
  await expect(page.getByRole("navigation", { name: "My learning menu" })).toHaveCount(0); // the lesson page keeps its own layout

  for (const lesson of ((await learner.client.rpc("learning_state", { p_slug: course.slug })).data as { lessons: { id: string }[] }).lessons) {
    expect((await admin.rpc("save_progress", { p_user: learner.id, p_lesson: lesson.id, p_position: 0, p_ranges: [], p_complete: true })).error).toBeNull();
  }
  await page.goto("/learn");
  await expect(page.getByRole("link", { name: "Open again: Video test course" })).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("value", "100");
  await expect(page.getByRole("heading", { name: "Newest certificates" })).toBeVisible();
  await settled(page);
  await shot(page, "home");

  ago(`update public.enrollments set expires_at = now() - interval '1 second' where user_id = '${learner.id}'`);
  await page.goto("/learn/courses");
  await expect(page.getByText("Access ended")).toBeVisible();
  await expect(page.getByRole("link", { name: "Course page: Video test course" })).toBeVisible();
  await settled(page);
  await shot(page, "courses");
});

test("every item of the menu opens its page", async ({ page, context }) => {
  test.setTimeout(90_000);
  await signInAs(context, await person("user", "Meena Shah"));
  await page.goto("/");
  await page.getByRole("link", { name: "Learning", exact: true }).click();
  const menu = page.getByRole("navigation", { name: "My learning menu" });
  const items = [["Home", "My learning"], ["My courses", "My courses"], ["My certificates", "My certificates"], ["Orders", "Orders"], ["Wishlist", "Wishlist"], ["Support", "Support"], ["Settings", "Settings"]] as const;
  for (const [name, title] of items) {
    if (phone() && ["My certificates", "Wishlist", "Settings"].includes(name)) {
      await menu.getByRole("button", { name: "More" }).click();
      if (name === "Wishlist") await shot(page, "more");
      await page.getByRole("dialog").getByRole("link", { name }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    } else {
      await menu.getByRole("link", { name }).click();
      await expect(menu.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    }
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await settled(page);
  }
});

test("a visitor is asked to sign in, and returns to the course", async ({ page }) => {
  const creator = await person("creator");
  const course = await smallCourse(creator.id);
  clean.push(course.remove, creator.removeRole);
  await page.goto(`/courses/${course.slug}`);
  await page.getByRole("button", { name: "Save for later" }).click();
  await expect(page).toHaveURL(new RegExp(`/sign-in\\?next=%2Fcourses%2F${course.slug}$`));
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Flearn$/);
});

test("a learner changes the name and asks to delete the account after signing in again", async ({ page, context }) => {
  const learner = await person("user", "Meena Shah");
  await signInAs(context, learner);
  ago(`update auth.sessions set created_at = now() - interval '16 minutes' where user_id = '${learner.id}'`);
  const handle = createHandler(createDataRequest(admin), testPorts(["http://localhost:3111"]));
  await page.route("**/functions/v1/create-data-request", async (route) => {
    const request = route.request();
    const response = await handle(new Request(request.url(), { method: request.method(), headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  await page.goto("/learn/settings");
  const name = page.getByLabel("Full name");
  await expect(name).toHaveValue("Meena Shah");
  await name.fill("M");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect(page.getByText("Use 2 to 120 characters.")).toBeVisible();
  await name.fill("Meena R Shah");
  await page.getByRole("button", { name: "Save name" }).click();
  await expect.poll(async () => (await admin.from("profiles").select("full_name").eq("user_id", learner.id).single()).data?.full_name).toBe("Meena R Shah");

  await expect(page.getByLabel("What do you want to do?").getByRole("option", { name: "Erase my data" })).toHaveCount(0);
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Yes, ask to delete my account" }).click();
  await expect(page.getByRole("button", { name: "Sign in again" })).toBeVisible();
  await shot(page, "delete");
  await page.getByRole("button", { name: "Sign in again" }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2Flearn%2Fsettings$/);

  const again = await visitor().auth.signInWithPassword({ email: learner.email, password: learner.password });
  await signInAs(context, { session: again.data.session! });
  await page.goto("/learn/settings");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByRole("button", { name: "Yes, ask to delete my account" }).click();
  await expect(page.getByText("You have asked us to delete your account.", { exact: false })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Erase my data" })).toContainText("Answer due by");
  await settled(page);
  await shot(page, "settings");
});
