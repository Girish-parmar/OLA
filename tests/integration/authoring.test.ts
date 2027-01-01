import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { decideCourse, publishCourse, saveCourseDraft, submitCourse } from "../../supabase/functions/_shared/course-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { admin, person, roleId, SEED_SUPER, signedInUser, testPorts, visitor, visitorKeys } from "./local";

const refresh = vi.fn(async () => true);
const handlers = {
  save: createHandler(saveCourseDraft(admin), testPorts()),
  submit: createHandler(submitCourse(admin), testPorts()),
  decide: createHandler(decideCourse(admin), testPorts()),
  publish: createHandler(publishCourse(admin, refresh), testPorts()),
};
type Saved = { courseId: string; versionId: string; versionNo: number; status: string; sections: { id: string; title: string; lessons: { id: string; title: string }[] }[] };
async function call(action: keyof typeof handlers, token: string, input: object) {
  const response = await handlers[action](new Request("http://local.test", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ v: 1, ...input }) }));
  const body = await response.json() as { data: unknown; error: { code: string; message: string } | null };
  return { code: body.error?.code ?? null, message: body.error?.message ?? "", data: body.data as Saved };
}
const roles: (() => PromiseLike<unknown>)[] = [];
const courses: string[] = [];
afterAll(async () => {
  // Hidden again, so other tests see only the sample courses.
  if (courses.length) await admin.from("courses").update({ deleted_at: new Date().toISOString() }).in("id", courses);
  for (const step of roles) await step();
});

const declared = { copyrightDeclared: true, claimsDeclared: true, topic: "none", usesAi: false, priceDataUntil: null };
const checks = { topic: true, ai_label: true, claims: true, recognition: true, testimonials: true };
const good = { quality: true, copyright: true, pricing: true };
const lesson = (title: string, extra: object = {}) => ({ title, type: "article", body: "Some text to read.", ...extra });
const draft = (title: string, categoryId: string | null, sections: object[]) => ({ title, categoryId, pricePaise: 49900, validityDays: 365, outcomes: ["Do a thing"], sections });

/** Unapproved courses must not be visible to a visitor in any way. */
async function publicTitle(courseId: string): Promise<string | null> {
  const { data: row } = await admin.from("courses").select("slug").eq("id", courseId).single();
  const detail = await visitor().rpc("course_detail", { p_slug: row!.slug });
  const direct = await visitor().from("course_versions").select("title").eq("course_id", courseId);
  const title = (detail.data as { title?: string } | null)?.title ?? null;
  expect(direct.data?.map((version) => version.title) ?? []).toEqual(title ? [title] : []);
  return title;
}

describe("course authoring", () => {
  it("draft to published, then a new version, with every rule held by the server", async () => {
    const creator = await person("creator");
    const other = await person("creator");
    const boss = await person("admin");
    const learner = await signedInUser();
    roles.push(creator.removeRole, other.removeRole, boss.removeRole);
    const category = (await admin.from("categories").select("id").limit(1).single()).data!.id as string;

    const first = [{ title: "Start", lessons: [lesson("Welcome"), lesson("Second")] }];
    for (const token of [learner.token, visitorKeys.key]) {
      expect(["NOT_FOUND", "FORBIDDEN", "UNAUTHENTICATED"]).toContain((await call("save", token, draft("Short", category, first))).code);
    }
    expect((await call("save", creator.token, draft("Short", category, first))).code).toBeNull(); // a draft may be unfinished
    const created = await call("save", creator.token, draft("Short", null, []));
    const { courseId, versionId } = created.data;
    expect(created.data).toMatchObject({ versionNo: 1, status: "draft" });
    courses.push(courseId);
    expect((await call("save", other.token, { courseId, ...draft("Stolen course", category, first) })).code).toBe("NOT_FOUND");
    expect((await call("save", creator.token, { courseId, ...draft("A full course title", category, first), pricePaise: 50 })).code).toBe("VALIDATION_FAILED");
    expect((await call("save", creator.token, { courseId, ...draft("A full course title", category, first), validityDays: 3651 })).code).toBe("VALIDATION_FAILED");

    const submit = () => call("submit", creator.token, { versionId, ...declared });
    expect((await submit()).message).toContain("title");
    await call("save", creator.token, { courseId, ...draft("A full course title", null, []) });
    expect((await submit()).message).toContain("category");
    await call("save", creator.token, { courseId, ...draft("A full course title", category, []) });
    expect((await submit()).message).toContain("section");
    await call("save", creator.token, { courseId, ...draft("A full course title", category, [{ title: "Start", lessons: [] }]) });
    expect((await submit()).message).toContain("lesson");

    // Reorder and move: the ids stay, a removed lesson goes.
    const two = await call("save", creator.token, { courseId, ...draft("A full course title", category, [{ title: "One", lessons: [lesson("Alpha"), lesson("Beta")] }, { title: "Two", lessons: [lesson("Gamma")] }]) });
    const [one, second] = two.data.sections;
    const [alpha, beta] = one!.lessons;
    const moved = await call("save", creator.token, { courseId, ...draft("A full course title", category, [
      { id: second!.id, title: "Two", lessons: [lesson("Beta", { id: beta!.id })] },
      { id: one!.id, title: "One", lessons: [lesson("Video", { id: alpha!.id, type: "video", body: undefined })] },
    ]) });
    expect(moved.data.sections.map((section) => [section.id, section.lessons.map((item) => item.id)])).toEqual([[second!.id, [beta!.id]], [one!.id, [alpha!.id]]]);
    expect((await admin.from("lessons").select("id").in("section_id", [one!.id, second!.id])).data).toHaveLength(2);

    expect((await submit()).message).toContain("thumbnail");
    await admin.from("course_versions").update({ thumbnail_key: `test/${randomUUID()}.jpg` }).eq("id", versionId);
    expect((await submit()).message).toContain("video");
    const videoId = randomUUID();
    await admin.from("video_assets").insert({ lesson_id: alpha!.id, provider_id: videoId, status: "ready", size_bytes: 10, created_by: creator.id });
    expect((await call("submit", creator.token, { versionId, ...declared, copyrightDeclared: false })).code).toBe("VALIDATION_FAILED");
    expect((await call("submit", other.token, { versionId, ...declared })).code).toBe("NOT_FOUND");
    expect(await publicTitle(courseId)).toBeNull();
    expect((await submit()).code).toBeNull();
    expect((await call("save", creator.token, { courseId, ...draft("Changed while waiting", category, first) })).code).toBe("INVALID_STATE");

    expect((await call("decide", creator.token, { versionId, decision: "approved", checklist: good, checks })).code).toBe("FORBIDDEN");
    expect((await call("decide", boss.token, { versionId, decision: "changes_requested", checklist: good, checks })).code).toBe("VALIDATION_FAILED");
    expect((await call("decide", boss.token, { versionId, decision: "approved", checklist: { ...good, pricing: false }, checks })).code).toBe("VALIDATION_FAILED");
    expect((await call("publish", boss.token, { versionId })).code).toBe("INVALID_STATE");
    expect((await call("decide", boss.token, { versionId, decision: "changes_requested", checklist: good, checks, comments: [{ lessonId: beta!.id, text: "Say more here." }] })).code).toBeNull();
    expect((await creator.client.from("course_reviews_admin").select("decision").eq("version_id", versionId)).data).toEqual([{ decision: "changes_requested" }]);
    expect((await other.client.from("course_reviews_admin").select("decision").eq("version_id", versionId)).data).toEqual([]);
    expect((await other.client.from("lesson_contents").select("body").eq("lesson_id", beta!.id)).data).toEqual([]);
    expect((await visitor().from("lesson_contents").select("body").eq("lesson_id", beta!.id)).data).toBeNull();
    expect((await submit()).code).toBeNull();
    expect((await call("decide", boss.token, { versionId, decision: "approved", checklist: good, checks })).code).toBeNull();
    expect(await publicTitle(courseId)).toBeNull(); // approved is not yet public
    expect((await call("publish", creator.token, { versionId })).code).toBe("FORBIDDEN");
    expect(refresh).not.toHaveBeenCalled();
    expect((await call("publish", boss.token, { versionId })).code).toBeNull();
    expect(refresh).toHaveBeenCalledOnce();
    expect(await publicTitle(courseId)).toBe("A full course title");

    // A new version: learners keep the old one until the new one is published.
    const otherCategory = (await admin.from("categories").select("id").neq("id", category).limit(1).single()).data!.id as string;
    const keep = [{ title: "Two", lessons: [lesson("Beta", { id: beta!.id })] }, { title: "One", lessons: [lesson("Video", { id: alpha!.id, type: "video" })] }];
    expect((await call("save", creator.token, { courseId, ...draft("A better course title", otherCategory, keep) })).code).toBe("INVALID_STATE");
    const next = await call("save", creator.token, { courseId, ...draft("A better course title", category, keep) });
    expect(next.data).toMatchObject({ versionNo: 2, status: "draft" });
    const newVideoLesson = next.data.sections[1]!.lessons[0]!.id;
    expect(newVideoLesson).not.toBe(alpha!.id);
    expect((await admin.from("video_assets").select("provider_id, status").eq("lesson_id", newVideoLesson)).data).toEqual([{ provider_id: videoId, status: "ready" }]);
    expect(await publicTitle(courseId)).toBe("A full course title");
    const version2 = next.data.versionId;
    await admin.from("course_versions").update({ thumbnail_key: `test/${randomUUID()}.jpg` }).eq("id", version2);
    expect((await call("submit", creator.token, { versionId: version2, ...declared })).code).toBeNull();
    expect(await publicTitle(courseId)).toBe("A full course title");
    await call("decide", boss.token, { versionId: version2, decision: "approved", checklist: good, checks });
    expect((await call("publish", boss.token, { versionId: version2 })).code).toBeNull();
    expect(await publicTitle(courseId)).toBe("A better course title");

    const audit = await admin.from("audit_logs").select("action").in("entity_id", [courseId, versionId, version2]);
    expect(audit.data!.map((row) => row.action).sort()).toEqual([
      "course.created", "course.new_version", "decide-course", "decide-course", "decide-course",
      "publish-course", "publish-course", "submit-course", "submit-course", "submit-course",
    ]);
  });

  it("a finance course needs old prices and every check signed by a named reviewer", async () => {
    const [creator, boss] = await Promise.all([person("creator"), person("admin")]);
    roles.push(creator.removeRole, boss.removeRole);
    const category = (await admin.from("categories").select("id").limit(1).single()).data!.id as string;
    const made = await call("save", creator.token, draft("How share markets work", category, [{ title: "Start", lessons: [lesson("Read this")] }]));
    const { courseId, versionId } = made.data;
    courses.push(courseId);
    await admin.from("course_versions").update({ thumbnail_key: `test/${randomUUID()}.jpg` }).eq("id", versionId);
    const daysAgo = (days: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(Date.now() - days * 86_400_000);
    const submit = (input: object) => call("submit", creator.token, { versionId, ...declared, ...input });
    for (const missing of ["topic", "usesAi", "priceDataUntil", "claimsDeclared"]) expect((await submit({ [missing]: undefined })).code).toBe("VALIDATION_FAILED");
    expect((await submit({ claimsDeclared: false })).code).toBe("VALIDATION_FAILED");
    expect((await submit({ topic: "finance", priceDataUntil: daysAgo(29) })).message).toContain("30 days old");
    expect((await submit({ topic: "finance", priceDataUntil: daysAgo(-1) })).message).toContain("30 days old");
    expect((await submit({ priceDataUntil: daysAgo(60) })).message).toContain("Finance");
    expect((await submit({ topic: "finance", priceDataUntil: daysAgo(30) })).code).toBeNull();

    const rows = async () => (await boss.client.from("content_checks").select("rule, result, reviewer_id").eq("version_id", versionId).order("rule")).data!;
    expect((await rows()).map(({ rule, result }) => [rule, result])).toEqual(["topic", "ai_label", "claims", "recognition", "testimonials", "regulated_topic", "market_data"].map((rule) => [rule, "pending"]));
    const decide = (signed: object, decision = "approved") => call("decide", boss.token, { versionId, decision, checklist: good, checks: signed, comments: [{ text: "Please look again." }] });
    expect((await decide(checks)).message).toContain("every content check"); // the two extra ones are missing
    expect((await decide({ ...checks, regulated_topic: true, market_data: false })).code).toBe("VALIDATION_FAILED");
    expect((await rows()).every(({ result }) => result === "pending")).toBe(true); // a refused decision leaves nothing behind
    expect((await decide({ ...checks, regulated_topic: true, market_data: false }, "changes_requested")).code).toBeNull();
    expect((await rows()).filter(({ result }) => result === "failed")).toEqual([{ rule: "market_data", result: "failed", reviewer_id: boss.id }]);

    expect((await submit({ topic: "finance" })).code).toBeNull();
    expect((await rows()).every(({ result, reviewer_id }) => result === "pending" && reviewer_id === null)).toBe(true); // old ticks are gone
    expect((await decide({ ...checks, regulated_topic: true, market_data: true })).code).toBeNull();
    expect((await rows()).every(({ result, reviewer_id }) => result === "passed" && reviewer_id === boss.id)).toBe(true);
    expect((await call("publish", boss.token, { versionId })).code).toBeNull();
    const logged = await admin.from("audit_logs").select("after").eq("entity_id", versionId).eq("action", "submit-course").order("created_at").limit(1).single();
    expect(logged.data!.after).toMatchObject({ topic: "finance", priceDataUntil: daysAgo(30) });
  });

  it("nobody approves their own course, whatever their rights", async () => {
    // An admin who has also been made a creator holds both rights.
    const boss = await person("admin");
    const role = { p_actor: SEED_SUPER, p_user: boss.id, p_role: await roleId("creator"), p_reason: "Made for an automatic test", p_ip: null, p_request_id: null };
    expect((await admin.rpc("assign_role", { ...role, p_expires_at: null })).error).toBeNull();
    roles.push(async () => { await admin.rpc("revoke_role", role); }, boss.removeRole);
    const category = (await admin.from("categories").select("id").limit(1).single()).data!.id as string;
    const own = await call("save", boss.token, draft("My own course title", category, [{ title: "Start", lessons: [lesson("Read this")] }]));
    courses.push(own.data.courseId);
    await admin.from("course_versions").update({ thumbnail_key: `test/${randomUUID()}.jpg` }).eq("id", own.data.versionId);
    expect((await call("submit", boss.token, { versionId: own.data.versionId, ...declared })).code).toBeNull();
    const decided = await call("decide", boss.token, { versionId: own.data.versionId, decision: "approved", checklist: good, checks });
    expect([decided.code, decided.message]).toEqual(["FORBIDDEN", "You cannot review your own course."]);
  });
});
