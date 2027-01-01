import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { moderatePost, revokeCertificate, verifyCertificate } from "../../supabase/functions/_shared/certificate-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { supabasePorts } from "../../supabase/functions/_shared/supabase-ports.ts";
import { enrol, smallCourse } from "./learning-fixtures";
import { admin, person, testPorts } from "./local";

const ORIGIN = "http://localhost:3000";
const ports = testPorts([ORIGIN]);
const actions = { verify: createHandler(verifyCertificate(admin), ports), revoke: createHandler(revokeCertificate(admin), ports), moderate: createHandler(moderatePost(admin), ports),
  // The other ports count every call as a new address.
  limited: createHandler(verifyCertificate(admin), { ...supabasePorts(admin, [ORIGIN]), log: () => {} }) };
async function call(action: keyof typeof actions, token: string | null, body: object, address = "203.0.113.7") {
  const headers = { Origin: ORIGIN, "Content-Type": "application/json", "x-forwarded-for": address, ...(token && { Authorization: `Bearer ${token}` }) };
  const response = await actions[action](new Request("http://local.test/", { method: "POST", headers, body: JSON.stringify({ v: 1, ...body }) }));
  const { data, error } = await response.json() as { data: Record<string, unknown> | null; error: { code: string } | null };
  return { data, code: error?.code ?? null };
}

let people: Awaited<ReturnType<typeof person>>[];
let course: Awaited<ReturnType<typeof smallCourse>>;
let publicId: string;
beforeAll(async () => {
  people = await Promise.all([person("creator", "Ravi Kumar"), person("user", "Meena Shah"), person("admin"), person("super_admin")]);
  course = await smallCourse(people[0]!.id);
  await enrol(people[1]!.id, course.courseId);
  const lessons = await admin.rpc("learning_state", { p_slug: course.slug }).then(() => people[1]!.client.rpc("learning_state", { p_slug: course.slug }));
  for (const { id } of (lessons.data as { lessons: { id: string }[] }).lessons) {
    expect((await admin.rpc("save_progress", { p_user: people[1]!.id, p_lesson: id, p_position: 0, p_ranges: [], p_complete: true })).error).toBeNull();
  }
  publicId = (await people[1]!.client.from("certificates").select("public_id").single()).data!.public_id as string;
});
afterAll(async () => { await course.remove(); for (const one of people) if (one !== people[1]) await one.removeRole(); });

it("anyone can check a certificate, and sees only five things", async () => {
  const { data } = await call("verify", null, { publicId });
  expect(data).toEqual({ name: "Meena Shah", course: expect.any(String), date: expect.any(String), grade: null, status: "valid" });
  expect((await call("verify", null, { publicId: "00000-00000-00000-00000" })).code).toBe("NOT_FOUND");
  for (const wrong of ["", "1", publicId.toLowerCase(), `${publicId}' or 1=1`]) expect((await call("verify", null, { publicId: wrong })).code, wrong).toBe("VALIDATION_FAILED");
});

it("nobody can try one code after another", async () => {
  const codes = new Set<string | null>();
  const address = `2001:db8::${randomUUID().slice(0, 4)}:${randomUUID().slice(0, 4)}`;
  for (let count = 0; count < 60; count += 1) codes.add((await call("limited", null, { publicId: "00000-00000-00000-00000" }, address)).code);
  expect([...codes]).toEqual(["NOT_FOUND"]);
  expect((await call("limited", null, { publicId: "00000-00000-00000-00000" }, address)).code).toBe("RATE_LIMITED");
});

it("only staff with the right revoke and hide", async () => {
  const [creator, learner, staff, owner] = people as [typeof people[0], typeof people[0], typeof people[0], typeof people[0]];
  await learner!.client.rpc("learning_state", { p_slug: course.slug });
  const review = await admin.rpc("submit_review", { p_user: learner!.id, p_course: course.courseId, p_rating: 1, p_body: "Rude words in here" });
  const hide = { kind: "review", id: (review.data as { reviewId: string }).reviewId, hide: true, reason: "Rude words used" };
  const revoke = { publicId, reason: "Someone else took the course" };
  for (const one of [creator, learner, owner]) {
    expect((await call("revoke", one!.token, revoke)).code).toBe("FORBIDDEN");
    expect((await call("moderate", one!.token, hide)).code).toBe("FORBIDDEN");
  }
  expect((await call("revoke", staff!.token, { publicId, reason: "Short" })).code).toBe("VALIDATION_FAILED");
  expect((await call("revoke", staff!.token, revoke)).data).toEqual({ status: "revoked" });
  expect((await call("verify", null, { publicId })).data).toMatchObject({ name: "Meena Shah", status: "revoked" });
  expect((await call("moderate", staff!.token, hide)).data).toEqual({ status: "hidden" });
  expect((await call("moderate", staff!.token, hide)).code).toBe("INVALID_STATE");
});
