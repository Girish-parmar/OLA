import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { completeUpload, createUpload } from "../../supabase/functions/_shared/video-actions.ts";
import { admin, person, testPorts } from "../integration/local";
import { fakeHost, videoLesson } from "../integration/video-fixtures";

const ORIGIN = "http://localhost:3111";
const clean: (() => PromiseLike<unknown>)[] = [];
test.afterAll(async () => { for (const step of clean.splice(0).reverse()) await step(); });

async function check(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  const scan = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
}

/** Stands in for the host's resumable upload address. */
async function uploadHost(page: Page, options: { failFirst: boolean }) {
  const seen = { videos: new Set<string>(), bytes: 0 };
  let refuse = options.failFirst;
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "POST, PATCH, HEAD, OPTIONS", "Access-Control-Expose-Headers": "Location, Upload-Offset, Upload-Length, Tus-Resumable", "Tus-Resumable": "1.0.0" };
  await page.route("https://video.bunnycdn.com/**", async (route) => {
    const request = route.request();
    const method = request.method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    seen.videos.add(request.headers()["videoid"] ?? "");
    if (refuse) { refuse = false; return route.fulfill({ status: 403, headers: cors }); }
    if (method === "POST") return route.fulfill({ status: 201, headers: { ...cors, Location: "https://video.bunnycdn.com/tusupload/one" } });
    seen.bytes += request.postDataBuffer()?.length ?? 0;
    return route.fulfill({ status: 204, headers: { ...cors, "Upload-Offset": String(seen.bytes) } });
  });
  return seen;
}

test("a creator uploads a video, after a failed first try, and sees it become ready", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => { if (message.text().includes("Content Security Policy")) problems.push(message.text()); });
  const creator = await person("creator");
  const draft = await videoLesson(creator.id);
  clean.push(creator.removeRole, draft.remove);
  const host = fakeHost();
  host.uploadTarget = async (videoId) => ({ endpoint: "https://video.bunnycdn.com/tusupload", headers: { VideoId: videoId } });
  // Until bytes arrive the host still says it is waiting for the file.
  host.next = { status: "uploading", durationS: null };
  for (const [name, action] of [["create-upload", createUpload(admin, host)], ["complete-upload", completeUpload(admin, host)]] as const) {
    const handle = createHandler(action as Parameters<typeof createHandler>[0], testPorts([ORIGIN]));
    await page.route(`**/functions/v1/${name}`, async (route) => {
      const request = route.request();
      const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
    });
  }
  const sent = await uploadHost(page, { failFirst: true });

  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: creator.email });
  await page.goto(`/confirm?type=email&token_hash=${link.data.properties!.hashed_token}`);
  await page.getByRole("button", { name: "Confirm my email" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Learning", exact: true })).toBeVisible();
  await page.goto("/learn/settings");
  await page.getByRole("link", { name: "Creator home" }).click();
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "My courses" }).click();
  await page.getByRole("link", { name: "Video test course" }).click();
  for (let step = 0; step < 2; step += 1) await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Welcome" })).toBeVisible();
  await expect(page.getByText("No video")).toBeVisible();
  await check(page);

  const file = page.locator("input[type=file]");
  await file.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("x") });
  await expect(page.getByText("This file type is not allowed.", { exact: false })).toBeVisible();
  await file.setInputFiles({ name: "intro.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(2048, 1) });
  await expect(page.getByText("intro.mp4 did not upload.", { exact: false })).toBeVisible({ timeout: 15_000 });
  host.next = { status: "processing", durationS: null };
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("intro.mp4 uploaded", { exact: false })).toBeVisible();
  await expect(page.getByText("Processing")).toBeVisible();
  expect(sent.bytes).toBe(2048);
  expect(host.made).toHaveLength(1); // the retry carried on with the same video
  expect([...sent.videos]).toEqual(host.made);

  host.next = { status: "ready", durationS: 61 };
  await expect(page.getByText("Ready", { exact: true })).toBeVisible({ timeout: 20_000 });
  await check(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/P9-upload.png`, fullPage: true });
  expect(problems).toEqual([]);
});
