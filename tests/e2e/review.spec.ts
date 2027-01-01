import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { admin, person, roleId, SEED_SUPER } from "../integration/local";
import { check, connectReview, sentCourse, signInAs, tickAll } from "./review-helpers";

const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0).reverse()) await step(); });

test("only a reviewer can open the review screens", async ({ page, context }) => {
  const creator = await person("creator");
  const other = await person("creator");
  clean.push(creator.removeRole, other.removeRole);
  const course = await sentCourse(creator);
  clean.push(course.remove);
  const paths = ["/admin/courses", `/admin/courses/${course.versionId}`];
  for (const path of paths) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "You're signed out" })).toBeVisible();
  }
  await signInAs(context, other);
  for (const path of paths) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "You can't open this page" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Courses to review" })).toHaveCount(0);
    expect(await page.content()).not.toContain(course.title);
  }
  await check(page);
});

test("a reviewer asks for changes, is stopped on an outdated copy, then approves", async ({ page, context }) => {
  test.slow();
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => { if (message.text().includes("Content Security Policy")) problems.push(message.text()); });
  const [creator, boss] = await Promise.all([person("creator"), person("admin")]);
  clean.push(creator.removeRole, boss.removeRole);
  const course = await sentCourse(creator);
  clean.push(course.remove);
  const state = async () => (await admin.from("course_versions").select("status").eq("id", course.versionId).single()).data!.status as string;
  await connectReview(page);
  await signInAs(context, boss);

  await page.goto("/admin/courses");
  const row = page.getByRole("listitem").filter({ hasText: course.title });
  await expect(row).toContainText(creator.name);
  await check(page);
  await row.getByRole("link", { name: course.title }).click();
  await expect(page.getByRole("heading", { level: 1, name: course.title })).toBeVisible();
  await expect(page.getByText("₹499")).toBeVisible();
  await expect(page.getByRole("img", { name: `Thumbnail of ${course.title}` })).toHaveJSProperty("naturalWidth", 1280);
  const [answer] = await Promise.all([page.waitForResponse("**/get-file"), context.waitForEvent("page"), page.getByRole("button", { name: "Open the file of Keep the notes" }).click()]);
  const { data: link } = await answer.json() as { data: { url: string } };
  expect(Buffer.from(await (await fetch(link.url)).arrayBuffer()).toString()).toContain("%PDF-");
  await page.getByText("Read Read first").click();
  await expect(page.getByText("Red and blue make purple.")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.getByRole("button", { name: "Watch Then watch" }).click();
  await expect(page.frameLocator("iframe").getByText("Stand-in player")).toBeVisible();
  await expect(page.getByTestId("watermark")).toHaveText(boss.email);
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P10a-review-${test.info().project.name}.png`, fullPage: true });

  const approve = page.getByRole("button", { name: "Approve" });
  const ask = page.getByRole("button", { name: "Ask for changes" });
  await approve.click();
  await expect(page.getByText("Tick every check to approve.")).toBeVisible();
  await ask.click();
  await expect(page.getByText("Write at least one comment")).toBeVisible();
  await page.getByLabel("Comment on Read first").fill("No");
  await ask.click();
  await expect(page.getByText("Each comment needs 5 to 1,000 characters.")).toBeVisible();
  expect(await state()).toBe("submitted");
  await page.getByLabel("Comment on Read first").fill("Name the third colour too.");
  await page.getByLabel("Comment on the whole course").fill("Nearly there.");
  await ask.click();
  await expect(page.getByRole("heading", { name: "Changes requested" })).toBeVisible();
  await expect(page.getByText("Read first: Name the third colour too.")).toBeVisible();
  await expect(approve).toHaveCount(0);
  await check(page);
  expect(await state()).toBe("changes_requested");

  // The creator sends it again, and once more while the reviewer has the page open.
  await course.send();
  await page.reload();
  await tickAll(page);
  const back = await admin.from("course_versions").update({ status: "changes_requested" }).eq("id", course.versionId);
  expect(back.error).toBeNull();
  await course.send();
  await approve.click();
  await expect(page.getByText("The creator has sent a newer copy", { exact: false })).toBeVisible();
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  expect(await state()).toBe("submitted");

  await tickAll(page);
  await approve.click();
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Publish" })).toBeVisible();
  await check(page);
  expect(await state()).toBe("approved");
  await page.getByRole("link", { name: "All courses to review" }).click();
  await expect(page.getByRole("region", { name: "Approved, not yet published" }).getByRole("link", { name: course.title })).toBeVisible();
  await expect(page.getByRole("region", { name: "Waiting for review" }).getByRole("link", { name: course.title })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("nobody gets a decision form for their own course, and an unknown course is not found", async ({ page, context }) => {
  const boss = await person("admin");
  const role = { p_actor: SEED_SUPER, p_user: boss.id, p_role: await roleId("creator"), p_reason: "Made for an automatic test", p_ip: null, p_request_id: null };
  expect((await admin.rpc("assign_role", { ...role, p_expires_at: null })).error).toBeNull();
  clean.push(boss.removeRole, () => admin.rpc("revoke_role", role));
  const course = await sentCourse(boss);
  clean.push(course.remove);
  await signInAs(context, boss);
  await page.goto("/admin/courses");
  await expect(page.getByRole("listitem").filter({ hasText: course.title })).toContainText("Your own course");
  await page.goto(`/admin/courses/${course.versionId}`);
  await expect(page.getByRole("heading", { name: "This is your own course" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await check(page);
  await page.goto(`/admin/courses/${randomUUID()}`);
  await expect(page.getByRole("heading", { name: "Course not found" })).toBeVisible();
  await check(page);
});

test("a finance course shows its extra checks, points to risky words, and keeps the reviewer's name", async ({ page, context }) => {
  const [creator, boss] = await Promise.all([person("creator"), person("admin")]);
  clean.push(creator.removeRole, boss.removeRole);
  const course = await sentCourse(creator, { p_topic: "finance", p_price_data_until: "2026-06-30" });
  clean.push(course.remove);
  expect((await admin.from("course_versions").update({ description: "Guaranteed results. Only 5 seats left!" }).eq("id", course.versionId)).error).toBeNull();
  await connectReview(page);
  await signInAs(context, boss);
  await page.goto(`/admin/courses/${course.versionId}`);
  await expect(page.getByText("30 Jun 2026")).toBeVisible();
  await expect(page.getByText("“guaranteed” in Description")).toBeVisible();
  await expect(page.getByText("“seats left” in Description")).toBeVisible();
  await tickAll(page);
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText("Tick every check to approve.")).toBeVisible();
  await page.getByRole("checkbox", { name: "Regulated topic" }).check();
  await page.getByRole("checkbox", { name: "Share market" }).check();
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P22a-review-${test.info().project.name}.png`, fullPage: true });
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("heading", { name: "Approved" })).toBeVisible();
  const signed = page.getByRole("region", { name: "Content checks" }).getByRole("listitem");
  await expect(signed).toHaveCount(7);
  await expect(signed.filter({ hasText: `Checked by ${boss.name}` })).toHaveCount(7);
  await check(page);
});
