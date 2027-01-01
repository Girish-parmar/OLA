import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { postQuestion, saveProgress, submitReview } from "../../supabase/functions/_shared/learning-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { getPlayback } from "../../supabase/functions/_shared/video-actions.ts";
import { enrol, smallCourse } from "../integration/learning-fixtures";
import { admin, person, testPorts } from "../integration/local";
import { fakeHost } from "../integration/video-fixtures";
import { check, signInAs } from "./review-helpers";

const ports = testPorts(["http://localhost:3111"]);
const handlers = {
  "get-playback": createHandler(getPlayback(admin, fakeHost()), ports), "save-progress": createHandler(saveProgress(admin), ports),
  "post-question": createHandler(postQuestion(admin), ports), "submit-review": createHandler(submitReview(admin), ports),
};
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0)) await step(); });

/** Speaks the player.js messages that our page expects. A real video plays in real time, and so does this. */
const PLAYER = `<!doctype html><title>Stand-in</title><body style="background:#223;color:#fff"><p id="log">0</p><script>
  let at = 0, rate = 1, timer = null; const heard = new Set();
  const say = (event, value) => { if (event === "ready" || heard.has(event)) parent.postMessage(JSON.stringify({ context: "player.js", version: "0.0.11", event, value }), "*"); };
  const show = () => { document.getElementById("log").textContent = Math.floor(at) + " at " + rate + "x"; };
  const stop = () => { clearInterval(timer); timer = null; say("pause"); };
  addEventListener("message", ({ data }) => { const { method, value } = JSON.parse(data);
    if (method === "addEventListener") heard.add(value);
    if (method === "play" && !timer) { say("play"); timer = setInterval(() => { at += 0.25 * rate; show(); say("timeupdate", { seconds: at, duration: 60 }); }, 250); }
    if (method === "pause" && timer) stop();
    if (method === "setCurrentTime") { at = value; show(); say("seeked"); say("timeupdate", { seconds: at, duration: 60 }); }
    if (method === "setPlaybackRate") { rate = value; show(); } });
  show(); addEventListener("load", () => setTimeout(() => say("ready", { events: [], methods: [] }), 50));
</script></body>`;
async function open(context: BrowserContext, one: Parameters<typeof signInAs>[1] | null): Promise<Page> {
  if (one) await signInAs(context, one);
  const page = await context.newPage();
  await page.route("**/functions/v1/*", async (route) => {
    const request = route.request();
    const handle = handlers[request.url().split("/").at(-1) as keyof typeof handlers];
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  await page.route("https://player.mediadelivery.net/**", (route) => route.fulfill({ contentType: "text/html", body: PLAYER }));
  return page;
}
async function settled(page: Page) {
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  await check(page);
}
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P11-${name}-${test.info().project.name}.png`, fullPage: true });
};
const position = (page: Page) => page.frameLocator("iframe").locator("#log");

test("a learner watches, goes on elsewhere, takes notes, asks and reviews", async ({ context, browser }) => {
  test.setTimeout(120_000);
  const options = { baseURL: "http://localhost:3111", viewport: test.info().project.use.viewport, colorScheme: test.info().project.use.colorScheme };
  const [creator, learner] = await Promise.all([person("creator", "Ravi Kumar"), person("user", "Meena Shah")]);
  const course = await smallCourse(creator.id);
  clean.push(course.remove, creator.removeRole);
  await enrol(learner.id, course.courseId);
  const address = `/learn/${course.slug}/${course.lessonId}`;

  const page = await open(context, learner);
  await page.goto(address);
  await page.getByRole("button", { name: "Forward 10 s" }).click();
  await page.getByLabel("Speed").selectOption("2");
  await expect(position(page)).toHaveText("10 at 2x");
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(position(page)).toHaveText(/^1[6-9] /);
  // Keys work from these buttons.
  await page.getByRole("button", { name: "Pause", exact: true }).press("k");
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await expect.poll(async () => {
    const row = (await learner.client.from("lesson_progress").select("position_s, watched_pct")).data?.[0];
    // Ten seconds were jumped over, so they are in the position but not in the watched part.
    return row ? row.position_s >= 16 && row.watched_pct >= 10 && row.watched_pct < 20 : false;
  }).toBe(true);
  await page.getByRole("button", { name: "Bookmark", exact: true }).click();
  await page.getByLabel("New note").fill("Use two fonts only");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Use two fonts only")).toBeVisible();
  await expect(page.getByLabel("New note")).toHaveValue("");
  await expect(page.getByRole("heading", { name: "Bookmarks" })).toBeVisible();
  await settled(page);
  await shot(page, "notes");

  // Another device goes on from the same second.
  const laptop = await browser.newContext(options);
  const second = await open(laptop, learner);
  await second.goto(address);
  await expect(position(second)).toHaveText(/^1[6-9] at 1x/);
  await expect(second.getByText("Use two fonts only")).toBeVisible();
  await second.getByRole("button", { name: "Back 10 s" }).click();
  await expect(position(second)).toHaveText(/^[6-9] /);
  await second.getByRole("button", { name: /^Go to 0:1/ }).first().click();
  await expect(position(second)).toHaveText(/^1[6-9] /);
  await laptop.close();

  await expect(page.getByText("You can review the course after you complete 30% of it.")).toBeVisible();
  await page.getByRole("button", { name: "Mark as complete" }).click();
  await expect(page.getByText("Completed", { exact: true }).first()).toBeVisible();

  await page.getByRole("tab", { name: "Q&A" }).click();
  await page.getByLabel("Your question").fill("Which paper size is best?");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByText("Which paper size is best?")).toBeVisible();

  const studio = await browser.newContext(options);
  const teacher = await open(studio, creator);
  await teacher.goto(address);
  await expect(teacher.getByRole("tab", { name: "Notes" })).toHaveCount(0);
  await teacher.getByRole("button", { name: /^Reply/ }).click();
  await teacher.getByLabel("Your reply").fill("A3 is easiest to print.");
  await teacher.getByRole("button", { name: "Send reply" }).click();
  await expect(teacher.getByText("Course team")).toBeVisible();
  await settled(teacher);
  await studio.close();

  await page.reload();
  await page.getByRole("tab", { name: "Q&A" }).click();
  await expect(page.getByText("A3 is easiest to print.")).toBeVisible();
  await page.getByRole("button", { name: "Publish review" }).click();
  await expect(page.getByText("Choose the stars.")).toBeVisible();
  await page.getByRole("combobox", { name: "Stars" }).selectOption("4");
  await page.getByLabel("What should others know?").fill("Clear and short lessons");
  await page.getByRole("button", { name: "Publish review" }).click();
  await expect(page.getByRole("heading", { name: "Change your review" })).toBeVisible();
  await settled(page);
  await shot(page, "questions");

  await page.getByRole("link", { name: /^Next lesson/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reading" })).toBeVisible();
  await expect(page.getByText("Two fonts are enough.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue where you stopped: Welcome" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as complete" }).click();
  if (test.info().project.name !== "desktop") await page.getByRole("button", { name: "Show all lessons" }).click();
  await expect(page.getByText("100% of the course complete").filter({ visible: true })).toBeVisible();
  await settled(page);
  await shot(page, "lessons");

  await page.goto(`/courses/${course.slug}`);
  const review = page.getByRole("listitem").filter({ hasText: "Clear and short lessons" });
  await expect(review).toContainText("Meena");
  await expect(review).not.toContainText("Shah");
  await settled(page);
  await shot(page, "course");
  await review.getByRole("link", { name: "Report the review by Meena" }).click();
  await expect(page.getByLabel("Address of the page")).toHaveValue(new RegExp(`/courses/${course.slug}#review-`));
});

test("a visitor cannot open a lesson that is not free", async ({ context }) => {
  const creator = await person("creator");
  const course = await smallCourse(creator.id);
  clean.push(course.remove, creator.removeRole);
  const page = await open(context, null);
  await page.goto(`/learn/${course.slug}/${course.lessonId}`);
  await expect(page.getByText("This lesson is part of the course")).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await settled(page);
});
