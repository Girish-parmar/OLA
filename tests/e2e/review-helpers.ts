import AxeBuilder from "@axe-core/playwright";
import { type BrowserContext, expect, type Page } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import { randomUUID } from "node:crypto";
import { decideCourse, publishCourse, unpublishCourse } from "../../supabase/functions/_shared/course-actions.ts";
import { getFile } from "../../supabase/functions/_shared/file-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { getPlayback } from "../../supabase/functions/_shared/video-actions.ts";
import { pdf, picture } from "../file-samples";
import { admin, person, testPorts, visitorKeys } from "../integration/local";
import { fakeHost } from "../integration/video-fixtures";

const ORIGIN = "http://localhost:3111";
type Person = Awaited<ReturnType<typeof person>>;
type SignedIn = Pick<Person, "session">;

export async function signInAs(context: BrowserContext, one: SignedIn) {
  const jar = new Map<string, string>();
  const client = createServerClient(visitorKeys.url, visitorKeys.key, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (list) => list.forEach(({ name, value }) => jar.set(name, value)) },
  });
  const signedIn = await client.auth.setSession(one.session);
  expect(signedIn.error).toBeNull();
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, url: ORIGIN })));
}

/** The real handlers answer from this process; only the video host and the site refresh are stand-ins. */
export async function connectReview(page: Page) {
  const ports = testPorts([ORIGIN]);
  const handlers = {
    "decide-course": createHandler(decideCourse(admin), ports),
    "publish-course": createHandler(publishCourse(admin, async () => true), ports),
    "unpublish-course": createHandler(unpublishCourse(admin, async () => true), ports),
    "get-file": createHandler(getFile(admin), ports),
    "get-playback": createHandler(getPlayback(admin, fakeHost()), ports),
  };
  await page.route("**/functions/v1/*", async (route) => {
    const request = route.request();
    const handle = handlers[request.url().split("/").at(-1) as keyof typeof handlers];
    const response = await handle(new Request(request.url(), { method: "POST", headers: await request.allHeaders(), body: request.postData() }));
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
  });
  await page.route("https://player.mediadelivery.net/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Stand-in player</title><body>Stand-in player</body>" }));
}

const draft = (title: string, category: string) => ({
  title, subtitle: "Made for a test", description: "First line.\nSecond line.", categoryId: category, level: "beginner", language: "en",
  outcomes: ["Mix a colour"], prerequisites: [], pricePaise: 49900, validityDays: 365,
  sections: [{ title: "Start", lessons: [
    { title: "Read first", type: "article", isPreview: true, required: true, body: "Red and blue make purple." },
    { title: "Then watch", type: "video", isPreview: false, required: true },
    { title: "Keep the notes", type: "pdf", isPreview: false, required: true },
  ] }],
});
const call = async (name: string, input: object) => {
  const { data, error } = await admin.rpc(name, { ...input, p_ip: null, p_request_id: null });
  expect(error).toBeNull();
  return data;
};

/** A course that its creator has sent for review. */
export async function sentCourse(creator: Person, answers: { p_topic?: string; p_uses_ai?: boolean; p_price_data_until?: string } = {}) {
  const title = `Colour mixing ${randomUUID().slice(0, 8)}`;
  const category = (await admin.from("categories").select("id").limit(1).single()).data!.id as string;
  const made = await call("save_course_draft", { p_user: creator.id, p_course: null, p_data: draft(title, category) }) as { courseId: string; versionId: string; sections: { lessons: { id: string }[] }[] };
  const video = await admin.from("video_assets").insert({ lesson_id: made.sections[0]!.lessons[1]!.id, provider_id: randomUUID(), status: "ready", size_bytes: 10, created_by: creator.id });
  expect(video.error).toBeNull();
  const keys = { picture: `test/${randomUUID()}.png`, notes: `test/${randomUUID()}.pdf` };
  for (const [key, bytes, contentType] of [[keys.picture, picture(1280, 720), "image/png"], [keys.notes, pdf(), "application/pdf"]] as const) {
    expect((await admin.storage.from("course-files").upload(key, bytes, { contentType })).error).toBeNull();
  }
  const notes = await admin.from("lesson_assets").insert({ lesson_id: made.sections[0]!.lessons[2]!.id, kind: "document", storage_key: keys.notes });
  expect(notes.error).toBeNull();
  expect((await admin.from("lesson_assets").update({ scan_status: "clean" }).eq("storage_key", keys.notes)).error).toBeNull();
  const thumbnail = await admin.from("course_versions").update({ thumbnail_key: keys.picture }).eq("id", made.versionId);
  expect(thumbnail.error).toBeNull();
  const send = () => call("submit_course", { p_user: creator.id, p_version: made.versionId, p_topic: null, p_uses_ai: false, p_price_data_until: null, ...answers });
  await send();
  return { title, courseId: made.courseId, versionId: made.versionId, send, remove: () => admin.from("courses").update({ deleted_at: new Date().toISOString() }).eq("id", made.courseId) };
}

export async function check(page: Page) {
  await expect(page.locator("h1")).toHaveCount(1);
  const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  expect(content).toBeLessThanOrEqual(screen!);
  const scan = await new AxeBuilder({ page }).exclude("iframe").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"]).analyze();
  expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map((node) => node.target) }))).toEqual([]);
}

/** By name, so that it waits for the page. */
export async function tickAll(page: Page) {
  for (const name of ["Quality", "Copyright", "Pricing", "Topic:", "AI:", "Claims", "Recognition", "Testimonials"]) await page.getByRole("checkbox", { name: new RegExp(`^${name}`) }).check();
}
