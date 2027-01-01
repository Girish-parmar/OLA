import { type APIRequestContext, expect, test } from "@playwright/test";
import { refreshCatalogue } from "../../supabase/functions/_shared/refresh.ts";
import { admin } from "../integration/local";
import { approve } from "../integration/video-fixtures";

// The seed course that waits for review. It ends unpublished, so no visitor sees it afterwards.
const COURSE = "00000000-0000-4000-8000-0000000000d3";
const VERSION = "00000000-0000-4000-8000-0000000000e3";
const secret = process.env.E2E_REVALIDATE_SECRET!;

async function save(query: PromiseLike<{ error: unknown }>) {
  expect((await query).error).toBeNull();
}
const setVersion = (status: "published" | "unpublished") => save(admin.from("course_versions").update({ status }).eq("id", VERSION));

async function publish() {
  const { data } = await admin.from("course_versions").select("status").eq("id", VERSION).single();
  if (data!.status === "submitted") await approve(VERSION);
  if (data!.status !== "published") await setVersion("published");
  await save(admin.from("courses").update({ status: "published", published_version_id: VERSION }).eq("id", COURSE));
}
async function unpublish() {
  await save(admin.from("courses").update({ status: "unpublished" }).eq("id", COURSE));
  await setVersion("unpublished");
}

async function visible(request: APIRequestContext) {
  const [course, creator, home, sitemap] = await Promise.all(["/courses/sample-first-program", "/creators/sample-creator2", "/", "/sitemap.xml"].map((path) => request.get(path)));
  return {
    course: course!.status(), creator: creator!.status(),
    home: (await home!.text()).includes("/courses/sample-first-program"), sitemap: (await sitemap!.text()).includes("sample-first-program"),
  };
}
const HIDDEN = { course: 404, creator: 404, home: false, sitemap: false };
const SHOWN = { course: 200, creator: 200, home: true, sitemap: true };

test("publishing and unpublishing show at once after a signed refresh", async ({ request, baseURL }) => {
  expect(await visible(request)).toEqual(HIDDEN);
  try {
    await publish();
    expect(await visible(request), "still cached before the refresh").toEqual(HIDDEN);
    expect(await refreshCatalogue(baseURL!, "x".repeat(32)), "a wrong secret is refused").toBe(false);
    expect(await visible(request)).toEqual(HIDDEN);
    expect(await refreshCatalogue(baseURL!, secret)).toBe(true);
    expect(await visible(request)).toEqual(SHOWN);
  } finally {
    await unpublish();
  }
  expect(await refreshCatalogue(baseURL!, secret)).toBe(true);
  expect(await visible(request)).toEqual(HIDDEN);
});

test("an unsigned refresh is refused in the standard format", async ({ request }) => {
  const response = await request.post("/api/revalidate");
  expect(response.status()).toBe(401);
  expect(await response.json()).toMatchObject({ ok: false, data: null, error: { code: "UNAUTHENTICATED" }, requestId: expect.any(String) });
});
