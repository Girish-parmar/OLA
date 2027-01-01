import { afterAll, expect, it } from "vitest";
import { createDataRequest } from "../../supabase/functions/_shared/legal-actions.ts";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { enrol, smallCourse } from "./learning-fixtures";
import { admin, ago, person, signedInUser, testPorts, visitor } from "./local";

const handle = createHandler(createDataRequest(admin), testPorts());
async function ask(token: string, kind: string) {
  const response = await handle(new Request("http://local.test", { method: "POST", headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ v: 1, kind }) }));
  return { status: response.status, ...(await response.json() as { error: { code: string } | null }) };
}
const clean: (() => PromiseLike<unknown>)[] = [];
afterAll(async () => { for (const step of clean) await step(); });

it("deleting the account needs a recent sign-in, and refreshing the session does not count", async () => {
  const user = await signedInUser();
  ago(`update auth.sessions set created_at = now() - interval '16 minutes' where user_id = '${user.id}'`);
  expect(await ask(user.token, "erase")).toMatchObject({ status: 401, error: { code: "UNAUTHENTICATED" } });
  const renewed = await user.client.auth.refreshSession();
  expect(await ask(renewed.data.session!.access_token, "erase")).toMatchObject({ status: 401 });
  expect(await ask(user.token, "access")).toMatchObject({ status: 200 }); // other requests do not need it
  const again = await visitor().auth.signInWithPassword({ email: user.email, password: user.password });
  expect(await ask(again.data.session!.access_token, "erase")).toMatchObject({ status: 200 });
  const { data } = await user.client.from("data_requests").select("kind, status").eq("kind", "erase");
  expect(data).toEqual([{ kind: "erase", status: "received" }]);
});

it("lists hold only the caller's own records", async () => {
  const [creator, learner, other] = await Promise.all([person("creator"), person("user"), person("user")]);
  const course = await smallCourse(creator.id);
  clean.push(course.remove, creator.removeRole);
  expect((await other.client.rpc("set_wish", { p_course: course.courseId, p_on: true })).error).toBeNull();
  expect((await learner.client.from("wishlists").select("id")).data).toEqual([]);
  expect((await learner.client.from("wishlists").delete().eq("user_id", other.id)).error?.code).toBe("42501");
  await enrol(learner.id, course.courseId);
  expect((await learner.client.rpc("my_learning")).data).toMatchObject([{ slug: course.slug, access: "open", started: false, percent: 0, lesson: { id: course.lessonId } }]);
  expect((await other.client.rpc("my_learning")).data).toEqual([]);
  expect((await visitor().rpc("my_learning")).error?.code).toBe("42501");
  expect((await visitor().from("wishlists").select("id")).error?.code).toBe("42501");
  expect((await learner.client.rpc("signed_in_lately", { p_user: learner.id, p_session: learner.id })).error?.code).toBe("42501");
});
