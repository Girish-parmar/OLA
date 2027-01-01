import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { postQuestion, saveProgress, submitReview } from "../../supabase/functions/_shared/learning-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { enrol, smallCourse } from "./learning-fixtures";
import { admin, person, testPorts, visitor } from "./local";

const ORIGIN = "http://localhost:3000";
const ports = testPorts([ORIGIN]);
const actions = { progress: createHandler(saveProgress(admin), ports), question: createHandler(postQuestion(admin), ports), review: createHandler(submitReview(admin), ports) };
async function call(action: keyof typeof actions, token: string, body: object) {
  const response = await actions[action](new Request("http://local.test/", { method: "POST", headers: { Authorization: `Bearer ${token}`, Origin: ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ v: 1, ...body }) }));
  const { data, error } = await response.json() as { data: Record<string, unknown> | null; error: { code: string } | null };
  return { data, code: error?.code ?? null };
}

let creator: Awaited<ReturnType<typeof person>>;
let learner: Awaited<ReturnType<typeof person>>;
let stranger: Awaited<ReturnType<typeof person>>;
let course: Awaited<ReturnType<typeof smallCourse>>;
beforeAll(async () => {
  [creator, learner, stranger] = await Promise.all([person("creator", "Ravi Kumar"), person("user", "Meena Shah"), person("user")]);
  course = await smallCourse(creator.id);
  await enrol(learner.id, course.courseId);
});
afterAll(async () => { await course.remove(); await creator.removeRole(); });
const step = (change: object = {}) => ({ lessonId: course.lessonId, positionS: 0, watched: [], complete: false, ...change });

describe("progress", () => {
  it("is saved for learners only", async () => {
    expect((await call("progress", learner.token, step({ positionS: 7 }))).data).toEqual({ positionS: 7, watchedPct: 0, completed: false, percent: 0 });
    for (const one of [stranger, creator]) expect((await call("progress", one.token, step())).code).toBe("FORBIDDEN");
  });
  it("refuses impossible watch time and wrong parts", async () => {
    expect((await call("progress", learner.token, step({ watched: [[0, 60]] }))).code).toBe("INVALID_STATE");
    for (const watched of [[[5]], [[9, 5]], [[0, null]], [[0, 1, 2]], "all"]) expect((await call("progress", learner.token, step({ watched }))).code, JSON.stringify(watched)).toBe("VALIDATION_FAILED");
    expect((await call("progress", learner.token, step({ watchedPct: 100 }))).code).toBe("VALIDATION_FAILED");
  });
  it("follows the person to another device", async () => {
    await call("progress", learner.token, step({ positionS: 31 }));
    const phone = visitor();
    await phone.auth.signInWithPassword({ email: learner.email, password: learner.password });
    const { data } = await phone.rpc("learning_state", { p_slug: course.slug });
    expect((data as { lessons: { id: string; positionS: number }[] }).lessons.find(({ id }) => id === course.lessonId)?.positionS).toBe(31);
  });
});

it("a question reaches the creator and the answer comes back", async () => {
  const ask = { lessonId: course.lessonId, threadId: null, body: "Which paper size is best?" };
  expect((await call("question", stranger.token, ask)).code).toBe("FORBIDDEN");
  const { data } = await call("question", learner.token, ask);
  expect((await call("question", stranger.token, { ...ask, threadId: data!.threadId })).code).toBe("NOT_FOUND");
  expect((await call("question", creator.token, { ...ask, threadId: data!.threadId, body: "A3" })).code).toBeNull();
  const read = await learner.client.rpc("lesson_questions", { p_lesson: course.lessonId });
  expect(read.data).toMatchObject({ total: 1, rows: [{ name: "Meena", posts: [{ name: "Ravi", fromTeacher: true, body: "A3" }] }] });
  expect((await stranger.client.rpc("lesson_questions", { p_lesson: course.lessonId })).error?.message).toMatch(/^FORBIDDEN/);
});

it("a review needs the course and 30% of it", async () => {
  const review = { courseId: course.courseId, rating: 5, body: null };
  expect((await call("review", stranger.token, review)).code).toBe("FORBIDDEN");
  expect((await call("review", learner.token, review)).code).toBe("FORBIDDEN");
  await call("progress", learner.token, step({ complete: true }));
  expect((await call("review", learner.token, { ...review, rating: 6 })).code).toBe("VALIDATION_FAILED");
  expect((await call("review", learner.token, review)).code).toBeNull();
  expect((await visitor().rpc("course_reviews", { p_slug: course.slug })).data).toMatchObject({ total: 1, rows: [{ name: "Meena", rating: 5 }] });
});

it("nothing can be written around the actions", async () => {
  const row = { user_id: learner.id, lesson_id: course.lessonId };
  expect((await learner.client.from("lesson_progress").insert(row)).error?.code).toBe("42501");
  expect((await learner.client.from("reviews").insert({ user_id: learner.id, course_id: course.courseId, rating: 5 })).error?.code).toBe("42501");
  expect((await learner.client.rpc("save_progress", { p_user: learner.id, p_lesson: course.lessonId, p_position: 0, p_ranges: [], p_complete: true })).error?.code).toBe("42501");
  expect((await stranger.client.rpc("save_note", { p_lesson: course.lessonId, p_note: null, p_at: null, p_body: "Hello" })).error?.message).toMatch(/^FORBIDDEN/);
  expect((await stranger.client.rpc("save_note", { p_lesson: randomUUID(), p_note: null, p_at: null, p_body: "Hello" })).error?.message).toMatch(/^FORBIDDEN/);
});
