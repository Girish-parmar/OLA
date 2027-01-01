import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { getPlayback } from "../../supabase/functions/_shared/video-actions.ts";
import { admin, signedInUser, testPorts, visitor } from "../integration/local";
import { fakeHost } from "../integration/video-fixtures";

const ORIGIN = "http://localhost:3111";
const host = fakeHost();

test.beforeAll(async () => {
  const lesson = await previewLesson();
  const creator = await admin.from("courses").select("creator_id").eq("slug", "sample-poster-design").single();
  const existing = await admin.from("video_assets").select("id").eq("lesson_id", lesson);
  if (!existing.data?.length) {
    const added = await admin.from("video_assets").upsert({ lesson_id: lesson, provider_id: "e2e-preview", status: "ready", size_bytes: 10, created_by: creator.data!.creator_id }, { onConflict: "lesson_id,provider_id" });
    expect(added.error).toBeNull();
  }
});

async function previewLesson(): Promise<string> {
  const { data } = await visitor().rpc("course_detail", { p_slug: "sample-poster-design" });
  return (data as { sections: { lessons: { id: string; is_preview: boolean }[] }[] }).sections.flatMap((s) => s.lessons).find((l) => l.is_preview)!.id;
}

test.beforeEach(async ({ page }) => {
  const handle = createHandler(getPlayback(admin, host), testPorts([ORIGIN]));
  await page.route("**/functions/v1/get-playback", async (route) => {
    const request = route.request();
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  await page.route("https://player.mediadelivery.net/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Stand-in player</title><body style='background:#223;color:#fff'>Stand-in player</body>" }));
});

async function check(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  const scan = await new AxeBuilder({ page }).exclude("iframe").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
}

test("a visitor watches a free preview from the course page", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => { if (message.text().includes("Content Security Policy")) problems.push(message.text()); });
  await page.goto("/courses/sample-poster-design");
  await page.getByRole("link", { name: /Watch free preview/ }).click();
  const frame = page.locator("iframe");
  await expect(frame).toHaveAttribute("src", /^https:\/\/player\.mediadelivery\.net\/embed\/1\/.+\?token=.+&expires=\d+&autoplay=false&showSpeed=false&rememberPosition=false$/);
  await expect(page.frameLocator("iframe").getByText("Stand-in player")).toBeVisible();
  // Neither of these would keep the watermark on the video.
  expect(await frame.getAttribute("allow")).not.toMatch(/fullscreen|picture-in-picture/);
  await expect(page.getByTestId("watermark")).toHaveCount(0);
  await check(page);
  expect(problems).toEqual([]);
});

test("a signed-in viewer's email is drawn on the video", async ({ page }) => {
  const user = await signedInUser();
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: user.email });
  await page.goto(`/confirm?type=email&token_hash=${link.data.properties!.hashed_token}`);
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Learning", exact: true })).toBeVisible();
  await page.goto(`/learn/sample-poster-design/${await previewLesson()}`);
  await expect(page.getByTestId("watermark")).toHaveText(user.email);
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P9-player.png`, fullPage: true });
});

test("a lesson that is not on the course is not found", async ({ request }) => {
  expect((await request.get("/learn/sample-poster-design/00000000-0000-4000-8000-0000000000ff")).status()).toBe(404);
});
