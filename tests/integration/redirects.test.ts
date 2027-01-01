import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHandler } from "../../supabase/functions/_shared/pipeline.ts";
import { deleteRedirect, saveRedirect } from "../../supabase/functions/_shared/redirect-actions.ts";
import { admin, person, type RoleKey, testPorts, visitor } from "./local";

const KEYS = ["super_admin", "admin", "creator", "user"] as const;
let people: Record<RoleKey, Awaited<ReturnType<typeof person>>>;
beforeAll(async () => { people = Object.fromEntries(await Promise.all(KEYS.map(async (key) => [key, await person(key)]))) as typeof people; });
afterAll(() => Promise.all(Object.values(people).map((one) => one.removeRole())));

const handlers = { save: createHandler(saveRedirect(admin), testPorts()), remove: createHandler(deleteRedirect(admin), testPorts()) };
async function call(action: keyof typeof handlers, role: RoleKey | null, body: object) {
  const response = await handlers[action](new Request("http://local.test", {
    method: "POST", body: JSON.stringify({ v: 1, reason: "A reason for this test", ...body }), headers: role ? { authorization: `Bearer ${people[role].token}` } : {},
  }));
  const { data, error } = await response.json() as { data: { id: string } | null; error: { code: string } | null };
  return { id: data?.id, code: error?.code ?? null };
}
const from = `/t-${randomUUID()}`;
const change = { from, to: "/about", code: 302 };

describe("redirects by direct call", () => {
  it.each([null, "super_admin", "creator", "user"] as const)("are refused for %s", async (role) => {
    const expected = role ? "FORBIDDEN" : "UNAUTHENTICATED";
    expect((await call("save", role, change)).code).toBe(expected);
    expect((await call("remove", role, { id: randomUUID() })).code).toBe(expected);
  });

  it("are added and removed by an admin, who cannot send people away from the site", async () => {
    for (const wrong of [{ to: "//evil.example" }, { to: "https://evil.example" }, { code: 307 }, { reason: "short" }, { extra: 1 }, { from: "/super/roles" }]) {
      expect((await call("save", "admin", { ...change, ...wrong })).code, JSON.stringify(wrong)).toBe("VALIDATION_FAILED");
    }
    const { id, code } = await call("save", "admin", change);
    expect(code).toBeNull();
    expect((await call("save", "admin", change)).code).toBe("INVALID_STATE");
    expect((await people.user.client.from("redirects").select("id")).data).toEqual([]);
    expect((await call("remove", "admin", { id })).code).toBeNull();
    expect((await call("remove", "admin", { id })).code).toBe("NOT_FOUND");
  });

  it("cannot be written from the browser", async () => {
    for (const client of [visitor(), people.admin.client]) {
      expect((await client.from("redirects").insert({ from_path: from, to_path: "/about", code: 302 })).error?.code).toBe("42501");
      expect((await client.from("broken_links").insert({ path: from })).error?.code).toBe("42501");
    }
  });
});
